const el = id => document.getElementById(id);
const connect = el('connect-instagram');
const disconnect = el('disconnect-instagram');
const message = el('connection-message');
const notices = {
  connected: 'Instagram is connected to this workspace.',
  'choose-account': 'Choose which Instagram account to link to this workspace.',
  cancelled: 'Instagram authorization was cancelled.',
  failed: 'Instagram could not authorize this account. Check the Meta app and try again.',
  expired: 'That authorization request expired. Start the connection again.',
  unavailable: 'Instagram setup is unavailable at this address.',
  'select-one': 'Choose exactly one Instagram account when Meta asks which accounts to share.'
};
let current;
const workspace = request('/api/session').then(session => {
  if (session.canManageMetaAdLibrary) void setupMetaAdLibrary();
  if (session.profile?.name) el('workspace-name').textContent = 'Manage the social accounts linked to ' + session.profile.name + '.';
  return session.profile;
});
const connectionQuery = new URL(location.href).searchParams;
const result = connectionQuery.get('instagram');
const facebookResult = connectionQuery.get('facebook');
if (Object.hasOwn(notices, result)) message.textContent = notices[result];
const tiktokResult = connectionQuery.get('tiktok');
const metaAdResult = connectionQuery.get('meta-ad-library');
if (result || facebookResult || tiktokResult || metaAdResult) history.replaceState(null, '', '/connections');

async function request(path, method = 'GET', body) {
  const response = await fetch(path, { method, cache: 'no-store', ...(body ? {
    headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
  } : {}) });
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

function renderConnection(provider, label, { configured, connection }, name, detail, profile) {
  const connect = el('connect-' + provider);
  const account = el(provider + '-account');
  const manage = el(provider + '-manage');
  const expired = Boolean(connection?.expired);
  const showPrimary = !connection || expired;
  const actionGroup = el(provider + (showPrimary ? '-primary' : '-actions'));
  const status = el((provider === 'instagram' ? 'connection' : provider) + '-state');

  status.textContent = expired ? 'Needs reconnection' : connection?.statusUnknown ? 'Status unavailable' : connection ? 'Connected' : configured ? 'Not connected' : 'Setup needed';
  status.classList.toggle('scheduled', Boolean(connection && !expired && !connection.statusUnknown));
  account.hidden = !connection;
  if (!connection) manage.open = false;
  el(provider + '-name').textContent = name;
  const avatar = el(provider + '-avatar');
  const accountName = name.trim().toLowerCase();
  const workspaceName = profile?.name?.trim().toLowerCase();
  const isMaia = workspaceName === 'maia front desk' && ['@get.maia', 'maia front desk'].includes(accountName);
  const isSocialForge = (provider === 'instagram' && accountName === '@get.socialforge') ||
    (provider === 'facebook' && accountName === 'socialforge' && workspaceName === 'socialforge');
  avatar.replaceChildren();
  if (connection && (isMaia || isSocialForge)) {
    const image = document.createElement('img');
    image.src = isMaia ? '/maia-account-avatar.png' : '/socialforge-icon.svg';
    image.alt = '';
    avatar.append(image);
  } else if (connection) {
    const platformIcon = account.closest('.connection-card').querySelector('.connection-icon');
    avatar.append(platformIcon.cloneNode(true));
  }
  el((provider === 'instagram' ? 'connection' : provider) + '-description').textContent = detail;
  el(provider + '-setup').hidden = configured;
  if (connect.parentElement !== actionGroup) actionGroup.prepend(connect);
  connect.className = showPrimary ? 'primary' : 'secondary';
  connect.textContent = connection ? 'Reconnect' : 'Connect';
  connect.setAttribute('aria-label', connect.textContent + ' ' + label);
  connect.disabled = !configured;
}

const instagramSelection = document.createElement('form');
instagramSelection.className = 'draft-actions';
instagramSelection.hidden = true;
el('instagram-signin-hint').after(instagramSelection);

function renderInstagramSelection(selection) {
  instagramSelection.replaceChildren();
  instagramSelection.hidden = !selection;
  if (!selection) return;

  const label = document.createElement('label');
  label.textContent = 'Instagram account for this workspace';
  const accounts = document.createElement('select');
  accounts.required = true;
  accounts.append(new Option('Choose an account', ''), ...selection.accounts.map(account =>
    new Option('@' + account.username, account.id)));
  label.append(accounts);
  const submit = document.createElement('button');
  submit.type = 'submit';
  submit.className = 'primary';
  submit.textContent = 'Link Instagram account';
  instagramSelection.append(label, submit);
  instagramSelection.onsubmit = async event => {
    event.preventDefault();
    submit.disabled = true;
    try {
      await request('/api/instagram/confirm', 'POST', { selectionId: selection.id, accountId: accounts.value });
      location.assign('/connections?instagram=connected');
    } catch (error) {
      message.textContent = error.message;
      submit.disabled = false;
    }
  };
}

function render() {
  const { connection, profile } = current;
  const expiry = connection?.expiresAt
    ? new Intl.DateTimeFormat('en-US', { dateStyle: 'medium' }).format(new Date(connection.expiresAt)) : null;
  const label = connection?.expired ? 'Authorization expired' : expiry ? 'Authorization expires ' + expiry : 'Connected through Meta';
  renderConnection('instagram', 'Instagram', current, connection ? '@' + connection.username : '', label, profile);
  const hint = el('instagram-signin-hint');
  hint.hidden = !current.configured || !current.facebookLogin;
  const placement = connection && !connection.expired ? el('instagram-manage') : el('instagram-account');
  if (placement === el('instagram-manage')) placement.append(hint);
  else placement.before(hint);
  connect.setAttribute('aria-describedby', hint.hidden ? 'connection-state' : hint.id);
  disconnect.disabled = false;
  renderInstagramSelection(current.selection);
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
    if (!current.connection) connect.focus();
  }
});

