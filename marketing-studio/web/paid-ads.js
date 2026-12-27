const form = document.getElementById('paid-ad-form');
const status = document.getElementById('paid-ad-status');
const preview = document.getElementById('paid-ad-preview');
const button = form.querySelector('button');
const fields = form.elements;
const endpoint = '/api/paid-ad-draft';
const testEndpoint = endpoint + '/paused-test';
const publishAd = document.getElementById('meta-ad-publish');
const adStatus = document.getElementById('meta-ad-status');
const testStatus = document.getElementById('meta-test-status');
const createTest = document.getElementById('meta-test-create');
const connectionEndpoint = '/api/paid-ads/meta';
const connectionStatus = document.getElementById('meta-connection-status');
const connect = document.getElementById('meta-connect');
const picker = document.getElementById('meta-picker');
const testSection = document.getElementById('meta-test-section');
const assets = new Map();

const dashboardAccount = document.getElementById('ads-dashboard-account');
const dashboardStatus = document.getElementById('ads-dashboard-status');
const dashboardResults = document.getElementById('ads-dashboard-results');
const dashboardRows = document.getElementById('ads-dashboard-rows');
const dashboardRefresh = document.getElementById('ads-dashboard-refresh');
const dashboardMore = document.getElementById('ads-dashboard-more');
const dashboardAdIds = new Set();
const dashboardView = document.getElementById('ads-dashboard-view');
const dashboardViews = {
  ads: { singular: 'ad', plural: 'ads', selected: 'selected_ad_ids' },
  adsets: { singular: 'ad set', plural: 'ad sets', selected: 'selected_adset_ids' },
  campaigns: { singular: 'campaign', plural: 'campaigns', selected: 'selected_campaign_ids' }
};
let dashboardNext;
let dashboardRequest = 0;

function deliveryLabel(ad) {
  if (ad.configuredStatus === 'PAUSED' || ad.effectiveStatus === 'PAUSED') return 'Paused';
  if (ad.effectiveStatus === 'CAMPAIGN_PAUSED') return 'Campaign paused';
  if (ad.effectiveStatus === 'ADSET_PAUSED') return 'Ad set paused';
  if (ad.effectiveStatus === 'ACTIVE') return 'Running';
  const flags = { PENDING_REVIEW: 'In review', IN_PROCESS: 'Processing', WITH_ISSUES: 'Has issues',
    DISAPPROVED: 'Rejected', PENDING_BILLING_INFO: 'Billing required' };
  return flags[ad.effectiveStatus] || ad.effectiveStatus?.toLowerCase().replaceAll('_', ' ') || 'Unavailable';
}

function showDelivery(cell, ad) {
  const badge = document.createElement('span');
  badge.className = 'paid-ads-delivery';
  const label = deliveryLabel(ad);
  badge.dataset.state = label === 'Running' ? 'running' : label.toLowerCase().includes('paused') ? 'paused' : 'other';
  badge.textContent = label;
  cell.replaceChildren(badge);
}

function renderAdControl(cell, statusCell, ad, accountId, kind) {
  const { singular } = dashboardViews[kind];
  if (!['PAUSED', 'ACTIVE'].includes(ad.configuredStatus)) return;
  const control = document.createElement('button');
  control.type = 'button';
  control.className = 'secondary';
  const updateLabel = () => {
    const label = ad.configuredStatus === 'PAUSED' ? 'Resume' : 'Pause';
    control.textContent = label;
    control.setAttribute('aria-label', label + ' ' + ad.name);
  };
  updateLabel();
  control.onclick = async () => {
    control.disabled = true;
    const desired = ad.configuredStatus === 'PAUSED' ? 'ACTIVE' : 'PAUSED';
    dashboardStatus.textContent = 'Updating ' + singular + ' status in Meta…';
    try {
      const result = await request(connectionEndpoint + '/' + kind + '/' + ad.id + '/status', {
        accountId, status: desired
      });
      Object.assign(ad, result);
      showDelivery(statusCell, ad);
      updateLabel();
      dashboardStatus.textContent = 'Meta confirmed the ' + singular + (desired === 'PAUSED' ? ' was paused.' : ' was switched on.');
      if (!testSection.hidden) void loadTest();
    } catch (error) {
      dashboardStatus.textContent = error.message;
    } finally {
      control.disabled = false;
    }
  };
  cell.append(control);
}

