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
const connectionQuery = new URL(location.href).searchParams;
const result = connectionQuery.get('instagram');
const facebookResult = connectionQuery.get('facebook');
if (Object.hasOwn(notices, result)) message.textContent = notices[result];
if (result || facebookResult) history.replaceState(null, '', '/connections');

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

const facebookMessage = el('facebook-message');
const facebookConnect = el('connect-facebook');
const facebookDisconnect = el('disconnect-facebook');
const facebookRemove = el('remove-facebook');
const facebookConfirm = el('facebook-confirm');
const facebookNotices = {
  connected: 'Facebook Page connected.',
  cancelled: 'Facebook authorization was cancelled.',
  expired: 'This authorization expired. Start the connection again.',
  unavailable: 'Facebook Page setup is unavailable at this address.',
  failed: 'Meta could not complete Facebook authorization. Check the app settings and try again.',
  'no-pages': 'Meta did not return a Page. Sign in with a Facebook profile that manages the Page and grant access.',
  'select-one': 'Choose one Facebook Page when Meta asks which Pages to share.'
};
if (Object.hasOwn(facebookNotices, facebookResult)) facebookMessage.textContent = facebookNotices[facebookResult];

async function refreshFacebook() {
  const { configured, connection } = await request('/api/facebook');
  el('facebook-state').textContent = connection ? 'Connected' : configured ? 'Not connected' : 'Setup needed';
  el('facebook-state').classList.toggle('scheduled', Boolean(connection));
  el('facebook-description').textContent = connection ? connection.name : configured
    ? 'Choose a Facebook Page you manage in Meta.'
    : 'Add the Facebook Pages login configuration to enable this connection.';
  facebookConnect.textContent = connection ? 'Reconnect Facebook Page' : 'Connect Facebook Page';
  facebookConnect.disabled = !configured;
  facebookDisconnect.hidden = !connection;
}

facebookConnect.addEventListener('click', async () => {
  facebookConnect.disabled = true;
  facebookDisconnect.disabled = true;
  facebookMessage.textContent = 'Opening Facebook authorization…';
  try {
    const { authorize } = await request('/api/facebook/start', 'POST');
    location.assign(authorize);
  } catch (error) {
    facebookMessage.textContent = error.message;
    facebookConnect.disabled = false;
    facebookDisconnect.disabled = false;
  }
});

facebookDisconnect.addEventListener('click', () => {
  facebookConfirm.hidden = false;
  facebookRemove.focus();
});
el('cancel-facebook').addEventListener('click', () => {
  facebookConfirm.hidden = true;
  facebookDisconnect.focus();
});
facebookRemove.addEventListener('click', async () => {
  facebookRemove.disabled = true;
  try {
    await request('/api/facebook', 'DELETE');
    facebookConfirm.hidden = true;
    facebookMessage.textContent = 'Facebook Page removed from this workspace.';
    await refreshFacebook();
    facebookConnect.focus();
  } catch (error) {
    facebookMessage.textContent = error.message;
  } finally {
    facebookRemove.disabled = false;
  }
});

refreshFacebook().catch(error => {
  el('facebook-state').textContent = 'Unavailable';
  facebookMessage.textContent = error.message;
});
