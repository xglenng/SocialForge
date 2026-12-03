import { searchDirectory } from './competitor-directory.js';

const el = id => document.getElementById(id);
const searchDialog = el('competitor-search-dialog');
const searchInput = el('competitor-query');

function setStatus(message) {
  el(searchDialog.open ? 'competitor-search-status' : 'research-status').textContent = message;
}

function openSearch(focusInput = true) {
  if (searchDialog.open) return;
  el('competitor-search-status').textContent = '';
  searchDialog.showModal();
  if (focusInput !== false) searchInput.focus();
}
const addReference = el('add-reference');
let selectedName = '';
let state;
let suggestions = [];
let busy = false;
let discovering = false;
let adapting = false;
let adReference;
let foreplay = { advertisers: [], ads: [], unavailable: false };

function element(tag, value, className) {
  const node = document.createElement(tag);
  if (value) node.textContent = value;
  if (className) node.className = className;
  return node;
}

function brandIcon(website, symbol = '◇') {
  const badge = element('span', symbol, 'research-avatar');
  badge.setAttribute('aria-hidden', 'true');
  if (!website) return badge;

  const url = new URL(website);
  if (url.protocol !== 'https:' || url.port || !/\.[a-z]{2,}$/i.test(url.hostname)
      || /\.(localhost|local|internal|test|example|invalid)$/i.test(url.hostname)) return badge;
  const image = element('img');
  image.alt = '';
  image.decoding = 'async';
  image.referrerPolicy = 'no-referrer';
  image.hidden = true;
  image.addEventListener('load', () => {
    badge.textContent = '';
    image.hidden = false;
    badge.append(image);
  }, { once: true });
  image.addEventListener('error', () => {
    image.src = new URL('/apple-touch-icon.png', url.origin).href;
  }, { once: true });
  badge.append(image);
  const officialIcon = url.hostname.replace(/^www\./, '') === 'glossgenius.com'
    ? 'https://cdn.prod.website-files.com/6292053974c40677f3ec8971/6931ecc523961c04e423951f_Webclip.jpg'
    : '';
  image.src = officialIcon || new URL('/favicon.ico', url.origin).href;
  return badge;
}

function link(label, url) {
  const node = element('a', label);
  node.href = url;
  node.target = '_blank';
  node.rel = 'noopener noreferrer';
  return node;
}

function button(label, action, disabled = false) {
  const node = element('button', label, 'secondary');
  node.type = 'button';
  node.disabled = disabled;
  node.addEventListener('click', () => void run(action));
  return node;
}

async function request(method = 'GET', body, query = '', path = '/api/competitors') {
  const response = await fetch(path + query, {
    method, cache: 'no-store',
    ...(body ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {})
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.error ?? 'Could not open competitor research.');
    error.status = response.status;
    throw error;
  }
  return data;
}

function watchlistKey() {
  return JSON.stringify([state.data.competitors.map(({ name, website }) => [name, website]), state.data.hiddenAdvertisers]);
}

async function save(next) {
  const previous = watchlistKey();
  const update = () => request('POST', {
    ...state.data,
    ...(typeof next === 'function' ? next(state.data) : next),
    action: 'save', version: state.version
  });
  try {
    Object.assign(state, await update());
  } catch (error) {
    if (error.status !== 409) throw error;
    Object.assign(state, await request());
    if (typeof next !== 'function') throw new Error('Watchlist refreshed. Try your change again.');
    Object.assign(state, await update());
  }
  setStatus('Research saved.');
  if (watchlistKey() !== previous) void refreshForeplay();
}

function sameCompetitor(first, second) {
  return first.name.toLowerCase() === second.name.toLowerCase() ||
    new URL(first.website).hostname.replace(/^www\./, '') === new URL(second.website).hostname.replace(/^www\./, '');
}

async function run(action) {
  if (!state || busy) return;
  busy = true;
  render();
  try { await action(); }
  catch (error) { setStatus(error.message); }
  finally { busy = false; render(); }
}

function referenceMedia(item) {
  const source = new URL(item.url);
  return {
    videoUrl: item.videoUrl || (/\.(mp4|webm)$/i.test(source.pathname) ? source.href : ''),
    thumbnailUrl: (item.referenceId ? '/api/media/' + encodeURIComponent(item.referenceId) : item.thumbnailUrl) || (/\.(avif|gif|jpe?g|png|webp)$/i.test(source.pathname) ? source.href : '')
  };
}

