// E-Mail-Texte und Kalenderdatei (.ics) für Buchungen
'use strict';

const CFG = require('./config');
const { sendMail, isEmail } = require('./mailer');

const B = { ...CFG.business, address: `${CFG.business.street}, ${CFG.business.zipCity}` };
const SHOP_EMAIL = process.env.SHOP_EMAIL || '';
const DAYS = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
const MONTHS = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];

function longDate(date) {
  const [y, m, d] = date.split('-').map(Number);
  return `${DAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]}, ${d}. ${MONTHS[m - 1]} ${y}`;
}

// Ortszeit (Zeitzone des Betriebs) → UTC, sommerzeitsicher
function zonedToUtc(date, time) {
  const [y, m, d] = date.split('-').map(Number), [h, mi] = time.split(':').map(Number);
  const wall = Date.UTC(y, m - 1, d, h, mi);
  const offset = t => {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: CFG.timeZone, hourCycle: 'h23',
      year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' }).formatToParts(t).map(x => [x.type, x.value]));
    return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - t;
  };
  let t = wall - offset(wall);
  t = wall - offset(t);
  return new Date(t);
}

const icsDate = dt => dt.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
const icsText = s => String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
// Zeilen über 75 Byte falten (RFC 5545)
const fold = line => { const out = []; let cur = ''; for (const ch of line) { if (Buffer.byteLength(cur + ch) > 74) { out.push(cur); cur = ' '; } cur += ch; } out.push(cur); return out.join('\r\n'); };

const DOMAIN = (B.website.match(/\/\/([^/]+)/) || [])[1] || 'reifenservice.local';
const icsSpan = b => { const start = zonedToUtc(b.date, b.time); return [start, new Date(start.getTime() + CFG.appointmentMinutes * 60_000)]; };

function icsFile(b, cancelled = false) {
  const [start, end] = icsSpan(b);
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', `PRODID:-//${icsText(B.name)}//Terminbuchung//DE`,
    `METHOD:${cancelled ? 'CANCEL' : 'PUBLISH'}`, 'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:${b.ref}@${DOMAIN}`,
    `SEQUENCE:${cancelled ? 1 : 0}`,
    `DTSTAMP:${icsDate(new Date())}`,
    `DTSTART:${icsDate(start)}`,
    `DTEND:${icsDate(end)}`,
    `SUMMARY:${icsText(`${b.service} – ${B.name}`)}`,
    `LOCATION:${icsText(B.address)}`,
    `DESCRIPTION:${icsText(`Buchungsnummer ${b.ref}${b.plate ? `\nKennzeichen ${b.plate}` : ''}${b.message ? `\nNachricht: ${b.message}` : ''}\nÄnderungen: ${B.phone}`)}`,
    `STATUS:${cancelled ? 'CANCELLED' : 'CONFIRMED'}`,
    ...(cancelled ? [] : ['BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Termin Reifenservice', 'TRIGGER:-PT2H', 'END:VALARM']),
    'END:VEVENT', 'END:VCALENDAR', '',
  ].map(fold).join('\r\n');
}

// Kalender-Abo für den Betrieb: alle bestätigten Termine. Ohne Kundendaten, weil Kalender-Apps die Adresse
// ohne Anmeldung abrufen. Stornierte Termine fehlen hier und verschwinden damit beim nächsten Abruf.
function calendarFeed(bookings) {
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', `PRODID:-//${icsText(B.name)}//Terminbuchung//DE`, 'METHOD:PUBLISH', 'CALSCALE:GREGORIAN',
    `X-WR-CALNAME:${icsText(`${B.name} Termine`)}`, 'REFRESH-INTERVAL;VALUE=DURATION:PT15M', 'X-PUBLISHED-TTL:PT15M',
    ...bookings.flatMap(b => {
      const [start, end] = icsSpan(b);
      return ['BEGIN:VEVENT', `UID:${b.ref}@${DOMAIN}`,
        `DTSTAMP:${icsDate(new Date(`${b.created_at.replace(' ', 'T')}Z`))}`, `DTSTART:${icsDate(start)}`, `DTEND:${icsDate(end)}`,
        `SUMMARY:${icsText(b.service)}`,
        `DESCRIPTION:${icsText(`Buchungsnummer ${b.ref}${b.has_message ? '\nMit Nachricht vom Kunden' : ''}\nName, Telefon und Nachricht: ${B.website}/admin`)}`,
        'STATUS:CONFIRMED', 'END:VEVENT'];
    }),
    'END:VCALENDAR', '',
  ].map(fold).join('\r\n');
}

