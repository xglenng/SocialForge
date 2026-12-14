import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { readJson, respond } from './campaign-store.mjs';
import { sendMedia, storyPhoto } from './media.mjs';
import { instagramCaption } from './web/caption-hashtags.js';
import { creatorScheduleKey, destinationsFor } from './web/campaign-refresh.js';

export const instagramMediaPath = '/api/instagram/publish-media/';
export const instagramPublishPath = '/api/instagram/publish';
const digits = value => typeof value === 'string' && /^\d+$/.test(value);
const images = item => item && ['photo', 'carousel'].includes(item.format);
const videos = item => item?.format === 'reel';
const keyFor = (draft, date) => createHash('sha256').update(draft[8] ?? JSON.stringify([draft, date])).digest('hex');

export function createInstagramPublishing(store, { callback, mediaKey, accountToken, graphFor }) {
  const sign = payload => createHmac('sha256', mediaKey).update('instagram-publish-media:' + payload).digest();
  function mediaUrl(workspace, id, video, story = false) {
    const payload = Buffer.from(JSON.stringify([workspace, id, Date.now() + 3_600_000, story && !video])).toString('base64url');
    return callback.origin + instagramMediaPath + payload + '.' + sign(payload).toString('base64url') +
      (video ? '/video.mp4' : '/photo.jpg');
  }

  async function serveMedia(request, response, url) {
    const match = /^([A-Za-z0-9_-]{1,220})\.([A-Za-z0-9_-]{43})\/(photo\.jpg|video\.mp4)$/.exec(url.pathname.slice(instagramMediaPath.length));
    if (mediaKey && match && ['GET','HEAD'].includes(request.method) && url.origin === callback.origin &&
        timingSafeEqual(sign(match[1]), Buffer.from(match[2], 'base64url'))) {
      const [workspace, id, expires, fitStoryPhoto] = JSON.parse(Buffer.from(match[1], 'base64url').toString('utf8'));
      if (Date.now() < expires) {
        const file = await store.readMedia(workspace, id);
        if (file?.type === (match[3] === 'photo.jpg' ? 'image/jpeg' : 'video/mp4')) {
          if (fitStoryPhoto === true && file.type === 'image/jpeg') {
            try { return sendMedia(request,response,await storyPhoto(workspace,id,file)); }
            catch { return respond(response,422,{error:'Could not prepare this Story photo.'}); }
          }
          return sendMedia(request, response, file);
        }
      }
    }
    return respond(response, 404, { error:'Media unavailable.' });
  }

  async function graphRequest(graph, token, path, params) {
    const response = await fetch(graph + path, {
      method:params ? 'POST' : 'GET', headers:{ Authorization:'Bearer ' + token },
      body:params ? new URLSearchParams(params) : undefined, redirect:'error', signal:AbortSignal.timeout(8000)
    });
    const data = await response.json();
    if (!response.ok || data.error) {
      const err = new Error('Instagram Graph request failed');
      err.rejected = response.status >= 400 && response.status < 500 && Boolean(data.error);
      err.code = data.error?.code;
      err.subcode = data.error?.error_subcode;
      throw err;
    }
    return data;
  }

  async function publishPart(workspace, account, graph, token, part) {
    const key = part.key;
    const existing = await store.readInstagramPublication(workspace, key);
    if (existing?.published) return 'published';
    if (existing && existing.account_id !== account.user_id) return 'account-changed';
    const job = await store.claimInstagramPublication(workspace, key, account.user_id);
    if (!job) return 'processing';
    const call = (path, params) => graphRequest(graph, token, path, params);
    const checkpoint = () => store.saveInstagramPublication(workspace, key, job);
    const create = async params => {
      const { id } = await call(account.user_id + '/media', params);
      if (!digits(id)) throw new Error('Missing Instagram container');
      return id;
    };
    try {
      if (!job.container_id) {
        if (part.carousel) {
          const children = await Promise.all(part.ids.map(id => create({ image_url:mediaUrl(workspace,id,false), is_carousel_item:'true' })));
          job.container_id = await create({ media_type:'CAROUSEL', children:children.join(','), caption:part.caption });
        } else {
          const params = { [part.video ? 'video_url' : 'image_url']:mediaUrl(workspace,part.ids[0],part.video,part.story) };
          if (part.story) params.media_type = 'STORIES';
          else {
            params.caption = part.caption;
            if (part.video) params.media_type = 'REELS';
          }
          job.container_id = await create(params);
        }
        await checkpoint();
      }
      const { status_code:status } = await call(job.container_id + '?fields=status_code');
      if (status === 'PUBLISHED') {
        job.published = true;
        await checkpoint();
        return 'published';
      }
      if (status === 'ERROR' || status === 'EXPIRED') {
        console.warn('Instagram container ended', { part:part.story ? 'story' : 'post', status });
        if (job.publish_requested) return 'check-instagram';
        job.container_id = null;
        await checkpoint();
        return 'media-error';
      }
      if (status === 'IN_PROGRESS' || (job.publish_requested && status === 'FINISHED')) return 'processing';
      if (job.publish_requested) return 'check-instagram';
      if (status !== 'FINISHED') {
        console.warn('Instagram container status unrecognized', { part:part.story ? 'story' : 'post' });
        return 'failed';
      }
      job.publish_requested = true;
      await checkpoint();
      let result;
      try {
        result = await call(account.user_id + '/media_publish', { creation_id:job.container_id });
      } catch (error) {
        if (!error.rejected) return 'processing';
        job.publish_requested = false;
        await checkpoint();
        throw error;
      }
      if (!digits(result.id)) return 'processing';
      job.media_id = result.id;
      job.published = true;
      await checkpoint();
      return 'published';
    } catch (error) {
      console.warn('Instagram publishing request failed', {
        part:part.story ? 'story' : 'post', stage:job.container_id ? 'container' : 'create',
        code:Number.isInteger(error.code) ? error.code : undefined,
        subcode:Number.isInteger(error.subcode) ? error.subcode : undefined
      });
      if ([10,190,200,102].includes(error.code)) return 'permission';
      return job.publish_requested ? 'check-instagram' : 'failed';
    } finally {
      await store.releaseInstagramPublication(workspace, key);
    }
  }

  async function publish(request, response, url, workspace, profile) {
    if (request.method !== 'POST') return respond(response, 405, { error:'Method not allowed.' });
    if (!mediaKey || url.origin !== callback.origin || request.headers.origin !== url.origin) {
      return respond(response, 403, { error:'Open SocialForge on its configured domain to publish.' });
    }
    let payload;
    try { payload = await readJson(request); } catch { return respond(response, 400, { error:'Invalid publish request.' }); }
    const { index, version, includeStory } = payload ?? {};
    const { campaign, version:currentVersion } = await store.readCampaign(workspace);
    const draft = Number.isInteger(index) && campaign?.drafts?.[index];
    if (!draft || version !== currentVersion) return respond(response, 409, { error:'The campaign changed. Refresh it before publishing.' });
    if (!campaign.immediate?.[index] || !destinationsFor(campaign,draft,index).includes('instagram')) {
      return respond(response, 400, { error:'Choose Instagram and Post immediately for this draft first.' });
    }
    const account = await store.instagramPublishingAccount(workspace);
    if (!account) return respond(response, 409, { error:'Connect or reconnect Instagram before publishing.' });
    const key = keyFor(draft, campaign.planDates?.[index]);
    const existingPost = await store.readInstagramPublication(workspace,key);
    const attachment = campaign.media?.[index];
    const story = draft[6] === 'story';
    const carousel = draft[6] === 'carousel';
    const video = draft[6] === 'reel' || (story && videos(attachment));
    if (!existingPost?.container_id && !existingPost?.published &&
        (video ? !videos(attachment) : carousel ? attachment?.format !== 'carousel' : attachment?.format !== 'photo')) {
      return respond(response, 400, { error:video ? 'Attach an MP4 before publishing.' :
        carousel ? 'Attach a photo carousel before publishing.' : 'Attach a JPEG before publishing.' });
    }
    const edit = campaign.edits?.[index];
    const caption = story ? '' : instagramCaption(edit?.[1] ?? draft[3], edit?.[0] ?? draft[2], profile);
    if (!story && !existingPost?.container_id && Array.from(caption).length > 2200) {
      return respond(response, 400, { error:'Shorten the Instagram caption so the copy and hashtags fit within 2,200 characters.' });
    }
    const storyId = campaign.instagramStories?.[index];
    const storyIndex = storyId ? campaign.drafts.findIndex(item => item[6] === 'story' && item[8] === storyId) : -1;
    if (storyId && storyIndex < 0) return respond(response, 409, { error:'The companion Story draft is missing.' });
    const storyAttachment = storyIndex >= 0 ? campaign.media?.[storyIndex] ?? attachment : attachment;
    const storyKey = storyId ? keyFor(campaign.drafts[storyIndex]) :
      !story && includeStory === true ? createHash('sha256').update(key + ':story').digest('hex') : null;
    if (storyKey && !images(storyAttachment) && !videos(storyAttachment)) {
      const existing = await store.readInstagramPublication(workspace,storyKey);
      if (!existing?.container_id && !existing?.published) return respond(response, 400, { error:'Attach a JPEG or MP4 to the Story before publishing.' });
    }
    let token;
    try { token = accountToken(account,workspace); }
    catch { return respond(response, 409, { error:'Reconnect Instagram to authorize publishing.' }); }
    const graph = graphFor(account);
    const post = await publishPart(workspace,account,graph,token,{ key, caption, story, carousel, video, ids:attachment?.ids });
    const companion = post === 'published' && storyKey
      ? await publishPart(workspace,account,graph,token,{ key:storyKey, story:true, video:videos(storyAttachment), ids:storyAttachment?.ids })
      : null;
    return respond(response, 200, { post, story:companion, hasStory:Boolean(storyKey) });
  }
  async function publishScheduled(workspace, id, profile) {
    if (!mediaKey) return 'permission';
    const { campaign } = await store.readCampaign(workspace);
    const index = campaign?.drafts?.findIndex(draft => creatorScheduleKey(draft) === id);
    const draft = campaign?.drafts?.[index];
    const date = Date.parse(campaign?.planDates?.[index]);
    const scheduled = campaign?.creatorSchedule?.[id];
    if (!draft || !scheduled || scheduled.at !== campaign.planDates?.[index] || !campaign.scheduled.includes(index) ||
        campaign.immediate?.[index] || !Number.isFinite(date) || date > Date.now() ||
        !destinationsFor(campaign, draft, index).includes('instagram')) return 'skipped';
    const attachment = campaign.media?.[index];
    const video = draft[6] === 'reel';
    if (attachment?.format !== (video ? 'reel' : 'photo') || !attachment.approved) return 'media-error';
    const edit = campaign.edits?.[index];
    const caption = instagramCaption(edit?.[1] ?? draft[3], edit?.[0] ?? draft[2], profile);
    if (Array.from(caption).length > 2200) return 'failed';
    const account = await store.instagramPublishingAccount(workspace);
    if (!account || account.user_id !== scheduled.account) return 'permission';
    let token;
    try { token = accountToken(account, workspace); }
    catch { return 'permission'; }
    return publishPart(workspace, account, graphFor(account), token, {
      key: keyFor(draft, scheduled.at), caption, video, ids: attachment.ids
    });
  }
  return { publish, serveMedia, publishScheduled };
}