Promise.all([workspace, request('/api/instagram')]).then(([profile, data]) => {
  current = { ...data, profile };
  render();
}).catch(error => {
  el('connection-state').textContent = 'Unavailable';
  message.textContent = error.message;
});

function setupSocialConnection(provider, label, result, notices) {
  const status = el(provider + '-state');
  const message = el(provider + '-message');
  const connect = el('connect-' + provider);
  const disconnect = el('disconnect-' + provider);
  const remove = el('remove-' + provider);
  const confirm = el(provider + '-confirm');
  const endpoint = '/api/' + provider;
  if (Object.hasOwn(notices, result)) message.textContent = notices[result];

  let pendingProfile;
  async function refresh() {
    const [{ configured, connection, pending }, profile] = await Promise.all([request(endpoint), workspace]);
    renderConnection(provider, label, { configured, connection }, connection?.name || label, '', profile);
    disconnect.disabled = false;
    if (provider === 'tiktok') {
      pendingProfile = pending;
      el('tiktok-pending').hidden = !pending;
      el('tiktok-pending-name').textContent = pending?.name ?? '';
    }
  }

  if (provider === 'tiktok') {
    const accept = el('tiktok-confirm-profile');
    const cancel = el('tiktok-cancel-profile');
    for (const button of [accept, cancel]) button.addEventListener('click', async () => {
      if (!pendingProfile) return;
      accept.disabled = cancel.disabled = true;
      const linking = button === accept;
      try {
        await request('/api/tiktok/confirm', 'POST', { id: pendingProfile.id, confirm: linking });
        await refresh();
        message.textContent = linking ? 'TikTok account connected.' : 'Profile skipped. Switch accounts on TikTok, then try again.';
      } catch (error) {
        message.textContent = error.message;
      } finally {
        accept.disabled = cancel.disabled = false;
      }
    });
  }

  connect.addEventListener('click', async () => {
    connect.disabled = true;
    disconnect.disabled = true;
    message.textContent = 'Opening authorization…';
    try {
      const { authorize } = await request(endpoint + '/start', 'POST');
      location.assign(authorize);
    } catch (error) {
      message.textContent = error.message;
      connect.disabled = false;
      disconnect.disabled = false;
    }
  });
  disconnect.addEventListener('click', () => {
    confirm.hidden = false;
    remove.focus();
  });
  el('cancel-' + provider).addEventListener('click', () => {
    confirm.hidden = true;
    disconnect.focus();
  });
  remove.addEventListener('click', async () => {
    remove.disabled = true;
    try {
      await request(endpoint, 'DELETE');
      confirm.hidden = true;
      message.textContent = label + ' removed from this workspace.';
      await refresh();
      connect.focus();
    } catch (error) {
      message.textContent = error.message;
    } finally {
      remove.disabled = false;
    }
  });
  refresh().catch(error => {
    status.textContent = 'Unavailable';
    message.textContent = error.message;
  });
}