const signature = `\n\nViele Grüße\n${B.name}\n${B.address}\nTel. ${B.phone}\n${B.website}`;
const messageBlock = b => b.message ? `\n\nNachricht:\n${b.message}` : '';

function bookingCreated(b) {
  const when = `${longDate(b.date)}, ${b.time} Uhr`;

  // An den Kunden – nur wenn eine E-Mail-Adresse angegeben wurde
  if (isEmail(b.email)) {
    sendMail({
      to: [b.email],
      subject: `Terminbestätigung ${b.ref}: ${b.service} am ${longDate(b.date)}`,
      text:
`Hallo ${b.name},

dein Termin ist eingetragen:

  Leistung:       ${b.service}
  Termin:         ${when}
  Kennzeichen:    ${b.plate || '–'}
  Buchungsnummer: ${b.ref}${messageBlock(b)}

Adresse: ${B.address}

Den Termin kannst du mit der angehängten Datei in deinen Kalender übernehmen.
Musst du ihn verschieben oder absagen? Ruf uns an (${B.phone}) und nenne die Buchungsnummer.${signature}`,
      attachments: [{ filename: `termin-${b.ref}.ics`, type: 'text/calendar; charset=UTF-8; method=PUBLISH', content: icsFile(b) }],
    }, `Mail Kunde ${b.ref}`);
  }

  // An den Betrieb
  if (SHOP_EMAIL) {
    sendMail({
      to: [SHOP_EMAIL],
      replyTo: isEmail(b.email) ? b.email : undefined,
      subject: `Neuer Termin ${b.date} ${b.time}: ${b.service} – ${b.name}`,
      text:
`Neue Online-Buchung

  Termin:         ${when}
  Leistung:       ${b.service}
  Name:           ${b.name}
  Telefon:        ${b.phone}
  E-Mail:         ${b.email || '–'}
  Kennzeichen:    ${b.plate || '–'}
  Buchungsnummer: ${b.ref}${messageBlock(b)}

Alle Termine: ${B.website}/admin`,
      attachments: [{ filename: `termin-${b.ref}.ics`, type: 'text/calendar; charset=UTF-8; method=PUBLISH', content: icsFile(b) }],
    }, `Mail Betrieb ${b.ref}`);
  }
}

function bookingCancelled(b) {
  if (!isEmail(b.email)) return;
  sendMail({
    to: [b.email],
    subject: `Termin ${b.ref} abgesagt: ${longDate(b.date)}, ${b.time} Uhr`,
    text:
`Hallo ${b.name},

dein Termin wurde abgesagt:

  Leistung:       ${b.service}
  Termin:         ${longDate(b.date)}, ${b.time} Uhr
  Buchungsnummer: ${b.ref}

Einen neuen Termin kannst du jederzeit online buchen: ${B.website}/#termin
Fragen? Ruf uns an: ${B.phone}${signature}`,
    attachments: [{ filename: `absage-${b.ref}.ics`, type: 'text/calendar; charset=UTF-8; method=CANCEL', content: icsFile(b, true) }],
  }, `Mail Storno ${b.ref}`);
}

module.exports = { bookingCreated, bookingCancelled, icsFile, calendarFeed, zonedToUtc };
