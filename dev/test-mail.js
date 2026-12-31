// Testet den Mailversand gegen den Test-SMTP-Server in allen drei Modi.
// Start: node dev/test-mail.js
'use strict';
const { spawn, execFileSync } = require('node:child_process');
const fs = require('node:fs'), path = require('node:path');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'data', 'mails');
const modes = [['none', 2525], ['tls', 2465], ['starttls', 2587]];
const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  fs.rmSync(OUT, { recursive: true, force: true });
  let ok = true;
  for (const [mode, port] of modes) {
    const srv = spawn(process.execPath, [path.join(__dirname, 'fake-smtp.js'), port, mode], { stdio: 'ignore', env: { ...process.env, INBOX_PORT: String(port + 1000) } });
    await sleep(400);
    const before = fs.existsSync(OUT) ? fs.readdirSync(OUT).length : 0;
    const env = {
      ...process.env, SMTP_HOST: 'localhost', SMTP_PORT: String(port), SMTP_SECURE: mode,
      SMTP_USER: 'test', SMTP_PASS: 'test', MAIL_FROM: '"Müller Reifen" <termine@example.com>', SHOP_EMAIL: 'werkstatt@example.com',
      NODE_EXTRA_CA_CERTS: path.join(__dirname, 'cert.pem'),
    };
    const script = `
      const e = require('./emails');
      const b = { ref: 'AB12CD', service: 'Wechsel + Einlagerung', date: '2027-03-29', time: '09:00', name: 'Jürgen Groß', phone: '0170 1234567', email: 'kunde@example.com', plate: 'FB-AB 123', message: 'Bitte auch die Ventile prüfen.' };
      e.bookingCreated(b); e.bookingCancelled(b);
      setTimeout(() => process.exit(0), 1500);`;
    const log = execFileSync(process.execPath, ['-e', script], { cwd: ROOT, env, encoding: 'utf8' });
    srv.kill();
    const got = fs.readdirSync(OUT).length - before;
    const pass = got === 3 && !/Fehler|fehlgeschlagen/.test(log);
    ok &&= pass;
    console.log(`${pass ? 'OK  ' : 'FAIL'} ${mode.padEnd(8)} ${got}/3 Mails  ${log.trim().split('\n').join(' | ')}`);
  }
  process.exit(ok ? 0 : 1);
})();