const publisherNames = {
  facebook: 'Facebook', instagram: 'Instagram', tiktok: 'TikTok', youtube: 'YouTube',
  pinterest: 'Pinterest', messenger: 'Messenger', audience_network: 'Audience Network',
  threads: 'Threads', linkedin: 'LinkedIn'
};

function referenceSources(item) {
  const platforms = (item.platforms ?? []).map(platform => {
    const key = platform.toLowerCase().replace(/[- ]/g, '_');
    return Object.hasOwn(publisherNames, key) ? publisherNames[key] : platform.replace(/[_-]/g, ' ');
  });
  if (item.source || platforms.length) return [...new Set([item.source, ...platforms].filter(Boolean))];
  const host = new URL(item.url).hostname.replace(/^www\./, '');
  const publisher = Object.entries(publisherNames).find(([key]) =>
    host === key + '.com' || host.endsWith('.' + key + '.com'));
  return [publisher?.[1] ?? (host === 'app.foreplay.co' ? 'Foreplay' : host)];
}

function referenceDate(item) {
  const date = item.date;
  if (typeof date === 'number' || (typeof date === 'string' && /^\d+$/.test(date))) {
    const number = Number(date);
    return number < 1e12 ? number * 1000 : number;
  }
  return Date.parse(date) || 0;
}

function referencePreview(item) {
  const { videoUrl, thumbnailUrl } = referenceMedia(item);
  const preview = element('div', '', 'research-preview');
  const fallback = element('span', item.source === 'Meta Ad Library' ? 'View creative on Meta' : 'Preview unavailable', 'research-preview-fallback');
  fallback.hidden = Boolean(thumbnailUrl || videoUrl);
  preview.append(fallback);

  if (thumbnailUrl) {
    const image = element('img');
    image.alt = item.title;
    image.loading = 'lazy';
    image.referrerPolicy = 'no-referrer';
    image.addEventListener('error', () => { image.remove(); fallback.hidden = false; });
    image.src = thumbnailUrl;
    preview.append(image);
  }

  if (videoUrl) {
    const video = element('video');
    video.muted = true;
    video.playsInline = true;
    video.loop = true;
    video.preload = thumbnailUrl ? 'none' : 'metadata';
    if (thumbnailUrl) video.poster = thumbnailUrl;
    video.src = videoUrl;
    const toggle = element('button', 'Play preview', 'research-play');
    toggle.type = 'button';
    toggle.addEventListener('click', () => {
      if (video.paused) play();
      else video.pause();
    });
    const play = () => {
      document.querySelectorAll('.research-preview video').forEach(other => {
        if (other !== video) other.pause();
      });
      video.play().catch(() => {});
    };
    video.addEventListener('play', () => { toggle.textContent = 'Pause preview'; });
    video.addEventListener('pause', () => { toggle.textContent = 'Play preview'; });
    video.addEventListener('error', () => { video.remove(); toggle.remove(); fallback.hidden = Boolean(preview.querySelector('img')); });
    preview.addEventListener('pointerenter', event => {
      if (event.pointerType === 'mouse' && !matchMedia('(prefers-reduced-motion: reduce)').matches) play();
    });
    preview.addEventListener('pointerleave', event => {
      if (event.pointerType === 'mouse') video.pause();
    });
    preview.append(video, toggle);
  }
  return preview;
}

function visibleAdvertisers() {
  return foreplay.advertisers.filter(item => !(state.data.hiddenAdvertisers ?? []).includes(item.name));
}

async function removeCompetitor(item) {
  const { competitors, references, hiddenAdvertisers = [] } = state.data;
  const linked = foreplay.advertisers.find(advertiser => advertiser.defaultAdvertiser && advertiser.name === item.name);
  await save({
    competitors: competitors.filter(other => other.name !== item.name),
    references,
    hiddenAdvertisers: linked ? [...new Set([...hiddenAdvertisers, linked.name])] : hiddenAdvertisers
  });
  setStatus('Removed ' + item.name + '.');
}

