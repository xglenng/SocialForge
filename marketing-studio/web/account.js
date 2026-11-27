const el = id => document.getElementById(id);
const status = el('account-status');
const isSetup = new URLSearchParams(location.search).get('setup') === 'maia';
const profileForm = el('profile-form');
const passwordField = profileForm.elements.password;

function send(form, path, method, payload, onSuccess) {
  form.querySelector('button').disabled = true;
  status.textContent = 'Working…';
  fetch(path, { method, headers: {'Content-Type':'application/json'}, body: JSON.stringify(payload) })
    .then(async response => {
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      onSuccess(data);
    })
    .catch(error => status.textContent = error.message || 'Please try again.')
    .finally(() => form.querySelector('button').disabled = false);
}

el('sign-in').hidden = isSetup;
el('onboarding').hidden = !isSetup;

el('login-form').addEventListener('submit', event => {
  event.preventDefault();
  const form = event.currentTarget;
  send(form, '/api/session', 'POST', Object.fromEntries(new FormData(form)), () => { location.href = '/'; });
});

if (isSetup) {
  fetch('/api/business', { cache:'no-store' })
    .then(async response => {
      if (response.status === 401) {
        location.replace('/account');
        return;
      }
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      for (const [key,value] of Object.entries(data.profile)) profileForm.elements[key].value = value;
      el('maia-password').hidden = data.configured;
      passwordField.disabled = data.configured;
      passwordField.required = !data.configured;
      el('onboarding').querySelector('h1').textContent = data.configured ? 'Maia business profile' : 'Set up Maia';
      profileForm.querySelector('button').disabled = false;
    })
    .catch(error => status.textContent = error.message);
}

profileForm.addEventListener('submit', event => {
  event.preventDefault();
  const { password, ...profile } = Object.fromEntries(new FormData(profileForm));
  send(profileForm, '/api/business', 'PUT', { profile, password }, () => { location.href = '/'; });
});
