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
    // Text unter dem Link in der Google-Suche, höchstens etwa 155 Zeichen
    description: 'Reifenmontage, Räderwechsel, Einlagerung, Reifenreparatur und Pannenhilfe in Grünberg-Weitershain. Preise ansehen und Termin online buchen.',
    // Ein Satz unter der großen Überschrift
    tagline: "Platt? Wir machen's glatt!",
  },

  // ---------- Leistungen ----------
  // Nur hier pflegen: gilt für den Abschnitt „Leistungen“, das Laufband, das Buchungsformular und die Mails.
  // short: Kurzname für das Laufband unter der Überschrift (optional)
  // bookable: false = nicht online buchbar, nur telefonisch
  // slug und page: eigene Seite der Leistung für Google, z. B. /leistungen/reifenmontage. slug danach nicht mehr ändern.
  // Preise in page.faq stehen als Text da: bei einer Preisänderung mit anpassen.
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
      slug: 'reifenmontage',
      page: {
        title: 'Reifenmontage',
        text: [
          'Wir ziehen die alten Reifen von deinen Felgen, montieren die neuen und wuchten die Räder. Neue Gummiventile sind im Preis enthalten.',
          'Der Preis richtet sich nach der Reifengröße. Für Runflat-Reifen kommt ein Aufpreis dazu, weil ihre Flanken steifer sind und die Montage aufwendiger ist.',
        ],
        faq: [
          ['Was kostet die Reifenmontage?', 'Ab 15,00 € pro Reifen, also ab 60,00 € für einen Satz mit 4 Reifen. Alle Preise stehen oben in der Tabelle.'],
          ['Warum müssen Räder gewuchtet werden?', 'Ungleich verteiltes Gewicht macht sich als Vibration im Lenkrad bemerkbar und nutzt Reifen und Fahrwerk schneller ab. Beim Wuchten wird es mit kleinen Gewichten ausgeglichen.'],
          ['Woran erkenne ich die Zollgröße?', 'An der Zahl hinter dem R auf der Reifenflanke. Bei 205/55 R 16 sind es 16 Zoll.'],
        ],
      },
    },
    {
      name: 'Altreifenentsorgung', short: 'Entsorgung',
      description: 'Wir entsorgen deine alten Reifen. Ein Satz mit 4 Reifen kostet 20,00 €.',
      price: '5,00 € pro Reifen',
      slug: 'altreifenentsorgung',
      page: {
        title: 'Altreifen entsorgen',
        text: [
          'Alte Reifen gehören nicht in den Hausmüll. Bei uns kannst du sie abgeben, wir kümmern uns um die Entsorgung.',
          'Am einfachsten geht das zusammen mit der Montage neuer Reifen: Dann bleiben die alten gleich hier.',
        ],
        faq: [
          ['Was kostet es, Altreifen zu entsorgen?', '5,00 € pro Reifen, ein Satz mit 4 Reifen kostet 20,00 €.'],
          ['Wann ist ein Reifen reif für die Entsorgung?', 'Spätestens bei weniger als 1,6 mm Profil darf er nicht mehr gefahren werden. Auch Risse, Beulen oder Schäden an der Flanke sind ein Grund, ihn auszutauschen.'],
        ],
      },
    },
    {
      name: 'Räderwechsel',
      description: 'Reifenwechsel zur neuen Saison: Wir tauschen komplette Räder, zum Beispiel Sommer gegen Winter. Die Reifen bleiben auf den Felgen.',
      price: '20,00 € pro Satz (4)',
      slug: 'raederwechsel',
      page: {
        title: 'Räderwechsel und Reifenwechsel',
        text: [
          'Zweimal im Jahr steht der Wechsel an: Winterräder runter, Sommerräder drauf, oder umgekehrt. Wir tauschen alle vier Räder komplett mit Felge.',
          'Umgangssprachlich heißt das meist Reifenwechsel. Müssen dagegen neue Reifen auf deine Felgen gezogen werden, ist das eine Reifenmontage.',
        ],
        faq: [
          ['Was kostet der Räderwechsel?', '20,00 € für einen Satz mit 4 Rädern.'],
          ['Wann sollte ich auf Winterreifen wechseln?', 'Als Faustregel gilt „von O bis O“, also von Oktober bis Ostern. In Deutschland gibt es kein festes Datum: Bei Glatteis, Schneeglätte, Schneematsch, Eis- oder Reifglätte sind Winterreifen Pflicht.'],
          ['Wie viel Profil brauchen meine Reifen?', 'Vorgeschrieben sind mindestens 1,6 mm. Empfohlen werden oft 3 mm bei Sommerreifen und 4 mm bei Winterreifen.'],
          ['Muss ich die Radschrauben nachziehen?', 'Lass den festen Sitz nach etwa 50 Kilometern prüfen. Das wird nach jedem Räderwechsel empfohlen.'],
        ],
      },
    },
    {
      name: 'Einlagerung',
      description: 'Wir lagern deine Räder bis zur nächsten Saison.',
      price: '50,00 € pro Satz und Saison',
      slug: 'einlagerung',
      page: {
        title: 'Reifen einlagern',
        text: [
          'Kein Platz in Keller oder Garage? Wir lagern deine Sommer- oder Winterräder, bis du sie wieder brauchst.',
          'Das passt gut zum Räderwechsel: Du kommst mit dem einen Satz und fährst mit dem anderen nach Hause.',
        ],
        faq: [
          ['Was kostet die Einlagerung?', '50,00 € pro Satz und Saison.'],
          ['Kann ich Räderwechsel und Einlagerung verbinden?', 'Ja. Buche online den Räderwechsel und sag uns vor Ort oder am Telefon, dass wir den anderen Satz einlagern sollen.'],
        ],
      },
    },
    {
      name: 'Reifenreparatur', short: 'Reparatur',
      description: 'Loch im Reifen? Wir sehen ihn uns an und flicken ihn, wenn es sicher möglich ist.',
      price: '20,00 € pro Reifen',
      slug: 'reifenreparatur',
      page: {
        title: 'Reifenreparatur',
        text: [
          'Eine Schraube oder ein Nagel im Reifen heißt nicht immer, dass du einen neuen brauchst. Wir sehen uns den Schaden an und sagen dir ehrlich, ob sich der Reifen sicher flicken lässt.',
          'Zieh einen Fremdkörper am besten nicht selbst heraus, sonst verliert der Reifen die Luft oft sofort.',
        ],
        faq: [
          ['Was kostet es, einen Reifen zu flicken?', '20,00 € pro Reifen.'],
          ['Welche Schäden lassen sich nicht reparieren?', 'Schäden an der Flanke oder an der Schulter des Reifens. Auch ein Reifen, der ohne Luft gefahren wurde, ist oft innen beschädigt und muss dann ersetzt werden.'],
          ['Mein Reifen verliert langsam Luft, was kann das sein?', 'Häufig ist es ein kleiner Fremdkörper im Profil, ein undichtes Ventil oder eine undichte Stelle an der Felge. Lass es bald prüfen und fahr nicht mit zu wenig Luft.'],
        ],
      },
    },
    {
      name: 'Neureifen / Beratung', short: 'Neureifen',
      description: 'Beratung zu Größe, Marke und Saison.',
      price: 'auf Anfrage',
      slug: 'neureifen',
      page: {
        title: 'Neue Reifen und Beratung',
        text: [
          'Sommer-, Winter- oder Ganzjahresreifen, Marke oder günstig? Wir beraten dich, was zu deinem Auto und deiner Fahrweise passt.',
          'Bring am besten den Fahrzeugschein mit oder halte die Reifengröße bereit.',
        ],
        faq: [
          ['Wo finde ich meine Reifengröße?', 'Seitlich auf dem Reifen, zum Beispiel 205/55 R 16. Im Fahrzeugschein steht sie in den Feldern 15.1 und 15.2.'],
          ['Wie alt ist mein Reifen?', 'Das zeigt die DOT-Nummer auf der Flanke. Die letzten vier Ziffern stehen für Woche und Jahr: 2324 heißt Woche 23 im Jahr 2024.'],
          ['Sind Ganzjahresreifen eine gute Wahl?', 'Für wenige Kilometer und milde Winter oft ja. Wer viel fährt oder häufig auf Schnee unterwegs ist, fährt mit Sommer- und Winterreifen meist besser.'],
        ],
      },
    },
    {
      name: 'Pannenhilfe',
      description: 'Reifenpanne unterwegs? Ruf uns an und sag uns, wo du stehst.',
      price: 'auf Anfrage',
      bookable: false,   // nicht im Buchungsformular, stattdessen Hinweis auf das Telefon
      slug: 'pannenhilfe',
      page: {
        title: 'Pannenhilfe bei Reifenpanne',
        text: [
          'Reifen platt und du kommst nicht weiter? Ruf uns an und sag uns, wo du stehst, welches Auto du fährst und welche Reifengröße du hast. Wir sagen dir gleich, ob und wann wir helfen können.',
          'Die Reifengröße steht seitlich auf dem Reifen, zum Beispiel 205/55 R 16.',
        ],
        faq: [
          ['Was tun bei einer Reifenpanne?', 'Warnblinker einschalten, möglichst weit rechts halten und die Warnweste anziehen. Stell das Warndreieck auf und warte abseits der Fahrbahn, auf der Autobahn hinter der Leitplanke. Ruf dann an. Bei Gefahr oder Verletzten wähle die 112.'],
          ['Kann ich mit einem platten Reifen weiterfahren?', 'Nein, dabei gehen Reifen und oft auch die Felge kaputt. Nur Reifen mit Notlaufeigenschaften (Runflat) erlauben ein kurzes, langsames Weiterfahren nach Vorgabe des Herstellers.'],
          ['Was kostet die Pannenhilfe?', 'Das hängt von Ort und Aufwand ab. Den Preis nennen wir dir am Telefon.'],
        ],
      },
    },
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
    // Urlaub 09.01. bis 15.01.2027
    '2027-01-09', '2027-01-10', '2027-01-11', '2027-01-12', '2027-01-13', '2027-01-14', '2027-01-15',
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
