// Anmeldung für die Admin-Seite. Der Server setzt bei Erfolg ein Sitzungs-Cookie.
const form = document.getElementById('login');
const msg = document.getElementById('login-msg');
const button = form.querySelector('button');

// Nach dem Cloudflare-Login schickt der Browser das Sitzungs-Cookie (SameSite=Strict) beim ersten Aufruf nicht mit.
// Diese Anfrage kommt von der Seite selbst und enthält es: Wer noch angemeldet ist, landet direkt bei den Terminen.
fetch('/api/admin/push').then(res => { if (res.ok) location.replace('/admin'); }).catch(() => {});

form.addEventListener('submit', async e => {
  e.preventDefault();
  msg.textContent = '';
  button.disabled = true;
  try {
    const res = await fetch('/api/admin/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ user: form.elements.user.value.trim(), password: form.elements.password.value, remember: form.elements.remember.checked }),
    });
    if (res.ok) return location.replace('/admin');
    msg.textContent = (await res.json().catch(() => ({}))).error || 'Anmeldung fehlgeschlagen.';
    form.elements.password.select();
  } catch {
    msg.textContent = 'Der Server ist nicht erreichbar.';
  }
  button.disabled = false;
});
