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

// ---------- Postfach-Ansicht im Browser: http://localhost:2580 ----------
const http = require('node:http');
const WEB_PORT = Number(process.env.INBOX_PORT) || 2580;
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const decodeWords = s => String(s || '').replace(/\r\n\s/g, '').replace(/=\?UTF-8\?B\?([^?]+)\?=\s*/gi, (_, b) => Buffer.from(b, 'base64').toString('utf8'));

function parseMail(raw) {
  const [head, ...rest] = raw.split('\r\n\r\n');
  const headers = {};
  for (const l of head.replace(/\r\n[ \t]/g, ' ').split('\r\n')) { const i = l.indexOf(':'); if (i > 0) headers[l.slice(0, i).toLowerCase()] = l.slice(i + 1).trim(); }
  const body = rest.join('\r\n\r\n');
  const b = (headers['content-type'] || '').match(/boundary="([^"]+)"/);
  const parts = (b ? body.split('--' + b[1]).slice(1, -1) : [`Content-Type: ${headers['content-type']}\r\n\r\n${body}`]).map(p => {
    const [h, ...c] = p.replace(/^\r\n/, '').split('\r\n\r\n');
    const text = Buffer.from(c.join('').replace(/\s/g, ''), 'base64').toString('utf8');
    return { type: (h.match(/Content-Type: ([^;\r\n]+)/i) || [])[1], filename: (h.match(/filename="([^"]+)"/) || [])[1], text };
  });
  return { headers, parts };
}

http.createServer((req, res) => {
  const files = fs.readdirSync(OUT).filter(f => f.endsWith('.eml')).sort().reverse();
  const att = req.url.match(/^\/att\/([\w.-]+\.eml)\/(\d+)$/);
  if (att && files.includes(att[1])) {
    const p = parseMail(fs.readFileSync(path.join(OUT, att[1]), 'utf8')).parts[Number(att[2])];
    if (p) { res.writeHead(200, { 'Content-Type': `${p.type}; charset=utf-8`, 'Content-Disposition': `attachment; filename="${p.filename}"` }); return res.end(p.text); }
  }
  const list = files.map(f => {
    const { headers: h, parts } = parseMail(fs.readFileSync(path.join(OUT, f), 'utf8'));
    const time = new Date(Number(f.split('-')[0])).toLocaleString('de-DE');
    return `<article><header><b>${esc(decodeWords(h.subject))}</b><small>${esc(time)}</small></header>
      <div class="meta">Von: ${esc(decodeWords(h.from))}<br>An: ${esc(h.to)}${h['reply-to'] ? `<br>Antwort an: ${esc(h['reply-to'])}` : ''}</div>
      ${parts.map((p, i) => p.filename
        ? `<a class="att" href="/att/${f}/${i}">📎 ${esc(p.filename)}</a>`
        : `<pre>${esc(p.text)}</pre>`).join('')}</article>`;
  }).join('') || '<p class="empty">Noch keine Mails. Buche einen Termin mit einer E-Mail-Adresse.</p>';
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(`<!doctype html><html lang="de"><meta charset="utf-8"><title>Test-Postfach (${files.length})</title>
<style>body{font:15px system-ui,sans-serif;max-width:820px;margin:32px auto;padding:0 20px;background:#f4f4f2;color:#222}
h1{font-size:22px}h1 small{font-weight:400;color:#777;font-size:14px}
article{background:#fff;border:1px solid #ddd;border-radius:6px;padding:16px 20px;margin-bottom:16px}
header{display:flex;justify-content:space-between;gap:12px}small{color:#888}.meta{color:#555;font-size:13px;margin:6px 0 10px}
pre{white-space:pre-wrap;font:14px/1.5 ui-monospace,monospace;background:#fafafa;border:1px solid #eee;padding:12px;margin:0 0 8px}
.att{display:inline-block;padding:6px 10px;border:1px solid #ccc;border-radius:4px;text-decoration:none;color:#222}.empty{color:#777}</style>
<h1>Test-Postfach <small>– alle Mails, die der Server verschickt · <a href="/">aktualisieren</a></small></h1>${list}</html>`);
}).listen(WEB_PORT, '127.0.0.1', () => console.log(`[fake-smtp] Postfach: http://localhost:${WEB_PORT}`));
