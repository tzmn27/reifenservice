// Reifenservice – Buchungsserver
// Start: node --env-file-if-exists=.env server.js   (Node 22.5+; nutzt das eingebaute node:sqlite)
'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');
const CFG = require('./config');
const BOOKABLE = CFG.services.filter(s => s.bookable !== false);   // online buchbare Leistungen
const SERVICE_NAMES = BOOKABLE.map(s => s.name);
const emails = require('./emails');
const mailer = require('./mailer');
const { runBackup } = require('./backup');
const { createPush } = require('./push');

const PORT = Number(process.env.PORT) || 5173;
const ADMIN_USER = process.env.ADMIN_USER || 'admin';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || '';
const TRUST_PROXY = process.env.TRUST_PROXY || '0'; // 0 | 1 (X-Forwarded-For) | cloudflare
const PUBLIC_DIR = path.join(__dirname, 'public');
const DATA_DIR = path.join(__dirname, 'data');

// ---------- Datenbank ----------
fs.mkdirSync(DATA_DIR, { recursive: true });
const db = new DatabaseSync(path.join(DATA_DIR, 'bookings.db'));
db.exec(`
  PRAGMA journal_mode = WAL;
  CREATE TABLE IF NOT EXISTS bookings (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    ref        TEXT NOT NULL UNIQUE,
    service    TEXT NOT NULL,
    date       TEXT NOT NULL,          -- JJJJ-MM-TT
    time       TEXT NOT NULL,          -- HH:MM
    name       TEXT NOT NULL,
    phone      TEXT NOT NULL,
    email      TEXT NOT NULL DEFAULT '',
    plate      TEXT NOT NULL DEFAULT '',
    message    TEXT NOT NULL DEFAULT '',        -- Nachricht des Kunden
    status     TEXT NOT NULL DEFAULT 'confirmed',   -- confirmed | cancelled
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE INDEX IF NOT EXISTS idx_bookings_slot ON bookings(date, time, status);
  CREATE TABLE IF NOT EXISTS admin_sessions (   -- „Angemeldet bleiben“, übersteht Neustarts
    key     TEXT PRIMARY KEY,
    expires INTEGER NOT NULL
  );
`);
// Ältere Datenbanken: Das gemeinsame Feld „Telefon oder E-Mail“ (contact) wird auf zwei Felder verteilt
if (db.prepare('PRAGMA table_info(bookings)').all().some(c => c.name === 'contact')) {
  db.exec(`
    BEGIN IMMEDIATE;
    ALTER TABLE bookings RENAME COLUMN contact TO phone;
    ALTER TABLE bookings ADD COLUMN email TEXT NOT NULL DEFAULT '';
    ALTER TABLE bookings ADD COLUMN message TEXT NOT NULL DEFAULT '';
    UPDATE bookings SET email = phone, phone = '' WHERE phone LIKE '%@%';
    COMMIT;
  `);
  console.log('[Datenbank] Felder für Telefon, E-Mail und Nachricht angelegt');
}
const push = createPush({ db, dataDir: DATA_DIR, contact: CFG.business.website.startsWith('https://') ? CFG.business.website : `mailto:${CFG.business.email}` });

const q = {
  countSlot: db.prepare(`SELECT COUNT(*) AS n FROM bookings WHERE date = ? AND time = ? AND status = 'confirmed'`),
  monthCounts: db.prepare(`SELECT date, time, COUNT(*) AS n FROM bookings WHERE date LIKE ? AND status = 'confirmed' GROUP BY date, time`),
  insert: db.prepare(`INSERT INTO bookings (ref, service, date, time, name, phone, email, plate, message) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`),
  list: db.prepare(`SELECT id, ref, service, date, time, name, phone, email, plate, message, status, created_at FROM bookings WHERE date >= ? ORDER BY date, time, id`),
  calendar: db.prepare(`SELECT ref, service, date, time, message <> '' AS has_message, created_at FROM bookings WHERE status = 'confirmed' ORDER BY date, time, id`),
  byId: db.prepare(`SELECT ref, service, date, time, name, phone, email, plate, message FROM bookings WHERE id = ?`),
  cancel: db.prepare(`UPDATE bookings SET status = 'cancelled' WHERE id = ? AND status = 'confirmed'`),
  purge: db.prepare(`DELETE FROM bookings WHERE date < ?`),
  sessionGet: db.prepare(`SELECT expires FROM admin_sessions WHERE key = ?`),
  sessionAdd: db.prepare(`INSERT INTO admin_sessions (key, expires) VALUES (?, ?)`),
  sessionDel: db.prepare(`DELETE FROM admin_sessions WHERE key = ?`),
  sessionPurge: db.prepare(`DELETE FROM admin_sessions WHERE expires <= ?`),
};

