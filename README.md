# E.M Reifenservice – Webseite mit Terminbuchung

Wie alles zusammenhängt (Server, Cloudflare, DNS, Sicherung, offene Punkte), steht in der [Systemdokumentation](DOKUMENTATION.md).

Webseite (Entwurf B2) mit eigenem Buchungs-Backend. Keine externen Pakete: nur Node.js ≥ 22.13 (nutzt das eingebaute `node:sqlite`).

## Starten

```bash
cp .env.example .env      # ADMIN_PASSWORD setzen!
npm start                 # http://localhost:5173
```

- Webseite: `/`
- Termin-Übersicht: `/admin` (Benutzer/Passwort aus `.env`)

## Einstellungen

Alle Betriebsdaten stehen **nur** in `config.js` und werden automatisch in Webseite, Admin-Seite und E-Mails eingesetzt:

- `business`: Name, Ort, Adresse, Telefon, WhatsApp, E-Mail, Website, Öffnungszeiten, Satz unter der Überschrift
- `services`: Leistungen mit Name, Beschreibung, Preis und optional Preistabellen (`tables`) und enthaltenen Arbeiten (`included`) (Abschnitt „Leistungen“, Laufband, Buchungsformular und Mails), dazu `slug` und `page` für die eigene Seite unter `/leistungen/…` und `bookable: false` für Leistungen ohne Online-Buchung
- `reviews`: Google-Bewertungen (ab zwei Einträgen als Karussell) und Kundenfotos (Dateien in `public/bilder`)

In den HTML-Dateien stehen dafür Platzhalter wie `{{name}}` (Text) oder `{{{serviceList}}}` (fertiges HTML), die der Server beim Ausliefern ersetzt (`renderHtml` in `server.js`). Texte, die nur einmal vorkommen (z. B. „So läuft's“), stehen direkt in `public/index.html`.

Außerdem in `config.js`: Uhrzeiten pro Wochentag (`timesByDay`), Kapazität pro Uhrzeit (Hebebühnen), Feiertage/Urlaub, Vorlauf, Buchungszeitraum, Termindauer, Spam-Limit, Löschfrist.

## E-Mails

Eigener SMTP-Versand ohne Zusatzpakete (`mailer.js`). Zugangsdaten in `.env` (siehe `.env.example`).

| Anlass | Empfänger | Inhalt |
|---|---|---|
| Neue Buchung | Kunde (nur wenn die freiwillige E-Mail angegeben ist) | Bestätigung + Kalenderdatei (.ics, mit Erinnerung 2 h vorher) |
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
| `backup.js` | tägliche Sicherung der Datenbank |
| `mailer.js` / `emails.js` | SMTP-Versand / Mail-Texte + Kalenderdatei |
| `dev/` | Test-SMTP-Server und Mail-Test |
| `config.js` | Betriebseinstellungen |
| `public/` | Webseite (HTML, CSS, JS) + Admin-Skripte |
| `admin/` | Anmeldeseite und Admin-Seite (Termine nur nach Anmeldung) |
| `data/bookings.db` | SQLite-Datenbank (wird automatisch angelegt) |

## API

| Methode | Pfad | Zweck |
|---|---|---|
| GET | `/api/config` | Leistungen, Uhrzeiten, Buchungszeitraum |
| GET | `/api/availability?month=JJJJ-MM` | freie Uhrzeiten je Tag |
| POST | `/api/bookings` | Termin buchen (JSON): `service`, `date`, `time`, `name`, `phone`, freiwillig `email`, `plate`, `message` |
| POST | `/api/admin/login`, `/api/admin/logout` | An- und Abmelden (Sitzungs-Cookie, 12 Stunden oder mit „Angemeldet bleiben“ 90 Tage) |
| GET, POST, DELETE | `/api/admin/push` | Push-Schlüssel abfragen, Gerät an- und abmelden (Login) |
| POST | `/api/admin/push/test` | Testnachricht an ein Gerät (Login) |
| GET, POST | `/api/admin/calendar` | Adresse des Kalender-Abos abfragen, erneuern (Login) |
| GET | `/kalender/<geheim>.ics` | Kalender-Abo: Termine ohne Kundendaten |
| GET | `/api/admin/bookings?from=JJJJ-MM-TT` | Termine (Login) |
| POST | `/api/admin/bookings/:id/cancel` | Termin stornieren (Login) |

## Schutzmaßnahmen

- Überbuchung: Prüfen + Eintragen in einer Transaktion
- Serverseitige Prüfung von Datum, Öffnungszeit, Vorlauf, Pflichtfeldern
- Spam: Honeypot-Feld + Limit pro IP/Stunde
- Admin mit Anmeldeseite und Sitzungs-Cookie (HttpOnly, SameSite=Strict; nur über HTTPS betreiben!), nach 10 falschen Passwörtern 15 Minuten Sperre pro IP
- Security-Header (CSP, X-Frame-Options …)
- Automatische Löschung alter Buchungen nach `retentionDays`

## Homeserver (Docker)

Läuft als Container `reifenservice` auf dem Homeserver unter `~/reifenservice` (Port 5173).

- Update vom PC aus: `./deploy.sh` (Git Bash) – überträgt den aktuellen Stand, `.env` und `data/` auf dem Server bleiben.
- Admin-Passwort anzeigen: `ssh thomas@192.168.178.146 "grep ADMIN_PASSWORD ~/reifenservice/.env"`
- Logs: `ssh thomas@192.168.178.146 "cd ~/reifenservice && docker compose logs -f"`
- Mails aktivieren: SMTP-Daten in `~/reifenservice/.env` eintragen, dann `docker compose up -d`.

## Sicherung

Der Server legt jeden Tag eine geprüfte Kopie der Buchungen an: `data/backups/bookings-JJJJ-MM-TT.db`, dazu eine Kopie in `BACKUP_HOST_DIR` (zweite Festplatte). Aufgehoben werden `backupDays` Tage (`config.js`).

Prüfen, ob es läuft: `docker compose logs reifenservice | grep Sicherung`

Wiederherstellen (auf dem Server in `~/reifenservice`, Datum anpassen). Buchungen nach der Sicherung gehen dabei verloren:

```bash
docker compose stop reifenservice
mkdir -p data/vorher && mv data/bookings.db* data/vorher/
cp data/backups/bookings-JJJJ-MM-TT.db data/bookings.db
docker compose start reifenservice
```

## Cloudflare Tunnel

Macht die Seite unter der Domain per HTTPS erreichbar, ohne Ports am Router zu öffnen.

1. Domain bei Cloudflare hinzufügen und die Nameserver beim Registrar umstellen.
2. Im Cloudflare-Dashboard einen Tunnel anlegen, Ziel: `http://reifenservice:5173`.
3. Auf dem Server `~/reifenservice/tunnel.env` mit `TUNNEL_TOKEN=...` anlegen (`chmod 600`).
4. In `~/reifenservice/.env`: `TRUST_PROXY=cloudflare` und `COMPOSE_PROFILES=tunnel`.
5. `website` in `config.js` auf die Domain setzen, dann `./deploy.sh`.

Logs: `docker compose logs -f tunnel`

## Online stellen (ohne Homeserver)

Braucht einen Host, der Node.js dauerhaft laufen lässt **und eine beschreibbare Festplatte** hat (für die SQLite-Datei):
z. B. Uberspace, Hetzner-VPS, Render/Railway mit Persistent Disk.
Hinter einem Reverse-Proxy (nginx, Caddy, Render …) `TRUST_PROXY=1` setzen, damit das Spam-Limit die echte Besucher-IP sieht.
`data/` regelmäßig sichern.
