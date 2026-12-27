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
    if (connected) void loadTest();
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
