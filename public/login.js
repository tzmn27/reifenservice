// Anmeldung für die Admin-Seite. Der Server setzt bei Erfolg ein Sitzungs-Cookie.
const form = document.getElementById('login');
const msg = document.getElementById('login-msg');
const button = form.querySelector('button');

form.addEventListener('submit', async e => {
  e.preventDefault();
  msg.textContent = '';
  button.disabled = true;
  try {
    const res = await fetch('/api/admin/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ user: form.elements.user.value.trim(), password: form.elements.password.value }),
    });
    if (res.ok) return location.replace('/admin');
    msg.textContent = (await res.json().catch(() => ({}))).error || 'Anmeldung fehlgeschlagen.';
    form.elements.password.select();
  } catch {
    msg.textContent = 'Der Server ist nicht erreichbar.';
  }
  button.disabled = false;
});
