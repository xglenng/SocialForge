import { readMetaAds } from './meta-ad-library.mjs';

const maiaAdvertisers = [
  { id: 'HuTeCXgjiL1nfJdHdAeM', name: 'GlossGenius', website: 'https://glossgenius.com/' },
  { id: '5YasoW82xDp9XZjvhCSz', name: 'Venue Ink', website: 'https://venue.ink/' }
];
const verifiedBrands = new Map([
  ['vagaro.com', 'lrZholyhjLE51OK84b92']
]);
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

function domainOf(website) {
  return new URL(website).hostname.replace(/^www\./, '');
}

async function foreplayData(path, params, apiKey) {
  const url = new URL(path, 'https://public.api.foreplay.co');
  url.search = new URLSearchParams(params);
  const response = await fetch(url, {
    headers: { Authorization: apiKey }, redirect: 'error', signal: AbortSignal.timeout(10000)
  });
  if (response.status === 404 && path.endsWith('getBrandsByDomain')) return [];
  if (!response.ok) throw new Error('HTTP ' + response.status);
  const result = await response.json();
  if (!Array.isArray(result.data)) throw new Error('Unexpected Foreplay response');
  return result.data;
}

async function fetchAds(domain, knownId, apiKey) {
  const ids = knownId ? [knownId] : [...new Set((await foreplayData(
    '/api/brand/getBrandsByDomain', { domain }, apiKey
  )).map(brand => brand.id ?? brand.brand_id).filter(id => typeof id === 'string' && /^[a-z0-9_-]{1,100}$/i.test(id)))];
  if (!ids.length) return { ads: [], status: 'unmatched' };
  const ads = await foreplayData('/api/brand/getAdsByBrandId', {
    brand_ids: ids.join(','), limit: '20', order: 'newest'
  }, apiKey);
  const seen = new Set();
  const previews = ads.flatMap(ad => {
    const original = https(ad.foreplay_url);
    const thumbnailUrl = https(ad.thumbnail) || https(ad.image);
    const videoUrl = https(ad.video);
    if (!original || seen.has(original) || (!thumbnailUrl && !videoUrl)) return [];
    seen.add(original);
    return [{
      url: original, kind: 'Ad', thumbnailUrl, videoUrl,
      metaAdId: /^\d+$/.test(String(ad.ad_id)) ? String(ad.ad_id) : '',
      title: (typeof ad.name === 'string' && ad.name.trim() || '').slice(0, 100),
      date: ad.started_running,
      platforms: (Array.isArray(ad.publisher_platform) ? ad.publisher_platform : [ad.publisher_platform])
        .filter(value => typeof value === 'string' && /^[a-z0-9_-]{1,40}$/i.test(value)),
      impressions: Number.isSafeInteger(ad.impressions) && ad.impressions >= 0 ? ad.impressions : null,
      technique: [ad.display_format, ad.cta_type, ad.description, ad.transcription]
        .filter(value => typeof value === 'string' && value.trim()).join('\n').slice(0, 1800)
    }];
  });
  return { ads: previews, status: previews.length ? 'ready' : 'empty' };
}

function cachedAds(advertiser, apiKey) {
  const domain = domainOf(advertiser.website);
  const cacheKey = advertiser.id ?? domain;
  const now = Date.now();
  const entry = cache.get(cacheKey);
  if (entry?.pending) return entry.pending;
  if (entry?.expires > now) return Promise.resolve(entry.value);
  for (const [key, cached] of cache) if (cached.expires <= now) cache.delete(key);
  const pending = fetchAds(domain, advertiser.id, apiKey).then(value => {
    cache.set(cacheKey, { expires: Date.now() + (value.status === 'ready' ? day : 300_000), value });
    return value;
  }).catch(error => {
    console.warn('Foreplay competitor ads:', domain, error.message);
    const value = { ads: [], status: 'error' };
    cache.set(cacheKey, { expires: Date.now() + 300_000, value });
    return value;
  });
  cache.set(cacheKey, { pending });
  return pending;
}

export async function readForeplayAds(workspace, apiKey, watchlist = {}, competitorName = '', metaToken) {
  const selected = watchlist.competitors ?? [];
  const legacy = workspace === 'maia' ? maiaAdvertisers.filter(advertiser =>
    !selected.some(item => domainOf(item.website) === domainOf(advertiser.website)) &&
    !(watchlist.hiddenAdvertisers ?? []).includes(advertiser.name)
  ) : [];
  const advertisers = [...selected.map(item => ({
    ...item, id: maiaAdvertisers.find(advertiser => domainOf(advertiser.website) === domainOf(item.website))?.id
  })), ...legacy];
  const results = await Promise.all(advertisers.filter(advertiser => !competitorName || advertiser.name === competitorName).map(async ({ name, website, id }) => {
    const requiresImage = /^(?:tinkera?\.ai)$/.test(domainOf(website));
    const brandId = id ?? verifiedBrands.get(domainOf(website));
    const [meta, provider] = await Promise.all([
      readMetaAds(website, metaToken),
      apiKey ? cachedAds({ website, id: brandId }, apiKey) : null
    ]);
    const result = meta?.ads.some(ad => ad.thumbnailUrl) ? meta
      : provider ?? meta ?? { ads: [], status: 'unconfigured' };
    return { name, website, defaultAdvertiser: workspace === 'maia' && Boolean(id), status: result.status, ads: result.ads.filter(ad => !requiresImage || ad.thumbnailUrl).map(ad => ({
      ...ad, requiresImage, visualReference: Boolean(ad.thumbnailUrl && new URL(ad.thumbnailUrl).hostname === 'r2.foreplay.co'), competitor: name, title: ad.title || name + ' ad'
    })) };
  }));
  return {
    advertisers: results.map(({ name, website, defaultAdvertiser, status }) => ({ name, website, defaultAdvertiser, status })),
    ads: results.flatMap(result => result.ads).sort((a, b) => (Date.parse(b.date) || 0) - (Date.parse(a.date) || 0)),
    unavailable: results.some(result => result.status === 'error' || result.status === 'unconfigured')
  };
}