// ---------- Datum & Zeit (in der Zeitzone des Betriebs) ----------
function nowLocal() {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
    timeZone: CFG.timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(new Date()).map(p => [p.type, p.value]));
  return { date: `${parts.year}-${parts.month}-${parts.day}`, minutes: Number(parts.hour) * 60 + Number(parts.minute) };
}
const toMin = t => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
const pad = n => String(n).padStart(2, '0');
const ymd = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;
const weekday = date => { const [y, m, d] = date.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)).getUTCDay(); };

const timesOn = date => CFG.timesByDay[weekday(date)] || [];   // Startzeiten an diesem Datum, leer = geschlossen

function addDays(date, days) {
  const [y, m, d] = date.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + days));
  return ymd(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate());
}

function bookingWindow() {
  const { date } = nowLocal();
  const [y, m] = date.split('-').map(Number);
  const last = new Date(Date.UTC(y, m - 1 + CFG.monthsAhead + 1, 0));
  return { from: date, to: ymd(last.getUTCFullYear(), last.getUTCMonth() + 1, last.getUTCDate()) };
}

function isValidDate(s) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
}

// Ist die Uhrzeit an diesem Tag grundsätzlich buchbar (geöffnet, im Zeitfenster, Vorlauf)?
function slotOpen(date, time, now = nowLocal(), win = bookingWindow()) {
  if (!timesOn(date).includes(time)) return false;
  if (date < win.from || date > win.to) return false;
  if (CFG.closedDates.includes(date)) return false;
  if (date === now.date && toMin(time) < now.minutes + CFG.leadMinutes) return false;
  return true;
}

function availability(month) {
  const [y, m] = month.split('-').map(Number);
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const taken = new Map();
  for (const r of q.monthCounts.all(`${month}-%`)) taken.set(`${r.date} ${r.time}`, r.n);
  const now = nowLocal(), win = bookingWindow(), out = {};
  for (let d = 1; d <= days; d++) {
    const date = ymd(y, m, d);
    const free = timesOn(date).filter(t => slotOpen(date, t, now, win) && (taken.get(`${date} ${t}`) || 0) < CFG.capacityPerSlot);
    if (free.length) out[date] = free;
  }
  return out;
}

// ---------- HTTP-Helfer ----------
const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'X-Frame-Options': 'DENY',
  'Content-Security-Policy': "default-src 'self'; style-src 'self'; font-src 'self'; img-src 'self' data:; connect-src 'self'; form-action 'self' mailto:; frame-ancestors 'none'; base-uri 'self'",
};

function send(res, status, body, type = 'application/json; charset=utf-8', extra = {}) {
  const data = typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body);
  res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store', ...SECURITY_HEADERS, ...extra });
  res.end(data);
}

function readJson(req, limit = 10_000) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', c => { size += c.length; if (size > limit) { reject(Object.assign(new Error('too large'), { status: 413 })); req.destroy(); } else chunks.push(c); });
    req.on('end', () => { try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')); } catch { reject(Object.assign(new Error('bad json'), { status: 400 })); } });
    req.on('error', reject);
  });
}

function clientIp(req) {
  // Cloudflare hängt an X-Forwarded-For nur an, der erste Eintrag wäre fälschbar. CF-Connecting-IP setzt es selbst.
  if (TRUST_PROXY === 'cloudflare' && req.headers['cf-connecting-ip']) return String(req.headers['cf-connecting-ip']).trim();
  if (TRUST_PROXY === '1' && req.headers['x-forwarded-for']) return String(req.headers['x-forwarded-for']).split(',')[0].trim();
  return req.socket.remoteAddress || '';
}

// Einfache Begrenzung: max. N Buchungsversuche pro IP und Stunde
const hits = new Map();
function rateLimited(ip, max = CFG.maxBookingsPerHour, windowMs = 3_600_000) {
  const now = Date.now();
  const list = (hits.get(ip) || []).filter(t => now - t < windowMs);
  if (list.length >= max) { hits.set(ip, list); return true; }
  list.push(now); hits.set(ip, list); return false;
}
setInterval(() => {   // abgelaufene Einträge entfernen, damit die Liste nicht wächst
  const now = Date.now();
  for (const [ip, list] of hits) if (list.every(t => now - t >= 3_600_000)) hits.delete(ip);
  for (const [ip, list] of loginFails) if (list.every(t => now - t >= LOGIN_WINDOW_MS)) loginFails.delete(ip);
  for (const [key, end] of sessions) if (end <= now) sessions.delete(key);
  q.sessionPurge.run(now);
}, 600_000).unref();

