import { createHmac, timingSafeEqual } from 'node:crypto';

export const tiktokMediaPath = '/tiktok-media/';

export function createTikTokPhotoUrls(origin, mediaKey) {
  const sign = payload => createHmac('sha256', mediaKey).update('tiktok-photo:' + payload).digest();

  return {
    issue(workspace, id, now = Date.now()) {
      const payload = Buffer.from(JSON.stringify([workspace, id, now + 3_600_000])).toString('base64url');
      return new URL(tiktokMediaPath + payload + '.' + sign(payload).toString('base64url') + '/photo.jpg', origin).href;
    },
    resolve(url, now = Date.now()) {
      if (url.origin !== origin || !url.pathname.startsWith(tiktokMediaPath)) return null;
      const match = /^([A-Za-z0-9_-]{1,350})\.([A-Za-z0-9_-]{43})\/photo\.jpg$/.exec(url.pathname.slice(tiktokMediaPath.length));
      if (!match || !timingSafeEqual(sign(match[1]), Buffer.from(match[2], 'base64url'))) return null;
      const [workspace, id, expires] = JSON.parse(Buffer.from(match[1], 'base64url').toString());
      return now < expires ? { workspace, id } : null;
    }
  };
}

async function post(token, path, body, fetcher) {
  const response = await fetcher(new URL(path, 'https://open.tiktokapis.com'), {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json; charset=UTF-8' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(12_000),
    redirect: 'error'
  });
  const result = await response.json();
  if (!response.ok || result.error?.code !== 'ok') {
    const error = new Error('TikTok did not accept the publishing request.');
    error.code = result.error?.code;
    error.rejected = response.status >= 400 && response.status < 500 && Boolean(error.code);
    throw error;
  }
  return result.data;
}

export function createTikTokPrivatePhotoClient(token, photoOrigin, fetcher = fetch) {
  return {
    creator: () => post(token, '/v2/post/publish/creator_info/query/', {}, fetcher),
    async publish({ caption, photoUrls, creator, disableComment, ownBrand, aiGenerated }) {
      if (!creator?.privacy_level_options?.includes('SELF_ONLY')) {
        throw new Error('The connected TikTok creator cannot publish a private post.');
      }
      if (typeof caption !== 'string' || caption.length > 4000 || !Array.isArray(photoUrls) ||
          !photoUrls.length || photoUrls.length > 35 || photoUrls.some(value => {
            const url = new URL(value);
            return url.origin !== photoOrigin || !url.pathname.startsWith(tiktokMediaPath);
          })) {
        throw new Error('Choose eligible photos and a caption of up to 4,000 characters.');
      }
      const { publish_id: id } = await post(token, '/v2/post/publish/content/init/', {
        post_info: {
          description: caption, privacy_level: 'SELF_ONLY',
          disable_comment: Boolean(disableComment || creator.comment_disabled),
          auto_add_music: false, brand_content_toggle: false, brand_organic_toggle: Boolean(ownBrand),
          is_aigc: Boolean(aiGenerated)
        },
        source_info: { source: 'PULL_FROM_URL', photo_images: photoUrls, photo_cover_index: 0 },
        post_mode: 'DIRECT_POST', media_type: 'PHOTO'
      }, fetcher);
      if (!id) throw new Error('TikTok did not return a publishing ID.');
      return id;
    },
    status: id => post(token, '/v2/post/publish/status/fetch/', { publish_id: id }, fetcher)
  };
}
