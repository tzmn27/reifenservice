// Test-SMTP-Server für die Entwicklung: nimmt Mails an und speichert sie als .eml in data/mails/.
// Start: node dev/fake-smtp.js [port] [none|tls|starttls]   (für tls/starttls: dev/cert.pem + dev/key.pem)
'use strict';
const net = require('node:net'), tls = require('node:tls'), fs = require('node:fs'), path = require('node:path');

const PORT = Number(process.argv[2]) || 2525;
const MODE = process.argv[3] || 'none';
const OUT = path.join(__dirname, '..', 'data', 'mails');
fs.mkdirSync(OUT, { recursive: true });
const creds = MODE === 'none' ? null : { cert: fs.readFileSync(path.join(__dirname, 'cert.pem')), key: fs.readFileSync(path.join(__dirname, 'key.pem')) };
let n = 0;

function session(sock) {
  let buf = '', inData = false, data = [], rcpt = [], from = '', authed = false;
  const say = l => sock.write(l + '\r\n');
  const onLine = line => {
    if (inData) {
      if (line === '.') {
        inData = false;
        const file = path.join(OUT, `${Date.now()}-${++n}.eml`);
        fs.writeFileSync(file, `X-Envelope-From: ${from}\r\nX-Envelope-To: ${rcpt.join(', ')}\r\nX-Authenticated: ${authed}\r\nX-TLS: ${!!sock.encrypted}\r\n` + data.join('\r\n'));
        console.log(`[fake-smtp] gespeichert ${path.basename(file)} → ${rcpt.join(', ')}`);
        data = []; rcpt = [];
        return say('250 OK queued');
      }
      return data.push(line.startsWith('..') ? line.slice(1) : line);
    }
    const [cmd] = line.split(' ');
    switch (cmd.toUpperCase()) {
      case 'EHLO': return say(`250-fake-smtp\r\n${MODE === 'starttls' && !sock.encrypted ? '250-STARTTLS\r\n' : ''}250-AUTH PLAIN\r\n250 8BITMIME`);
      case 'STARTTLS': {
        say('220 Go ahead');
        sock.removeAllListeners('data');
        const s = new tls.TLSSocket(sock, { isServer: true, ...creds });
        s.encrypted = true;
        return session(s);
      }
      case 'AUTH': authed = true; return say('235 Authenticated');
      case 'MAIL': from = line.match(/<(.*)>/)?.[1] || ''; return say('250 OK');
      case 'RCPT': rcpt.push(line.match(/<(.*)>/)?.[1] || ''); return say('250 OK');
      case 'DATA': inData = true; return say('354 End with .');
      case 'QUIT': say('221 Bye'); return sock.end();
      default: return say('502 Not implemented');
    }
  };
  sock.on('data', c => {
    buf += c.toString('utf8');
    let i;
    while ((i = buf.indexOf('\r\n')) >= 0) { const l = buf.slice(0, i); buf = buf.slice(i + 2); onLine(l); if (sock.destroyed) return; }
  });
  sock.on('error', () => {});
  return sock;
}

const server = MODE === 'tls'
  ? tls.createServer(creds, s => { s.encrypted = true; session(s).write('220 fake-smtp ready\r\n'); })
  : net.createServer(s => session(s).write('220 fake-smtp ready\r\n'));
server.listen(PORT, '127.0.0.1', () => console.log(`[fake-smtp] ${MODE} auf 127.0.0.1:${PORT}, Mails → data/mails/`));
