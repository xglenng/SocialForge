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
      error.metaSubcode = Number.isInteger(data.error?.error_subcode) ? data.error.error_subcode : undefined;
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

  async function verifyPaused(token, id, accountId, campaignId) {
    const fields = 'id,account_id,configured_status' + (campaignId ? ',campaign_id' : '');
    const result = await request(token, id + '?fields=' + fields);
    if (result.id !== id || result.account_id !== accountId || result.configured_status !== 'PAUSED' ||
        (campaignId && result.campaign_id !== campaignId)) {
      throw new Error('Meta did not confirm paused status for this test.');
    }
  }

  async function verifyTest(token, accountId, campaignId, adSetId) {
    await Promise.all([
      verifyPaused(token, campaignId, accountId),
      verifyPaused(token, adSetId, accountId, campaignId)
    ]);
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
        const test = await store.readMetaPausedTest(workspace) ?? null;
        if (!digits(test?.campaignId) || !digits(test?.adSetId)) return respond(res, 200, { account: connected, test });

        // Recheck saved objects without sending any writes to Meta.
        let status = 'check-ads-manager';
        try {
          await verifyTest(token, accountId, test.campaignId, test.adSetId);
          status = 'paused';
        } catch { /* Keep the warning when Meta cannot confirm the saved test. */ }
        return respond(res, 200, { account: connected, test: { ...test, status } });
      }
      const draft = await store.readPaidAdDraft(workspace);
      if (!draft) return respond(res, 409, { error: 'Save a paid ad preview first.' });
      const existing = await store.readMetaPausedTest(workspace);
      const retry = existing?.status === 'check-ads-manager' && digits(existing.campaignId) && !existing.adSetId;
      const claimed = retry
        ? await store.claimMetaPausedAdSetRetry(workspace, accountId, existing.campaignId)
        : await store.claimMetaPausedTest(workspace, accountId);
      if (!claimed) {
        return respond(res, 409, { error: 'A test already exists. Check its status before creating another campaign.' });
      }

      let campaignId = retry ? existing.campaignId : undefined;
      let adSetId;
      try {
        if (!campaignId) {
          const campaign = await request(token, 'act_' + accountId + '/campaigns', {
            name: '[SocialForge paused test] ' + draft.name, objective: 'OUTCOME_TRAFFIC',
            status: 'PAUSED', special_ad_categories: [], is_adset_budget_sharing_enabled: false
          });
          if (!digits(campaign.id)) throw new Error('Meta did not return a campaign ID.');
          campaignId = campaign.id;
          await store.updateMetaPausedTest(workspace, { campaignId, status: 'checking' });
        }
        await verifyPaused(token, campaignId, accountId);
        if (retry) {
          const adSets = await request(token, campaignId + '/adsets?fields=id&limit=2');
          if (adSets.data?.length === 1 && !adSets.paging?.next && digits(adSets.data[0].id)) {
            adSetId = adSets.data[0].id;
          } else if (!Array.isArray(adSets.data) || adSets.data.length || adSets.paging?.next) {
            throw new Error('Could not confirm an empty campaign for the retry.');
          }
        }
        const targeting = { geo_locations: { countries: [draft.country] }, age_min: draft.ageMin, age_max: draft.ageMax, targeting_automation: { advantage_audience: 0 }, publisher_platforms: [] };
        for (const platform of ['facebook', 'instagram']) {
          const positions = draft.placements.filter(item => item.startsWith(platform + '-'))
            .map(item => item.endsWith('-stories') ? 'story' : platform === 'instagram' ? 'stream' : 'feed');
          if (positions.length) {
            targeting.publisher_platforms.push(platform);
            targeting[platform + '_positions'] = positions;
          }
        }
        const adSet = adSetId ? { id: adSetId } : await request(token, 'act_' + accountId + '/adsets', {
          name: draft.name + ' · Paused test', campaign_id: campaignId,
          status: 'PAUSED', daily_budget: draft.dailyBudgetCents, billing_event: 'IMPRESSIONS',
          optimization_goal: 'LINK_CLICKS', destination_type: 'WEBSITE',
          bid_strategy: 'LOWEST_COST_WITHOUT_CAP', targeting
        });
        if (!digits(adSet.id)) throw new Error('Meta did not return an ad set ID.');
        adSetId = adSet.id;
        await verifyTest(token, accountId, campaignId, adSetId);
        const test = { campaignId, adSetId, status: 'paused' };
        await store.updateMetaPausedTest(workspace, test);
        return respond(res, 201, { account: connected, test });
      } catch (error) {
        if (!campaignId && error.rejected) await store.clearRejectedMetaPausedTest(workspace);
        else await store.updateMetaPausedTest(workspace, { campaignId, adSetId, status: 'check-ads-manager' });
        throw error;
      }
    } catch (error) {
      return respond(res, 502, { error: 'Could not verify the paused Meta test. Check Ads Manager before retrying.', code: error.metaCode, subcode: error.metaSubcode });
    }
  };
}
