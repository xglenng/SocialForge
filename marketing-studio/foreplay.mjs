const advertisers = [
  { id: 'HuTeCXgjiL1nfJdHdAeM', name: 'GlossGenius', website: 'https://glossgenius.com/' },
  { id: '5YasoW82xDp9XZjvhCSz', name: 'Venue Ink', website: 'https://venue.ink/' }
];
const cache = new Map();
const day = 86_400_000;

function https(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : '';
  } catch {
    return '';
  }
}

async function fetchAds(advertiser, apiKey) {
  const url = new URL('https://public.api.foreplay.co/api/brand/getAdsByBrandId');
  url.search = new URLSearchParams({ brand_ids: advertiser.id, limit: '6', order: 'newest' });
  const response = await fetch(url, {
    headers: { Authorization: apiKey },
    redirect: 'error',
    signal: AbortSignal.timeout(10000)
  });
  if (!response.ok) throw new Error('Foreplay HTTP ' + response.status);
  const result = await response.json();
  if (!Array.isArray(result.data)) throw new Error('Unexpected Foreplay response');
  return result.data.flatMap(ad => {
    const original = https(ad.foreplay_url);
    const thumbnailUrl = https(ad.thumbnail) || https(ad.image);
    const videoUrl = https(ad.video);
    if (!original || (!thumbnailUrl && !videoUrl)) return [];
    return [{
      url: original, kind: 'Ad', competitor: advertiser.name, thumbnailUrl, videoUrl,
      title: (typeof ad.name === 'string' && ad.name.trim() || advertiser.name + ' ad').slice(0, 100),
      date: ad.started_running,
      technique: [ad.display_format, ad.cta_type, ad.description, ad.transcription]
        .filter(value => typeof value === 'string' && value.trim()).join('\n').slice(0, 1800)
    }];
  });
}

function cachedAds(advertiser, apiKey) {
  const now = Date.now();
  const entry = cache.get(advertiser.id);
  if (entry?.pending) return entry.pending;
  if (entry?.expires > now) return Promise.resolve(entry.value);
  const pending = fetchAds(advertiser, apiKey).then(ads => {
    const value = { ads, unavailable: false };
    cache.set(advertiser.id, { expires: Date.now() + day, value });
    return value;
  }).catch(error => {
    console.warn('Foreplay competitor ads:', advertiser.name, error.message);
    const value = { ads: [], unavailable: true };
    cache.set(advertiser.id, { expires: Date.now() + 300_000, value });
    return value;
  });
  cache.set(advertiser.id, { pending });
  return pending;
}

export async function readForeplayAds(workspace, apiKey) {
  if (workspace !== 'maia' || !apiKey) return { advertisers: [], ads: [], unavailable: false };
  const results = await Promise.all(advertisers.map(advertiser => cachedAds(advertiser, apiKey)));
  return {
    advertisers: advertisers.map(({ name, website }) => ({ name, website })),
    ads: results.flatMap(result => result.ads).sort((a, b) => (Date.parse(b.date) || 0) - (Date.parse(a.date) || 0)),
    unavailable: results.some(result => result.unavailable)
  };
}
