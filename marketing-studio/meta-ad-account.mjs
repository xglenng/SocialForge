import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes } from 'node:crypto';
import { readJson, respond } from './campaign-store.mjs';

export const metaAdAccountPath = '/api/paid-ads/meta';
const graph = 'https://graph.facebook.com/v27.0/';
const hash = state => createHash('sha256').update(state).digest('hex');
const numeric = value => typeof value === 'string' && /^\d{1,32}$/.test(value);

export function createMetaAdAccount(store, { appId, appSecret, configId, publicUrl }, fetcher = fetch) {
  let callback;
  try {
    const origin = new URL(publicUrl);
    if (origin.protocol === 'https:' && !origin.username && !origin.password) callback = new URL(metaAdAccountPath + '/callback', origin);
  } catch { /* Meta requires an HTTPS callback. */ }
  const configured = Boolean(store && callback && numeric(appId) && appSecret);
  const key = configured ? createHmac('sha256', store.sessionKey).update('meta-marketing-account-v1').digest() : null;

  function encrypt(workspace, token) {
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', key, iv);
    cipher.setAAD(Buffer.from(workspace));
    const bytes = Buffer.concat([cipher.update(token, 'utf8'), cipher.final()]);
    return Buffer.concat([iv, cipher.getAuthTag(), bytes]);
  }

  async function connection(workspace) {
    if (!configured) return null;
    const row = await store.readMetaMarketingAccount(workspace);
    if (!row) return null;
    const decipher = createDecipheriv('aes-256-gcm', key, row.credential.subarray(0, 12));
    decipher.setAAD(Buffer.from(workspace));
    decipher.setAuthTag(row.credential.subarray(12, 28));
    const token = Buffer.concat([decipher.update(row.credential.subarray(28)), decipher.final()]).toString('utf8');
    return { accountId: row.account_id, token };
  }

  async function graphRequest(path, token, query = {}, body) {
    const url = new URL(path, graph);
    url.search = new URLSearchParams(query);
    const headers = token ? { Authorization: 'Bearer ' + token } : {};
    const response = await fetcher(url, { headers,
      ...(body ? { method: 'POST', body: new URLSearchParams(body) } : {}),
      redirect: 'error', signal: AbortSignal.timeout(12000) });
    const data = await response.json();
    if (!response.ok || data.error) {
      const error = new Error('Meta rejected the request.');
      error.metaCode = data.error?.code;
      throw error;
    }
    return data;
  }

  const get = (path, token, query) => graphRequest(path, token, query);
  const adFields = 'id,account_id,campaign_id,adset_id,configured_status,effective_status';

  async function changeAdStatus(req, res, workspace, adId) {
    let input;
    try { input = await readJson(req); }
    catch { return respond(res, 400, { error: 'Invalid ad status request.' }); }
    if (!numeric(input?.accountId) || !['PAUSED', 'ACTIVE'].includes(input?.status)) {
      return respond(res, 400, { error: 'Choose Pause or Resume for an ad on the connected account.' });
    }

    try {
      const linked = await connection(workspace);
      if (linked?.accountId !== input.accountId) return respond(res, 409, { error: 'The connected ad account changed. Refresh the dashboard.' });
      const { accountId, token } = linked;
      const ad = await get(adId, token, { fields: adFields });
      if (ad.id !== adId || ad.account_id !== accountId) return respond(res, 404, { error: 'This ad is not on the connected Meta ad account.' });
      if (!['PAUSED', 'ACTIVE'].includes(ad.configured_status)) {
        return respond(res, 409, { error: 'This ad cannot be paused or resumed from the dashboard.' });
      }
      if (input.status === 'ACTIVE') {
        const test = await store.readMetaPausedTest(workspace);
        if (test?.adSetId === ad.adset_id && ad.campaign_id === test.campaignId) {
          const parents = await Promise.all([ad.campaign_id, ad.adset_id].map(id =>
            get(id, token, { fields: 'id,account_id,configured_status' })));
          if (parents.some((parent, i) => parent.id !== [ad.campaign_id, ad.adset_id][i] ||
              parent.account_id !== accountId || parent.configured_status !== 'PAUSED')) {
            return respond(res, 409, { error: 'Pause the test campaign and ad set in Meta before resuming its ad.' });
          }
        }
      }
      let updated = ad;
      if (ad.configured_status !== input.status) {
        await graphRequest(adId, token, {}, { status: input.status });
        updated = await get(adId, token, { fields: adFields });
      }
      if (updated.id !== adId || updated.account_id !== accountId || updated.configured_status !== input.status) {
        return respond(res, 502, { error: 'Meta has not confirmed the change. Refresh ads before trying again.' });
      }
      return respond(res, 200, { configuredStatus: updated.configured_status, effectiveStatus: updated.effective_status });
    } catch (error) {
      const message = error.metaCode === 190 ? 'The Meta connection expired. Connect the ad account again.'
        : 'Meta could not confirm the ad status change. Refresh ads or check Ads Manager before trying again.';
      return respond(res, 502, { error: message });
    }
  }

  const redirect = (res, result) => res.writeHead(303, {
    Location: '/paid-ads?meta=' + result, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer'
  }).end();

  async function handle(req, res, url, workspace) {
    const path = url.pathname.slice(metaAdAccountPath.length);
    if (!workspace) return respond(res, 403, { error: 'Sign in to a workspace first.' });
    if (path === '' && req.method === 'GET') {
      const account = configured ? await store.readMetaMarketingAccount(workspace) : null;
      const pending = configured ? await store.readMetaMarketingCandidates(workspace) : null;
      return respond(res, 200, { configured, connected: account ? { id: account.account_id, name: account.account_name } : null, choices: pending?.accounts ?? [] });
    }
    if (!configured || callback.origin !== url.origin) return respond(res, 503, { error: 'Meta Marketing sign-in is not configured on this domain.' });
    if (path === '/ads' && req.method === 'GET') {
      const after = url.searchParams.get('after');
      if (after && after.length > 2048) return respond(res, 400, { error: 'Invalid ads page. Refresh the dashboard.' });
      try {
        const linked = await connection(workspace);
        if (!linked) return respond(res, 409, { error: 'Connect a Meta ad account to see its ads.' });
        const { accountId, token } = linked;
        const accountPath = 'act_' + accountId;
        const [account, page] = await Promise.all([
          get(accountPath, token, { fields: 'account_id,name,currency' }),
          get(accountPath + '/ads', token, {
            fields: 'id,name,configured_status,effective_status,insights.date_preset(maximum){spend}',
            limit: '25', ...(after ? { after } : {})
          })
        ]);
        if (account.account_id !== accountId || !/^[A-Z]{3}$/.test(account.currency) || !Array.isArray(page.data)) {
          throw new Error('Invalid Meta ads response.');
        }
        function spendFrom(rows) {
          if (!Array.isArray(rows)) return null;
          if (rows.length === 0) return '0.00';
          const spend = rows[0]?.spend;
          return typeof spend === 'string' && /^\d+(?:\.\d+)?$/.test(spend) ? spend : null;
        }
        const ads = page.data.filter(ad => numeric(ad.id)).map(ad => {
          return {
            id: ad.id, name: String(ad.name || ad.id).slice(0, 250),
            configuredStatus: ad.configured_status, effectiveStatus: ad.effective_status,
            spend: spendFrom(ad.insights?.data)
          };
        });
        // Meta can omit the expanded insights edge for ads with no delivery.
        const missingSpend = ads.filter(ad => ad.spend === null);
        for (let i = 0; i < missingSpend.length; i += 5) {
          await Promise.all(missingSpend.slice(i, i + 5).map(async ad => {
            try {
              const result = await get(ad.id + '/insights', token, { fields: 'spend', date_preset: 'maximum' });
              ad.spend = spendFrom(result.data);
            } catch { /* Show unavailable when Meta cannot confirm spend. */ }
          }));
        }
        const cursor = page.paging?.cursors?.after;
        const next = page.paging?.next && typeof cursor === 'string' && cursor !== after && cursor.length <= 2048 ? cursor : null;
        return respond(res, 200, { account: { id: accountId, name: account.name || accountId, currency: account.currency }, ads, next });
      } catch (error) {
        const message = error.metaCode === 190 ? 'The Meta connection expired. Connect the ad account again.'
          : 'Could not load ads and spend from Meta. Try refreshing the dashboard.';
        return respond(res, 502, { error: message });
      }
    }
    const adStatus = path.match(/^\/ads\/(\d{1,32})\/status$/);
    if (adStatus && req.method === 'PUT') {
      if (req.headers.origin !== url.origin) return respond(res, 403, { error: 'Open SocialForge to change ad delivery.' });
      return await changeAdStatus(req, res, workspace, adStatus[1]);
    }
    if (path === '/callback' && req.method === 'GET') {
      const state = url.searchParams.get('state');
      if (!state || !/^[a-z0-9_-]{43}$/i.test(state) || !await store.claimMetaMarketingState(workspace, hash(state))) return redirect(res, 'expired');
      const code = url.searchParams.get('code');
      if (url.searchParams.has('error') || !code || code.length > 4096) return redirect(res, 'cancelled');
      try {
        const { access_token: shortToken } = await get('oauth/access_token', null, {
          client_id: appId, client_secret: appSecret, redirect_uri: callback.href, code
        });
        if (typeof shortToken !== 'string' || !shortToken) throw new Error('No Meta access token.');
        const { data: permissions } = await get('me/permissions', shortToken);
        if (!permissions?.some(item => item.permission === 'ads_management' && item.status === 'granted')) return redirect(res, 'permission');
        const { access_token: token } = await get('oauth/access_token', null, {
          client_id: appId, client_secret: appSecret, grant_type: 'fb_exchange_token', fb_exchange_token: shortToken
        });
        if (typeof token !== 'string' || !token) throw new Error('No Meta access token.');
        const accounts = [];
        let after;
        for (let page = 0; page < 5; page++) {
          const result = await get('me/adaccounts', token, { fields: 'account_id,name,currency,account_status',
            limit: '100', ...(after ? { after } : {}) });
          for (const ad of result.data ?? []) {
            if (numeric(ad.account_id) && ad.account_status === 1) accounts.push({
              id: ad.account_id, name: String(ad.name || ad.account_id).slice(0, 160), currency: String(ad.currency || '').slice(0, 5)
            });
          }
          const cursor = result.paging?.cursors?.after;
          if (!result.paging?.next || !cursor || cursor === after) break;
          after = cursor;
        }
        if (!accounts.length) return redirect(res, 'no-accounts');
        const saved = await store.stageMetaMarketingAccounts(workspace, hash(state), encrypt(workspace, token),
          [...new Map(accounts.map(ad => [ad.id, ad])).values()]);
        return redirect(res, saved ? 'choose' : 'expired');
      } catch {
        return redirect(res, 'failed');
      }
    }

    if (req.method !== 'POST') return respond(res, 405, { error: 'Method not allowed.' });
    if (req.headers.origin !== url.origin) return respond(res, 403, { error: 'Open SocialForge to change the Meta connection.' });
    if (path === '/start') {
      const state = randomBytes(32).toString('base64url');
      await store.startMetaMarketingState(workspace, hash(state));
      const authorize = new URL('https://www.facebook.com/v27.0/dialog/oauth');
      authorize.search = new URLSearchParams({ client_id: appId, redirect_uri: callback.href, state,
        response_type: 'code', ...(numeric(configId) ? { config_id: configId, override_default_response_type: 'true' } : { scope: 'ads_management' }) });
      return respond(res, 200, { authorize: authorize.href });
    }
    if (path === '/select') {
      let input;
      try { input = await readJson(req); } catch { return respond(res, 400, { error: 'Invalid ad account selection.' }); }
      if (!numeric(input?.id) || !await store.chooseMetaMarketingAccount(workspace, input.id)) {
        return respond(res, 409, { error: 'This account selection expired or is unavailable. Connect Meta again.' });
      }
      return respond(res, 200, { connected: true });
    }
    return respond(res, 404, { error: 'Unavailable.' });
  }
  return { handle, connection };
}