function render() {
  const { competitors, references } = state.data;
  el('discover').disabled = busy || discovering || !state.ai;
  el('discover').textContent = discovering ? 'Searching…' : 'Search competitors';
  el('dialog-discover').disabled = el('discover').disabled;
  el('dialog-discover').textContent = el('discover').textContent;
  el('competitor-search-button').disabled = searchInput.value.trim().length < 2;
  el('watchlist-count').textContent = competitors.length + ' of 5';
  addReference.querySelector('button').disabled = busy || references.length >= 30;
  const renderOptions = (select, first, names) => {
    const selected = select.value;
    select.replaceChildren(new Option(first, ''), ...names.map(name => new Option(name, name)));
    if (names.includes(selected)) select.value = selected;
  };
  const names = competitors.map(item => item.name);
  renderOptions(addReference.elements.competitor, 'Unassigned', names);
  const filters = [...competitors, ...visibleAdvertisers().filter(item => !names.includes(item.name))];
  if (!filters.some(item => item.name === selectedName)) selectedName = '';

  function tile(label, icon, selected, action) {
    const item = element('button', '', 'research-tile');
    item.type = 'button';
    if (selected !== null) item.setAttribute('aria-pressed', String(selected));
    item.append(icon, element('span', label));
    item.addEventListener('click', action);
    return item;
  }
  const select = name => { selectedName = name; render(); };
  el('watchlist').replaceChildren(
    tile('All', brandIcon(null, '▦'), !selectedName, () => select('')),
    ...filters.map(item => {
      const wrapper = element('div', '', 'research-tile-wrapper');
      const remove = button('×', () => removeCompetitor(item), busy);
      remove.className = 'research-tile-remove';
      remove.setAttribute('aria-label', 'Remove ' + item.name);
      remove.title = 'Remove ' + item.name;
      wrapper.append(tile(item.name, brandIcon(item.website), selectedName === item.name, () => select(item.name)), remove);
      return wrapper;
    }),
    tile('Add', brandIcon(null, '+'), null, () => openSearch())
  );
  renderDialogWatchlist();
  const selected = competitors.find(item => item.name === selectedName);
  const details = el('competitor-details');
  details.hidden = !selected;
  details.replaceChildren();
  if (selected) {
    const adLibrary = new URL('https://www.facebook.com/ads/library/');
    adLibrary.search = new URLSearchParams({ active_status: 'active', ad_type: 'all', country: 'ALL', q: selected.name });
    const identity = element('div', '', 'research-identity');
    identity.append(brandIcon(selected.website), element('h3', selected.name));
    details.append(identity, element('p', selected.reason, 'date'),
      link('Website', selected.website), link('Search Meta ads', adLibrary.href),
      button('Remove ' + selected.name, () => removeCompetitor(selected), busy));
  }

  renderSuggestions(competitors);
  const savedUrls = new Set(references.map(item => item.url));
  const visibleNames = new Set(filters.map(item => item.name));
  const visible = [...foreplay.ads.filter(item => visibleNames.has(item.competitor) && !savedUrls.has(item.url)), ...references.toReversed()]
    .filter(item => !selectedName || item.competitor === selectedName);
  renderFilteredReferences(visible, competitors, references);
  const availability = foreplay.advertisers.find(advertiser => advertiser.name === selectedName)?.status;
  el('foreplay-status').textContent = foreplayLoading ? 'Loading competitor ads…'
    : availability === 'unmatched' ? 'Foreplay has no advertiser match for this website.'
    : availability === 'empty' ? 'Foreplay returned no ads with previews for this competitor.'
    : foreplay.unavailable ? 'Some Foreplay ads are temporarily unavailable.' : '';
}

