import { createHash } from 'node:crypto';

const pageIds = new Map([
  ['tinkera.ai', '878795501974650'],
  ['tinker.ai', '878795501974650'],
  ['vagaro.com', '162377876093']
]);
const countries = 'GB DE FR IE NL ES IT SE PL AT BE PT FI DK CZ GR RO HU SK SI HR BG CY EE LV LT LU MT'.split(' ');
const cache = new Map();
const topics = {
  booking: ['appointment booking', 'salon booking'],
  social: ['social media scheduling', 'content creation'],
  inspiration: ['small business', 'social media scheduling', 'appointment booking']
};

async function fetchAds(token, search, pageId) {
  const url = new URL('https://graph.facebook.com/v27.0/ads_archive');
  url.search = new URLSearchParams({
    access_token: token,
    ...search,
    ad_reached_countries: JSON.stringify(countries),
    ad_type: 'ALL',
    ad_active_status: 'ALL',
    ad_delivery_date_min: new Date(Date.now() - 90 * 86_400_000).toISOString().slice(0, 10),
    fields: 'id,page_id,page_name,eu_total_reach,ad_delivery_start_time,ad_creative_bodies,ad_creative_link_titles,ad_creative_link_descriptions,publisher_platforms',
    limit: '100'
  });
  const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(10000) });
  if (!response.ok) throw new Error('Meta Ads Archive request failed');
  const result = await response.json();
  if (!Array.isArray(result.data)) throw new Error('Invalid Meta Ads Archive response');
  const ads = new Map();
  for (const ad of result.data) {
    if (!/^\d{1,30}$/.test(ad.id) || (pageId && String(ad.page_id) !== pageId)) continue;
    const copy = [ad.ad_creative_link_titles, ad.ad_creative_bodies, ad.ad_creative_link_descriptions]
      .flatMap(values => Array.isArray(values) ? values.filter(value => typeof value === 'string' && value.trim()) : []);
    if (copy.some(value => /(?:account or page we later disabled|not following our advertising standards|this ad was removed|this ad is no longer available)/i.test(value))) continue;
    ads.set(ad.id, {
      url: 'https://www.facebook.com/ads/library/?id=' + ad.id,
      source: 'Meta Ad Library',
      metaAdId: ad.id,
      kind: 'Ad',
      title: (copy[0] || ad.page_name || 'Meta ad').slice(0, 100),
      advertiser: String(ad.page_name || '').slice(0, 100),
      reach: Number.isSafeInteger(ad.eu_total_reach) && ad.eu_total_reach > 0 ? ad.eu_total_reach : null,
      notes: (typeof ad.ad_creative_bodies?.[0] === 'string' ? ad.ad_creative_bodies[0] : '').slice(0, 300),
      technique: [...new Set(copy)].join('\n').slice(0, 1800),
      date: ad.ad_delivery_start_time,
      platforms: Array.isArray(ad.publisher_platforms) ? ad.publisher_platforms.filter(value => typeof value === 'string') : []
    });
  }
  return { ads: [...ads.values()], status: ads.size ? 'ready' : 'empty' };
}

function cachedAds(query, token, search, pageId) {
  const key = createHash('sha256').update(token).digest('hex') + ':' + query;
  for (const [entry, value] of cache) if (value.expires <= Date.now()) cache.delete(entry);
  const entry = cache.get(key);
  if (entry?.expires > Date.now()) return entry.result;
  const result = fetchAds(token, search, pageId).catch(() => ({ ads: [], status: 'error' })).then(value => {
    cache.set(key, { result: value, expires: Date.now() + (value.status === 'error' ? 5 : 60) * 60_000 });
    return value;
  });
  cache.set(key, { result, expires: Infinity });
  return result;
}

export function readMetaAds(website, token = process.env.META_AD_LIBRARY_ACCESS_TOKEN) {
  const site = new URL(website).hostname.replace(/^www\./, '');
  const pageId = pageIds.get(site);
  if (!token || !pageId) return null;
  return cachedAds('page:' + pageId, token, { search_page_ids: JSON.stringify([pageId]) }, pageId);
}

export async function verifyTinkeraAccess(token) {
  const pageId = pageIds.get('tinkera.ai');
  const { ads } = await fetchAds(token, { search_page_ids: JSON.stringify([pageId]) }, pageId);
  return ads.length;
}

export async function readMetaInspiration(profile, token = process.env.META_AD_LIBRARY_ACCESS_TOKEN, previews = [], discover = () => []) {
  const visualAds = previews.filter(ad => ad.visualReference && ad.platforms.some(platform =>
    /^(facebook|instagram|messenger|audience_network|threads)$/i.test(platform)));
  const context = [profile.name, profile.offer, profile.themes, profile.website].join(' ');
  const relevant = /salon|bookings?|tattoo|appointments?|maia|reception/i.test(context) ? topics.booking
    : /social|content|marketing/i.test(context) ? topics.social : ['small business'];
  const general = 'small business';
  const discoveryTopics = [...new Set([relevant[0], general])];
  const queries = [...new Set([...relevant, ...topics.inspiration])];
  const [metadata, discovered] = await Promise.all([
    Promise.all(queries.map(async term => token ? (await cachedAds(term, token, { search_terms: term })).ads : []))
      .then(groups => new Map(groups.flat().map(ad => [String(ad.metaAdId), ad]))),
    Promise.all(discoveryTopics.map(async term => [term, await discover(term)])).then(results => new Map(results))
  ]);
  function shelf(creatives) {
    const ads = new Map([...visualAds, ...creatives].flatMap(ad => {
      const match = metadata.get(ad.metaAdId);
      if ([ad.title, ad.technique].some(value => /account or page we later disabled|not following our advertising standards|this ad was removed|this ad is no longer available/i.test(value))) return [];
      return [[ad.metaAdId || ad.url, { ...ad, advertiser: match?.advertiser || ad.competitor || '',
        title: match?.title || ad.title, notes: match?.notes || '', reach: match?.reach ?? null, requiresImage: true }]];
    }));
    const advertisers = new Set();
    return [...ads.values()].sort((a, b) => (b.reach ?? 0) - (a.reach ?? 0) ||
      (b.impressions ?? -1) - (a.impressions ?? -1) || (Date.parse(b.date) || 0) - (Date.parse(a.date) || 0))
      .filter(ad => {
        const advertiser = ad.brandId || ad.advertiser || ad.url;
        if (advertisers.has(advertiser)) return false;
        advertisers.add(advertiser);
        return true;
      }).slice(0, 6);
  }
  return { ideas: shelf(discovered.get(relevant[0])), inspiration: shelf([...discovered.get(general), ...discovered.get(relevant[0])]) };
}
