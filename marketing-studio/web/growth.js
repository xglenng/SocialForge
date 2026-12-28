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
