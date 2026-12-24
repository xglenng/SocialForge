import { readFile } from 'node:fs/promises';
import { readJson, respond } from './campaign-store.mjs';
import { sendMedia } from './media.mjs';
import { createTikTok } from './tiktok.mjs';
import { createTikTokPhotoUrls, createTikTokPrivatePhotoClient } from './tiktok-publishing.mjs';

export const privateTestPage = '/tiktok-private-test';
export const privateTestApi = '/api/tiktok-private-test';
const expectedUsername = 'maia.front.desk';
const sandboxWorkspace = 'tiktok-sandbox:maia';

export function createTikTokPrivateTest(store, { publicUrl, clientKey, clientSecret }) {
  const origin = publicUrl ? new URL(publicUrl).origin : null;
  const enabled = Boolean(store && origin?.startsWith('https:') && clientKey && clientSecret);
  const auth = createTikTok(store, { publicUrl, clientKey, clientSecret, route: privateTestApi + '/connection',
    returnPath: privateTestPage, publishScope: true });
  const photoUrls = enabled ? createTikTokPhotoUrls(origin, store.sessionKey) : null;

  async function media(request, response, url) {
    const file = ['GET', 'HEAD'].includes(request.method) && photoUrls?.resolve(url);
    if (file?.workspace === 'maia') {
      const photo = await store.readMedia(file.workspace, file.id);
      if (photo?.type === 'image/jpeg') return sendMedia(request, response, photo);
    }
    return respond(response, 404, { error: 'Media unavailable.' });
  }

  async function handle(request, response, url, workspace) {
    if (workspace !== 'maia' || url.origin !== origin) return respond(response, 404, { error: 'Unavailable.' });
    const path = url.pathname;
    if (path === privateTestPage || path === privateTestPage + '.js') {
      if (request.method !== 'GET') return respond(response, 405, { error: 'Method not allowed.' });
      const script = path.endsWith('.js');
      const file = await readFile(new URL('./web/tiktok-private-test.' + (script ? 'js' : 'html'), import.meta.url));
      return response.writeHead(200, {
        'Content-Type': script ? 'text/javascript; charset=utf-8' : 'text/html; charset=utf-8',
        'Cache-Control': 'no-store'
      }).end(file);
    }
    if (!enabled) return respond(response, 503, { error: 'TikTok sandbox credentials are not configured.' });
    if (path.startsWith(privateTestApi + '/connection')) {
      return auth(request, response, url, sandboxWorkspace);
    }
    const { campaign } = await store.readCampaign(workspace);
    const drafts = (campaign?.drafts ?? []).flatMap((draft, index) => {
      const media = campaign.media?.[index];
      return draft[8] && draft[6] !== 'story' && media?.approved && media.format === 'photo' && media.ids?.length === 1
        ? [{ id: draft[8], title: campaign.edits?.[index]?.[0] ?? draft[2], caption: campaign.edits?.[index]?.[1] ?? draft[3], media: media.ids[0] }]
        : [];
    });
    if (path === privateTestApi + '/drafts' && request.method === 'GET') return respond(response, 200, { drafts });
    const account = await store.readTikTok(sandboxWorkspace);
    if (!account) return respond(response, 409, { error: 'Connect Maia’s TikTok sandbox account first.' });
    const { access_token: token } = auth.accountTokens(sandboxWorkspace, account);
    const client = createTikTokPrivatePhotoClient(token, origin);

    try {
      if (path === privateTestApi + '/creator' && request.method === 'GET') {
        const creator = await client.creator();
        if (creator.creator_username !== expectedUsername || !creator.privacy_level_options?.includes('SELF_ONLY')) {
          return respond(response, 409, { error: 'This account cannot run the Maia private test.' });
        }
        return respond(response, 200, { username: creator.creator_username, commentDisabled: Boolean(creator.comment_disabled) });
      }
      if (path === privateTestApi + '/status' && request.method === 'GET') {
        const existing = await store.readTikTokPrivateTest(workspace, url.searchParams.get('draft') ?? '');
        if (!existing || existing.account_id !== account.open_id) return respond(response, 404, { error: 'No private test for this draft.' });
        if (!existing.publish_id) return respond(response, 409, { error: 'TikTok did not confirm receipt. Check Maia’s TikTok before trying another draft.' });
        const result = await client.status(existing.publish_id);
        return respond(response, 200, { status: result.status, reason: result.fail_reason });
      }
      if (path !== privateTestApi + '/publish' || request.method !== 'POST') {
        return respond(response, 405, { error: 'Method not allowed.' });
      }
      if (request.headers.origin !== origin) return respond(response, 403, { error: 'Open SocialForge to run the test.' });
      let input;
      try { input = await readJson(request); } catch { return respond(response, 400, { error: 'Invalid test request.' }); }
      const draft = drafts.find(item => item.id === input?.draft);
      if (!draft || input.privacy !== 'SELF_ONLY' || input.consent !== true ||
          typeof input.caption !== 'string' || input.caption.length > 4000) {
        return respond(response, 400, { error: 'Choose an approved photo and explicitly confirm Only me visibility.' });
      }
      const creator = await client.creator();
      if (creator.creator_username !== expectedUsername || !creator.privacy_level_options?.includes('SELF_ONLY')) {
        return respond(response, 409, { error: 'TikTok did not verify Maia’s account and Only me visibility.' });
      }
      const file = await store.readMedia(workspace, draft.media);
      if (file?.type !== 'image/jpeg' || file.bytes.length > 20 * 1024 * 1024) {
        return respond(response, 422, { error: 'Choose a JPEG under 20 MB.' });
      }
      if (!await store.claimTikTokPrivateTest(workspace, draft.id, account.open_id)) {
        return respond(response, 409, { error: 'A test already exists for this draft. Check its status.' });
      }
      try {
        const publishId = await client.publish({ caption: input.caption, photoUrls: [photoUrls.issue(workspace, draft.media)], creator,
          disableComment: input.disableComment === true, ownBrand: input.ownBrand === true, aiGenerated: input.aiGenerated === true });
        await store.saveTikTokPrivateTest(workspace, draft.id, publishId);
      } catch (error) {
        if (error.rejected) await store.releaseRejectedTikTokPrivateTest(workspace, draft.id);
        throw error;
      }
      return respond(response, 202, { status: 'PROCESSING' });
    } catch (error) {
      const code = typeof error.code === 'string' && /^[a-z_]{1,60}$/.test(error.code) ? error.code : undefined;
      return respond(response, 502, { error: 'TikTok could not complete the private photo request.', code });
    }
  }
  return { handle, media };
}
