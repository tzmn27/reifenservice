# [NAME] Reifen – Webseite mit Terminbuchung

Webseite (Entwurf B2) mit eigenem Buchungs-Backend. Keine externen Pakete: nur Node.js ≥ 22.13 (nutzt das eingebaute `node:sqlite`).

## Starten

```bash
cp .env.example .env      # ADMIN_PASSWORD setzen!
npm start                 # http://localhost:5173
```

- Webseite: `/`
- Termin-Übersicht: `/admin` (Benutzer/Passwort aus `.env`)

## Einstellungen

`config.js`: Betriebsdaten (Name, Adresse, Telefon für Mails), Leistungen, Uhrzeiten, Kapazität pro Uhrzeit (Hebebühnen), Öffnungstage, Feiertage/Urlaub, Vorlauf, Buchungszeitraum, Termindauer, Spam-Limit, Löschfrist.

## E-Mails

Eigener SMTP-Versand ohne Zusatzpakete (`mailer.js`). Zugangsdaten in `.env` (siehe `.env.example`).

| Anlass | Empfänger | Inhalt |
|---|---|---|
| Neue Buchung | Kunde (nur wenn E-Mail angegeben) | Bestätigung + Kalenderdatei (.ics, mit Erinnerung 2 h vorher) |
| Neue Buchung | Betrieb (`SHOP_EMAIL`) | alle Angaben, „Antworten“ geht direkt an den Kunden |
| Storno im Admin | Kunde | Absage + Kalender-Absage |

- Fehlgeschlagene Mails werden nach 1, 5 und 30 min erneut versucht (Ergebnis im Server-Log). Die Buchung selbst klappt auch, wenn der Mailserver gerade nicht erreichbar ist.
- Absenderadresse (`MAIL_FROM`) muss zum SMTP-Konto passen, sonst landen Mails im Spam (SPF/DKIM der Domain beim Mail-Anbieter einrichten).
- Lokal testen: `node dev/fake-smtp.js 2525 none` und in `.env` `SMTP_HOST=localhost`, `SMTP_PORT=2525`, `SMTP_SECURE=none` – Mails landen als `.eml` in `data/mails/`.
- Automatischer Test aller Verbindungsarten: `node dev/test-mail.js` (braucht `dev/cert.pem` + `dev/key.pem`, z. B. per `openssl req -x509 -newkey rsa:2048 -nodes -keyout dev/key.pem -out dev/cert.pem -days 7 -subj "/CN=localhost" -addext "subjectAltName=DNS:localhost"`).

## Aufbau

| Pfad | Inhalt |
|---|---|
| `server.js` | HTTP-Server, API, Datenbank |
| `mailer.js` / `emails.js` | SMTP-Versand / Mail-Texte + Kalenderdatei |
| `dev/` | Test-SMTP-Server und Mail-Test |
| `config.js` | Betriebseinstellungen |
| `public/` | Webseite (HTML, CSS, JS) + Admin-Skripte |
| `admin/index.html` | Admin-Seite (nur mit Login ausgeliefert) |
| `data/bookings.db` | SQLite-Datenbank (wird automatisch angelegt) |

## API

| Methode | Pfad | Zweck |
|---|---|---|
| GET | `/api/config` | Leistungen, Uhrzeiten, Buchungszeitraum |
| GET | `/api/availability?month=JJJJ-MM` | freie Uhrzeiten je Tag |
| POST | `/api/bookings` | Termin buchen (JSON) |
| GET | `/api/admin/bookings?from=JJJJ-MM-TT` | Termine (Login) |
| POST | `/api/admin/bookings/:id/cancel` | Termin stornieren (Login) |

## Schutzmaßnahmen

- Überbuchung: Prüfen + Eintragen in einer Transaktion
- Serverseitige Prüfung von Datum, Öffnungszeit, Vorlauf, Pflichtfeldern
- Spam: Honeypot-Feld + Limit pro IP/Stunde
- Admin per Basic Auth (nur über HTTPS betreiben!)
- Security-Header (CSP, X-Frame-Options …)
- Automatische Löschung alter Buchungen nach `retentionDays`

## Online stellen

Braucht einen Host, der Node.js dauerhaft laufen lässt **und eine beschreibbare Festplatte** hat (für die SQLite-Datei):
z. B. Uberspace, Hetzner-VPS, Render/Railway mit Persistent Disk.
Hinter einem Reverse-Proxy (nginx, Caddy, Render …) `TRUST_PROXY=1` setzen, damit das Spam-Limit die echte Besucher-IP sieht.
`data/` regelmäßig sichern.