// ---------- Admin-Anmeldung ----------
// Nach der Anmeldung steht eine Zufalls-ID im Cookie. Normale Sitzungen liegen nur im Arbeitsspeicher: Ein Neustart meldet ab.
// Mit „Angemeldet bleiben“ steht der Schlüssel der Sitzung in der Datenbank. Er hängt am Passwort: Ein neues Passwort meldet alle Geräte ab.
const SESSION_COOKIE = 'admin_session', SESSION_MS = 12 * 3_600_000, REMEMBER_MS = 90 * 24 * 3_600_000;
const sessions = new Map();   // Schlüssel der Sitzung → Ablaufzeit
const sha256 = v => crypto.createHash('sha256').update(v).digest();
const hashId = id => crypto.createHmac('sha256', sha256(JSON.stringify([ADMIN_USER, ADMIN_PASSWORD]))).update(id).digest('hex');
const sessionKey = req => {
  const m = String(req.headers.cookie || '').match(new RegExp(`(?:^|;\\s*)${SESSION_COOKIE}=([\\w-]+)`));
  return m ? hashId(m[1]) : '';
};
const isAdmin = req => {
  const key = sessionKey(req);
  return Boolean(ADMIN_PASSWORD && key) && (sessions.get(key) || q.sessionGet.get(key)?.expires || 0) > Date.now();
};

// Über HTTPS (Cloudflare) nur verschlüsselt senden. Im Heimnetz läuft die Seite ohne HTTPS, dort ginge das Cookie sonst verloren.
function sessionCookie(req, value, maxAge) {
  const https = TRUST_PROXY !== '0' && req.headers['x-forwarded-proto'] === 'https';
  return `${SESSION_COOKIE}=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${https ? '; Secure' : ''}`;
}

// Nach zu vielen falschen Passwörtern ist die Anmeldung für diese IP gesperrt, auch mit richtigem Passwort.
const LOGIN_MAX_FAILS = 10, LOGIN_WINDOW_MS = 15 * 60_000;
const loginFails = new Map();
async function login(req, res) {
  if (!ADMIN_PASSWORD) return send(res, 503, { error: 'Admin ist deaktiviert.' });
  if (!String(req.headers['content-type'] || '').startsWith('application/json')) return send(res, 415, { error: 'JSON erwartet.' });
  const b = await readJson(req);
  const ip = clientIp(req), now = Date.now();
  const fails = (loginFails.get(ip) || []).filter(t => now - t < LOGIN_WINDOW_MS);
  if (fails.length >= LOGIN_MAX_FAILS) {
    const wait = Math.ceil((fails[0] + LOGIN_WINDOW_MS - now) / 1000), min = Math.ceil(wait / 60);
    return send(res, 429, { error: `Zu viele falsche Anmeldungen. Bitte in ${min} ${min === 1 ? 'Minute' : 'Minuten'} erneut versuchen.` }, undefined, { 'Retry-After': String(wait) });
  }
  const eq = (a, x) => crypto.timingSafeEqual(sha256(String(a ?? '')), sha256(x));
  if (!(eq(b?.user, ADMIN_USER) & eq(b?.password, ADMIN_PASSWORD))) {
    fails.push(now); loginFails.set(ip, fails);
    if (fails.length === LOGIN_MAX_FAILS) console.warn('[Admin] Anmeldung nach zu vielen falschen Passwörtern vorübergehend gesperrt');
    return send(res, 401, { error: 'Benutzer oder Passwort ist falsch.' });
  }
  loginFails.delete(ip);
  const id = crypto.randomBytes(32).toString('base64url');
  const remember = b?.remember === true, ms = remember ? REMEMBER_MS : SESSION_MS;
  if (remember) q.sessionAdd.run(hashId(id), now + ms); else sessions.set(hashId(id), now + ms);
  return send(res, 200, { ok: true }, undefined, { 'Set-Cookie': sessionCookie(req, id, ms / 1000) });
}
function logout(req, res) {
  sessions.delete(sessionKey(req));
  q.sessionDel.run(sessionKey(req));
  return send(res, 200, { ok: true }, undefined, { 'Set-Cookie': sessionCookie(req, '', 0) });
}

