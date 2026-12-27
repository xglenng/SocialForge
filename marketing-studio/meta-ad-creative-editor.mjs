import { readJson, respond } from './campaign-store.mjs';

const numeric = value => typeof value === 'string' && /^\d{1,32}$/.test(value);
const creativeFields = 'id,name,image_hash,instagram_user_id,object_story_spec,url_tags,asset_feed_spec';
const adFields = 'id,account_id,adset_id,campaign_id,configured_status,creative{' + creativeFields + '}';

function destination(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password && url.href.length <= 2048 ? url.href : '';
  } catch {
    return '';
  }
}

function readCreative(ad) {
  const creative = ad.creative;
  const story = creative?.object_story_spec;
  const link = story?.link_data;
  const hash = link?.image_hash || creative?.image_hash;
  const url = destination(link?.link);
  if (!numeric(creative?.id) || !numeric(story?.page_id) || !link || link.child_attachments?.length ||
      (creative.asset_feed_spec && Object.keys(creative.asset_feed_spec).length > 0) || typeof hash !== 'string' || !hash || !url) return null;

  return { creative, story, link, hash, url, caption: link.message || '' };
}

export function createMetaAdCreativeEditor({ store, connection, get, graphRequest, allTestAdsOff }) {
  async function describe(workspace, accountId, ad) {
    const current = readCreative(ad);
    if (!current) return null;
    const prior = await store.readMetaCreativeRevision(workspace, accountId, ad.id, current.creative.id);
    return {
      creativeId: current.creative.id, caption: current.caption, destination: current.url,
      imageHash: current.hash, canRestore: numeric(prior)
    };
  }

  async function edit(res, workspace, adId, request) {
    const linked = await connection(workspace);
    if (!linked || (request && linked.accountId !== request.accountId)) {
      return respond(res, 409, { error: 'Connect the intended Meta ad account, then refresh the dashboard.' });
    }

    const { accountId, token } = linked;
    const ad = await get(adId, token, { fields: adFields });
    if (ad.id !== adId || ad.account_id !== accountId || !numeric(ad.campaign_id) || !numeric(ad.adset_id)) {
      return respond(res, 404, { error: 'This ad is not on the connected Meta ad account.' });
    }

    const current = readCreative(ad);
    if (!current) return respond(res, 422, { error: 'This editor supports published single-image link ads. Edit other creatives in Meta Ads Manager.' });
    if (!request) return respond(res, 200, await describe(workspace, accountId, ad));
    if (request.creativeId !== current.creative.id) {
      return respond(res, 409, { error: 'The ad creative changed. Reopen the editor before making another change.' });
    }

    if (ad.configured_status !== 'PAUSED') {
      return respond(res, 409, { error: 'Pause this ad before editing or restoring its creative.' });
    }
    const test = await store.readMetaPausedTest(workspace);
    if (test?.adSetId === ad.adset_id && test.campaignId === ad.campaign_id) {
      const parentIds = [ad.campaign_id, ad.adset_id];
      const parents = await Promise.all(parentIds.map(id => get(id, token, { fields: 'id,account_id,configured_status' })));
      if (parents.some((item, i) => item.id !== parentIds[i] || item.account_id !== accountId ||
          item.configured_status !== 'PAUSED') || !await allTestAdsOff(token, ad.adset_id)) {
        return respond(res, 409, { error: 'Pause the test campaign, ad set, and all its ads before editing this creative.' });
      }
    }

    let creativeId;
    if (request.restore === true) {
      creativeId = await store.readMetaCreativeRevision(workspace, accountId, adId, current.creative.id);
      if (!numeric(creativeId)) return respond(res, 409, { error: 'There is no previous SocialForge creative to restore.' });
    } else {
      const caption = typeof request.caption === 'string' ? request.caption.trim() : '';
      const linkUrl = destination(request.destination);
      if (!caption || caption.length > 2200 || !linkUrl) {
        return respond(res, 422, { error: 'Enter an ad caption and a valid HTTPS destination URL.' });
      }
      if (!request.mediaId && caption === current.caption && linkUrl === current.url) {
        return respond(res, 200, await describe(workspace, accountId, ad));
      }
      const accountPath = 'act_' + accountId;
      const link = { ...current.link, image_hash: current.hash, message: caption, link: linkUrl };
      if (link.call_to_action?.value?.link) {
        link.call_to_action = { ...link.call_to_action, value: { ...link.call_to_action.value, link: linkUrl } };
      }
      delete link.picture;
      if (request.mediaId) {
        const media = typeof request.mediaId === 'string' && /^[a-f0-9-]{36}$/i.test(request.mediaId)
          ? await store.readMedia(workspace, request.mediaId) : null;
        if (media?.type !== 'image/jpeg') return respond(res, 422, { error: 'Choose a JPEG from this workspace’s Media Library.' });
        const upload = new FormData();
        upload.append('filename', new Blob([media.bytes], { type: 'image/jpeg' }), 'socialforge-ad.jpg');
        const image = await graphRequest(accountPath + '/adimages', token, {}, upload);
        const hash = Object.values(image.images ?? {})[0]?.hash;
        if (typeof hash !== 'string' || !hash) throw new Error('Meta returned no image hash.');
        link.image_hash = hash;
        delete link.image_crops;
      }
      const actor = current.story.instagram_user_id || current.creative.instagram_user_id;
      const story = {
        page_id: current.story.page_id, ...(numeric(actor) ? { instagram_user_id: actor } : {}), link_data: link
      };
      const updated = await graphRequest(accountPath + '/adcreatives', token, {}, {
        name: current.creative.name || 'SocialForge image ad',
        object_story_spec: JSON.stringify(story),
        ...(current.creative.url_tags ? { url_tags: current.creative.url_tags } : {})
      });
      creativeId = updated.id;
      if (!numeric(creativeId)) throw new Error('Meta returned no creative ID.');
      await store.recordMetaCreativeRevision(workspace, accountId, adId, creativeId, current.creative.id);
    }

    await graphRequest(adId, token, {}, { creative: JSON.stringify({ creative_id: creativeId }) });
    const refreshed = await get(adId, token, { fields: adFields });
    if (refreshed.id !== adId || refreshed.account_id !== accountId || refreshed.creative?.id !== creativeId ||
        refreshed.configured_status !== 'PAUSED') {
      return respond(res, 502, { error: 'Meta did not confirm the paused creative update. Check the ad in Ads Manager before retrying.' });
    }
    return respond(res, 200, await describe(workspace, accountId, refreshed));
  }

  return async function handle(req, res, workspace, adId) {
    try {
      if (req.method === 'GET') return await edit(res, workspace, adId);
      let input;
      try { input = await readJson(req); } catch { /* Invalid request. */ }
      if (!numeric(input?.accountId) || !numeric(input?.creativeId)) return respond(res, 400, { error: 'Invalid ad creative request.' });
      const result = await store.withMetaDeliveryLock(input.accountId, () => edit(res, workspace, adId, input));
      if (result === null) return respond(res, 409, { error: 'Another change is in progress. Try again shortly.' });
      return result;
    } catch (error) {
      const code = [error.metaCode, error.metaSubcode].filter(Number.isInteger).join('/');
      const message = error.metaMessage || 'Could not confirm the creative in Meta. Reopen the editor before retrying.';
      return respond(res, error.metaRate ? 429 : 502, { error: message + (code ? ' (Meta ' + code + ')' : '') });
    }
  };
}
