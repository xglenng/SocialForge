import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes } from 'node:crypto';
import { readJson, respond } from './campaign-store.mjs';
import { createInstagramPublishing, instagramMediaPath, instagramPublishPath } from './instagram-publishing.mjs';

const callbackPath = '/api/instagram/callback';
const graph = 'https://graph.facebook.com/v27.0/';
const numericId = value => /^\d+$/.test(value ?? '');
const validHandle = value => /^[A-Za-z0-9._]{1,30}$/.test(value ?? '');
const stateHash = state => createHash('sha256').update(state).digest('hex');

function redirectToConnections(response, result) {
  response.writeHead(303, {
    Location: '/connections?instagram=' + result,
    'Cache-Control': 'no-store',
    'Referrer-Policy': 'no-referrer'
  }).end();
}

async function metaJson(url, options, stage) {
  const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(12000), ...options });
  if (!response.ok) {
    const { error } = await response.json().catch(() => ({}));
    if (stage) console.warn('Instagram authorization API rejected', {
      stage, httpStatus: response.status,
      code: Number.isInteger(error?.code) ? error.code : undefined,
      subcode: Number.isInteger(error?.error_subcode) ? error.error_subcode : undefined
    });
    throw new Error('Instagram API HTTP ' + response.status);
  }
  return response.json();
}

