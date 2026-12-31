# Systemdokumentation – E.M Reifenservice

Stand: 31.12.2026. Beschreibt, was wo läuft, warum es so gebaut ist und wie man es betreibt.
Entwickler-Details (API, Mailtest, lokaler Start) stehen in der [README](README.md).

**Pflege:** Jede Änderung an Technik, Server, Cloudflare, DNS oder Konten kommt im selben Commit hier hinein, dazu eine Zeile ins [Änderungsprotokoll](#12-änderungsprotokoll). Passwörter und Tokens gehören nie in diese Datei, nur der Ort, an dem sie liegen.

## 1. Überblick

Webseite mit Online-Terminbuchung für einen Reifenservice. Sie läuft auf dem eigenen Homeserver und ist über einen Cloudflare Tunnel unter <https://reifenservice-em.de> erreichbar.

```
Besucher ──HTTPS──> Cloudflare ──> Access-Login (nur bis zum Livegang)
                                        │
                                  Cloudflare Tunnel (vom Server aus aufgebaut)
                                        │
Homeserver "zimmernetz":  Container reifenservice-tunnel ──HTTP──> Container reifenservice:5173
                                                                        │
                                                     SQLite data/bookings.db ──täglich──> interne Platte + USB-Platte
```

**Status:** noch nicht öffentlich. Der Zugang ist auf freigegebene E-Mail-Adressen beschränkt, siehe [Offene Punkte](#11-offene-punkte).

## 2. Wo liegt was

| Was | Ort |
|---|---|
| Quellcode | GitHub `tzmn27/reifenservice` (privat), Branch `main` |
| Laufende Seite | Homeserver, `~/reifenservice` (Benutzer `thomas`) |
| Buchungen | Homeserver, `~/reifenservice/data/bookings.db` |
| Sicherungen | `~/reifenservice/data/backups` und `/srv/serverdisk/reifenservice-backup` (USB-Platte) |
| Domain | bei Hetzner registriert. Nur die Domain, kein Webhosting und kein Postfach (Stand 27.12.2026) |
| DNS, HTTPS, Tunnel, Login | Cloudflare (kostenloser Tarif) |

**Geheimnisse** (nicht in Git):

| Geheimnis | Ort |
|---|---|
| Admin-Passwort, später SMTP-Zugang | Server: `~/reifenservice/.env` (Rechte 600) |
| Tunnel-Token | Server: `~/reifenservice/tunnel.env` (Rechte 600). Eigene Datei, damit die Webseite ihn nicht sieht |
| Schlüssel für Push-Nachrichten | Server: `~/reifenservice/data/vapid.json` (Rechte 600), entsteht beim ersten Start. Geht er verloren, muss jedes Gerät die Benachrichtigungen neu einschalten |
| Adresse des Kalender-Abos | Server: `~/reifenservice/data/calendar-token.txt` (Rechte 600), im Admin unter „Kalender“ abrufbar und erneuerbar |
| Admin-Passwort für lokale Tests | PC: `.env` im Projektordner. Ein anderes als auf dem Server |

Auf dem Server liegt außerdem `.env.bak-2026-12-20`, eine Kopie der `.env` von vor der Tunnel-Umstellung. Sie enthält das Admin-Passwort und kann weg, sobald sie niemand mehr braucht.

## 3. Homeserver

| | |
|---|---|
| Gerät | Laptop Lenovo 80HE, Core M-5Y71, rund 7 GB RAM |
| System | Ubuntu 26.04.1 LTS, Hostname `zimmernetz` |
| Adresse | `192.168.178.146` im Heimnetz, zusätzlich über Tailscale. SSH vom PC per Schlüssel |
| Docker | 29.1.3, Compose 2.40.3, startet mit dem System |
| Platten | intern 477 GB (davon 100 GB als `/`), USB 466 GB unter `/srv/serverdisk` |

**Container dieses Projekts** (`compose.yaml`):

| Container | Aufgabe | Port |
|---|---|---|
| `reifenservice` | Webseite, Buchung, Admin (Node 24, eigenes Image aus `Dockerfile`) | 5173, im Heimnetz ohne HTTPS erreichbar |
| `reifenservice-tunnel` | Verbindung zu Cloudflare (`cloudflare/cloudflared`) | keiner |

Auf demselben Server laufen unabhängig davon Nextcloud (mit MariaDB), Home Assistant, Syncthing und Samba. Dieses Projekt ändert daran nichts.

## 4. Domain und DNS

Domain `reifenservice-em.de`. Die Nameserver zeigen auf Cloudflare (`aarav` und `vivienne.ns.cloudflare.com`), gepflegt wird DNS nur dort.

| Eintrag | Ziel | Zweck |
|---|---|---|
| `@` und `www` | Cloudflare Tunnel (`….cfargotunnel.com`, Proxy an) | Webseite |
| `MX` | `www4.your-server.de` | Hetzner-Vorgabe, derzeit ohne Postfach dahinter |
| `SRV` (imaps, pop3s, submission), `autoconfig` | `mail.your-server.de` | Einrichtung von Mailprogrammen |
| `TXT` (SPF) | `v=spf1 +mx include:spf.your-server.de ~all` | nur Hetzner darf Mails der Domain verschicken |

Die früheren A- und AAAA-Einträge zum Hetzner-Webspace sind gelöscht. Kommen sie zurück, zeigt die Domain nicht mehr auf den Tunnel.

## 5. Cloudflare

Einstellungen liegen im Dashboard, nicht im Code.

- **Tunnel** `zimmernetz` (Zero Trust → Networks → Tunnels). Zwei „Published applications“: ohne Subdomain und mit `www`, beide auf `http://reifenservice:5173`. HTTP ist hier richtig, die Strecke bis zum Server verschlüsselt der Tunnel.
- **Access-Application** (Zero Trust → Access → Applications) für `reifenservice-em.de` und `www`. Anmeldung per **One-time PIN**, die Policy erlaubt nur einzeln eingetragene E-Mail-Adressen. Der Login „Cloudflare“ passt nicht, weil Besucher dafür ein Cloudflare-Konto bräuchten.
- **Access-Application** `Kalender-Abo` für `reifenservice-em.de/kalender` mit Policy „Bypass“ (Everyone), weil sich Kalender-Apps nicht anmelden können. Offen ist damit nur dieser Pfad, geschützt durch die geheime Adresse.
- **HTTPS:** Zertifikat von Cloudflare, `http://` wird auf `https://` umgeleitet.

`www` leitet zusätzlich die Webseite selbst auf die Hauptadresse um (`server.js`).

## 6. Anwendung

Node.js ohne fremde Pakete, Daten in SQLite (`node:sqlite`), Seite in einfachem HTML, CSS und JavaScript.

| Datei | Aufgabe |
|---|---|
| `config.js` | **einzige Stelle für Betriebsdaten**, Leistungen, Preise und Buchungsregeln |
| `server.js` | Webserver, API, Buchungslogik, Admin-Anmeldung |
| `backup.js` | tägliche Sicherung |
| `push.js` | Push-Nachrichten an die Admin-App, Test mit `node dev/test-push.js` |
| `emails.js`, `mailer.js` | Mailtexte mit Kalenderdatei, SMTP-Versand |
| `templates/leistung.html` | Vorlage für die Seiten der einzelnen Leistungen |
| `public/`, `admin/` | Webseite, Admin-Seite. Schriften (Barlow, SIL OFL) liegen in `public/fonts` |
| `dev/` | Testpostfach und Mailtest, wird nicht auf den Server übertragen |
| `compose.yaml`, `Dockerfile`, `deploy.sh` | Betrieb und Übertragung auf den Server |

**Buchungsregeln** (in `config.js` änderbar):

| Regel | Wert |
|---|---|
| Termine (`timesByDay`) | Mo–Fr stündlich 16:30 bis 20:30 Uhr; Sa stündlich 9 bis 12 Uhr |
| Buchungen pro Uhrzeit (`capacityPerSlot`) | 1 |
| Geschlossen (`closedDates`) | einzeln eingetragene Tage, muss jedes Jahr ergänzt werden |
| Vorlauf / Zeitraum | mindestens 60 Minuten / aktueller Monat plus 3 |
| Löschung alter Buchungen (`retentionDays`) | 90 Tage nach dem Termin |

Die angezeigten Öffnungszeiten (`business.hours`) sind getrennt von `timesByDay`. Bei Änderungen beides anpassen. Jede Leistung in `services` ist auch buchbar, außer mit `bookable: false` (Pannenhilfe, nur per Telefon). Die Preise (in `services`) und die Google-Bewertungen (`reviews`) werden von Hand gepflegt, es gibt keine Verbindung zu Google.

**Umgebungsvariablen** (`.env`, Vorlage `.env.example`):

| Variable | Bedeutung | Auf dem Server |
|---|---|---|
| `ADMIN_USER`, `ADMIN_PASSWORD` | Anmeldung `/admin` | gesetzt |
| `TRUST_PROXY` | woher die Besucher-IP kommt | `cloudflare` |
| `COMPOSE_PROFILES` | `tunnel` startet den Tunnel mit | `tunnel` |
| `BACKUP_HOST_DIR` | Ordner für die zweite Sicherung | `/srv/serverdisk/reifenservice-backup` |
| `SMTP_*`, `MAIL_FROM`, `SHOP_EMAIL` | Mailversand | **leer, Versand ist aus** |

**Admin-App (PWA):** `/admin` lässt sich auf dem Home-Bildschirm installieren und meldet neue Buchungen per Push-Nachricht. Voraussetzung sind HTTPS und auf dem iPhone mindestens iOS 16.4.

1. In Safari <https://reifenservice-em.de/admin> öffnen und „Teilen“ → „Zum Home-Bildschirm“ wählen.
2. Die App vom Home-Bildschirm öffnen und mit „Angemeldet bleiben“ anmelden. Die Anmeldung aus Safari gilt dort nicht.
3. „Benachrichtigungen“ → „Einschalten“, erlauben, dann „Test senden“.

**Kalender-Abo:** In der Admin-App unter „Kalender“ auf „Abonnieren“ tippen. Klappt das nicht, „Adresse kopieren“ und auf dem iPhone in den Einstellungen der Kalender-App als Kalenderabo hinzufügen. Neue Termine erscheinen und Stornos verschwinden, sobald der Kalender das Abo neu abruft. Wie oft, bestimmt das Gerät (`REFRESH-INTERVAL` bittet um 15 Minuten). Auf Android fehlt der Knopf, weil dort keine App solche Links öffnet. Stattdessen steht dort die Anleitung für Google Kalender am PC.

Zu den Nachrichten: Abmelden schaltet sie auf dem Gerät aus. Nach dem Ablauf der Sitzung kommen sie weiter.

**Suchmaschinen (SEO):** Seitentitel, Beschreibung, Canonical, Vorschau beim Teilen und die Betriebsangaben für Google (schema.org `TireShop`) entstehen aus `config.js`, ebenso `/robots.txt` und `/sitemap.xml`. `/index.html` leitet auf `/` um.

- **Leistungsseiten:** Jede Leistung mit `slug` und `page` in `services` hat eine eigene Seite, z. B. `/leistungen/reifenmontage`, und steht damit in der Sitemap. `slug` nach dem Livegang nicht mehr ändern, sonst laufen Google-Treffer ins Leere. Preise in den Fragen (`page.faq`) sind Text und müssen bei Änderungen mit angepasst werden.
- `business.description` ist der Text unter dem Google-Treffer der Startseite.
- `headline` steht im Seitentitel und über der großen Überschrift.
- `hours` in der Form „Mo–Fr 16:30–22:00“ schreiben, sonst fehlen die Zeiten in den Angaben für Google (Hinweis `[SEO]` im Log).
- `public/vorschau.png` (1200 × 630) ist ein festes Bild mit Name, Leistung und Ort. Ändert sich etwas davon, neu erstellen.
- Die Google-Sterne sind absichtlich nicht als Auszeichnung hinterlegt, Google lässt das für Bewertungen über den eigenen Betrieb nicht zu.

## 7. Sicherheit

| Schutz | Umsetzung |
|---|---|
| Heimnetz | keine offenen Ports am Router für dieses Projekt, Verbindung geht vom Server aus |
| Zugang vor dem Livegang | Cloudflare Access für alles außer `/kalender` |
| `/admin` | Anmeldeseite mit Benutzer und Passwort, Sitzung 12 Stunden (Neustart meldet ab) oder mit „Angemeldet bleiben“ 90 Tage (übersteht Neustarts, ein neues Passwort meldet alle Geräte ab), nach 10 falschen Versuchen 15 Minuten Sperre pro IP |
| Spam | verstecktes Formularfeld, höchstens 5 Buchungen pro IP und Stunde |
| Doppelbuchung | Prüfen und Eintragen in einer Datenbank-Transaktion |
| Browser | Content-Security-Policy, keine Inhalte von fremden Servern |
| Container | läuft ohne Root-Rechte (Benutzer 1000) |

Die Besucher-IP kommt aus `CF-Connecting-IP`. `X-Forwarded-For` ist hinter Cloudflare fälschbar und wird dort nicht benutzt.

## 8. Daten und Datenschutz

Grundlage für die Datenschutzerklärung (`public/datenschutz.html`). Ändert sich hier etwas, auch dort anpassen:

- **Gespeichert je Buchung:** Name, Telefon oder E-Mail, Kennzeichen (freiwillig), Leistung, Termin, Status, Buchungszeitpunkt.
- **Löschung:** automatisch 90 Tage nach dem Termin, in den Sicherungen bis zu 14 Tage später.
- **Besucher-IP:** nur im Arbeitsspeicher für Spam-Limit und Anmeldesperre.
- **Push-Nachrichten:** nur Termin und Leistung, Ende-zu-Ende verschlüsselt über den Dienst des Geräteherstellers (Apple, Google, Mozilla, Microsoft). Je Gerät liegen Adresse und Schlüssel in der Datenbank.
- **Kalender-Abo:** Termin, Leistung und Buchungsnummer, keine Kundendaten. Geschützt nur durch die geheime Adresse.
- **Dienstleister:** Cloudflare (USA, entschlüsselt den Verkehr), Mailanbieter (sobald der Versand aktiv ist). Mit beiden wird ein Auftragsverarbeitungsvertrag gebraucht.
- **Keine** Cookies für Besucher und keine Statistik durch die Webseite selbst (nur `/admin` setzt nach der Anmeldung ein Sitzungs-Cookie), keine Google Fonts. Cloudflare Access setzt für die Anmeldung eigene Cookies.

## 9. Sicherung

Täglich kurz nach Mitternacht, nach Ausfällen beim Start: geprüfte Kopie der Datenbank in `data/backups`, zweite Kopie auf der USB-Platte. Aufgehoben werden 14 Tage (`backupDays`). Wiederherstellung: siehe [README, Abschnitt Sicherung](README.md#sicherung).

**Nicht abgedeckt:** Schäden am ganzen Standort (Diebstahl, Brand), `.env` und `tunnel.env`, Einstellungen bei Cloudflare. Fehler stehen nur im Log.

## 10. Betrieb

Server-Befehle in `~/reifenservice`, vorher `ssh thomas@192.168.178.146`.

| Aufgabe | Vorgehen |
|---|---|
| Inhalt oder Code ändern | lokal ändern und testen, committen, `./deploy.sh` (Git Bash). `.env`, `tunnel.env` und `data/` bleiben auf dem Server erhalten |
| Zustand ansehen | `docker compose ps` |
| Logs | `docker compose logs -f reifenservice` bzw. `tunnel` |
| Neu starten | `docker compose restart` |
| `.env` geändert | `docker compose up -d` (ein `restart` übernimmt sie nicht) |
| Sicherung prüfen | `docker compose logs reifenservice \| grep Sicherung` und `ls -l data/backups` |
| Admin-Passwort ansehen | `grep ADMIN_PASSWORD .env` |
| Tunnel aktualisieren | `docker compose pull tunnel && docker compose up -d` |
| Person freigeben | Cloudflare Access → Application → Policy → Emails |

`deploy.sh` löscht auf dem Server keine Dateien, die im Projekt entfernt wurden. Es überträgt auch Änderungen, die noch nicht committet sind.

**Fehlersuche**

| Anzeichen | Wahrscheinliche Ursache |
|---|---|
| Seite nach einem Update falsch formatiert | alte CSS- oder JS-Datei aus einem Zwischenspeicher. Der Server hängt deshalb eine Kennung an (`styles.css?v=…`), sonst mit Strg+F5 neu laden |
| 404 von Cloudflare | Route im Tunnel fehlt oder DNS zeigt nicht auf den Tunnel |
| Fehler 1033 oder 530 | Tunnel-Container oder Server ist aus |
| Fehler 502 | Container `reifenservice` läuft nicht oder die Route steht auf HTTPS statt HTTP |
| kein Code per Mail | Adresse fehlt in der Policy (wird absichtlich nicht angezeigt) |
| `/admin` meldet zu viele Versuche | 15 Minuten warten |
| keine Push-Nachrichten | in der App „Test senden“, sonst aus- und wieder einschalten. Fehler: `docker compose logs reifenservice \| grep Push` |

## 11. Offene Punkte

Vor dem Livegang:

- [ ] Impressum: Eduard ist Kleingewerbe ohne Umsatzsteuer-ID (Stand 31.12.2026). Noch fragen, ob er eine Wirtschafts-ID hat (dann `vatId`) und ob er bei der Handwerkskammer eingetragen ist (dann `chamber`, `profession` in `config.js`)
- [ ] Impressum und Datenschutzerklärung von Eduard bestätigen und möglichst rechtlich prüfen lassen
- [ ] Auftragsverarbeitungsvertrag zwischen Eduard und dem Betreiber des Homeservers
- [ ] Beim Einschalten des Mailversands Abschnitt 6 der Datenschutzerklärung um Bestätigungsmails und den Mailanbieter ergänzen
- [ ] `config.js`: Schreibweise des Namens („EM“ oder „E.M.“, dann auch `public/vorschau.png` neu erstellen)
- [ ] `public/index.html`: zwei Platzhaltertexte unter „So läuft's“ (Schritt 2 und 3)
- [ ] Mailversand: Anbieter festlegen (Postfach mit eigener Domain oder Gmail), einrichten und mit echtem Postfach testen
- [ ] Auftragsverarbeitungsverträge mit Cloudflare und dem Mailanbieter
- [ ] Access auf `/admin` und `/api/admin` beschränken, danach von außen testen
- [ ] Zustimmung der fünf Kunden einholen, deren Bewertungen auf der Seite stehen. Kundenfotos nur mit Zustimmung ergänzen
- [ ] Admin-App auf Eduards iPhone einrichten und testen, auch die Anmeldung über Cloudflare Access in der App
- [ ] Kalender auf Eduards iPhone abonnieren und mit einer Testbuchung prüfen (Zugang von außen ist seit 27.12.2026 frei)
- [ ] Texte der Leistungsseiten (`page` in `config.js`) von Eduard bestätigen lassen, vor allem Pannenhilfe: Kommt er zum Kunden, in welchem Umkreis, zu welchen Zeiten, zu welchem Preis?

Nach dem Livegang:

- [ ] Google Search Console einrichten und `https://reifenservice-em.de/sitemap.xml` einreichen. Solange Access davor steht, kann Google die Seite nicht lesen
- [ ] Webseite im Google-Unternehmensprofil eintragen, Öffnungszeiten und Leistungen dort vervollständigen
- [ ] Angaben mit dem Google-Test für Rich-Suchergebnisse und die Vorschau in WhatsApp prüfen

Später:

- [ ] Feiertage 2027 ergänzen (z. B. 26.03. und 29.03.)
- [ ] Warnmail bei fehlgeschlagener Sicherung
- [ ] Sicherung an einem zweiten Ort

## 12. Änderungsprotokoll

**Entscheidungen**

| Thema | Entscheidung | Grund |
|---|---|---|
| Gestaltung | Entwurf B2 aus Claude Design | Auswahl des Betreibers |
| Backend | eigener Node-Server statt Buchungsdienst | Daten bleiben auf dem eigenen Server |
| Hosting | Homeserver statt Mietserver | keine laufenden Hostingkosten. Nachteil: Ausfall bei Strom- oder Internetstörung |
| Zugang von außen | Cloudflare Tunnel statt Portfreigabe | Router bleibt zu, HTTPS inklusive. Nachteil: Cloudflare kann mitlesen |
| Schriften | vom eigenen Server | keine Datenübertragung an Google |

**Verlauf**

| Datum | Änderung | Commit |
|---|---|---|
| 12.12.2026 | Webseite, Buchung, Admin-Seite, E-Mails | `434d7a6` |
| 14.12.2026 | Testpostfach für lokale Mailtests | `ad967b6` |
| 14.12.2026 | Betrieb in Docker auf dem Homeserver | `0bcc628` |
| 20.12.2026 | Domain, Cloudflare Tunnel, Access-Login, `www`-Umleitung | `0bcc628` |
| 23.12.2026 | Schriften vom eigenen Server | `5a90e7b` |
| 23.12.2026 | Terminzeiten pro Wochentag, eine Leistungsliste | `b45fd44` |
| 23.12.2026 | Anmeldesperre, tägliche Sicherung, diese Dokumentation | `90e20b7` |
| 27.12.2026 | Preisliste, Bewertungen, Kontaktbereich mit WhatsApp, neue Leistungen und Öffnungszeiten | `45b5e21` |
| 27.12.2026 | Eigene Anmeldeseite für `/admin` statt Browser-Popup, Abmelden-Knopf. Leistungen mit Preisen zum Aufklappen, Einlagerung und Altreifenentsorgung einzeln, Bewertungskarussell, drehendes Rad mit der Felge aus dem Logo | `e1429f3` |
| 27.12.2026 | Fünf Google-Bewertungen im Karussell, Kontakt-E-Mail eingetragen | `a02b697` |
| 27.12.2026 | Kennung an CSS- und JS-Adressen gegen veraltete Zwischenspeicher | `424f3a2` |
| 27.12.2026 | Impressum und Datenschutzerklärung, keine Mailadressen mehr im Protokoll | `69e962a` |
| 27.12.2026 | Admin-Seite als App (PWA) mit Push-Nachrichten, „Angemeldet bleiben“ | `f1510ff` |
| 27.12.2026 | Kalender-Abo für neue Buchungen. Suchmaschinen: Titel, Überschrift, Betriebsangaben, robots.txt, Sitemap, Vorschaubild, Website-Symbol | `028cdd2` |
| 27.12.2026 | Cloudflare Access: `/kalender` für das Kalender-Abo freigegeben | `62604a1` |
| 27.12.2026 | Kalender-Abo: Anleitung statt Knopf auf Android | `7f340d7` |
| 30.12.2026 | Preise für Räderwechsel, Einlagerung und Reifenreparatur | `5581923` |
| 31.12.2026 | Urlaub 09.01. bis 15.01.2027, Pannenhilfe als Leistung, eigene Seiten je Leistung für Suchmaschinen | dieser Commit |