const pushDate = d => new Intl.DateTimeFormat('de-DE', { weekday: 'short', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${d}T00:00:00Z`));
const clean = (v, max) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max);
// Mehrzeiliger Text: Zeilenumbrüche bleiben, höchstens eine Leerzeile am Stück
const cleanLines = (v, max) => String(v ?? '').replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ').replace(/\n{3,}/g, '\n\n').trim().slice(0, max);

// ---------- Kalender-Abo ----------
// Wer die Adresse kennt, sieht die Termine (ohne Kundendaten). Der geheime Teil liegt in data/ und lässt sich im Admin erneuern.
const CALENDAR_FILE = path.join(DATA_DIR, 'calendar-token.txt');
function newCalendarToken() {
  const t = crypto.randomBytes(24).toString('base64url');
  fs.writeFileSync(CALENDAR_FILE, t, { mode: 0o600 });
  return t;
}
let calendarToken = fs.existsSync(CALENDAR_FILE) ? fs.readFileSync(CALENDAR_FILE, 'utf8').trim() : '';
if (!/^[\w-]{32}$/.test(calendarToken)) calendarToken = newCalendarToken();
const calendarUrl = () => `${CFG.business.website}/kalender/${calendarToken}.ics`;

// ---------- Routen ----------
async function handleApi(req, res, url) {
  // Öffentliche Konfiguration
  if (req.method === 'GET' && url.pathname === '/api/config') {
    const win = bookingWindow();
    return send(res, 200, { services: SERVICE_NAMES, slugs: BOOKABLE.map(s => s.slug || ''), descriptions: BOOKABLE.map(s => s.description || ''), timesByDay: CFG.timesByDay, from: win.from, to: win.to });
  }

  // Freie Uhrzeiten eines Monats
  if (req.method === 'GET' && url.pathname === '/api/availability') {
    const month = url.searchParams.get('month') || '';
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return send(res, 400, { error: 'Ungültiger Monat.' });
    return send(res, 200, { month, days: availability(month) });
  }

  // Buchung anlegen
  if (req.method === 'POST' && url.pathname === '/api/bookings') {
    if (!String(req.headers['content-type'] || '').startsWith('application/json')) return send(res, 415, { error: 'JSON erwartet.' });
    const b = await readJson(req);
    if (b.website) return send(res, 201, { ref: 'OK' });   // Honeypot: Bots bekommen scheinbaren Erfolg

    const service = clean(b.service, 60), date = clean(b.date, 10), time = clean(b.time, 5);
    const name = clean(b.name, 100), phone = clean(b.phone, 40), email = clean(b.email, 120);
    const plate = clean(b.plate, 15).toUpperCase(), message = cleanLines(b.message, 500);
    const errors = [];
    if (!SERVICE_NAMES.includes(service)) errors.push('Leistung');
    if (!isValidDate(date) || !timesOn(date).includes(time)) errors.push('Termin');
    if (name.length < 2) errors.push('Name');
    if (!/^\+?[\d\s()/.-]+$/.test(phone) || phone.replace(/\D/g, '').length < 6) errors.push('Telefon');
    if (email && !mailer.isEmail(email)) errors.push('E-Mail');
    if (errors.length) return send(res, 422, { error: `Bitte prüfen: ${errors.join(', ')}.` });

    if (rateLimited(clientIp(req))) return send(res, 429, { error: 'Zu viele Anfragen. Bitte ruf uns an.' });

    // Prüfen und Eintragen in einer Transaktion → keine Überbuchung
    db.exec('BEGIN IMMEDIATE');
    try {
      if (!slotOpen(date, time) || q.countSlot.get(date, time).n >= CFG.capacityPerSlot) {
        db.exec('ROLLBACK');
        return send(res, 409, { error: 'Dieser Termin ist leider nicht mehr frei. Bitte wähle eine andere Uhrzeit.' });
      }
      const ref = crypto.randomBytes(3).toString('hex').toUpperCase();
      q.insert.run(ref, service, date, time, name, phone, email, plate, message);
      db.exec('COMMIT');
      console.log(`[Buchung] ${ref} · ${date} ${time} · ${service}`);
      emails.bookingCreated({ ref, service, date, time, name, phone, email, plate, message });   // läuft im Hintergrund
      // Ohne Kundendaten: nur Termin und Leistung
      push.notifyAll({ title: 'Neue Buchung', body: `${pushDate(date)}, ${time} Uhr · ${service}`, tag: ref }).catch(e => console.error('[Push]', e.message));
      return send(res, 201, { ref, service, date, time, mailConfirmation: mailer.enabled() && email !== '' });
    } catch (e) {
      try { db.exec('ROLLBACK'); } catch {}
      throw e;
    }
  }

  // ----- Admin -----
  if (url.pathname.startsWith('/api/admin/')) {
    if (req.method === 'POST' && url.pathname === '/api/admin/login') return login(req, res);
    if (!isAdmin(req)) return send(res, 401, { error: 'Nicht angemeldet.' });
    if (req.method === 'POST' && url.pathname === '/api/admin/logout') return logout(req, res);

    if (req.method === 'GET' && url.pathname === '/api/admin/bookings') {
      const from = url.searchParams.get('from');
      return send(res, 200, { bookings: q.list.all(isValidDate(from || '') ? from : nowLocal().date) });
    }

    // Push-Nachrichten: Schlüssel abfragen, Gerät an- und abmelden, Testnachricht
    if (url.pathname === '/api/admin/push') {
      if (req.method === 'GET') return send(res, 200, { publicKey: push.publicKey });
      if (req.method === 'POST') return push.subscribe(await readJson(req)) ? send(res, 200, { ok: true }) : send(res, 400, { error: 'Dieses Gerät wird nicht unterstützt.' });
      if (req.method === 'DELETE') { push.unsubscribe((await readJson(req))?.endpoint); return send(res, 200, { ok: true }); }
    }
    if (req.method === 'POST' && url.pathname === '/api/admin/push/test') {
      const ok = await push.notifyOne((await readJson(req))?.endpoint, { title: 'Test', body: 'Benachrichtigungen funktionieren.', tag: 'test' });
      return ok ? send(res, 200, { ok: true }) : send(res, 502, { error: 'Testnachricht nicht zugestellt. Direkt nach dem Einschalten kurz warten und noch einmal versuchen.' });
    }

    // Adresse des Kalender-Abos: abfragen (GET) oder erneuern (POST), danach gilt die alte nicht mehr
    if (url.pathname === '/api/admin/calendar' && (req.method === 'GET' || req.method === 'POST')) {
      if (req.method === 'POST') calendarToken = newCalendarToken();
      return send(res, 200, { url: calendarUrl() });
    }

    const m = url.pathname.match(/^\/api\/admin\/bookings\/(\d+)\/cancel$/);
    if (req.method === 'POST' && m) {
      const id = Number(m[1]);
      const r = q.cancel.run(id);
      if (!r.changes) return send(res, 404, { error: 'Nicht gefunden oder bereits storniert.' });
      const b = q.byId.get(id);
      console.log(`[Storno] ${b.ref} · ${b.date} ${b.time}`);
      emails.bookingCancelled(b);
      return send(res, 200, { ok: true });
    }
  }

  return send(res, 404, { error: 'Nicht gefunden.' });
}

const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon', '.woff2': 'font/woff2' };

// ---------- Platzhalter in HTML-Seiten ----------
// {{schlüssel}} wird mit maskiertem Text ersetzt, {{{schlüssel}}} mit fertigem HTML.
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const B = CFG.business;
const R = CFG.reviews;
const CITY = B.zipCity.replace(/^\d{5}\s+/, '');
const PLACE = B.town && B.town !== CITY ? `${CITY}-${B.town}` : CITY;   // z. B. Grünberg-Weitershain
const TEMPLATE_VALUES = {
  place: PLACE,
  headline: B.headline,
  website: B.website,
  name: B.name,
  owner: B.owner,
  retentionDays: CFG.retentionDays,
  backupDays: CFG.backupDays,
  sectionReviews: B.whatsapp ? 8 : 7,
  sectionRights: B.whatsapp ? 9 : 8,
  town: B.town,
  street: B.street,
  zipCity: B.zipCity,
  phone: B.phone,
  phoneLink: B.phone.replace(/[^\d+]/g, ''),
  email: B.email,
  tagline: B.tagline,
  metaDescription: B.description,
  pricesFrom: CFG.pricesValidFrom,
  reviewsUrl: R.url,
  reviewsRating: R.rating,
  reviewsCount: R.count,
  reviewsAsOf: R.asOf,
};
const jsonLd = data => JSON.stringify(data).replace(/</g, '\\u003c');   // kein </script> aus Texten möglich
const servicePath = s => `/leistungen/${s.slug}`;
// Angaben für Google in maschinenlesbarer Form (schema.org). Ohne Sterne: Für Bewertungen über den eigenen Betrieb lässt Google das nicht zu.
function businessData() {
  const DAYS = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
  const EN = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  // Versteht „Mo–Fr 16:30–22:00“ und „Sa 09:00–13:00“. Ist eine Zeile anders geschrieben, fehlen die Zeiten ganz statt halb.
  const hours = B.hours.map(line => {
    const m = line.match(/^(Mo|Di|Mi|Do|Fr|Sa|So)(?:\s*[–-]\s*(Mo|Di|Mi|Do|Fr|Sa|So))?\s+(\d{2}:\d{2})\s*[–-]\s*(\d{2}:\d{2})$/);
    if (!m) return null;
    const from = DAYS.indexOf(m[1]), to = DAYS.indexOf(m[2] || m[1]);
    return from <= to ? { '@type': 'OpeningHoursSpecification', dayOfWeek: EN.slice(from, to + 1), opens: m[3], closes: m[4] } : null;
  });
  if (hours.includes(null)) console.warn('[SEO] Öffnungszeiten in config.js nicht lesbar, sie fehlen in den Angaben für Google');
  const data = {
    '@context': 'https://schema.org', '@type': 'TireShop', '@id': `${B.website}/#betrieb`,
    name: B.name, url: `${B.website}/`, image: `${B.website}/vorschau.png`,
    telephone: B.phone.replace(/[^\d+]/g, '').replace(/^0/, '+49'), email: B.email,
    address: { '@type': 'PostalAddress', streetAddress: B.street, postalCode: B.zipCity.match(/^\d{5}/)?.[0], addressLocality: CITY, addressCountry: 'DE' },
    hasMap: R.url,
    hasOfferCatalog: { '@type': 'OfferCatalog', name: 'Leistungen', itemListElement: CFG.services.map(s => ({
      '@type': 'Offer', itemOffered: { '@type': 'Service', name: s.name, description: s.description, ...(s.slug ? { url: B.website + servicePath(s) } : {}) },
    })) },
    ...(hours.length && !hours.includes(null) ? { openingHoursSpecification: hours } : {}),
  };
  return jsonLd(data);
}
// Preistabellen und enthaltene Arbeiten einer Leistung
function serviceDetails(s) {
  const tables = (s.tables || []).map(t =>
    `<table class="price-table"><caption>${esc(t.title)}</caption>` +
    '<thead><tr><th scope="col">Reifengröße</th><th scope="col">Pro Reifen</th><th scope="col">Pro Satz (4)</th></tr></thead>' +
    `<tbody>${t.rows.map(([size, one, set]) => `<tr><th scope="row">${esc(size)}</th><td>${esc(one)}</td><td>${esc(set)}</td></tr>`).join('')}</tbody></table>`).join('');
  const included = s.included?.length
    ? `<div class="included"><p class="included-title">Im Preis enthalten</p><ul>${s.included.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>`
    : '';
  return tables + included;
}
// Links unter einer Leistung auf der Startseite
function serviceLinks(s) {
  const links = [
    s.bookable === false && `<a href="tel:${TEMPLATE_VALUES.phoneLink}">Jetzt anrufen: ${esc(B.phone)}</a>`,
    s.slug && s.page && `<a href="${servicePath(s)}">Mehr zu ${esc(s.page.title)}</a>`,
  ].filter(Boolean);
  return links.length ? `<p class="s-links">${links.join('')}</p>` : '';
}
// Eigene Seite je Leistung, Vorlage: templates/leistung.html
const SERVICE_PAGES = new Map(CFG.services.filter(s => s.slug && s.page).map(s => [servicePath(s), s]));
// Text für die Google-Suche: Ort und Preis zuerst, weil Google nach etwa 155 Zeichen abschneidet
function serviceMeta(s) {
  const text = `${s.page.title} in ${PLACE}${/\d/.test(s.price || '') ? `: ${s.price}` : ''}. ${s.description}`;
  const action = s.bookable === false ? ` Telefon ${B.phone}` : ' Termin online buchen.';
  return text.length + action.length <= 155 ? text + action : text;
}
function servicePage(s) {
  const url = B.website + servicePath(s), call = s.bookable === false;
  const values = {
    pageName: s.name, pageTitle: s.page.title, pagePath: servicePath(s), pagePrice: s.price ? `Preis: ${s.price}` : '',
    pageMeta: serviceMeta(s),
  };
  const html = {
    pageBody: s.page.text.map(t => `<p>${esc(t)}</p>`).join('\n  ') + serviceDetails(s) +
      `<p class="page-actions">${call ? '' : `<a href="/?leistung=${s.slug}#termin" class="btn btn-primary">Termin buchen</a>`}` +
      `<a href="tel:${TEMPLATE_VALUES.phoneLink}" class="btn ${call ? 'btn-primary' : 'btn-ghost'}">${call ? 'Jetzt anrufen' : 'Anrufen'}</a></p>` +
      (s.page.faq || []).map(([q, a]) => `<h2>${esc(q)}</h2><p>${esc(a)}</p>`).join('\n  '),
    pageOthers: [...SERVICE_PAGES.values()].filter(o => o !== s).map(o => `<li><a href="${servicePath(o)}">${esc(o.page.title)}</a></li>`).join(''),
    pageData: jsonLd({ '@context': 'https://schema.org', '@graph': [
      { '@type': 'Service', name: s.page.title, serviceType: s.name, description: s.description, url, provider: { '@type': 'TireShop', '@id': `${B.website}/#betrieb`, name: B.name, image: `${B.website}/vorschau.png`, telephone: B.phone.replace(/[^\d+]/g, '').replace(/^0/, '+49'), address: { '@type': 'PostalAddress', streetAddress: B.street, postalCode: B.zipCity.match(/^\d{5}/)?.[0], addressLocality: CITY, addressCountry: 'DE' } } },
      { '@type': 'BreadcrumbList', itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Startseite', item: `${B.website}/` },
        { '@type': 'ListItem', position: 2, name: s.page.title, item: url },
      ] },
    ] }),
  };
  return renderHtml(fs.readFileSync(path.join(__dirname, 'templates', 'leistung.html'), 'utf8'), values, html);
}
const TEMPLATE_HTML = {
  businessData: businessData(),
  // Impressum: Angaben, die nur erscheinen, wenn sie in config.js stehen
  legalExtra: [
    B.vatId && `<h2>Umsatzsteuer-ID oder Wirtschafts-ID</h2>\n  <p>${esc(B.vatId)}</p>`,
    (B.chamber || B.profession) && '<h2>Berufsrechtliche Angaben</h2>\n  <p>' + [
      B.chamber && `Zuständige Kammer: ${esc(B.chamber)}`,
      B.profession && `Berufsbezeichnung: ${esc(B.profession)}`,
      'Berufsrechtliche Regelung: Handwerksordnung, abrufbar unter <a href="https://www.gesetze-im-internet.de/hwo/" target="_blank" rel="noopener">gesetze-im-internet.de/hwo</a>',
    ].filter(Boolean).join('<br>') + '</p>',
  ].filter(Boolean).join('\n  '),
  whatsappPrivacy: B.whatsapp ? `
  <h2>7. WhatsApp</h2>
  <p>Der WhatsApp-Knopf ist ein einfacher Link. Erst wenn du ihn anklickst, werden Daten an WhatsApp übertragen. Anbieter ist die WhatsApp Ireland Limited, Merrion Road, Dublin 4, D04 X2K5, Irland. WhatsApp erhält dabei unter anderem deine Telefonnummer und Angaben zur Nutzung, auch eine Übermittlung in die USA ist möglich.</p>
  <p>Schreibst du uns, nutzen wir deine Nummer und deine Nachricht, um dein Anliegen zu bearbeiten (Art. 6 Abs. 1 Buchst. b oder f DSGVO). WhatsApp ist freiwillig, du erreichst uns genauso per Telefon oder E-Mail. Mehr dazu in der <a href="https://www.whatsapp.com/legal/privacy-policy-eea" target="_blank" rel="noopener">Datenschutzerklärung von WhatsApp</a>.</p>
` : '',
  hours: B.hours.map(esc).join('<br>'),
  ticker: CFG.services.map(s => `<span>${esc(s.short || s.name)}</span>`).join(''),
  serviceList: CFG.services.map((s, i) =>
    // Zugeklappt: Name und Preis. Aufgeklappt: Beschreibung, Preistabellen, enthaltene Arbeiten.
    `<li><details><summary><span class="num">${String(i + 1).padStart(2, '0')}</span><h3 class="s-name">${esc(s.name)}</h3>` +
    `<span class="s-price">${esc(s.price || '')}</span></summary>` +
    `<div class="s-details"><p class="s-desc">${esc(s.description || '')}</p>${serviceDetails(s)}${serviceLinks(s)}</div></details></li>`).join('\n      '),
  reviewList: R.items.map(r =>
    `<li><blockquote>„${esc(r.text)}“</blockquote><p class="review-name">${esc(r.name)}</p></li>`).join('\n      '),
  photoList: R.photos.length
    ? `<ul class="photo-list">${R.photos.map(p => `<li><img src="/bilder/${encodeURIComponent(p.file)}" alt="${esc(p.alt)}" loading="lazy"></li>`).join('')}</ul>`
    : '',
  whatsapp: B.whatsapp
    ? `<a class="contact-card" href="https://wa.me/${esc(B.whatsapp)}" target="_blank" rel="noopener"><span class="label">WhatsApp</span><strong>Nachricht schreiben</strong></a>`
    : '',
};
// CSS und JS bekommen eine Kennung aus ihrem Inhalt (styles.css?v=…). Nach einer Änderung ist die Adresse neu,
// sonst zeigen Cloudflare und Browser noch stundenlang die alte Datei zur neuen Seite.
function versioned(file) {
  try {
    const hash = crypto.createHash('sha256').update(fs.readFileSync(path.join(PUBLIC_DIR, file))).digest('hex').slice(0, 10);
    return `/${file}?v=${hash}`;
  } catch { return `/${file}`; }
}
function renderHtml(html, values = {}, blocks = {}) {
  const V = { ...TEMPLATE_VALUES, ...values }, H = { ...TEMPLATE_HTML, ...blocks };
  return html
    .replace(/(href|src)="\/?([\w-]+\.(?:css|js))"/g, (m, attr, file) => `${attr}="${versioned(file)}"`)
    .replace(/\{\{\{\s*(\w+)\s*\}\}\}/g, (m, k) => k in H ? H[k] : m)
    .replace(/\{\{\s*(\w+)\s*\}\}/g, (m, k) => k in V ? esc(V[k]) : m);
}

