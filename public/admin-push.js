// Benachrichtigungen bei neuen Buchungen ein- und ausschalten (nur auf der Admin-Seite).
(() => {
  const $state = document.getElementById('push-state');
  const $toggle = document.getElementById('push-toggle');
  const $test = document.getElementById('push-test');
  const ios = /iPhone|iPad/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const installed = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  let reg, sub = null, publicKey;

  const api = (method, path, body) => fetch(`/api/admin/push${path}`, {
    method, headers: body && { 'Content-Type': 'application/json' }, body: body && JSON.stringify(body),
  }).then(async res => {
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Der Server hat nicht geantwortet.');
    return data;
  });
  const toBytes = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
  const sameKey = s => {
    const a = new Uint8Array(s.options.applicationServerKey || []), b = toBytes(publicKey);
    return a.length === b.length && a.every((x, i) => x === b[i]);
  };

  function show(text) {
    const blocked = Notification.permission === 'denied';
    $state.textContent = text || (sub ? 'An: Dieses Gerät meldet neue Buchungen.'
      : blocked ? 'Blockiert. Bitte in den Einstellungen des Geräts erlauben.' : 'Aus: Dieses Gerät meldet keine neuen Buchungen.');
    $toggle.textContent = sub ? 'Ausschalten' : 'Einschalten';
    $toggle.hidden = blocked && !sub;
    $test.hidden = !sub;
  }

  async function on() {
    // iOS erlaubt die Frage nur direkt nach dem Antippen, deshalb steht sie an erster Stelle
    if (Notification.permission !== 'granted' && await Notification.requestPermission() !== 'granted') return show();
    show('Wird eingeschaltet …');
    const s = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toBytes(publicKey) });
    try { await api('POST', '', s.toJSON()); } catch (e) { await s.unsubscribe(); throw e; }
    sub = s;
    show();
  }
  async function off() {
    if (!sub) return;
    const { endpoint } = sub;
    await sub.unsubscribe();
    sub = null;
    await api('DELETE', '', { endpoint });
  }
  window.pushOff = () => off().catch(() => {});

  const action = fn => async () => {
    $toggle.disabled = $test.disabled = true;
    try { await fn(); } catch (e) { show(`Das hat nicht geklappt: ${e.message}`); }
    $toggle.disabled = $test.disabled = false;
  };
  $toggle.addEventListener('click', action(async () => { if (sub) { await off(); show(); } else await on(); }));
  $test.addEventListener('click', action(async () => { await api('POST', '/test', { endpoint: sub.endpoint }); show('Testnachricht verschickt.'); }));

  (async () => {
    if (!window.isSecureContext) { $state.textContent = 'Nur über die Adresse mit https:// möglich.'; return; }
    if (ios && !installed) { $state.textContent = 'Auf dem iPhone zuerst in Safari „Teilen“ und „Zum Home-Bildschirm“ wählen, dann die App von dort öffnen.'; return; }
    if (!('serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window)) { $state.textContent = 'Dieser Browser unterstützt keine Benachrichtigungen.'; return; }
    try {
      await navigator.serviceWorker.register('/admin-sw.js', { scope: '/admin' });
      reg = await navigator.serviceWorker.getRegistration('/admin');
      ({ publicKey } = await api('GET', ''));
      sub = await reg.pushManager.getSubscription();
      // Hat der Server neue Schlüssel, gilt die alte Anmeldung nicht mehr. Sonst erneut melden, falls er das Gerät vergessen hat.
      if (sub && !sameKey(sub)) { await sub.unsubscribe(); sub = null; }
      if (sub) await api('POST', '', sub.toJSON());
      show();
    } catch (e) { $state.textContent = `Benachrichtigungen sind gerade nicht verfügbar: ${e.message}`; }
  })();
})();
