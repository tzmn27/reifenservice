// Admin-Übersicht der Termine. Die Daten kommen aus /api/admin/* (nur nach Anmeldung).
const DAYS = ['Sonntag','Montag','Dienstag','Mittwoch','Donnerstag','Freitag','Samstag'];
const MONTHS = ['Januar','Februar','März','April','Mai','Juni','Juli','August','September','Oktober','November','Dezember'];
const $from = document.getElementById('from');
const $cancelled = document.getElementById('show-cancelled');
const $list = document.getElementById('list');
const $stats = document.getElementById('stats');

const pad = n => String(n).padStart(2, '0');
const t = new Date();
$from.value = `${t.getFullYear()}-${pad(t.getMonth() + 1)}-${pad(t.getDate())}`;

let bookings = [];

function h(tag, props = {}, ...children) {
  const e = document.createElement(tag);
  Object.assign(e, props);
  e.append(...children);
  return e;
}

function dayTitle(s) {
  const [y, m, d] = s.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return `${DAYS[dt.getDay()]}, ${d}. ${MONTHS[m - 1]} ${y}`;
}

function render() {
  const rows = bookings.filter(b => $cancelled.checked || b.status === 'confirmed');
  const active = bookings.filter(b => b.status === 'confirmed');
  const today = $from.value;
  $stats.replaceChildren(
    h('span', {}, h('strong', { textContent: active.length }), 'Termine'),
    h('span', {}, h('strong', { textContent: active.filter(b => b.date === today).length }), 'am ersten Tag'),
  );

  if (!rows.length) {
    $list.replaceChildren(h('p', { className: 'empty-state', textContent: 'Keine Termine in diesem Zeitraum.' }));
    return;
  }

  const byDay = Map.groupBy(rows, b => b.date);
  $list.replaceChildren(...[...byDay].map(([date, items]) => h('section', { className: 'day' },
    h('h2', { textContent: dayTitle(date) }),
    h('table', {},
      h('thead', {}, h('tr', {}, ...['Zeit', 'Leistung', 'Name', 'Kontakt', 'Kennzeichen', 'Nr.', ''].map(x => h('th', { textContent: x })))),
      h('tbody', {}, ...items.flatMap(b => {
        const btn = b.status === 'confirmed'
          ? h('button', { type: 'button', textContent: 'Stornieren', onclick: () => cancel(b) })
          : 'storniert';
        const row = h('tr', { className: b.message ? `${b.status} has-message` : b.status },
          h('td', { className: 'time', textContent: b.time }),
          h('td', { className: 'service', textContent: b.service }),
          h('td', { className: 'name', textContent: b.name }),
          h('td', { className: 'contact' }, ...contactLinks(b)),
          h('td', { className: 'plate', textContent: b.plate || '–' }),
          h('td', { className: 'ref', textContent: b.ref }),
          h('td', { className: 'act' }, btn),
        );
        if (!b.message) return [row];
        return [row, h('tr', { className: `${b.status} message-row` },
          h('td', { className: 'message', colSpan: 7 }, h('span', { textContent: 'Nachricht: ' }), b.message))];
      })),
    ),
  )));
}

// Telefon und E-Mail untereinander. Bei Buchungen von früher kann das Telefon fehlen.
function contactLinks({ phone, email }) {
  const links = [];
  if (phone) links.push(h('a', { href: `tel:${phone.replace(/[^\d+]/g, '')}`, textContent: phone }));
  if (email) links.push(h('a', { href: `mailto:${email}`, textContent: email }));
  return links;
}

async function load() {
  $list.setAttribute('aria-busy', 'true');
  try {
    const res = await fetch(`/api/admin/bookings?from=${encodeURIComponent($from.value)}`);
    if (res.status === 401) return location.replace('/admin');   // Sitzung abgelaufen → Anmeldeseite
    if (!res.ok) throw new Error('Laden fehlgeschlagen.');
    bookings = (await res.json()).bookings;
    render();
  } catch (e) {
    $list.replaceChildren(h('p', { className: 'empty-state', textContent: e.message }));
  }
  $list.removeAttribute('aria-busy');
}

async function cancel(b) {
  if (!confirm(`Termin ${b.ref} von ${b.name} am ${dayTitle(b.date)} um ${b.time} Uhr stornieren?`)) return;
  const res = await fetch(`/api/admin/bookings/${b.id}/cancel`, { method: 'POST' });
  if (res.status === 401) return location.replace('/admin');
  if (!res.ok) alert('Stornieren fehlgeschlagen.');
  load();
}

document.getElementById('logout').addEventListener('click', async () => {
  await window.pushOff?.();   // abgemeldete Geräte bekommen keine Nachrichten mehr
  const res = await fetch('/api/admin/logout', { method: 'POST' }).catch(() => null);
  if (!res || (!res.ok && res.status !== 401)) return alert('Abmelden fehlgeschlagen.');
  location.replace('/admin');
});
$from.addEventListener('change', load);
$cancelled.addEventListener('change', render);
document.getElementById('reload').addEventListener('click', load);
// Die App bleibt im Hintergrund offen: beim Zurückkehren und bei neuen Buchungen neu laden
document.addEventListener('visibilitychange', () => { if (!document.hidden) load(); });
navigator.serviceWorker?.addEventListener('message', e => { if (e.data === 'reload') load(); });
load();
