// Zentrale Einstellungen: Betriebsdaten, Leistungen und Terminbuchung.
// Alles hier erscheint automatisch auf der Webseite, in der Admin-Seite und in den E-Mails.
// Mit `npm run dev` startet der Server nach dem Speichern von selbst neu – dann Seite neu laden.
module.exports = {
  timeZone: 'Europe/Berlin',

  // ---------- Betriebsdaten ----------
  business: {
    name: 'E.M Reifenservice',                 // Logo, Seitentitel, Fußzeile, Mails
    town: 'Weitershein',                         // Ort in Überschrift und Seitentitel
    street: 'Sonnenstraße 6',
    zipCity: '35305',
    phone: '01729122481',
    email: '[mail@domain.de]',             // Kontaktadresse in der Fußzeile
    website: 'https://reifenservice-em.de',        // ohne / am Ende
    hours: [                               // Öffnungszeiten, eine Zeile pro Eintrag
      'Mo–Fr 17:00–22:00',
      'Sa 08:00–17:00',
    ],
    // Ein Satz unter der großen Überschrift
    tagline: 'Platt? Wir machens Glatt!',
  },

  // ---------- Leistungen auf der Webseite (Abschnitt „Leistungen“) ----------
  // short: Kurzname für das Laufband unter der Überschrift (optional)
  serviceOverview: [
    { name: 'Reifenwechsel', description: '[Kurzbeschreibung: Sommer-/Winterräder, Montage, Wuchten.]', price: 'ab [€]' },
    { name: 'Einlagerung', description: '[Kurzbeschreibung: Räder sicher über die Saison einlagern.]', price: 'ab [€]' },
    { name: 'Auswuchten', description: '[Kurzbeschreibung.]', price: 'ab [€]' },
    { name: 'Achsvermessung', description: '[Kurzbeschreibung.]', price: 'ab [€]' },
    { name: 'Neureifen & Beratung', short: 'Neureifen', description: '[Kurzbeschreibung: Marken, Größen, Beratung.]', price: 'auf Anfrage' },
  ],

  // ---------- Terminbuchung ----------
  // Dauer eines Termins im Kalendereintrag (Minuten)
  appointmentMinutes: 60,

  // Buchbare Leistungen (Auswahl im Buchungsformular)
  services: [
    'Reifenwechsel',
    'Wechsel + Einlagerung',
    'Auswuchten',
    'Achsvermessung',
    'Neureifen / Beratung',
  ],

  // Startzeiten der Termine
  times: ['08:00', '09:00', '10:00', '11:00', '13:00', '14:00', '15:00', '16:00'],

  // Buchungen pro Uhrzeit (z. B. Anzahl Hebebühnen)
  capacityPerSlot: 1,

  // Geöffnete Wochentage: 0 = So, 1 = Mo … 6 = Sa
  openDays: [1, 2, 3, 4, 5],

  // Zusätzlich geschlossene Tage (Feiertage, Betriebsurlaub), Format JJJJ-MM-TT
  closedDates: [
    '2026-12-24', '2026-12-25', '2026-12-26', '2026-12-31',
    '2027-01-01',
  ],

  // Mindestvorlauf für Buchungen am selben Tag (Minuten)
  leadMinutes: 60,

  // Wie viele Monate im Voraus gebucht werden kann (0 = nur aktueller Monat)
  monthsAhead: 3,

  // Schutz vor Spam: max. Buchungsversuche pro IP-Adresse und Stunde
  maxBookingsPerHour: 5,

  // Buchungen werden so viele Tage nach dem Termin gelöscht (Datensparsamkeit)
  retentionDays: 90,
};
