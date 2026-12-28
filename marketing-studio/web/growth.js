const form = document.getElementById('growth-settings');
const controls = form.querySelector('fieldset');
const status = document.getElementById('growth-status');
const activity = document.getElementById('growth-activity');
const { objective, audience, mix } = form.elements;

async function request(options) {
  const response = await fetch('/api/growth', options);
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'Growth strategy could not be loaded.');
  return result;
}

try {
  const data = await request();
  objective.value = data.settings.objective;
  audience.value = data.settings.audience;
  for (const [index, input] of Array.from(mix).entries()) input.value = data.settings.mix[index];
  for (const entry of data.activity) {
    const row = activity.insertRow();
    const header = document.createElement('th');
    header.scope = 'row';
    header.textContent = entry.platform === 'instagram' ? 'Instagram' : 'Facebook';
    row.append(header);
    row.insertCell().textContent = entry.recent;
    row.insertCell().textContent = entry.total;
  }
  document.getElementById('growth-activity-note').hidden = !data.activity.some(entry => entry.undated > 0);
  const publishingList = document.getElementById('growth-publishing-list');
  const labels = { retrying: 'Retry scheduled', 'waiting-for-platform': 'Waiting for the platform',
    'needs-attention': 'Needs attention' };
  for (const job of data.publishing) {
    const item = document.createElement('li');
    const platform = job.platform === 'instagram' ? 'Instagram' : 'Facebook';
    item.textContent = platform + ' · ' + new Date(job.at).toLocaleString() + ' · ' + labels[job.state];
    publishingList.append(item);
  }
  document.getElementById('growth-publishing').hidden = !data.publishing.length;
  controls.disabled = false;
  status.textContent = '';
} catch (error) {
  status.textContent = error.message;
}

form.addEventListener('submit', async event => {
  event.preventDefault();
  const settings = { objective: objective.value, audience: audience.value,
    mix: Array.from(mix, input => input.valueAsNumber) };
  controls.disabled = true;
  status.textContent = 'Saving strategy…';
  try {
    await request({ method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(settings) });
    status.textContent = 'Strategy saved for the next AI campaign.';
  } catch (error) {
    status.textContent = error.message;
  } finally {
    controls.disabled = false;
  }
});

const draftButton = document.getElementById('generate-growth-drafts');
const draftStatus = document.getElementById('growth-draft-status');
const previewContainer = document.getElementById('growth-draft-preview');

const saveDrafts = document.getElementById('save-growth-drafts');
const openLibrary = document.getElementById('open-growth-library');
let draftedAt;
let saving = false;

saveDrafts.onclick = async () => {
  if (!draftedAt || saving) return;
  saving = saveDrafts.disabled = draftButton.disabled = true;
  draftStatus.textContent = 'Saving drafts to the Content Library…';
  try {
    const response = await fetch('/api/growth/drafts/save', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ draftedAt })
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Could not save Growth drafts.');
    draftStatus.textContent = result.count + ' drafts saved to the Content Library.';
    saveDrafts.hidden = true;
    openLibrary.hidden = false;
  } catch (error) {
    draftStatus.textContent = error.message;
  } finally {
    saving = saveDrafts.disabled = draftButton.disabled = false;
  }
};

async function draftRequest(options) {
  const response = await fetch('/api/growth/drafts', options);
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Could not load Growth drafts.');
  return data;
}

function displayDraftPreview(data) {
  draftButton.textContent = 'Generate draft week · ' + data.cost + ' credits';
  if (!data.preview) return;
  const { growth, drafts, libraryIds } = data.preview;
  draftedAt = data.preview.draftedAt;
  saveDrafts.hidden = Boolean(libraryIds);
  openLibrary.hidden = !libraryIds;
  const heading = document.createElement('h3');
  heading.textContent = 'Audience';
  const audienceText = document.createElement('p');
  audienceText.textContent = growth.audience;
  const list = document.createElement('ol');
  for (const draft of drafts) {
    const item = document.createElement('li');
    const title = document.createElement('strong');
    title.textContent = draft[2];
    const pillar = document.createElement('small');
    pillar.textContent = draft[7];
    const caption = document.createElement('p');
    caption.textContent = draft[3];
    item.append(pillar, title, caption);
    list.append(item);
  }
  previewContainer.replaceChildren(heading, audienceText, list);
}

try {
  displayDraftPreview(await draftRequest());
  draftButton.disabled = false;
} catch (error) {
  draftStatus.textContent = error.message;
}

draftButton.onclick = async () => {
  draftButton.disabled = saveDrafts.disabled = true;
  draftStatus.textContent = 'Generating a draft week…';
  try {
    displayDraftPreview(await draftRequest({ method: 'POST' }));
    draftStatus.textContent = 'Drafts saved here for review.';
  } catch (error) {
    draftStatus.textContent = error.message;
  } finally {
    draftButton.disabled = saveDrafts.disabled = false;
  }
};
