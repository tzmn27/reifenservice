// Tägliche Sicherung der Buchungen: eine geprüfte Datei pro Tag in data/backups,
// dazu eine Kopie in BACKUP_DIR (z. B. zweite Festplatte), falls gesetzt.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

const NAME = /^bookings-\d{4}-\d{2}-\d{2}\.db$/;

function check(file) {
  const b = new DatabaseSync(file, { readOnly: true });
  try {
    const r = b.prepare('PRAGMA integrity_check').get().integrity_check;
    if (r !== 'ok') throw new Error(`Sicherung beschädigt: ${r}`);
    return b.prepare('SELECT COUNT(*) AS n FROM bookings').get().n;
  } finally { b.close(); }
}

function prune(dir, keep) {
  for (const f of fs.readdirSync(dir).filter(f => NAME.test(f)).sort().slice(0, -keep)) fs.unlinkSync(path.join(dir, f));
}

// Legt fehlende Sicherungen für `date` an. Fehler werden gemeldet, die Webseite läuft weiter.
function runBackup({ db, date, localDir, extraDir, keep }) {
  const name = `bookings-${date}.db`, local = path.join(localDir, name);
  try {
    fs.mkdirSync(localDir, { recursive: true, mode: 0o700 });
    if (!fs.existsSync(local)) {
      const tmp = `${local}.tmp`;
      fs.rmSync(tmp, { force: true });
      db.prepare('VACUUM INTO ?').run(tmp);      // vollständige, in sich stimmige Kopie im laufenden Betrieb
      fs.chmodSync(tmp, 0o600);
      const n = check(tmp);
      fs.renameSync(tmp, local);
      console.log(`[Sicherung] ${name} erstellt (${n} Buchungen)`);
    }
    prune(localDir, keep);
  } catch (e) {
    console.error(`[Sicherung] FEHLER: ${e.message}`);
    return false;
  }
  if (!extraDir) return true;
  try {
    const extra = path.join(extraDir, name);
    if (!fs.existsSync(extra)) {
      const tmp = `${extra}.tmp`;
      fs.copyFileSync(local, tmp);
      fs.chmodSync(tmp, 0o600);
      check(tmp);
      fs.renameSync(tmp, extra);
      console.log(`[Sicherung] ${name} auf zweites Laufwerk kopiert`);
    }
    prune(extraDir, keep);
    return true;
  } catch (e) {
    console.error(`[Sicherung] FEHLER beim Kopieren auf das zweite Laufwerk: ${e.message}`);
    return false;
  }
}

module.exports = { runBackup };