const adPreviewDialog = document.getElementById('ad-preview-dialog');
const adPreviewStatus = document.getElementById('ad-preview-status');
const adPreviewMedia = document.getElementById('ad-preview-media');
const adPreviewButtons = [...(adPreviewDialog?.querySelectorAll('[data-platform]') ?? [])];
let adPreviewSession;

function renderFeedPreview(creative, platform) {
  const card = document.createElement('article');
  card.className = 'paid-ads-feed-preview';
  card.dataset.platform = platform;
  const placement = adPreviewButtons.find(button => button.dataset.platform === platform)?.textContent;
  const vertical = platform.endsWith('-stories') || platform.endsWith('-reels');
  const facebook = platform.startsWith('facebook');
  if (vertical) card.classList.add('paid-ads-vertical-preview');
  const addText = (parent, tag, value) => {
    if (!value) return;
    const element = document.createElement(tag);
    element.textContent = value;
    parent.append(element);
  };

  const header = document.createElement('header');
  const avatar = document.createElement('span');
  avatar.className = 'paid-ads-feed-avatar';
  avatar.setAttribute('aria-hidden', 'true');
  avatar.textContent = creative.advertiser?.replace(/^@/, '').trim().charAt(0).toUpperCase() || (facebook ? 'f' : 'ig');
  if (creative.avatar) {
    const photo = document.createElement('img');
    photo.alt = '';
    photo.referrerPolicy = 'no-referrer';
    photo.addEventListener('load', () => avatar.replaceChildren(photo), { once: true });
    photo.src = creative.avatar;
  }
  const identity = document.createElement('div');
  addText(identity, 'strong', creative.advertiser || placement);
  addText(identity, 'small', 'Sponsored');
  header.append(avatar, identity);
  card.append(header);
  if (facebook && !vertical) addText(card, 'p', creative.caption);

  if (creative.video) {
    const player = document.createElement('video');
    player.controls = true;
    player.playsInline = true;
    player.preload = 'metadata';
    player.setAttribute('aria-label', 'Published ad video');
    if (creative.image) player.poster = creative.image;
    player.src = creative.video;
    player.addEventListener('error', () => {
      if (card.isConnected) adPreviewStatus.textContent = 'This video could not load. Open the preview in Meta Ads Manager.';
    });
    card.append(player);
  } else {
    const image = document.createElement('img');
    image.alt = 'Published ad image';
    image.referrerPolicy = 'no-referrer';
    image.src = creative.image;
    card.append(image);
  }

  const destination = document.createElement('div');
  destination.className = 'paid-ads-feed-destination';
  const destinationText = document.createElement('div');
  let domain = '';
  try { domain = new URL(creative.destination).hostname; } catch { /* No website destination. */ }
  addText(destinationText, 'small', domain);
  addText(destinationText, 'strong', creative.headline);
  destination.append(destinationText);
  addText(destination, 'span', creative.callToAction.toLowerCase().replaceAll('_', ' '));
  if (domain || creative.headline || creative.callToAction) card.append(destination);

  if (!facebook && !vertical && creative.caption) {
    const caption = document.createElement('p');
    addText(caption, 'strong', creative.advertiser);
    if (creative.advertiser) caption.append(' ');
    caption.append(creative.caption);
    card.append(caption);
  }
  adPreviewMedia.replaceChildren(card);
  adPreviewStatus.textContent = 'SocialForge preview · ' + placement;
}