function serveFile(res, file) {
  fs.readFile(file, (err, data) => {
    if (err) return send(res, 404, 'Seite nicht gefunden', 'text/plain; charset=utf-8');
    const ext = path.extname(file);
    send(res, 200, ext === '.html' ? renderHtml(data.toString('utf8')) : data, TYPES[ext] || 'application/octet-stream', { 'Cache-Control': ext === '.woff2' ? 'public, max-age=2592000' : 'no-cache' });
  });
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    // www.<domain> → <domain>, damit die Seite nur unter einer Adresse läuft
    if (String(req.headers.host || '').toLowerCase().startsWith('www.') && /^https:\/\/[^/[\]]+$/.test(CFG.business.website)) {
      res.writeHead(301, { Location: CFG.business.website + url.pathname + url.search }); return res.end();
    }
    if (url.pathname.startsWith('/api/')) return await handleApi(req, res, url);

    const cal = url.pathname.match(/^\/kalender\/([\w-]+)\.ics$/);
    if (cal && (req.method === 'GET' || req.method === 'HEAD')) {
      if (!crypto.timingSafeEqual(sha256(cal[1]), sha256(calendarToken))) return send(res, 404, 'Kalender nicht gefunden', 'text/plain; charset=utf-8');
      return send(res, 200, emails.calendarFeed(q.calendar.all()), 'text/calendar; charset=utf-8', { 'X-Robots-Tag': 'noindex' });
    }

    // Für Suchmaschinen: jede Seite nur unter einer Adresse, dazu robots.txt und sitemap.xml
    if (url.pathname === '/index.html') { res.writeHead(301, { Location: '/' + url.search }); return res.end(); }
    if (url.pathname === '/robots.txt') return send(res, 200, `User-agent: *\nDisallow:\n\nSitemap: ${B.website}/sitemap.xml\n`, 'text/plain; charset=utf-8', { 'Cache-Control': 'no-cache' });
    if (url.pathname === '/sitemap.xml') return send(res, 200,
      '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
      ['/', ...SERVICE_PAGES.keys(), '/impressum.html', '/datenschutz.html'].map(p => `  <url><loc>${esc(B.website + p)}</loc></url>\n`).join('') + '</urlset>\n',
      'application/xml; charset=utf-8', { 'Cache-Control': 'no-cache' });

    // Beschreibung der Admin-App für „Zum Home-Bildschirm“
    if (url.pathname === '/admin.webmanifest') return send(res, 200, {
      name: `${B.name} Termine`, short_name: 'Termine', lang: 'de', id: '/admin', start_url: '/admin', scope: '/admin',
      display: 'standalone', background_color: '#111315', theme_color: '#111315',
      icons: [
        { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
        { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
        { src: '/icons/icon-512-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      ],
    }, 'application/manifest+json; charset=utf-8', { 'Cache-Control': 'no-cache' });

    if (url.pathname === '/admin' || url.pathname === '/admin/') {
      if (!ADMIN_PASSWORD) return send(res, 503, 'Admin ist deaktiviert: ADMIN_PASSWORD in .env setzen.', 'text/plain; charset=utf-8');
      return serveFile(res, path.join(__dirname, 'admin', isAdmin(req) ? 'index.html' : 'login.html'));
    }

    if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, 'Methode nicht erlaubt', 'text/plain; charset=utf-8');
    const service = SERVICE_PAGES.get(url.pathname);
    if (service) return send(res, 200, servicePage(service), TYPES['.html'], { 'Cache-Control': 'no-cache' });
    let p = decodeURIComponent(url.pathname);
    if (p.endsWith('/')) p += 'index.html';
    const file = path.join(PUBLIC_DIR, path.normalize(p));
    if (!file.startsWith(PUBLIC_DIR + path.sep)) return send(res, 403, 'Verboten', 'text/plain; charset=utf-8');
    serveFile(res, file);
  } catch (e) {
    if (e.status) return send(res, e.status, { error: 'Ungültige Anfrage.' });
    console.error(e);
    send(res, 500, { error: 'Serverfehler. Bitte ruf uns an.' });
  }
});

// Alte Buchungen regelmäßig löschen
function purgeOld() {
  const cutoff = addDays(nowLocal().date, -CFG.retentionDays);
  const r = q.purge.run(cutoff);
  if (r.changes) console.log(`[Aufräumen] ${r.changes} alte Buchung(en) gelöscht`);
}
purgeOld();
setInterval(purgeOld, 24 * 3_600_000).unref();

// Tägliche Sicherung: stündlich prüfen, ob die von heute noch fehlt (holt Ausfälle nach)
const backup = () => runBackup({
  db, date: nowLocal().date, keep: CFG.backupDays,
  localDir: path.join(DATA_DIR, 'backups'), extraDir: process.env.BACKUP_DIR || '',
});
backup();
setInterval(backup, 3_600_000).unref();

server.listen(PORT, () => {
  console.log(`Reifenservice läuft auf http://localhost:${PORT}`);
  console.log(ADMIN_PASSWORD ? `Admin: http://localhost:${PORT}/admin` : 'Admin deaktiviert (ADMIN_PASSWORD fehlt in .env)');
  console.log(mailer.enabled()
    ? `E-Mail: über ${mailer.SMTP.host}:${mailer.SMTP.port} (${mailer.SMTP.secure})${process.env.SHOP_EMAIL ? '' : ' – SHOP_EMAIL fehlt, Betrieb bekommt keine Mails'}`
    : 'E-Mail: nicht eingerichtet (SMTP_HOST/MAIL_FROM in .env) – Mails werden nur protokolliert');
});
