// Zentrale Einstellungen: Betriebsdaten, Leistungen und Terminbuchung.
// Alles hier erscheint automatisch auf der Webseite, in der Admin-Seite und in den E-Mails.
// Mit `npm run dev` startet der Server nach dem Speichern von selbst neu – dann Seite neu laden.
module.exports = {
  timeZone: 'Europe/Berlin',

  // ---------- Betriebsdaten ----------
  business: {
    owner: 'Eduard März',                  // Betreiber mit vollem Namen, für Impressum und Datenschutzerklärung
    // Nur falls vorhanden, sonst leer lassen. Erscheint im Impressum:
    vatId: '',                             // Umsatzsteuer-ID (DE…) oder Wirtschafts-ID, nicht die Steuernummer
    chamber: '',                           // zuständige Handwerkskammer
    profession: '',                        // Berufsbezeichnung und Staat, der sie verliehen hat
    name: 'E.M Reifenservice',                 // Logo, Seitentitel, Fußzeile, Mails
    town: 'Weitershain',                         // Ort in Überschrift und Seitentitel
    street: 'Sonnenstraße 6',
    zipCity: '35305 Grünberg',
    phone: '01729122481',
    whatsapp: '491729122481',              // mit Ländervorwahl, nur Ziffern. Leer lassen = kein WhatsApp-Button
    email: 'Eduard.maerz4@gmail.com',     // Kontaktadresse in der Fußzeile
    website: 'https://reifenservice-em.de',        // ohne / am Ende
    hours: [                               // Öffnungszeiten, eine Zeile pro Eintrag
      'Mo–Fr 16:30–22:00',
      'Sa 09:00–13:00',
    ],
    // Wichtigste Leistungen: steht vor dem Ort im Seitentitel (Google) und über der großen Überschrift
    headline: 'Reifenwechsel & Reifenmontage',
    // Ein Satz unter der großen Überschrift
    tagline: "Platt? Wir machen's glatt!",
  },

  // ---------- Leistungen ----------
  // Nur hier pflegen: gilt für den Abschnitt „Leistungen“, das Laufband, das Buchungsformular und die Mails.
  // short: Kurzname für das Laufband unter der Überschrift (optional)
  // tables und included (optional): Preistabellen und enthaltene Arbeiten, stehen direkt unter der Leistung.
  // rows: [Bezeichnung, pro Reifen, pro Satz (4)]. Ändert sich der kleinste Montagepreis, auch „ab …“ anpassen.
  pricesValidFrom: '01.12.2026',
  services: [
    {
      name: 'Reifenmontage',
      description: 'Neue Reifen auf deine vorhandenen Felgen.',
      price: 'ab 15,00 € pro Reifen',
      tables: [
        { title: 'Montagepreise', rows: [
          ['Bis 14 Zoll', '15,00 €', '60,00 €'],
          ['15–17 Zoll', '17,50 €', '70,00 €'],
          ['18–20 Zoll', '20,00 €', '80,00 €'],
        ] },
        { title: 'Aufpreis für Runflat-Reifen', rows: [
          ['Bis 16 Zoll', '+3,00 €', '+12,00 €'],
          ['17–20 Zoll', '+4,00 €', '+16,00 €'],
        ] },
      ],
      included: ['Reifen abziehen', 'Reifen aufziehen', 'Räder wuchten', 'Neue Gummiventile'],
    },
    { name: 'Altreifenentsorgung', short: 'Entsorgung', description: 'Wir entsorgen deine alten Reifen. Ein Satz mit 4 Reifen kostet 20,00 €.', price: '5,00 € pro Reifen' },
    { name: 'Räderwechsel', description: 'Reifenwechsel zur neuen Saison: Wir tauschen komplette Räder, zum Beispiel Sommer gegen Winter. Die Reifen bleiben auf den Felgen.', price: '20,00 € pro Satz (4)' },
    { name: 'Einlagerung', description: 'Wir lagern deine Räder bis zur nächsten Saison.', price: '50,00 € pro Satz und Saison' },
    { name: 'Reifenreparatur', short: 'Reparatur', description: 'Loch im Reifen? Wir sehen ihn uns an und flicken ihn, wenn es sicher möglich ist.', price: '20,00 € pro Reifen' },
    { name: 'Neureifen / Beratung', short: 'Neureifen', description: 'Beratung zu Größe, Marke und Saison.', price: 'auf Anfrage' },
  ],

  // ---------- Kundenbewertungen ----------
  // Nur echte Bewertungen, Wortlaut unverändert. Rating, Anzahl und Stand ab und zu mit dem Google-Profil abgleichen.
  reviews: {
    url: 'https://maps.app.goo.gl/jdepW2rR7A5CdvuE9',
    rating: '5,0',
    count: 29,
    asOf: '27.12.2026',
    // Ab zwei Einträgen wird daraus ein Karussell zum Blättern.
    items: [
      { name: 'Dennis D.', text: 'Werkstatt meines Vertrauens. Tolle Mitarbeiter, schnelle Hilfe, faire Preise. Sehr zu empfehlen. Mit freundlichen Grüßen' },
      { name: 'City-MiniCar Grünberg', text: 'Ich bin schon mehrfach zum Reifenwechsel hier gewesen und jedes Mal absolut zufrieden! Sehr freundlicher Kontakt, zuverlässige und schnelle Arbeit sowie ein super Service. Man merkt, dass hier mit Erfahrung und Sorgfalt gearbeitet wird. […]' },
      { name: 'Fatih A.', text: 'Super Service, top Beratung und saubere Arbeit. Jederzeit wieder, bin sehr zufrieden. Danke an die Jungs' },
      { name: 'Gabi A.', text: 'Sehr freundlicher und hilfsbereiter Service! Der Preis war wirklich fair und die ganze Abwicklung war unkompliziert, schnell und professionell. Ich konnte sogar währenddessen vor Ort warten und alles war sehr schnell erledigt. […]' },
      { name: 'Ozan K.', text: 'Mitten in der Nacht hat er irgendwo im nirgendwo meinen Reifen gewechselt weil ich nen platten hatte. Super zuverlässig 👍🏽' },
      // { name: 'Vorname N.', text: 'Text der Bewertung' },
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
