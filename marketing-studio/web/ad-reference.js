export function isSavedMetaAdImage(ad) {
  try {
    const original = new URL(ad.url);
    const image = new URL(ad.thumbnailUrl);
    return ad.kind === 'Ad' &&
      original.protocol === 'https:' && ['facebook.com', 'www.facebook.com'].includes(original.hostname) &&
      original.pathname === '/ads/library/' && /^\d+$/.test(original.searchParams.get('id') ?? '') &&
      image.protocol === 'https:' && !image.username && !image.password && !image.port &&
      /^scontent(?:\.[a-z0-9-]+)*\.fbcdn\.net$/i.test(image.hostname) && image.pathname.startsWith('/v/');
  } catch {
    return false;
  }
}
