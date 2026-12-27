// Service Worker der Admin-App: zeigt Push-Nachrichten an. Er speichert nichts zwischen, die Termine kommen immer frisch vom Server.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

const windows = () => self.clients.matchAll({ type: 'window', includeUncontrolled: true })
  .then(list => list.filter(c => new URL(c.url).pathname.startsWith('/admin')));

self.addEventListener('push', e => {
  let m = {};
  try { m = e.data.json(); } catch { /* leere Nachricht: Standardtext */ }
  e.waitUntil(Promise.all([
    self.registration.showNotification(m.title || 'Neue Buchung', { body: m.body || '', tag: m.tag, icon: '/icons/icon-192.png', lang: 'de' }),
    windows().then(list => list.forEach(c => c.postMessage('reload'))),
  ]));
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(windows().then(list => list.length ? list[0].focus() : self.clients.openWindow('/admin')));
});
