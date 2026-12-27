import { placementOptions, readPlacements, updatePlacements } from './meta-ad-placements.mjs';
import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes } from 'node:crypto';
import { readJson, respond } from './campaign-store.mjs';
import { createMetaAdCreativeEditor } from './meta-ad-creative-editor.mjs';

export const metaAdAccountPath = '/api/paid-ads/meta';
const graph = 'https://graph.facebook.com/v27.0/';
const hash = state => createHash('sha256').update(state).digest('hex');
const numeric = value => typeof value === 'string' && /^\d{1,32}$/.test(value);

function metaRateLimit(headers) {
  let entries = [];
  let accountUsage;
  try {
    const usage = JSON.parse(headers.get('x-business-use-case-usage') || '{}');
    entries = Object.values(usage).flatMap(value => Array.isArray(value) ? value : [])
      .filter(item => item?.type === 'ads_management');
  } catch { /* Meta can omit the usage header. */ }
  try { accountUsage = JSON.parse(headers.get('x-ad-account-usage') || '{}'); }
  catch { /* Meta can omit the account usage header. */ }
  const header = headers.get('retry-after');
  const retry = header && /^\d+$/.test(header) ? Number(header) : 0;
  const seconds = Math.max(retry, Number(accountUsage?.reset_time_duration) || 0,
    ...entries.map(item => (Number(item.estimated_time_to_regain_access) || 0) * 60));
  const peak = Math.max(...entries.flatMap(item =>
    [item.call_count, item.total_cputime, item.total_time].filter(Number.isFinite)),
    Number.isFinite(accountUsage?.acc_id_util_pct) ? accountUsage.acc_id_util_pct : -1);
  const tiers = [...new Set(entries.map(item => item.ads_api_access_tier).filter(tier =>
    ['development_access', 'standard_access'].includes(tier)))];
  return {
    retryAfterSeconds: seconds > 0 && Number.isSafeInteger(seconds) ? seconds : null,
    utilization: peak >= 0 ? peak : null,
    tier: tiers.length === 1 ? tiers[0] : null
  };
}

