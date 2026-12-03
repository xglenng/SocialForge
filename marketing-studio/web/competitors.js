const el = id => document.getElementById(id);
const status = el('research-status');
const addCompetitor = el('add-competitor');
const addReference = el('add-reference');
const filter = el('reference-filter');
let state;
let suggestions = [];
let busy = false;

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
  image.src = new URL('/favicon.ico', url.origin).href;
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

async function request(method = 'GET', body) {
  const response = await fetch('/api/competitors', {
    method, cache: 'no-store',
    ...(body ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {})
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error ?? 'Could not open competitor research.');
  return data;
}

async function save(next) {
  Object.assign(state, await request('PUT', { ...next, version: state.version }));
  status.textContent = 'Research saved.';
}

async function run(action) {
  if (!state || busy) return;
  busy = true;
  render();
  try { await action(); }
  catch (error) { status.textContent = error.message; }
  finally { busy = false; render(); }
}

function referencePreview(item) {
  const source = new URL(item.url);
  const videoUrl = item.videoUrl || (/\.(mp4|webm)$/i.test(source.pathname) ? source.href : '');
  const thumbnailUrl = item.thumbnailUrl || (/\.(avif|gif|jpe?g|png|webp)$/i.test(source.pathname) ? source.href : '');
  const preview = element('div', '', 'research-preview');
  const original = link(thumbnailUrl ? '' : 'Open original', item.url);
  original.setAttribute('aria-label', 'Open original: ' + item.title);
  preview.append(original);

  if (thumbnailUrl) {
    const image = element('img');
    image.alt = '';
    image.loading = 'lazy';
    image.referrerPolicy = 'no-referrer';
    image.addEventListener('error', () => { original.textContent = 'Open original'; });
    image.src = thumbnailUrl;
    original.append(image);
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
    video.addEventListener('error', () => { video.remove(); toggle.remove(); });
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

function render() {
  const { competitors, references } = state.data;
  el('discover').disabled = busy || !state.ai;
  el('discover').textContent = 'Auto-find with AI · ' + state.cost + ' credits';
  el('competitor-search-button').disabled = busy || !state.ai;
  el('competitor-search-button').textContent = 'Search · ' + state.cost + ' credits';
  el('clear-competitor-search').disabled = busy;
  el('watchlist-count').textContent = competitors.length + ' of 5';
  addCompetitor.querySelector('button').disabled = busy || competitors.length >= 5;
  addReference.querySelector('button').disabled = busy || references.length >= 30;
  const renderOptions = (select, first, names) => {
    const selected = select.value;
    select.replaceChildren(new Option(first, ''), ...names.map(name => new Option(name, name)));
    if (names.includes(selected)) select.value = selected;
  };
  const names = competitors.map(item => item.name);
  renderOptions(addReference.elements.competitor, 'Unassigned', names);
  renderOptions(filter, 'All competitors', [...new Set([...names, ...references.map(item => item.competitor).filter(Boolean)])]);

  function tile(label, icon, selected, action) {
    const item = element('button', '', 'research-tile');
    item.type = 'button';
    if (selected !== null) item.setAttribute('aria-pressed', String(selected));
    item.append(icon, element('span', label));
    item.addEventListener('click', action);
    return item;
  }
  const select = name => { filter.value = name; render(); };
  el('watchlist').replaceChildren(
    tile('All', brandIcon(null, '▦'), !filter.value, () => select('')),
    ...competitors.map(item => tile(item.name, brandIcon(item.website),
      filter.value === item.name, () => select(item.name))),
    tile('Add', brandIcon(null, '+'), null, () => { el('add-competitor-panel').open = true; addCompetitor.elements.name.focus(); })
  );
  const selected = competitors.find(item => item.name === filter.value);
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
      button('Remove ' + selected.name, () => save({ competitors: competitors.filter(item => item !== selected), references }), busy));
  }

  el('suggestions-section').hidden = !suggestions.length;
  el('suggestions').replaceChildren(...suggestions.map(item => {
    const card = element('article', '', 'research-result');
    const saved = names.some(name => name.toLowerCase() === item.name.toLowerCase());
    const summary = element('div', '', 'research-result-copy');
    summary.append(element('h3', item.name), element('p', item.reason, 'date'), link(new URL(item.website).hostname, item.website));
    const saveButton = button(saved ? 'Saved' : 'Save competitor', async () => {
      await save({ competitors: [...competitors, item], references });
      suggestions = suggestions.filter(result => result !== item);
      render();
      select(state.data.competitors.find(competitor => competitor.website === item.website)?.name ?? item.name);
      el('competitor-details').focus();
    }, busy || saved || competitors.length >= 5);
    if (!saved) saveButton.className = 'primary';
    card.append(brandIcon(item.website), summary, saveButton);
    return card;
  }));
  const visible = references.filter(item => !filter.value || item.competitor === filter.value).reverse();
  el('references').replaceChildren(...visible.map(item => {
    const card = element('article', '', 'competitor-card research-creative');
    card.append(referencePreview(item));
    card.append(element('p', [item.kind, item.competitor, new URL(item.url).hostname].filter(Boolean).join(' · '), 'date'),
      element('h3', item.title), element('p', item.notes), link('Open original', item.url));
    card.append(button('Adapt for my brand · ' + state.cost + ' credits', async () => {
      status.textContent = 'Writing an original creative brief…';
      const { brief } = await request('POST', { action: 'adapt', reference: item });
      el('adapted-brief').value = brief;
      el('adaptation').hidden = false;
      el('adapted-brief').focus();
      status.textContent = 'Creative brief ready.';
    }, busy || !state.ai || !item.notes));
    card.append(button('Remove reference', () => save({ competitors, references: references.filter(other => other !== item) }), busy));
    return card;
  }));
  if (!visible.length) el('references').append(element('p', 'Save a post or ad to see it here.', 'date'));
}

filter.addEventListener('change', () => { if (state) render(); });
el('clear-competitor-search').addEventListener('click', () => {
  if (!state || busy) return;
  suggestions = [];
  status.textContent = '';
  el('competitor-query').value = '';
  render();
  el('competitor-query').focus();
});
el('discover').addEventListener('click', () => void run(async () => {
  status.textContent = 'Looking for businesses in your market…';
  ({ suggestions } = await request('POST', { action: 'discover' }));
  status.textContent = suggestions.length ? '' : 'No competitors found. Search by name or add a website manually.';
}));
el('search-competitors').addEventListener('submit', event => {
  event.preventDefault();
  const query = el('competitor-query').value.trim();
  if (!query) return;
  void run(async () => {
    status.textContent = 'Searching for ' + query + '…';
    ({ suggestions } = await request('POST', { action: 'search', query }));
    status.textContent = suggestions.length ? '' : 'No matches found. Try the official domain or add it manually.';
  });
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
bind(addCompetitor, 'competitors');
bind(addReference, 'references');
el('copy-brief').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(el('adapted-brief').value);
    status.textContent = 'Brief copied.';
  } catch {
    el('adapted-brief').select();
    status.textContent = 'Select and copy the brief.';
  }
});

request().then(data => { state = data; render(); }).catch(error => { status.textContent = error.message; });
