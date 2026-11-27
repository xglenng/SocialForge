const el = id => document.getElementById(id);
const status = el('account-status');
const query = new URLSearchParams(location.search);
const inviteToken = new URLSearchParams(location.hash.slice(1)).get('invite');
const isProfile = query.get('setup') === 'maia' || query.get('profile') === '1';
const isInvite = !inviteToken && query.get('invite') === '1';
const profileForm = el('profile-form');

async function request(path, options) {
  const response = await fetch(path, { cache: 'no-store', ...options });
  if (response.status === 401 && path === '/api/business') {
    location.replace('/account');
    return null;
  }
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Please try again.');
  return data;
}

async function send(form, path, method, payload, onSuccess) {
  const submit = form.querySelector('button[type=submit]');
  submit.disabled = true;
  status.textContent = 'Working…';
  try {
    const data = await request(path, { method, headers: {'Content-Type':'application/json'}, body: JSON.stringify(payload) });
    if (data) onSuccess(data);
  } catch (error) {
    status.textContent = error.message || 'Please try again.';
  } finally {
    submit.disabled = false;
  }
}

const openWorkspace = () => { location.href = '/'; };
const userValues = form => Object.fromEntries(new FormData(form));

el('login-form').addEventListener('submit', event => {
  event.preventDefault();
  const form = event.currentTarget;
  send(form, '/api/session', 'POST', userValues(form), openWorkspace);
});
el('setup-form').addEventListener('submit', event => {
  event.preventDefault();
  const form = event.currentTarget;
  const { email, password, confirmation } = userValues(form);
  if (password !== confirmation) {
    status.textContent = 'The passwords must match.';
    form.elements.confirmation.focus();
    return;
  }
  send(form, '/api/setup', 'POST', { email, password }, openWorkspace);
});

if (inviteToken) {
  el('onboarding').hidden = false;
  el('profile-back').textContent = 'Sign in instead';
  el('profile-back').href = '/account';
  el('onboarding').querySelector('h1').textContent = 'Set up your business';
  el('invite-email-field').hidden = false;
  el('invite-confirmation-field').hidden = false;
  for (const name of ['email', 'confirmation', 'password']) {
    profileForm.elements[name].disabled = false;
    profileForm.elements[name].required = true;
  }
  const submit = profileForm.querySelector('button[type=submit]');
  submit.textContent = 'Accept invite';
  submit.disabled = false;
} else if (isInvite) {
  request('/api/session').then(account => {
    if (!account.canInvite) throw new Error('Only the owner can invite a business.');
    el('invite-panel').hidden = false;
  }).catch(error => { status.textContent = error.message; });
} else if (isProfile) {
  el('onboarding').hidden = false;
  request('/api/business').then(data => {
    if (!data) return;
    for (const [key, value] of Object.entries(data.profile)) profileForm.elements[key].value = value;
    el('maia-password').hidden = data.configured;
    profileForm.elements.password.disabled = data.configured;
    profileForm.elements.password.required = !data.configured;
    el('onboarding').querySelector('h1').textContent = data.configured ? 'Business profile' : 'Set up Maia';
    profileForm.querySelector('button[type=submit]').disabled = false;
  }).catch(error => { status.textContent = error.message; });
} else {
  el('sign-in').hidden = false;
  fetch('/api/setup', { cache: 'no-store' }).then(response => response.ok ? response.json() : null).then(setup => {
    if (setup && !setup.configured) {
      el('sign-in').hidden = true;
      el('first-account').hidden = false;
    }
  }).catch(() => {});
}

el('invite-form').addEventListener('submit', event => {
  event.preventDefault();
  const form = event.currentTarget;
  send(form, '/api/business-invites', 'POST', userValues(form), data => {
    el('invite-link').value = data.link;
    el('invite-result').hidden = false;
    status.textContent = 'Invite ready to share.';
  });
});

el('copy-invite').addEventListener('click', async () => {
  const link = el('invite-link');
  try {
    await navigator.clipboard.writeText(link.value);
    status.textContent = 'Invite link copied.';
  } catch {
    link.select();
    status.textContent = 'The link is selected. Copy it to share.';
  }
});

profileForm.addEventListener('submit', event => {
  event.preventDefault();
  const { email, password, confirmation, ...profile } = userValues(profileForm);
  if (inviteToken && password !== confirmation) {
    status.textContent = 'The passwords must match.';
    profileForm.elements.confirmation.focus();
    return;
  }
  if (inviteToken) {
    send(profileForm, '/api/business-invites/accept', 'POST', { token: inviteToken, email, password, profile }, openWorkspace);
  } else {
    send(profileForm, '/api/business', 'PUT', { profile, password }, openWorkspace);
  }
});
