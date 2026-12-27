# Reifenservice – Hinweise für Claude

- Zuerst `DOKUMENTATION.md` lesen: Aufbau, Server, Cloudflare, Betrieb, offene Punkte.
- **Dokumentation mitpflegen:** Jede Änderung an Technik, Server, Cloudflare, DNS oder Konten im selben Commit in `DOKUMENTATION.md` nachtragen, mit Zeile im Änderungsprotokoll. Datum „Stand“ und offene Punkte aktualisieren.
- Keine Passwörter, Tokens oder Kundendaten in Dateien, die in Git landen, und nicht in Antworten wiederholen.
- Betriebsdaten nur in `config.js` ändern. Der Betreiber bearbeitet die Datei auch selbst, vorher neu lesen.
- Keine fremden npm-Pakete, keine Inhalte von fremden Servern.
- Übertragen mit `./deploy.sh` (Git Bash). Committen und pushen nur auf Wunsch.