async function showAdPreview(platform) {
  const session = adPreviewSession;
  session.platform = platform;
  for (const button of adPreviewButtons) button.setAttribute('aria-pressed', String(button.dataset.platform === platform));
  adPreviewMedia.replaceChildren();
  adPreviewStatus.textContent = 'Loading preview from Meta…';
  try {
    if (!session.requests.has(platform)) {
      const pending = request(session.endpoint + '?platform=' + platform).catch(error => {
        session.requests.delete(platform);
        throw error;
      });
      session.requests.set(platform, pending);
    }
    const data = await session.requests.get(platform);
    if (adPreviewSession !== session || session.platform !== platform || !adPreviewDialog.open) return;
    if (data.creative) return renderFeedPreview(data.creative, platform);
    const frame = document.createElement('iframe');
    frame.title = adPreviewButtons.find(button => button.dataset.platform === platform)?.textContent + ' ad preview';
    frame.referrerPolicy = 'no-referrer';
    frame.setAttribute('sandbox', 'allow-scripts allow-same-origin');
    frame.src = data.src;
    adPreviewMedia.replaceChildren(frame);
    adPreviewStatus.textContent = '';
  } catch (error) {
    if (adPreviewSession === session && session.platform === platform && adPreviewDialog.open) {
      adPreviewStatus.textContent = error.message;
    }
  }
}

function openDashboardPreview(ad, url) {
  adPreviewSession = { endpoint: connectionEndpoint + '/ads/' + ad.id + '/preview', requests: new Map() };
  document.getElementById('ad-preview-name').textContent = ad.name;
  document.getElementById('ad-preview-original').href = url.href;
  adPreviewDialog.showModal();
  void showAdPreview('facebook');
}

for (const button of adPreviewButtons) button.onclick = () => void showAdPreview(button.dataset.platform);
document.getElementById('ad-preview-close')?.addEventListener('click', () => adPreviewDialog.close());
adPreviewDialog?.addEventListener('close', () => {
  adPreviewSession = null;
  adPreviewMedia.replaceChildren();
});

const creativeDialog = document.getElementById('ad-creative-dialog');
const creativeForm = document.getElementById('ad-creative-form');
const creativeFields = creativeForm.querySelector('fieldset');
const creativeSave = creativeForm.querySelector('[type="submit"]');
const creativeStatus = document.getElementById('ad-creative-status');
const creativeRestore = document.getElementById('ad-creative-restore');
const creativeClose = document.getElementById('ad-creative-close');
let creativeSelection;

function showCreative(selection, data) {
  selection.creativeId = data.creativeId;
  creativeForm.elements.caption.value = data.caption;
  creativeForm.elements.destination.value = data.destination;
  creativeForm.elements.mediaId.value = '';
  creativeRestore.hidden = !data.canRestore;
  creativeSave.disabled = creativeFields.disabled = false;
}

async function openAdCreative(ad, account) {
  const selection = { accountId: account.id, endpoint: connectionEndpoint + '/ads/' + ad.id + '/creative' };
  creativeSelection = selection;
  document.getElementById('ad-creative-name').textContent = ad.name;
  creativeForm.reset();
  creativeForm.elements.mediaId.replaceChildren(new Option('Keep current image', ''));
  for (const asset of assets.values()) {
    if (asset.type === 'image/jpeg') creativeForm.elements.mediaId.append(new Option(asset.name, asset.id));
  }
  creativeRestore.hidden = true;
  creativeSave.disabled = creativeFields.disabled = true;
  creativeStatus.textContent = 'Reading creative from Meta…';
  creativeDialog.showModal();
  try {
    const data = await request(selection.endpoint);
    if (creativeSelection !== selection || !creativeDialog.open) return;
    showCreative(selection, data);
    creativeStatus.textContent = '';
  } catch (error) {
    if (creativeSelection === selection) creativeStatus.textContent = error.message;
  }
}

async function updateCreative(restore) {
  const { endpoint, accountId, creativeId } = creativeSelection;
  const { caption, destination, mediaId } = creativeForm.elements;
  creativeSave.disabled = creativeFields.disabled = creativeRestore.disabled = creativeClose.disabled = true;
  creativeStatus.textContent = restore ? 'Restoring creative in Meta…' : 'Saving creative in Meta…';
  try {
    const changes = restore ? { restore: true } : {
      caption: caption.value, destination: destination.value, mediaId: mediaId.value
    };
    const data = await request(endpoint, { accountId, creativeId, ...changes });
    showCreative(creativeSelection, data);
    creativeStatus.textContent = restore ? 'Meta confirmed the previous creative was restored. The ad remains paused.'
      : 'Meta confirmed the creative was saved. The ad remains paused.';
  } catch (error) {
    creativeStatus.textContent = error.message;
  } finally {
    creativeSave.disabled = creativeFields.disabled = creativeRestore.disabled = creativeClose.disabled = false;
  }
}

