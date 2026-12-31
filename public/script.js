// ---------- Mobile Navigation ----------
const toggle = document.querySelector('.nav-toggle');
const nav = document.getElementById('nav');
toggle.addEventListener('click', () => {
  const open = nav.classList.toggle('open');
  toggle.setAttribute('aria-expanded', open);
  toggle.setAttribute('aria-label', open ? 'Menü schließen' : 'Menü öffnen');
});
nav.addEventListener('click', e => {
  if (e.target.tagName === 'A') { nav.classList.remove('open'); toggle.setAttribute('aria-expanded', 'false'); }
});

// ---------- Drehendes Rad ----------
// Dreht beim Laden und beim Scrollen schneller und läuft dann aus. Ohne Animation (reduzierte Bewegung) passiert nichts.
const spin = document.getElementById('wheel').getAnimations()[0];
if (spin) {
  let boost = 12, lastY = scrollY, last = performance.now(), running = true;
  const tick = now => {
    boost *= Math.exp(-(now - last) / 500);
    last = now;
    if (boost < .05) { boost = 0; running = false; }
    spin.playbackRate = 1 + boost;
    if (running) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  addEventListener('scroll', () => {
    boost = Math.min(12, boost + Math.abs(scrollY - lastY) / 40);
    lastY = scrollY;
    if (!running) { running = true; last = performance.now(); requestAnimationFrame(tick); }
  }, { passive: true });
}

// ---------- Bewertungskarussell ----------
// Wischen und Scrollen übernimmt der Browser (scroll-snap), hier nur die Pfeile.
const reviews = document.getElementById('review-list');
const reviewPrev = document.getElementById('review-prev'), reviewNext = document.getElementById('review-next');
function updateReviewNav() {
  const max = reviews.scrollWidth - reviews.clientWidth;
  document.getElementById('review-nav').hidden = max <= 1;
  reviews.tabIndex = max <= 1 ? -1 : 0;
  reviewPrev.disabled = reviews.scrollLeft <= 1;
  reviewNext.disabled = reviews.scrollLeft >= max - 1;
}
function moveReviews(dir) {
  const [a, b] = reviews.children;
  reviews.scrollBy({ left: dir * (b ? b.offsetLeft - a.offsetLeft : reviews.clientWidth) });
}
reviewPrev.addEventListener('click', () => moveReviews(-1));
reviewNext.addEventListener('click', () => moveReviews(1));
reviews.addEventListener('scroll', updateReviewNav, { passive: true });
new ResizeObserver(updateReviewNav).observe(reviews);

// ---------- Terminbuchung ----------
const MONTHS = ['Januar','Februar','März','April','Mai','Juni','Juli','August','September','Oktober','November','Dezember'];
const DAYS = ['Sonntag','Montag','Dienstag','Mittwoch','Donnerstag','Freitag','Samstag'];
const pad = n => String(n).padStart(2, '0');
const ymd = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;          // m: 1–12
const monthKey = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };

const state = {
  cfg: null,
  svc: 0,
  view: null,          // Date (1. des angezeigten Monats)
  avail: {},           // { 'JJJJ-MM-TT': ['08:00', …] } für den angezeigten Monat
  loading: false,
  day: null,           // 'JJJJ-MM-TT'
  slot: null,          // 'HH:MM'
  busy: false,
};

const el = id => document.getElementById(id);
const $services = el('services'), $cal = el('calendar'), $slots = el('slots');
const $month = el('month-label'), $summary = el('summary'), $submit = el('submit'), $msg = el('form-msg');
const $prev = el('prev-month'), $next = el('next-month'), $result = el('booking-result');
const form = el('booking');

function optButton(label, pressed, disabled, onClick, aria) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'opt';
  b.textContent = label;
  b.setAttribute('aria-pressed', pressed);
  if (aria) b.setAttribute('aria-label', aria);
  b.disabled = disabled;
  b.addEventListener('click', onClick);
  return b;
}

async function api(path, opts) {
  const res = await fetch(path, opts);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || 'Serverfehler.'), { status: res.status });
  return data;
}

async function loadMonth() {
  state.loading = true; render();
  try {
    const { days } = await api(`/api/availability?month=${monthKey(state.view)}`);
    state.avail = days;
    if (state.day && !(state.avail[state.day] || []).includes(state.slot)) state.slot = null;
    if (state.day && !state.avail[state.day]) state.day = null;
  } catch {
    state.avail = {};
    showMsg('Freie Termine konnten nicht geladen werden. Bitte ruf uns an.', true);
  }
  state.loading = false; render();
}

function renderServices() {
  $services.replaceChildren(...state.cfg.services.map((s, i) =>
    optButton(s, i === state.svc, false, () => { state.svc = i; render(); })));
  el('service-info').textContent = state.cfg.descriptions[state.svc];
}

