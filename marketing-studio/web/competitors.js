import { isSavedMetaAdImage, isMetaAdLibraryLink, metaVideoId, relatedVideo } from './reference-preview.js?v=related-youtube';
import { searchDirectory } from './competitor-directory.js?v=zeely-mako';
import { parseVideoCaptions } from './video-captions.js';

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

function allCompetitorsIcon() {
  const badge = brandIcon(null, '');
  badge.innerHTML = `<svg width="24" height="24" viewBox="0 0 24 24" fill="none"
    stroke="currentColor" stroke-width="1.7" aria-hidden="true" focusable="false">
    <rect x="3" y="3" width="7" height="7" rx="1.5"/>
    <rect x="14" y="3" width="7" height="7" rx="1.5"/>
    <rect x="3" y="14" width="7" height="7" rx="1.5"/>
    <rect x="14" y="14" width="7" height="7" rx="1.5"/>
  </svg>`;
  return badge;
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
    videoUrl: item.videoMediaId ? '/api/media/' + encodeURIComponent(item.videoMediaId) : item.videoUrl || (/\.(mp4|webm)$/i.test(source.pathname) ? source.href : ''),
    thumbnailUrl: item.previewMediaId ? '/api/media/' + encodeURIComponent(item.previewMediaId) : item.thumbnailUrl || (item.videoMediaId ? '/api/media/' + encodeURIComponent(item.videoMediaId) + '?poster=1' : '') || (/\.(avif|gif|jpe?g|png|webp)$/i.test(source.pathname) ? source.href : '')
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

function referencePreview(item, { allowSound = false } = {}) {
  const { videoUrl, thumbnailUrl } = referenceMedia(item);
  const preview = element('div', '', 'research-preview');
  const fallback = element('span', 'Preview unavailable', 'research-preview-fallback');
  fallback.hidden = Boolean(thumbnailUrl);
  if (videoUrl && !thumbnailUrl) fallback.textContent = 'Video preview';
  preview.append(fallback);

  if (thumbnailUrl) {
    const image = element('img');
    image.alt = / · Meta (?:video thumbnail|Ad Library image)(?: · \d+)?$/i.test(item.title)
      ? (item.competitor || 'Competitor') + ' ad' : item.title;
    image.loading = item.previewMediaId || item.videoMediaId ? 'eager' : 'lazy';
    image.referrerPolicy = 'no-referrer';
    image.addEventListener('error', () => { image.remove(); fallback.hidden = false; });
    image.src = thumbnailUrl;
    preview.append(image);
  }

  if (videoUrl) {
    const video = element('video');
    video.muted = !allowSound;
    video.playsInline = true;
    video.loop = true;
    video.preload = 'none';
    video.hidden = true;
    if (thumbnailUrl) video.poster = thumbnailUrl;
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
      if (!video.hasAttribute('src')) video.src = videoUrl;
      video.play().catch(() => {});
    };
    video.addEventListener('play', () => {
      video.hidden = false;
      toggle.textContent = 'Pause preview';
    });
    video.addEventListener('pause', () => {
      video.hidden = !allowSound;
      toggle.textContent = 'Play preview';
    });
    const sound = allowSound ? element('button', 'Mute', 'research-play research-sound') : null;
    if (sound) {
      sound.type = 'button';
      sound.addEventListener('click', () => { video.muted = !video.muted; });
      video.addEventListener('volumechange', () => {
        sound.textContent = video.muted ? 'Unmute' : 'Mute';
      });
    }
    video.addEventListener('error', () => {
      video.remove();
      toggle.remove();
      sound?.remove();
      fallback.hidden = Boolean(preview.querySelector('img'));
    });
    preview.append(video, toggle);
    if (sound) preview.append(sound);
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
  el('discover').textContent = discovering ? 'Searching…' : 'Find current competitors';
  updateSearchButton();
  el('watchlist-count').textContent = competitors.length + ' of 5';
  addReference.querySelector('button').disabled = busy || references.length >= 75;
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
  el('watchlist').replaceChildren(
    tile('All', allCompetitorsIcon(), !selectedName, () => selectCompetitor('')),
    ...filters.map(item => {
      const wrapper = element('div', '', 'research-tile-wrapper');
      const remove = button('×', () => removeCompetitor(item), busy);
      remove.className = 'research-tile-remove';
      remove.setAttribute('aria-label', 'Remove ' + item.name);
      remove.title = 'Remove ' + item.name;
      wrapper.append(tile(item.name, brandIcon(item.website), selectedName === item.name, () => selectCompetitor(item.name)), remove);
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
    const identity = element('div', '', 'research-identity');
    identity.append(brandIcon(selected.website), element('h3', selected.name));
    const libraries = foreplay.advertisers.find(item => item.name === selected.name)?.publicAdLibraries ?? [];
    details.append(identity, element('p', selected.reason, 'date'),
      ...(!isMetaLink(selected.website) ? [link('Website', selected.website)] : []),
      ...libraries.map(page => link('Meta Ad Library · ' + page.name, page.url)),
      button('Remove ' + selected.name, () => removeCompetitor(selected), busy));
  }

  renderSuggestions(competitors);
  const savedUrls = new Set(references.map(item => item.url));
  const visibleNames = new Set(filters.map(item => item.name));
  const visible = [...foreplay.ads.filter(item => visibleNames.has(item.competitor) && !savedUrls.has(item.url)), ...references.toReversed()]
    .filter(item => !selectedName || item.competitor === selectedName);
  renderFilteredReferences(visible, competitors, references);
  const advertiser = foreplay.advertisers.find(item => item.name === selectedName);
  const importer = el('import-foreplay-ads');
  importer.hidden = !selectedName;
  importer.disabled = foreplayLoading || importingPreviews;
  const availability = advertiser?.status;
  el('foreplay-status').textContent = foreplayLoading ? (selectedName ? 'Searching ads for ' + selectedName + '…' : 'Loading competitor ads…')
    : availability === 'error' || availability === 'unconfigured' || (!selectedName && foreplay.unavailable)
      ? 'Some competitor ads are temporarily unavailable.' : '';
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
  el(id).addEventListener('change', render);
}

function isMetaLink(value) {
  return /(^|\.)(facebook\.com|fb\.com|fb\.me|instagram\.com|threads\.(?:net|com)|meta\.com|fbcdn\.net)$/.test(new URL(value).hostname);
}

function isTinkera(item, competitors) {
  const advertiser = competitors.find(source => source.name === item.competitor);
  return /^(tinkera?|tinkera?\.ai)$/i.test(item.competitor || '') ||
    Boolean(advertiser && /^(?:www\.)?tinkera?\.ai$/.test(new URL(advertiser.website).hostname));
}

function relatedVideoControls(item) {
  const details = element('details', '', 'research-related-reel');
  const video = relatedVideo(item.relatedVideoUrl ?? item.relatedReel);
  details.append(element('summary', video ? 'Related video · Different cut' : 'Add related video'));
  if (video) {
    const player = element('div', '', 'research-meta-player research-instagram-player');
    const play = element('button', 'Load ' + video.platform + ' player', 'secondary');
    play.type = 'button';
    play.addEventListener('click', () => {
      const iframe = element('iframe');
      iframe.src = video.embedUrl;
      iframe.title = 'Related ' + video.platform + ' video for ' + item.title;
      iframe.allow = 'fullscreen; encrypted-media; picture-in-picture';
      iframe.allowFullscreen = true;
      player.replaceChildren(iframe);
    });
    player.append(play);
    details.addEventListener('toggle', () => {
      if (!details.open) player.replaceChildren(play);
    });
    details.append(player, link('Watch on ' + video.platform, video.url));
  }

  const form = element('form', '', 'form-stack');
  const label = element('label', 'Related video URL');
  const input = element('input');
  input.type = 'url';
  input.maxLength = 700;
  input.value = video?.url || '';
  label.append(input);
  const submit = element('button', 'Save related video', 'secondary');
  submit.type = 'submit';
  submit.disabled = busy;
  form.append(label, submit);
  form.addEventListener('submit', event => {
    event.preventDefault();
    const url = relatedVideo(input.value.trim())?.url;
    if (input.value.trim() && !url) {
      input.setCustomValidity('Enter a public Instagram reel or YouTube video URL.');
      input.reportValidity();
      return;
    }
    void run(() => save(data => {
      if (!data.references.some(reference => reference.url === item.url)) {
        throw new Error('This reference is no longer saved.');
      }
      return { references: data.references.map(reference => reference.url === item.url
        ? { ...reference, relatedVideoUrl: url || '' } : reference) };
    }));
  });
  input.addEventListener('input', () => input.setCustomValidity(''));
  details.append(form);
  return details;
}

function renderReferences(visible, competitors, references, filtered) {
  el('references').replaceChildren(...visible.map(item => {
    const card = element('article', '', 'competitor-card research-creative');
    const saved = references.includes(item);
    const preview = referencePreview(item);
    const content = element('div', '', 'research-creative-content');
    const identity = element('div', '', 'research-identity');
    const advertiser = [...competitors, ...foreplay.advertisers].find(source => source.name === item.competitor);
    identity.append(brandIcon(advertiser?.website), element('strong', item.competitor || item.kind));
    content.append(identity, element('p', referenceSources(item).join(' · '), 'date'));
    const generatedThumbnailTitle = saved && isSavedMetaAdImage(item) &&
      / · Meta (?:video thumbnail|Ad Library image)(?: · \d+)?$/i.test(item.title);
    if (!generatedThumbnailTitle && item.title.trim().toLowerCase() !== item.competitor?.trim().toLowerCase()) {
      content.append(element('h3', item.title));
    }
    if (item.notes) content.append(element('p', item.notes));

    const adapt = element('button', 'Create a similar ad', 'research-adapt');
    adapt.type = 'button';
    const savedMetaImage = saved && isSavedMetaAdImage(item);
    if (savedMetaImage && !item.previewMediaId) {
      content.append(button('Import from Meta', async () => {
        try {
          Object.assign(state, await request('POST', { action: 'import-meta-preview', url: item.url }));
          setStatus('Meta preview saved to this workspace.');
          render();
        } catch (error) { setStatus(error.message); }
      }, busy));
    }
    adapt.disabled = adapting || !state.ai || (saved && !item.notes && !savedMetaImage);
    adapt.addEventListener('click', () => openAdCreator(item, saved));
    const actions = element('div', '', 'research-creative-actions');
    const requiresImage = item.source === 'Meta Ad Library' || isTinkera(item, competitors);
    if (!requiresImage && !savedMetaImage && !item.videoMediaId) actions.append(adapt);
    else if (savedMetaImage || (!saved && item.visualReference)) {
      const image = preview.querySelector('img');
      if (image?.complete && image.naturalWidth) actions.append(adapt);
      else image?.addEventListener('load', () => actions.prepend(adapt), { once: true });
    }
    const { thumbnailUrl, videoUrl } = referenceMedia(item);
    if (!item.videoMediaId && (savedMetaImage || thumbnailUrl || videoUrl || (saved && !requiresImage && item.notes))) {
      const concepts = element('button', 'Find ad concepts', 'secondary');
      concepts.type = 'button';
      concepts.disabled = !state.ai;
      concepts.addEventListener('click', () => openAdConcepts(item,saved));
      actions.append(concepts);
    }
    const embedId = metaVideoId(item.metaVideoUrl) || metaVideoId(item.url);
    if (embedId) {
      const player = element('div', '', 'research-meta-player');
      player.hidden = true;
      const play = element('button', 'Play Meta video', 'secondary');
      play.type = 'button';
      play.addEventListener('click', () => {
        if (!player.hidden) {
          player.replaceChildren();
          player.hidden = true;
          play.textContent = 'Play Meta video';
          play.setAttribute('aria-expanded', 'false');
          return;
        }
        const iframe = element('iframe');
        const embed = new URL('https://www.facebook.com/plugins/video.php');
        embed.searchParams.set('href', 'https://www.facebook.com/watch/?v=' + embedId);
        embed.searchParams.set('show_text', 'false');
        iframe.src = embed.href;
        iframe.title = 'Meta video preview for ' + item.title;
        iframe.allow = 'fullscreen; encrypted-media; picture-in-picture';
        iframe.referrerPolicy = 'no-referrer';
        iframe.allowFullscreen = true;
        player.append(iframe);
        player.hidden = false;
        play.textContent = 'Close Meta video';
        play.setAttribute('aria-expanded', 'true');
      });
      play.setAttribute('aria-expanded', 'false');
      actions.append(play);
      content.append(player);
    }
    if (item.url) {
      const original = link(isMetaAdLibraryLink(item.url) || metaVideoId(item.url) ? 'Watch on Meta' : 'Open original', item.url);
      original.className = 'research-original';
      const externalIcon = element('span', '↗');
      externalIcon.setAttribute('aria-hidden', 'true');
      original.append(externalIcon);
      actions.append(original);
    }
    content.append(actions);
    if (saved && isMetaAdLibraryLink(item.url)) content.append(relatedVideoControls(item));
    card.append(preview, content);
    if (!saved) return card;
    card.append(button('Remove reference', () => save({ competitors, references: references.filter(other => other !== item) }), busy));
    return card;
  }));
  if (!visible.length && !foreplayLoading) {
    const message = filtered ? 'No ads or saved posts match these filters.' : selectedName
      ? 'No imported ads for ' + selectedName + ' yet.'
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
      searchDialog.close();
      selectCompetitor(item.name);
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

function updateSearchButton() {
  const query = searchInput.value.trim();
  const submit = el('competitor-search-button');
  submit.disabled = !state || busy || discovering ||
    (query.length < 2 && (Boolean(query) || !state.ai));
  submit.textContent = discovering ? 'Searching…' : 'Find current competitors';
}

function autocomplete() {
  if (!state) return;
  renderDialogWatchlist();
  const query = searchInput.value.trim();
  updateSearchButton();
  suggestions = searchDirectory(query);
  const { competitors } = state.data;
  renderSuggestions(competitors);
  setStatus('');
}

searchInput.addEventListener('input', autocomplete);
searchDialog.addEventListener('close', () => {
  if (searchDialog.contains(document.activeElement) || document.activeElement === document.body) {
    el('watchlist').lastElementChild?.focus();
  }
});
async function findCompetitors() {
  if (!state || discovering || busy) return;
  const query = searchInput.value.trim();
  if (query && query.length < 2) return;
  autocomplete();
  if (!suggestions.length) {
    if (!state.ai) {
      setStatus('No directory matches. Try the business’s website domain.');
      return;
    }
    discovering = true;
    const progress = el('competitor-discovery-progress');
    progress.hidden = false;
    render();
    const isCurrentSearch = () => searchDialog.open && searchInput.value.trim() === query;
    try {
      const result = await request('POST', { action: 'discover', query });
      if (!isCurrentSearch()) return;
      suggestions = result.suggestions;
      setStatus(suggestions.length ? '' : query
        ? 'No businesses found for this search. Try the business’s website domain.'
        : 'No competitors found. Try entering a business name or website.');
    } catch (error) {
      if (isCurrentSearch()) setStatus(error.message);
      return;
    } finally {
      discovering = false;
      progress.hidden = true;
      render();
    }
  }
  if (suggestions.length && searchDialog.open) {
    searchInput.blur();
    el('suggestions-heading').scrollIntoView({ block: 'nearest' });
    el('suggestions-heading').focus({ preventScroll: true });
  }
}

el('discover').addEventListener('click', () => {
  if (!state?.ai || discovering || busy) return;
  searchInput.value = '';
  openSearch(false);
  void findCompetitors();
});
el('search-competitors').addEventListener('submit', event => {
  event.preventDefault();
  void findCompetitors();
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
addReference.closest('details').addEventListener('toggle', async event => {
  if (!event.currentTarget.open) return;
  const select = addReference.elements.videoMediaId;
  const selection = select.value;
  try {
    const { items } = await request('GET', undefined, '', '/api/media');
    select.replaceChildren(new Option('Choose a saved video', ''),
      ...items.filter(item => item.type === 'video/mp4').map(item => new Option(item.name, item.id)));
    select.value = selection;
  } catch { setStatus('Could not load videos from the Media Library.'); }
});
const conceptsDialog = el('ad-concepts-dialog');
const conceptsForm = el('ad-concepts-form');
const conceptsButton = el('ad-concepts-generate');
const conceptsStatus = el('ad-concepts-status');
const conceptsResults = el('ad-concepts-results');
let conceptReference;
let conceptsRunning = false;
const briefButton = el('ad-brief-write');
const briefEditor = el('ad-brief-editor');
const briefScript = el('ad-brief-script');
const briefShots = el('ad-brief-shots');
const briefFootage = el('ad-brief-footage');

function useConceptInVideo(brief) {
  sessionStorage.setItem('socialforge-competitor-brief',brief);
  location.assign('/?create=ad-concept');
}

briefButton.addEventListener('click', async () => {
  if (conceptsRunning || !conceptReference) return;
  const concept = conceptsForm.elements.concept.value.trim();
  if (!concept) {
    conceptsStatus.textContent = 'Paste a concept or select one below.';
    conceptsForm.elements.concept.focus();
    return;
  }
  conceptsRunning = conceptsButton.disabled = briefButton.disabled = true;
  briefEditor.hidden = true;
  conceptsStatus.textContent = 'Writing the brief with OpenAI…';
  try {
    const brief = await request('POST',{...conceptReference, output:'brief', concept});
    briefScript.value = brief.script;
    briefShots.value = brief.shotList;
    briefFootage.value = brief.requiredFootage;
    el('ad-brief-status').textContent = '';
    briefEditor.hidden = false;
    conceptsStatus.textContent = 'Brief ready to edit.';
    if (conceptsDialog.open) briefScript.focus();
  } catch (error) {
    conceptsStatus.textContent = error.message;
  } finally {
    conceptsRunning = conceptsButton.disabled = briefButton.disabled = false;
  }
});

el('ad-brief-use').addEventListener('click', () => {
  const script = briefScript.value.trim();
  const shots = briefShots.value.trim();
  const footage = briefFootage.value.trim();
  const brief = [shots, script && 'Narration: ' + script,
    footage && (/\b(?:screen|screenshot|calendar|app interface)\b/i.test(footage) ? 'Screen capture required: ' : 'Required footage: ') + footage].filter(Boolean).join('\n');
  if (!script || !shots || brief.length > 600) {
    el('ad-brief-status').textContent = 'Include a script and shot list and keep the combined prompt within 600 characters.';
    return;
  }
  useConceptInVideo(brief);
});

function adReferenceRequest(item,saved,source) {
  return saved && isSavedMetaAdImage(item) ? {action:'adapt-saved-meta-image',url:item.url}
    : saved ? {action:'adapt',reference:item}
    : {action:'adapt-ad',url:item.url,source,competitor:item.competitor};
}

function openAdConcepts(item,saved) {
  if (conceptsRunning) {
    conceptsDialog.showModal();
    return;
  }
  conceptReference = adReferenceRequest(item,saved);
  conceptsForm.reset();
  briefEditor.hidden = true;
  briefButton.textContent = 'Write brief · ' + state.cost + ' credits';
  conceptsButton.textContent = 'Find 3 concepts · ' + state.cost + ' credits';
  el('ad-concepts-source').textContent = item.title;
  conceptsStatus.textContent = '';
  conceptsResults.replaceChildren();
  document.querySelectorAll('#references video').forEach(video=>video.pause());
  conceptsDialog.showModal();
}

conceptsForm.addEventListener('submit',async event => {
  event.preventDefault();
  if (!conceptReference || conceptsRunning) return;
  conceptsRunning = true;
  conceptsButton.disabled = true;
  conceptsResults.replaceChildren();
  conceptsStatus.textContent = 'Developing three concepts for your brand…';
  try {
    const {ideas,referenceBasis} = await request('POST',{
      ...conceptReference,output:'concepts',direction:conceptsForm.elements.goal.value.trim()
    });
    conceptsStatus.textContent = '3 concepts · Reference analyzed: ' + referenceBasis.toLowerCase();
    for (const idea of ideas) {
      const card = element('article','','creative-recipe-card');
      const shots = element('ol');
      for (const shot of idea.shots) {
        const item = element('li');
        item.append(element('strong',shot.timing),element('p',shot.visual),element('p',shot.audio,'date'));
        shots.append(item);
      }
      const label = element('label','Generation prompt');
      const prompt = element('textarea',idea.prompt);
      prompt.rows = 4;
      prompt.maxLength = 600;
      label.append(prompt);
      const use = element('button','Use in Create video','secondary');
      use.type = 'button';
      use.addEventListener('click',()=>{
        const brief = prompt.value.trim();
        if (!brief) { prompt.focus(); return; }
        useConceptInVideo(brief);
      });
      const writeBrief = element('button','Use concept for brief','secondary');
      writeBrief.type = 'button';
      writeBrief.addEventListener('click',()=>{
        conceptsForm.elements.concept.value = prompt.value.trim();
        briefButton.focus();
      });
      card.append(element('h3',idea.title),element('strong',idea.hook),element('h4','Shot list'),shots,label,writeBrief,use);
      conceptsResults.append(card);
    }
  } catch (error) {
    conceptsStatus.textContent = error.message;
  } finally {
    conceptsRunning = false;
    conceptsButton.disabled = false;
  }
});

const adDialog = el('adaptation');
const adForm = el('adapt-form');
const captionInput = adForm.elements.captions;
const captionPreview = el('adapt-caption-preview');
const captionCheck = el('adapt-caption-check');

captionInput.addEventListener('input', () => {
  captionInput.setCustomValidity('');
  captionPreview.replaceChildren();
});

captionCheck.addEventListener('click', () => {
  try {
    const cues = parseVideoCaptions(captionInput.value, adReference.recipe.duration);
    if (!cues.length) {
      captionPreview.textContent = 'Add a caption to preview its timing.';
      return;
    }
    const list = element('ul');
    for (const cue of cues) list.append(element('li', cue.start + '–' + cue.end + 's · ' + cue.text));
    captionPreview.replaceChildren(list);
  } catch (error) {
    captionPreview.textContent = error.message;
  }
});

async function openAdCreator(item, saved, source) {
  if (adapting) return;
  const video = Boolean(referenceMedia(item).videoUrl);
  const reference = adReference = { item, saved, source, video };
  adForm.reset();
  captionInput.setCustomValidity('');
  captionPreview.replaceChildren();
  el('adapt-video-options').hidden = !video;
  el('adapt-image-options').hidden = video;
  const layout = adForm.elements.videoLayout;
  layout.disabled = !video;
  const product = adForm.elements.productMedia;
  product.replaceChildren(new Option('Choose a screenshot or screen recording', ''));
  product.disabled = true;
  el('adapt-product-screen').hidden = true;
  const logo = adForm.elements.brandLogo;
  logo.replaceChildren(new Option('Choose a JPEG logo', ''));
  logo.disabled = true;
  el('adapt-logo-status').textContent = '';
  captionCheck.disabled = true;
  el('adapt-source').textContent = item.title;
  el('adapt-preview').replaceChildren(referencePreview(item, { allowSound: true }));
  el('adapt-status').textContent = '';
  el('adapt-generate').textContent = 'Generate 1 image · ' + (state.cost + 5) + ' credits';
  if (video) el('adapt-generate').textContent = 'Generate video';
  el('adapt-generate').disabled = video;
  document.querySelectorAll('#references video').forEach(video => video.pause());
  adDialog.showModal();
  if (!video) {
    try {
      const response = await fetch('/api/media', { cache: 'no-store' });
      if (!response.ok) throw new Error();
      const { items } = await response.json();
      if (adReference !== reference || !adDialog.open) return;
      for (const item of items.filter(item => item.type === 'image/jpeg')) {
        logo.add(new Option(item.name, item.id));
      }
      logo.disabled = logo.options.length === 1;
      if (logo.disabled) el('adapt-logo-status').textContent = 'Upload a JPEG logo to the Media Library to select it here.';
    } catch {
      if (adReference === reference && adDialog.open) el('adapt-logo-status').textContent = 'Could not load your Media Library.';
    }
  }
  if (video) {
    try {
      const [recipeResponse, usageResponse, mediaResponse] = await Promise.all([
        fetch('/api/creative-recipes'),
        fetch('/api/generation-usage', { cache: 'no-store' }),
        fetch('/api/media', { cache: 'no-store' }).catch(() => null)
      ]);
      if (!recipeResponse.ok || !usageResponse.ok) throw new Error();
      const [{ enabled, recipes }, { creditsRemaining }] = await Promise.all([
        recipeResponse.json(), usageResponse.json()
      ]);
      const recipe = recipes.find(item => item.id === 'multi_shot_video');
      if (!enabled || !recipe) throw new Error();
      if (adReference !== reference || !adDialog.open) return;
      reference.recipe = recipe;
      captionCheck.disabled = false;
      if (!Number.isFinite(creditsRemaining)) throw new Error();
      const media = mediaResponse?.ok ? await mediaResponse.json().catch(() => null) : null;
      if (adReference !== reference || !adDialog.open) return;
      for (const item of media?.items ?? []) {
        if (['image/jpeg', 'video/mp4'].includes(item.type)) product.add(new Option(item.name,item.id));
      }
      const updateVideoOptions = () => {
        const graphics = layout.value === 'product_graphics';
        el('adapt-product-screen').hidden = !graphics;
        product.disabled = !graphics;
        product.required = graphics;
        const cost = (graphics ? recipe.productReferenceCost : recipe.cost) + state.cost;
        el('adapt-generate').textContent = layout.value ? 'Generate video · ' + cost + ' credits' : 'Generate video';
        el('adapt-generate').disabled = !layout.value || (graphics && !product.value) || creditsRemaining < cost;
        el('adapt-status').textContent = graphics && !product.value
          ? 'Choose a real product screenshot or screen recording from the Media Library.'
          : layout.value && creditsRemaining < cost
            ? 'You need ' + (cost - creditsRemaining) + ' more credits (' + creditsRemaining + ' available).' : '';
      };
      layout.onchange = product.onchange = updateVideoOptions;
      updateVideoOptions();
    } catch {
      if (adReference === reference && adDialog.open) el('adapt-status').textContent = 'Video generation is currently unavailable.';
    }
  }
}

adDialog.addEventListener('close', () => {
  el('adapt-preview').querySelector('video')?.pause();
});

adForm.addEventListener('submit', async event => {
  if (event.submitter?.formMethod === 'dialog') return;
  event.preventDefault();
  if (adapting || !adReference) return;
  const { item, saved, source, video, recipe } = adReference;
  const videoLayout = adForm.elements.videoLayout.value;
  const productMediaId = videoLayout === 'product_graphics' ? adForm.elements.productMedia.value : undefined;
  if (video && (!recipe || !videoLayout || (videoLayout === 'product_graphics' && !productMediaId))) return;
  if (video) {
    try {
      parseVideoCaptions(captionInput.value, recipe.duration);
    } catch (error) {
      captionInput.setCustomValidity(error.message);
      captionInput.reportValidity();
      return;
    }
  }
  try {
    adapting = true;
    el('adapt-generate').disabled = true;
    sessionStorage.setItem('socialforge-similar-image', JSON.stringify({
      reference: adReferenceRequest(item,saved,source),
      direction: adForm.elements.direction.value.trim(),
      ...(video ? {
        recipe: { id: recipe.id, cost: productMediaId ? recipe.productReferenceCost : recipe.cost },
        productMediaId, videoLayout,
        requestId: crypto.randomUUID(), captions: captionInput.value.trim()
      } : {
        brandLogoId: adForm.elements.brandLogo.value || undefined,
        offerText: adForm.elements.offerText.value.trim()
      })
    }));
    location.assign('/?library=media');
  } catch (error) {
    el('adapt-status').textContent = error.message;
    adapting = false;
    el('adapt-generate').disabled = false;
  }
});

let foreplayRequest = 0;
let foreplayLoading = false;
let importingPreviews = false;

function selectCompetitor(name) {
  if (selectedName !== name) {
    el('research-media-filter').value = '';
    el('research-source-filter').value = '';
  }
  setStatus('');
  selectedName = name;
  render();
}

el('import-foreplay-ads').addEventListener('click', async () => {
  if (!selectedName || importingPreviews) return;
  const name = selectedName;
  importingPreviews = true;
  render();
  try {
    const query = new URLSearchParams({ feed: 'foreplay', competitor: name });
    await request('POST', {}, '?' + query);
    await refreshForeplay();
    setStatus('Ad previews imported for ' + name + '.');
  } catch (error) {
    setStatus(error.message);
  } finally {
    importingPreviews = false;
    render();
  }
});

async function refreshForeplay() {
  const current = ++foreplayRequest;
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
  const { ideas, inspiration } = await request('GET', undefined, '?feed=inspiration&library=1');
  const reference = [...ideas, ...inspiration].find(ad => ad.url === referenceUrl);
  if (reference) openAdCreator(reference, false, 'inspiration');
  else setStatus('This Meta ad is no longer in the inspiration feed.');
}).catch(error => { setStatus(error.message); });
