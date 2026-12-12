// Minimaler SMTP-Versand ohne externe Pakete (TLS auf Port 465 oder STARTTLS auf 587).
'use strict';

const net = require('node:net');
const tls = require('node:tls');
const crypto = require('node:crypto');
const os = require('node:os');

const SMTP = {
  host: process.env.SMTP_HOST || '',
  port: Number(process.env.SMTP_PORT) || 465,
  secure: (process.env.SMTP_SECURE || 'tls').toLowerCase(),   // tls | starttls | none (nur lokal)
  user: process.env.SMTP_USER || '',
  pass: process.env.SMTP_PASS || '',
  from: process.env.MAIL_FROM || '',
};
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1']);

const enabled = () => !!(SMTP.host && SMTP.from);
const isEmail = s => /^[^@\s<>,;"]+@[^@\s<>,;"]+\.[^@\s<>,;"]+$/.test(s);
const addr = s => { const m = String(s).match(/<([^>]+)>/); return (m ? m[1] : s).trim(); };

// ---------- SMTP-Dialog ----------
function smtpSend({ from, to, data }) {
  return new Promise((resolve, reject) => {
    let socket, buf = '', waiting = null, done = false;
    const fail = err => { if (done) return; done = true; try { socket?.destroy(); } catch {} reject(err); };

    const onData = chunk => {
      buf += chunk.toString('utf8');
      // Antwort ist vollständig, wenn eine Zeile "NNN " (Leerzeichen statt Bindestrich) endet
      const lines = buf.split('\r\n');
      for (let i = 0; i < lines.length - 1; i++) {
        if (/^\d{3} /.test(lines[i]) || /^\d{3}$/.test(lines[i])) {
          const reply = lines.slice(0, i + 1).join('\n');
          buf = lines.slice(i + 1).join('\r\n');
          const w = waiting; waiting = null;
          if (w) w(reply);
          return;
        }
      }
    };
    const attach = s => { s.on('data', onData); s.on('error', fail); s.setTimeout(20_000, () => fail(new Error('SMTP-Zeitüberschreitung'))); };

    const read = () => new Promise(r => { waiting = r; if (buf) onData(Buffer.alloc(0)); });
    const cmd = async (line, expect) => {
      if (line !== null) socket.write(line + '\r\n');
      const reply = await read();
      const code = Number(reply.slice(0, 3));
      if (!expect.includes(code)) {
        const shown = line && line.startsWith('AUTH') ? 'AUTH …' : line;
        throw new Error(`SMTP ${shown ?? 'Begrüßung'} → ${reply.replace(/\n/g, ' | ')}`);
      }
      return reply;
    };

    const tlsOpts = { servername: net.isIP(SMTP.host) ? undefined : SMTP.host, minVersion: 'TLSv1.2' };
    socket = SMTP.secure === 'tls'
      ? tls.connect({ host: SMTP.host, port: SMTP.port, ...tlsOpts })
      : net.connect({ host: SMTP.host, port: SMTP.port });
    attach(socket);

    socket.once(SMTP.secure === 'tls' ? 'secureConnect' : 'connect', async () => {
      try {
        const helo = `EHLO ${os.hostname().replace(/[^\w.-]/g, '') || 'localhost'}`;
        await cmd(null, [220]);
        let ehlo = await cmd(helo, [250]);

        if (SMTP.secure === 'starttls') {
          if (!/STARTTLS/i.test(ehlo)) throw new Error('Server bietet kein STARTTLS an.');
          await cmd('STARTTLS', [220]);
          socket.removeAllListeners('data');
          socket.setTimeout(0);
          socket = tls.connect({ socket, ...tlsOpts });
          attach(socket);
          await new Promise((res, rej) => { socket.once('secureConnect', res); socket.once('error', rej); });
          ehlo = await cmd(helo, [250]);
        }

        if (SMTP.user) {
          if (SMTP.secure === 'none' && !LOCAL_HOSTS.has(SMTP.host)) throw new Error('Anmeldung ohne Verschlüsselung verweigert.');
          const token = Buffer.from(`\u0000${SMTP.user}\u0000${SMTP.pass}`).toString('base64');
          await cmd(`AUTH PLAIN ${token}`, [235]);
        }

        await cmd(`MAIL FROM:<${addr(from)}>`, [250]);
        for (const rcpt of to) await cmd(`RCPT TO:<${addr(rcpt)}>`, [250, 251]);
        await cmd('DATA', [354]);
        // Dot-Stuffing: Zeilen, die mit "." beginnen, verdoppeln
        const body = data.replace(/\r?\n/g, '\r\n').replace(/^\./gm, '..');
        await cmd(body + '\r\n.', [250]);
        try { await cmd('QUIT', [221]); } catch {}
        done = true; socket.end(); resolve();
      } catch (e) { fail(e); }
    });
  });
}

// ---------- Nachricht zusammensetzen ----------
// RFC 2047: Nicht-ASCII-Text in Stücken ≤ 45 Byte kodieren (jedes "encoded word" ≤ 75 Zeichen)
function encWord(s) {
  if (/^[\x20-\x7e]*$/.test(s)) return s;
  const chunks = []; let cur = '';
  for (const ch of s) { if (Buffer.byteLength(cur + ch) > 45) { chunks.push(cur); cur = ''; } cur += ch; }
  chunks.push(cur);
  return chunks.map(c => `=?UTF-8?B?${Buffer.from(c).toString('base64')}?=`).join('\r\n ');
}
const b64lines = s => Buffer.from(s).toString('base64').replace(/.{76}/g, '$&\r\n');
const fmtAddr = (name, email) => {
  if (!name) return `<${email}>`;
  const clean = name.replace(/["\\\r\n]/g, '');
  return /^[\x20-\x7e]*$/.test(clean) ? `"${clean}" <${email}>` : `${encWord(clean)} <${email}>`;  // kodierte Wörter nie in Anführungszeichen
};

function buildMessage({ to, replyTo, subject, text, attachments = [] }) {
  const domain = addr(SMTP.from).split('@')[1] || 'localhost';
  const fromName = (SMTP.from.match(/^\s*"?([^"<]+?)"?\s*</) || [])[1];
  const headers = [
    `From: ${fmtAddr(fromName, addr(SMTP.from))}`,
    `To: ${to.map(t => `<${addr(t)}>`).join(', ')}`,
    replyTo ? `Reply-To: <${replyTo}>` : null,
    `Subject: ${encWord(subject)}`,
    `Date: ${new Date().toUTCString().replace('GMT', '+0000')}`,
    `Message-ID: <${crypto.randomUUID()}@${domain}>`,
    'MIME-Version: 1.0',
    'Auto-Submitted: auto-generated',
  ].filter(Boolean);

  const textPart = ['Content-Type: text/plain; charset=UTF-8', 'Content-Transfer-Encoding: base64', '', b64lines(text)].join('\r\n');
  if (!attachments.length) return [...headers, textPart].join('\r\n');

  const boundary = `----=_${crypto.randomBytes(12).toString('hex')}`;
  const parts = [textPart, ...attachments.map(a => [
    `Content-Type: ${a.type}; name="${a.filename}"`,
    `Content-Disposition: attachment; filename="${a.filename}"`,
    'Content-Transfer-Encoding: base64', '', b64lines(a.content),
  ].join('\r\n'))];
  return [...headers, `Content-Type: multipart/mixed; boundary="${boundary}"`, '',
    ...parts.map(p => `--${boundary}\r\n${p}`), `--${boundary}--`, ''].join('\r\n');
}

// ---------- Versand mit Wiederholung ----------
const RETRY_MS = [60_000, 5 * 60_000, 30 * 60_000];

function sendMail(msg, label = 'Mail') {
  const to = msg.to.filter(isEmail);
  if (!to.length) return;
  if (!enabled()) { console.log(`[${label}] Mailversand nicht eingerichtet – an ${to.join(', ')}: ${msg.subject}`); return; }
  const data = buildMessage({ ...msg, to });
  const attempt = n => smtpSend({ from: SMTP.from, to, data })
    .then(() => console.log(`[${label}] gesendet an ${to.join(', ')}`))
    .catch(err => {
      if (n < RETRY_MS.length) {
        console.warn(`[${label}] Fehler (${err.message || err.code || err}) – neuer Versuch in ${RETRY_MS[n] / 60_000} min`);
        setTimeout(() => attempt(n + 1), RETRY_MS[n]).unref();
      } else console.error(`[${label}] endgültig fehlgeschlagen an ${to.join(', ')}: ${err.message || err.code || err}`);
    });
  attempt(0);
}

module.exports = { sendMail, isEmail, enabled, SMTP };
