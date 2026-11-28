import { createCipheriv, createHash, createHmac, randomBytes } from 'node:crypto';
import { respond } from './campaign-store.mjs';

const callbackPath = '/api/tiktok/callback';
const hashState = (origin, state) => createHash('sha256').update(origin + ':' + state).digest('hex');

function redirect(response, result) {
  response.writeHead(303, {
    Location: '/connections?tiktok=' + result, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer'
  }).end();
}

async function tiktokJson(url, options) {
  const response = await fetch(url, { ...options, redirect: 'error', signal: AbortSignal.timeout(12000) });
  if (!response.ok) throw new Error('TikTok returned HTTP ' + response.status);
  return response.json();
}

export function createTikTok(store, { clientKey, clientSecret, publicUrl, additionalOrigin }) {
  const callbacks = new Map();
  for (const value of [publicUrl, additionalOrigin]) {
    try {
      const base = new URL(value);
      if (base.protocol === 'https:' && !base.username && !base.password) {
        callbacks.set(base.origin, new URL(callbackPath, base));
      }
    } catch { /* TikTok requires a public HTTPS callback. */ }
  }
  const configured = Boolean(store && callbacks.size && clientKey && clientSecret);
  const key = configured ? createHmac('sha256', store.sessionKey).update('socialforge-tiktok-v1').digest() : null;

  return async function tiktok(request, response, url, workspace) {
    const callback = callbacks.get(url.origin);
    const ready = configured && Boolean(callback);
    if (url.pathname === '/api/tiktok' && request.method === 'GET') {
      return respond(response, 200, { configured: ready, connection: (await store?.readTikTok(workspace)) ?? null });
    }
    if (url.pathname === callbackPath && request.method === 'GET') {
      if (!ready) return redirect(response, 'unavailable');
      const state = url.searchParams.get('state');
      if (!state || !/^[A-Za-z0-9_-]{43}$/.test(state)) return redirect(response, 'expired');
      const hash = hashState(url.origin, state);
      if (!await store.claimTikTokState(workspace, hash)) return redirect(response, 'expired');
      const code = url.searchParams.get('code');
      if (url.searchParams.has('error') || !code || code.length > 4096) return redirect(response, 'cancelled');
      try {
        const tokens = await tiktokJson('https://open.tiktokapis.com/v2/oauth/token/', {
          method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({ client_key: clientKey, client_secret: clientSecret, code,
            grant_type: 'authorization_code', redirect_uri: callback.href })
        });
        if ([tokens.access_token, tokens.refresh_token, tokens.open_id].some(value => typeof value !== 'string' || !value) ||
            !tokens.scope?.split(',').map(scope => scope.trim()).includes('user.info.basic')) throw new Error('TikTok profile scope unavailable');
        const profile = await tiktokJson('https://open.tiktokapis.com/v2/user/info/?fields=open_id,display_name', {
          headers: { Authorization: 'Bearer ' + tokens.access_token }
        });
        const user = profile.data?.user;
        if (user?.open_id !== tokens.open_id || typeof user.display_name !== 'string' || !user.display_name.trim() ||
            user.display_name.length > 255) throw new Error('TikTok returned no usable profile');
        const nonce = randomBytes(12);
        const cipher = createCipheriv('aes-256-gcm', key, nonce);
        cipher.setAAD(Buffer.from(workspace + ':' + user.open_id));
        const encrypted = Buffer.concat([cipher.update(JSON.stringify(tokens), 'utf8'), cipher.final()]);
        const saved = await store.connectTikTok(workspace, hash, {
          id: user.open_id, name: user.display_name, credential: Buffer.concat([nonce, cipher.getAuthTag(), encrypted])
        });
        return redirect(response, saved ? 'connected' : 'expired');
      } catch {
        console.warn('TikTok authorization could not be completed.');
        return redirect(response, 'failed');
      }
    }
    if (request.headers.origin !== url.origin) return respond(response, 403, { error: 'Open SocialForge to change a connection.' });
    if (url.pathname === '/api/tiktok' && request.method === 'DELETE') {
      await store?.disconnectTikTok(workspace);
      return respond(response, 200, { disconnected: true });
    }
    if (url.pathname !== '/api/tiktok/start' || request.method !== 'POST') return respond(response, 405, { error: 'Method not allowed.' });
    if (!ready) return respond(response, 503, { error: 'TikTok Login Kit needs to be configured.' });
    const state = randomBytes(32).toString('base64url');
    await store.startTikTokState(workspace, hashState(url.origin, state));
    const authorize = new URL('https://www.tiktok.com/v2/auth/authorize/');
    authorize.search = new URLSearchParams({ client_key: clientKey, scope: 'user.info.basic', response_type: 'code',
      redirect_uri: callback.href, state });
    return respond(response, 200, { authorize: authorize.href });
  };
}
