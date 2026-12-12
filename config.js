// Betriebseinstellungen für die Terminbuchung. Nach Änderungen den Server neu starten.
module.exports = {
  timeZone: 'Europe/Berlin',

  // Betriebsdaten für E-Mails und Kalendereintrag
  business: {
    name: '[NAME] Reifen',
    address: '[Straße Nr.], [PLZ Ort]',
    phone: '[0000 000000]',
    website: 'https://[domain.de]',
  },

  // Dauer eines Termins im Kalendereintrag (Minuten)
  appointmentMinutes: 60,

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
  capacityPerSlot: 2,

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