creativeForm.onsubmit = event => {
  event.preventDefault();
  void updateCreative(false);
};
creativeRestore.onclick = () => void updateCreative(true);
creativeClose.onclick = () => creativeDialog.close();
creativeDialog.addEventListener('cancel', event => {
  if (creativeClose.disabled) event.preventDefault();
});

const copyDialog = document.getElementById('copy-ad-dialog');
const copyForm = document.getElementById('copy-ad-form');
const copyStatus = document.getElementById('copy-ad-status');
const copySubmit = copyForm?.querySelector('[type="submit"]');
const copyClose = document.getElementById('copy-ad-close');
const copyNew = document.getElementById('copy-ad-new');
const copyExisting = document.getElementById('copy-ad-existing');
let copySelection;
let copyBusy = false;

async function showCopyDestination() {
  const selection = copySelection;
  const { mode, targetId } = copyForm.elements;
  const existing = mode.value === 'existing';
  copyNew.hidden = copyNew.disabled = existing;
  copyExisting.hidden = copyExisting.disabled = !existing;
  copyStatus.textContent = '';
  copySubmit.disabled = existing;
  if (!existing) return;

  targetId.replaceChildren(new Option('Choose a paused ad set', ''));
  copyStatus.textContent = 'Loading paused ad sets in this campaign…';
  try {
    const { targets } = await request(selection.endpoint);
    if (copySelection !== selection || !copyDialog.open || mode.value !== 'existing') return;
    for (const target of targets) {
      const placements = target.placements?.map(value => value.split('-')
        .map(word => word[0].toUpperCase() + word.slice(1)).join(' ')).join(', ');
      targetId.append(new Option(placements ? target.name + ' · ' + placements : target.name, target.id));
    }
    copyStatus.textContent = targets.length ? '' : 'There are no eligible paused ad sets in this campaign.';
  } catch (error) {
    if (copySelection === selection && copyDialog.open && mode.value === 'existing') copyStatus.textContent = error.message;
  }
}

function openAdCopy(ad, account) {
  copySelection = { account, endpoint: connectionEndpoint + '/ads/' + ad.id + '/copy' };
  copyForm.reset();
  copyForm.elements.mode.disabled = false;
  copyForm.elements.name.value = ad.name.slice(0, 88) + ' · Copy';
  document.getElementById('copy-ad-name').textContent = ad.name;
  copyDialog.showModal();
  void showCopyDestination();
}

copyForm?.elements.mode?.addEventListener('change', () => void showCopyDestination());
copyForm?.elements.targetId?.addEventListener('change', event => { copySubmit.disabled = !event.target.value; });
copyClose?.addEventListener('click', () => copyDialog.close());
copyDialog?.addEventListener('cancel', event => {
  if (copyBusy) event.preventDefault();
});
copyForm?.addEventListener('submit', async event => {
  event.preventDefault();
  if (copyBusy) return;
  const { account, endpoint } = copySelection;
  const { mode, name, placements, targetId } = copyForm.elements;
  const existing = mode.value === 'existing';
  const destination = existing ? { targetId: targetId.value } : {
    name: name.value, placements: ['facebook-' + placements.value, 'instagram-' + placements.value]
  };
  copyBusy = copySubmit.disabled = copyClose.disabled = mode.disabled = copyNew.disabled = copyExisting.disabled = true;
  let completed = false;
  copyStatus.textContent = existing ? 'Creating a paused ad copy in Meta…' : 'Creating a paused ad set and ad copy in Meta…';
  try {
    const result = await request(endpoint, { accountId: account.id, ...destination });
    completed = true;
    const link = document.createElement('a');
    link.href = 'https://www.facebook.com/adsmanager/manage/ads?' +
      new URLSearchParams({ act: account.id, selected_ad_ids: result.adId });
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.textContent = 'Open the paused copy in Meta';
    copyStatus.replaceChildren('Meta confirmed the ad set and ad copy are paused. ', link);
    void loadDashboard();
  } catch (error) {
    copyStatus.textContent = error.message;
  } finally {
    copyBusy = copyClose.disabled = false;
    copySubmit.disabled = mode.disabled = completed;
    copyNew.disabled = completed || existing;
    copyExisting.disabled = completed || !existing;
  }
});

