import { readMetaAds } from './meta-ad-library.mjs';

const maiaAdvertisers = [
  { id: 'HuTeCXgjiL1nfJdHdAeM', name: 'GlossGenius', website: 'https://glossgenius.com/' },
  { id: '5YasoW82xDp9XZjvhCSz', name: 'Venue Ink', website: 'https://venue.ink/' }
];
const verifiedBrands = new Map([
  ['vagaro.com', 'lrZholyhjLE51OK84b92'],
  ['vibe.co', 'INTPYMZKr0Iqn463Ow6N']
]);
const cache = new Map();
const discoveryCache = new Map();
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

async function foreplayData(path, params, apiKey, includeMetadata = false) {
  const url = new URL(path, 'https://public.api.foreplay.co');
  url.search = new URLSearchParams(params);
  const response = await fetch(url, {
    headers: { Authorization: apiKey }, redirect: 'error', signal: AbortSignal.timeout(10000)
  });
  if (response.status === 404 && path.endsWith('getBrandsByDomain')) return [];
  if (!response.ok) throw new Error('HTTP ' + response.status);
  const result = await response.json();
  if (!Array.isArray(result.data)) throw new Error('Unexpected Foreplay response');
  return includeMetadata ? result : result.data;
}

function brandDomain(value) {
  if (typeof value !== 'string' || !value) return '';
  try {
    return domainOf(value.includes('://') ? value : 'https://' + value);
  } catch {
    return '';
  }
}