export function createInstagram(store, { appId, appSecret, callbackUrl, metaAppId, metaAppSecret, metaConfigId }) {
  let callback;
  try {
    const candidate = new URL(callbackUrl);
    if (candidate.protocol === 'https:' && candidate.pathname === callbackPath && !candidate.search &&
        !candidate.hash && !candidate.username && !candidate.password) callback = candidate;
  } catch {}
  const unified = Boolean(metaAppId || metaAppSecret || metaConfigId);
  const configured = Boolean(store && callback && (unified
    ? numericId(metaAppId) && numericId(metaConfigId) && metaAppSecret
    : numericId(appId) && appSecret));
  const secret = unified ? metaAppSecret : appSecret;
  const encryptionKey = configured ? createHmac('sha256', secret).update('socialforge-instagram-tokens-v1').digest() : null;

  async function exchangeLegacy(code) {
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
    if (!numericId(userId) || !validHandle(account.username)) {
      throw new Error('Instagram returned no professional account profile');
    }
    return { userId, username: account.username, accessToken: long.access_token, expiresAt: new Date(Date.now() + long.expires_in * 1000) };
  }

  async function exchangeUnified(code) {
    const tokenUrl = new URL('oauth/access_token', graph);
    tokenUrl.search = new URLSearchParams({
      client_id: metaAppId, client_secret: metaAppSecret, redirect_uri: callback.href, code
    });
    const token = await metaJson(tokenUrl, undefined, 'token exchange');
    if (typeof token.access_token !== 'string' || !token.access_token) throw new Error('Meta returned no access token');
    const headers = { Authorization: 'Bearer ' + token.access_token };
    const [business, accounts] = await Promise.all([
      metaJson(graph + 'me?fields=client_business_id', { headers }, 'business lookup'),
      metaJson(graph + 'me/assigned_instagram_accounts?fields=id,username&limit=25', { headers }, 'assigned Instagram lookup')
    ]);
    const assigned = Array.isArray(accounts.data) ? accounts.data : [];
    let account = assigned[0];
    if (assigned.length !== 1 || accounts.paging?.next) {
      const debugUrl = new URL('debug_token', graph);
      debugUrl.searchParams.set('input_token', token.access_token);
      const { data: grant } = await metaJson(debugUrl, {
        headers: { Authorization: 'Bearer ' + metaAppId + '|' + metaAppSecret }
      }, 'Instagram grant lookup');
      const publishing = Array.isArray(grant?.granular_scopes)
        ? grant.granular_scopes.filter(entry => entry.scope === 'instagram_content_publish') : [];
      const targets = [...new Set(publishing.flatMap(entry => entry.target_ids ?? []).map(String))];
      if (grant?.is_valid !== true || grant.app_id !== metaAppId || !publishing.length ||
          publishing.some(entry => !Array.isArray(entry.target_ids) || !entry.target_ids.length) ||
          targets.length !== 1 || !numericId(targets[0])) {
        console.warn('Instagram authorization could not resolve one account', {
          assignedCount: assigned.length, moreAssigned: Boolean(accounts.paging?.next), publishingTargetCount: targets.length,
          validGrant: grant?.is_valid === true, matchingApp: grant?.app_id === metaAppId,
          hasBusinessId: numericId(business.client_business_id),
          validProfiles: assigned.every(item => numericId(item.id) && validHandle(item.username)),
          scopeNames: Array.isArray(grant?.scopes) ? grant.scopes.filter(scope => typeof scope === 'string' && /^[a-z_]{1,80}$/.test(scope)).join(',') : ''
        });
        if (grant?.is_valid === true && grant.app_id === metaAppId &&
            Array.isArray(grant.scopes) && grant.scopes.includes('instagram_content_publish') &&
            publishing.every(entry => entry.target_ids == null ||
              (Array.isArray(entry.target_ids) && entry.target_ids.length === 0)) &&
            assigned.length > 1 && !accounts.paging?.next &&
            numericId(business.client_business_id) &&
            assigned.every(item => numericId(item.id) && validHandle(item.username))) {
          return {
            choices: assigned, businessId: String(business.client_business_id), accessToken: token.access_token,
            expiresAt: Number.isFinite(token.expires_in) && token.expires_in > 0
              ? new Date(Date.now() + token.expires_in * 1000) : null
          };
        }
        return { selectionRequired: true };
      }
      const [target] = targets;
      account = await metaJson(new URL(target + '?fields=id,username', graph), { headers }, 'authorized Instagram profile lookup');
      if (String(account.id) !== target) return { selectionRequired: true };
    }
    if (!numericId(business.client_business_id) || !numericId(account.id) || !validHandle(account.username)) {
      console.warn('Instagram authorization API returned an incomplete profile', {
        hasBusinessId: numericId(business.client_business_id),
        hasAccountId: numericId(account.id),
        hasUsername: validHandle(account.username)
      });
      throw new Error('Meta returned no selected Instagram profile');
    }
    return {
      userId: String(account.id), username: account.username, businessId: String(business.client_business_id),
      accessToken: token.access_token,
      expiresAt: Number.isFinite(token.expires_in) && token.expires_in > 0
        ? new Date(Date.now() + token.expires_in * 1000) : null
    };
  }

  function encrypt(token, workspace, userId) {
    const nonce = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', encryptionKey, nonce);
    cipher.setAAD(Buffer.from(workspace + ':' + userId));
    const encrypted = Buffer.concat([cipher.update(token, 'utf8'), cipher.final()]);
    return Buffer.concat([nonce, cipher.getAuthTag(), encrypted]);
  }

  const publishing = createInstagramPublishing(store, {
    callback,
    mediaKey: encryptionKey,
    graphFor: account => account.business_id ? graph : 'https://graph.instagram.com/v27.0/',
    accountToken(account, workspace) {
      const credential = account.credential;
      const decipher = createDecipheriv('aes-256-gcm', encryptionKey, credential.subarray(0, 12));
      decipher.setAAD(Buffer.from(workspace + ':' + account.user_id));
      decipher.setAuthTag(credential.subarray(12, 28));
      return Buffer.concat([decipher.update(credential.subarray(28)), decipher.final()]).toString('utf8');
    }
  });

  async function instagram(request, response, url, workspace, profile) {
    const { pathname, origin, searchParams } = url;
    if (pathname.startsWith(instagramMediaPath)) return publishing.serveMedia(request, response, url);
    if (pathname === instagramPublishPath) return publishing.publish(request, response, url, workspace, profile);
    if (pathname === '/api/instagram' && request.method === 'GET') {
      const account = await store?.readInstagram(workspace);
      const connection = account ? {
        username: account.username,
        expiresAt: account.expires_at,
        expired: Boolean(account.expires_at && account.expires_at <= new Date())
      } : null;
      const pending = configured && origin === callback.origin ? await store.readInstagramSelection(workspace) : null;
      const selection = pending ? {
        id: pending.state_hash, accounts: pending.candidates.map(({ userId, username }) => ({ id: userId, username }))
      } : null;
      return respond(response, 200, { configured: configured && origin === callback.origin, facebookLogin: unified, connection, selection });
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
        const account = unified ? await exchangeUnified(code) : await exchangeLegacy(code);
        if (account.choices) {
          const candidates = account.choices.map(choice => ({
            userId: String(choice.id), username: choice.username, businessId: account.businessId,
            expiresAt: account.expiresAt, credential: encrypt(account.accessToken, workspace, choice.id).toString('base64')
          }));
          const staged = await store.stageInstagramSelection(workspace, hash, candidates);
          return redirectToConnections(response, staged ? 'choose-account' : 'expired');
        }
        if (account.selectionRequired) {
          await store.clearInstagramState(workspace, hash);
          return redirectToConnections(response, 'select-one');
        }
        const saved = await store.connectInstagram(workspace, hash, {
          userId: account.userId, username: account.username, expiresAt: account.expiresAt, businessId: account.businessId ?? null,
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
    if (pathname === '/api/instagram/confirm' && request.method === 'POST') {
      if (!configured || origin !== callback.origin) return respond(response, 403, { error: 'Open SocialForge to connect Instagram.' });
      let choice;
      try { choice = await readJson(request); }
      catch { return respond(response, 400, { error: 'Invalid Instagram account selection.' }); }
      const pending = await store.readInstagramSelection(workspace);
      if (!pending || choice?.selectionId !== pending.state_hash) {
        return respond(response, 409, { error: 'This account selection expired. Reconnect Instagram to try again.' });
      }
      const candidate = pending.candidates.find(account => account.userId === choice.accountId);
      if (!candidate) return respond(response, 400, { error: 'Select an Instagram account returned by Meta.' });
      if (candidate.expiresAt && Date.parse(candidate.expiresAt) <= Date.now()) {
        return respond(response, 409, { error: 'Instagram authorization expired. Reconnect to try again.' });
      }
      const credential = Buffer.from(candidate.credential, 'base64');
      try {
        const decipher = createDecipheriv('aes-256-gcm', encryptionKey, credential.subarray(0, 12));
        decipher.setAAD(Buffer.from(workspace + ':' + candidate.userId));
        decipher.setAuthTag(credential.subarray(12, 28));
        const token = Buffer.concat([decipher.update(credential.subarray(28)), decipher.final()]).toString('utf8');
        const limits = await metaJson(new URL(candidate.userId + '/content_publishing_limit', graph), {
          headers: { Authorization: 'Bearer ' + token }
        }, 'selected Instagram publishing access');
        if (!Array.isArray(limits?.data) || !limits.data.length) throw new Error('Publishing access unavailable');
      } catch {
        return respond(response, 409, { error: 'Meta did not confirm publishing access for this Instagram account.' });
      }
      const saved = await store.connectInstagram(workspace, pending.state_hash, {
        ...candidate, encrypted: credential
      });
      return saved ? respond(response, 200, { connected: true })
        : respond(response, 409, { error: 'This account selection expired. Reconnect Instagram to try again.' });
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
    const authorize = new URL(unified ? 'https://www.facebook.com/dialog/oauth' : 'https://www.instagram.com/oauth/authorize');
    authorize.search = new URLSearchParams({
      client_id: unified ? metaAppId : appId, redirect_uri: callback.href, response_type: 'code', state,
      ...(unified ? { config_id: metaConfigId, override_default_response_type: 'true', prompt: 'login' }
        : { scope: 'instagram_business_basic,instagram_business_content_publish', enable_fb_login: 'false', force_reauth: 'true' })
    });
    return respond(response, 200, { authorize: authorize.href });
  }
  return Object.assign(instagram, { publishScheduled: publishing.publishScheduled, configured });
}
