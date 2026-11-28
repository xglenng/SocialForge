const el = id => document.getElementById(id);
const connect = el('connect-instagram');
const disconnect = el('disconnect-instagram');
const message = el('connection-message');
const notices = {
  connected: 'Instagram is connected to this workspace.',
  cancelled: 'Instagram authorization was cancelled.',
  failed: 'Instagram could not authorize this account. Check the Meta app and try again.',
  expired: 'That authorization request expired. Start the connection again.',
  unavailable: 'Instagram setup is unavailable at this address.',
  'select-one': 'Choose exactly one Instagram account when Meta asks which accounts to share.'
};
let current;
const result = new URL(location.href).searchParams.get('instagram');
if (Object.hasOwn(notices, result)) message.textContent = notices[result];
if (result) history.replaceState(null, '', '/connections');

async function request(path, method = 'GET') {
  const response = await fetch(path, { method, cache: 'no-store' });
  if (response.status === 401) {
    location.replace('/account');
    throw new Error('Sign in again to manage connections.');
  }
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.error || 'Could not update the connection.');
  }
  return response.json();
}

function render() {
  const { configured, connection } = current;
  el('connection-state').textContent = connection ? (connection.expired ? 'Reconnect' : 'Connected') : (configured ? 'Not connected' : 'Setup needed');
  el('connection-state').classList.toggle('scheduled', Boolean(connection && !connection.expired));
  const details = el('connection-description');
  if (connection) {
    const expiry = connection.expiresAt
      ? new Intl.DateTimeFormat('en-US', { dateStyle: 'medium' }).format(new Date(connection.expiresAt)) : null;
    const label = connection.expired ? 'Authorization expired' : expiry ? 'Authorization expires ' + expiry : 'Connected through Meta';
    details.textContent = '@' + connection.username + ' · ' + label;
  } else {
    details.textContent = configured
      ? 'Choose one professional Instagram account to link. Meta requests profile and messaging permissions for this connection. SocialForge uses the profile to identify your account.'
      : 'Add the Instagram app credentials in Render to enable this connection.';
  }
  connect.textContent = connection ? 'Reconnect Instagram' : 'Connect Instagram';
  connect.disabled = !configured;
  disconnect.hidden = !connection;
  disconnect.disabled = false;
}

connect.addEventListener('click', async () => {
  connect.disabled = true;
  disconnect.disabled = true;
  message.textContent = 'Opening Instagram authorization…';
  try {
    const { authorize } = await request('/api/instagram/start', 'POST');
    location.assign(authorize);
  } catch (error) {
    message.textContent = error.message;
    render();
  }
});

disconnect.addEventListener('click', () => {
  el('confirm-disconnect').hidden = false;
  el('confirm-remove').focus();
});
el('cancel-remove').addEventListener('click', () => {
  el('confirm-disconnect').hidden = true;
  disconnect.focus();
});
el('confirm-remove').addEventListener('click', async event => {
  const button = event.currentTarget;
  button.disabled = true;
  connect.disabled = true;
  try {
    await request('/api/instagram', 'DELETE');
    current.connection = null;
    el('confirm-disconnect').hidden = true;
    message.textContent = 'Instagram was removed from this workspace.';
  } catch (error) {
    message.textContent = error.message;
  } finally {
    button.disabled = false;
    render();
  }
});

Promise.all([request('/api/session'), request('/api/instagram')]).then(([session, data]) => {
  current = data;
  if (session.profile?.name) el('workspace-name').textContent = 'Manage the social accounts linked to ' + session.profile.name + '.';
  render();
}).catch(error => {
  el('connection-state').textContent = 'Unavailable';
  message.textContent = error.message;
});
