import { createCipheriv, createHash, createHmac, randomBytes } from 'node:crypto';
import { respond } from './campaign-store.mjs';

const callbackPath = '/api/instagram/callback';
const stateHash = state => createHash('sha256').update(state).digest('hex');

function redirectToConnections(response, result) {
  response.writeHead(303, {
    Location: '/connections?instagram=' + result,
    'Cache-Control': 'no-store',
    'Referrer-Policy': 'no-referrer'
  }).end();
}

async function metaJson(url, options) {
  const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(12000), ...options });
  if (!response.ok) throw new Error('Instagram API HTTP ' + response.status);
  return response.json();
}

export function createInstagram(store, { appId, appSecret, callbackUrl }) {
  let callback;
  try {
    const candidate = new URL(callbackUrl);
    if (candidate.protocol === 'https:' && candidate.pathname === callbackPath && !candidate.search &&
        !candidate.hash && !candidate.username && !candidate.password) callback = candidate;
  } catch {}
  const configured = Boolean(store && /^\d+$/.test(appId ?? '') && appSecret && callback);
  const encryptionKey = configured ? createHmac('sha256', appSecret).update('socialforge-instagram-tokens-v1').digest() : null;

  async function exchange(code) {
    const fields = new FormData();
    for (const [key, value] of Object.entries({
      client_id: appId, client_secret: appSecret, grant_type: 'authorization_code',
      redirect_uri: callback.href, code
    })) fields.set(key, value);
    const shortResponse = await metaJson('https://api.instagram.com/oauth/access_token', { method: 'POST', body: fields });
    const short = shortResponse.data?.[0] ?? shortResponse;
    if (typeof short.access_token !== 'string' || !short.access_token) throw new Error('Instagram returned no short-lived token');

    const tokenUrl = new URL('https://graph.instagram.com/access_token');
    tokenUrl.search = new URLSearchParams({
      grant_type: 'ig_exchange_token', client_secret: appSecret, access_token: short.access_token
    });
    const long = await metaJson(tokenUrl);
    if (typeof long.access_token !== 'string' || !long.access_token ||
        !Number.isFinite(long.expires_in) || long.expires_in <= 0) throw new Error('Instagram returned no usable long-lived token');

    const account = await metaJson('https://graph.instagram.com/me?fields=user_id,username', {
      headers: { Authorization: 'Bearer ' + long.access_token }
    });
    const userId = String(account.user_id ?? account.id ?? '');
    if (!/^\d+$/.test(userId) || !/^[A-Za-z0-9._]{1,30}$/.test(account.username ?? '')) {
      throw new Error('Instagram returned no professional account profile');
    }
    return { userId, username: account.username, accessToken: long.access_token, expiresAt: new Date(Date.now() + long.expires_in * 1000) };
  }

  function encrypt(token, workspace, userId) {
    const nonce = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', encryptionKey, nonce);
    cipher.setAAD(Buffer.from(workspace + ':' + userId));
    const encrypted = Buffer.concat([cipher.update(token, 'utf8'), cipher.final()]);
    return Buffer.concat([nonce, cipher.getAuthTag(), encrypted]);
  }

  return async function instagram(request, response, url, workspace) {
    const { pathname, origin, searchParams } = url;
    if (pathname === '/api/instagram' && request.method === 'GET') {
      const account = await store?.readInstagram(workspace);
      const connection = account ? {
        username: account.username,
        expiresAt: account.expires_at,
        expired: account.expires_at <= new Date()
      } : null;
      return respond(response, 200, { configured: configured && origin === callback.origin, connection });
    }

    if (pathname === callbackPath && request.method === 'GET') {
      if (!configured || origin !== callback.origin) return redirectToConnections(response, 'unavailable');
      const state = searchParams.get('state');
      if (!state || !/^[A-Za-z0-9_-]{43}$/.test(state)) return redirectToConnections(response, 'expired');
      const hash = stateHash(state);
      if (!await store.claimInstagramState(workspace, hash)) return redirectToConnections(response, 'expired');
      const code = searchParams.get('code');
      if (searchParams.has('error') || !code || code.length > 4096) {
        await store.clearInstagramState(workspace, hash);
        return redirectToConnections(response, 'cancelled');
      }

      try {
        const account = await exchange(code);
        const saved = await store.connectInstagram(workspace, hash, {
          userId: account.userId, username: account.username, expiresAt: account.expiresAt,
          encrypted: encrypt(account.accessToken, workspace, account.userId)
        });
        return redirectToConnections(response, saved ? 'connected' : 'expired');
      } catch {
        await store.clearInstagramState(workspace, hash);
        console.warn('Instagram authorization could not be completed.');
        return redirectToConnections(response, 'failed');
      }
    }

    if (request.headers.origin !== origin) {
      return respond(response, 403, { error: 'Open SocialForge to change a connection.' });
    }
    if (pathname === '/api/instagram' && request.method === 'DELETE') {
      await store?.disconnectInstagram(workspace);
      return respond(response, 200, { disconnected: true });
    }
    if (pathname !== '/api/instagram/start' || request.method !== 'POST') {
      return respond(response, 405, { error: 'Method not allowed.' });
    }
    if (!configured || origin !== callback.origin) {
      return respond(response, 503, { error: 'Instagram connection needs a Meta app configured for this SocialForge address.' });
    }

    const state = randomBytes(32).toString('base64url');
    await store.startInstagramState(workspace, stateHash(state));
    const authorize = new URL('https://www.instagram.com/oauth/authorize');
    authorize.search = new URLSearchParams({
      client_id: appId, redirect_uri: callback.href, response_type: 'code',
      scope: 'instagram_business_basic', enable_fb_login: 'false', force_reauth: 'true', state
    });
    return respond(response, 200, { authorize: authorize.href });
  };
}