function connectionNotices(label) {
  return {
    connected: label + ' connected.',
    cancelled: 'Authorization was cancelled.',
    expired: 'This authorization expired. Start the connection again.',
    unavailable: 'Setup is unavailable at this address.',
    failed: 'Authorization could not be completed. Check the app settings and try again.'
  };
}

setupSocialConnection('facebook', 'Facebook Page', facebookResult, {
  ...connectionNotices('Facebook Page'),
  'unexpected-permissions': 'Meta returned permissions outside the selected Facebook Page. SocialForge did not save the connection.',
  'no-pages': 'Meta did not return a Page. Sign in with a Facebook profile that manages the Page and grant access.',
  'select-one': 'Choose one Facebook Page when Meta asks which Pages to share.'
});
setupSocialConnection('tiktok', 'TikTok account', tiktokResult, connectionNotices('TikTok account'));

async function setupMetaAdLibrary() {
  const card = el('meta-ad-library-card');
  const state = el('meta-ad-library-state');
  const detail = el('meta-ad-library-detail');
  const message = el('meta-ad-library-message');
  const reconnect = el('meta-ad-library-reconnect');
  card.hidden = false;
  const outcomes = {
    connected: 'Meta Ad Library connected. SocialForge verified access using Tinkera’s Page ID.',
    expired: 'This sign-in request expired. Start reconnecting again.',
    cancelled: 'Meta sign-in was cancelled or did not return authorization.',
    unavailable: 'Meta sign-in is unavailable at this address.',
    failed: 'Meta did not issue a valid long-lived user token. Check the Meta app configuration and try again.',
    code: 'Meta did not exchange the sign-in code for a user token.',
    inspect: 'Meta’s token inspection did not confirm a valid long-lived user token for this app.',
    exchange: 'Meta did not extend the user token.',
    save: 'SocialForge verified Ad Library access but could not save the token.',
    access: 'Meta issued a token, but the Tinkera Ad Library query failed. Sign in with the Meta account approved for Ad Library access.'
  };
  if (Object.hasOwn(outcomes, metaAdResult)) message.textContent = outcomes[metaAdResult];
  try {
    const { configured, expiresAt, verifiedAds, hasRenderToken } = await request('/api/meta-ad-library');
    const stored = verifiedAds !== null;
    const active = stored && (!expiresAt || Date.parse(expiresAt) > Date.now());
    state.textContent = active ? 'Connected' : expiresAt ? 'Expired' : hasRenderToken ? 'Render token configured' : 'Not connected';
    state.classList.toggle('scheduled', active);
    if (expiresAt) {
      detail.textContent = (active ? 'Expires ' : 'Expired ') + new Date(expiresAt).toLocaleDateString() +
        (verifiedAds === null ? '' : ' · Last verification returned ' + verifiedAds + ' Tinkera ads.');
    } else if (stored) {
      detail.textContent = 'Meta reports no scheduled token expiry · Last verification returned ' + verifiedAds + ' Tinkera ads.';
    } else {
      detail.textContent = 'Sign in with the Facebook account approved for Ad Library access.';
    }
    if (!configured) detail.textContent = 'Set the Ad Library Meta app credentials, Login for Business configuration ID, and public HTTPS URL in Render to enable reconnect.';
    reconnect.disabled = !configured;
  } catch (error) {
    state.textContent = 'Unavailable';
    message.textContent = error.message;
  }

  reconnect.addEventListener('click', async () => {
    reconnect.disabled = true;
    try {
      const { authorize } = await request('/api/meta-ad-library/start', 'POST');
      location.assign(authorize);
    } catch (error) {
      message.textContent = error.message;
      reconnect.disabled = false;
    }
  });
}