const settingsDialog = document.getElementById('ad-set-settings-dialog');
const settingsForm = document.getElementById('ad-set-settings-form');
const settingsStatus = document.getElementById('ad-set-settings-status');
const settingsSave = settingsForm.querySelector('[type="submit"]');
const placementSettings = document.getElementById('ad-set-placement-settings');
let settingsSelection;

async function openAdSetSettings(adSet, account) {
  const scale = 10 ** new Intl.NumberFormat(undefined, { style: 'currency', currency: account.currency })
    .resolvedOptions().maximumFractionDigits;
  const endpoint = connectionEndpoint + '/adsets/' + adSet.id + '/settings';
  const selection = { account, scale, endpoint };
  settingsSelection = selection;
  const { dailyBudget, ageMin, ageMax, countries } = settingsForm.elements;
  document.getElementById('ad-set-settings-name').textContent = adSet.name;
  document.getElementById('ad-set-budget-label').textContent = 'Daily budget (' + account.currency + ')';
  dailyBudget.min = dailyBudget.step = String(1 / scale);
  settingsForm.reset();
  placementSettings.disabled = true;
  settingsSave.disabled = true;
  for (const input of [dailyBudget, ageMin, ageMax, countries]) input.disabled = true;
  settingsStatus.textContent = 'Reading settings from Meta…';
  settingsDialog.showModal();
  try {
    const data = await request(endpoint);
    if (settingsSelection !== selection || !settingsDialog.open) return;
    dailyBudget.disabled = data.dailyBudget === null;
    dailyBudget.value = dailyBudget.disabled ? '' : data.dailyBudget / scale;
    ageMin.disabled = ageMax.disabled = data.ageMin === null;
    ageMin.value = data.ageMin ?? '';
    ageMax.value = data.ageMax ?? '';
    countries.disabled = data.countries === null;
    countries.value = data.countries?.join(', ') ?? '';
    document.getElementById('ad-set-budget-note').hidden = !dailyBudget.disabled;
    document.getElementById('ad-set-age-note').hidden = !ageMin.disabled;
    placementSettings.disabled = data.placements === null;
    document.getElementById('ad-set-placement-note').hidden = !placementSettings.disabled;
    for (const checkbox of settingsForm.elements.placements) {
      checkbox.checked = data.placements?.includes(checkbox.value) ?? false;
    }
    settingsSave.disabled = [dailyBudget, ageMin, countries, placementSettings].every(input => input.disabled);
    for (const input of [dailyBudget, ageMin, ageMax, countries]) input.required = !input.disabled;
    settingsStatus.textContent = '';
  } catch (error) {
    if (settingsSelection === selection) settingsStatus.textContent = error.message;
  }
}

document.getElementById('ad-set-settings-close').onclick = () => settingsDialog.close();
settingsForm.onsubmit = async event => {
  event.preventDefault();
  const { account, scale, endpoint } = settingsSelection;
  const { dailyBudget, ageMin, ageMax, countries } = settingsForm.elements;
  const placements = [...settingsForm.elements.placements].filter(checkbox => checkbox.checked).map(checkbox => checkbox.value);
  if (!placementSettings.disabled && !placements.length) {
    settingsStatus.textContent = 'Choose at least one placement.';
    return;
  }
  settingsSave.disabled = true;
  settingsStatus.textContent = 'Saving changes in Meta…';
  try {
    await request(endpoint, {
      accountId: account.id,
      ...(!dailyBudget.disabled ? { dailyBudget: Math.round(dailyBudget.valueAsNumber * scale) } : {}),
      ...(!ageMin.disabled ? { ageMin: ageMin.valueAsNumber, ageMax: ageMax.valueAsNumber } : {}),
      ...(!countries.disabled ? { countries: countries.value.toUpperCase().split(',').map(code => code.trim()) } : {}),
      ...(!placementSettings.disabled ? { placements } : {})
    });
    settingsStatus.textContent = 'Meta confirmed the ad set settings were saved.';
  } catch (error) {
    settingsStatus.textContent = error.message;
  } finally {
    settingsSave.disabled = false;
  }
};

