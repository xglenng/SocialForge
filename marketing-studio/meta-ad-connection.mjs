import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes } from 'node:crypto';
import { respond } from './campaign-store.mjs';
import { verifyTinkeraAccess } from './meta-ad-library.mjs';

const route = '/api/meta-ad-library';
const graph = 'https://graph.facebook.com/v27.0/';
const hash = value => createHash('sha256').update(value).digest('hex');

async function graphRequest(path, params, authorization) {
  const url = new URL(path, graph);
  url.search = new URLSearchParams(params);
  const response = await fetch(url, {
    headers: authorization ? { Authorization: 'Bearer ' + authorization } : {},
    redirect: 'error', signal: AbortSignal.timeout(10000)
  });
  const result = await response.json();
  if (!response.ok || result.error) {
    const error = new Error('Meta request failed');
    error.status = response.status;
    error.code = Number.isInteger(result.error?.code) ? result.error.code : undefined;
    error.subcode = Number.isInteger(result.error?.error_subcode) ? result.error.error_subcode : undefined;
    throw error;
  }
  return result;
}

export function createMetaAdConnection(store, { appId, appSecret, configId, publicUrl, fallbackToken, canManage }) {
  let callback;
  try {
    const origin = new URL(publicUrl);
    if (origin.protocol === 'https:' && !origin.username && !origin.password) callback = new URL(route + '/callback', origin);
  } catch { /* A public HTTPS origin is required. */ }

  const configured = Boolean(store && callback && /^\d+$/.test(appId ?? '') && /^\d+$/.test(configId ?? '') && appSecret);
  const key = store ? createHmac('sha256', store.sessionKey).update('socialforge-meta-ad-library-v1').digest() : null;
  const redirect = (response, result) => response.writeHead(303, {
    Location: '/connections?meta-ad-library=' + result,
    'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer'
  }).end();

  async function token() {
    const record = await store?.readMetaAdConnection();
    if (!record || (record.expires_at !== null && new Date(record.expires_at).getTime() <= Date.now())) return fallbackToken;
    try {
      const { credential } = record;
      const decrypt = createDecipheriv('aes-256-gcm', key, credential.subarray(0, 12));
      decrypt.setAuthTag(credential.subarray(12, 28));
      return Buffer.concat([decrypt.update(credential.subarray(28)), decrypt.final()]).toString('utf8');
    } catch {
      return fallbackToken;
    }
  }

  async function handle(request, response, url, workspace) {
    if (!await canManage(request, workspace)) return respond(response, workspace ? 403 : 401, { error: 'Sign in with a SocialForge Ad Library admin account.' });
    const ready = configured && url.origin === callback.origin;
    if (url.pathname === route && request.method === 'GET') {
      const record = await store?.readMetaAdConnection();
      return respond(response, 200, {
        configured: ready, callback: callback?.href, expiresAt: record?.expires_at ?? null,
        verifiedAds: record?.verified_ads ?? null, hasRenderToken: Boolean(fallbackToken)
      });
    }
    if (url.pathname === route + '/start' && request.method === 'POST') {
      if (!ready || request.headers.origin !== url.origin) return respond(response, 403, { error: 'Ad Library reconnect is unavailable at this address.' });
      const state = randomBytes(32).toString('base64url');
      await store.startMetaAdState(hash(state));
      const authorize = new URL('https://www.facebook.com/v27.0/dialog/oauth');
      authorize.search = new URLSearchParams({ client_id: appId, redirect_uri: callback.href, config_id: configId, response_type: 'code', override_default_response_type: 'true', state });
      return respond(response, 200, { authorize: authorize.href });
    }
    if (url.pathname !== route + '/callback' || request.method !== 'GET') return respond(response, 405, { error: 'Method not allowed.' });
    if (!ready) return redirect(response, 'unavailable');
    const state = url.searchParams.get('state') ?? '';
    if (!/^[A-Za-z0-9_-]{43}$/.test(state) || !await store.claimMetaAdState(hash(state))) return redirect(response, 'expired');
    const code = url.searchParams.get('code');
    if (url.searchParams.has('error') || !code || code.length > 4096) return redirect(response, 'cancelled');
    let stage = 'code';
    try {
      const app = { client_id: appId, client_secret: appSecret };
      const issued = await graphRequest('oauth/access_token', { ...app, redirect_uri: callback.href, code });
      if (typeof issued.access_token !== 'string' || !issued.access_token) throw new Error('Missing user token');
      const inspect = async token => (await graphRequest(
        'debug_token', { input_token: token }, appId + '|' + appSecret
      )).data;
      const longLived = grant => grant?.is_valid && grant.type === 'USER' &&
        String(grant.app_id) === appId && grant.expires_at != null &&
        Number.isSafeInteger(Number(grant.expires_at)) &&
        (Number(grant.expires_at) === 0 || grant.expires_at * 1000 > Date.now() + 86_400_000);

      stage = 'inspect';
      let accessToken = issued.access_token;
      let grant = await inspect(accessToken);
      if (!longLived(grant)) {
        stage = 'exchange';
        const long = await graphRequest('oauth/access_token', {
          ...app, grant_type: 'fb_exchange_token', fb_exchange_token: accessToken
        });
        if (typeof long.access_token !== 'string' || !long.access_token) throw new Error('Missing extended token');
        accessToken = long.access_token;
        stage = 'inspect';
        grant = await inspect(accessToken);
        if (!longLived(grant)) {
          console.warn('Meta Ad Library token validation:', JSON.stringify({
            valid: grant?.is_valid === true,
            type: ['USER', 'PAGE', 'SYSTEM_USER', 'APP'].includes(grant?.type) ? grant.type : 'other',
            appMatches: String(grant?.app_id) === appId,
            expiresAt: Number(grant?.expires_at) || 0,
            expiresIn: Number(long.expires_in) || 0
          }));
          throw new Error('Extended token did not pass validation');
        }
      }
      const expiresAt = Number(grant.expires_at) === 0 ? null : new Date(grant.expires_at * 1000);
      stage = 'access';
      const verifiedAds = await verifyTinkeraAccess(accessToken);
      stage = 'save';
      const iv = randomBytes(12);
      const cipher = createCipheriv('aes-256-gcm', key, iv);
      const encrypted = Buffer.concat([cipher.update(accessToken, 'utf8'), cipher.final()]);
      const credential = Buffer.concat([iv, cipher.getAuthTag(), encrypted]);
      const saved = await store.saveMetaAdConnection(hash(state), credential, expiresAt, verifiedAds);
      return redirect(response, saved ? 'connected' : 'expired');
    } catch (error) {
      console.warn('Meta Ad Library reconnect failed:', {
        stage, status: error.status, code: error.code, subcode: error.subcode
      });
      return redirect(response, stage);
    }
  }

  return { handle, token };
}
