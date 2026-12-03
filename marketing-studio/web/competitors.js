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

function render() {
  const { competitors, references } = state.data;
  el('discover').disabled = busy || !state.ai;
  el('discover').textContent = 'Auto-find with AI · ' + state.cost + ' credits';
  el('competitor-search-button').disabled = busy || !state.ai;
  el('competitor-search-button').textContent = 'Search · ' + state.cost + ' credits';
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

  function tile(label, mark, selected, action) {
    const item = element('button', '', 'research-tile');
    item.type = 'button';
    item.setAttribute('aria-pressed', String(selected));
    item.append(element('span', mark, 'research-avatar'), element('span', label));
    item.addEventListener('click', action);
    return item;
  }
  const select = name => { filter.value = name; render(); };
  el('watchlist').replaceChildren(
    tile('All', '▦', !filter.value, () => select('')),
    ...competitors.map(item => tile(item.name, item.name.slice(0, 2).toUpperCase(),
      filter.value === item.name, () => select(item.name))),
    tile('Add', '+', false, () => { el('add-competitor-panel').open = true; addCompetitor.elements.name.focus(); })
  );
  const selected = competitors.find(item => item.name === filter.value);
  const details = el('competitor-details');
  details.hidden = !selected;
  details.replaceChildren();
  if (selected) {
    const adLibrary = new URL('https://www.facebook.com/ads/library/');
    adLibrary.search = new URLSearchParams({ active_status: 'active', ad_type: 'all', country: 'ALL', q: selected.name });
    details.append(element('h3', selected.name), element('p', selected.reason, 'date'),
      link('Website', selected.website), link('Search Meta ads', adLibrary.href),
      button('Remove ' + selected.name, () => save({ competitors: competitors.filter(item => item !== selected), references }), busy));
  }

  el('suggestions-section').hidden = !suggestions.length;
  el('suggestions').replaceChildren(...suggestions.map(item => {
    const card = element('article', '', 'research-result');
    const saved = names.some(name => name.toLowerCase() === item.name.toLowerCase());
    const summary = element('div', '', 'research-result-copy');
    summary.append(element('h3', item.name), element('p', item.reason, 'date'), link(new URL(item.website).hostname, item.website));
    card.append(element('span', item.name.slice(0, 2).toUpperCase(), 'research-avatar'), summary,
      button(saved ? 'Saved' : 'Add to watchlist', () => save({ competitors: [...competitors, item], references }),
        busy || saved || competitors.length >= 5));
    return card;
  }));
  const visible = references.filter(item => !filter.value || item.competitor === filter.value);
  el('references').replaceChildren(...visible.map(item => {
    const card = element('article', '', 'competitor-card');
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
  if (!visible.length) el('references').append(element('p', 'No references saved for this view.', 'date'));
}

filter.addEventListener('change', () => { if (state) render(); });
el('discover').addEventListener('click', () => void run(async () => {
  status.textContent = 'Looking for businesses in your market…';
  ({ suggestions } = await request('POST', { action: 'discover' }));
  status.textContent = 'Review the suggestions before adding them.';
}));
el('search-competitors').addEventListener('submit', event => {
  event.preventDefault();
  const query = el('competitor-query').value.trim();
  if (!query) return;
  void run(async () => {
    status.textContent = 'Searching for ' + query + '…';
    ({ suggestions } = await request('POST', { action: 'search', query }));
    status.textContent = 'Review the matches before adding them.';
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
