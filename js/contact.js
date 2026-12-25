// Contact form. Progressive enhancement: with no JS the plain <form> works via
// its mailto: action; with JS it validates, posts to /api/contact, and offers a
// prefilled mailto: link if the server can't be reached.

const EMAIL = 'eugene.vince55@gmail.com';

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function initForm() {
  const form = document.querySelector('[data-contact-form]');
  if (!form) return;
  const status = form.querySelector('[data-form-status]');
  const field = (id) => form.querySelector('#' + id);

  function setError(input, msg) {
    input.setAttribute('aria-invalid', msg ? 'true' : 'false');
    const err = form.querySelector(`[data-err-for="${input.id}"]`);
    if (err) err.textContent = msg || '';
    return !msg;
  }
  function validate() {
    const name = field('cf-name'), email = field('cf-email'), msg = field('cf-message');
    let ok = true;
    ok = setError(name, name.value.trim() ? '' : 'Please add your name.') && ok;
    ok = setError(email, /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.value.trim()) ? '' : 'Enter a valid email.') && ok;
    ok = setError(msg, msg.value.trim().length >= 4 ? '' : 'A short message, please.') && ok;
    return ok;
  }

  form.addEventListener('submit', async (e) => {
    if (!validate()) { e.preventDefault(); const bad = form.querySelector('[aria-invalid="true"]'); if (bad) bad.focus(); return; }
    e.preventDefault(); // JS path: try the API, fall back to the mailto: the form already points at
    const btn = form.querySelector('[type="submit"]');
    const data = Object.fromEntries(new FormData(form).entries());
    if (btn) { btn.disabled = true; btn.textContent = 'Sending…'; }
    try {
      const res = await fetch('/api/contact', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data),
      });
      if (!res.ok) throw new Error(res.status);
      show('ok', `Thanks, ${esc(data.name || 'there')} — message received. I usually reply within a day or two.`);
      form.reset();
    } catch {
      const mail = `mailto:${EMAIL}?subject=${encodeURIComponent('Hello from chai-homelab')}&body=${encodeURIComponent((data.message || '') + '\n\n— ' + (data.name || '') + ' (' + (data.email || '') + ')')}`;
      show('err', `Couldn't reach the server just now — <a href="${mail}">open this in your mail app</a> instead, or write to <a href="mailto:${EMAIL}">${EMAIL}</a>.`);
    } finally {
      if (btn) { btn.disabled = false; btn.innerHTML = 'Send message <svg class="ico" aria-hidden="true"><use href="#i-send"></use></svg>'; }
    }
  });

  function show(kind, html) {
    if (!status) return;
    status.className = 'form-status is-on ' + (kind === 'ok' ? 'is-ok' : 'is-err');
    status.innerHTML = html;
    status.setAttribute('role', kind === 'ok' ? 'status' : 'alert');
  }
}

export function initContact() {
  initForm();
}