function renderCalendar() {
  const y = state.view.getFullYear(), m = state.view.getMonth();
  $month.textContent = `${MONTHS[m]} ${y}`;
  const lead = (new Date(y, m, 1).getDay() + 6) % 7; // Montag = 0
  const count = new Date(y, m + 1, 0).getDate();
  const cells = [];
  for (let i = 0; i < lead; i++) { const s = document.createElement('span'); s.className = 'empty'; cells.push(s); }
  for (let d = 1; d <= count; d++) {
    const key = ymd(y, m + 1, d);
    const open = !state.loading && !!state.avail[key];
    const wd = new Date(y, m, d).getDay();
    cells.push(optButton(String(d), state.day === key, !open,
      () => { state.day = key; state.slot = null; render(); },
      `${DAYS[wd]}, ${d}. ${MONTHS[m]}${open ? '' : ' – nicht verfügbar'}`));
  }
  $cal.replaceChildren(...cells);
  $cal.setAttribute('aria-busy', state.loading);

  const from = parse(state.cfg.from), to = parse(state.cfg.to);
  $prev.disabled = state.view <= new Date(from.getFullYear(), from.getMonth(), 1);
  $next.disabled = state.view >= new Date(to.getFullYear(), to.getMonth(), 1);
}

function renderSlots() {
  if (!state.day) {
    const hint = document.createElement('p');
    hint.className = 'slots-hint';
    hint.textContent = 'Bitte zuerst einen Tag wählen.';
    return $slots.replaceChildren(hint);
  }
  const free = state.avail[state.day] || [];
  const times = state.cfg.timesByDay[parse(state.day).getDay()] || [];
  $slots.replaceChildren(...times.map(t => {
    const ok = free.includes(t);
    const b = optButton(t, state.slot === t, !ok, () => { state.slot = t; render(); }, `${t} Uhr${ok ? '' : ' – belegt'}`);
    if (!ok) b.classList.add('taken');
    return b;
  }));
}

function summaryText() {
  const d = parse(state.day);
  return `${state.cfg.services[state.svc]} · ${DAYS[d.getDay()]}, ${d.getDate()}. ${MONTHS[d.getMonth()]} ${d.getFullYear()} · ${state.slot} Uhr`;
}

function render() {
  if (!state.cfg) return;
  renderServices();
  renderCalendar();
  renderSlots();
  const ready = !!(state.day && state.slot);
  $summary.textContent = ready ? summaryText() : 'Bitte Tag und Uhrzeit wählen.';
  $submit.disabled = !ready || state.busy;
  $submit.textContent = state.busy ? 'Wird gesendet …' : 'Termin anfragen';
}

function showMsg(text, isError = false) {
  $msg.textContent = text;
  $msg.classList.toggle('error', isError);
}

function changeMonth(delta) {
  state.view = new Date(state.view.getFullYear(), state.view.getMonth() + delta, 1);
  loadMonth();
}
$prev.addEventListener('click', () => changeMonth(-1));
$next.addEventListener('click', () => changeMonth(1));

form.addEventListener('submit', async e => {
  e.preventDefault();
  if (state.busy || !state.day || !state.slot) return;
  const data = new FormData(form);
  const value = name => String(data.get(name) || '').trim();
  const bad = {
    name: value('name').length < 2,
    phone: value('phone').replace(/\D/g, '').length < 6,
    email: !form.elements.email.validity.valid,   // leer ist erlaubt
  };
  for (const name in bad) form.elements[name].setAttribute('aria-invalid', bad[name]);
  if (bad.name || bad.phone) return showMsg('Bitte Name und Telefonnummer angeben.', true);
  if (bad.email) return showMsg('Bitte die E-Mail-Adresse prüfen oder das Feld leer lassen.', true);

  state.busy = true; showMsg(''); render();
  try {
    const summary = summaryText();
    const r = await api('/api/bookings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        service: state.cfg.services[state.svc], date: state.day, time: state.slot,
        name: data.get('name'), phone: data.get('phone'), email: data.get('email'),
        plate: data.get('plate'), message: data.get('message'),
        website: data.get('website'),
      }),
    });
    el('result-ref').textContent = r.ref;
    el('result-summary').textContent = summary;
    el('result-mail').hidden = !r.mailConfirmation;
    form.hidden = true;
    $result.hidden = false;
    $result.focus();
  } catch (err) {
    showMsg(err.message, true);
    if (err.status === 409) { state.slot = null; loadMonth(); }
  } finally {
    state.busy = false; render();
  }
});

el('book-another').addEventListener('click', () => {
  form.reset();
  state.day = null; state.slot = null;
  $result.hidden = true; form.hidden = false;
  showMsg('');
  loadMonth();
});

// ---------- Start ----------
(async () => {
  try {
    state.cfg = await api('/api/config');
    // Von der Seite einer Leistung (/?leistung=…): diese gleich auswählen
    state.svc = Math.max(0, state.cfg.slugs.indexOf(new URLSearchParams(location.search).get('leistung') || '-'));
    const from = parse(state.cfg.from);
    state.view = new Date(from.getFullYear(), from.getMonth(), 1);
    render();
    await loadMonth();
    // Ist der aktuelle Monat schon ausgebucht, direkt den nächsten zeigen
    if (!Object.keys(state.avail).length && !$next.disabled) changeMonth(1);
  } catch {
    showMsg('Die Online-Buchung ist gerade nicht erreichbar. Bitte ruf uns an.', true);
  }
})();
