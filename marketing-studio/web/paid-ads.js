const form = document.getElementById('paid-ad-form');
const status = document.getElementById('paid-ad-status');
const preview = document.getElementById('paid-ad-preview');
const button = form.querySelector('button');
const fields = form.elements;
const endpoint = '/api/paid-ad-draft';
const testEndpoint = endpoint + '/paused-test';
const testStatus = document.getElementById('meta-test-status');
const createTest = document.getElementById('meta-test-create');
const assets = new Map();

async function request(url, data) {
  const options = data ? { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) } : undefined;
  const response = await fetch(url, options);
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'Could not open the ad preview.');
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
  void loadTest();
}).catch(error => { status.textContent = error.message; });

function showTest({ account, test }) {
  createTest.hidden = Boolean(test) || preview.hidden;
  testStatus.textContent = account.name + ' · ' + account.id + (test?.status === 'paused'
    ? ' · Meta verified the campaign and ad set are paused.'
    : test ? ' · Check Ads Manager for the existing test before retrying.' : ' · Connected');
}

async function loadTest() {
  try { showTest(await request(testEndpoint)); }
  catch (error) {
    createTest.hidden = true;
    testStatus.textContent = error.message;
  }
}

createTest.onclick = async () => {
  createTest.disabled = true;
  try {
    const response = await fetch(testEndpoint, { method: 'POST' });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error + (result.code ? ' (Meta ' + result.code + ')' : ''));
    showTest(result);
  } catch (error) {
    testStatus.textContent = error.message;
    createTest.hidden = true;
  } finally { createTest.disabled = false; }
};
