export function isSavedMetaAdImage(ad) {
  try {
    const original = new URL(ad.url);
    const image = new URL(ad.thumbnailUrl);
    return ad.kind === 'Ad' &&
      original.protocol === 'https:' && !original.username && !original.password && !original.port &&
      ['facebook.com', 'www.facebook.com'].includes(original.hostname) &&
      original.pathname === '/ads/library/' && /^\d+$/.test(original.searchParams.get('id') ?? '') &&
      !original.searchParams.has('access_token') &&
      image.protocol === 'https:' && !image.username && !image.password && !image.port &&
      /^scontent(?:-[a-z0-9-]+)?(?:\.[a-z0-9-]+)*\.fbcdn\.net$/i.test(image.hostname) &&
      image.pathname.startsWith('/v/') && !image.searchParams.has('access_token');
  } catch {
    return false;
  }
}

export function metaVideoId(value) {
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password || url.port ||
        !['facebook.com', 'www.facebook.com'].includes(url.hostname)) return '';
    const pathId = url.pathname.match(/^\/(?:[\w.-]+\/)?(?:videos|reel)\/(\d{1,32})\/?$/)?.[1];
    const watchId = /^\/watch\/?$/.test(url.pathname) ? url.searchParams.get('v') : '';
    const id = pathId || watchId;
    return /^\d{1,32}$/.test(id || '') ? id : '';
  } catch {
    return '';
  }
}

export function isMetaAdLibraryLink(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password && !url.port &&
      ['facebook.com', 'www.facebook.com'].includes(url.hostname) &&
      url.pathname === '/ads/library/' && /^\d+$/.test(url.searchParams.get('id') || '') &&
      !url.searchParams.has('access_token');
  } catch {
    return false;
  }
}

export function instagramReelUrl(value) {
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password || url.port ||
        !['instagram.com', 'www.instagram.com'].includes(url.hostname)) return '';
    const shortcode = url.pathname.match(/^\/(?:[\w.]+\/)?reel\/([\w-]{5,32})\/?$/)?.[1];
    return shortcode ? 'https://www.instagram.com/reel/' + shortcode + '/' : '';
  } catch {
    return '';
  }
}

export function relatedVideo(value) {
  const reel = instagramReelUrl(value);
  if (reel) return { url: reel, embedUrl: reel + 'embed/', platform: 'Instagram' };

  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password || url.port) return null;

    let id;
    if (url.hostname === 'youtu.be') id = url.pathname.slice(1).replace(/\/$/, '');
    else if (['youtube.com', 'www.youtube.com', 'm.youtube.com'].includes(url.hostname)) {
      id = url.pathname === '/watch'
        ? url.searchParams.get('v')
        : url.pathname.match(/^\/shorts\/([\w-]{11})\/?$/)?.[1];
    }
    if (!id || !/^[\w-]{11}$/.test(id)) return null;
    return {
      url: 'https://www.youtube.com/watch?v=' + id,
      embedUrl: 'https://www.youtube.com/embed/' + id + '?playsinline=1',
      platform: 'YouTube'
    };
  } catch {
    return null;
  }
}
