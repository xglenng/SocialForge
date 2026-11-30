const form = document.getElementById('auto-settings');
const fields = document.getElementById('auto-fields');
const save = document.getElementById('auto-save');
const pause = document.getElementById('auto-pause');
const message = document.getElementById('auto-message');
const state = document.getElementById('auto-state');
const weeks = document.getElementById('auto-weeks');
const timezone = form.elements.timezone;
const localZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
for (const zone of new Set([localZone, 'UTC', ...(Intl.supportedValuesOf?.('timeZone') ?? [])])) {
  timezone.add(new Option(zone.replaceAll('_', ' '), zone));
}
timezone.value = localZone;

let setup;
async function request(settings) {
  const response = await fetch('/api/auto-posting', settings ? {
    method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(settings)
  } : { cache: 'no-store' });
  if (response.status === 401) {
    location.assign('/account');
    return null;
  }
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Could not open Auto Posting.');
  return data;
}

function render(data, populate = true) {
  setup = data.settings;
  if (setup && populate) {
    if (!Array.from(timezone.options).some(option => option.value === setup.timezone)) {
      timezone.add(new Option(setup.timezone, setup.timezone));
    }
    for (const field of fields.querySelectorAll('input, textarea, select')) {
      const value = setup[field.name];
      if (field.type === 'checkbox') field.checked = value.includes(field.value);
      else field.value = value;
    }
  }
  const channels = data.channels ?? [];
  const connected = setup?.channels.some(channel => channels.includes(channel));
  state.textContent = setup?.enabled ? (connected ? 'Weekly drafting on' : 'Needs connection') : setup ? 'Paused' : 'Not configured';
  state.classList.toggle('scheduled', Boolean(setup?.enabled && connected));
  save.textContent = setup?.enabled ? 'Save preferences' : 'Start weekly drafting';
  pause.hidden = !setup?.enabled;
  const prepared = new Map(data.weeks.map(week => [week.start, week.count]));
  const upcoming = setup?.enabled ? data.upcoming.map(week => week.start) : [];
  const dates = [...new Set([...data.weeks.slice(0,1).map(week => week.start), ...upcoming])].sort();
  const formatter = new Intl.DateTimeFormat(undefined, { month:'short', day:'numeric', timeZone:'UTC' });
  weeks.replaceChildren(...dates.map(start => {
    const row = document.createElement('li');
    const heading = document.createElement('strong');
    heading.textContent = 'Week of ' + formatter.format(new Date(start));
    const label = document.createElement('span');
    const count = prepared.get(start);
    label.textContent = count ? count + (count === 1 ? ' draft prepared' : ' drafts prepared') : 'Waiting to draft';
    row.append(heading, label);
    return row;
  }));
  if (!dates.length) {
    const empty = document.createElement('li');
    empty.textContent = 'Your weekly plan will appear here when drafting starts.';
    weeks.append(empty);
  }
}

async function submit(settings) {
  fields.disabled = save.disabled = pause.disabled = true;
  message.textContent = 'Saving…';
  try {
    const data = await request(settings);
    if (!data) return;
    render(data);
    message.textContent = settings.enabled ? 'Preferences saved. They apply to weeks that haven’t been drafted.' :
      'Weekly drafting paused. Prepared drafts are still in your calendar.';
  } catch (error) {
    message.textContent = error.message;
  } finally {
    fields.disabled = save.disabled = pause.disabled = false;
  }
}

form.addEventListener('submit', event => {
  event.preventDefault();
  const input = new FormData(form);
  const settings = Object.fromEntries(input);
  for (const key of ['channels', 'formats', 'directions']) {
    settings[key] = input.getAll(key);
    if (!settings[key].length) {
      message.textContent = 'Choose at least one channel, format, and content direction.';
      return;
    }
  }
  settings.frequency = Number(settings.frequency);
  void submit({ ...settings, enabled:true });
});
pause.addEventListener('click', () => void submit({ ...setup, enabled:false }));
request().then(data => {
  if (!data) return;
  render(data);
  fields.disabled = save.disabled = false;
}).catch(error => { message.textContent = error.message; });
