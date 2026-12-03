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
  el('discover').textContent = 'Find competitors with AI · ' + state.cost + ' credits';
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

  el('watchlist').replaceChildren(...competitors.map(item => {
    const card = element('article', '', 'competitor-card');
    const adLibrary = new URL('https://www.facebook.com/ads/library/');
    adLibrary.search = new URLSearchParams({ active_status: 'active', ad_type: 'all', country: 'ALL', q: item.name });
    card.append(element('h3', item.name), element('p', item.reason, 'date'),
      link('Website', item.website), link('Search Meta ads', adLibrary.href),
      button('Remove ' + item.name, () => save({ competitors: competitors.filter(other => other !== item), references }), busy));
    return card;
  }));
  if (!competitors.length) el('watchlist').append(element('p', 'Add a business or find competitors with AI.', 'date'));

  el('suggestions-section').hidden = !suggestions.length;
  el('suggestions').replaceChildren(...suggestions.map(item => {
    const card = element('article', '', 'competitor-card');
    const saved = names.some(name => name.toLowerCase() === item.name.toLowerCase());
    card.append(element('h3', item.name), element('p', item.reason, 'date'), link('Verify website', item.website),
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
