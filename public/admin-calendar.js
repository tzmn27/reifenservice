// Kalender-Abo auf der Admin-Seite: abonnieren, Adresse kopieren, Adresse erneuern.
(() => {
  const $state = document.getElementById('cal-state');
  const $link = document.getElementById('cal-link');
  // Android-Apps öffnen webcal:// nicht, der Knopf täte dort nichts. Google Kalender nimmt Abos nur im Browser am PC an.
  const android = /Android/i.test(navigator.userAgent);
  let url = '';

  async function load(method = 'GET') {
    const res = await fetch('/api/admin/calendar', { method });
    if (!res.ok) throw new Error('Der Server hat nicht geantwortet.');
    ({ url } = await res.json());
    $link.href = url.replace(/^https?:/, 'webcal:');   // öffnet auf iPhone und Mac direkt die Kalender-App
    $link.hidden = android;
  }
  const action = fn => async () => {
    try { await fn(); } catch (e) { $state.textContent = `Das hat nicht geklappt: ${e.message}`; }
  };

  document.getElementById('cal-copy').addEventListener('click', action(async () => {
    if (!url) await load();
    try { await navigator.clipboard.writeText(url); $state.textContent = 'Adresse kopiert. Nicht weitergeben: Wer sie kennt, sieht die Termine.'; }
    catch { prompt('Adresse zum Kopieren:', url); }   // ohne HTTPS gibt es keine Zwischenablage
  }));
  document.getElementById('cal-reset').addEventListener('click', action(async () => {
    if (!confirm('Neue Adresse erzeugen? Der bisher abonnierte Kalender bekommt dann keine Termine mehr und muss neu abonniert werden.')) return;
    await load('POST');
    $state.textContent = 'Neue Adresse erzeugt. Bitte neu abonnieren und den alten Kalender löschen.';
  }));
  if (android) $state.textContent = 'Auf Android am PC einrichten: dort diese Seite öffnen und „Adresse kopieren“. Dann auf calendar.google.com bei „Weitere Kalender“ auf + und „Per URL“ klicken und die Adresse einfügen. Neue Termine erscheinen dort oft erst nach vielen Stunden.';
  action(load)();
})();
