// Prüft den Push-Versand ohne echtes Gerät: node dev/test-push.js
'use strict';
const assert = require('node:assert');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { createPush, encrypt, validSubscription } = require('../push');
const un = s => Buffer.from(s, 'base64url');

// 1. Beispiel aus RFC 8291, Anhang A: gleiche Eingaben müssen dieselbe Nachricht ergeben
const rfc = encrypt(Buffer.from('When I grow up, I want to be a watermelon'),
  'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4', 'BTBZMqHH6r4Tts7J_aSIgg',
  { privateKey: un('yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw'), salt: un('DGv6ra1nlYgDCS1FRnbzlw') });
assert.equal(rfc.toString('base64url'),
  'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN');
console.log('ok  Verschlüsselung wie im Beispiel aus RFC 8291');

(async () => {
  // 2. Versand mit nachgestelltem Push-Dienst
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'push-'));
  const db = new DatabaseSync(':memory:');
  const push = createPush({ db, dataDir: dir, contact: 'https://example.org' });
  const device = crypto.createECDH('prime256v1'); device.generateKeys();
  const sub = n => ({ endpoint: `https://web.push.apple.com/${n}`, keys: { p256dh: device.getPublicKey('base64url'), auth: crypto.randomBytes(16).toString('base64url') } });
  for (const bad of ['http://web.push.apple.com/x', 'https://example.org/x', 'https://127.0.0.1/x', 'https://web.push.apple.com.example.org/x', 'https://web.push.apple.com:8443/x'])
    assert.equal(validSubscription({ ...sub(1), endpoint: bad }), false, bad);
  assert.equal(push.subscribe(null), false);
  assert.ok(push.subscribe(sub('a')) && push.subscribe(sub('weg')));

  const calls = [];
  globalThis.fetch = async (url, o) => { calls.push([url, o]); return new Response(null, { status: url.endsWith('/weg') ? 410 : 201 }); };
  assert.equal(await push.notifyOne('https://web.push.apple.com/weg', {}), false);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM push_subscriptions').get().n, 2);
  console.log('ok  frisch eingeschaltetes Gerät wird nicht vorschnell gelöscht');
  db.exec("UPDATE push_subscriptions SET created_at = datetime('now', '-1 hour')"); calls.length = 0;
  assert.deepEqual(await push.notifyAll({ title: 'Test' }), [true, false]);
  const [t, k] = calls[0][1].headers.Authorization.match(/^vapid t=(.+), k=(.+)$/).slice(1);
  const [h, p, s] = t.split('.'), pub = un(k);
  const key = crypto.createPublicKey({ format: 'jwk', key: { kty: 'EC', crv: 'P-256', x: pub.subarray(1, 33).toString('base64url'), y: pub.subarray(33).toString('base64url') } });
  assert.ok(crypto.verify('sha256', Buffer.from(`${h}.${p}`), { key, dsaEncoding: 'ieee-p1363' }, un(s)));
  assert.equal(JSON.parse(un(p)).aud, 'https://web.push.apple.com');
  console.log('ok  Anmeldung beim Push-Dienst gültig signiert');
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM push_subscriptions').get().n, 1);
  console.log('ok  abgemeldetes Gerät gelöscht, fremde Adressen abgelehnt');
  assert.equal(createPush({ db, dataDir: dir, contact: 'x' }).publicKey, push.publicKey);
  console.log('ok  Schlüssel bleibt nach Neustart gleich');
  fs.rmSync(dir, { recursive: true });
})();