async function loadDashboard(after) {
  const ticket = ++dashboardRequest;
  const kind = dashboardView.value;
  const { singular, plural, selected } = dashboardViews[kind];
  document.getElementById('ads-dashboard-name').textContent = singular[0].toUpperCase() + singular.slice(1);
  dashboardRefresh.textContent = 'Refresh ' + plural;
  dashboardMore.textContent = 'Load more ' + plural;
  dashboardRefresh.hidden = false;
  dashboardRefresh.disabled = dashboardMore.disabled = true;
  dashboardStatus.textContent = 'Loading ' + plural + ' from Meta…';
  if (!after) dashboardMore.hidden = true;
  try {
    const query = after ? '?' + new URLSearchParams({ after }) : '';
    const { account, ads, next } = await request(connectionEndpoint + '/' + kind + query);
    if (ticket !== dashboardRequest) return;

    if (!after) {
      dashboardRows.replaceChildren();
      dashboardAdIds.clear();
    }
    dashboardAccount.textContent = account.name && account.name !== account.id ? account.name + ' · ' + account.id : account.id;
    dashboardAccount.hidden = false;
    const currency = new Intl.NumberFormat(undefined, { style: 'currency', currency: account.currency });
    for (const ad of ads) {
      if (dashboardAdIds.has(ad.id)) continue;
      dashboardAdIds.add(ad.id);
      const row = document.createElement('tr');
      row.setAttribute('role', 'row');
      const title = row.insertCell();
      title.setAttribute('role', 'cell');
      const detail = document.createElement('a');
      const url = new URL('https://www.facebook.com/adsmanager/manage/' + kind);
      url.search = new URLSearchParams({ act: account.id, [selected]: ad.id });
      detail.href = url.href;
      detail.textContent = ad.name;
      detail.target = '_blank';
      detail.rel = 'noopener noreferrer';
      title.append(detail);
      const delivery = row.insertCell();
      delivery.setAttribute('role', 'cell');
      showDelivery(delivery, ad);
      const spend = row.insertCell();
      const spendLabel = document.createElement('span');
      spendLabel.className = 'paid-ads-mobile-spend-label';
      spendLabel.setAttribute('aria-hidden', 'true');
      spendLabel.textContent = 'Lifetime spend';
      spend.append(spendLabel, ad.spend === null ? 'Unavailable' : currency.format(Number(ad.spend)));
      const actions = row.insertCell();
      actions.setAttribute('role', 'cell');
      renderAdControl(actions, delivery, ad, account.id, kind);
      if (kind === 'ads' && adPreviewDialog) {
        const previewButton = document.createElement('button');
        previewButton.type = 'button';
        previewButton.className = 'secondary';
        previewButton.textContent = 'Preview';
        previewButton.setAttribute('aria-label', 'Preview ' + ad.name);
        previewButton.onclick = () => openDashboardPreview(ad, url);
        actions.append(previewButton);
      }
      if (kind === 'adsets' || kind === 'ads') {
        const edit = document.createElement('button');
        edit.type = 'button';
        edit.className = 'secondary';
        edit.textContent = kind === 'ads' ? 'Edit creative' : 'Edit';
        edit.setAttribute('aria-label', edit.textContent + ' for ' + ad.name);
        edit.onclick = () => kind === 'ads' ? void openAdCreative(ad, account) : void openAdSetSettings(ad, account);
        actions.append(edit);
      }
      if (kind === 'ads' && ad.configuredStatus === 'PAUSED' && copyDialog && copyNew) {
        const copy = document.createElement('button');
        copy.type = 'button';
        copy.className = 'secondary';
        copy.textContent = 'Copy ad';
        copy.setAttribute('aria-label', 'Copy ad ' + ad.name);
        copy.onclick = () => openAdCopy(ad, account);
        actions.append(copy);
      }
      dashboardRows.append(row);
    }
    dashboardResults.hidden = dashboardAdIds.size === 0;
    dashboardNext = next;
    dashboardMore.hidden = !next;
    dashboardStatus.textContent = dashboardAdIds.size ? '' : 'No ' + plural + ' found in this Meta ad account.';
  } catch (error) {
    if (ticket === dashboardRequest) dashboardStatus.textContent = error.message;
  } finally {
    if (ticket === dashboardRequest) dashboardRefresh.disabled = dashboardMore.disabled = false;
  }
}

