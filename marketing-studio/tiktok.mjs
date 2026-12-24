import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes } from 'node:crypto';
import { readJson, respond } from './campaign-store.mjs';

const hashState = (origin, state) => createHash('sha256').update(origin + ':' + state).digest('hex');

function redirect(response, result, returnPath) {
  response.writeHead(303, {
    Location: returnPath + '?tiktok=' + result, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer'
  }).end();
}

async function tiktokJson(url, options) {
  const response = await fetch(url, { ...options, redirect: 'error', signal: AbortSignal.timeout(12000) });
  if (!response.ok) throw new Error('TikTok returned HTTP ' + response.status);
  return response.json();
}

function profileAvatar(value) {
  if (typeof value !== 'string') return undefined;
  try {
    const url = new URL(value);
    if (url.protocol === 'https:' && !url.username && !url.password) return url.href;
  } catch { /* Omit invalid profile photos. */ }
}

export function createTikTok(store, { clientKey, clientSecret, publicUrl, additionalOrigin,
  route = '/api/tiktok', returnPath = '/connections', publishScope = false }) {
  const callbackRoute = route + '/callback';
  const scopes = publishScope ? ['user.info.basic', 'video.publish'] : ['user.info.basic'];
  const callbacks = new Map();
  for (const value of [publicUrl, additionalOrigin]) {
    try {
      const base = new URL(value);
      if (base.protocol === 'https:' && !base.username && !base.password) {
        callbacks.set(base.origin, new URL(callbackRoute, base));
      }
    } catch { /* TikTok requires a public HTTPS callback. */ }
  }
  const configured = Boolean(store && callbacks.size && clientKey && clientSecret);
  const key = configured ? createHmac('sha256', store.sessionKey).update('socialforge-tiktok-v1').digest() : null;

  function encryptTokens(workspace, tokens) {
    const nonce = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', key, nonce);
    cipher.setAAD(Buffer.from(workspace + ':' + tokens.open_id));
    const encrypted = Buffer.concat([cipher.update(JSON.stringify(tokens), 'utf8'), cipher.final()]);
    return Buffer.concat([nonce, cipher.getAuthTag(), encrypted]);
  }

  function accountTokens(workspace, { credential, open_id: openId }) {
    const decipher = createDecipheriv('aes-256-gcm', key, credential.subarray(0, 12));
    decipher.setAAD(Buffer.from(workspace + ':' + openId));
    decipher.setAuthTag(credential.subarray(12, 28));
    return JSON.parse(Buffer.concat([decipher.update(credential.subarray(28)), decipher.final()]));
  }

  async function connectionStatus(workspace, account, allowRefresh = true) {
    const { name, credential, open_id: openId } = account;
    const unknown = { name, statusUnknown: true };
    if (!key) return unknown;
    try {
      const tokens = accountTokens(workspace, account);
      const result = await fetch('https://open.tiktokapis.com/v2/user/info/?fields=open_id,avatar_url', {
        headers: { Authorization: 'Bearer ' + tokens.access_token },
        redirect: 'error', signal: AbortSignal.timeout(5000)
      });
      const profile = await result.json();
      const user = profile.data?.user;
      if (result.ok && user?.open_id === openId) return { name, avatarUrl: profileAvatar(user.avatar_url) };
      const errorCode = profile.error?.code ?? profile.code;
      if (result.status === 401 && errorCode === 'scope_not_authorized') return { name, expired: true };
      if (!allowRefresh || ![200, 401].includes(result.status) || errorCode !== 'access_token_invalid') return unknown;

      const status = await store.refreshTikTok(workspace, credential, async () => {
        const refreshed = await fetch('https://open.tiktokapis.com/v2/oauth/token/', {
          method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({ client_key: clientKey, client_secret: clientSecret,
            grant_type: 'refresh_token', refresh_token: tokens.refresh_token }),
          redirect: 'error', signal: AbortSignal.timeout(5000)
        });
        const data = await refreshed.json();
        if ([400, 401].includes(refreshed.status) && data.error === 'invalid_grant') return { expired: true };
        if (!refreshed.ok || data.open_id !== openId ||
            [data.access_token, data.refresh_token].some(value => typeof value !== 'string' || !value)) {
          return { statusUnknown: true };
        }
        return { credential: encryptTokens(workspace, data) };
      });
      if (!status || status.expired || status.statusUnknown) return status;
      const current = await store.readTikTok(workspace);
      return current ? await connectionStatus(workspace, current, false) : null;
    } catch {
      return unknown;
    }
  }

  async function tiktok(request, response, url, workspace) {
    const callback = callbacks.get(url.origin);
    const ready = configured && Boolean(callback);
    if (url.pathname === route && request.method === 'GET') {
      const account = await store?.readTikTok(workspace);
      return respond(response, 200, { configured: ready, connection: account ? await connectionStatus(workspace, account) : null, pending: ready ? await store.pendingTikTok(workspace) : null });
    }
    if (url.pathname === callbackRoute && request.method === 'GET') {
      if (!ready) return redirect(response, 'unavailable', returnPath);
      const state = url.searchParams.get('state');
      if (!state || !/^[A-Za-z0-9_-]{43}$/.test(state)) return redirect(response, 'expired', returnPath);
      const hash = hashState(url.origin, state);
      if (!await store.claimTikTokState(workspace, hash)) return redirect(response, 'expired', returnPath);
      const code = url.searchParams.get('code');
      if (url.searchParams.has('error') || !code || code.length > 4096) return redirect(response, 'cancelled', returnPath);
      try {
        const tokens = await tiktokJson('https://open.tiktokapis.com/v2/oauth/token/', {
          method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({ client_key: clientKey, client_secret: clientSecret, code,
            grant_type: 'authorization_code', redirect_uri: callback.href })
        });
        if ([tokens.access_token, tokens.refresh_token, tokens.open_id].some(value => typeof value !== 'string' || !value) ||
            !scopes.every(scope => tokens.scope?.split(',').map(value => value.trim()).includes(scope))) throw new Error('TikTok profile scope unavailable');
        const profile = await tiktokJson('https://open.tiktokapis.com/v2/user/info/?fields=open_id,display_name', {
          headers: { Authorization: 'Bearer ' + tokens.access_token }
        });
        const user = profile.data?.user;
        if (user?.open_id !== tokens.open_id || typeof user.display_name !== 'string' || !user.display_name.trim() ||
            user.display_name.length > 255) throw new Error('TikTok returned no usable profile');
        const saved = await store.stageTikTok(workspace, hash, {
          id: user.open_id, name: user.display_name, credential: encryptTokens(workspace, tokens)
        });
        return redirect(response, saved ? 'confirm' : 'expired', returnPath);
      } catch {
        console.warn('TikTok authorization could not be completed.');
        return redirect(response, 'failed', returnPath);
      }
    }
    if (request.headers.origin !== url.origin) return respond(response, 403, { error: 'Open SocialForge to change a connection.' });
    if (url.pathname === route + '/confirm' && request.method === 'POST') {
      if (!ready) return respond(response, 503, { error: 'TikTok Login Kit needs to be configured.' });
      let input;
      try { input = await readJson(request); } catch { return respond(response, 400, { error: 'Invalid confirmation.' }); }
      if (typeof input?.id !== 'string' || !/^[a-f0-9]{64}$/.test(input.id) || typeof input.confirm !== 'boolean') {
        return respond(response, 400, { error: 'Invalid confirmation.' });
      }
      if (!await store.resolveTikTok(workspace, input.id, input.confirm)) {
        return respond(response, 409, { error: 'This TikTok authorization expired. Start again.' });
      }
      return respond(response, 200, { connected: input.confirm });
    }
    if (url.pathname === route && request.method === 'DELETE') {
      await store?.disconnectTikTok(workspace);
      return respond(response, 200, { disconnected: true });
    }
    if (url.pathname !== route + '/start' || request.method !== 'POST') return respond(response, 405, { error: 'Method not allowed.' });
    if (!ready) return respond(response, 503, { error: 'TikTok Login Kit needs to be configured.' });
    const state = randomBytes(32).toString('base64url');
    await store.startTikTokState(workspace, hashState(url.origin, state));
    const authorize = new URL('https://www.tiktok.com/v2/auth/authorize/');
    authorize.search = new URLSearchParams({ client_key: clientKey, scope: scopes.join(','), response_type: 'code',
      redirect_uri: callback.href, state, disable_auto_auth: '1' });
    return respond(response, 200, { authorize: authorize.href });
  }
  return Object.assign(tiktok, { accountTokens });
}
