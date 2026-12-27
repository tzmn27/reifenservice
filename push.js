// Push-Nachrichten an die Admin-App (Web Push) ohne externe Pakete.
// Verschlüsselung nach RFC 8291 (aes128gcm), Anmeldung beim Push-Dienst nach RFC 8292 (VAPID).
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const TTL = 24 * 3600;                          // so lange (s) hebt der Push-Dienst die Nachricht für ein ausgeschaltetes Gerät auf
const RETRY_MS = [15_000, 60_000, 5 * 60_000];
const FRESH = '-2 minutes';                     // Google meldet frisch eingeschaltete Geräte einige Sekunden lang als abgemeldet
// Nur bekannte Push-Dienste, damit der Server nicht zu beliebigen Adressen geschickt werden kann
const HOSTS = [/\.push\.apple\.com$/, /^fcm\.googleapis\.com$/, /\.push\.services\.mozilla\.com$/, /\.notify\.windows\.com$/];

const b64 = buf => Buffer.from(buf).toString('base64url');
const unb64 = s => Buffer.from(String(s), 'base64url');
const hkdf = (salt, ikm, info, len) => Buffer.from(crypto.hkdfSync('sha256', ikm, salt, info, len));

function validSubscription(s) {
  try {
    const url = new URL(s.endpoint);
    return url.protocol === 'https:' && !url.port && s.endpoint.length <= 1000 && HOSTS.some(h => h.test(url.hostname))
      && unb64(s.keys.p256dh).length === 65 && unb64(s.keys.p256dh)[0] === 4 && unb64(s.keys.auth).length === 16;
  } catch { return false; }
}

// test: feste Werte für den Abgleich mit dem Beispiel aus RFC 8291
function encrypt(plaintext, p256dh, auth, test = {}) {
  const ecdh = crypto.createECDH('prime256v1');
  if (test.privateKey) ecdh.setPrivateKey(test.privateKey); else ecdh.generateKeys();
  const ours = ecdh.getPublicKey(), theirs = unb64(p256dh);
  const ikm = hkdf(unb64(auth), ecdh.computeSecret(theirs), Buffer.concat([Buffer.from('WebPush: info\0'), theirs, ours]), 32);
  const salt = test.salt || crypto.randomBytes(16);
  const key = hkdf(salt, ikm, 'Content-Encoding: aes128gcm\0', 16);
  const nonce = hkdf(salt, ikm, 'Content-Encoding: nonce\0', 12);
  const cipher = crypto.createCipheriv('aes-128-gcm', key, nonce);
  const body = Buffer.concat([cipher.update(plaintext), cipher.update(Buffer.from([2])), cipher.final(), cipher.getAuthTag()]);
  const head = Buffer.alloc(5);
  head.writeUInt32BE(4096, 0); head[4] = ours.length;
  return Buffer.concat([salt, head, ours, body]);
}

// Schlüsselpaar des Servers: wird einmal angelegt. Geht die Datei verloren, müssen die Geräte Push neu einschalten.
function loadKeys(file) {
  if (!fs.existsSync(file)) {
    const { privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' });
    fs.writeFileSync(file, JSON.stringify(privateKey.export({ format: 'jwk' })), { mode: 0o600 });
  }
  const jwk = JSON.parse(fs.readFileSync(file, 'utf8'));
  return {
    privateKey: crypto.createPrivateKey({ key: jwk, format: 'jwk' }),
    publicKey: b64(Buffer.concat([Buffer.from([4]), unb64(jwk.x), unb64(jwk.y)])),
  };
}

function createPush({ db, dataDir, contact }) {
  db.exec(`CREATE TABLE IF NOT EXISTS push_subscriptions (
    endpoint   TEXT PRIMARY KEY,
    p256dh     TEXT NOT NULL,
    auth       TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`);
  const { privateKey, publicKey } = loadKeys(path.join(dataDir, 'vapid.json'));
  const q = {
    all: db.prepare('SELECT endpoint, p256dh, auth FROM push_subscriptions'),
    one: db.prepare('SELECT endpoint, p256dh, auth FROM push_subscriptions WHERE endpoint = ?'),
    add: db.prepare('INSERT INTO push_subscriptions (endpoint, p256dh, auth) VALUES (?, ?, ?) ON CONFLICT(endpoint) DO UPDATE SET p256dh = excluded.p256dh, auth = excluded.auth'),
    fresh: db.prepare(`SELECT 1 FROM push_subscriptions WHERE endpoint = ? AND created_at > datetime('now', '${FRESH}')`),
    del: db.prepare('DELETE FROM push_subscriptions WHERE endpoint = ?'),
  };

  function authorization(endpoint) {
    const token = [{ typ: 'JWT', alg: 'ES256' }, { aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: contact }]
      .map(x => b64(JSON.stringify(x))).join('.');
    const sig = crypto.sign('sha256', Buffer.from(token), { key: privateKey, dsaEncoding: 'ieee-p1363' });
    return `vapid t=${token}.${b64(sig)}, k=${publicKey}`;
  }

  // Ergebnis: true = angenommen. Abgemeldete Geräte werden gelöscht, bei Störungen folgen neue Versuche.
  async function deliver(sub, message, retry = 0) {
    let status = 0;
    try {
      const res = await fetch(sub.endpoint, {
        method: 'POST', redirect: 'error', signal: AbortSignal.timeout(10_000),
        headers: { Authorization: authorization(sub.endpoint), 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: String(TTL), Urgency: 'high' },
        body: encrypt(Buffer.from(JSON.stringify(message)), sub.p256dh, sub.auth),
      });
      status = res.status;
      await res.body?.cancel();
      if (res.ok) return true;
    } catch { /* keine Verbindung: status bleibt 0 */ }
    const host = new URL(sub.endpoint).hostname;
    const gone = status === 404 || status === 410, fresh = gone && Boolean(q.fresh.get(sub.endpoint));
    if (gone && !fresh) {
      q.del.run(sub.endpoint);
      console.log(`[Push] Gerät abgemeldet (${host})`);
    } else if ((fresh || status === 0 || status === 429 || status >= 500) && retry < RETRY_MS.length) {
      console.warn(`[Push] ${host}: ${status || 'keine Verbindung'}, neuer Versuch folgt`);
      setTimeout(() => { if (q.one.get(sub.endpoint)) deliver(sub, message, retry + 1); }, RETRY_MS[retry]).unref();
    } else console.error(`[Push] ${host}: endgültig fehlgeschlagen (${status || 'keine Verbindung'})`);
    return false;
  }

  return {
    publicKey,
    subscribe(s) { if (!validSubscription(s)) return false; q.add.run(s.endpoint, s.keys.p256dh, s.keys.auth); return true; },
    unsubscribe(endpoint) { q.del.run(String(endpoint || '')); },
    notifyAll: message => Promise.all(q.all.all().map(s => deliver(s, message))),
    async notifyOne(endpoint, message) { const s = q.one.get(String(endpoint || '')); return s ? deliver(s, message, RETRY_MS.length) : false; },
  };
}

module.exports = { createPush, encrypt, validSubscription };
