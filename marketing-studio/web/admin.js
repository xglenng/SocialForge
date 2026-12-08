const el = id => document.getElementById(id);
const metaAdResult = new URLSearchParams(location.search).get('meta-ad-library');
if (metaAdResult) history.replaceState(null, '', '/admin');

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
      detail.textContent = (active ? 'Expires ' : 'Expired ') + new Date(expiresAt).toLocaleDateString('en-US', { timeZone: 'America/Denver' }) +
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

const grantForm = el('admin-credit-grant');
let pendingGrant;
grantForm.addEventListener('submit', async event => {
  event.preventDefault();
  const button = grantForm.querySelector('button');
  if (button.disabled) return;
  const status = el('admin-credit-grant-status');
  const target = grantForm.elements.target.value;
  const credits = grantForm.elements.credits.valueAsNumber;
  if (pendingGrant?.target !== target || pendingGrant?.credits !== credits) {
    pendingGrant = { target, credits, id: crypto.randomUUID() };
  }
  button.disabled = true;
  status.textContent = 'Granting test credits…';
  try {
    const { result, usage } = await request('/api/admin/test-credits', 'POST', pendingGrant);
    status.textContent = (result === 'duplicate' ? 'Grant already applied. ' : credits.toLocaleString() + ' test credits granted. ') +
      usage.creditsRemaining.toLocaleString() + ' credits available.';
    grantForm.elements.credits.value = '';
    pendingGrant = null;
    void loadActiveUsers();
  } catch (error) {
    status.textContent = error.message;
  } finally {
    button.disabled = false;
  }
});

async function loadActiveUsers() {
  const section = el('admin-users');
  const status = el('admin-users-status');
  section.hidden = false;
  try {
    const { users } = await request('/api/admin/users');
    const workspaces = new Map(users.filter(user => user.workspace).map(user => [user.workspace, user.name || user.workspace]));
    if (workspaces.size) {
      const select = grantForm.elements.target;
      const selected = select.value;
      select.replaceChildren(new Option('Choose workspace', ''), ...[...workspaces].map(([id, name]) => new Option(name, id)));
      if (workspaces.has(selected)) select.value = selected;
      grantForm.hidden = false;
    }
    const count = new Intl.NumberFormat('en-US');
    const number = value => value === null ? '—' : count.format(value);
    el('admin-users-rows').replaceChildren(...users.map(user => {
      const row = document.createElement('tr');
      const plan = { starter: 'Starter', growth: 'Growth', studio: 'Studio', unavailable: 'Unavailable' }[user.plan] || user.plan;
      const cells = [user.login, user.name || '—', plan + (user.customAllowance ? ' · Custom allowance' : ''),
        number(user.monthlyUsed), number(user.allowance), number(user.monthlyRemaining), number(user.purchasedRemaining)];
      cells.forEach((value, index) => {
        const cell = document.createElement(index === 0 ? 'th' : 'td');
        if (index === 0) cell.scope = 'row';
        cell.textContent = value;
        row.append(cell);
      });
      return row;
    }));
    el('admin-users-table').hidden = !users.length;
    status.textContent = users.length ? '' : 'No active accounts found.';
  } catch (error) {
    status.textContent = error.message;
  }
}

request('/api/session').then(session => {
  if (session.canManageMetaAdLibrary) void setupMetaAdLibrary();
  if (session.canViewAccountUsage) void loadActiveUsers();
}).catch(error => { el('admin-status').textContent = error.message; });