dashboardView.onchange = () => {
  dashboardRows.replaceChildren();
  dashboardResults.hidden = true;
  dashboardNext = null;
  void loadDashboard();
};
dashboardRefresh.onclick = () => void loadDashboard();
dashboardMore.onclick = () => { if (dashboardNext) void loadDashboard(dashboardNext); };

async function request(url, data) {
  const options = data ? { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) } : undefined;
  const response = await fetch(url, options);
  const result = await response.json();
  if (!response.ok) throw Object.assign(new Error(result.error || 'Could not open the ad preview.'), { status: response.status });
  return result;
}

function showDraft(draft) {
  if (!draft) return;
  for (const key of ['name', 'mediaId', 'caption', 'destination', 'country', 'ageMin', 'ageMax']) fields[key].value = draft[key];
  fields.budget.value = (draft.dailyBudgetCents / 100).toFixed(2);
  for (const checkbox of fields.placements) checkbox.checked = draft.placements.includes(checkbox.value);
  const placementNames = [...fields.placements].filter(input => input.checked).map(input => input.labels[0].textContent.trim());
  document.getElementById('paid-ad-summary').textContent =
    draft.name + ' · ' + fields.country.selectedOptions[0].textContent + ' · Ages ' + draft.ageMin + '–' + draft.ageMax +
    ' · $' + fields.budget.value + '/day planned · ' + placementNames.join(', ');
  document.getElementById('paid-ad-caption').textContent = draft.caption;
  const media = assets.get(draft.mediaId);
  const container = document.getElementById('paid-ad-media');
  container.replaceChildren();
  if (media) {
    const video = media.type === 'video/mp4';
    const creative = document.createElement(video ? 'video' : 'img');
    creative.alt = media.name;
    creative.width = 280;
    creative.src = '/api/media/' + encodeURIComponent(media.id);
    if (video) {
      creative.controls = true;
      creative.preload = 'none';
    }
    container.append(creative);
  }
  preview.hidden = false;
}

form.addEventListener('submit', async event => {
  event.preventDefault();
  const data = new FormData(form);
  button.disabled = true;
  try {
    const { draft } = await request(endpoint, {
      ...Object.fromEntries(data), placements: data.getAll('placements'), ageMin: Number(data.get('ageMin')),
      ageMax: Number(data.get('ageMax')), dailyBudgetCents: Math.round(Number(data.get('budget')) * 100)
    });
    showDraft(draft);
    void loadTest();
    status.textContent = 'Preview saved to this workspace. No ad was sent to Meta and no money was spent.';
  } catch (error) {
    status.textContent = error.message;
  } finally {
    button.disabled = false;
  }
});

Promise.all([request('/api/media'), request(endpoint)]).then(([{ items }, { draft }]) => {
  for (const item of items) {
    if (!['image/jpeg', 'video/mp4'].includes(item.type)) continue;
    assets.set(item.id, item);
    fields.mediaId.append(new Option(item.name, item.id));
  }
  showDraft(draft);
  void loadConnection();
}).catch(error => { status.textContent = error.message; });

function showTest({ account, test, ad, publishBlocked }) {
  publishAd.hidden = test?.status !== 'paused' || preview.hidden || Boolean(ad) || Boolean(publishBlocked);
  adStatus.textContent = ad?.paused
    ? 'Ad ' + ad.id + ' is paused.' + (ad.spend === null ? '' : ' Meta reports $' + Number(ad.spend).toFixed(2) + ' spent.')
    : ad ? 'Ad ' + ad.id + ' exists. Check its delivery status in Meta Ads Manager.'
      : publishBlocked ? 'Check Meta Ads Manager for the previous publish request before retrying.' : '';
  const retry = test?.status === 'check-ads-manager' && test.campaignId && !test.adSetId;
  createTest.hidden = (Boolean(test) && !retry) || preview.hidden;
  createTest.textContent = retry ? 'Retry paused ad set' : 'Create paused campaign and ad set';
  testStatus.textContent = account.name + ' · ' + account.id + (test?.status === 'paused'
    ? ' · Meta verified the campaign and ad set are paused.'
    : retry ? ' · Retry the ad set under the existing campaign.' : test ? ' · Check Ads Manager for the existing test before retrying.' : ' · Connected');
}