export function createMetaAdAccount(store, { appId, appSecret, configId, publicUrl, linkedInstagram, pageProfile }, fetcher = fetch) {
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
      ...(body ? { method: 'POST', body: body instanceof FormData ? body : new URLSearchParams(body) } : {}),
      redirect: 'error', signal: AbortSignal.timeout(12000) });
    const data = await response.json();
    if (!response.ok || data.error) {
      const error = new Error('Meta rejected the request.');
      error.metaCode = data.error?.code;
      error.metaSubcode = data.error?.error_subcode;
      error.metaOperation = body ? 'write' : 'read';
      error.metaRejected = response.status >= 400 && response.status < 500 && Boolean(data.error);
      if (response.status === 429 || [4, 17, 32, 613, 80000, 80004].includes(error.metaCode)) {
        error.metaRate = metaRateLimit(response.headers);
      }
      const message = data.error?.error_user_msg || data.error?.message;
      error.metaMessage = typeof message === 'string'
        ? message.replace(/https?:\/\/\S+/gi, '[link]').replaceAll(token || '[no token]', '[redacted]').slice(0, 420)
        : undefined;
      throw error;
    }
    return data;
  }

  const get = (path, token, query) => graphRequest(path, token, query);
  function previewImage(value, token) {
    if (typeof value !== 'string' || value.includes(token)) return false;
    try {
      const parsed = new URL(value);
      return parsed.protocol === 'https:' && !parsed.username && !parsed.password &&
        /(^|\.)(fbcdn\.net|cdninstagram\.com)$/i.test(parsed.hostname) &&
        ![...parsed.searchParams.keys()].some(key => /token|secret/i.test(key));
    } catch { return false; }
  }

  async function previewInstagram(workspace, story, creative, token) {
    const actor = story.instagram_user_id || creative.instagram_user_id;
    if (!numeric(actor)) return null;
    const profile = await get(actor, token, { fields: 'id,username,profile_picture_url' }).catch(() => null);
    if (profile?.id === actor && profile.username && previewImage(profile.profile_picture_url, token)) return profile;
    const page = await store.readFacebook(workspace);
    if (page?.page_id === story.page_id) {
      const linked = await linkedInstagram?.(workspace, page, { includePhoto: true }).catch(() => null);
      if (linked?.id === actor && linked.username) return linked;
    }
    return profile?.id === actor ? profile : null;
  }

  const deliveryFields = {
    ads: 'adset_id,campaign_id',
    adsets: 'campaign_id,optimization_goal',
    campaigns: 'objective'
  };

  function matchesKind(item, kind) {
    if (kind === 'ads') return numeric(item.adset_id) && numeric(item.campaign_id);
    if (kind === 'adsets') return numeric(item.campaign_id) && typeof item.optimization_goal === 'string';
    return typeof item.objective === 'string';
  }

  async function allTestAdsOff(token, parentId, firstPage) {
    let page = firstPage;
    let after;
    for (let i = 0; i < 20; i++) {
      page ??= await get(parentId + '/ads', token, {
        fields: 'id,configured_status', limit: '50', ...(after ? { after } : {})
      });
      if (!Array.isArray(page.data) || page.data.some(ad => !numeric(ad.id) ||
          !['PAUSED', 'ARCHIVED', 'DELETED'].includes(ad.configured_status))) return false;
      if (!page.paging?.next) return true;
      const cursor = page.paging?.cursors?.after;
      if (!cursor || cursor === after) return false;
      after = cursor;
      page = null;
    }
    return false;
  }

  async function updateDelivery(res, workspace, kind, itemId, { accountId, token }, status) {
    const fields = 'id,account_id,configured_status,effective_status,' + deliveryFields[kind];
    const item = await get(itemId, token, { fields });
    if (item.id !== itemId || item.account_id !== accountId || !matchesKind(item, kind)) {
      return respond(res, 404, { error: 'This item is not on the connected Meta ad account.' });
    }
    if (!['PAUSED', 'ACTIVE'].includes(item.configured_status)) {
      return respond(res, 409, { error: 'This item cannot be paused or resumed from the dashboard.' });
    }

    if (status === 'ACTIVE') {
      const test = await store.readMetaPausedTest(workspace);
      if (kind === 'ads' && test?.adSetId === item.adset_id && item.campaign_id === test.campaignId) {
        const ids = [item.campaign_id, item.adset_id];
        const parents = await Promise.all(ids.map(id => get(id, token, { fields: 'id,account_id,configured_status' })));
        if (parents.some((parent, i) => parent.id !== ids[i] ||
            parent.account_id !== accountId || parent.configured_status !== 'PAUSED')) {
          return respond(res, 409, { error: 'Pause the test campaign and ad set before resuming its ad.' });
        }
      }
      const testParent = (kind === 'campaigns' && itemId === test?.campaignId)
        || (kind === 'adsets' && itemId === test?.adSetId);
      if (testParent && !await allTestAdsOff(token, itemId)) {
        return respond(res, 409, { error: 'Meta must confirm every ad in this test is off before you resume its campaign or ad set.' });
      }
    }

    let updated = item;
    if (item.configured_status !== status) {
      await graphRequest(itemId, token, {}, { status });
      updated = await get(itemId, token, { fields });
    }
    if (updated.id !== itemId || updated.account_id !== accountId || updated.configured_status !== status) {
      return respond(res, 502, { error: 'Meta has not confirmed the change. Refresh before trying again.' });
    }
    return respond(res, 200, { configuredStatus: updated.configured_status, effectiveStatus: updated.effective_status });
  }

  async function changeStatus(req, res, workspace, kind, itemId) {
    let input;
    try { input = await readJson(req); }
    catch { return respond(res, 400, { error: 'Invalid delivery status request.' }); }
    if (!numeric(input?.accountId) || !['PAUSED', 'ACTIVE'].includes(input?.status)) {
      return respond(res, 400, { error: 'Choose Pause or Resume for an item on the connected account.' });
    }

    try {
      const result = await store.withMetaDeliveryLock(input.accountId, async () => {
        const linked = await connection(workspace);
        if (linked?.accountId !== input.accountId) return respond(res, 409, { error: 'The connected ad account changed. Refresh the dashboard.' });
        return updateDelivery(res, workspace, kind, itemId, linked, input.status);
      });
      if (result === null) return respond(res, 409, { error: 'A delivery change is already in progress. Refresh and try again.' });
      return result;
    } catch (error) {
      const message = error.metaCode === 190 ? 'The Meta connection expired. Connect the ad account again.'
        : 'Meta could not confirm the delivery change. Refresh or check Ads Manager before trying again.';
      return respond(res, 502, { error: message });
    }
  }

  const adSetSettingsFields = 'id,account_id,campaign_id,optimization_goal,configured_status,daily_budget,targeting';
  const countryCode = value => typeof value === 'string' && /^[A-Z]{2}$/.test(value);

  const samePlacements = (first, second) => Array.isArray(first) && Array.isArray(second) &&
    JSON.stringify(first.slice().sort()) === JSON.stringify(second.slice().sort());

  function adSetSettings(adSet) {
    const targeting = adSet.targeting;
    const countries = targeting?.geo_locations?.countries;
    const dailyBudget = Number(adSet.daily_budget);
    const canEditAge = !!targeting && Number(targeting.targeting_automation?.advantage_audience ?? 0) === 0 &&
      Number.isInteger(targeting.age_min) && Number.isInteger(targeting.age_max) &&
      targeting.age_min >= 18 && targeting.age_max <= 65;
    const canEditCountries = !!targeting?.geo_locations && Array.isArray(countries) && countries.length > 0 &&
      countries.every(countryCode) && Object.keys(targeting.geo_locations).every(key =>
        ['countries', 'location_types'].includes(key));
    return {
      dailyBudget: Number.isSafeInteger(dailyBudget) && dailyBudget > 0 ? dailyBudget : null,
      ageMin: canEditAge ? targeting.age_min : null, ageMax: canEditAge ? targeting.age_max : null,
      countries: canEditCountries ? countries : null, placements: readPlacements(targeting)
    };
  }

  async function readAdSetSettings(res, workspace, id, input) {
    const linked = await connection(workspace);
    if (!linked || (input && input.accountId !== linked.accountId)) {
      return respond(res, 409, { error: 'Connect the intended Meta ad account, then refresh the dashboard.' });
    }
    const { accountId, token } = linked;
    const test = input ? await store.readMetaPausedTest(workspace) : null;
    const verifyTest = id === test?.adSetId;
    let stage = 'read the ad set';
    const read = async fields => {
      try {
        return await get(id, token, { fields });
      } catch (error) {
        error.metaSettingsStage = stage;
        throw error;
      }
    };
    // Fetch paused parent and child state with the settings to avoid a burst of separate reads before the write.
    const safetyFields = ',campaign{id,account_id,configured_status},ads.limit(50){id,configured_status}';
    const adSet = await read(adSetSettingsFields + (verifyTest ? safetyFields : ''));
    if (adSet.id !== id || adSet.account_id !== accountId || !matchesKind(adSet, 'adsets')) {
      return respond(res, 404, { error: 'This ad set is not on the connected Meta ad account.' });
    }
    const current = adSetSettings(adSet);
    if (!input) return respond(res, 200, current);
    if (!['ACTIVE', 'PAUSED'].includes(adSet.configured_status)) {
      return respond(res, 409, { error: 'This ad set cannot be edited from the dashboard.' });
    }

    const { dailyBudget, ageMin, ageMax, countries, placements } = input;
    const patch = {};
    if (dailyBudget !== undefined && dailyBudget !== current.dailyBudget) {
      if (current.dailyBudget === null || !Number.isSafeInteger(dailyBudget) || dailyBudget < 1 || dailyBudget > 1000000000000) {
        return respond(res, 422, { error: 'Enter a positive daily budget for an ad set with its own daily budget.' });
      }
      patch.daily_budget = dailyBudget;
    }
    const ageChanged = (ageMin !== undefined || ageMax !== undefined) &&
      (ageMin !== current.ageMin || ageMax !== current.ageMax);
    const countryChanged = countries !== undefined &&
      JSON.stringify(countries) !== JSON.stringify(current.countries);
    const placementsChanged = placements !== undefined && !samePlacements(placements, current.placements);
    if (placementsChanged && (!current.placements || !Array.isArray(placements) || !placements.length ||
        placements.some(value => !placementOptions.has(value)) || new Set(placements).size !== placements.length)) {
      return respond(res, 422, { error: 'Select at least one Facebook or Instagram placement. Manage other or automatic placements in Meta Ads Manager.' });
    }
    if (ageChanged || countryChanged || placementsChanged) {
      if (ageChanged && (current.ageMin === null || !Number.isInteger(ageMin) || !Number.isInteger(ageMax) ||
          ageMin < 18 || ageMax > 65 || ageMin > ageMax)) {
        return respond(res, 422, { error: 'Choose a valid manual audience age range from 18 to 65.' });
      }
      if (countryChanged && (!current.countries || !Array.isArray(countries) || countries.length < 1 ||
          countries.length > 100 || !countries.every(countryCode) || new Set(countries).size !== countries.length)) {
        return respond(res, 422, { error: 'Enter distinct two-letter country codes for the existing country-level audience.' });
      }
      const { targeting_optimization_types, adgroup_id, ...targeting } = adSet.targeting;
      if (ageChanged) Object.assign(targeting, { age_min: ageMin, age_max: ageMax });
      if (countryChanged) targeting.geo_locations = { ...targeting.geo_locations, countries };
      if (placementsChanged) updatePlacements(targeting, placements);
      patch.targeting = JSON.stringify(targeting);
    }

    if (!Object.keys(patch).length) return respond(res, 200, current);
    if (verifyTest) {
      const campaign = adSet.campaign;
      if (adSet.configured_status !== 'PAUSED' || adSet.campaign_id !== test.campaignId ||
          campaign?.account_id !== accountId || campaign.id !== test.campaignId ||
          campaign.configured_status !== 'PAUSED' || !Array.isArray(adSet.ads?.data) ||
          !await allTestAdsOff(token, id, adSet.ads)) {
        return respond(res, 409, { error: 'Meta must confirm the test campaign, ad set, and all its ads are paused before editing.' });
      }
    }
    await graphRequest(id, token, {}, patch);
    stage = 'verify the saved ad set';
    const refreshed = await read(adSetSettingsFields);
    const result = adSetSettings(refreshed);
    if (refreshed.id !== id || refreshed.account_id !== accountId ||
        (patch.daily_budget && dailyBudget !== result.dailyBudget) ||
        (ageChanged && (ageMin !== result.ageMin || ageMax !== result.ageMax)) ||
        (countryChanged && JSON.stringify([...countries].sort()) !== JSON.stringify(result.countries?.slice().sort())) ||
        (placementsChanged && !samePlacements(placements, result.placements))) {
      return respond(res, 502, { error: 'Meta did not confirm all settings. Reopen the editor to check what was saved.' });
    }
    return respond(res, 200, result);
  }

  async function listCopyTargets(res, workspace, sourceId) {
    const linked = await connection(workspace);
    if (!linked) return respond(res, 409, { error: 'Connect a Meta ad account first.' });
    const { accountId, token } = linked;
    const source = await get(sourceId, token, { fields: 'id,account_id,campaign_id,configured_status' });
    if (source.id !== sourceId || source.account_id !== accountId || !numeric(source.campaign_id) ||
        source.configured_status !== 'PAUSED') {
      return respond(res, 409, { error: 'Select a paused ad on the connected Meta account.' });
    }
    const targets = [];
    let after;
    for (let i = 0; i < 20; i++) {
      const page = await get(source.campaign_id + '/adsets', token, {
        fields: 'id,name,account_id,campaign_id,configured_status,targeting',
        limit: '50', ...(after ? { after } : {})
      });
      if (!Array.isArray(page.data)) throw new Error('Invalid Meta ad set list.');
      for (const set of page.data) {
        if (numeric(set.id) && set.account_id === accountId && set.campaign_id === source.campaign_id &&
            set.configured_status === 'PAUSED') {
          targets.push({ id: set.id, name: set.name || set.id, placements: readPlacements(set.targeting) });
        }
      }
      if (!page.paging?.next) return respond(res, 200, { targets });
      const cursor = page.paging.cursors?.after;
      if (!cursor || cursor === after) break;
      after = cursor;
    }
    return respond(res, 502, { error: 'Meta did not return the complete ad set list.' });
  }

  async function copyPublishedAd(res, workspace, sourceId, input) {
    const linked = await connection(workspace);
    if (!linked || linked.accountId !== input.accountId) {
      return respond(res, 409, { error: 'Connect the intended Meta ad account, then refresh the dashboard.' });
    }
    const { accountId, token } = linked;
    const ad = await get(sourceId, token, {
      fields: 'id,account_id,name,configured_status,campaign_id,adset_id,creative{id,image_hash,object_story_spec}'
    });
    if (ad.id !== sourceId || ad.account_id !== accountId || !numeric(ad.campaign_id) || !numeric(ad.adset_id)) {
      return respond(res, 404, { error: 'This ad is not on the connected Meta ad account.' });
    }
    const story = ad.creative?.object_story_spec;
    const link = story?.link_data;
    const hasImage = link && !link.child_attachments?.length &&
      Boolean(link.image_hash || link.picture || ad.creative.image_hash);
    const hasVideo = numeric(story?.video_data?.video_id);
    if (!numeric(ad.creative?.id) || (!hasImage && !hasVideo)) {
      return respond(res, 422, { error: 'Choose a published single-image or single-video ad to copy.' });
    }
    const parentFields = 'id,account_id,configured_status';
    const setFields = parentFields + ',campaign_id,daily_budget,billing_event,optimization_goal,destination_type,bid_strategy,targeting';
    const [campaign, sourceSet] = await Promise.all([
      get(ad.campaign_id, token, { fields: parentFields + ',objective' }),
      get(ad.adset_id, token, { fields: setFields })
    ]);
    if (ad.configured_status !== 'PAUSED' || campaign.id !== ad.campaign_id ||
        sourceSet.id !== ad.adset_id || sourceSet.campaign_id !== campaign.id ||
        [campaign, sourceSet].some(item => item.account_id !== accountId || item.configured_status !== 'PAUSED')) {
      return respond(res, 409, { error: 'Pause the source ad, its ad set, and its campaign before making a copy.' });
    }
    const budget = Number(sourceSet.daily_budget);
    if (campaign.objective !== 'OUTCOME_TRAFFIC' || sourceSet.destination_type !== 'WEBSITE' ||
        sourceSet.optimization_goal !== 'LINK_CLICKS' || sourceSet.billing_event !== 'IMPRESSIONS' ||
        sourceSet.bid_strategy !== 'LOWEST_COST_WITHOUT_CAP' ||
        !Number.isSafeInteger(budget) || budget < 1 || !sourceSet.targeting?.geo_locations) {
      return respond(res, 422, { error: 'Copying is available for website traffic ads with link-click optimization and an ad set daily budget.' });
    }

    const { name, placements, targetId } = input;
    const key = targetId ? '#existing:' + targetId : name;
    const record = await store.readMetaAdCopy(workspace, accountId, sourceId, key) ?? {
      creativeId: ad.creative.id, campaignId: campaign.id, ...(targetId ? { adSetId: targetId } : { placements })
    };
    if (record.creativeId !== ad.creative.id || record.campaignId !== campaign.id ||
        (targetId ? record.adSetId !== targetId : !samePlacements(record.placements, placements))) {
      return respond(res, 409, { error: 'A previous copy for this destination used a different creative or placement selection.' });
    }
    if (record.pending) return respond(res, 409, { error: 'Check Meta Ads Manager for the result of the previous copy before retrying.' });

    const save = () => store.saveMetaAdCopy(workspace, accountId, sourceId, key, record);
    const accountPath = 'act_' + accountId;
    async function create(field, edge, body) {
      if (record[field]) return;
      record.pending = field;
      await save();
      try {
        const created = await graphRequest(accountPath + '/' + edge, token, {}, body);
        if (!numeric(created.id)) throw new Error('Meta returned no ID for the new ' + edge + ' object.');
        record[field] = created.id;
        delete record.pending;
        await save();
      } catch (error) {
        if (error.metaRejected) {
          delete record.pending;
          await save();
        }
        throw error;
      }
    }

    if (!targetId) {
      const { targeting_optimization_types, adgroup_id, ...targeting } = sourceSet.targeting;
      updatePlacements(targeting, placements);
      await create('adSetId', 'adsets', {
        name, campaign_id: campaign.id, status: 'PAUSED', daily_budget: budget,
        billing_event: sourceSet.billing_event, optimization_goal: sourceSet.optimization_goal,
        destination_type: sourceSet.destination_type, bid_strategy: sourceSet.bid_strategy,
        targeting: JSON.stringify(targeting)
      });
    }

    const copiedSet = await get(record.adSetId, token, {
      fields: parentFields + ',campaign_id,targeting,campaign{id,account_id,configured_status}'
    });
    if (copiedSet.id !== record.adSetId || copiedSet.account_id !== accountId ||
        copiedSet.campaign_id !== campaign.id || copiedSet.configured_status !== 'PAUSED' ||
        copiedSet.campaign?.id !== campaign.id || copiedSet.campaign.account_id !== accountId ||
        copiedSet.campaign.configured_status !== 'PAUSED' ||
        (!targetId && !samePlacements(readPlacements(copiedSet.targeting), placements))) {
      return respond(res, 409, { error: 'Meta could not verify the destination settings and paused delivery. Check the ad set and campaign in Ads Manager.' });
    }

    await create('adId', 'ads', {
      name: (ad.name || 'Ad').slice(0, 120) + (targetId ? ' · Existing set copy' : ' · SocialForge copy'),
      adset_id: record.adSetId,
      status: 'PAUSED', creative: JSON.stringify({ creative_id: record.creativeId })
    });
    const copy = await get(record.adId, token, {
      fields: parentFields + ',adset_id,creative{id}'
    });
    if (copy.id !== record.adId || copy.account_id !== accountId || copy.configured_status !== 'PAUSED' ||
        copy.adset_id !== record.adSetId || copy.creative?.id !== record.creativeId) {
      return respond(res, 502, { error: 'Meta created the copy but did not confirm its paused status and creative. Check Ads Manager.' });
    }
    return respond(res, 200, { adId: record.adId, adSetId: record.adSetId });
  }

  const editCreative = createMetaAdCreativeEditor({ store, connection, get, graphRequest, allTestAdsOff });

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
    const listing = path.match(/^\/(ads|adsets|campaigns)$/);
    if (listing && req.method === 'GET') {
      const kind = listing[1];
      const after = url.searchParams.get('after');
      if (after && after.length > 2048) return respond(res, 400, { error: 'Invalid ads page. Refresh the dashboard.' });
      try {
        const linked = await connection(workspace);
        if (!linked) return respond(res, 409, { error: 'Connect a Meta ad account to see its ads.' });
        const { accountId, token } = linked;
        const accountPath = 'act_' + accountId;
        const [account, page] = await Promise.all([
          get(accountPath, token, { fields: 'account_id,name,currency' }),
          get(accountPath + '/' + kind, token, {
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
    const settings = path.match(/^\/adsets\/(\d{1,32})\/settings$/);
    if (settings && ['GET', 'PUT'].includes(req.method)) {
      try {
        if (req.method === 'GET') return await readAdSetSettings(res, workspace, settings[1]);
        if (req.headers.origin !== url.origin) return respond(res, 403, { error: 'Open SocialForge to edit an ad set.' });
        let input;
        try { input = await readJson(req); } catch { /* Invalid request. */ }
        if (!numeric(input?.accountId)) return respond(res, 400, { error: 'Invalid ad account.' });
        const result = await store.withMetaDeliveryLock(input.accountId, () =>
          readAdSetSettings(res, workspace, settings[1], input));
        if (result === null) return respond(res, 409, { error: 'Another change is in progress. Try again shortly.' });
        return result;
      } catch (error) {
        const code = [error.metaCode, error.metaSubcode].filter(Number.isInteger).join('/');
        const diagnostic = code ? ' (Meta ' + code + ')' : '';
        const rate = error.metaRate;
        const message = error.metaMessage || 'Could not confirm the ad set settings in Meta.';
        if (!rate) return respond(res, 502, { error: message + diagnostic });
        const scope = rate.tier ? ' API tier ' + rate.tier.replaceAll('_', ' ') + '.' : '';
        const utilization = rate.utilization !== null ? ' Meta usage ' + rate.utilization + '%.' : '';
        const retry = rate.retryAfterSeconds
          ? ' Meta estimates ' + Math.ceil(rate.retryAfterSeconds / 60) + ' min before retrying.'
          : ' Meta did not provide a retry time.';
        return respond(res, 429, {
          error: message + diagnostic + (error.metaSettingsStage
            ? ' Meta could not ' + error.metaSettingsStage + '.'
            : ' The ' + error.metaOperation + ' was rate-limited.') + scope + utilization + retry,
          rateLimit: rate
        });
      }
    }
    const preview = path.match(/^\/ads\/(\d{1,32})\/preview$/);
    if (preview && req.method === 'GET') {
      const platform = url.searchParams.get('platform');
      const formats = new Map([
        ['facebook', 'MOBILE_FEED_STANDARD'],
        ['instagram', 'INSTAGRAM_STANDARD'],
        ['facebook-stories', 'FACEBOOK_STORY_MOBILE'],
        ['instagram-stories', 'INSTAGRAM_STORY'],
        ['facebook-reels', 'FACEBOOK_REELS_MOBILE'],
        ['instagram-reels', 'INSTAGRAM_REELS']
      ]);
      const format = formats.get(platform);
      if (!format) return respond(res, 400, { error: 'Choose a Facebook or Instagram placement.' });
      try {
        const linked = await connection(workspace);
        if (!linked) return respond(res, 409, { error: 'Connect a Meta ad account first.' });
        const { accountId, token } = linked;
        const ad = await get(preview[1], token, { fields: 'id,account_id,creative{id,image_url,thumbnail_url,instagram_user_id,object_story_spec}' });
        if (ad.id !== preview[1] || ad.account_id !== accountId) {
          return respond(res, 404, { error: 'This ad is not on the connected Meta ad account.' });
        }
        const result = await get(ad.id + '/previews', token, { ad_format: format }).catch(error => {
          const story = ad.creative?.object_story_spec;
          if (!story?.link_data && !story?.video_data) throw error;
          return {};
        });
        const source = result.data?.[0]?.body?.match(/<iframe\b[^>]*?\ssrc=["']([^"']+)["']/i)?.[1];
        if (source) {
          const frame = new URL(source.replaceAll('&amp;', '&'), 'https://www.facebook.com');
          if (frame.origin === 'https://www.facebook.com' && frame.pathname === '/ads/api/preview_iframe.php' &&
              !frame.username && !frame.password && !frame.hash &&
              ![...frame.searchParams.keys()].some(key => /token|secret/i.test(key)) &&
              ![...frame.searchParams.values()].some(value => value.includes(token))) {
            return respond(res, 200, { src: frame.href });
          }
        }
        const story = ad.creative?.object_story_spec;
        const videoData = story?.video_data;
        const videoId = videoData?.video_id;
        const link = videoData || story?.link_data;
        const destination = videoData ? videoData.call_to_action?.value?.link : link?.link;
        let video = '';
        if (numeric(videoId)) {
          const test = await store.readMetaPausedTest(workspace);
          const original = Object.values(test?.ads ?? {}).find(publication =>
            publication.id === ad.id && publication.creativeId === ad.creative.id && publication.videoId === videoId &&
            /^[a-f0-9-]{36}$/i.test(publication.mediaId));
          if (original) {
            video = '/api/media/' + encodeURIComponent(original.mediaId);
          } else {
            const asset = await get(videoId, token, { fields: 'id,source' }).catch(() => null);
            if (asset?.id === videoId && previewImage(asset.source, token)) video = asset.source;
          }
        }
        let image = [ad.creative?.image_url, link?.picture, videoData?.image_url, ad.creative?.thumbnail_url]
          .find(value => previewImage(value, token));
        if (link && !videoData && !image) {
          const draft = await store.readPaidAdDraft(workspace);
          const key = draft && hash(JSON.stringify(draft));
          const test = key && await store.readMetaPausedTest(workspace);
          const published = test?.ads?.[key];
          if (published?.id === ad.id && published.creativeId === ad.creative.id &&
              draft.caption === link.message && new URL(draft.destination).href === new URL(link.link).href &&
              /^[a-f0-9-]{36}$/i.test(draft.mediaId)) {
            image = '/api/media/' + encodeURIComponent(draft.mediaId);
          }
        }
        if (videoData && !video) {
          return respond(res, 502, { error: 'Meta did not provide playable video for this creative. Open the preview in Meta Ads Manager.' });
        }
        if (link && (video || image) && !link.child_attachments?.length) {
          let advertiser = '';
          let avatar = '';
          if (platform === 'facebook' || platform.startsWith('facebook-')) {
            const connectedPage = await store.readFacebook(workspace);
            const page = connectedPage?.page_id === story.page_id ? connectedPage : null;
            const fields = 'id,name,picture.width(96).height(96)';
            let profile = page && await pageProfile?.(workspace, page).catch(() => null);
            if (!profile?.picture?.data?.url && numeric(story.page_id)) {
              const candidate = await get(story.page_id, token, { fields }).catch(() => null);
              if (candidate?.id === story.page_id) profile = candidate;
            }
            advertiser = profile?.name || page?.name || '';
            const picture = profile?.picture?.data;
            if (picture?.is_silhouette === false && previewImage(picture.url, token)) avatar = picture.url;
          } else {
            const instagram = await previewInstagram(workspace, story, ad.creative, token);
            if (instagram?.username) advertiser = '@' + instagram.username.replace(/^@/, '');
            if (previewImage(instagram?.profile_picture_url, token)) avatar = instagram.profile_picture_url;
          }
          return respond(res, 200, { creative: {
            advertiser, avatar, image: image || '', video, caption: link.message || '',
            destination: destination || '', headline: link.name || link.title || '',
            callToAction: link.call_to_action?.type || ''
          } });
        }
        return respond(res, 502, { error: 'Meta did not return an embeddable preview for this placement.' });
      } catch (error) {
        return respond(res, error.metaRate ? 429 : 502, {
          error: error.metaMessage || 'Could not load this placement preview from Meta.'
        });
      }
    }
    const adCopy = path.match(/^\/ads\/(\d{1,32})\/copy$/);
    if (adCopy && req.method === 'GET') {
      try {
        return await listCopyTargets(res, workspace, adCopy[1]);
      } catch (error) {
        return respond(res, error.metaRate ? 429 : 502, { error: error.metaMessage || 'Could not load paused ad sets from Meta.' });
      }
    }
    if (adCopy && req.method === 'PUT') {
      if (req.headers.origin !== url.origin) return respond(res, 403, { error: 'Open SocialForge to copy an ad.' });
      let input;
      try { input = await readJson(req); } catch { /* Rejected below. */ }
      const name = typeof input?.name === 'string' ? input.name.trim() : '';
      const targetId = input?.targetId;
      const validDestination = targetId !== undefined ? numeric(targetId) : (
        name && name.length <= 100 && !name.startsWith('#existing:') &&
        Array.isArray(input?.placements) && input.placements.length &&
        input.placements.every(value => placementOptions.has(value)) &&
        new Set(input.placements).size === input.placements.length
      );
      if (!numeric(input?.accountId) || !validDestination) {
        return respond(res, 400, { error: 'Choose an existing ad set or enter a name and placements for a new one.' });
      }
      try {
        const result = await store.withMetaDeliveryLock(input.accountId, () =>
          copyPublishedAd(res, workspace, adCopy[1], { ...input, name }));
        return result === null ? respond(res, 409, { error: 'Another change is in progress. Retry shortly.' }) : result;
      } catch (error) {
        return respond(res, error.metaRate ? 429 : 502, {
          error: error.metaMessage || 'Meta did not confirm the paused copy. Check Ads Manager before retrying.'
        });
      }
    }
    const creative = path.match(/^\/ads\/(\d{1,32})\/creative$/);
    if (creative && ['GET', 'PUT'].includes(req.method)) {
      if (req.method === 'PUT' && req.headers.origin !== url.origin) {
        return respond(res, 403, { error: 'Open SocialForge to edit an ad creative.' });
      }
      return await editCreative(req, res, workspace, creative[1]);
    }
    const adStatus = path.match(/^\/(ads|adsets|campaigns)\/(\d{1,32})\/status$/);
    if (adStatus && req.method === 'PUT') {
      if (req.headers.origin !== url.origin) return respond(res, 403, { error: 'Open SocialForge to change ad delivery.' });
      return await changeStatus(req, res, workspace, adStatus[1], adStatus[2]);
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
