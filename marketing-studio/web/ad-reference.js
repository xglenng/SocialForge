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
