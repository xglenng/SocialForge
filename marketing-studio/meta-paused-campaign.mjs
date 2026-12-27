import { createHash } from 'node:crypto';
import { respond } from './campaign-store.mjs';

const graph = 'https://graph.facebook.com/v27.0/';
const digits = id => typeof id === 'string' && /^\d{1,32}$/.test(id);

export function createMetaPausedCampaign(store, { connection, linkedInstagram }, fetcher = fetch) {

  async function request(token, path, payload) {
    const multipart = payload instanceof FormData;
    const response = await fetcher(graph + path, {
      headers: { Authorization: 'Bearer ' + token, ...(payload && !multipart ? { 'Content-Type': 'application/json' } : {}) },
      method: payload ? 'POST' : 'GET', body: multipart ? payload : payload ? JSON.stringify(payload) : undefined,
      redirect: 'error', signal: AbortSignal.timeout(12000)
    });
    const data = await response.json();
    if (!response.ok || data.error) {
      const error = new Error('Meta rejected the request.');
      error.metaCode = Number.isInteger(data.error?.code) ? data.error.code : undefined;
      error.metaSubcode = Number.isInteger(data.error?.error_subcode) ? data.error.error_subcode : undefined;
      const message = data.error?.error_user_msg || data.error?.message;
      error.metaMessage = typeof message === 'string'
        ? message.replace(/https?:\/\/\S+/gi, '[link]').replaceAll(token, '[redacted]').slice(0, 420)
        : undefined;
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

  async function adStatus(token, accountId, test, adId) {
    const [ad, insights] = await Promise.all([
      request(token, adId + '?fields=id,account_id,adset_id,configured_status'),
      request(token, adId + '/insights?fields=spend&date_preset=maximum')
    ]);
    const paused = ad.id === adId && ad.account_id === accountId && ad.adset_id === test.adSetId &&
      ad.configured_status === 'PAUSED';
    const spend = Array.isArray(insights.data) ? insights.data[0]?.spend ?? '0.00' : null;
    return { id: adId, paused, spend };
  }

  async function publishAd(res, workspace, connected, token, test, draft, key) {
    const accountId = connected.id;
    await verifyTest(token, accountId, test.campaignId, test.adSetId);
    const previous = test.ads?.[key];
    if (previous?.id) return respond(res, 200, { ad: await adStatus(token, accountId, test, previous.id) });
    const media = await store.readMedia(workspace, draft.mediaId);
    if (!['image/jpeg', 'video/mp4'].includes(media?.type)) {
      return respond(res, 422, { error: 'Select a JPEG image or MP4 video to publish this paused test.' });
    }

    const [page, instagram, set] = await Promise.all([
      store.readFacebook(workspace), store.readInstagram(workspace),
      request(token, test.adSetId + '?fields=targeting,daily_budget')
    ]);
    if (!digits(page?.page_id) || !instagram?.username) {
      return respond(res, 422, { error: 'Connect the workspace Facebook Page and Instagram professional account first.' });
    }
    const expected = Object.entries({facebook: 'feed', instagram: 'stream'}).flatMap(([platform, feed]) =>
      (set.targeting?.[platform + '_positions'] ?? []).map(position =>
        position === feed ? platform + '-feed' : position === 'story' ? platform + '-stories' : platform + '-' + position));
    if (JSON.stringify(expected.sort()) !== JSON.stringify([...draft.placements].sort()) ||
        Number(set.daily_budget) !== draft.dailyBudgetCents ||
        set.targeting?.age_min !== draft.ageMin || set.targeting?.age_max !== draft.ageMax ||
        JSON.stringify(set.targeting?.geo_locations?.countries) !== JSON.stringify([draft.country])) {
      return respond(res, 422, { error: 'The saved preview must match the paused ad set’s audience, budget, and placements.' });
    }
    if (!await store.claimMetaPausedAd(workspace, accountId, test.adSetId, key)) {
      return respond(res, 409, { error: 'A publish request already exists for this preview. Reload and check Meta Ads Manager before retrying.' });
    }

    const record = { ...previous, state: 'retry' };
    let submitted = false;
    try {
      const accountPath = 'act_' + accountId;
      if (!record.creativeId) {
        const username = instagram.username.replace(/^@/, '').toLowerCase();
        const matches = item => digits(item?.id) && item.username?.toLowerCase() === username;
        const identities = await Promise.allSettled([
          request(token, accountPath + '/instagram_accounts?fields=id,username&limit=100'),
          request(token, accountPath + '/connected_instagram_accounts?fields=id,username&limit=100'),
          linkedInstagram?.(workspace, page)
        ]);
        const actor = identities.flatMap(result => result.status === 'fulfilled' && result.value
          ? result.value.data ?? [result.value] : []).find(matches);
        if (!actor) {
          return respond(res, 422, { error: 'Meta did not list @' + username + ' on this ad account. Check Instagram access in Meta Business Settings.' });
        }
        const callToAction = { type: 'LEARN_MORE', value: { link: draft.destination } };
        const story = { page_id: page.page_id, instagram_user_id: actor.id };
        if (media.type === 'video/mp4') {
          if (!record.videoId) {
            const upload = new FormData();
            upload.append('source', new Blob([media.bytes], { type: media.type }), 'socialforge-ad.mp4');
            const video = await request(token, accountPath + '/advideos', upload);
            if (!digits(video.id)) throw new Error('Meta returned no video ID.');
            record.videoId = video.id;
            record.mediaId = draft.mediaId;
            await store.updateMetaPausedAd(workspace, key, record);
          }
          const video = await request(token, record.videoId + '?fields=id,status,thumbnails');
          const thumbnails = video.thumbnails?.data ?? [];
          const thumbnail = thumbnails.find(item => item.is_preferred)?.uri || thumbnails[0]?.uri;
          if (video.id !== record.videoId || video.status?.video_status !== 'ready' || !thumbnail) {
            return respond(res, 409, { error: 'Meta is still processing the uploaded video. Retry Publish paused ad when it is ready.' });
          }
          story.video_data = { video_id: record.videoId, image_url: thumbnail, message: draft.caption,
            title: draft.name, call_to_action: callToAction };
        } else {
          const upload = new FormData();
          upload.append('filename', new Blob([media.bytes], { type: media.type }), 'socialforge-ad.jpg');
          const image = await request(token, accountPath + '/adimages', upload);
          const imageHash = Object.values(image.images ?? {})[0]?.hash;
          if (typeof imageHash !== 'string' || !imageHash) throw new Error('Meta returned no image hash.');
          story.link_data = { link: draft.destination, message: draft.caption, image_hash: imageHash, call_to_action: callToAction };
        }
        const creative = await request(token, accountPath + '/adcreatives', {
          name: draft.name, object_story_spec: story
        });
        if (!digits(creative.id)) throw new Error('Meta returned no creative ID.');
        record.creativeId = creative.id;
      }
      await verifyTest(token, accountId, test.campaignId, test.adSetId);
      record.state = 'submitting';
      await store.updateMetaPausedAd(workspace, key, record);
      submitted = true;
      const ad = await request(token, accountPath + '/ads', {
        name: draft.name, adset_id: test.adSetId, creative: { creative_id: record.creativeId }, status: 'PAUSED'
      });
      if (!digits(ad.id)) throw new Error('Meta returned no ad ID. Check Ads Manager before retrying.');
      record.id = ad.id;
      record.state = 'created';
      await store.updateMetaPausedAd(workspace, key, record);
      await verifyTest(token, accountId, test.campaignId, test.adSetId);
      return respond(res, 201, { ad: await adStatus(token, accountId, test, ad.id) });
    } catch (error) {
      if (!record.id) record.state = !submitted || error.rejected ? 'retry' : 'check-ads-manager';
      throw error;
    } finally {
      await store.updateMetaPausedAd(workspace, key, record);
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
      const draft = await store.readPaidAdDraft(workspace);
      const key = draft && createHash('sha256').update(JSON.stringify(draft)).digest('hex');
      const existing = await store.readMetaPausedTest(workspace);
      if (url.pathname.endsWith('/publish')) {
        if (req.method !== 'POST') return respond(res, 405, { error: 'Method not allowed.' });
        if (!draft || !digits(existing?.campaignId) || !digits(existing?.adSetId)) {
          return respond(res, 409, { error: 'Save a preview and create a paused campaign and ad set first.' });
        }
        return await publishAd(res, workspace, connected, token, existing, draft, key);
      }
      if (req.method === 'GET') {
        const test = existing ?? null;
        if (!digits(test?.campaignId) || !digits(test?.adSetId)) return respond(res, 200, { account: connected, test });

        // Recheck saved objects without sending any writes to Meta.
        let status = 'check-ads-manager';
        try {
          await verifyTest(token, accountId, test.campaignId, test.adSetId);
          status = 'paused';
        } catch { /* Keep the warning when Meta cannot confirm the saved test. */ }
        const { ads, ...parents } = test;
        const record = ads?.[key];
        let ad = record?.id ? { id: record.id } : null;
        if (status === 'paused' && record?.id) {
          try { ad = await adStatus(token, accountId, test, record.id); }
          catch { /* Keep the saved ID and show that live verification is unavailable. */ }
        }
        return respond(res, 200, { account: connected, test: { ...parents, status }, ad,
          publishBlocked: Boolean(record && !record.id && record.state !== 'retry') });
      }
      if (!draft) return respond(res, 409, { error: 'Save a paid ad preview first.' });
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
      return respond(res, 502, { error: error.metaMessage || 'Could not verify the paused Meta test. Check Ads Manager before retrying.', code: error.metaCode, subcode: error.metaSubcode });
    }
  };
}