async function loadTest() {
  try {
    const result = await request(testEndpoint);
    testSection.hidden = false;
    showTest(result);
  }
  catch (error) {
    createTest.hidden = true;
    publishAd.hidden = true;
    testSection.hidden = error.status === 404;
    testStatus.textContent = error.message;
  }
}

createTest.onclick = async () => {
  createTest.disabled = true;
  try {
    const response = await fetch(testEndpoint, { method: 'POST' });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error + (result.code ? ' (Meta ' + [result.code, result.subcode].filter(Boolean).join('/') + ')' : ''));
    showTest(result);
  } catch (error) {
    await loadTest();
    testStatus.textContent = error.message;
  } finally { createTest.disabled = false; }
};

publishAd.onclick = async () => {
  publishAd.disabled = true;
  try {
    const response = await fetch(testEndpoint + '/publish', { method: 'POST' });
    const result = await response.json();
    if (!response.ok) {
      throw new Error(result.error + (result.code ? ' (Meta ' + [result.code, result.subcode].filter(Boolean).join('/') + ')' : ''));
    }
    await loadTest();
    void loadDashboard();
  } catch (error) {
    await loadTest();
    adStatus.textContent = error.message;
  } finally {
    publishAd.disabled = false;
  }
};

async function metaPost(path, data = {}) {
  const response = await fetch(connectionEndpoint + path, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data)
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error);
  return result;
}

async function loadConnection() {
  try {
    const { configured, connected, choices } = await request(connectionEndpoint);
    const outcome = new URLSearchParams(location.search).get('meta');
    const errors = {
      expired: 'The sign-in expired. Connect Meta again.',
      cancelled: 'Meta sign-in was cancelled.',
      permission: 'Meta did not grant ad account management. Check the app permissions.',
      'no-accounts': 'Meta returned no active ad accounts.',
      failed: 'Meta sign-in could not be verified.'
    };
    connectionStatus.textContent = errors[outcome] || (connected ? 'Connected to ' + connected.name + ' · ' + connected.id :
      configured ? 'Connect an ad account for this workspace.' : 'Meta sign-in is not configured for SocialForge yet.');
    connect.hidden = !configured;
    connect.textContent = connected ? 'Change Meta account' : 'Connect Meta';
    picker.hidden = choices.length === 0;
    picker.elements.id.replaceChildren(new Option('Choose an ad account', ''), ...choices.map(
      account => new Option(account.name + ' · ' + account.id + ' · ' + account.currency, account.id)));
    if (outcome) history.replaceState(null, '', '/paid-ads');
    dashboardRows.replaceChildren();
    dashboardAdIds.clear();
    dashboardResults.hidden = dashboardAccount.hidden = true;
    dashboardNext = null;
    dashboardMore.hidden = true;
    document.getElementById('ads-dashboard-view-label').hidden = !connected;
    if (connected) {
      void loadDashboard();
      void loadTest();
    } else {
      dashboardRequest++;
      dashboardRefresh.hidden = true;
      dashboardStatus.textContent = 'Connect a Meta ad account to see its ads and spend.';
    }
  } catch (error) { connectionStatus.textContent = error.message; }
}

connect.onclick = async () => {
  connect.disabled = true;
  try { location.assign((await metaPost('/start')).authorize); }
  catch (error) { connectionStatus.textContent = error.message; }
  finally { connect.disabled = false; }
};

picker.onsubmit = async event => {
  event.preventDefault();
  event.submitter.disabled = true;
  try { await metaPost('/select', { id: picker.elements.id.value }); await loadConnection(); }
  catch (error) { connectionStatus.textContent = error.message; }
  finally { event.submitter.disabled = false; }
};
