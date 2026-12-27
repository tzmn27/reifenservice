// Zentrale Einstellungen: Betriebsdaten, Leistungen und Terminbuchung.
// Alles hier erscheint automatisch auf der Webseite, in der Admin-Seite und in den E-Mails.
// Mit `npm run dev` startet der Server nach dem Speichern von selbst neu – dann Seite neu laden.
module.exports = {
  timeZone: 'Europe/Berlin',

  // ---------- Betriebsdaten ----------
  business: {
    name: 'E.M Reifenservice',                 // Logo, Seitentitel, Fußzeile, Mails
    town: 'Weitershain',                         // Ort in Überschrift und Seitentitel
    street: 'Sonnenstraße 6',
    zipCity: '35305 Grünberg',
    phone: '01729122481',
    whatsapp: '491729122481',              // mit Ländervorwahl, nur Ziffern. Leer lassen = kein WhatsApp-Button
    email: '[mail@domain.de]',             // Kontaktadresse in der Fußzeile
    website: 'https://reifenservice-em.de',        // ohne / am Ende
    hours: [                               // Öffnungszeiten, eine Zeile pro Eintrag
      'Mo–Fr 16:30–22:00',
      'Sa 09:00–13:00',
    ],
    // Ein Satz unter der großen Überschrift
    tagline: "Platt? Wir machen's glatt!",
  },

  // ---------- Leistungen ----------
  // Nur hier pflegen: gilt für den Abschnitt „Leistungen“, das Laufband, das Buchungsformular und die Mails.
  // short: Kurzname für das Laufband unter der Überschrift (optional)
  services: [
    { name: 'Reifenmontage', description: 'Neue Reifen auf deine Felgen: alten Reifen abziehen, neuen aufziehen, wuchten, neues Gummiventil.', price: 'ab 15,00 € pro Reifen' },
    { name: 'Räderwechsel', description: 'Komplette Räder tauschen, zum Beispiel Sommer gegen Winter. Die Reifen bleiben auf den Felgen.', price: 'auf Anfrage' },
    { name: 'Reifenreparatur', short: 'Reparatur', description: 'Loch im Reifen? Wir sehen ihn uns an und flicken ihn, wenn es sicher möglich ist.', price: 'auf Anfrage' },
    { name: 'Räderwechsel + Einlagerung', short: 'Einlagerung', description: 'Räder tauschen und den anderen Satz bis zur nächsten Saison bei uns lagern.', price: 'auf Anfrage' },
    { name: 'Neureifen / Beratung', short: 'Neureifen', description: 'Beratung zu Größe, Marke und Saison.', price: 'auf Anfrage' },
  ],

  // ---------- Preisliste ----------
  // Abschnitt „Preise“. Ändert sich der kleinste Montagepreis, auch „ab …“ bei der Reifenmontage oben anpassen.
  prices: {
    validFrom: '01.12.2026',
    // rows: [Bezeichnung, pro Reifen, pro Satz (4)]
    tables: [
      { title: 'Reifenmontage', rows: [
        ['Bis 14 Zoll', '15,00 €', '60,00 €'],
        ['15–17 Zoll', '17,50 €', '70,00 €'],
        ['18–20 Zoll', '20,00 €', '80,00 €'],
      ] },
      { title: 'Aufpreis für Runflat-Reifen', rows: [
        ['Bis 16 Zoll', '+3,00 €', '+12,00 €'],
        ['17–20 Zoll', '+4,00 €', '+16,00 €'],
      ] },
      { title: 'Altreifenentsorgung', rows: [
        ['Alle Größen', '5,00 €', '20,00 €'],
      ] },
    ],
    included: ['Reifen abziehen', 'Reifen aufziehen', 'Räder wuchten', 'Neue Gummiventile'],
  },

  // ---------- Kundenbewertungen ----------
  // Nur echte Bewertungen, Wortlaut unverändert. Rating, Anzahl und Stand ab und zu mit dem Google-Profil abgleichen.
  reviews: {
    url: 'https://maps.app.goo.gl/jdepW2rR7A5CdvuE9',
    rating: '5,0',
    count: 29,
    asOf: '27.12.2026',
    items: [
      { name: 'City-MiniCar Grünberg', text: 'Sehr freundlicher Kontakt, zuverlässige und schnelle Arbeit sowie ein super Service.' },
      // { name: 'Name wie bei Google', text: 'Text der Bewertung' },
    ],
    // Bilder in public/bilder ablegen. Nur eigene Fotos oder solche, bei denen der Kunde zugestimmt hat.
    photos: [
      // { file: 'beispiel.jpg', alt: 'Was auf dem Bild zu sehen ist' },
    ],
  },

  // ---------- Terminbuchung ----------
  // Dauer eines Termins im Kalendereintrag (Minuten)
  appointmentMinutes: 60,

  // Startzeiten der Termine pro Wochentag: 0 = So, 1 = Mo … 6 = Sa. Fehlt ein Tag, ist er geschlossen.
  // Passend zu den Öffnungszeiten oben (business.hours) halten.
  timesByDay: {
    1: ['16:30', '17:30', '18:30', '19:30', '20:30'],
    2: ['16:30', '17:30', '18:30', '19:30', '20:30'],
    3: ['16:30', '17:30', '18:30', '19:30', '20:30'],
    4: ['16:30', '17:30', '18:30', '19:30', '20:30'],
    5: ['16:30', '17:30', '18:30', '19:30', '20:30'],
    6: ['09:00', '10:00', '11:00', '12:00'],
  },

  // Buchungen pro Uhrzeit (z. B. Anzahl Hebebühnen)
  capacityPerSlot: 1,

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

  // Tägliche Sicherungen, die aufgehoben werden. Gelöschte Buchungen stecken so lange noch in den Sicherungen.
  backupDays: 14,
};