function renderSuggestions(competitors) {
  el('suggestions-section').hidden = !suggestions.length;
  el('suggestions').replaceChildren(...suggestions.map(item => {
    const card = element('article', '', 'research-result');
    const saved = competitors.find(competitor => sameCompetitor(competitor, item));
    const summary = element('div', '', 'research-result-copy');
    summary.append(element('h3', item.name), element('p', item.reason, 'date'), link(new URL(item.website).hostname, item.website));
    const imported = foreplay.advertisers.find(advertiser => new URL(advertiser.website).hostname === new URL(item.website).hostname);
    const hidden = state.data.hiddenAdvertisers ?? [];
    const listed = saved || (imported && !hidden.includes(imported.name) ? imported : null);
    const saveButton = button(listed ? 'Remove competitor' : 'Save competitor', async () => {
      if (listed) await removeCompetitor(listed);
      else if (imported) await save({ hiddenAdvertisers: hidden.filter(name => name !== imported.name) });
      else await save(({ competitors: latest }) => {
        if (latest.some(competitor => sameCompetitor(competitor, item))) return {};
        if (latest.length >= 5) throw new Error('Your watchlist is full. Remove a competitor to free a slot.');
        return { competitors: [...latest, item] };
      });
    }, busy || (!listed && !imported && competitors.length >= 5));
    if (!listed) saveButton.className = 'primary';
    card.append(brandIcon(item.website), summary, saveButton);
    return card;
  }));
}

function renderFilteredReferences(items, competitors, references) {
  const sort = el('research-sort');
  const media = el('research-media-filter');
  const source = el('research-source-filter');
  const selectedSource = source.value;
  const sources = [...new Set(items.flatMap(referenceSources))].sort((a, b) => a.localeCompare(b));
  source.replaceChildren(new Option('All sources', ''), ...sources.map(name => new Option(name, name)));
  if (sources.includes(selectedSource)) source.value = selectedSource;
  const filtered = items.filter(item => {
    const { videoUrl, thumbnailUrl } = referenceMedia(item);
    const type = videoUrl ? 'video' : thumbnailUrl ? 'image' : '';
    return (!media.value || media.value === type) && (!source.value || referenceSources(item).includes(source.value));
  });
  const hasImpressions = filtered.some(item => Number.isSafeInteger(item.impressions) && item.impressions >= 0);
  sort.options[1].disabled = !hasImpressions;
  el('research-sort-note').hidden = hasImpressions || filtered.length === 0;
  if (!hasImpressions && sort.value === 'impressions') sort.value = 'recent';
  filtered.sort((a, b) => (sort.value === 'impressions' ? (b.impressions ?? -1) - (a.impressions ?? -1) : 0)
    || referenceDate(b) - referenceDate(a));
  renderReferences(filtered, competitors, references, Boolean(media.value || source.value));
}

for (const id of ['research-sort', 'research-media-filter', 'research-source-filter']) {
  el(id).addEventListener('change', () => render());
}

function renderReferences(visible, competitors, references, filtered) {
  const missing = visible.filter(item => item.source === 'Meta Ad Library' && !referenceMedia(item).thumbnailUrl);
  const unpreviewable = el('meta-unavailable');
  unpreviewable.hidden = !missing.length;
  el('meta-unavailable-list').replaceChildren(...missing.map(item => {
    const row = element('li');
    row.append(link(item.title, item.url), ' ', button('Attach reference image', () => openAdCreator(item, false), busy || !state.ai));
    return row;
  }));
  visible = visible.filter(item => !missing.includes(item));
  el('references').replaceChildren(...visible.map(item => {
    const card = element('article', '', 'competitor-card research-creative');
    const saved = references.includes(item);
    const preview = referencePreview(item);
    const content = element('div', '', 'research-creative-content');
    const identity = element('div', '', 'research-identity');
    const advertiser = [...competitors, ...foreplay.advertisers].find(source => source.name === item.competitor);
    identity.append(brandIcon(advertiser?.website), element('strong', item.competitor || item.kind));
    content.append(identity, element('p', referenceSources(item).join(' · '), 'date'));
    if (item.title.trim().toLowerCase() !== item.competitor?.trim().toLowerCase()) {
      content.append(element('h3', item.title));
    }
    if (item.notes) content.append(element('p', item.notes));

    const original = link('Open original', item.url);
    original.className = 'research-original';
    const externalIcon = element('span', '↗');
    externalIcon.setAttribute('aria-hidden', 'true');
    original.append(externalIcon);
    const adapt = element('button', 'Create a similar ad', 'research-adapt');
    adapt.type = 'button';
    adapt.disabled = adapting || !state.ai || (saved && !item.notes && item.source !== 'Meta Ad Library');
    adapt.addEventListener('click', () => openAdCreator(item, saved));
    const actions = element('div', '', 'research-creative-actions');
    actions.append(adapt, original);
    content.append(actions);
    card.append(preview, content);
    if (!saved) return card;
    card.append(button('Remove reference', () => save({ competitors, references: references.filter(other => other !== item) }), busy));
    return card;
  }));
  if (!visible.length) {
    const message = missing.length ? 'No ads with thumbnails. Open Meta ads without thumbnails to attach a reference image.' : filtered ? 'No ads or saved posts match these filters.' : selectedName
      ? 'No imported ads or saved posts for ' + selectedName + ' yet.'
      : 'Save a post or ad to see it here.';
    el('references').append(element('p', message, 'date'));
  }
}

