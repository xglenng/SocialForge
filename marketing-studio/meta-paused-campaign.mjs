import { respond } from './campaign-store.mjs';

const graph = 'https://graph.facebook.com/v27.0/';
const digits = id => typeof id === 'string' && /^\d{1,32}$/.test(id);

export function createMetaPausedCampaign(store, { connection }, fetcher = fetch) {

  async function request(token, path, payload) {
    const response = await fetcher(graph + path, {
      headers: { Authorization: 'Bearer ' + token, ...(payload ? { 'Content-Type': 'application/json' } : {}) },
      method: payload ? 'POST' : 'GET', body: payload ? JSON.stringify(payload) : undefined,
      redirect: 'error', signal: AbortSignal.timeout(12000)
    });
    const data = await response.json();
    if (!response.ok || data.error) {
      const error = new Error('Meta rejected the request.');
      error.metaCode = Number.isInteger(data.error?.code) ? data.error.code : undefined;
      error.rejected = response.status >= 400 && response.status < 500 && Boolean(data.error);
      throw error;
    }
    return data;
  }

  async function account(token, accountId) {
    const result = await request(token, 'act_' + accountId + '?fields=account_id,name,currency,account_status');
    if (result.account_id !== accountId || result.currency !== 'USD' || result.account_status !== 1) {
      throw new Error('Ad account verification failed.');
    }
    return { id: accountId, name: result.name, currency: result.currency };
  }

  async function verifyPaused(token, id) {
    const result = await request(token, id + '?fields=id,status,effective_status');
    if (result.id !== id || result.status !== 'PAUSED' || !['PAUSED', 'CAMPAIGN_PAUSED'].includes(result.effective_status)) {
      throw new Error('Meta did not confirm paused status.');
    }
  }

  return async function handle(req, res, url, workspace) {
    if (workspace !== 'maia') return respond(res, 404, { error: 'Unavailable.' });
    if (req.method !== 'GET' && req.method !== 'POST') return respond(res, 405, { error: 'Method not allowed.' });
    if (req.method === 'POST' && req.headers.origin !== url.origin) return respond(res, 403, { error: 'Open SocialForge to create a paused test.' });

    try {
      const linked = await connection(workspace);
      if (!linked) return respond(res, 409, { error: 'Connect a Meta ad account in this workspace first.' });
      const { accountId, token } = linked;
      const connected = await account(token, accountId);
      if (req.method === 'GET') {
        return respond(res, 200, { account: connected, test: await store.readMetaPausedTest(workspace) ?? null });
      }
      const draft = await store.readPaidAdDraft(workspace);
      if (!draft) return respond(res, 409, { error: 'Save a paid ad preview first.' });
      if (!await store.claimMetaPausedTest(workspace, accountId)) {
        return respond(res, 409, { error: 'A test already exists. Check its status before creating another campaign.' });
      }

      let campaignId;
      let adSetId;
      try {
        const campaign = await request(token, 'act_' + accountId + '/campaigns', {
          name: '[SocialForge paused test] ' + draft.name, objective: 'OUTCOME_TRAFFIC',
          status: 'PAUSED', special_ad_categories: [], is_adset_budget_sharing_enabled: false
        });
        if (!digits(campaign.id)) throw new Error('Meta did not return a campaign ID.');
        campaignId = campaign.id;
        await store.updateMetaPausedTest(workspace, { campaignId, status: 'checking' });
        await verifyPaused(token, campaignId);
        const targeting = { geo_locations: { countries: [draft.country] }, age_min: draft.ageMin, age_max: draft.ageMax, publisher_platforms: [] };
        for (const platform of ['facebook', 'instagram']) {
          const positions = draft.placements.filter(item => item.startsWith(platform + '-'))
            .map(item => item.endsWith('-stories') ? 'story' : platform === 'instagram' ? 'stream' : 'feed');
          if (positions.length) {
            targeting.publisher_platforms.push(platform);
            targeting[platform + '_positions'] = positions;
          }
        }
        const adSet = await request(token, 'act_' + accountId + '/adsets', {
          name: draft.name + ' · Paused test', campaign_id: campaignId,
          status: 'PAUSED', daily_budget: draft.dailyBudgetCents, billing_event: 'IMPRESSIONS',
          optimization_goal: 'LINK_CLICKS', destination_type: 'WEBSITE',
          bid_strategy: 'LOWEST_COST_WITHOUT_CAP', targeting
        });
        if (!digits(adSet.id)) throw new Error('Meta did not return an ad set ID.');
        adSetId = adSet.id;
        await verifyPaused(token, adSetId);
        await verifyPaused(token, campaignId);
        const test = { campaignId, adSetId, status: 'paused' };
        await store.updateMetaPausedTest(workspace, test);
        return respond(res, 201, { account: connected, test });
      } catch (error) {
        if (!campaignId && error.rejected) await store.clearRejectedMetaPausedTest(workspace);
        else await store.updateMetaPausedTest(workspace, { campaignId, adSetId, status: 'check-ads-manager' });
        throw error;
      }
    } catch (error) {
      return respond(res, 502, { error: 'Could not verify the paused Meta test. Check Ads Manager before retrying.', code: error.metaCode });
    }
  };
}
