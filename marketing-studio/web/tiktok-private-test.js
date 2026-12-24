const el = id => document.getElementById(id);
const api = '/api/tiktok-private-test';
const status = message => { el('status').textContent = message; };
const form = el('publish');
let drafts = [];
let pending;

async function request(path, body) {
  const options = body ? {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
  } : { cache: 'no-store' };
  const response = await fetch(api + path, options);
  const data = await response.json();
  if (!response.ok) throw new Error(data.error + (data.code ? ' (' + data.code + ')' : ''));
  return data;
}

async function run(action) {
  try { await action(); }
  catch (error) { status(error.message); }
}

function showDraft() {
  const draft = drafts.find(item => item.id === el('draft').value);
  el('caption').value = draft?.caption ?? '';
  el('photo').hidden = !draft;
  if (draft) el('photo').src = '/api/media/' + encodeURIComponent(draft.media);
  else el('photo').removeAttribute('src');
  el('consent').checked = false;
}

async function load() {
  const response = await request('/connection');
  pending = response.pending;
  el('confirm').hidden = !pending;
  if (pending) {
    el('candidate').textContent = 'Link ' + pending.name + ' to this sandbox?';
    return;
  }
  el('connect').hidden = false;
  if (!response.connection) {
    status('Connect Maia’s sandbox TikTok account to continue.');
    return;
  }
  const creator = await request('/creator');
  el('creator').textContent = 'Posting to @' + creator.username;
  el('comments').disabled = creator.commentDisabled;
  ({ drafts } = await request('/drafts'));
  el('draft').replaceChildren(new Option('Choose a photo draft', ''), ...drafts.map(draft => new Option(draft.title, draft.id)));
  form.hidden = false;
  status(drafts.length ? '' : 'Approve a photo draft in Maia Front Desk to run the test.');
}

el('connect').onclick = () => run(async () => {
  const { authorize } = await request('/connection/start', {});
  location.assign(authorize);
});
for (const id of ['link', 'cancel']) {
  el(id).onclick = () => run(async () => {
    await request('/connection/confirm', { id: pending.id, confirm: id === 'link' });
    await load();
  });
}
el('draft').onchange = showDraft;
el('check').onclick = () => run(async () => {
  const result = await request('/status?draft=' + encodeURIComponent(el('draft').value));
  status(result.status === 'PUBLISH_COMPLETE' ? 'TikTok confirmed the Only me photo was published.' :
    result.status === 'FAILED' ? 'TikTok reported a publishing failure' + (result.reason ? ' (' + result.reason + ').' : '.') :
      'TikTok is still processing the photo.');
});
form.onsubmit = event => {
  event.preventDefault();
  const button = event.submitter;
  button.disabled = true;
  void run(async () => {
    try {
      await request('/publish', {
        draft: el('draft').value, caption: el('caption').value, privacy: el('privacy').value,
        consent: el('consent').checked, disableComment: !el('comments').checked,
        ownBrand: el('brand').checked, aiGenerated: el('ai').checked
      });
      status('TikTok accepted the Only me test. Use Check TikTok status to verify publication.');
    } finally { button.disabled = false; }
  });
};
void run(load);