function renderDialogWatchlist() {
  const query = searchInput.value.trim().toLowerCase();
  const { competitors } = state.data;
  const all = [...competitors, ...visibleAdvertisers().filter(item => !competitors.some(saved => saved.name === item.name))];
  const matches = all.filter(item =>
    item.name.toLowerCase().includes(query) || new URL(item.website).hostname.includes(query));
  const rows = matches.map(item => {
    const row = element('div', '', 'research-watchlist-row');
    const open = element('button', '', 'research-dialog-row');
    open.type = 'button';
    open.append(brandIcon(item.website), element('span', item.name));
    open.addEventListener('click', () => {
      selectedName = item.name;
      searchDialog.close();
      render();
      (el('competitor-details').hidden ? el('references') : el('competitor-details')).focus();
    });
    const remove = button('Remove', () => removeCompetitor(item), busy);
    remove.className = 'research-watchlist-remove';
    remove.setAttribute('aria-label', 'Remove ' + item.name);
    row.append(open, remove);
    return row;
  });
  el('dialog-watchlist').replaceChildren(...rows);
}

function autocomplete() {
  if (!state) return;
  renderDialogWatchlist();
  const query = searchInput.value.trim();
  el('competitor-search-button').disabled = query.length < 2;
  suggestions = searchDirectory(query);
  const { competitors } = state.data;
  renderSuggestions(competitors);
  setStatus(!suggestions.length && searchInput.value.trim().length >= 2 ? 'No directory matches. Try the business’s website domain.' : '');
}

searchInput.addEventListener('input', autocomplete);
searchDialog.addEventListener('close', () => {
  if (searchDialog.contains(document.activeElement) || document.activeElement === document.body) {
    el('watchlist').lastElementChild?.focus();
  }
});
el('dialog-discover').addEventListener('click', () => el('discover').click());
el('discover').addEventListener('click', async () => {
  if (!state?.ai || discovering || busy) return;
  discovering = true;
  openSearch(false);
  const progress = el('competitor-discovery-progress');
  progress.hidden = false;
  searchInput.value = '';
  autocomplete();
  render();
  try {
    const result = await request('POST', { action: 'discover' });
    if (!searchInput.value.trim()) {
      suggestions = result.suggestions;
      setStatus(suggestions.length ? '' : 'No similar businesses found. Try searching by business name or website.');
    }
  } catch (error) {
    setStatus(error.message);
  } finally {
    discovering = false;
    progress.hidden = true;
    render();
  }
});
el('search-competitors').addEventListener('submit', event => {
  event.preventDefault();
  autocomplete();
  if (!suggestions.length) return;
  searchInput.blur();
  el('suggestions-heading').scrollIntoView({ block: 'nearest' });
  el('suggestions-heading').focus({ preventScroll: true });
});
function bind(form, key) {
  form.addEventListener('submit', event => {
    event.preventDefault();
    const item = Object.fromEntries(new FormData(form));
    void run(async () => {
      await save({ ...state.data, [key]: [...state.data[key], item] });
      form.reset();
    });
  });
}
bind(addReference, 'references');
const adDialog = el('adaptation');
const adForm = el('adapt-form');