const brandKey = value => String(value ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');

async function fetchAds(domain, knownId, name, apiKey, { media = '', cursor = '' } = {}) {
  let id = knownId;
  if (!id) {
    const domainStem = domain.split('.')[0];
    const names = new Set([brandKey(name), brandKey(domainStem), brandKey(domain)]);
    names.delete('');
    const candidates = await foreplayData('/api/brand/getBrandsByDomain', { domain, limit: '10' }, apiKey);
    const hasOfficialDomain = brand => [brand.url, ...(Array.isArray(brand.websites) ? brand.websites : [])]
      .some(value => brandDomain(value) === domain);
    const validId = brand => typeof brand.id === 'string' && /^[a-z0-9_-]{1,100}$/i.test(brand.id);
    const matchesName = brand => names.has(brandKey(brand.name));
    const exact = brand => validId(brand) && hasOfficialDomain(brand) && matchesName(brand);
    id = candidates.find(exact)?.id;
    if (!id) {
      const lookup = await foreplayData('/api/discovery/brands', {
        query: name, limit: '5', include_empty: 'false'
      }, apiKey).catch(() => []);
      id = lookup.find(exact)?.id ?? candidates.find(brand => validId(brand) &&
        matchesName(brand) && !brandDomain(brand.url))?.id;
    }
  }
  if (!id) return { ads: [], status: 'unmatched' };
  const result = await foreplayData('/api/brand/getAdsByBrandId', {
    brand_ids: id, limit: '20', order: 'newest',
    ...(media ? { display_format: media } : {}), ...(cursor ? { cursor } : {})
  }, apiKey, true);
  const previews = normalizeAds(result.data);
  const next = result.metadata?.cursor;
  return { ads: previews, status: previews.length ? 'ready' : 'empty',
    nextCursor: typeof next === 'string' && next !== cursor ? next : '' };
}

function normalizeAds(ads) {
  const seen = new Set();
  return ads.flatMap(ad => {
    const original = https(ad.foreplay_url);
    const thumbnailUrl = https(ad.thumbnail) || https(ad.image);
    const videoUrl = https(ad.video);
    if (!original || seen.has(original) || (!thumbnailUrl && !videoUrl)) return [];
    const started = new Date(ad.started_running ?? NaN);
    seen.add(original);
    return [{
      url: original, kind: 'Ad', thumbnailUrl, videoUrl,
      brandId: typeof ad.brand_id === 'string' ? ad.brand_id : '',
      metaAdId: /^\d+$/.test(String(ad.ad_id)) ? String(ad.ad_id) : '',
      title: (typeof ad.name === 'string' && ad.name.trim() || '').slice(0, 100),
      date: Number.isFinite(started.getTime()) ? started.toISOString() : '',
      platforms: (Array.isArray(ad.publisher_platform) ? ad.publisher_platform : [ad.publisher_platform])
        .filter(value => typeof value === 'string' && /^[a-z0-9_-]{1,40}$/i.test(value)),
      impressions: Number.isSafeInteger(ad.impressions) && ad.impressions >= 0 ? ad.impressions : null,
      technique: [ad.display_format, ad.cta_type, ad.description, ad.full_transcription, ad.transcription]
        .filter(value => typeof value === 'string' && value.trim()).join('\n').slice(0, 1800)
    }];
  });
}

export function discoverMetaCreatives(apiKey, topic, { video = false, limit = 12 } = {}) {
  if (!apiKey) return [];
  const key = JSON.stringify([topic, video, limit]);
  const cached = discoveryCache.get(key);
  if (cached?.expires > Date.now()) return cached.result;
  const params = new URLSearchParams({
    query: topic, limit: String(limit), ...(video ? { display_format: 'video' } : {}), order: 'most_relevant', live: 'true', languages: 'en',
    start_date: new Date(Date.now() - 90 * day).toISOString().slice(0, 10) + ' 00:00:00'
  });
  params.append('publisher_platform', 'facebook');
  params.append('publisher_platform', 'instagram');
  const result = foreplayData('/api/discovery/ads', params, apiKey).then(ads =>
    normalizeAds(ads).filter(ad => video
      ? ad.videoUrl && new URL(ad.url).hostname === 'app.foreplay.co'
      : ad.thumbnailUrl && new URL(ad.thumbnailUrl).hostname === 'r2.foreplay.co')
      .map(ad => ({ ...ad, visualReference: true, discovered: true, title: ad.title || 'Meta ad' }))
  ).catch(error => {
    console.warn('Foreplay Meta discovery:', topic, error.message);
    return [];
  });
  discoveryCache.set(key, { result, expires: Date.now() + day });
  return result;
}

function cachedAds(advertiser, apiKey, options) {
  const domain = domainOf(advertiser.website);
  const cacheKey = JSON.stringify([advertiser.id ?? domain, options?.media || '', options?.cursor || '']);
  const now = Date.now();
  const entry = cache.get(cacheKey);
  if (entry?.pending) return entry.pending;
  if (entry?.expires > now) return Promise.resolve(entry.value);
  for (const [key, cached] of cache) if (cached.expires <= now) cache.delete(key);
  const pending = fetchAds(domain, advertiser.id, advertiser.name, apiKey, options).then(value => {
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

export async function readForeplayAds(workspace, apiKey, watchlist = {}, competitorName = '', metaToken, options) {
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
      apiKey ? cachedAds({ name, website, id: brandId }, apiKey, options) : null
    ]);
    const result = meta?.ads.some(ad => ad.thumbnailUrl) ? meta
      : provider ?? meta ?? { ads: [], status: 'unconfigured' };
    return { name, website, defaultAdvertiser: workspace === 'maia' && Boolean(id), status: result.status, nextCursor: result.nextCursor, ads: result.ads.filter(ad => !requiresImage || ad.thumbnailUrl).map(ad => ({
      ...ad, requiresImage, visualReference: Boolean(ad.thumbnailUrl && new URL(ad.thumbnailUrl).hostname === 'r2.foreplay.co'), competitor: name, title: ad.title || name + ' ad'
    })) };
  }));
  return {
    advertisers: results.map(({ name, website, defaultAdvertiser, status, nextCursor }) => ({ name, website, defaultAdvertiser, status, nextCursor })),
    ads: results.flatMap(result => result.ads).sort((a, b) => (Date.parse(b.date) || 0) - (Date.parse(a.date) || 0)),
    unavailable: results.some(result => result.status === 'error' || result.status === 'unconfigured')
  };
}
