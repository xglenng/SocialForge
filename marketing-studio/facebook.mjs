import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes } from 'node:crypto';
import { readJson, respond } from './campaign-store.mjs';
import { creatorScheduleKey, destinationsFor } from './web/campaign-refresh.js';

const graph = 'https://graph.facebook.com/v27.0/';
const callbackPath = '/api/facebook/callback';
const hashState = state => createHash('sha256').update(state).digest('hex');
const numeric = value => typeof value === 'string' && /^\d{1,30}$/.test(value);

async function metaJson(url, token) {
  const response = await fetch(url, {
    headers: token ? { Authorization: 'Bearer ' + token } : {},
    redirect: 'error', signal: AbortSignal.timeout(12000)
  });
  if (!response.ok) throw new Error('Meta returned HTTP ' + response.status);
  return response.json();
}

function redirect(response, result) {
  response.writeHead(303, {
    Location: '/connections?facebook=' + result, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer'
  }).end();
}

export function createFacebook(store, { appId, appSecret, configId, publicUrl }) {
  let callback;
  try {
    const base = new URL(publicUrl);
    if (base.protocol === 'https:' && !base.username && !base.password) callback = new URL(callbackPath, base);
  } catch { /* A public HTTPS URL is required. */ }
  const configured = Boolean(store && callback && numeric(appId) && numeric(configId) && appSecret);
  const key = configured ? createHmac('sha256', store.sessionKey).update('socialforge-facebook-page-v1').digest() : null;

  function pageToken(workspace, page) {
    const { credential } = page;
    const decipher = createDecipheriv('aes-256-gcm', key, credential.subarray(0, 12));
    decipher.setAAD(Buffer.from(workspace + ':' + page.page_id));
    decipher.setAuthTag(credential.subarray(12, 28));
    return Buffer.concat([decipher.update(credential.subarray(28)), decipher.final()]).toString('utf8');
  }

  async function canPublish(token, pageId) {
    const debug = new URL('debug_token', graph);
    debug.searchParams.set('input_token', token);
    const { data } = await metaJson(debug, appId + '|' + appSecret);
    return data?.is_valid === true && data.app_id === appId && data.profile_id === pageId &&
      data.scopes?.includes('pages_manage_posts');
  }

  async function connectionStatus(workspace, page) {
    if (!key) return { statusUnknown: true };
    try {
      const token = pageToken(workspace, page);
      const result = await fetch(new URL(page.page_id + '?fields=id', graph), {
        headers: { Authorization: 'Bearer ' + token }, redirect: 'error', signal: AbortSignal.timeout(5000)
      });
      const data = await result.json();
      if (result.ok && data.id === page.page_id) return {};
      if (result.status === 400 && [102, 190].includes(data.error?.code)) return { expired: true };
    } catch { /* The provider could not be checked. */ }
    return { statusUnknown: true };
  }

  async function confirmVideo(workspace, draftKey, postId, token, reply) {
    const { published, status } = await metaJson(new URL(postId + '?fields=published,status', graph), token);
    if (status?.video_status === 'error') return reply(422, { error: 'Facebook could not process this video.' });
    if (published !== true || status?.video_status !== 'ready') return reply(200, { post: 'submitted' });
    await store.finishFacebookPublication(workspace, draftKey, postId, true);
    return reply(200, { post: 'published' });
  }

  async function publishDraft(workspace, current, index, reply, scheduledPage) {
    const draft = current.campaign.drafts[index];
    if (!destinationsFor(current.campaign, draft, index).includes('facebook')) {
      return reply(400, { error: 'Select Facebook for this draft first.' });
    }
    const attachment = current.campaign.media?.[index];
    if (!['photo', 'reel'].includes(attachment?.format) || attachment.ids?.length !== 1) {
      return reply(400, { error: 'Facebook publishing requires a saved draft with one JPEG or MP4.' });
    }
    const page = await store.readFacebook(workspace);
    if (scheduledPage && (!attachment.approved || page?.page_id !== scheduledPage)) {
      return reply(409, { error: 'The scheduled Facebook Page or approved media is unavailable.' });
    }
    if (!page) return reply(409, { error: 'Connect a Facebook Page first.' });
    let token;
    try {
      token = pageToken(workspace, page);
      if (!await canPublish(token, page.page_id)) throw new Error();
    } catch {
      return reply(409, { error: 'Reconnect Facebook and grant Page publishing access.' });
    }
    const file = await store.readMedia(workspace, attachment.ids[0]);
    const video = attachment.format === 'reel';
    if (file?.type !== (video ? 'video/mp4' : 'image/jpeg')) {
      return reply(400, { error: 'The saved media is missing or has the wrong format.' });
    }
    const draftKey = hashState(draft[8] ?? JSON.stringify([draft, current.campaign.planDates?.[index]]));
    if (!await store.claimFacebookPublication(workspace, draftKey, page.page_id)) {
      const post = await store.readFacebookPublication(workspace, draftKey);
      if (post?.page_id !== page.page_id || !post.post_id) {
        return reply(409, { error: 'This draft already started publishing. Check the Facebook Page before retrying.' });
      }
      if (post.published) return reply(200, { post: 'published' });
      try { return await confirmVideo(workspace, draftKey, post.post_id, token, reply); }
      catch { return reply(502, { error: 'Could not check Facebook publication. Try Check Facebook again.' }); }
    }
    const edit = current.campaign.edits?.[index];
    const body = new FormData();
    body.set(video ? 'description' : 'message', edit?.[1] ?? draft[3]);
    body.set('published', 'true');
    body.set('source', new Blob([file.bytes], { type: file.type }), video ? 'video.mp4' : 'photo.jpg');
    try {
      const base = video ? 'https://graph-video.facebook.com/v27.0/' : graph;
      const result = await fetch(base + page.page_id + (video ? '/videos' : '/photos'), {
        method: 'POST', headers: { Authorization: 'Bearer ' + token },
        body, redirect: 'error', signal: AbortSignal.timeout(45000)
      });
      const data = await result.json();
      if (!result.ok && result.status >= 400 && result.status < 500 && data.error) {
        await store.clearRejectedFacebookPublication(workspace, draftKey);
        return reply(422, { error: 'Facebook rejected the post. Check the Page permissions and media.' });
      }
      if (!result.ok || !numeric(data.id)) throw new Error();
      await store.finishFacebookPublication(workspace, draftKey, data.id, !video);
      return reply(200, { post: video ? 'submitted' : 'published' });
    } catch {
      return reply(502, { error: 'Facebook did not confirm the submission. Check the Page before retrying.' });
    }
  }

  async function publishScheduled(workspace, id) {
    const current = await store.readCampaign(workspace);
    const campaign = current.campaign;
    const index = campaign?.drafts?.findIndex(draft => creatorScheduleKey(draft) === id);
    const entry = campaign?.creatorSchedule?.[id];
    if (!entry?.facebookPage || !campaign.scheduled.includes(index) || campaign.immediate?.[index] ||
        campaign.planDates?.[index] !== entry.at || Date.parse(entry.at) > Date.now()) return 'skipped';
    return publishDraft(workspace, current, index, (_status, data) => data.post ?? 'failed', entry.facebookPage);
  }

  async function facebook(request, response, url, workspace) {
    const ready = configured && url.origin === callback.origin;
    if (url.pathname === '/api/facebook' && request.method === 'GET') {
      const page = await store?.readFacebook(workspace);
      const connection = page ? { name: page.name, ...await connectionStatus(workspace, page) } : null;
      if (ready && page && url.searchParams.get('check') === 'publishing') {
        try { connection.publishReady = await canPublish(pageToken(workspace, page), page.page_id); }
        catch { connection.publishReady = false; }
      }
      return respond(response, 200, { configured: ready, connection });
    }

    if (url.pathname === '/api/facebook/publish' && request.method === 'POST') {
      if (!ready || request.headers.origin !== url.origin) return respond(response, 403, { error: 'Open SocialForge to publish.' });
      let input;
      try { input = await readJson(request); } catch { return respond(response, 400, { error: 'Invalid publish request.' }); }
      const { index, version } = input ?? {};
      const current = await store.readCampaign(workspace);
      const draft = Number.isInteger(index) && current.campaign?.drafts?.[index];
      if (!draft || current.version !== version) return respond(response, 409, { error: 'Refresh the campaign before publishing.' });
      return publishDraft(workspace, current, index, (status, data) => respond(response, status, data));
    }

    if (url.pathname === callbackPath && request.method === 'GET') {
      if (!ready) return redirect(response, 'unavailable');
      const state = url.searchParams.get('state');
      if (!state || !/^[A-Za-z0-9_-]{43}$/.test(state)) return redirect(response, 'expired');
      const stateHash = hashState(state);
      if (!await store.claimFacebookState(workspace, stateHash)) return redirect(response, 'expired');
      const code = url.searchParams.get('code');
      if (url.searchParams.has('error') || !code || code.length > 4096) return redirect(response, 'cancelled');

      try {
        const exchange = new URL('oauth/access_token', graph);
        exchange.search = new URLSearchParams({ client_id: appId, client_secret: appSecret, redirect_uri: callback.href, code });
        const short = await metaJson(exchange);
        if (typeof short.access_token !== 'string' || !short.access_token) throw new Error('Meta returned no user token');
        const longExchange = new URL('oauth/access_token', graph);
        longExchange.search = new URLSearchParams({
          grant_type: 'fb_exchange_token', client_id: appId, client_secret: appSecret, fb_exchange_token: short.access_token
        });
        const long = await metaJson(longExchange);
        if (typeof long.access_token !== 'string' || !long.access_token) throw new Error('Meta returned no long-lived user token');
        const debug = new URL('debug_token', graph);
        debug.searchParams.set('input_token', long.access_token);
        const { data: grant } = await metaJson(debug, appId + '|' + appSecret);
        if (!grant?.is_valid || grant.app_id !== appId || !Array.isArray(grant.scopes)) {
          return redirect(response, 'failed');
        }
        const unexpectedScopes = grant.scopes.filter(scope =>
          !['public_profile', 'pages_show_list', 'pages_read_engagement', 'pages_manage_posts'].includes(scope)
        );
        if (unexpectedScopes.length) {
          const scopeNames = unexpectedScopes.map(scope =>
            typeof scope === 'string' && /^[a-z][a-z0-9_]{0,79}$/.test(scope) ? scope : '(invalid scope name)'
          );
          console.warn('Facebook Page grant rejected: unexpected scopes:', scopeNames.join(', '));
          return redirect(response, 'unexpected-permissions');
        }
        const pageGrants = (grant.granular_scopes ?? []).filter(entry => entry.scope === 'pages_show_list');
        const pageIds = [...new Set(pageGrants.flatMap(entry => entry.target_ids ?? []))];
        if (pageIds.length !== 1 || !numeric(pageIds[0])) return redirect(response, 'select-one');
        if ((grant.granular_scopes ?? []).some(entry =>
          ['pages_read_engagement', 'pages_manage_posts'].includes(entry.scope) &&
          (!entry.target_ids?.length || entry.target_ids.some(id => id !== pageIds[0]))
        )) {
          console.warn('Facebook Page grant rejected: Page access extends beyond the selected Page.');
          return redirect(response, 'unexpected-permissions');
        }

        if (grant.scopes.includes('pages_manage_posts') && !(grant.granular_scopes ?? []).some(entry =>
          entry.scope === 'pages_manage_posts' && entry.target_ids?.includes(pageIds[0])
        )) return redirect(response, 'unexpected-permissions');

        const [pageId] = pageIds;
        const pages = await metaJson(graph + 'me/accounts?fields=id,name,access_token&limit=2', long.access_token);
        if (pages.data?.some(page => page.id !== pageId) || pages.paging?.next) {
          return redirect(response, 'select-one');
        }
        let page = pages.data?.find(page => page.id === pageId);
        if (!page?.access_token) {
          try {
            page = await metaJson(new URL(pageId + '?fields=id,name,access_token', graph), long.access_token);
          } catch {
            return redirect(response, 'no-pages');
          }
        }
        if (page.id !== pageId || !page.access_token) return redirect(response, 'no-pages');
        if (!numeric(page.id) || typeof page.name !== 'string' || !page.name.trim() || page.name.length > 255 ||
            typeof page.access_token !== 'string' || !page.access_token) throw new Error('Meta returned an invalid Page');
        const nonce = randomBytes(12);
        const cipher = createCipheriv('aes-256-gcm', key, nonce);
        cipher.setAAD(Buffer.from(workspace + ':' + page.id));
        const encrypted = Buffer.concat([cipher.update(page.access_token, 'utf8'), cipher.final()]);
        const saved = await store.connectFacebook(workspace, stateHash, {
          id: page.id, name: page.name, credential: Buffer.concat([nonce, cipher.getAuthTag(), encrypted])
        });
        return redirect(response, saved ? 'connected' : 'expired');
      } catch {
        console.warn('Facebook Page authorization could not be completed.');
        return redirect(response, 'failed');
      }
    }

    if (request.headers.origin !== url.origin) return respond(response, 403, { error: 'Open SocialForge to change a connection.' });
    if (url.pathname === '/api/facebook' && request.method === 'DELETE') {
      await store?.disconnectFacebook(workspace);
      return respond(response, 200, { disconnected: true });
    }
    if (url.pathname !== '/api/facebook/start' || request.method !== 'POST') {
      return respond(response, 405, { error: 'Method not allowed.' });
    }
    if (!ready) return respond(response, 503, { error: 'Facebook Pages needs its Meta login configuration.' });
    const state = randomBytes(32).toString('base64url');
    await store.startFacebookState(workspace, hashState(state));
    const authorize = new URL('https://www.facebook.com/dialog/oauth');
    authorize.search = new URLSearchParams({
      client_id: appId, config_id: configId, redirect_uri: callback.href, state,
      response_type: 'code', override_default_response_type: 'true'
    });
    return respond(response, 200, { authorize: authorize.href });
  }
  async function linkedInstagram(workspace, page, { includePhoto = false } = {}) {
    if (!key || !page) return null;
    const url = new URL(page.page_id, graph);
    url.searchParams.set('fields', includePhoto ? 'id,instagram_business_account{id,username,profile_picture_url}' : 'id,instagram_business_account{id,username}');
    const result = await metaJson(url, pageToken(workspace, page));
    return result.id === page.page_id ? result.instagram_business_account : null;
  }

  async function pageProfile(workspace, page) {
    if (!key || !page) return null;
    const url = new URL(page.page_id, graph);
    url.searchParams.set('fields', 'id,name,picture.width(96).height(96)');
    const result = await metaJson(url, pageToken(workspace, page));
    return result.id === page.page_id ? result : null;
  }

  return Object.assign(facebook, { configured, publishScheduled, linkedInstagram, pageProfile });
}