async function openAdCreator(item, saved, source) {
  if (adapting) return;
  adReference = { item, saved, source };
  adForm.reset();
  el('adapt-source').textContent = item.title;
  const needsImage = item.source === 'Meta Ad Library';
  const chooser = el('adapt-reference-image');
  el('adapt-reference-field').hidden = !needsImage;
  chooser.required = needsImage;
  el('adapt-save-thumbnail').hidden = !needsImage || source === 'inspiration';
  chooser.replaceChildren(new Option('Choose an image', ''));
  el('adapt-preview').replaceChildren(...(needsImage && !item.referenceId ? [] : [referencePreview(item)]));
  el('adapt-status').textContent = '';
  el('adapt-generate').textContent = 'Generate 1 image · ' + (state.cost + 5) + ' credits';
  el('adapt-generate').disabled = needsImage;
  el('adapt-save-thumbnail').disabled = true;
  document.querySelectorAll('#references video').forEach(video => video.pause());
  adDialog.showModal();
  if (!needsImage) return;
  try {
    const { items } = await request('GET', undefined, '', '/api/media');
    if (adReference?.item !== item || !adDialog.open) return;
    chooser.append(...items.filter(asset => asset.type === 'image/jpeg').map(asset => new Option(asset.name, asset.id)));
    chooser.value = item.referenceId || '';
    updateAdReferencePreview();
    if (chooser.options.length === 1) el('adapt-status').textContent = 'Upload the ad image to the Media Library, then select it here.';
  } catch (error) {
    el('adapt-status').textContent = error.message;
  }
}

function updateAdReferencePreview() {
  const referenceId = el('adapt-reference-image').value;
  el('adapt-preview').replaceChildren(...(referenceId ? [referencePreview({ ...adReference.item, referenceId })] : []));
  el('adapt-generate').disabled = !referenceId;
  el('adapt-save-thumbnail').disabled = !referenceId || referenceId === adReference.item.referenceId;
}

el('adapt-reference-image').addEventListener('change', updateAdReferencePreview);

adDialog.addEventListener('close', () => {
  el('adapt-preview').querySelector('video')?.pause();
});

adForm.addEventListener('submit', async event => {
  if (event.submitter?.formMethod === 'dialog') return;
  event.preventDefault();
  if (adapting || !adReference) return;
  const { item, saved, source } = adReference;
  try {
    adapting = true;
    el('adapt-generate').disabled = true;
    el('adapt-save-thumbnail').disabled = true;
    const isMeta = item.source === 'Meta Ad Library';
    const referenceId = adForm.elements.referenceId.value;
    if (isMeta && !referenceId) throw new Error('Choose a reference image first.');
    if (isMeta && source !== 'inspiration' && item.referenceId !== referenceId) {
      const reference = { ...item, referenceId };
      await save(data => ({ references: [...data.references.filter(ad => ad.url !== item.url), reference] }));
    }
    if (event.submitter?.id === 'adapt-save-thumbnail') {
      adapting = false;
      adDialog.close();
      return;
    }
    sessionStorage.setItem('socialforge-similar-image', JSON.stringify({
      reference: saved && !isMeta ? { action: 'adapt', reference: item } : { action: 'adapt-ad', url: item.url, source, referenceId },
      direction: adForm.elements.direction.value.trim()
    }));
    location.assign('/?library=media');
  } catch (error) {
    el('adapt-status').textContent = error.message;
    adapting = false;
    if (adReference.item.source === 'Meta Ad Library') updateAdReferencePreview();
    else el('adapt-generate').disabled = false;
  }
});

let foreplayRequest = 0;
let foreplayLoading = false;
async function refreshForeplay() {
  const current = ++foreplayRequest;
  foreplay = { advertisers: [], ads: [], unavailable: false };
  foreplayLoading = true;
  render();
  try {
    const feed = await request('GET', undefined, '?feed=foreplay');
    if (current === foreplayRequest) foreplay = feed;
  } catch {
    if (current === foreplayRequest) foreplay.unavailable = true;
  } finally {
    if (current === foreplayRequest) {
      foreplayLoading = false;
      render();
    }
  }
}

request().then(async data => {
  state = data;
  void refreshForeplay();
  const referenceUrl = new URLSearchParams(location.search).get('reference');
  if (!referenceUrl || !state.ai) return;
  const { ideas, inspiration } = await request('GET', undefined, '?feed=inspiration');
  const reference = [...ideas, ...inspiration].find(ad => ad.url === referenceUrl);
  if (reference) openAdCreator(reference, false, 'inspiration');
  else setStatus('This Meta ad is no longer in the inspiration feed.');
}).catch(error => { setStatus(error.message); });
