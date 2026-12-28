import { instagramCaption } from './caption-hashtags.js?v=1';
import { animatedStoryPlan, checkAnimatedStoryPlan, animatedStoryEstimate, storyNeedsAttachment, storyFootageDuration, requiresVideoScreenCapture, animatedReelOptions, animatedReelStoryboard, brandedVideoDirection, reelCreditCost, campaignTimingGroup, instagramStoryParent, isImmediatePost, campaignPeriods, canBundle, compatibleChannels, creatorScheduleKey, destinationsFor, draftSlot, maxCampaignDrafts, preserveApprovedPosts, removeCampaignDrafts } from './campaign-refresh.js?v=phone-proof';

const icons = {
  plus: '<path d="M12 5v14M5 12h14"/>',
  download: '<path d="M12 4v12m-4-4 4 4 4-4M4 16v4h16v-4"/>',
  trash: '<path d="M3 6h18M9 6V3h6v3m4 0-1 15H6L5 6m5 4v7m4-7v7"/>',
  upload: '<path d="M12 16V4m-4 4 4-4 4 4M4 16v4h16v-4"/>',
  wand: '<path d="m4 20 2 2L20 8l-2-2L4 20Zm10-10 2 2M5 3v6M2 6h6m11 8v5m-2.5-2.5h5M12 2v4m-2-2h4"/>',
  credits: '<circle cx="15" cy="8" r="5"/><path d="M15 6v4M9 12a5 5 0 1 0 6 6m-7-4v4"/>',
  minus: '<path d="M6 12h12"/>',
  more: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/>',
  layers: '<path d="m12 3 9 5-9 5-9-5 9-5Zm-9 9 9 5 9-5M3 16l9 5 9-5"/>',
  globe: '<circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h1M3 12h1M3 18h1"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  instagram: '<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><path d="M17 7h.1"/>',
  facebook: '<path d="M14 21v-8h3l1-4h-4V7a2 2 0 0 1 2-2h2V2h-3a5 5 0 0 0-5 5v2H7v4h3v8"/>',
  video: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m10 9 5 3-5 3V9Z"/>',
  image: '<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m3 17 5-5 4 4 3-3 6 5"/>',
  story: '<rect x="6" y="2" width="12" height="20" rx="3"/><path d="M12 7v6m-3-3h6m-4 8h2"/>',
  email: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',
  tiktok: '<path d="M12 4v12a4 4 0 1 1-4-4m4-8c0 4 3 6 7 6"/>',
  social: '<path d="M20 11a7 7 0 0 1-7 7H8l-4 3v-6a7 7 0 0 1 6-11h3a7 7 0 0 1 7 7Z"/><path d="M8 11h8"/>',
  draft: '<path d="M6 3h8l4 4v14H6zM14 3v5h4M9 13h6m-6 4h6"/>',
  arrowRight: '<path d="M4 12h15m-6-6 6 6-6 6"/>',
  eye: '<path d="M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6S2 12 2 12Z"/><circle cx="12" cy="12" r="2.5"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>'
};
const icon = name => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + icons[name] + '</svg>';
document.querySelectorAll('[data-icon]').forEach(node => node.innerHTML = icon(node.dataset.icon));
const el = id => document.getElementById(id);
const channels = {
  instagram: ['Instagram', 'Instagram Reel'], facebook: ['Facebook', 'Facebook Page post'],
  video: ['Video', 'Promotional video'], email: ['Email', 'Email campaign'], tiktok: ['TikTok', 'TikTok video'], social: ['Social', 'Legacy post']
};
const labels = { reel:'Instagram Reel', carousel:'Instagram carousel', graphic:'Instagram graphic', story:'Instagram Story' };
const draftLabel = asset => asset[1] === 'instagram' && labels[asset[6]] ? labels[asset[6]] : channels[asset[1]][1];
const createFormats = {
  photo: { label:'Instagram photo', hint:'A single image and caption', channel:'instagram', format:'graphic' },
  carousel: { label:'Instagram carousel', hint:'A sequence of images', channel:'instagram', format:'carousel' },
  reel: { label:'Instagram Reel', hint:'A vertical clip and caption', channel:'instagram', format:'reel' },
  story: { label:'Instagram Story', hint:'A short update or interactive idea', channel:'instagram', format:'story' },
  facebook: { label:'Facebook Page post', hint:'An organic Page update', channel:'facebook', format:'graphic' },
  tiktok: { label:'TikTok video', hint:'A vertical video concept', channel:'tiktok', format:'reel' },
  facebookReel: { label:'Facebook Reel', channel:'facebook', format:'reel' },
  tiktokPhoto: { label:'TikTok photo', channel:'tiktok', format:'graphic' },
  tiktokCarousel: { label:'TikTok photo carousel', channel:'tiktok', format:'carousel' }
};
const studioAssets = [
  [2, 'instagram', 'From reference to fine-line tattoo', 'A few images, a placement idea, and a note about what draws you to the design are enough to start the conversation.', 'Show approved references, a sketch, and a finished piece with permission. End on the tattoo request link.', 'tattoo'],
  [4, 'facebook', 'Custom tattoos in St. George', 'Have an idea for a piece? Share your references, preferred placement, and timing with Embellished Studios.', 'Headline: Start your custom tattoo request. CTA: Learn more.', 'tattoo'],
  [6, 'video', 'Inside Embellished Studios', 'Get to know our appointment-only tattoo and piercing studio in St. George, Utah.', 'Film the studio entrance, the design desk, and jewelry displays. Close on the studio website.', 'contact'],
  [8, 'email', 'Let’s talk about your next tattoo', 'Hi there, if you’ve been saving ideas for a custom tattoo, we’d love to see what inspires you. Send a request with placement, size, and reference photos so we can talk through the next step.', 'Subject: Let’s talk about your next tattoo\nPreview text: A short checklist for your request.', 'tattoo'],
  [10, 'tiktok', 'Thinking about a curated ear?', 'Tell us which placements you’re considering and what jewelry styles you like. We can talk through options together.', '', 'piercing'],
  [12, 'instagram', 'What to include in a piercing request', 'Share the piercing you have in mind and your preferred timing to get the conversation started.', 'Film jewelry close-ups and a screen recording of the public request page without entering personal information.', 'piercing'],
  [15, 'facebook', 'Plan your next piercing', 'Explore ear and body piercing at Embellished Studios in St. George. Start with a request so we can discuss placement and suitability.', 'Headline: Explore a new piercing. CTA: Learn more.', 'piercing'],
  [17, 'tiktok', 'From idea to appointment', 'Sending a request starts a conversation about your design, placement, and timing. The studio follows up with next steps.', '', 'tattoo'],
  [19, 'video', 'A closer look at studio education', 'Curious about tattoo and piercing apprenticeships? Explore how Embellished Studios approaches learning in a working studio.', 'Film approved classroom materials, a setup demonstration, and a short introduction. Link to the training page.', 'training'],
  [22, 'email', 'Planning your first piercing?', 'Hi there, if a new piercing is on your list, tell us which placement you’re considering and when you’d like to visit. We’ll follow up to talk through your options and next steps.', 'Subject: Planning your first piercing?\nPreview text: What to include in your appointment request.', 'piercing'],
  [26, 'tiktok', 'Thank you, St. George', 'Thank you to everyone who trusted us with a tattoo or piercing this year. We appreciate you sharing your ideas and stories with us.', '', 'contact'],
  [29, 'instagram', 'Start a tattoo inspiration board', 'Save references that show line style, placement, and the scale you like. Bring them together in your tattoo request when you’re ready.', 'Show three mood-board categories on screen. End on the tattoo request link.', 'tattoo']
];
const defaultHost = 'embellishedstudios.com';
const defaultBusiness = 'Embellished Studios';
const storageKey = 'socialforge-embellished-v1';
// Keep existing drafts when a browser upgrades from the original brand.
const legacyStorageKey = 'virello-embellished-v1';
const studioLinks = {
  tattoo: 'https://www.embellishedstudios.com/tattoo-request-form/',
  piercing: 'https://www.embellishedstudios.com/piercing-request-form/',
  training: 'https://www.embellishedstudios.com/piercing-trainings/',
  contact: 'https://www.embellishedstudios.com/contact/'
};
const campaignMonth = new Date(2026, 11, 1);
function loadCampaign() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) ?? localStorage.getItem(legacyStorageKey));
    if (saved && Array.isArray(saved.scheduled)) return saved;
  } catch {}
  return { source: null, scheduled: [] };
}
let workspace = 'embellished-studios';
let profile = null;
let campaign = loadCampaign();
let storageMode = 'checking';
let version = 0;
let generationUsage;
let usageRefreshTimer;
let busy = false;
function originalDrafts() {
  return campaign.drafts ?? (profile ? [] : studioAssets.filter(asset => !campaign.source || campaign.source.links[asset[5]]));
}
function getAssets() {
  return originalDrafts().map((asset, index) => {
    const edit = campaign.edits?.[index];
    return edit ? [asset[0], asset[1], ...edit, ...asset.slice(5)] : asset;
  });
}
let assets = getAssets();
const workspaceViews = new Map([['/recipes','recipes'], ['/competitors','competitors']]);
let view = workspaceViews.get(location.pathname) ?? 'overview';
let display = 'list';
let filter = 'all';
let libraryQuery = '';
let libraryFormat = 'all';
let activeAsset;
let toastTimer;
let calendarDate = new Date(campaignMonth);
const selectedItems = new Set();
const titles = { overview:'Overview', calendar:'Content calendar', library:'Content library', inspiration:'Inspiration library', recipes:'Runway recipes', competitors:'Competitors' };
const safe = value => String(value).replace(/[&<>"']/g, character => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[character]);
const eventTime = (asset, index) => new Date(campaign.planDates?.[index] ?? Date.UTC(2026, 11, asset[0], 16));
const formatDate = (asset, index) => new Intl.DateTimeFormat('en-US', {
  month:'short', day:'numeric', year:'numeric', hour:'numeric', minute:'2-digit', timeZoneName:'short'
}).format(eventTime(asset, index));
function localInputValue(date) {
  const shifted = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return shifted.toISOString().slice(0, 16);
}
const business = () => profile?.name ?? defaultBusiness;
const isImmediate = index => isImmediatePost(campaign, index);
const plannedIndices = () => campaign.scheduled.filter(index => !isImmediate(index));
const isScheduled = index => !isImmediate(index) && campaign.scheduled.includes(index);
const isDashboardHidden = index => campaign.dashboardHidden?.includes(index) ?? false;
const isCalendarHidden = index => campaign.calendarHidden?.includes(index) ?? false;
const restoreCalendarItems = indices => (campaign.calendarHidden ?? []).filter(index => !indices.includes(index));
const isApproved = index => campaign.approved?.includes(index) ?? false;
const scheduledPublication = index => assets[index] && campaign.creatorSchedule?.[creatorScheduleKey(assets[index])];
const statusLabel = index => [isApproved(index) ? 'Approved' : 'Draft',
  ...(isImmediate(index) ? ['Ready to post now'] : isScheduled(index)
    ? [scheduledPublication(index) ? 'Publishing scheduled' : 'Planned'] : [])].join(' · ');
const isBundled = index => campaign.bundles?.[index] === true;
const postChannels = index => destinationsFor(campaign, assets[index], index);
const channelLabel = index => postChannels(index).length > 1
  ? postChannels(index).map(channel => channels[channel][0]).join(' + ') : draftLabel(assets[index]);
function channelIcons(index, companionStory = null) {
  const destinations = postChannels(index).map(channel => [channel, assets[index][6] === 'story' && channel === 'instagram'
    ? labels.story : channels[channel][0]]);
  if (companionStory !== null) destinations.push(['story', labels.story]);
  return '<span class="post-channel-icons">' + destinations.map(([channel, label]) =>
    '<span class="channel-icon ' + channel + '" role="img" aria-label="' + safe(label) +
    '" title="' + safe(label) + '">' + icon(channel === 'instagram' && assets[index][6] === 'story' ? 'story' : channel) +
    '</span>').join('') + '</span>';
}
const items = () => assets.map((asset, index) => ({asset, index})).filter(({asset,index}) => {
  if (view === 'overview' && display === 'list' && isDashboardHidden(index)) return false;
  const channelMatches = filter === 'all' || postChannels(index).includes(filter);
  if (!channelMatches || view !== 'library' || display === 'calendar') return channelMatches;
  const attached = campaign.media?.[index]?.format;
  const format = asset[6] === 'story' ? 'story' : asset[1] === 'email' ? 'email' :
    attached === 'photo' ? 'image' : attached || (asset[6] === 'graphic' ? 'image' : asset[6]) ||
    (['instagram','tiktok','video'].includes(asset[1]) ? 'reel' : 'image');
  return (libraryFormat === 'all' || format === libraryFormat) && asset.slice(2, 4).some(text => text.toLowerCase().includes(libraryQuery));
});
function setCampaign(next) {
  campaign = next;
  assets = getAssets();
  for (const index of selectedItems) if (!assets[index]) selectedItems.delete(index);
  if (!profile) {
    try { localStorage.setItem(storageKey, JSON.stringify(campaign)); }
    catch {}
  }
  render();
  showSource();
}

function setStorageMode(mode, message) {
  storageMode = mode;
  el('storage-status').textContent = message;
  updateControls();
}

const campaignOptionsDialog = el('campaign-options-dialog');
const campaignOptionsForm = el('generate-form');
const campaignLength = campaignOptionsForm.elements.period;
const campaignImages = el('campaign-suggest-images');
const campaignReels = el('campaign-generate-reels');
const selectedCampaignPeriod = () => campaignPeriods[campaignLength.value];
const monthCreditLabel = el('generate-month-credits');
monthCreditLabel.textContent = campaignPeriods.month.credits + ' credits for 1 month';

function campaignQuote() {
  const {credits,drafts} = selectedCampaignPeriod();
  const reelOption = campaignLength.value === 'month' ? generationUsage?.campaignReels : null;
  const reelCount = campaignReels.checked ? reelOption?.count ?? 0 : 0;
  const imageCount = campaignImages.checked ? drafts-reelCount : 0;
  const imageCost = generationUsage?.costs?.image ?? 5;
  const reelCost = reelCount * (reelOption?.credits ?? 0);
  return { credits,reelOption,reelCount,reelCost,imageCount,imageCost,maxCost:credits+reelCost+imageCount*imageCost };
}

function updateCampaignQuote() {
  const {credits,reelOption,reelCount,reelCost,imageCount,imageCost,maxCost} = campaignQuote();
  el('campaign-reels-option').hidden = !reelOption;
  campaignReels.disabled = busy || !reelOption;
  if (reelOption) el('campaign-reels-detail').textContent = 'Up to '+reelOption.count+' vertical ' +
    reelOption.seconds+'-second videos · '+reelOption.credits+' credits per Reel saved';
  const balance = generationUsage?.creditsRemaining;
  const minimum = reelCount ? maxCost : credits;
  const canGenerate = Number.isFinite(balance) && balance >= minimum;
  const affordableImages = canGenerate ? Math.min(imageCount,Math.floor((balance-credits-reelCost)/imageCost)) : 0;
  const count = new Intl.NumberFormat();
  const components = [count.format(credits)+' for copy'];
  if (reelCount) components.push(count.format(reelCost)+' for up to '+reelCount+' Reels');
  if (imageCount) components.push(count.format(imageCount*imageCost)+' for up to '+imageCount+' images');
  const estimate = (reelCount || imageCount ? 'Up to ' : '')+count.format(maxCost);
  let quote = estimate+' credits total ('+components.join(' + ')+').';
  if (Number.isFinite(balance) && balance < minimum) quote += ' You need '+count.format(minimum-balance)+' more credits.';
  else if (Number.isFinite(balance) && balance < maxCost) quote += ' Only the images your balance can cover will be generated.';
  el('campaign-credit-balance').textContent = Number.isFinite(balance) ? count.format(balance) : '—';
  el('campaign-credit-estimate').textContent = estimate;
  el('campaign-credit-after').textContent = canGenerate
    ? (reelCount || affordableImages ? 'At least ' : '')+count.format(balance-credits-reelCost-affordableImages*imageCost) : '—';
  el('campaign-credit-cost').textContent = quote;
  el('confirm-generate').textContent = 'Generate · '+estimate.toLowerCase()+' credits';
  el('campaign-replace-warning').hidden = !assets.some((draft, index) => !draft[8] &&
    !campaign.approved?.includes(index) && !campaign.media?.[index]?.approved && !campaign.bundles?.[index] && !campaign.immediate?.[index]);
}

function updateControls() {
  const blocked = busy || storageMode === 'checking' || storageMode === 'unavailable';
  const generationBlocked = blocked || storageMode !== 'shared' || Boolean(generationUsage?.campaignPending) ||
    (campaign.mediaPreparation?.reels && campaign.mediaPreparation.status === 'running');
  document.querySelector('#open-generate-form button').disabled = generationBlocked;
  const quote = campaignQuote();
  el('confirm-generate').disabled = generationBlocked ||
    generationUsage?.creditsRemaining < (quote.reelCount ? quote.maxCost : quote.credits);
  for (const option of campaignLength) option.disabled = busy;
  campaignImages.disabled = busy;
  updateCampaignQuote();
  el('retry-campaign-media').disabled = blocked;
  el('create-post').disabled = blocked || storageMode !== 'shared';
  el('open-asset-page').disabled = blocked || storageMode !== 'shared';
  el('adapt-ad').disabled = el('create-post').disabled;
  document.querySelectorAll('[data-idea]').forEach(button => { button.disabled = el('create-post').disabled; });
  el('schedule').disabled = blocked || assets.every((_, index) => isCalendarHidden(index) || isImmediate(index) || isScheduled(index));
  for (const id of ['calendar-visibility', 'schedule-asset', 'approve-asset', 'edit-asset', 'save-draft', 'reschedule-asset', 'review-add-to-plan', 'approve-media', 'asset-media', 'generate-media', 'create-video-reel', 'build-reel', 'remove-attachments', 'toggle-bundle', 'save-date']) {
    const button = el(id);
    if (button) button.disabled = blocked;
  }
  updateMediaTools();
}

async function save(next, prepareMedia = false, generationToken, reelRequest) {
  if (storageMode === 'browser') {
    setCampaign(next);
    return true;
  }
  const response = await fetch('/api/campaign-state', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ version, campaign: next, prepareMedia, generationToken, reelRequest }),
    signal: AbortSignal.timeout(15000)
  });
  if (!response.ok && response.status !== 409) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.error ?? 'Could not save the campaign.');
  }
  const saved = await response.json();
  version = saved.version;
  setCampaign(saved.campaign);
  if (response.status === 409) {
    el('preview').close();
    announce('The campaign changed on another device. The latest version is loaded. Try your change again.');
    return false;
  }
  return true;
}

async function initializeStorage() {
  try {
    const response = await fetch('/api/campaign-state', { cache: 'no-store', signal: AbortSignal.timeout(15000) });
    if (response.status === 404) {
      setStorageMode('browser', 'Saved on this device');
      return;
    }
    if (!response.ok) throw new Error('Could not open campaign storage');
    const saved = await response.json();
    version = saved.version;
    postedCalendarDrafts = new Map(saved.postedByDraft ?? []);
    if (saved.campaign) setCampaign(saved.campaign);
    else if (campaign.source || campaign.drafts || campaign.scheduled.length || campaign.approved?.length || Object.keys(campaign.edits ?? {}).length) await save(campaign);
    setStorageMode('shared', 'Shared campaign');
    void loadGenerationUsage();
    render();
    watchCampaignMedia();
  } catch {
    setStorageMode('unavailable', 'Storage unavailable · refresh to retry');
  }
}

async function updateCampaign(changes) {
  if (busy || !['shared', 'browser'].includes(storageMode)) return false;
  busy = true;
  updateControls();
  try {
    return await save({ ...campaign, ...changes });
  } catch (error) {
    announce(error.message || 'Could not save the change.', 'error');
    return false;
  } finally {
    busy = false;
    updateControls();
  }
}
function announce(message, tone = '') {
  clearTimeout(toastTimer);
  const toast = el('toast');
  const previewDialog = el('preview');
  const host = previewDialog.open ? previewDialog : document.body;
  if (toast.parentElement !== host) host.append(toast);
  toast.dataset.tone = tone;
  toast.textContent = message;
  toastTimer = setTimeout(() => { toast.textContent = ''; }, tone ? 6500 : 3600);
}
const ideaTemplates = [
  { format: 'reel', title: 'Show the process', goal: 'work', preview: ['process', 'A florist trimming greenery'], hook: 'Ever wondered how it works? Here’s a quick look behind the scenes.',
    direction: 'Open on the end result, show three short steps, then close with the next step.' },
  { format: 'carousel', title: 'Three things to know', goal: 'tips', preview: ['tips', 'Three numbered flower-care carousel slides'], hook: 'Start here if you’re weighing your options. Save this for later.',
    direction: 'Use one slide per tip. Start with a question and end with a concrete action.' },
  { format: 'photo', title: 'Before and after', goal: 'results', preview: ['before-after', 'The same living room before and after tidying'], hook: 'Here’s what changed and how we got there.',
    direction: 'Show a real comparison using approved visuals. Explain the change without promising identical results.' },
  { format: 'carousel', title: 'Answer a common question', goal: 'tips', preview: ['faq', 'A question mark framed by flowers'], hook: 'We hear this question a lot. Here’s what to consider before you decide.',
    direction: 'Put a real customer question on the cover, then give a short answer and an example.' },
  { format: 'reel', title: 'A day behind the scenes', goal: 'work', preview: ['behind-scenes', 'A coffee shop owner pouring a cappuccino'], hook: 'Come along for a quick look at what goes into the work.',
    direction: 'Capture three candid moments from a real workday. Keep customer details private.' },
  { format: 'photo', title: 'Customer spotlight', goal: 'people', preview: ['spotlight', 'A smiling salon customer'], hook: 'A closer look at a recent project and what mattered most to the customer.',
    direction: 'Use an approved customer image or quote. Add details from a real project with permission.' },
  {"goal": "offers", "format": "photo", "title": "A limited-time offer", "preview": ["offer", "Skincare products on a display pedestal"], "hook": "Here’s an offer worth a closer look.", "direction": "Lead with the offer and add the real dates, terms, and booking link."},
  {"goal": "launches", "format": "reel", "title": "Introduce a new service", "preview": ["launch", "A green coffee cup on a mint display"], "hook": "Something new is here. Take a look.", "direction": "Show the new service in action and explain how customers can book it."},
  {"goal": "people", "format": "photo", "title": "Meet the team", "preview": ["team", "Two team members in a woodworking studio"], "hook": "Meet the people behind the work.", "direction": "Use a real team photo with permission and include one detail about each person."},
  {"goal": "local", "format": "carousel", "title": "Plan a local event post", "preview": ["market", "An outdoor neighborhood market with lights"], "hook": "Save the date. We’d love to see you there.", "direction": "Add confirmed event details, times and location. Include practical arrival information."},
  {"goal": "offers", "format": "photo", "title": "Fill a last-minute opening", "preview": ["opening", "An available chair in a salon"], "hook": "An appointment opened up. Here’s how to book it.", "direction": "Confirm the available time and remove or update the post when the slot fills."},
  {"goal": "results", "format": "reel", "title": "Show a project reveal", "preview": ["project-reveal", "Renovation tools on a kitchen countertop"], "hook": "Here’s the moment the project came together.", "direction": "Open with the finished result, show two process clips and close on a real customer takeaway."},
  { format: 'photo', goal: 'seasonal', title: 'Make a seasonal offer', preview: ['tips', 'Three numbered flower-care carousel slides'],
    hook: 'Planning for the season? Here’s one thing you can cross off your list.',
    direction: 'Connect one timely customer need to a real seasonal offer. Include dates and terms.' },
  { format: 'carousel', goal: 'comparisons', title: 'Help customers compare options', preview: ['tips', 'Three numbered carousel slides'],
    hook: 'Which option fits what you need?',
    direction: 'Compare two real options by cost, timing, or fit. End with a clear way to ask for help.' },
  { format: 'reel', goal: 'myths', preview: ['behind-scenes', 'A coffee shop owner pouring a cappuccino'], title: 'Show what really happens', hook: 'Here’s what to expect the first time.',
    direction: 'Open with a common misconception and show what actually happens in one simple sequence.' },
  { format: 'reel', goal: 'services', title: 'From inquiry to appointment', preview: ['opening', 'An open chair in a salon'],
    hook: 'Here’s what happens after you ask for an appointment.',
    direction: 'Follow one realistic inquiry from the first message to a confirmed appointment. Show your actual process and invite viewers to book.' },
  { format: 'reel', goal: 'services', title: 'What your first visit looks like', preview: ['spotlight', 'A smiling client at a salon'],
    hook: 'First time here? Here’s what to expect.',
    direction: 'Use original footage to show the welcome, one step of the service, and the next step for booking. Get permission before showing customers.' },
  { format: 'reel', goal: 'services', title: 'One detail that makes the difference', preview: ['behind-scenes', 'A café owner preparing a drink'],
    hook: 'Here’s the part of the service most people never see.',
    direction: 'Have a team member show one detail of the work and explain why it matters to the customer. End with a concrete benefit.' },
  { format: 'reel', goal: 'software', title: 'Show one workflow end to end', preview: ['maia-inquiry', 'An example of a real software demo conversation'],
    hook: 'Here’s how to get one common task done.',
    direction: 'Use a real screen recording of your own software. Show the trigger, the key action, and the completed result. Keep interface text legible and finish with a demo invitation.' },
  { format: 'reel', goal: 'software', title: 'Reveal a feature through a real task', preview: ['maia-calendar', 'An example of a scheduling interface'],
    hook: 'Here’s a faster way to handle this task.',
    direction: 'Lead with a specific task your audience already does. Record the actual feature in use and show the result on screen. Use only claims you can support.' },
  { format: 'reel', goal: 'software', title: 'Manual workflow vs. your app', preview: ['maia-draft', 'An example of a software-assisted reply draft'],
    hook: 'Still doing this by hand?',
    direction: 'Show a short before clip of the manual process, then a real recording of the same task in your software. Demonstrate the difference without unsupported time-saving claims.' },
];
const ideaFormatNames = { photo: 'Image', carousel: 'Carousel', reel: 'Reel' };
const maiaIdeaPreviews = [
  ['maia-inquiry', 'Maia’s demo chat handling a studio inquiry'],
  ['maia-calendar', 'Maia’s demo appointment calendar'],
  ['maia-draft', 'Maia’s demo reply draft']
];
const inspirationGoals = {
  offers: 'Offers and openings', results: 'Before and after', work: 'Show your work',
  launches: 'New services', people: 'People and customer stories', local: 'Local events', tips: 'Tips and FAQs',
  seasonal: 'Seasonal campaigns', comparisons: 'Buying guides', myths: 'Myths and misconceptions',
  services: 'Service businesses', software: 'Software and apps'
};
let inspirationGoal = 'all';
let dashboardIdeas = [];
const carouselTemplatePhotos = {
  tips: [['team', 'Two team members in a woodworking studio'], ['process', 'A florist trimming greenery']],
  local: [['market', 'An outdoor neighborhood market with lights'], ['team', 'Two team members in a woodworking studio']],
  comparisons: [['opening', 'An available chair in a salon'], ['before-after', 'The same living room before and after tidying']]
};

function templatePhoto(idea) {
  return (idea.format === 'carousel' && idea.starterPhotos?.[0]) || idea.preview;
}

const industryInspiration = ['services', 'software'];
const templateCategories = [
  ...industryInspiration.map(goal => [goal, inspirationGoals[goal], [goal]]),
  ['showcase', 'Demos and transformations', ['work', 'results']],
  ['promotions', 'Offers, launches, and events', ['offers', 'launches', 'seasonal', 'local']],
  ['education', 'Tips, FAQs, and buying guides', ['tips', 'comparisons', 'myths']],
  ['people', 'Team and customer stories', ['people']]
];

function templateBusinessContext() {
  return [
    'Business: ' + business(), profile?.offer && 'Offer: ' + profile.offer,
    profile?.audience && 'Audience: ' + profile.audience,
    profile?.goal && 'Goal: ' + profile.goal, profile?.voice && 'Voice: ' + profile.voice,
    profile?.cta && 'Call to action: ' + profile.cta
  ].filter(Boolean).join('\n');
}

function templateGenerationBrief(title, direction, photo, context, limit = 1200) {
  return [
    'Template: ' + title,
    'Keep this creative structure: ' + direction,
    'Visual reference: ' + photo[1] + '. Keep its visual approach and opening action, adapting the subject, setting, and props to the business where appropriate.',
    'Use the business context for the offer, audience, wording, and call to action. Use only details provided.',
    context
  ].filter(Boolean).join('\n').slice(0, limit);
}

let metaInspirationRequested = false;
async function loadMetaInspiration() {
  if (metaInspirationRequested) return;
  metaInspirationRequested = true;
  try {
    const { ideas, inspiration } = await mediaRequest('/api/competitors?feed=inspiration');
    for (const [id, ads] of [['meta-business-ideas', ideas], ['meta-inspiration', inspiration]]) {
      if (!ads.length) continue;
      const shelf = el(id);
      const heading = id + '-heading';
      shelf.className = 'dashboard-topic';
      const title = ads.some(ad => ad.reach || ad.impressions > 0) ? 'Top recent Meta ads' : 'Recent Meta ads';
      const number = new Intl.NumberFormat();
      shelf.innerHTML = '<h3 id="' + heading + '">' + title + '</h3>' +
        '<div class="idea-rail" tabindex="0" role="region" aria-labelledby="' + heading + '">' +
        ads.map(ad => '<article class="idea-card"><div class="idea-visual"><img src="' +
          safe(ad.thumbnailUrl) + '" alt="" loading="lazy"></div><div class="idea-copy"><h3>' + safe(ad.title) +
          '</h3><p>' + safe([ad.advertiser, ad.reach ? number.format(ad.reach) + ' EU reach'
            : ad.impressions > 0 ? number.format(ad.impressions) + ' impressions' : ''].filter(Boolean).join(' · ')) + '</p>' +
          (ad.notes ? '<p>' + safe(ad.notes) + '</p>' : '') +
          '<a class="secondary" href="/competitors?reference=' + encodeURIComponent(ad.url) +
          '">Create a similar ad</a></div></article>').join('') + '</div>';
      shelf.closest('.overview-panel').hidden = false;
      shelf.hidden = false;
      for (const image of shelf.querySelectorAll('img')) {
        image.addEventListener('error', () => {
          image.closest('article').remove();
          shelf.hidden = !shelf.querySelector('article');
        });
      }
    }
  } catch {
    metaInspirationRequested = false;
  }
}

const industryVideoExamples = new Map();

function industryVideoCards(goal) {
  const state = industryVideoExamples.get(goal);
  if (!state?.ads?.length) return '';
  return state.ads.map(ad => '<article class="idea-card"><video class="industry-video-example" controls playsinline preload="none" ' +
    'aria-label="' + safe(ad.title) + '" src="' + safe(ad.videoUrl) + '"' +
    (ad.thumbnailUrl ? ' poster="' + safe(ad.thumbnailUrl) + '"' : '') + '></video>' +
    '<div class="idea-copy"><h3>' + safe(ad.title) + '</h3>' +
    '<a href="' + safe(ad.url) + '" target="_blank" rel="noopener">View ad on Foreplay ↗</a></div></article>').join('');
}

function industryVideoAction(goal) {
  const state = industryVideoExamples.get(goal);
  if (state?.ads?.length) return '';
  return '<button type="button" class="secondary" data-industry-videos="' + goal + '"' +
    (state?.loading ? ' disabled' : '') + '>' + (state?.loading ? 'Loading video examples…' : 'Watch ad examples') + '</button>' +
    (state?.message ? '<p class="date" role="status">' + safe(state.message) + '</p>' : '');
}

el('industry-inspiration').addEventListener('click', async event => {
  const button = event.target.closest('[data-industry-videos]');
  if (!button) return;
  const goal = button.dataset.industryVideos;
  if (!industryInspiration.includes(goal) || industryVideoExamples.get(goal)?.loading) return;
  industryVideoExamples.set(goal, { loading: true });
  button.disabled = true;
  button.textContent = 'Loading video examples…';
  try {
    const { ads } = await mediaRequest('/api/competitors?feed=industry-videos&industry=' + encodeURIComponent(goal));
    industryVideoExamples.set(goal, { ads, message: ads.length ? '' : 'No playable examples were returned. You can still browse the templates.' });
  } catch (error) {
    industryVideoExamples.set(goal, { message: error.message });
  }
  if (view === 'overview') {
    const rail = document.getElementById('industry-inspiration-' + goal + '-rail');
    const actions = document.getElementById('industry-inspiration-' + goal + '-actions');
    rail?.insertAdjacentHTML('afterbegin', industryVideoCards(goal));
    if (actions) actions.innerHTML = industryVideoAction(goal);
    if (industryVideoExamples.get(goal)?.ads?.length) {
      rail?.scrollTo({ left: 0 });
      rail?.focus();
    } else actions?.querySelector('button')?.focus();
  }
});

function renderDashboard() {
  el('overview-dashboard').hidden = view !== 'overview';
  el('creative-dashboard').hidden = view !== 'overview' || !recipes.length;
  el('inspiration-view').hidden = view !== 'inspiration';
  el('recipes-view').hidden = view !== 'recipes';
  const competitorsView = el('competitors-view');
  if (competitorsView) competitorsView.hidden = view !== 'competitors';
  el('campaign-section').hidden = ['inspiration', 'recipes', 'competitors'].includes(view);
  if (view === 'recipes') renderCreativeLibrary();
  if (!['overview', 'inspiration'].includes(view)) return;
  const themes = (profile?.themes || '').split(/[,;\n]+/).map(theme => theme.trim()).filter(Boolean);
  const topics = [...new Set(themes)];
  const offer = profile?.offer || 'custom tattoos and piercings';
  const audience = profile?.audience || 'people planning a tattoo or piercing';
  const context = templateBusinessContext();
  const personalized = [
    { ...ideaTemplates[0], title: topics[0] ? 'Show how it works · ' + topics[0] : 'See ' + business() + ' in action',
      hook: 'Curious how ' + business() + ' works? Here’s a quick look at the process.' },
    { ...ideaTemplates[1], title: topics[1] ? 'Three things to know · ' + topics[1] : 'A guide for ' + audience,
      hook: 'Getting started? Here are three things to know before taking the next step.' },
    { ...ideaTemplates[3], format: 'photo', title: topics[2] ? 'Ask us about ' + topics[2] : 'A common question about ' + business(),
      hook: 'Thinking about working with ' + business() + '? Let’s answer a common question.' }
  ].map((idea, index) => ({
    ...idea,
    preview: workspace === 'maia' && idea.format === 'reel' ? maiaIdeaPreviews[index] : idea.preview,
    direction: 'Topic: ' + idea.title + '\n' + idea.direction
  }));
  dashboardIdeas = [...personalized, ...ideaTemplates].map(idea => {
    const starterPhotos = idea.format === 'carousel' ? (idea.preview[0] === 'faq'
      ? [idea.preview, carouselTemplatePhotos.tips[1]]
      : carouselTemplatePhotos[idea.goal]) : undefined;
    return {
      ...idea,
      starterPhotos,
      generationBrief: templateGenerationBrief(idea.title, idea.direction, starterPhotos?.[0] || idea.preview, context,
        idea.format === 'reel' ? 1500 : 1200),
      title: idea.title.slice(0, 150),
      copy: idea.hook + (profile?.cta ? '\n\n' + profile.cta : ''),
      details: idea.direction + '\n\n' + context
    };
  });
  function card(idea, index) {
    const recipeId = idea.goal === 'launches' ? 'product_ad' : 'multi_shot_video';
    const recipe = !industryInspiration.includes(idea.goal) && idea.format === 'reel' && recipes.find(item => item.id === recipeId);
    const action = recipe
      ? '<button type="button" class="secondary" data-creative-recipe="' + recipeId +
        '" data-recipe-idea="' + index + '">Use Reel template</button>'
      : '<button type="button" class="secondary" data-idea="' + index + '">Use template</button>';
    const [preview, description] = templatePhoto(idea);
    return '<article class="idea-card"><div class="idea-visual' + (preview.startsWith('maia-') ? ' idea-demo' : '') + '">' +
      '<img src="/idea-previews/' + preview + '.jpg" alt="' + safe(description) + '" loading="lazy" decoding="async">' +
      '<span class="idea-format">' + ideaFormatNames[idea.format] + ' example' +
      '</span></div><div class="idea-copy"><h3>' + safe(idea.title) + '</h3><p>' + safe(idea.hook) +
      '</p>' + action + '</div></article>';
  }
  el('industry-inspiration').innerHTML = industryInspiration.map(goal => {
    const id = 'industry-inspiration-' + goal;
    const cards = dashboardIdeas.map((idea, index) => idea.goal === goal ? card(idea, index) : '').join('');
    return '<section class="dashboard-topic"><h3 id="' + id + '">' + inspirationGoals[goal] +
      '</h3><div id="' + id + '-actions">' + industryVideoAction(goal) + '</div>' +
      '<div id="' + id + '-rail" class="idea-rail" tabindex="0" role="region" aria-labelledby="' + id + '">' +
      industryVideoCards(goal) + cards + '</div></section>';
  }).join('');
  const topicPool = Object.entries(inspirationGoals).filter(([goal]) => !industryInspiration.includes(goal));
  const month = new Date();
  const offset = ((month.getFullYear() * 12 + month.getMonth()) * 3) % topicPool.length;
  const featuredTopics = [...topicPool.slice(offset), ...topicPool.slice(0, offset)].slice(0, 7);
  const primaryPhotos = new Map(featuredTopics.map(([goal]) => {
    const idea = dashboardIdeas.slice(3).find(idea => idea.goal === goal);
    return [templatePhoto(idea)[0], goal];
  }));
  const displayedPhotos = new Set();
  el('idea-templates').innerHTML = featuredTopics.map(([goal, label]) => {
    const matches = dashboardIdeas.slice(3).map((idea, index) => ({ idea, index: index + 3 }))
      .filter(({ idea }) => {
        const [photo] = templatePhoto(idea);
        if (idea.goal !== goal || displayedPhotos.has(photo) || (primaryPhotos.has(photo) && primaryPhotos.get(photo) !== goal)) return false;
        displayedPhotos.add(photo);
        return true;
      });
    if (!matches.length) return '';
    const titleId = 'topic-' + goal;
    return '<section class="dashboard-topic"><h3 id="' + titleId + '">' + label +
      '</h3><div class="idea-rail" tabindex="0" role="region" aria-labelledby="' + titleId + '">' +
      matches.map(({ idea, index }) => card(idea, index)).join('') + '</div></section>';
  }).join('');
  const businessCards = dashboardIdeas.slice(0, 3).map((idea, index) => {
    const [photo] = templatePhoto(idea);
    if (displayedPhotos.has(photo)) return '';
    displayedPhotos.add(photo);
    return card(idea, index);
  }).join('');
  el('business-ideas').innerHTML = businessCards;
  el('business-ideas').closest('.overview-panel').hidden = !businessCards && el('meta-business-ideas').hidden;
  if (view === 'overview' && profile) void loadMetaInspiration();
  renderCreativeLibrary();
  if (view === 'inspiration') {
    const format = el('template-format').value;
    const search = el('inspiration-search').value.trim().toLowerCase();
    el('inspiration-goals').innerHTML = Object.entries({ all: 'All goals', ...inspirationGoals }).map(([key, label]) =>
      '<button type="button" class="secondary" data-inspiration-goal="' + key + '" aria-pressed="' +
      (key === inspirationGoal) + '">' + label + '</button>').join('');
    const shelves = templateCategories.map(([id, label, goals]) => {
      const matches = dashboardIdeas.slice(3).map((idea, index) => ({ idea, index: index + 3 })).filter(({idea}) =>
        goals.includes(idea.goal) && (inspirationGoal === 'all' || inspirationGoal === idea.goal) &&
        (format === 'all' || format === idea.format) &&
        [idea.title, idea.hook, idea.direction, label, inspirationGoals[idea.goal]].some(text => text.toLowerCase().includes(search)));
      const headingId = 'template-category-' + id;
      return matches.length ? '<section class="overview-panel inspiration-shelf"><h2 id="' + headingId + '">' + label +
        '</h2><div class="idea-rail" tabindex="0" role="region" aria-labelledby="' + headingId + '">' +
        matches.map(({idea,index}) => card(idea,index)).join('') + '</div></section>' : '';
    });
    el('inspiration-results').innerHTML = shelves.join('') || '<p class="empty-state">No templates match these filters.</p>';
    return;
  }

  renderNextWeek();
  const now = Date.now();
  const end = now + 30 * 86400000;
  const upcoming = plannedIndices().filter(index => assets[index] && eventTime(assets[index], index) >= now && eventTime(assets[index], index) < end);
  const approved = assets.filter((_, index) => isApproved(index)).length;
  const stats = [['Drafts in campaign', assets.length], ['Copy approved', approved], ['Planned next 30 days', upcoming.length]];
  el('overview-metrics').innerHTML = stats.map(([label, count]) => '<div><dt>' + label + '</dt><dd>' + count + '</dd></div>').join('');
  el('overview-channel-counts').innerHTML = ['instagram','facebook','tiktok'].map(channel => {
    const count = upcoming.filter(index => postChannels(index).includes(channel)).length;
    return '<span>' + icon(channel) + ' ' + channels[channel][0] + ' <strong>' + count + '</strong></span>';
  }).join('');
}

function render() {
  el('breadcrumb').innerHTML = 'Workspace <span>/</span> ' + (creation ? 'Create' : !assetPage.hidden ? 'Media Library' : titles[view]);
  renderDashboard();
  el('intro').hidden = view !== 'overview';
  el('generator').hidden = view !== 'overview';
  document.querySelector('.workspace strong').textContent = business();
  document.querySelector('.workspace-icon').textContent = business()[0].toUpperCase();
  document.querySelector('.sidebar-footer strong').textContent = business();
  const initials = business().split(/\s+/).slice(0, 2).map(word => word[0]).join('').toUpperCase();
  document.querySelectorAll('.sidebar-footer .avatar').forEach(avatar => { avatar.textContent = initials; });
  const workspaceDetail = el('workspace-detail');
  workspaceDetail.textContent = profile ? (profile.website ? new URL(profile.website).hostname.replace(/^www\./i, '') : 'Business profile') : 'St. George, Utah';
  workspaceDetail.title = profile ? profile.website : '';
  document.querySelector('.workspace-switcher').setAttribute('aria-label', 'Switch business profile. Current business is ' + business());
  document.querySelectorAll('[data-view]').forEach(button => {
    const selected = button.dataset.view === view;
    button.classList.toggle('active', selected);
    if (selected) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  });
  for (const link of document.querySelectorAll('.sidebar a[href="/recipes"], .sidebar a[href="/competitors"]')) {
    if (workspaceViews.get(link.getAttribute('href')) === view && !creation && assetPage.hidden) {
      link.setAttribute('aria-current','page');
    } else {
      link.removeAttribute('aria-current');
    }
  }
  el('campaign-title').textContent = view === 'overview' ? 'Campaign plan' : titles[view];
  el('campaign-subtitle').textContent = business() + (profile ? ' · ' + profile.cta : ' · Tattoos, piercings & education');
  el('campaign-kicker').textContent = view === 'overview' ? 'YOUR CAMPAIGN' : 'WORKSPACE';
  el('panel-title').textContent = display === 'calendar' ? new Intl.DateTimeFormat('en-US',{month:'long',year:'numeric'}).format(calendarDate) : 'Campaign content';
  el('panel-description').textContent = display === 'calendar' ? 'Select a calendar item to preview it.' : 'Review campaign drafts and plan their dates.';
  const ready = assets.length - plannedIndices().length;
  const stats = [['layers',assets.length,'Content pieces'],['check',campaign.approved?.length ?? 0,'Approved'],['calendar',plannedIndices().length,'Planned'],['grid',new Set(assets.map(asset => asset[1])).size,'Content types']];
  el('stats').innerHTML = stats.map(([symbol,count,label]) => '<div class="stat"><div class="stat-icon">' + icon(symbol) + '</div><div><strong>' + count + '</strong><small>' + label + '</small></div></div>').join('');
  updateControls();
  el('export').disabled = !plannedIndices().length;
  el('schedule').innerHTML = icon('calendar') + (ready ? 'Plan all' : 'All planned');
  document.querySelectorAll('[data-display]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.display === display)));
  el('filters').innerHTML = [['all','All content'], ...Object.entries(channels).filter(([key]) => ['instagram','facebook','tiktok'].includes(key)).map(([key,labels]) => [key,labels[0]])].map(([key,label]) => '<button data-filter="' + key + '" aria-pressed="' + (filter === key) + '">' + label + '</button>').join('');
  el('grid-view').hidden = view !== 'library';
  el('content').classList.toggle('library-gallery', display === 'grid');
  el('library-filters').hidden = view !== 'library' || display === 'calendar';
  el('content').innerHTML = !assets.length ? '<p class="empty-state">Generate a campaign to see your drafts here.</p>' : display === 'calendar' ? renderCalendar() : display === 'grid' ? renderDatedGallery() : !items().length ? '<p class="empty-state">No drafts match these filters.</p>' : items().map(({asset,index}) => {
    const [, ,title] = asset;
    const pick = ['shared', 'browser'].includes(storageMode) ? '<input class="row-selection" type="checkbox" data-select="' + index + '" aria-label="Select ' + safe(title) + '"' + (selectedItems.has(index) ? ' checked' : '') + '>' : '';
    return '<div class="row"><div class="row-title">' + pick + channelIcons(index) + '<div><strong>' + safe(title) + '</strong><small>' + channelLabel(index) + '</small></div></div><div class="date">' +
      safe(isImmediate(index) ? 'Post immediately' : formatDate(asset,index)) + '</div><span class="badge ' + (isApproved(index) ? 'scheduled' : '') + '">' + statusLabel(index) +
      '</span><div class="campaign-row-actions"><button type="button" class="preview-button" data-asset="' + index +
      '" title="Preview post" aria-label="Preview ' + safe(title) + '">' + icon('eye') + '</button>' +
      (view === 'overview' && ['shared','browser'].includes(storageMode)
        ? '<button type="button" class="dashboard-remove" data-dashboard-remove="' + index +
          '" title="Remove from dashboard" aria-label="Remove ' + safe(title) + ' from dashboard">' + icon('close') + '</button>'
        : '') + '</div></div>';
  }).join('');
}

function renderGalleryCard(asset, index, pick, companionStory = null) {
  const [, channel, title] = asset;
  const media = campaign.media?.[index];
  const url = media?.ids?.length ? '/api/media/' + safe(media.ids[0]) : '';
  const artwork = !url ? '<span class="gallery-placeholder">' + icon(channel) + '<span>' + safe(channelLabel(index)) + '</span></span>'
    : media.format === 'reel'
      ? '<video muted playsinline preload="metadata" src="' + url + '" aria-hidden="true"></video><span class="gallery-media-label">Video</span>'
      : '<img src="' + url + '" alt="" loading="lazy">' +
        (media.format === 'carousel' ? '<span class="gallery-media-label">' + media.ids.length + ' slides</span>' : '');
  return '<article class="gallery-card"><div class="gallery-art">' + artwork +
    '<button type="button" class="gallery-open" data-asset="' + index + '" aria-label="Preview ' + safe(title) + '"></button>' +
    (pick ? '<div class="gallery-select">' + pick + '</div>' : '') + '</div>' +
    '<div class="gallery-copy"><strong>' + safe(title) + '</strong><small>' + (isImmediate(index) ? 'Post immediately' : isScheduled(index) ? safe(formatDate(asset,index)) : 'No date set') + '</small>' + channelIcons(index, companionStory) +
    '<span class="badge ' + (isApproved(index) ? 'scheduled' : '') + '">' + statusLabel(index) + '</span></div></article>';
}

const dayKey = date => new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const dayHeading = new Intl.DateTimeFormat(undefined, { weekday:'short', month:'short', day:'numeric' });

function groupCalendarPosts(indices) {
  const posts = new Map(indices.map(index => [index, null]));
  for (const index of indices) {
    const parent = instagramStoryParent(campaign, index);
    if (parent === null || parent === index || !posts.has(parent) ||
        eventTime(assets[parent], parent).getTime() !== eventTime(assets[index], index).getTime()) continue;
    posts.set(parent, index);
    posts.delete(index);
  }
  return [...posts].map(([index, companionStory]) => ({ index, companionStory }));
}

function calendarDestinationLabel(index, companionStory) {
  return channelLabel(index) + (companionStory === null ? '' : ' + ' + labels.story);
}

function renderNextWeek() {
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const planned = plannedIndices().filter(index => assets[index]).sort(
    (a,b) => eventTime(assets[a],a) - eventTime(assets[b],b));
  el('next-week').innerHTML = Array.from({length:7}, (_, offset) => {
    const date = new Date(start);
    date.setDate(date.getDate() + offset);
    const cards = groupCalendarPosts(planned.filter(index => dayKey(eventTime(assets[index],index)) === dayKey(date)))
      .map(({index, companionStory}) => renderGalleryCard(assets[index], index, '', companionStory)).join('');
    return '<section class="seven-day-column"><h3>' + safe(dayHeading.format(date)) + '</h3>' +
      (cards || '<p>No posts planned</p>') + '</section>';
  }).join('');
}

function renderDatedGallery() {
  const groups = new Map();
  const visible = items().sort((a,b) =>
    eventTime(a.asset,a.index) - eventTime(b.asset,b.index));
  for (const { asset, index } of visible) {
    const key = isScheduled(index) ? dayKey(eventTime(asset,index)) : '';
    if (!groups.has(key)) groups.set(key, []);
    const pick = ['shared', 'browser'].includes(storageMode)
      ? '<input type="checkbox" class="row-selection" data-select="' + index + '" aria-label="Select ' + safe(asset[2]) + '"' +
        (selectedItems.has(index) ? ' checked' : '') + '>' : '';
    groups.get(key).push(renderGalleryCard(asset,index,pick));
  }
  return [...groups.keys()].sort((a,b) => a ? (b ? a.localeCompare(b) : -1) : b ? 1 : 0).map(key =>
    '<section class="dated-gallery"><h4>' + (key ? safe(dayHeading.format(new Date(key + 'T12:00:00'))) : 'Unscheduled drafts') +
    '</h4><div class="dated-gallery-cards">' + groups.get(key).join('') + '</div></section>').join('') ||
    '<p class="empty-state">No drafts match these filters.</p>';
}

let postedCalendarDrafts = new Map();
const activePublications = new Set();
const publicationFeedback = new Map();
const calendarStates = { posted: 'Posted', drafted: 'Drafted', expired: 'Expired' };
const publicationKey = index => assets[index]?.[8] ?? index;
const publishedPlatforms = index => postedCalendarDrafts.get(publicationKey(index)) ?? [];

function markCalendarPosted(key, platform) {
  const platforms = postedCalendarDrafts.get(key) ?? [];
  if (platforms.includes(platform)) return;
  postedCalendarDrafts.set(key, [...platforms, platform]);
  if (display === 'calendar') render();
}

function calendarPlatformStatuses(index, pendingState, companionStory) {
  function status(platform, draftIndex, label) {
    const posted = publishedPlatforms(draftIndex);
    const schedule = scheduledPublication(draftIndex);
    const state = posted.includes(platform) ? 'posted' : pendingState;
    const queued = state === 'drafted' && Boolean(platform === 'instagram' ? schedule?.account
      : platform === 'facebook' && schedule?.facebookPage);
    return '<span class="calendar-platform calendar-state calendar-state--' + state + '">' +
      label + ' · ' + (queued ? 'Scheduled' : calendarStates[state]) + '</span>';
  }
  const platforms = [...new Set([...postChannels(index), ...publishedPlatforms(index)])]
    .filter(platform => ['instagram', 'facebook', 'tiktok'].includes(platform));
  return platforms.map(platform => status(platform, index, platform === 'instagram' && assets[index][6] === 'story'
    ? labels.story : channels[platform][0])).join('') +
    (companionStory === null ? '' : status('instagram', companionStory, labels.story));
}

function calendarMedia(index) {
  const media = campaign.media?.[index];
  if (!media?.ids?.length) return { symbol: 'minus', label: 'No media attached' };
  if (media.format === 'reel') return { symbol: 'video', label: 'Video attached' };
  if (media.format === 'carousel') return { symbol: 'layers', label: media.ids.length + ' slides attached' };
  return { symbol: 'image', label: 'Photo attached' };
}

function renderCalendar() {
  const year = calendarDate.getFullYear();
  const month = calendarDate.getMonth();
  const offset = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const weekdays = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
  const now = Date.now();
  const visible = items().filter(({ index }) => !isCalendarHidden(index)).map(({ index }) => index);
  const entries = groupCalendarPosts(visible).map(({index, companionStory}) => {
    const asset = assets[index];
    const when = eventTime(asset, index);
    const pendingState = !isImmediate(index) && when.getTime() < now ? 'expired' : 'drafted';
    const state = publishedPlatforms(index).length ? 'posted' : pendingState;
    return { asset, index, when, state, pendingState, companionStory };
  })
    .filter(({when}) => when.getFullYear() === year && when.getMonth() === month);
  const days = Array.from({length:Math.ceil((offset + daysInMonth) / 7) * 7}, (_, slot) => {
    const day = slot - offset + 1;
    if (day < 1 || day > daysInMonth) return '<div class="day" aria-hidden="true"></div>';
    const posts = entries.filter(({when}) => when.getDate() === day).map(({asset:[,,title],index,state,pendingState,companionStory}) => {
      const media = calendarMedia(index);
      return '<button class="calendar-state calendar-state--' + state + '" data-asset="' + index + '" title="' +
        safe([title, calendarDestinationLabel(index, companionStory), calendarStates[state], media.label].join(' · ')) + '">' +
        '<span class="calendar-post-line"><span class="calendar-post-title">' + safe(title) + '</span>' +
        '<span class="calendar-media-icon" role="img" aria-label="' + safe(media.label) + '">' + icon(media.symbol) + '</span></span>' +
        calendarPlatformStatuses(index, pendingState, companionStory) + '</button>';
    }).join('');
    return '<div class="day"><span>' + day + '</span>' + posts + '</div>';
  });
  const agenda = entries.slice().sort((a,b) => a.when - b.when).map(({asset,index,state,pendingState,companionStory}) =>
    '<div class="agenda-row"><div><strong>' + safe(asset[2]) + '</strong><small>' + safe(formatDate(asset,index)) + ' · ' +
      safe(calendarDestinationLabel(index, companionStory) + ' · ' + calendarMedia(index).label) + '</small><span class="calendar-state calendar-state--' + state + '">' + calendarStates[state] + '</span>' + calendarPlatformStatuses(index, pendingState, companionStory) + '</div><button class="preview-button" data-asset="' + index +
      '" aria-label="Preview ' + safe(asset[2]) + '">Preview</button></div>').join('');
  return '<div class="calendar-actions"><button class="secondary" type="button" data-month="-1">Previous month</button><button class="secondary" type="button" data-month="1">Next month</button><ul class="calendar-legend" aria-label="Calendar status legend">' +
    Object.entries(calendarStates).map(([state, label]) => '<li class="calendar-state calendar-state--' + state + '">' + label + '</li>').join('') + '</ul><ul class="calendar-media-key" aria-label="Calendar media legend">' +
    [['image','Photo'],['video','Video'],['layers','Carousel'],['minus','No media']].map(([symbol,label]) =>
      '<li>' + icon(symbol) + label + '</li>').join('') + '</ul></div>' +
    '<div class="calendar">' + weekdays.map(day => '<div class="weekday">' + day + '</div>').join('') + days.join('') + '</div><div class="calendar-agenda">' + (agenda || '<p class="empty-state">No drafts this month.</p>') + '</div>';
}
function openInstagramStoryHandoff(id, postLink) {
  const dialog = el('instagram-story-handoff');
  const link = el('instagram-story-link');
  const status = el('instagram-story-handoff-status');
  const download = el('instagram-story-download');
  const openInstagram = el('instagram-story-open');
  link.value = postLink || (profile?.name === 'Maia Front Desk'
    ? 'https://app.maia.gavakatasoftware.com/signup?plan=starter'
    : (profile?.ctaUrl || profile?.website || ''));
  download.href = '/api/media/' + encodeURIComponent(id) + '?story';
  status.textContent = '';

  const copyLink = () => {
    const value = link.value.trim();
    if (!/^https?:\/\//i.test(value) || !link.checkValidity()) {
      status.textContent = 'Enter a valid website link for your sticker.';
      link.focus();
      return false;
    }
    const clipboard = navigator.clipboard;
    const selectLink = () => {
      link.focus();
      link.select();
      status.textContent = 'Copy the selected link, then paste it into the Link sticker in Instagram.';
    };
    if (!clipboard?.writeText) {
      selectLink();
      return false;
    }
    void clipboard.writeText(value).then(() => {
      status.textContent = 'Link copied. Paste it into the Link sticker in Instagram.';
    }, selectLink);
    return true;
  };

  el('instagram-story-copy').onclick = copyLink;
  openInstagram.onclick = event => {
    if (!copyLink()) {
      event.preventDefault();
      return;
    }
    download.click();
  };
  dialog.showModal();
}

function preview(index, finalReview = false) {
  if (!assets[index]) return;
  activeAsset = index;
  const [,channel,title,copy,details] = assets[index];
  const imageReview = ['graphic', 'carousel'].includes(assets[index][6]) && postChannels(index).includes('instagram');
  finalReview ||= imageReview;
  const scheduled = isScheduled(index);
  const previewDialog = el('preview');
  const hiddenFromCalendar = isCalendarHidden(index);
  const calendarAction = view === 'calendar' || hiddenFromCalendar
    ? `<button type="button" class="secondary" id="calendar-visibility">${hiddenFromCalendar ? 'Restore to calendar' : 'Remove from calendar'}</button>
       ${!hiddenFromCalendar && scheduled ? '<small class="date">Removing this post also takes it off the schedule.</small>' : ''}`
    : '';
  const hasStory = Boolean(campaign.instagramStories?.[index]);
  const campaignDraft = Boolean(campaign.drafts?.[index]) && assets[index][7] !== 'manual';
  const storyParent = instagramStoryParent(campaign, index);
  const destinations = postChannels(index);
  const instagramPosted = publishedPlatforms(index).includes('instagram');
  const facebookPosted = publishedPlatforms(index).includes('facebook');
  const canPublishInstagram = destinations.includes('instagram') && storyParent === null;
  const canPublishFacebook = destinations.includes('facebook');
  const storyIndex = hasStory ? campaign.drafts.findIndex(draft => draft[8] === campaign.instagramStories[index]) : -1;
  const pendingStory = storyIndex >= 0 && !publishedPlatforms(storyIndex).includes('instagram');
  const pendingInstagram = canPublishInstagram && (!instagramPosted || pendingStory);
  const pendingFacebook = canPublishFacebook && !facebookPosted;
  const draftId = campaign.drafts?.[index]?.[8];
  const savedOverlay = campaign.adOverlays?.[draftId];
  const canEditOverlay = finalReview && draftId && !instagramPosted && !facebookPosted && !scheduled &&
    storyParent === null && ((savedOverlay && savedOverlay.outputId === campaign.media?.[index]?.ids?.[0]) || creationReturn?.draftIds[0] === draftId);

  const feedback = publicationFeedback.get(publicationKey(index));
  const publishAction = `
    ${storyParent !== null ? `<button class="secondary" type="button" data-asset="${storyParent}">Open Instagram post</button>` : ''}
    ${pendingInstagram || pendingFacebook ? `<button class="primary" type="button" id="publish-selected"
      data-instagram="${pendingInstagram}" data-facebook="${pendingFacebook}" ${activePublications.has(publicationKey(index)) ? ' disabled' : ''}>Publish</button>` : ''}
    ${canPublishInstagram || canPublishFacebook || destinations.includes('tiktok') ? `<div class="post-now-action">
      ${canPublishInstagram ? `<div class="post-now-feedback">
        <progress id="post-now-progress" aria-label="Instagram publishing progress" hidden></progress>
        <small id="post-now-status" role="status">${instagramPosted ? 'Published to Instagram.' : ''}</small>
      </div>` : ''}
      ${canPublishFacebook ? `<small id="facebook-post-status" role="status">${facebookPosted ? 'Published to Facebook.' : ''}</small>` : ''}
      ${destinations.includes('tiktok') ? '<small>TikTok · Publish manually</small>' : ''}
    </div>` : ''}`;
  const instagramPost = assets[index][6] !== 'story' && postChannels(index).includes('instagram');
  const captionLabel = instagramPost ? 'Instagram caption' : channel === 'email' ? 'Email copy' : 'Caption';
  const caption = instagramPost ? instagramCaption(copy, title, profile ?? undefined) : copy;
  const detailsLabel = ['video', 'instagram'].includes(channel) ? 'Storyboard' : 'Creative details';
  const dateLabel = isImmediate(index) ? '' : formatDate(assets[index], index) + ' · ';
  el('preview-content').innerHTML = `
    <div class="post-preview-layout${finalReview ? ' reel-final-review' : ''}">
      <header class="dialog-top scrollable-dialog-header post-preview-header">
        <div>
          <div class="eyebrow">${finalReview && !imageReview ? 'Review Reel' : safe(channelLabel(index))}</div>
          <h2 id="preview-title">${safe(title)}</h2>
          ${finalReview ? '' : `<p class="date">${safe(dateLabel)}${safe(statusLabel(index))}</p>`}
        </div>
        <button class="secondary" type="button" data-close aria-label="Close preview">${icon('close')}</button>
      </header>
      <fieldset class="post-preview-switch">
        <legend>Post details</legend>
        <label><input type="radio" name="preview-pane" value="media" checked> Media</label>
        <label><input type="radio" name="preview-pane" value="caption"> ${captionLabel}</label>
        ${details ? `<label><input type="radio" name="preview-pane" value="details"> ${detailsLabel}</label>` : ''}
      </fieldset>
      <div class="post-preview-columns${details ? '' : ' without-details'}">
        <div class="post-preview-pane" data-pane="media" role="region" aria-label="Media and destinations" tabindex="0">
          ${renderAttachment(index, finalReview && !imageReview)}
          ${finalReview && !imageReview ? '<button class="secondary" type="button" id="review-choose-video">Choose video</button>' : ''}
          ${renderDestinations(index)}
        </div>
        <section class="post-preview-pane" data-pane="caption" aria-labelledby="preview-caption-title" tabindex="0">
          <h3 id="preview-caption-title">${captionLabel}</h3>
          <p class="copy">${safe(caption)}</p>
        </section>
        ${details ? `<section class="post-preview-pane" data-pane="details" aria-labelledby="preview-details-title" tabindex="0">
          <h3 id="preview-details-title">${detailsLabel}</h3>
          <p class="copy">${safe(details)}</p>
        </section>` : ''}
      </div>
      <footer class="draft-actions post-preview-footer">
        ${finalReview ? '<button type="button" class="secondary" id="review-back">Back</button>' : ''}
          ${canEditOverlay ? '<button class="secondary" type="button" id="review-edit-overlay">Edit on-screen text</button>' : ''}
        ${calendarAction}
        <p id="publish-result" class="publish-result" role="status"${feedback ? ' data-tone="' + safe(feedback.tone) + '"' : ' hidden'}>${safe(feedback?.message ?? '')}</p>
        ${isDashboardHidden(index) ? '<button type="button" class="secondary" id="restore-dashboard-row">Restore to dashboard</button>' : ''}
        ${finalReview ? `
          <button class="secondary" type="button" id="review-add-to-plan">${icon('calendar')} Add to schedule</button>
          ${publishAction}
        ` : `
        <button class="secondary" id="edit-asset">Edit draft</button>
        ${campaignDraft ? '' : `<button class="primary" id="approve-asset">${isApproved(index) ? 'Remove copy approval' : 'Approve copy'}</button>`}
        <button class="secondary" id="schedule-asset">${icon(scheduled ? 'close' : 'calendar')}${scheduled ? 'Remove from plan' : 'Add to plan'}</button>
        <button class="secondary" id="reschedule-asset">Set date</button>
        ${publishAction}
        `}
      </footer>
    </div>`;
  el('review-back')?.addEventListener('click', () => {
    previewDialog.close();
    if (creationReturn && creationReturn.draftIds[0] === draftId) reopenCreationReview(index);
  });
  el('review-edit-overlay')?.addEventListener('click', () => {
    if (reopenCreationReview(index)) {
      previewDialog.close();
      if (creation.type === 'image') {
        el('creation-edit-lines').focus();
        if (creation.lineLayout) el('creation-edit-lines').click();
      }
      else creationReview.elements.overlayBenefit.focus();
    }
  });
  updateControls();
  if (!previewDialog.open) {
    previewDialog.setAttribute('aria-labelledby', 'preview-title');
    previewDialog.showModal();
  }
}
function showPublishResult(key, published, pending, failed) {
  const list = new Intl.ListFormat('en');
  const message = [
    published.length ? 'Published to ' + list.format(published) + '.' : '',
    pending.length ? 'Publication still unconfirmed for ' + list.format(pending) + '.' : '',
    failed.length ? 'Could not publish to ' + list.format(failed) + '.' : ''
  ].filter(Boolean).join(' ');
  const tone = pending.length || (published.length && failed.length)
    ? 'warning' : failed.length ? 'error' : 'success';
  publicationFeedback.set(key, { message, tone });
  const result = el('publish-result');
  if (result && activeAsset !== null && publicationKey(activeAsset) === key) {
    result.textContent = message;
    result.dataset.tone = tone;
    result.hidden = false;
  }
  announce(message, tone);
}

async function publishSelected(button, index) {
  const key = publicationKey(index);
  if (button.disabled || activePublications.has(key)) return;
  activePublications.add(key);
  publicationFeedback.delete(key);
  const previousResult = el('publish-result');
  if (previousResult) previousResult.hidden = true;
  button.disabled = true;
  button.textContent = 'Publishing…';
  const { instagram, facebook } = button.dataset;
  try {
    const instagramSelected = instagram === 'true';
    if (instagramSelected && !isImmediate(index) && !await setImmediateTiming(index, false, false)) {
      showPublishResult(key, [], [], [instagram === 'true' && 'Instagram', facebook === 'true' && 'Facebook'].filter(Boolean));
      return;
    }
    if (!button.isConnected || activeAsset !== index) return;
    const expectedVersion = version;
    const results = await Promise.all([
      instagramSelected && publishInstagramNow(button, index, expectedVersion),
      facebook === 'true' && publishFacebookNow(index, expectedVersion)
    ]);
    const [ig, fb] = results;
    const outcomes = [ig, fb].filter(Boolean);
    if (ig?.complete) button.dataset.instagram = 'false';
    if (fb?.complete) button.dataset.facebook = 'false';
    const dialog = el('preview');
    if (outcomes.length && outcomes.every(outcome => outcome.complete) &&
        dialog.open && dialog.contains(button) && publicationKey(activeAsset) === key) {
      dialog.close();
    }
    showPublishResult(key, outcomes.flatMap(outcome => outcome.published),
      outcomes.flatMap(outcome => outcome.pending ?? []), outcomes.flatMap(outcome => outcome.failed ?? []));
  } finally {
    activePublications.delete(key);
    const finished = button.dataset.instagram === 'false' && button.dataset.facebook === 'false';
    button.textContent = finished ? 'Published' : 'Publish';
    button.disabled = finished;
    const currentButton = el('publish-selected');
    if (!button.isConnected && currentButton && el('preview').open && publicationKey(activeAsset) === key) preview(index,
      Boolean(el('preview-content').querySelector('.reel-final-review')));
  }
}

async function publishFacebookNow(index, expectedVersion) {
  const key = publicationKey(index);
  const status = el('facebook-post-status');
  status.textContent = 'Sending the post to Facebook…';
  try {
    const { post } = await mediaRequest('/api/facebook/publish', {
      method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({ index, version:expectedVersion })
    });
    if (post === 'published') {
      markCalendarPosted(key, 'facebook');
      status.textContent = 'Published to Facebook.';
      return { complete: true, published: ['Facebook'] };
    }
    status.textContent = 'Facebook is processing the video. Select Publish again to check.';
    return { published: [], pending: ['Facebook'] };
  } catch (error) {
    status.textContent = 'Facebook: ' + error.message;
    return { published: [], failed: ['Facebook'] };
  }
}

async function publishInstagramNow(button, index, expectedVersion) {
  const key = publicationKey(index);
  const status = el('post-now-status');
  const progress = el('post-now-progress');
  progress.hidden = false;
  let processingStory = false;
  const postLabel = assets[index][6] === 'story' ? 'Instagram Story' : 'Instagram';
  const published = () => processingStory ? [postLabel] : [];
  const pendingLabel = () => processingStory ? 'Instagram Story' : postLabel;
  status.textContent = 'Submitting media to Instagram…';
  try {
    for (let attempt = 0; attempt < 12; attempt++) {
      if (attempt && (!button.isConnected || version !== expectedVersion)) break;
      const result = await mediaRequest('/api/instagram/publish', {
        method:'POST', headers:{'Content-Type':'application/json'},
        body:JSON.stringify({ index, version:expectedVersion })
      });
      if (result.post === 'published') markCalendarPosted(key, 'instagram');
      if (result.post === 'published' && (!result.hasStory || result.story === 'published')) {
        if (result.hasStory) {
          const storyIndex = campaign.drafts.findIndex(draft => draft[8] === campaign.instagramStories?.[index]);
          if (storyIndex >= 0) markCalendarPosted(publicationKey(storyIndex), 'instagram');
        }
        status.textContent = result.hasStory ? 'Post and Story published to Instagram.' : 'Published to ' + postLabel + '.';
        return { complete: true, published: result.hasStory ? [postLabel, 'Instagram Story'] : [postLabel] };
      }
      processingStory = result.post === 'published';
      const outcome = processingStory ? result.story : result.post;
      const prefix = result.post === 'published' ? 'Instagram post published. Story: ' : '';
      if (outcome !== 'processing') {
        status.textContent = (prefix || 'Instagram: ') + ({
          permission:'Reconnect Instagram and grant publishing access.',
          'check-instagram':'Meta has not confirmed publication. Check Instagram before retrying.',
          'account-changed':'This draft already started publishing to another Instagram account.',
          'media-error':'Meta could not process the attachment. Check the format and try again.',
          failed:'Instagram could not publish this media. Check the account and attachment.'
        }[outcome] ?? 'Could not publish.');
        return outcome === 'check-instagram'
          ? { published: published(), pending: [pendingLabel()] }
          : { published: published(), failed: [pendingLabel()] };
      }
      if (attempt === 11) {
        status.textContent = prefix + 'Meta is still processing. Select Publish again to check.';
        return { published: published(), pending: [pendingLabel()] };
      }
      status.textContent = prefix + 'Meta is processing the ' + (processingStory ? 'Story' : 'post') + '…';
      await new Promise(resolve => setTimeout(resolve, 10000));
    }
  } catch (error) {
    status.textContent = 'Instagram: ' + error.message;
    return { published: published(), failed: [pendingLabel()] };
  } finally {
    progress.hidden = true;
  }
  return { published: published(), pending: [pendingLabel()] };
}
async function setImmediateTiming(index, finalReview = false, refreshPreview = true) {
  const group = campaignTimingGroup(campaign, index);
  const immediate = { ...campaign.immediate };
  const planDates = { ...campaign.planDates };
  for (const member of group) {
    immediate[member] = true;
    delete planDates[member];
  }
  const saved = await updateCampaign({ immediate, planDates, scheduled: campaign.scheduled.filter(item => !group.includes(item)) });
  if (saved && refreshPreview && el('preview').open && activeAsset === index) {
    preview(index, finalReview);
    (el('publish-selected') ?? el('preview').querySelector('[data-asset]'))?.focus();
  }
  return saved;
}
function showReschedule(finalReview = false) {
  const index = activeAsset;
  const current = finalReview && !campaign.planDates?.[index] ? '' : localInputValue(eventTime(assets[index],index));
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const canSchedulePublishing = member => {
    const draft = assets[member];
    return storageMode === 'shared' && ['graphic','reel'].includes(draft?.[6]) &&
      postChannels(member).some(channel => ['instagram','facebook'].includes(channel));
  };
  const supportsPublishing = canSchedulePublishing(index);

  el('preview-content').innerHTML = '<div class="dialog-inner"><h2 id="preview-title">' + (finalReview ? 'Add to schedule' : 'Set plan date') + '</h2>' +
    '<p class="date">Times are shown in ' + safe(timezone) + '.</p><form id="reschedule-form" class="form-stack">' +
    ('<label>Action<select name="timing">' +
      (supportsPublishing ? '<option value="publish">Publish automatically</option>' : '') +
      '<option value="scheduled">Plan date only</option>' +
      (!finalReview && postChannels(index).includes('instagram') ? '<option value="immediate">Post immediately</option>' : '') +
      '</select></label>') +
    '<label id="plan-date-field">Date and time<input name="when" type="datetime-local" value="' + current + '" required></label>' +
    '<div class="draft-actions' + (finalReview ? ' mobile-composer-actions' : '') + '"><button class="primary" id="save-date" type="submit">Save plan date</button>' +
    '<button type="button" class="secondary" id="cancel-edit">Cancel</button></div></form></div>';
  const form = el('reschedule-form');
  const timing = form.elements.timing;
  if (finalReview) {
    el('cancel-edit').id = 'cancel-review-date';
    el('cancel-review-date').addEventListener('click',() => preview(index,true));
  }
  function updateTiming() {
    const immediately = timing?.value === 'immediate';
    form.elements.when.disabled = immediately;
    el('plan-date-field').hidden = immediately;
    el('save-date').textContent = immediately ? 'Save immediate option' : timing.value === 'publish' ? 'Schedule publishing' : 'Save plan date';
  }
  if (timing) {
    timing.value = supportsPublishing ? 'publish' : 'scheduled';
    timing.addEventListener('change', updateTiming);
  }
  updateTiming();
  (timing ?? form.elements.when).focus();
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const immediate = { ...campaign.immediate };
    const group = campaignTimingGroup(campaign, index);
    if (timing?.value === 'immediate') {
      await setImmediateTiming(index);
      return;
    }
    for (const member of group) delete immediate[member];
    const automatic = timing.value === 'publish';
    const date = new Date(form.elements.when.value);
    if (!Number.isFinite(date.getTime()) || (automatic && date.getTime() <= Date.now()) || localInputValue(date) !== form.elements.when.value) {
      announce(automatic ? 'Choose a valid future date and time.' : 'Choose a valid local date and time.', 'error');
      return;
    }
    const creatorSchedule = { ...campaign.creatorSchedule };
    for (const member of group) {
      if (!assets[member]) continue;
      const id = creatorScheduleKey(assets[member]);
      if (automatic && canSchedulePublishing(member)) {
        creatorSchedule[id] = { at:date.toISOString() };
      } else delete creatorSchedule[id];
    }
    const saved = await updateCampaign({
      immediate,
      creatorSchedule,
      calendarHidden: restoreCalendarItems(group),
      scheduled: [...new Set([...campaign.scheduled, ...group])],
      planDates: { ...campaign.planDates, ...Object.fromEntries(group.map(member => [member, date.toISOString()])) }
    });
    if (saved && el('preview').open) {
      calendarDate = new Date(date.getFullYear(),date.getMonth(),1);
      render();
      if (finalReview) el('preview').close();
      else preview(index);
      announce(automatic ? 'Publishing scheduled.' : 'Plan date saved.', 'success');
    }
  });
  updateControls();
}

function imagePreviewButton(id, label) {
  return '<button type="button" class="image-preview-button" data-preview-image="' + safe(id) +
    '" data-image-label="' + safe(label) + '" aria-label="Preview ' + safe(label) + '"><img src="/api/media/' +
    safe(id) + '" alt="" loading="lazy"><span>' + safe(label) + '</span></button>';
}

function renderDestinations(index) {
  const hasStory = Boolean(campaign.instagramStories?.[index]);
  const instagram = postChannels(index).includes('instagram');
  const canChooseBundle = !campaign.destinations?.[index] && storageMode === 'shared' && canBundle(assets[index]);
  if (!campaign.destinations?.[index] && !instagram && !canChooseBundle) return '';
  const destinations = instagram || campaign.destinations?.[index]
    ? channelIcons(index) + '<p class="date">' + safe(channelLabel(index)) + ' · ' +
      (isImmediate(index) ? 'Ready for Post now' : isScheduled(index) ? (scheduledPublication(index) ? 'Automatic publishing scheduled' : 'Plan date only') : 'Choose a date to plan this draft') + '</p>'
    : '';
  const story = hasStory
    ? '<div class="story-destination"><span class="instagram-story-icon" aria-hidden="true">+</span> Instagram Story</div>'
    : '';
  const bundle = canChooseBundle
    ? '<div class="draft-actions"><button type="button" class="secondary" id="toggle-bundle" aria-pressed="' + isBundled(index) + '">Bundle Instagram and Facebook</button>' +
      (isBundled(index) ? '<button type="button" class="secondary" id="copy-shared-caption">Copy caption</button>' +
        '<a class="secondary" href="https://business.facebook.com/" target="_blank" rel="noopener noreferrer">Open Meta Business Suite</a>' : '') + '</div>'
    : '';
  return '<section class="attachments"><h3>Destinations</h3>' + destinations + story + bundle + '</section>';

}

function renderAttachment(index, readOnly = false) {
  if (storageMode !== 'shared') return '';
  const attachment = campaign.media?.[index];
  const embedded = attachment?.ids.map((id, position) => attachment.format === 'reel'
    ? '<video playsinline controls preload="metadata" src="/api/media/' + safe(id) + '"></video>'
    : imagePreviewButton(id, attachment.format === 'carousel' ? 'Slide ' + (position + 1) : 'Attached photo')).join('') ?? '';
  return '<section class="attachments"><h3>Media</h3>' +
    (attachment ? '<p class="date">' + formatLabel[attachment.format] + (readOnly ? '' : ' · ' + (attachment.approved ? 'Media approved' : 'Needs media approval')) + '</p><div class="attachments-preview' + (attachment.format === 'photo' ? ' attachments-preview-photo' : '') + '">' + embedded + '</div>'
      : '<p class="date">No media attached.</p>') +
    (readOnly ? '' : '<div class="draft-actions"><button class="secondary" id="asset-media">' + (attachment ? 'Change media' : 'Attach media') + '</button>' +
    (assets[index][6] === 'reel'
      ? '<button class="primary" id="create-video-reel">Create video Reel</button>'
      : '<button class="secondary" id="generate-media">Generate media</button>') +
    (['instagram','facebook','tiktok','video'].includes(assets[index][1]) && assets[index][6] !== 'story'
      ? '<button class="secondary" id="build-reel">Build Reel</button>' : '') +
    (attachment ? '<button class="' + (attachment.approved ? 'secondary' : 'primary') + '" id="approve-media">' + (attachment.approved ? 'Remove media approval' : 'Approve media') + '</button>' +
      '<button class="secondary" id="remove-attachments">Remove attachments</button>' : '') + '</div>') + '</section>';
}

function editDraft() {
  const index = activeAsset;
  const [, , title, copy, details] = assets[index];
  el('preview-content').innerHTML = '<div class="dialog-inner"><h2 id="preview-title">Edit draft</h2>' +
    '<form class="form-stack" id="draft-form"><label>Title<input name="title" required maxlength="150" value="' + safe(title) + '"></label>' +
    '<label>Copy<textarea name="copy" maxlength="8000" required>' + safe(copy) + '</textarea></label>' +
    '<label>Storyboard or creative details<textarea name="details" maxlength="8000">' + safe(details) + '</textarea></label>' +
    '<div class="draft-actions"><button class="primary" type="submit" id="save-draft">Save changes</button><button type="button" class="secondary" id="cancel-edit">Cancel</button></div>' +
    '<p class="date">Changes clear copy approval.</p></form></div>';
  const form = el('draft-form');
  form.elements.title.focus();
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const { title, copy, details } = Object.fromEntries(new FormData(form));
    if (!title.trim() || !copy.trim()) {
      announce('Add a title and copy before saving.');
      return;
    }
    const edits = { ...campaign.edits, [index]: [title.trim(), copy.trim(), details.trim()] };
    const approved = (campaign.approved ?? []).filter(item => item !== index);
    if (await updateCampaign({ edits, approved })) {
      if (el('preview').open && activeAsset === index) preview(index);
      announce('Draft saved for review.');
    }
  });
  updateControls();
}

el('website').value = defaultHost;
const createDialog = el('create-dialog');
const createForm = el('create-draft');
const storyOption = el('create-also-story');
const storyOptionRow = el('composer-story-option');
const postTypes = {
  photo: { label:'Image', icon:'image', hint:'A single image and caption', destinations:{ instagram:'photo', facebook:'facebook', tiktok:'tiktokPhoto' } },
  carousel: { label:'Carousel', icon:'layers', hint:'A swipeable sequence of images', destinations:{ instagram:'carousel', tiktok:'tiktokCarousel' } },
  reel: { label:'Reel or short video', icon:'video', hint:'A vertical video and caption', destinations:{ instagram:'reel', facebook:'facebookReel', tiktok:'tiktok' } },
  story: { label:'Story', icon:'story', hint:'A short update or interactive idea', destinations:{ instagram:'story' } }
};
const composerAI = el('create-ai-generate');
const composerAIStatus = el('create-ai-status');
const composerAIProgress = el('create-ai-progress');
let composerDraftRequest;
let composerMedia;
let composerDraftRisk = '';
let composerSaving = false;
const discardAIDialog = el('discard-ai-draft');

function warnBeforeLeavingComposer(event) {
  event.preventDefault();
  event.returnValue = true;
}
function setComposerDraftRisk(risk) {
  composerDraftRisk = risk;
  if (risk) window.addEventListener('beforeunload',warnBeforeLeavingComposer);
  else window.removeEventListener('beforeunload',warnBeforeLeavingComposer);
}
function requestComposerClose(event) {
  event.preventDefault();
  if (composerSaving || discardAIDialog.open) return;
  if (!composerDraftRisk) {
    createDialog.close();
    return;
  }
  el('discard-ai-draft-message').textContent = composerDraftRisk === 'charged'
    ? 'This AI draft is unsaved. Closing discards it and the credits already used stay spent.'
    : 'Closing discards this draft. If AI writing finishes, the credits may still be used.';
  discardAIDialog.showModal();
}
createDialog.querySelector('.create-close').addEventListener('submit',requestComposerClose);
createDialog.addEventListener('cancel',requestComposerClose);
el('keep-ai-draft').addEventListener('click', () => discardAIDialog.close());
el('confirm-discard-ai-draft').addEventListener('click', () => {
  discardAIDialog.close();
  createDialog.close();
});
const createDestinations = el('create-destinations');
const createChannelOptions = el('create-channel-options');
let chosenFormats = [];
let destinationCheck;
let destinationType;
let authorizationTab;
let authorizingProvider;
let replacingComposerAccount = false;

el('create-formats').innerHTML = Object.entries(postTypes).map(([key, type]) =>
  '<button type="button" class="create-format" data-create-format="' + key + '"><span class="create-format-icon">' +
  icon(type.icon) + '</span><span class="create-format-text"><strong>' + type.label +
  '</strong><span>' + type.hint + '</span></span></button>').join('');

function showPostTypes() {
  destinationCheck?.abort();
  composerDraftRequest?.abort();
  composerAIStatus.textContent = '';
  composerAIStatus.hidden = true;
  composerAIProgress.hidden = true;
  destinationType = null;
  storyOption.checked = false;
  storyOption.disabled = true;
  createForm.hidden = true;
  createDestinations.hidden = true;
  el('create-formats').hidden = false;
}
function openLegacyComposer() {
  setComposerDraftRisk('');
  composerMedia = null;
  createForm.reset();
  composerAIStatus.textContent = '';
  chosenFormats = [];
  showPostTypes();
  el('create-status').textContent = '';
  createDialog.showModal();
}
el('create-post').addEventListener('click', () => openCreation());
createDialog.addEventListener('close', () => {
  setComposerDraftRisk('');
  destinationCheck?.abort();
  composerDraftRequest?.abort();
});

function showCreateEditor(keys) {
  chosenFormats = keys.map(key => createFormats[key]);
  el('create-format-label').textContent = chosenFormats.map(format => format.label).join(' · ');
  el('create-formats').hidden = true;
  createDestinations.hidden = true;
  createForm.hidden = false;
  el('create-plan-date').hidden = chosenFormats[0]?.format === 'reel';
  createForm.elements.when.disabled = el('create-plan-date').hidden;
  renderComposerMedia();
  createForm.elements.title.focus();
}

async function connectComposerAccount(provider, button, session = null) {
  const status = el(session ? 'creation-connections' : 'create-channel-status');
  const tab = window.open('about:blank', '_blank');
  if (!tab) {
    const link = document.createElement('a');
    link.href = '/connections#connect-' + provider;
    link.textContent = 'Open Connections';
    status.replaceChildren('Your browser blocked the authorization tab. ', link);
    return;
  }
  tab.opener = null;
  tab.document.body.textContent = 'Opening ' + channels[provider][0] + ' authorization…';
  button.disabled = true;
  try {
    const response = await fetch('/api/' + provider + '/start', { method:'POST', signal:AbortSignal.timeout(12000) });
    const data = await response.json();
    if (!response.ok || !data.authorize) throw new Error(data.error || 'Could not start authorization.');
    tab.location.replace(data.authorize);
    if (session) {
      if (creation !== session || session.step !== 1) return;
      session.connectionTab = tab;
      session.connectionProvider = provider;
    } else {
      authorizationTab = tab;
      authorizingProvider = provider;
      replacingComposerAccount = button.dataset.replaceConnection === 'true';
    }
    status.textContent = 'Finish connecting in the new tab, then return here.';
  } catch (error) {
    tab.close();
    if ((session ? creation !== session || session.step !== 1 : createDestinations.hidden) || !button.isConnected) return;
    status.textContent = error.message;
    button.disabled = false;
  }
}

function refreshComposerConnections() {
  if (creation?.step === 1 && (creation.connectionTab || creation.refreshConnections)) {
    void chooseCreationSocials(true);
  }
  if (!authorizationTab || !createDialog.open || createDestinations.hidden || !destinationType) return;
  void choosePostType(destinationType, true);
}
window.addEventListener('focus', refreshComposerConnections);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) refreshComposerConnections();
});

async function choosePostType(key, refresh = false) {
  const selected = new Set(refresh ? [...createChannelOptions.querySelectorAll('input[data-destination]:checked')].map(input => input.value) : []);
  const previouslyAvailable = new Set(refresh ? [...createChannelOptions.querySelectorAll('input[data-destination]:enabled')].map(input => input.value) : []);
  if (!refresh) {
    storyOption.checked = false;
    storyOption.disabled = true;
    storyOptionRow.hidden = true;
    authorizationTab = null;
    authorizingProvider = null;
    replacingComposerAccount = false;
  }
  destinationType = key;
  destinationCheck?.abort();
  const controller = destinationCheck = new AbortController();
  const options = Object.entries(postTypes[key].destinations);
  el('create-formats').hidden = true;
  createDestinations.hidden = false;
  if (!refresh) createChannelOptions.replaceChildren();
  const status = el('create-channel-status');
  const next = el('create-channel-next');
  next.disabled = true;
  status.textContent = 'Checking your connected accounts…';
  const accounts = await Promise.all(options.map(async ([provider, format]) => {
    try {
      const response = await fetch('/api/' + provider, { cache:'no-store', signal:controller.signal });
      if (!response.ok) throw new Error('Unavailable');
      const { configured, connection } = await response.json();
      const label = connection?.username ? '@' + connection.username : connection?.name;
      return { provider, format, label, configured, linked: Boolean(connection), ready: Boolean(connection && !connection.expired && !connection.statusUnknown) };
    } catch {
      return { provider, format, label:'Status unavailable', ready:false };
    }
  }));
  if (controller.signal.aborted) return;
  if (authorizationTab?.closed || (!replacingComposerAccount && accounts.some(account => account.provider === authorizingProvider && account.ready))) {
    authorizationTab = null;
    authorizingProvider = null;
  }
  createChannelOptions.replaceChildren();
  for (const account of accounts) {
    const row = document.createElement('div');
    row.className = 'create-channel-row';
    const label = document.createElement('label');
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.value = account.format;
    input.dataset.destination = account.provider;
    input.disabled = !account.ready;
    input.checked = account.ready && (selected.has(account.format) || (refresh && !previouslyAvailable.has(account.format)));
    const platformIcon = document.createElement('span');
    platformIcon.className = 'connection-icon ' + account.provider;
    platformIcon.setAttribute('aria-hidden', 'true');
    platformIcon.innerHTML = icon(account.provider);
    const text = document.createElement('span');
    text.className = 'create-channel-text';
    const name = document.createElement('strong');
    name.textContent = channels[account.provider][0];
    const detail = document.createElement('small');
    detail.textContent = (account.label || 'Not connected') +
      (account.label && !account.ready && account.label !== 'Status unavailable' ? ' · Needs attention' : '');
    text.append(name, detail);
    label.append(platformIcon, text, input);
    row.append(label);
    const canSwitch = account.ready && account.provider === 'tiktok' && account.configured;
    if (!account.ready || canSwitch) {
      const action = document.createElement(account.configured ? 'button' : 'a');
      action.className = 'secondary create-channel-connect';
      const name = channels[account.provider][0];
      if (account.configured) {
        action.type = 'button';
        action.textContent = canSwitch ? 'Switch account' : account.linked ? 'Reconnect' : 'Connect';
        action.dataset.replaceConnection = String(canSwitch);
        if (authorizationTab && !authorizationTab.closed && refresh && !canSwitch && account.provider === authorizingProvider) {
          action.disabled = true;
        }
        action.addEventListener('click', () => void connectComposerAccount(account.provider, action));
      } else {
        action.href = '/connections#connect-' + account.provider;
        action.target = '_blank';
        action.rel = 'noopener';
        action.textContent = 'Manage';
      }
      action.setAttribute('aria-label', canSwitch ? 'Switch TikTok account' : action.textContent + ' ' + name);
      row.append(action);
    }
    if (account.provider === 'instagram' && account.format !== 'story') {
      row.classList.add('create-channel-with-story');
      row.append(storyOptionRow);
    }
    createChannelOptions.append(row);
  }
  const ready = accounts.filter(account => account.ready).length;
  if (!refresh && ready === 1) createChannelOptions.querySelector('input[data-destination]:enabled').checked = true;
  updateComposerDestinations();
  if (authorizationTab?.closed) authorizationTab = null;
  status.replaceChildren();
  if (refresh && authorizationTab && !authorizationTab.closed && !replacingComposerAccount && accounts.some(account => !account.ready && account.configured)) {
    status.textContent = 'Finish connecting in the new tab, or close it to try again.';
  } else if (!ready) {
    const link = document.createElement('a');
    link.href = '/connections';
    link.textContent = 'Open Connections';
    status.append('No compatible accounts are ready. ', link);
  }
}
el('create-formats').addEventListener('click', event => {
  const choice = event.target.closest('[data-create-format]');
  if (choice) void choosePostType(choice.dataset.createFormat);
});
el('create-channel-back').addEventListener('click', () => {
  showPostTypes();
  el('create-formats').querySelector('button').focus();
});
function updateComposerDestinations() {
  const instagramFormat = postTypes[destinationType]?.destinations.instagram;
  const eligible = Boolean(instagramFormat && instagramFormat !== 'story');
  const selected = [...createChannelOptions.querySelectorAll('input[data-destination]:checked')];
  storyOptionRow.hidden = !eligible;
  storyOption.disabled = !eligible || !selected.some(input => input.value === instagramFormat);
  if (storyOption.disabled) storyOption.checked = false;
  el('create-channel-next').disabled = !selected.length;
}
createChannelOptions.addEventListener('change', updateComposerDestinations);
el('create-channel-next').addEventListener('click', () => {
  const selected = [...createChannelOptions.querySelectorAll('input[data-destination]:checked')].map(input => input.value);
  if (selected.length) showCreateEditor(selected);
});

composerAI.addEventListener('click', async () => {
  if (composerAI.disabled || composerSaving || !chosenFormats.length) return;
  const previousRisk = composerDraftRisk;
  const controller = composerDraftRequest = new AbortController();
  setComposerDraftRisk(previousRisk || 'pending');
  const fields = ['title','copy','details'];
  const existing = Object.fromEntries(fields.map(field => [field, createForm.elements[field].value]));
  composerAI.disabled = true;
  composerAIProgress.hidden = false;
  composerAIStatus.hidden = false;
  composerAIStatus.textContent = 'Writing your draft…';
  try {
    const response = await fetch('/api/post-draft', { method:'POST', headers:{ 'Content-Type':'application/json' },
      signal:AbortSignal.any([controller.signal, AbortSignal.timeout(60000)]),
      body:JSON.stringify({ format:chosenFormats[0].format, channels:chosenFormats.map(format => format.channel),
        brief:el('create-ai-brief').value, existing }) });
    const draft = await response.json();
    if (controller.signal.aborted || !createDialog.open) return;
    if (!response.ok) {
      setComposerDraftRisk(previousRisk);
      throw new Error(draft.error || 'Could not generate a draft.');
    }
    setComposerDraftRisk('charged');
    const updated = fields.filter(field => createForm.elements[field].value === existing[field]);
    for (const field of updated) createForm.elements[field].value = draft[field];
    void loadGenerationUsage();
    composerAIStatus.textContent = updated.length === fields.length
      ? 'Draft ready. Select Continue to save it.'
      : 'Draft generated. Fields you edited while it was writing were kept.';
  } catch (error) {
    if (!controller.signal.aborted) composerAIStatus.textContent = error.name === 'TimeoutError' ? 'AI took too long. Try again.' : error.message;
  } finally {
    if (composerDraftRequest === controller) {
      composerDraftRequest = null;
      composerAIProgress.hidden = true;
      composerAI.disabled = false;
    }
  }
});

function renderComposerMedia() {
  const section = el('composer-media');
  const media = composerMedia?.format === chosenFormats[0]?.format ? composerMedia : null;
  section.hidden = !media;
  const attachment = el('composer-media-preview');
  attachment.replaceChildren();
  if (!media) return;
  for (const file of media.files) {
    const preview = document.createElement(media.format === 'reel' ? 'video' : 'img');
    preview.src = file.url || '/api/media/' + encodeURIComponent(file.id);
    if (media.format === 'reel') {
      preview.controls = true;
      preview.playsInline = true;
      preview.preload = 'metadata';
    } else preview.alt = file.description;
    attachment.append(preview);
  }
}
el('remove-composer-media').addEventListener('click', () => {
  composerMedia = null;
  renderComposerMedia();
});

function openInspiredDraft(format, title, copy, details, media, chooseDestinations = false) {
  if (el('create-post').disabled) return;
  openLegacyComposer();
  composerMedia = media;
  if (chooseDestinations) void choosePostType(format);
  else showCreateEditor([format]);
  createForm.elements.title.value = title;
  createForm.elements.copy.value = copy;
  createForm.elements.details.value = details;
}
for (const container of [el('overview-dashboard'), el('inspiration-view')]) {
  container.addEventListener('click', event => {
    const button = event.target.closest('[data-idea]');
    const idea = button && dashboardIdeas[Number(button.dataset.idea)];
    if (!idea || el('create-post').disabled) return;
    if (industryInspiration.includes(idea.goal)) {
      openCreation();
      if (creation) {
        creation.type = 'video';
        creation.referenceBrief = idea.generationBrief.slice(0, 600);
        creationPrompt.elements.brief.value = creation.referenceBrief;
        void chooseCreationSocials();
      }
      return;
    }
    const photos = idea.format === 'carousel' ? idea.starterPhotos
      : idea.format === 'photo' ? [idea.preview] : [];
    const media = photos?.length ? {
      format: createFormats[idea.format].format,
      files: photos.map(([photo, description]) => ({ url: '/idea-previews/' + photo + '.jpg', description }))
    } : null;
    openInspiredDraft(idea.format, idea.title, idea.copy, idea.details, media);
    el('create-ai-brief').value = idea.generationBrief.slice(0, 1200);
  });
}
function refreshInspiration() {
  renderDashboard();
  updateControls();
}
el('template-format').addEventListener('change', refreshInspiration);
el('inspiration-search').addEventListener('input', refreshInspiration);
el('inspiration-goals').addEventListener('click', event => {
  const goal = event.target.closest('[data-inspiration-goal]');
  if (!goal) return;
  inspirationGoal = goal.dataset.inspirationGoal;
  refreshInspiration();
  el('inspiration-goals').querySelector('[aria-pressed="true"]').focus();
});
el('ad-inspiration-form').addEventListener('submit', event => {
  event.preventDefault();
  const { reference, angle, format } = Object.fromEntries(new FormData(event.currentTarget));
  const status = el('ad-inspiration-status');
  const url = URL.canParse(reference) ? new URL(reference) : null;
  if (!url || url.protocol !== 'https:' || url.username || url.password || !angle.trim() || !Object.hasOwn(createFormats, format)) {
    status.textContent = 'Add a public HTTPS reference and describe the idea you want to adapt.';
    return;
  }
  status.textContent = '';
  const name = business();
  openInspiredDraft(format, ('Ad-inspired idea for ' + name).slice(0, 150), profile?.cta || '',
    'Creative angle: ' + angle.trim() + '\nReference: ' + url.href +
    '\nAdapt this idea using your own examples and imagery.' +
    (profile ? '\nAudience: ' + profile.audience + '\nVoice: ' + profile.voice + '\nOffer: ' + profile.offer : ''));
});
el('overview-calendar').addEventListener('click', () => document.querySelector('[data-view="calendar"]').click());
el('change-create-format').addEventListener('click', () => {
  if (composerDraftRequest || composerSaving) return;
  showPostTypes();
  el('create-formats').querySelector('button').focus();
});
el('library-search').addEventListener('input', event => {
  libraryQuery = event.target.value.trim().toLowerCase();
  selectedItems.clear();
  render();
});
el('library-format').addEventListener('change', event => {
  libraryFormat = event.target.value;
  selectedItems.clear();
  render();
});
createForm.addEventListener('submit', async event => {
  event.preventDefault();
  if (busy || !chosenFormats.length) return;
  if (composerDraftRequest) {
    el('create-status').textContent = 'Wait for AI writing to finish before saving.';
    return;
  }
  const alsoStory = !storyOption.disabled && storyOption.checked;
  if (assets.length + (alsoStory ? 2 : 1) > maxCampaignDrafts) {
    el('create-status').textContent = 'There is not enough room for every selected draft in this campaign.';
    return;
  }
  const { title, copy, details, when } = Object.fromEntries(new FormData(createForm));
  const status = el('create-status');
  if (!title.trim() || !copy.trim()) {
    status.textContent = 'Add a title and caption or copy.';
    return;
  }
  const planned = when ? new Date(when) : null;
  if (planned && (!Number.isFinite(planned.getTime()) || localInputValue(planned) !== when)) {
    status.textContent = 'Choose a valid local date and time.';
    return;
  }
  const source = campaign.source ?? (profile
    ? { kind:'business', source:profile.website, links:{ website:profile.ctaUrl } }
    : { source:'https://www.embellishedstudios.com/', links:studioLinks, checkedAt:null });
  const drafts = originalDrafts();
  const index = drafts.length;
  const day = planned?.getDate() ?? 1;
  const format = chosenFormats[0];
  const additions = [[day, format.channel, title.trim(), copy.trim(), details.trim(),
    profile ? 'website' : 'tattoo', format.format, 'manual', crypto.randomUUID()]];
  const destinations = { ...campaign.destinations, [index]: chosenFormats.map(item => item.channel) };
  const instagramStories = { ...campaign.instagramStories };
  if (alsoStory) {
    const storyId = crypto.randomUUID();
    additions.push([day, 'instagram', ('Story: ' + title.trim()).slice(0, 150), copy.trim(), details.trim(),
      profile ? 'website' : 'tattoo', 'story', 'manual', storyId]);
    instagramStories[index] = storyId;
    destinations[index + 1] = ['instagram'];
  }
  const indices = additions.map((_, offset) => index + offset);
  const planDates = { ...campaign.planDates };
  const draftMedia = composerMedia?.format === format.format ? composerMedia : null;
  const draftBriefs = { ...campaign.draftBriefs };
  const brief = el('create-ai-brief').value.trim();
  indices.forEach(draftIndex => {
    if (brief) draftBriefs[draftIndex] = brief;
    if (planned) planDates[draftIndex] = planned.toISOString();
  });
  const submit = createForm.querySelector('button[type=submit]');
  submit.disabled = true;
  composerSaving = true;
  try {
    const media = { ...campaign.media };
    if (draftMedia) {
      for (const [position, file] of draftMedia.files.entries()) {
        if (file.id) continue;
        status.textContent = 'Saving template media…';
        const response = await fetch(file.url);
        if (!response.ok) throw new Error('Could not load the template image. Try again or remove the media.');
        const { item } = await mediaRequest('/api/media', {
          method: 'POST',
          headers: { 'Content-Type': 'image/jpeg', 'X-File-Name': encodeURIComponent(title.trim() + ' ' + (position + 1) + '.jpg') },
          body: await response.blob()
        });
        file.id = item.id;
      }
      media[index] = {
        format: format.format === 'graphic' ? 'photo' : format.format,
        ids: draftMedia.files.map(file => file.id),
        approved: false
      };
    }
    if (await updateCampaign({
      source, drafts:[...drafts,...additions],
      scheduled: planned ? [...campaign.scheduled,...indices] : campaign.scheduled,
      planDates, destinations, instagramStories, draftBriefs, media
    })) {
      setComposerDraftRisk('');
      createDialog.close();
      preview(index,Boolean(draftMedia && format.format === 'reel'));
      if (format.format === 'reel' && !draftMedia) openStoryReel(index,true);
      else if (alsoStory) announce('Saved post and Instagram Story drafts.');
    } else {
      status.textContent = 'Could not save this draft. Try again with the current campaign.';
    }
  } catch (error) {
    status.textContent = error.message;
  } finally {
    composerSaving = false;
    submit.disabled = false;
  }
});

let menuTrigger;
function setWorkspaceMenu(open) {
  const menu = el('workspace-links');
  menu.hidden = !open;
  for (const id of ['workspace-more', 'workspace-avatar']) {
    const button = el(id);
    button.setAttribute('aria-expanded', String(open && button === menuTrigger));
  }
}
for (const id of ['workspace-more', 'workspace-avatar']) {
  el(id).addEventListener('click', event => {
    menuTrigger = event.currentTarget;
    const opening = el('workspace-links').hidden;
    setWorkspaceMenu(opening);
    if (opening && menuTrigger.id === 'workspace-more') {
      el('workspace-links').querySelector('.mobile-workspace-links button').focus();
    }
  });
}
document.addEventListener('click', event => {
  if (!event.target.closest('#workspace-more, #workspace-avatar, #workspace-links')) setWorkspaceMenu(false);
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !el('workspace-links').hidden) {
    setWorkspaceMenu(false);
    menuTrigger?.focus();
  }
});
document.addEventListener('click', async event => {
  const button = event.target.closest('button');
  if (!button) return;
  if (button.dataset.previewImage) {
    el('image-preview-title').textContent = button.dataset.imageLabel;
    el('image-preview-error').hidden = true;
    const image = el('review-image');
    image.alt = button.dataset.imageLabel;
    image.src = '/api/media/' + encodeURIComponent(button.dataset.previewImage);
    el('image-preview').showModal();
  } else if (button.dataset.view) {
    if (creation?.working) return;
    closeCreation();
    closeAssetPage();
    if (workspaceViews.has(location.pathname)) history.replaceState(history.state, '', '/');
    view = button.dataset.view;
    if (view === 'calendar') {
      const now = Date.now();
      const first = plannedIndices().filter(index => assets[index])
        .map(index => eventTime(assets[index],index).getTime()).filter(time => time >= now);
      calendarDate = first.length ? new Date(Math.min(...first)) : new Date();
    }
    display = view === 'calendar' ? 'calendar' : view === 'library' ? 'grid' : 'list';
    const fromMore = el('workspace-links').contains(button);
    setWorkspaceMenu(false);
    if (fromMore) el('workspace-more').focus();
    filter = 'all';
    selectedItems.clear();
    render();
    window.scrollTo(0, 0);
  } else if (button.dataset.display) {
    display = button.dataset.display;
    selectedItems.clear();
    render();
  } else if (button.dataset.filter) {
    if (filter !== button.dataset.filter) selectedItems.clear();
    filter = button.dataset.filter;
    render();
    document.querySelector('[data-filter="' + filter + '"]').focus();
  } else if (button.dataset.month) {
    calendarDate = new Date(calendarDate.getFullYear(), calendarDate.getMonth() + Number(button.dataset.month), 1);
    render();
    document.querySelector('[data-month="' + button.dataset.month + '"]').focus();
  } else if (button.dataset.asset !== undefined) {
    preview(Number(button.dataset.asset));
  } else if (button.hasAttribute('data-close')) {
    el('preview').close();
  } else if (button.id === 'publish-selected') {
    await publishSelected(button, activeAsset);
  } else if (button.id === 'reschedule-asset' || button.id === 'review-add-to-plan') {
    showReschedule(button.id === 'review-add-to-plan');
  } else if (button.id === 'review-choose-video') {
    void openMedia([activeAsset], false, false, true);
  } else if (button.id === 'open-library') {
    void openAssetPage();
  } else if (button.id === 'approve-selected') {
    const newlyApproved = [...selectedItems].filter(index => !isApproved(index));
    if (!newlyApproved.length) return;
    if (await updateCampaign({ approved: [...(campaign.approved ?? []), ...newlyApproved] })) {
      announce(newlyApproved.length === 1 ? 'Copy approved for 1 post.' : 'Copy approved for ' + newlyApproved.length + ' posts.');
    }
  } else if (button.id === 'delete-selected-drafts') {
    const indices = deletableDraftSelection();
    if (busy || activePublications.size || !indices.length) return;
    const label = indices.length === 1 ? '1 draft' : indices.length + ' drafts';
    if (!window.confirm('Permanently delete ' + label + ' from the Content Library? Attached files stay in the Media Library.')) return;
    const {changes,positions} = removeCampaignDrafts(campaign,originalDrafts(),new Set(indices));
    const remap = map => new Map([...map].flatMap(([key,value]) =>
      typeof key !== 'number' ? [[key,value]] : positions.has(key) ? [[positions.get(key),value]] : []));
    if (await updateCampaign(changes)) {
      postedCalendarDrafts = remap(postedCalendarDrafts);
      const feedback = remap(publicationFeedback);
      publicationFeedback.clear();
      for (const [key,value] of feedback) publicationFeedback.set(key,value);
      selectedItems.clear();
      render();
      announce('Deleted ' + label + '.');
    }
  } else if (button.id === 'attach-selected') {
    openMedia([...selectedItems]);
  } else if (button.id === 'create-video-reel') {
    openStoryReel(activeAsset);
  } else if (button.id === 'build-reel') {
    openMedia([activeAsset], false, true);
  } else if (button.id === 'asset-media' || button.id === 'generate-media') {
    openMedia([activeAsset], button.id === 'generate-media');
  } else if (button.id === 'copy-shared-caption') {
    try {
      await navigator.clipboard.writeText(assets[activeAsset][3]);
      button.textContent = 'Caption copied';
    } catch {
      button.textContent = 'Copy unavailable';
    }
  } else if (button.id === 'toggle-bundle') {
    const index = activeAsset;
    if (!canBundle(assets[index])) return;
    const bundles = { ...campaign.bundles };
    if (isBundled(index)) delete bundles[index];
    else bundles[index] = true;
    if (await updateCampaign({ bundles }) && el('preview').open && activeAsset === index) {
      preview(index);
      el('toggle-bundle')?.focus();
    }
  } else if (button.id === 'approve-media' || button.id === 'remove-attachments') {
    const index = activeAsset;
    const media = { ...campaign.media };
    if (button.id === 'remove-attachments') delete media[index];
    else media[index] = { ...media[index], approved: !media[index].approved };
    if (await updateCampaign({ media }) && el('preview').open) preview(index);
  } else if (button.id === 'edit-asset') {
    editDraft();
  } else if (button.id === 'cancel-edit') {
    preview(activeAsset);
  } else if (button.id === 'approve-asset') {
    const index = activeAsset;
    const approved = campaign.approved ?? [];
    const wasApproved = isApproved(index);
    const next = wasApproved ? approved.filter(item => item !== index) : [...approved, index];
    if (await updateCampaign({ approved: next })) {
      if (el('preview').open && activeAsset === index) preview(index);
      announce(wasApproved ? 'Approval removed.' : 'Draft approved.');
    }
  } else if (button.id === 'sign-out') {
    const response = await fetch('/api/session', { method: 'DELETE' }).catch(() => null);
    if (response?.ok) location.href = '/account';
    else announce('Could not sign out. Try again.');
  } else if (button.dataset.dashboardRemove !== undefined || button.id === 'restore-dashboard-row') {
    const restoring = button.id === 'restore-dashboard-row';
    const index = restoring ? activeAsset : Number(button.dataset.dashboardRemove);
    if (!assets[index] || isDashboardHidden(index) !== restoring) return;
    const hidden = campaign.dashboardHidden ?? [];
    if (await updateCampaign({ dashboardHidden: restoring ? hidden.filter(item => item !== index) : [...hidden, index] })) {
      if (restoring && el('preview').open) preview(index);
      if (!restoring) {
        selectedItems.delete(index);
        updateMediaTools();
        (document.querySelector('.dashboard-remove') ?? el('open-library')).focus();
      }
      announce(restoring ? 'Restored to the dashboard.' : 'Removed from the dashboard. Find the post in the Content Library.', 'success');
    }
  } else if (button.id === 'calendar-visibility') {
    const index = activeAsset;
    const hidden = isCalendarHidden(index);
    const creatorSchedule = { ...campaign.creatorSchedule };
    if (!hidden && assets[index]) delete creatorSchedule[creatorScheduleKey(assets[index])];
    const changes = hidden ? { calendarHidden: restoreCalendarItems([index]) } : {
      calendarHidden: [...(campaign.calendarHidden ?? []), index],
      scheduled: campaign.scheduled.filter(member => member !== index),
      creatorSchedule
    };
    if (await updateCampaign(changes)) {
      if (el('preview').open && activeAsset === index) el('preview').close();
      if (!hidden && view === 'calendar') document.querySelector('[data-month="-1"]')?.focus();
      announce(hidden ? 'Restored to the calendar.' : 'Removed from the calendar. The post is still in the Content Library.', 'success');
    }
  } else if (button.id === 'schedule-asset') {
    const scheduled = isScheduled(activeAsset);
    const index = activeAsset;
    const group = campaignTimingGroup(campaign, index);
    const next = scheduled ? campaign.scheduled.filter(item => !group.includes(item)) : [...new Set([...campaign.scheduled, ...group])];
    const immediate = { ...campaign.immediate };
    if (!scheduled) for (const member of group) delete immediate[member];
    if (!await updateCampaign({ scheduled: next, immediate, calendarHidden: scheduled ? campaign.calendarHidden : restoreCalendarItems(group) })) return;
    if (el('preview').open && activeAsset === index) {
      preview(index);
      el('schedule-asset').focus();
    }
    announce(scheduled ? 'Removed from the campaign plan.' : 'Added to the campaign plan.');
  } else if (button.id === 'export') {
    exportCalendar();
  } else if (button.id === 'schedule') {
    const scheduled = assets.flatMap((_, index) => isCalendarHidden(index) || isImmediate(index) ? [] : [index]);
    const count = scheduled.length - plannedIndices().length;
    if (await updateCampaign({ scheduled })) {
      announce(count + ' items added to the campaign plan.');
    }
  }
});
el('preview').addEventListener('close', () => {
  const triggers = document.querySelectorAll('[data-asset="' + activeAsset + '"]');
  Array.from(triggers).find(trigger => trigger.getClientRects().length)?.focus();
});
function exportCalendar() {
  const escape = value => value.replaceAll('\\', '\\\\').replaceAll(';', '\\;').replaceAll(',', '\\,').replaceAll('\n', '\\n');
  const stamp = new Date().toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
  const events = plannedIndices().flatMap(index => {
    const asset = assets[index];
    const [day, channel, title, , , destination] = asset;
    const start = eventTime(asset,index);
    const icsTime = date => date.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
    const link = (campaign.source?.links ?? studioLinks)[destination];
    return ['BEGIN:VEVENT', 'UID:' + workspace + '-202612' + draftSlot(asset).replaceAll(':','-') + '@socialforge', 'DTSTAMP:' + stamp,
      'DTSTART:' + icsTime(start), 'DTEND:' + icsTime(new Date(start.getTime() + 30 * 60000)),
      'SUMMARY:' + escape(channelLabel(index) + ' draft: ' + title),
      'DESCRIPTION:' + escape('Review this draft in SocialForge. Campaign link: ' + link), 'END:VEVENT'];
  });
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//SocialForge//Campaign Calendar//EN', ...events, 'END:VCALENDAR'];
  const url = URL.createObjectURL(new Blob([lines.join('\r\n') + '\r\n'], {type:'text/calendar;charset=utf-8'}));
  const download = document.createElement('a');
  download.href = url;
  download.download = workspace + '-december.ics';
  download.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function loadGenerationUsage() {
  try {
    generationUsage = await mediaRequest('/api/generation-usage');
    updateCreationScriptModels();
    clearTimeout(usageRefreshTimer);
    if (generationUsage.campaignPending) usageRefreshTimer = setTimeout(loadGenerationUsage, 15000);
    const reset = new Intl.DateTimeFormat('en-US', { dateStyle:'medium', timeZone:'America/Denver' }).format(new Date(generationUsage.resetAt));
    const { creditsRemaining, monthly, allowance, purchased } = generationUsage;
    const count = new Intl.NumberFormat();
    el('dashboard-credit-total').textContent = count.format(creditsRemaining) +
      (creditsRemaining === 1 ? ' credit available' : ' credits available');
    el('dashboard-credit-breakdown').textContent = count.format(monthly) + ' / ' +
      count.format(allowance) + ' monthly left' + (purchased ? ' · ' + count.format(purchased) + ' purchased' : '');
    el('dashboard-credit-balance').hidden = false;
    el('generation-usage').textContent = generationUsage.creditsRemaining + ' credits available (' +
      generationUsage.monthly + ' monthly, ' + generationUsage.purchased + ' purchased). Monthly credits reset ' + reset + '.';
    el('image-usage').textContent = generationUsage.creditsRemaining + ' credits available. Each image or carousel slide costs 5.';
    updateControls();
    if (mediaDialog.open) {
      updateLibraryControls();
      if (!el('image-generator').hidden) updateImageGenerationControls();
    }
  } catch { /* Existing server limits still apply if the allowance cannot be displayed. */ }
}

function refreshCreditsOnReturn() {
  if (storageMode !== 'shared') return;
  void loadGenerationUsage().then(() => {
    if (storyReel && storyReelDialog.open) renderStoryReel(storyReel);
  });
}
window.addEventListener('focus',refreshCreditsOnReturn);
document.addEventListener('visibilitychange',() => {
  if (document.visibilityState === 'visible' && storyReelDialog.open) refreshCreditsOnReturn();
});

el('retry-campaign-media').addEventListener('click', async () => {
  if (busy) return;
  busy = true;
  updateControls();
  try {
    const saved = await mediaRequest('/api/campaign/retry-media', { method:'POST' });
    version = saved.version;
    setCampaign(saved.campaign);
    watchCampaignMedia();
  } catch (error) {
    announce(error.message);
  } finally {
    busy = false;
    updateControls();
  }
});

let campaignMediaTimer;
function watchCampaignMedia() {
  clearTimeout(campaignMediaTimer);
  if (storageMode !== 'shared' || campaign.mediaPreparation?.status !== 'running') return;
  campaignMediaTimer = setTimeout(async () => {
    if (!busy) {
      try {
        const response = await fetch('/api/campaign-state', { cache: 'no-store', signal: AbortSignal.timeout(10000) });
        if (response.ok) {
          const saved = await response.json();
          const interrupted = saved.version === version && saved.campaign?.mediaPreparation?.status === 'interrupted';
          if (!busy && (saved.version > version || interrupted)) {
            const previous = campaign;
            version = saved.version;
            setCampaign(saved.campaign);
            render();
            if (campaign.mediaPreparation?.status !== 'running') void loadGenerationUsage();
            const dialog = el('preview');
            if (dialog.open && !mediaDialog.open && dialog.querySelector('.scrollable-dialog-header') &&
                previous.mediaPreparation?.id === campaign.mediaPreparation?.id &&
                JSON.stringify(previous.media?.[activeAsset]) !== JSON.stringify(campaign.media?.[activeAsset])) {
              const scrollTop = dialog.scrollTop;
              preview(activeAsset);
              dialog.scrollTop = scrollTop;
            }
          }
        }
      } catch { /* Poll again while preparation is in progress. */ }
    }
    watchCampaignMedia();
  }, 5000);
}

function showSource() {
  const status = el('generation-status');
  el('retry-campaign-media').hidden = true;
  if (!campaign.source) {
    status.textContent = profile ? 'Your business profile is ready to use.' : 'Preview starter drafts or generate a new campaign with AI.';
    return;
  }
  const checked = campaign.source.checkedAt && new Intl.DateTimeFormat('en-US', { dateStyle:'medium', timeStyle:'short', timeZone:'America/Denver' }).format(new Date(campaign.source.checkedAt));
  const source = document.createElement('a');
  source.href = campaign.source.source;
  source.target = '_blank';
  source.rel = 'noopener noreferrer';
  source.textContent = business() + ' website';
  const sourceStatus = profile ? 'Based on your business profile' : checked ? 'Website checked ' + checked + ' MT' : 'Used saved studio details because the live website check was unavailable';
  status.replaceChildren(assets.length + (campaign.drafts ? ' AI drafts · ' : ' template drafts · ') + sourceStatus);
  if (campaign.source.source) status.append(' · ', source);
  const media = campaign.mediaPreparation;
  el('retry-campaign-media').textContent = media?.reels ? 'Retry missing campaign media' : 'Retry missing suggested images';
  el('retry-campaign-media').hidden = !(media && ['partial','interrupted'].includes(media.status) && (media.retries ?? 0) < 1);
  if (media?.status === 'running') status.append((media.reels ? ' · Generating campaign media (' : ' · Preparing suggested images (') + media.processed + ' of ' + media.total + ' drafts checked).');
  else if (media?.status === 'completed') status.append(media.reels ? ' · Campaign media attached for review.' : ' · Suggested images attached for review.');
  else if (media?.status === 'partial' || media?.status === 'interrupted') status.append(media.reels ? ' · Attached '+media.attached+' campaign assets. Retry missing media when ready.' : ' · Attached ' + media.attached + ' suggested images. Use Generate media on any drafts still missing an image.');
  else if (media?.status === 'unavailable') status.append(' · Suggested images unavailable. You can attach files from the Media Library.');
}

campaignOptionsForm.addEventListener('change', updateControls);

el('open-generate-form').addEventListener('submit', event => {
  event.preventDefault();
  if (busy || storageMode !== 'shared' || generationUsage?.campaignPending) return;
  const input = el('website').value.trim();
  const status = el('generation-status');
  let website;
  try { website = new URL(input.includes('://') ? input : 'https://' + input); } catch {}
  if (!profile && (!website || !['http:', 'https:'].includes(website.protocol) || website.hostname.replace(/^www\./, '') !== defaultHost || website.username || website.password || website.port)) {
    status.textContent = 'This workspace uses embellishedstudios.com.';
    el('website').focus();
    return;
  }
  updateControls();
  campaignOptionsDialog.showModal();
});
el('cancel-generate').addEventListener('click', () => campaignOptionsDialog.close());

campaignOptionsForm.addEventListener('submit', async event => {
  event.preventDefault();
  if (el('confirm-generate').disabled || !campaignOptionsDialog.open) return;
  const status = el('generation-status');
  const period = campaignLength.value;
  const prepareImages = campaignImages.checked;
  const quote = campaignQuote();
  const query = new URLSearchParams({period});
  if (quote.reelCount) {
    query.set('reels','1');
    query.set('images',prepareImages ? '1' : '0');
    query.set('quote',quote.maxCost);
  }
  campaignOptionsDialog.close();
  busy = true;
  updateControls();
  el('generate-label').textContent = 'Generating drafts…';
  monthCreditLabel.hidden = true;
  status.textContent = profile ? 'Drafting a campaign from your business profile.' : 'Checking the studio website and drafting your campaign. This may take a moment.';
  let errorMessage = 'Campaign generation could not finish. Your saved drafts are still available.';
  try {
    const response = await fetch('/api/campaign?' + query, { method:'POST', cache:'no-store' });
    const result = await response.json();
    if (!response.ok) {
      errorMessage = result.error || errorMessage;
      throw new Error('Campaign request failed');
    }
    errorMessage = 'Could not save the generated drafts. Your previous campaign is still available.';
    const next = { ...result, approved: [], edits: {} };
    delete next.generationToken;
    delete next.reelRequest;
    const refreshed = preserveApprovedPosts(campaign, originalDrafts(), next);
    if (await save(refreshed, prepareImages, result.generationToken, result.reelRequest)) {
      selectedItems.clear();
      filter = 'all';
      display = 'list';
      el('preview').close();
      render();
      watchCampaignMedia();
    }
  } catch {
    status.textContent = errorMessage;
  } finally {
    busy = false;
    updateControls();
    el('generate-label').textContent = 'Generate campaign';
    monthCreditLabel.hidden = false;
    void loadGenerationUsage();
  }
});
const formatLabel = { photo:'Photo', reel:'Reel', carousel:'Photo carousel' };
const mediaDialog = el('media-dialog');
const attachForm = el('attach-media');
const reelForm = el('build-reel-form');
const reelPreview = el('rendered-reel');
const useRenderedReel = el('use-rendered-reel');
let renderedReelId;
el('review-image').addEventListener('error', () => { el('image-preview-error').hidden = false; });
let library = [];
let mediaTargets = [];
let chosenMedia = [];
let libraryBusy = false;
let libraryLoading = false;

function deletableDraftSelection(visible = items()) {
  if (view !== 'library' || display === 'calendar' || !campaign.drafts) return [];
  return visible.filter(({index}) => selectedItems.has(index) && !publishedPlatforms(index).length && !isScheduled(index))
    .map(({index}) => index);
}

function updateMediaTools() {
  const shared = storageMode === 'shared';
  const canSelect = display !== 'calendar' && ['shared', 'browser'].includes(storageMode);
  const visible = canSelect ? items() : [];
  const selectedCount = visible.filter(({ index }) => selectedItems.has(index)).length;
  const selectAll = el('select-all');
  el('media-tools').hidden = !shared && !canSelect;
  el('open-library').hidden = !shared;
  el('open-library').disabled = busy;
  el('select-all-label').hidden = !canSelect;
  el('select-all-text').textContent = filter === 'all' ? 'Select all posts' : 'Select all shown posts';
  selectAll.disabled = busy || !visible.length;
  selectAll.checked = visible.length > 0 && selectedCount === visible.length;
  selectAll.indeterminate = selectedCount > 0 && selectedCount < visible.length;
  el('approve-selected').hidden = !canSelect;
  el('approve-selected').disabled = busy || !visible.some(({ index }) => selectedItems.has(index) && !isApproved(index));
  el('attach-selected').hidden = !shared || !canSelect;
  el('attach-selected').disabled = busy || !selectedCount;
  const deletable = deletableDraftSelection(visible).length;
  const deleteButton = el('delete-selected-drafts');
  deleteButton.hidden = view !== 'library' || !canSelect || !selectedCount;
  deleteButton.disabled = busy || Boolean(activePublications.size) || !deletable;
  deleteButton.textContent = deletable && deletable !== selectedCount ? 'Delete '+deletable+(deletable === 1 ? ' draft' : ' drafts') : 'Delete selected drafts';
  el('selection-count').textContent = selectedCount ? selectedCount + ' selected' +
    (view === 'library' && deletable < selectedCount ? ' · Only unpublished, unscheduled drafts can be deleted.' : '') : '';
}

async function mediaRequest(path, options = {}) {
  const response = await fetch(path, { cache:'no-store', ...options });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || (response.status === 413
    ? 'This upload is too large. For inspiration, try uploading a screenshot from the video.'
    : 'The request failed (' + response.status + '). Try again.'));
  return data;
}

function updateReferenceClear(id) {
  const input = el(id);
  const clear = el(id + '-clear');
  clear.hidden = input.files.length === 0;
  clear.disabled = input.disabled;
}
for (const id of ['story-reel-reference','image-reference']) {
  const input = el(id);
  input.addEventListener('change', () => updateReferenceClear(id));
  el(id + '-clear').addEventListener('click', () => {
    input.value = '';
    updateReferenceClear(id);
    input.focus();
  });
}

async function referenceJpeg(source, width, height) {
  const scale = Math.min(1,1600 / Math.max(width,height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1,Math.round(width * scale));
  canvas.height = Math.max(1,Math.round(height * scale));
  const context = canvas.getContext('2d');
  context.fillStyle = '#fff';
  context.fillRect(0,0,canvas.width,canvas.height);
  context.drawImage(source,0,0,canvas.width,canvas.height);
  return new Promise(resolve => canvas.toBlob(resolve,'image/jpeg',.9));
}

async function videoReferenceJpeg(file) {
  const video = document.createElement('video');
  video.preload = 'auto';
  video.muted = true;
  video.playsInline = true;
  const url = URL.createObjectURL(file);
  try {
    await new Promise((resolve,reject) => {
      const timeout = setTimeout(() => reject(new Error('Reference preview timed out.')),12000);
      video.onloadeddata = () => { clearTimeout(timeout); resolve(); };
      video.onerror = () => { clearTimeout(timeout); reject(new Error('Unsupported reference video.')); };
      video.src = url;
      video.load();
    });
    if (!video.videoWidth || !video.videoHeight) return null;
    return await referenceJpeg(video,video.videoWidth,video.videoHeight);
  } finally {
    video.removeAttribute('src');
    video.load();
    URL.revokeObjectURL(url);
  }
}

async function pngReferenceAsJpeg(file) {
  if (file.size > 8 * 1024 * 1024) throw new Error('Reference images can be up to 8 MB.');
  let jpeg;
  try {
    const bitmap = await createImageBitmap(file);
    try { jpeg = await referenceJpeg(bitmap,bitmap.width,bitmap.height); }
    finally { bitmap.close(); }
  } catch { jpeg = null; }
  if (!jpeg) throw new Error('Could not open this PNG. Try a JPEG instead.');
  return new File([jpeg],file.name.replace(/\.png$/i,'') + '.jpg',{type:'image/jpeg'});
}

async function generationRequest(input, data) {
  const file = input.files[0];
  if (!file) return {headers:{'Content-Type':'application/json'},body:JSON.stringify(data)};
  const extension = file.name.split('.').pop().toLowerCase();
  const isVideo = ['mp4','mov'].includes(extension);
  if ((!isVideo && !['jpg','jpeg','png'].includes(extension)) || !file.size) {
    throw new Error('Choose a JPEG, PNG, MP4, or MOV reference.');
  }
  if (!isVideo && file.size > 8 * 1024 * 1024) throw new Error('Reference images can be up to 8 MB.');
  let type = isVideo ? 'video/mp4' : 'image/jpeg';
  let body = file;
  let name = file.name;
  if (isVideo && (extension === 'mov' || file.size > 24 * 1024 * 1024)) {
    try { body = await videoReferenceJpeg(file); }
    catch { body = null; }
    if (!body) throw new Error('This browser could not read the video frame. Upload a screenshot from the video or an MP4 up to 24 MB.');
    type = 'image/jpeg';
    name = file.name.replace(/\.[^.]+$/i,'-reference.jpg');
  } else if (extension === 'png') {
    body = await pngReferenceAsJpeg(file);
    name = body.name;
  }
  const form = new FormData();
  form.set('input',JSON.stringify(data));
  form.set('reference',new Blob([body],{type}),name);
  return {body:form};
}

const recipeDialog = el('creative-recipe-dialog');
const recipeForm = el('creative-recipe-form');
let recipes = [];
let activeRecipe;

const runwayGuides = [
  { id:'product_ad', name:'Product Ad', video:true, summary:'Turn a product photo into a short product spot.',
    inputs:'Product photo. Add the product benefit, setting, lighting, and camera direction.',
    prompt:'Open on a tight detail of [product] in soft studio light. Pull back to show it in use and highlight [one benefit]. Finish on a clear hero shot against a clean background.' },
  { id:'product_swap', name:'Product Swap', video:true, summary:'Replace the featured product in an existing video.',
    inputs:'Original video, a photo of the original product, and photos of the replacement product. This recipe is guided by reference media.' },
  { id:'product_ugc', name:'Product UGC', video:true, summary:'Make a casual creator-led product video.',
    inputs:'Creator image and product image. Add product context, delivery style, or dialogue.',
    prompt:'Film a casual handheld introduction to [product]. Open with [relatable problem], demonstrate the product in hand, and explain [one benefit] in a conversational voice.' },
  { id:'multi_shot_video', name:'Multi-Shot Video', video:true, summary:'Turn a story into a sequence of shots.',
    inputs:'In auto mode, write a story brief. Runway also documents a custom mode with 3–5 timed shots.',
    prompt:'Open with a close-up of [the problem]. Cut to a wider view showing [product or service] in use. Finish on the result and leave space for a short call to action. Use quick cuts and light instrumental audio.' },
  { id:'ad_localization', name:'Ad Localization', video:false, summary:'Adapt the text in an existing ad image for another language.',
    inputs:'Source ad image and a target language code, such as es for Spanish. The language setting guides this recipe.' },
  { id:'marketing_stock_image', name:'Marketing Stock Image', video:false, summary:'Create campaign imagery from a marketing brief.',
    inputs:'Describe the subject, audience, channel, mood, and scene. A brand logo is optional.',
    prompt:'Create an editorial lifestyle image of [subject] for [audience] on [channel]. Set it in [location] with [lighting and mood]. Leave clean space on the left for headline copy.' },
  { id:'product_campaign_image', name:'Product Campaign Image', video:false, summary:'Generate coordinated product images for a campaign.',
    inputs:'Product photo and a brief describing the audience, settings, and visual direction.',
    prompt:'Create a coordinated product campaign for [audience]. Show [product] in a clean hero image and in use in relevant settings. Keep colors, lighting, and styling consistent across the set.' }
];

function recipeStarter(guide) {
  if (!profile?.name) return '';
  const brand = profile.name;
  const offer = profile.offer?.trim().slice(0,300);
  const subject = offer ? brand + ' and its offer: ' + offer : brand;
  switch (guide.id) {
    case 'multi_shot_video':
      return 'Create a vertical ad about ' + subject + '. Open with a concrete problem its customers face. Cut to the actual workflow or service that solves it, using close-ups of the key action. Show the immediate result and end on the configured call to action. If this is software, make the product workflow the main visual and use a supplied starting image for screen details. Keep the cuts brisk and use light instrumental audio.';
    case 'product_ad':
      return 'Make a short spot for ' + subject + '. Open on a detail from the supplied product photo, show the product in use, and finish on a clean hero shot.';
    case 'product_ugc':
      return 'Film a casual creator-led ad for ' + subject + '. Show the supplied product in use and describe one verifiable benefit in a short, conversational line.';
    case 'marketing_stock_image':
      return 'Create editorial marketing photos for ' + subject + '. Show customers using the offer in a plausible setting. Use natural light and leave room for ad copy.';
    case 'product_campaign_image':
      return 'Create a coordinated campaign for ' + subject + '. Use the supplied product photo to anchor a hero image, a close-up and two scenarios where the product is used.';
    default:
      return '';
  }
}

function renderCreativeLibrary() {
  const featured = [...recipes].sort((a,b) => b.uses - a.uses).slice(0, 3);
  const useButton = recipe => '<button class="secondary" type="button" data-creative-recipe="' +
    safe(recipe.id) + '">Use recipe · ' + recipe.cost + ' credits</button>';
  const card = (guide, showGuide) => {
    const recipe = recipes.find(item => item.id === guide.id);
    const docs = 'https://docs.dev.runwayml.com/recipes/' + guide.id.replaceAll('_','-') + '/';
    const preview = '/idea-previews/recipe-' + guide.id.replaceAll('_','-') + '.jpg';
    return '<article class="creative-recipe-card"><figure class="recipe-preview"><img src="' + preview +
      '" alt="" loading="lazy" decoding="async"><figcaption>AI example</figcaption></figure><h3>' + safe(guide.name) + '</h3><p class="date">' +
      safe(guide.summary) + '</p>' + (showGuide
        ? '<p>' + safe(guide.inputs) + '</p>' +
          (guide.prompt ? '<details><summary>Starter prompt</summary><label class="recipe-starter">Edit example<textarea rows="4" maxlength="1500">' +
            safe(guide.prompt) + '</textarea></label></details>' : '') +
          '<a href="' + docs + '" target="_blank" rel="noopener">Runway guide <span aria-hidden="true">↗</span></a>' : '') +
      (recipe ? useButton(recipe) : '<p class="date">Available through Runway</p>') + '</article>';
  };
  const featuredRail = el('creative-trending');
  featuredRail.innerHTML = featured.map(recipe => runwayGuides.find(guide => guide.id === recipe.id))
    .filter(Boolean).map(guide => card(guide,false)).join('');
  featuredRail.hidden = !featuredRail.children.length;
  if (view !== 'recipes') return;
  el('creative-library-list').innerHTML = [
    ['video', 'Video recipes', runwayGuides.filter(guide => guide.video)],
    ['image', 'Image recipes', runwayGuides.filter(guide => !guide.video)]
  ].map(([id, label, matches]) =>
    '<section class="inspiration-shelf"><h2 id="creative-category-' + id + '">' + label +
    '</h2><div class="recipe-guide-grid" role="region" aria-labelledby="creative-category-' + id + '">' +
    matches.map(guide => card(guide,true)).join('') + '</div></section>').join('');
}

async function loadCreativeLibrary() {
  try {
    const data = await mediaRequest('/api/creative-recipes');
    recipes = data.enabled ? data.recipes : [];
    const status = el('creative-library-status');
    status.hidden = recipes.length > 0;
    status.textContent = recipes.length ? '' : 'Runway recipes are currently unavailable.';
    renderDashboard();
  } catch {
    el('creative-library-status').textContent = 'Could not load Runway recipes. Refresh to try again.';
  }
}
for (const container of [el('creative-dashboard'), el('creative-library-list'), el('overview-dashboard'), el('inspiration-view')]) {
  container.addEventListener('click',event => {
    const button = event.target.closest('[data-creative-recipe]');
    const recipe = recipes.find(item => item.id === button?.dataset.creativeRecipe);
    if (!recipe || recipeDialog.open) return;
    const idea = dashboardIdeas[button.dataset.recipeIdea];
    const jobKey = JSON.stringify(['creative-template-job', workspace, recipe.id, idea?.title]);
    activeRecipe = {recipe, idea, jobKey, requestId: sessionStorage.getItem(jobKey), outputs:[]};
    el('creative-recipe-title').textContent = idea?.title || recipe.name;
    recipeForm.reset();
    el('creative-recipe-captions').value = '';
    const guide = runwayGuides.find(item => item.id === recipe.id);
    const editedPrompt = button.closest('.creative-recipe-card')?.querySelector('textarea')?.value.trim();
    const customPrompt = editedPrompt && editedPrompt !== guide?.prompt ? editedPrompt : '';
    recipeForm.elements.prompt.value = (idea?.generationBrief || customPrompt ||
      (guide ? recipeStarter(guide) : '')).slice(0,1500);
    const brandNote = el('creative-recipe-brand');
    brandNote.hidden = !profile?.name || recipe.brief === false;
    brandNote.textContent = profile?.name ? 'Brand profile applied: ' + profile.name : '';
    const prompt = recipeForm.elements.prompt;
    el('creative-recipe-brief').hidden = recipe.brief === false;
    prompt.required = (recipe.brief ?? true) === true;
    const reference = el('creative-recipe-reference');
    reference.required = Boolean(recipe.reference);
    reference.disabled = Boolean(recipe.files);
    el('creative-recipe-reference-label').hidden = reference.disabled;
    const inputs = el('creative-recipe-inputs');
    inputs.hidden = !recipe.files;
    inputs.innerHTML = recipe.files?.map(field => '<label>' + safe(field.label) +
      '<input type="file" name="' + safe(field.name) + '" accept="' +
      (field.type === 'video/mp4' ? '.mp4' : '.jpg,.jpeg,.png') + '"' + (field.optional ? '' : ' required') +
      '></label>').join('') ?? '';
    if (recipe.language) inputs.insertAdjacentHTML('beforeend',
      '<label>Target language code<input name="targetLanguage" required maxlength="20" placeholder="es, fr, or zh-Hant"></label>');
    const preset = el('creative-recipe-preset');
    preset.hidden = !recipe.files;
    preset.textContent = recipe.duration ? recipe.duration + ' seconds · 720p · Audio included' :
      recipe.outputs === 4 ? '4 images · High quality' : '1 localized image';
    el('creative-recipe-reference-label').firstChild.textContent = recipe.reference ? 'Product photo' : 'Starting image (optional)';
    recipeForm.querySelector('button').textContent = 'Generate · ' + recipe.cost + ' credits';
    el('creative-recipe-status').textContent = '';
    el('creative-recipe-results').replaceChildren();
    el('creative-recipe-caption-options').hidden = true;
    recipeDialog.showModal();
    recipeForm.querySelector('button').disabled = false;
    if (activeRecipe.requestId) void refreshRecipe(activeRecipe);
  });
}

function recipePath(state, action = '') {
  const query = new URLSearchParams({ recipe: state.recipe.id });
  if (action) query.set('action', action);
  if (state.requestId) query.set('requestId', state.requestId);
  return '/api/creative-recipes?' + query;
}
async function refreshRecipe(state) {
  clearTimeout(state.timer);
  if (!state.requestId) {
    el('creative-recipe-status').textContent = state.error || '';
    el('creative-recipe-progress').hidden = true;
    recipeForm.querySelector('button').disabled = false;
    return;
  }
  try {
    const {job,warning} = await mediaRequest(recipePath(state));
    if (activeRecipe !== state) return;
    state.running = job?.status === 'running';
    state.outputs = job?.outputs ?? [];
    el('creative-recipe-progress').hidden = !state.running;
    recipeForm.querySelector('button').disabled = state.running;
    el('creative-recipe-status').textContent = state.error || warning || job?.error || (state.running ? 'Generating media…' : '');
    el('creative-recipe-caption-options').hidden = !state.recipe.duration || !state.outputs.length;
    el('creative-recipe-results').innerHTML = state.outputs.map(file => {
      const src = '/api/media/' + safe(file.id);
      return '<article class="creative-recipe-card">' + (state.recipe.duration
        ? '<video controls playsinline preload="metadata" src="' + src + '"></video>'
        : '<img alt="' + safe(file.name) + '" src="' + src + '">') +
        '<button class="secondary" type="button" data-recipe-result="' + safe(file.id) + '">Continue</button></article>';
    }).join('');
    if (state.running) state.timer = setTimeout(() => void refreshRecipe(state),6000);
    else if (job) { void loadGenerationUsage(); void loadCreativeLibrary(); }
  } catch (error) {
    if (activeRecipe !== state) return;
    el('creative-recipe-status').textContent = error.message;
    if (state.running) state.timer = setTimeout(() => void refreshRecipe(state),8000);
    else recipeForm.querySelector('button').disabled = false;
  }
}

recipeForm.addEventListener('submit',async event => {
  event.preventDefault();
  const state = activeRecipe;
  if (!state || state.busy || state.running) return;
  state.busy = true;
  state.error = '';
  recipeForm.querySelector('button').disabled = true;
  el('creative-recipe-progress').hidden = false;
  el('creative-recipe-status').textContent = 'Starting generation…';
  try {
    const requestId = crypto.randomUUID();
    const data = {requestId,prompt:recipeForm.elements.prompt.value.trim(),quotedCost:state.recipe.cost};
    let options;
    if (state.recipe.files) {
      if (state.recipe.language) data.targetLanguage = recipeForm.elements.targetLanguage.value.trim();
      const form = new FormData();
      form.set('input',JSON.stringify(data));
      for (const field of state.recipe.files) {
        const input = recipeForm.elements[field.name];
        const file = input.files[0];
        if (!file) continue;
        if (field.type === 'video/mp4' && (file.size > 24 * 1024 * 1024 || !/\.mp4$/i.test(file.name))) {
          throw new Error('Choose an MP4 up to 24 MB.');
        }
        if (field.type === 'image/jpeg' && !/\.(jpe?g|png)$/i.test(file.name)) {
          throw new Error('Choose a JPEG or PNG image.');
        }
        const {body} = await generationRequest(input,{});
        form.set(field.name,body.get('reference'));
      }
      options = {body:form};
    } else {
      options = await generationRequest(el('creative-recipe-reference'),data);
    }
    if (activeRecipe !== state) return;
    await mediaRequest(recipePath(state),{method:'POST',...options});
    state.requestId = requestId;
    sessionStorage.setItem(state.jobKey, requestId);
  } catch (error) { state.error = error.message; }
  finally {
    state.busy = false;
    if (activeRecipe === state) await refreshRecipe(state);
  }
});
el('creative-recipe-results').addEventListener('click',async event => {
  const button = event.target.closest('[data-recipe-result]');
  const state = activeRecipe;
  if (!button || !state || state.busy || state.running || el('create-post').disabled) return;
  state.busy = true;
  button.disabled = true;
  try {
    let id = button.dataset.recipeResult;
    const captions = el('creative-recipe-captions').value.trim();
    if (state.recipe.duration && captions) {
      el('creative-recipe-progress').hidden = false;
      el('creative-recipe-status').textContent = 'Adding your captions…';
      const {item} = await mediaRequest(recipePath(state,'caption'),{
        method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({mediaId:id,captions})
      });
      id = item.id;
    }
    if (activeRecipe !== state) return;
    recipeDialog.close();
    const idea = state.idea;
    openInspiredDraft(state.recipe.duration ? 'reel' : 'photo', idea?.title || state.recipe.name,
      idea?.copy || profile?.cta || '', idea?.details || recipeForm.elements.prompt.value,
      { format: state.recipe.duration ? 'reel' : 'graphic', files: [{ id, description: state.recipe.name }] }, true);
  } catch (error) {
    el('creative-recipe-status').textContent = error.message;
  } finally {
    state.busy = false;
    button.disabled = false;
    el('creative-recipe-progress').hidden = true;
  }
});
recipeDialog.addEventListener('close',() => {
  clearTimeout(activeRecipe?.timer);
  activeRecipe = null;
});
void loadCreativeLibrary();

const storyReelDialog = el('story-reel-dialog');
let storyReel;

function storyReelTiming(clips, samples, now) {
  const active = clips.filter(clip => clip.running);
  if (!active.length) return '';
  const estimates = active.map(clip => {
    const sample = samples.get(clip.attempt);
    if (!sample || clip.progress === null || clip.progress - sample.progress < 0.05) return null;
    return (now - sample.time) / (clip.progress - sample.progress) * (1 - clip.progress) / 1000;
  });
  const ready = clips.filter(clip => clip.url && !clip.running).length;
  const elapsed = Math.max(0, Math.floor((now - Math.min(...active.map(clip => Date.parse(clip.startedAt)))) / 1000));
  const summary = ready ? 'Generating video · ' + Math.round(ready / clips.length * 100) + '% of footage ready' : 'Generating video';
  if (estimates.every(seconds => Number.isFinite(seconds) && seconds > 0)) {
    const seconds = Math.max(15, Math.ceil(Math.max(...estimates) / 15) * 15);
    return summary + ' · About ' + (seconds >= 60 ? Math.ceil(seconds / 60) + ' min' : seconds + ' sec') + ' remaining';
  }
  const time = elapsed >= 60 ? Math.floor(elapsed / 60) + 'm ' + elapsed % 60 + 's' : elapsed + 's';
  return summary + (Number.isFinite(elapsed) ? ' · ' + time + ' elapsed' : '');
}

function renderStoryReel(state) {
  const data = state.data;
  const running = data?.clips.some(clip => clip.running);
  const balance = generationUsage?.creditsRemaining;
  const locked = state.busy || running || state.stale;
  const generate = el('story-reel-generate');
  const cost = data?.generationCost;
  const ready = data?.clips.every(clip => clip.url);
  generate.hidden = !data?.enabled;
  generate.textContent = (ready ? 'Regenerate clip' : 'Generate clip') + (data ? ' · ' + cost + ' credits' : '');
  const length = el('story-reel-length');
  length.disabled = Boolean(state.busy);
  if (data?.reelCosts) {
    for (const option of length.options) {
      const credits = data.reelCosts[option.value];
      if (Number.isInteger(credits)) option.textContent = option.value + ' seconds · ' + credits + ' credits';
    }
  }
  const shortfall = data?.enabled && balance !== undefined ? Math.max(0,cost - balance) : 0;
  const libraryFull = data?.mediaRoom === false;
  generate.disabled = locked || shortfall > 0 || libraryFull;
  el('story-reel-manage-media').hidden = !libraryFull;
  el('story-reel-buy-credits').hidden = !data?.enabled;
  el('story-reel-brief').hidden = !data;
  el('story-reel-prompt').disabled = locked;
  for (const id of ['story-reel-headline','story-reel-cta','story-reel-audio','story-reel-reference','story-reel-captions']) el(id).disabled = Boolean(locked);
  updateReferenceClear('story-reel-reference');
  el('story-reel-audio-options').hidden = !data;
  el('story-reel-save').disabled = locked || !ready || libraryFull;
  el('story-reel-timing').textContent = data && !state.stale ? storyReelTiming(data.clips, state.samples, state.observedAt) : '';
  el('story-reel-progress').hidden = !state.busy && (!running || state.stale);
  el('story-reel-check').hidden = !state.retry;
  el('story-reel-check').disabled = state.busy;
  const failed = data?.clips.find(clip => clip.error);
  el('story-reel-status').textContent = state.message || data?.warning || failed?.error || '';
  el('story-reel-footer-error').textContent = libraryFull
    ? 'Your Media Library is full. Remove an unused file to make room for the finished Reel.'
    : state.error || '';
  el('story-reel-credits').textContent = data
    ? (balance === undefined ? '' : balance + ' credits available. ') +
      (shortfall ? 'You need ' + shortfall + ' more ' + (shortfall === 1 ? 'credit' : 'credits') + ' to generate. ' : '') +
      'Continue saves and attaches the Reel for free.' : '';
  const output = el('story-reel-output');
  const urls = ready ? data.clips.map(clip => clip.url) : [];
  if (urls.join() !== state.previewUrls?.join()) {
    state.previewUrls = urls;
    state.previewIndex = 0;
    if (urls.length) output.src = urls[0];
    else { output.removeAttribute('src'); output.load(); }
  }
  el('story-reel-preview').hidden = !urls.length;
}

async function refreshStoryReel(state) {
  clearTimeout(state.timer);
  const balanceRefresh = loadGenerationUsage().finally(() => { if (storyReel === state) renderStoryReel(state); });
  try {
    const data = await mediaRequest('/api/video-reels?index=' + state.index + '&seconds=' + state.seconds);
    if (storyReel !== state) return;
    if (state.data && data.draftKey !== state.data.draftKey) {
      state.message = 'This draft changed. Close and reopen the video creator.';
      state.stale = true;
      renderStoryReel(state);
      return;
    }
    if (!state.initialized) {
      state.initialized = true;
      el('story-reel-prompt').value = data.prompt;
      el('story-reel-headline').value = data.headline;
      el('story-reel-cta').value = data.cta;
    }
    state.observedAt = Date.now();
    for (const clip of data.clips) {
      if (clip.running && clip.progress !== null && !state.samples.has(clip.attempt)) {
        state.samples.set(clip.attempt, { progress:clip.progress, time:state.observedAt });
      }
    }
    state.data = data;
    if (state.retry) state.message = '';
    state.retry = false;
    if (!data.enabled) state.message = 'Video generation is unavailable.';
    if (data.enabled && data.clips.some(clip => clip.running)) {
      state.timer = setTimeout(() => void refreshStoryReel(state),6000);
    } else if (data.clips.some(clip => clip.error)) {
      await balanceRefresh;
      if (storyReel === state) await loadGenerationUsage();
    }
  } catch (error) {
    if (storyReel !== state) return;
    state.message = error.message;
    state.retry = true;
  }
  if (storyReel === state) renderStoryReel(state);
}

function openStoryReel(index, finalReview = false) {
  if (storyReelDialog.open || storageMode !== 'shared') return;
  const state = { index, finalReview, seconds:5, samples:new Map(), message:'Loading Reel…' };
  storyReel = state;
  el('story-reel-length').value = '5';
  el('story-reel-audio').value = '';
  el('story-reel-reference').value = '';
  el('story-reel-captions').value = '';
  el('story-reel-output').removeAttribute('src');
  el('story-reel-output').load();
  renderStoryReel(state);
  storyReelDialog.showModal();
  state.message = '';
  void refreshStoryReel(state);
}

async function storyReelAction(action) {
  const state = storyReel;
  if (!state?.data || state.busy || state.stale || state.data.clips.some(clip => clip.running)) return;
  const prompt = el('story-reel-prompt').value.trim();
  if (action === 'generate' && !prompt) {
    state.message = 'Describe what the video should show or say.';
    renderStoryReel(state);
    return;
  }
  const audio = action === 'save' ? el('story-reel-audio').files[0] : null;
  const extension = audio?.name.split('.').at(-1).toLowerCase();
  if (audio && (!['mp3','wav','m4a'].includes(extension) || !audio.size || audio.size > 12 * 1024 * 1024)) {
    state.message = 'Choose an MP3, WAV, or M4A audio file up to 12 MB.';
    renderStoryReel(state);
    return;
  }
  state.busy = true;
  state.error = '';
  state.message = action === 'save' ? 'Saving and attaching your Reel…' : 'Starting video generation…';
  renderStoryReel(state);
  try {
    const draft = {index:state.index,version:state.data.version,draftKey:state.data.draftKey,seconds:state.seconds};
    const overlay = {headline:el('story-reel-headline').value.trim(),cta:el('story-reel-cta').value.trim(),captions:el('story-reel-captions').value.trim()};
    const query = audio ? '?' + new URLSearchParams({...draft,...overlay,audio:extension}) : '';
    const data = {...draft,...overlay,prompt,quotedCost:state.data.generationCost};
    const options = audio ? {headers:{'Content-Type':'application/octet-stream'},body:audio}
      : await generationRequest(action === 'generate' ? el('story-reel-reference') : {files:[]},data);
    if (storyReel !== state || !storyReelDialog.open) return;
    const result = await mediaRequest('/api/video-reels/' + action + query,{method:'POST',...options});
    if (storyReel !== state) return;
    state.message = '';
    if (result.item) {
      if (state.data.version !== version) {
        state.message = 'The campaign changed. Your MP4 is in the Media Library.';
      } else if (await updateCampaign({media:{...campaign.media,[state.index]:{format:'reel',ids:[result.item.id],approved:false}}})) {
        if (storyReel === state) storyReelDialog.close();
        if (el('preview').open && activeAsset === state.index) preview(state.index,state.finalReview);
        announce('Reel attached to draft.');
        return;
      } else {
        state.message = 'MP4 saved. Continue to try attaching it again.';
      }
    }
  } catch (error) {
    state.message = '';
    state.error = error.message;
  } finally {
    if (storyReel === state) {
      state.busy = false;
      await refreshStoryReel(state);
    }
  }
}

el('story-reel-length').addEventListener('change', event => {
  if (!storyReel || storyReel.busy) return;
  clearTimeout(storyReel.timer);
  const state = {index:storyReel.index, finalReview:storyReel.finalReview, initialized:storyReel.initialized, seconds:Number(event.target.value),
    samples:new Map(), message:''};
  storyReel = state;
  renderStoryReel(state);
  void refreshStoryReel(state);
});
el('story-reel-choose-video').addEventListener('click', () => {
  if (storyReel && !storyReel.busy) void openMedia([storyReel.index], false, false, true);
});
el('story-reel-manage-media').addEventListener('click', () => {
  if (storyReel && !storyReel.busy) void openMedia([]);
});
el('story-reel-generate').addEventListener('click', () => void storyReelAction('generate'));
el('story-reel-save').addEventListener('click', () => void storyReelAction('save'));
el('story-reel-check').addEventListener('click', () => {
  if (!storyReel) return;
  storyReel.message = '';
  void refreshStoryReel(storyReel);
});
function playReelPreview(index) {
  const url = storyReel?.previewUrls?.[index];
  if (!url) return;
  storyReel.previewIndex = index;
  const player = el('story-reel-output');
  if (player.getAttribute('src') !== url) player.src = url;
  else player.currentTime = 0;
  void player.play().catch(() => {});
}
el('story-reel-play').addEventListener('click', () => playReelPreview(0));
el('story-reel-output').addEventListener('ended', () => playReelPreview((storyReel?.previewIndex ?? 0) + 1));
storyReelDialog.addEventListener('close', () => {
  clearTimeout(storyReel?.timer);
  storyReel = null;
  el('story-reel-output').pause();
});


function updateLibraryControls() {
  el('close-media').disabled = libraryBusy && !libraryLoading;
  const cost = reelCreditCost(Number(reelForm.elements.seconds.value), generationUsage?.costs?.image);
  const button = reelForm.querySelector('button');
  button.textContent = 'Render Reel · ' + cost + ' credits';
  button.disabled = libraryBusy || !reelForm.elements.sourceId.value || generationUsage?.creditsRemaining < cost;
  el('reel-generate-source').disabled = libraryBusy;
  useRenderedReel.disabled = libraryBusy;
  if (!el('reel-builder').hidden) {
    const sourceAction = el('use-generated');
    sourceAction.textContent = 'Use this image as source';
    sourceAction.disabled = libraryBusy;
  }
  el('reel-usage').textContent = generationUsage ? generationUsage.creditsRemaining + ' credits available.' : '';
  el('upload-media').querySelector('button').disabled = libraryBusy;
  attachForm.querySelector('button').disabled = libraryBusy || !mediaTargets.length;
  el('media-items').querySelectorAll('input,button').forEach(control => { control.disabled = libraryBusy; });

}

function renderLibrary() {
  const format = attachForm.elements.format.value;
  const mime = format === 'reel' ? 'video/mp4' : 'image/jpeg';
  const visible = mediaTargets.length ? library.filter(item => item.type === mime) : library;
  el('media-selection').textContent = format === 'carousel'
    ? 'Select 2 to 10 images in the order you want them to appear.'
    : 'Choose one ' + (format === 'reel' ? 'video.' : 'image.');
  el('media-items').innerHTML = visible.length ? visible.map(item => {
    const index = chosenMedia.indexOf(item.id);
    const name = safe(item.name);
    return '<div class="library-item">' +
      (item.type === 'image/jpeg' && el('image-generator').hidden ? imagePreviewButton(item.id, item.name) : '') +
      (mediaTargets.length ? '<label><input type="checkbox" data-media-pick="' + item.id + '"' + (index >= 0 ? ' checked' : '') + '>' +
        name + (index >= 0 && format === 'carousel' ? ' · ' + (index + 1) : '') + '</label>' : '<span>' + name + '</span>') +
      (item.type === 'video/mp4' ? '<a href="/api/media/' + item.id + '" target="_blank" rel="noopener">Open</a>'
        : el('image-generator').hidden ? '' : '<button class="secondary" type="button" data-preview-image="' + safe(item.id) +
          '" data-image-label="' + name + '">Preview</button>') +
      (!mediaTargets.length && !el('create-post').disabled
        ? '<button class="secondary" type="button" data-create-media-post="' + item.id + '">Create post</button>' : '') +
      (mediaTargets.length ? '' : '<button class="secondary" type="button" data-delete-media="' + item.id + '">Remove</button>') + '</div>';
  }).join('') : '<p class="empty-state">No matching files yet. Upload a file to get started.</p>';
  if (!el('reel-builder').hidden) {
    const source = reelForm.elements.sourceId;
    const selected = source.value || campaign.media?.[mediaTargets[0]]?.ids[0];
    const choices = library.filter(item => ['image/jpeg', 'video/mp4'].includes(item.type));
    source.replaceChildren(new Option(choices.length ? 'Choose a JPEG or MP4' : 'Upload a JPEG or MP4 first', ''),
      ...choices.map(item => new Option(item.name, item.id)));
    if (choices.some(item => item.id === selected)) source.value = selected;
  }
  updateLibraryControls();
}

async function openMedia(targets, showGenerator = false, showReel = false, chooseVideo = false) {
  if (storageMode !== 'shared' || busy || mediaDialog.open) return;
  const panel = ++imagePanel;
  mediaTargets = targets;
  const draft = targets.length === 1 ? assets[targets[0]] : null;
  const reelDraft = draft?.[6] === 'reel';
  if (reelDraft && showGenerator) {
    showReel = true;
    showGenerator = false;
  }
  el('reel-generate-source').setAttribute('aria-expanded', 'false');
  el('reel-generate-source').textContent = 'Generate a source image';
  el('image-generator').hidden = !showGenerator;
  el('reel-builder').hidden = !showReel;
  reelForm.reset();
  reelForm.elements.hook.value = showReel ? assets[targets[0]][2].slice(0, 80) : '';
  reelForm.elements.closing.value = (profile?.cta || 'Learn more').slice(0, 60);
  el('reel-status').textContent = '';
  renderedReelId = null;
  useRenderedReel.hidden = true;
  reelPreview.hidden = true;
  reelPreview.removeAttribute('src');
  reelPreview.load();
  imageForm.reset();
  el('image-generator-heading').textContent = showReel ? 'Generate a Reel source image' : 'Generate media';
  el('image-generator-help').textContent = showReel
    ? 'Generate a JPEG to use as the visual for your Reel. Then render the selected Reel length to create the publishable MP4.'
    : 'SocialForge uses your draft and business profile. Review the images before attaching them.';
  el('image-count-field').hidden = showReel;
  if (showGenerator && assets[targets[0]][6] === 'carousel') imageForm.elements.count.value = '3';
  const mediaBrief = (showGenerator || showReel) && draft ? (campaign.draftBriefs?.[targets[0]] || draft[4]?.trim() || '') : '';
  const briefField = imageForm.elements.brief;
  briefField.value = mediaBrief.slice(0, briefField.maxLength);
  el('image-advanced').open = Boolean(briefField.value);
  generationLoadError = '';
  el('generation-job-status').textContent = '';
  el('use-generated').hidden = true;
  el('generated-previews').hidden = true;
  el('generated-previews').replaceChildren();
  imageJob = null;
  generationEnabled = null;
  generationStarting = false;
  if (showGenerator) {
    el('media-title').textContent = 'Generate media';
    el('generate-images').querySelector('button[type=submit]').disabled = true;
  }
  const attachment = targets.length === 1 ? campaign.media?.[targets[0]] : null;
  const format = reelDraft || showReel ? 'reel' : attachment?.format ?? (draft?.[6] === 'carousel' ? 'carousel' : 'photo');
  chosenMedia = attachment?.format === format ? attachment.ids.slice() : [];
  attachForm.elements.format.value = format;
  attachForm.elements.format.disabled = chooseVideo;
  attachForm.querySelector('button[type=submit]').textContent = chooseVideo ? 'Use selected video' : 'Save attachments';
  el('media-title').textContent = chooseVideo ? 'Choose a Reel video' : showReel ? 'Build Reel' : showGenerator ? 'Generate media' : targets.length > 1 ? 'Attach media to ' + targets.length + ' items' : targets.length ? 'Attach media' : 'Media library';
  attachForm.hidden = !targets.length;
  el('upload-media').reset();
  el('media-status').textContent = 'Loading media library…';
  library = [];
  libraryBusy = true;
  libraryLoading = true;
  renderLibrary();
  mediaDialog.showModal();
  if (showGenerator) {
    void loadImageJob(panel);
  }
  if (showGenerator || showReel) void loadGenerationUsage();
  try {
    const { items } = await mediaRequest('/api/media');
    if (panel === imagePanel) {
      library = items;
      el('media-status').textContent = '';
    }
  } catch (error) {
    if (panel === imagePanel) el('media-status').textContent = error.message;
  } finally {
    if (panel === imagePanel) {
      libraryBusy = false;
      libraryLoading = false;
      renderLibrary();
      if (showGenerator) showImageJob();
    }
  }
}

const imageForm = el('generate-images');
let imageJob;
let generationEnabled = null;
let generationLoadError = '';
let generationStarting = false;
let imagePoll;
let imagePanel = 0;

function updateImageGenerationControls() {
  const progress = el('image-generation-progress');
  const running = !generationStarting && imageJob?.status === 'running';
  progress.hidden = !generationStarting && !running;
  if (running && imageJob.outputIds.length) {
    progress.max = imageJob.total;
    progress.value = imageJob.outputIds.length;
  } else {
    progress.removeAttribute('value');
  }
  el('image-reference').disabled = generationStarting || running;
  updateReferenceClear('image-reference');
  imageForm.querySelector('button[type=submit]').disabled = generationStarting || !generationEnabled ||
    imageJob?.status === 'running' || Number(imageForm.elements.count.value) * 5 > (generationUsage?.creditsRemaining ?? Infinity);
  const count = Number(imageForm.elements.count.value);
  const verb = imageJob?.hasPrevious || imageJob?.outputIds.length ? 'Regenerate' : 'Generate';
  imageForm.querySelector('button[type=submit]').textContent = verb + (count === 1 ? ' image' : ' images') + ' · ' + count * 5 + ' credits';
}

imageForm.elements.count.addEventListener('change', updateImageGenerationControls);

function showImageJob() {
  const job = imageJob;
  updateImageGenerationControls();
  const message = el('generation-job-status');
  const files = new Set(library.map(item => item.id));
  const outputs = job?.outputIds.filter(id => files.has(id)) ?? [];
  const previews = el('generated-previews');
  const thumbnails = outputs.map((id, position) => imagePreviewButton(id, job.total > 1 ? 'Slide ' + (position + 1) : 'Generated photo')).join('');
  if (previews.innerHTML !== thumbnails) previews.innerHTML = thumbnails;
  previews.hidden = !outputs.length;
  el('use-generated').hidden = !outputs.length || job.status === 'running';
  if (el('reel-builder').hidden) {
    el('use-generated').textContent = 'Select generated images';
    el('use-generated').disabled = false;
  } else {
    updateLibraryControls();
  }
  if (!job) {
    message.textContent = generationLoadError ||
      (generationEnabled === null ? 'Checking image generation…' :
        generationEnabled ? '' : 'Image generation needs the workspace’s OpenAI setup.');
    return;
  }
  if (job.status === 'running') {
    message.textContent = job.outputIds.length + ' of ' + job.total + ' images saved. You can close this window and return.';
  } else if (job.status === 'completed') {
    message.textContent = job.outputIds.length + (job.outputIds.length === 1 ? ' image saved' : ' images saved') + ' to Media Library.';
  } else {
    message.textContent = job.error;
  }
}

async function imageDraftKey(index) {
  if (!window.isSecureContext || !globalThis.crypto?.subtle || !globalThis.crypto?.randomUUID) {
    throw new Error('Open SocialForge in an up-to-date browser over HTTPS to generate images.');
  }
  const identity = JSON.stringify([index, originalDrafts()[index]]);
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(identity));
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
}

async function pollImageJob(id, panel, draftKey) {
  if (panel !== imagePanel || !mediaDialog.open || el('image-generator').hidden) return;
  try {
    const { job } = await mediaRequest('/api/image-generation/' + id + '?draft=' + draftKey);
    if (panel !== imagePanel || !mediaDialog.open || el('image-generator').hidden) return;
    const added = job.outputIds.length !== imageJob?.outputIds.length;
    imageJob = job;
    if (added) {
      const { items } = await mediaRequest('/api/media');
      if (panel !== imagePanel) return;
      library = items;
      renderLibrary();
    }
    showImageJob();
    if (job.status === 'running') imagePoll = setTimeout(() => pollImageJob(id, panel, draftKey), 3000);
  } catch {
    if (panel !== imagePanel) return;
    el('generation-job-status').textContent = 'Could not refresh status. Close and reopen Generate media to check.';
  }
}

async function loadImageJob(panel) {
  try {
    const draftKey = await imageDraftKey(mediaTargets[0]);
    if (panel !== imagePanel) return;
    const data = await mediaRequest('/api/image-generation?draft=' + draftKey);
    if (panel !== imagePanel) return;
    generationEnabled = data.enabled;
    imageJob = data.job;
    showImageJob();
    if (imageJob?.status === 'running') imagePoll = setTimeout(() => pollImageJob(imageJob.id, panel, draftKey), 3000);
  } catch (error) {
    if (panel === imagePanel) {
      generationLoadError = error instanceof TypeError
        ? 'Could not connect to image generation. Close and reopen Generate media to try again.'
        : error.message;
      showImageJob();
    }
  }
}

mediaDialog.addEventListener('close', () => {
  imagePanel++;
  clearTimeout(imagePoll);
  reelPreview.pause();
  if (storyReel && storyReelDialog.open) {
    storyReel.error = '';
    void refreshStoryReel(storyReel);
  }
});
imageForm.addEventListener('submit', async event => {
  event.preventDefault();
  if (!generationEnabled || generationStarting || imageJob?.status === 'running') return;
  const asset = assets[mediaTargets[0]];
  if (!asset) return;
  const panel = imagePanel;
  generationStarting = true;
  updateImageGenerationControls();
  el('generation-job-status').textContent = 'Starting image generation…';
  try {
    const draftKey = await imageDraftKey(mediaTargets[0]);
    const options = await generationRequest(el('image-reference'),{
      requestId:crypto.randomUUID(), channel:asset[1], title:asset[2].slice(0,150), copy:asset[3].slice(0,1500), details:asset[4]?.slice(0,1500) ?? '',
      count:Number(imageForm.elements.count.value), brief:imageForm.elements.brief.value
    });
    if (panel !== imagePanel) return;
    const { job } = await mediaRequest('/api/image-generation?draft=' + draftKey,{method:'POST',...options});
    if (panel !== imagePanel) return;
    imageJob = job;
    showImageJob();
    imagePoll = setTimeout(() => pollImageJob(job.id, panel, draftKey), 3000);
  } catch (error) {
    if (panel === imagePanel) el('generation-job-status').textContent = error.message;
  } finally {
    if (panel === imagePanel) {
      generationStarting = false;
      updateImageGenerationControls();
      void loadGenerationUsage();
    }
  }
});

el('reel-generate-source').addEventListener('click', event => {
  const generator = el('image-generator');
  generator.hidden = !generator.hidden;
  event.currentTarget.setAttribute('aria-expanded', String(!generator.hidden));
  event.currentTarget.textContent = generator.hidden ? 'Generate a source image' : 'Hide source image generator';
  if (!generator.hidden) {
    if (generationEnabled === null) void loadImageJob(imagePanel);
    generator.scrollIntoView({ block:'nearest' });
    imageForm.elements.count.focus({ preventScroll:true });
  }
});

el('use-generated').addEventListener('click', () => {
  const available = new Set(library.map(item => item.id));
  const outputs = imageJob.outputIds.filter(id => available.has(id));
  if (!el('reel-builder').hidden) {
    if (outputs.length) {
      reelForm.elements.sourceId.value = outputs[0];
      updateLibraryControls();
      reelForm.elements.sourceId.focus();
    }
    return;
  }
  chosenMedia = outputs;
  attachForm.elements.format.value = chosenMedia.length > 1 ? 'carousel' : 'photo';
  renderLibrary();
  attachForm.querySelector('button').focus();
});

el('close-media').addEventListener('click', () => { if (!libraryBusy || libraryLoading) mediaDialog.close(); });
mediaDialog.addEventListener('cancel', event => { if (libraryBusy && !libraryLoading) event.preventDefault(); });
document.addEventListener('change', event => {
  const target = event.target;
  if (target.id === 'select-all') {
    for (const { index } of items()) {
      if (target.checked) selectedItems.add(index);
      else selectedItems.delete(index);
    }
    for (const checkbox of el('content').querySelectorAll('[data-select]')) {
      checkbox.checked = selectedItems.has(Number(checkbox.dataset.select));
    }
    updateMediaTools();
  } else if (target.dataset.select !== undefined) {
    const index = Number(target.dataset.select);
    if (target.checked) selectedItems.add(index);
    else selectedItems.delete(index);
    updateMediaTools();
  } else if (target.dataset.mediaPick) {
    const id = target.dataset.mediaPick;
    if (target.checked) {
      chosenMedia = attachForm.elements.format.value === 'carousel' ? [...chosenMedia,id].slice(0,10) : [id];
    } else chosenMedia = chosenMedia.filter(item => item !== id);
    renderLibrary();
    el('media-items').querySelector('[data-media-pick="' + id + '"]')?.focus();
  }
});
attachForm.elements.format.addEventListener('change', () => { chosenMedia = []; renderLibrary(); });
el('media-items').addEventListener('click', async event => {
  const post = event.target.closest('[data-create-media-post]');
  if (post && !libraryBusy && !el('create-post').disabled) {
    const item = library.find(file => file.id === post.dataset.createMediaPost);
    if (item) {
      mediaDialog.close();
      openCreation(item);
    }
    return;
  }
  const button = event.target.closest('[data-delete-media]');
  if (!button || libraryBusy || !window.confirm('Remove this file from the workspace media library?')) return;
  libraryBusy = true;
  updateLibraryControls();
  try {
    await mediaRequest('/api/media/' + button.dataset.deleteMedia, { method:'DELETE' });
    library = library.filter(item => item.id !== button.dataset.deleteMedia);
    el('media-status').textContent = 'File removed.';
  } catch (error) {
    el('media-status').textContent = error.message;
  } finally {
    libraryBusy = false;
    renderLibrary();
  }
});
el('upload-media').addEventListener('submit', async event => {
  event.preventDefault();
  if (libraryBusy) return;
  const form = event.currentTarget;
  const files = [...form.elements.files.files];
  let uploaded = 0;
  libraryBusy = true;
  updateLibraryControls();
  try {
    for (const file of files.slice(0,10)) {
      el('media-status').textContent = 'Uploading ' + (uploaded + 1) + ' of ' + Math.min(files.length,10) + '…';
      const { item } = await uploadLibraryFile(file);
      library.unshift(item);
      uploaded++;
    }
    form.reset();
    el('media-status').textContent = uploaded + ' uploaded.' + (files.length > 10 ? ' Upload the remaining files in another batch.' : '');
  } catch (error) {
    el('media-status').textContent = (uploaded ? uploaded + ' uploaded. ' : '') + error.message;
  } finally {
    libraryBusy = false;
    renderLibrary();
  }
});
reelForm.addEventListener('change', updateLibraryControls);
reelForm.addEventListener('submit', async event => {
  event.preventDefault();
  if (libraryBusy) return;
  const { sourceId, seconds, hook, caption, closing } = Object.fromEntries(new FormData(reelForm));
  const status = el('reel-status');
  const progress = el('reel-render-progress');
  libraryBusy = true;
  updateLibraryControls();
  status.textContent = 'Rendering your Reel. This may take a minute…';
  progress.hidden = false;
  progress.scrollIntoView({ block:'nearest' });
  try {
    const { item } = await mediaRequest('/api/reels', {
      method:'POST', headers:{'Content-Type':'application/json'},
      body:JSON.stringify({ sourceId, seconds:Number(seconds), hook, caption, closing })
    });
    library.unshift(item);
    chosenMedia = [item.id];
    attachForm.elements.format.value = 'reel';
    renderedReelId = item.id;
    reelPreview.src = '/api/media/' + item.id;
    reelPreview.hidden = false;
    useRenderedReel.hidden = false;
    void loadGenerationUsage();
    status.textContent = 'Your MP4 is ready. Preview it, then attach it to the Reel draft.';
  } catch (error) {
    status.textContent = error.message;
  } finally {
    progress.hidden = true;
    libraryBusy = false;
    renderLibrary();
    status.scrollIntoView({ block:'nearest' });
  }
});

useRenderedReel.addEventListener('click', () => {
  if (libraryBusy || !renderedReelId || !library.some(item => item.id === renderedReelId && item.type === 'video/mp4')) return;
  chosenMedia = [renderedReelId];
  attachForm.elements.format.value = 'reel';
  attachForm.requestSubmit();
});

attachForm.addEventListener('submit', async event => {
  event.preventDefault();
  if (libraryBusy || busy) return;
  const format = attachForm.elements.format.value;
  const chooseVideo = attachForm.elements.format.disabled;
  const reelState = chooseVideo && storyReelDialog.open ? storyReel : null;
  if (!chosenMedia.length || (format === 'carousel' && chosenMedia.length < 2)) {
    el('media-status').textContent = format === 'carousel' ? 'Select at least two images.' : 'Select one file.';
    return;
  }
  const media = { ...campaign.media };
  for (const index of mediaTargets) media[index] = { format, ids:chosenMedia, approved:false };
  libraryBusy = true;
  updateLibraryControls();
  try {
    if (await updateCampaign({ media })) {
      selectedItems.clear();
      mediaDialog.close();
      if (reelState && storyReel === reelState) storyReelDialog.close();
      if (el('preview').open) preview(activeAsset, chooseVideo);
      render();
      announce(chooseVideo ? 'Video attached to Reel.' : 'Attachments saved for media review.');
    } else {
      el('media-status').textContent = 'Attachments were not saved. Close the library and check the current campaign.';
    }
  } finally {
    libraryBusy = false;
    updateLibraryControls();
  }
});

async function refreshAutoPostingStatus() {
  let status = 'Unavailable';
  try {
    const response = await fetch('/api/auto-posting', { cache:'no-store', signal:AbortSignal.timeout(8000) });
    if (response.ok) {
      const { settings, channels } = await response.json();
      status = !settings?.enabled ? 'Off' :
        settings.formats.some(format => compatibleChannels(settings.channels.filter(channel => channels.includes(channel)), format).length) ? 'On' : 'Needs connection';
    }
  } catch { /* Leave the status unavailable. */ }
  document.querySelectorAll('[data-auto-state]').forEach(element => {
    element.textContent = status;
    element.classList.toggle('is-on', status === 'On');
    element.setAttribute('aria-label', 'Weekly drafting ' + status.toLowerCase());
  });
}

window.addEventListener('pageshow', () => void refreshAutoPostingStatus());

async function initializeWorkspace() {
  try {
    const response = await fetch('/api/session', { cache: 'no-store', signal: AbortSignal.timeout(15000) });
    if (response.status === 401) {
      location.replace('/account');
      return;
    }
    if (response.ok) {
      const account = await response.json();
      workspace = account.workspace;
      profile = account.profile;
      const email = el('workspace-email');
      email.textContent = account.email || '';
      email.hidden = !account.email;
      el('workspace-avatar').disabled = false;
      el('workspace-more').disabled = false;
      el('invite-business').hidden = !account.canInvite;
      el('workspace-admin').hidden = !(account.canManageMetaAdLibrary || account.canViewAccountUsage);
      if (profile) {
        campaign = { source: null, scheduled: [] };
        assets = getAssets();
        el('website').value = profile.website;
        el('website').readOnly = true;
        el('website').required = Boolean(profile.website);
        if (!profile.website) el('website').placeholder = 'Using your business profile';
        el('generator-title').textContent = 'Generate your campaign.';
        el('generation-instructions').textContent = 'Plan five shared posts per week using your offer, audience, and brand voice.';
      }
    } else if (response.status !== 404) {
      throw new Error('Could not open your workspace.');
    }
    render();
    showSource();
    await initializeStorage();
    const entryParams = new URLSearchParams(location.search);
    if (entryParams.get('view') === 'library') document.querySelector('[data-view="library"]').click();
    const creationEntry = entryParams.get('create');
    if (storageMode === 'shared' && ['competitor-ad','ad-concept'].includes(creationEntry)) {
      const brief = sessionStorage.getItem('socialforge-competitor-brief');
      if (brief) {
        openCreation();
        if (creation) {
          creation.referenceBrief = brief.slice(0, 600);
          creationPrompt.elements.brief.value = creation.referenceBrief;
          sessionStorage.removeItem('socialforge-competitor-brief');
          const url = new URL(location.href);
          url.searchParams.delete('create');
          history.replaceState(history.state, '', url);
          if (creationEntry === 'ad-concept') {
            creation.type = 'video';
            await chooseCreationSocials();
          }
        }
      }
    }
    if (storageMode === 'shared') {
      const pending = sessionStorage.getItem(similarImageKey);
      if (new URLSearchParams(location.search).get('library') === 'media') void openAssetPage();
      if (pending) void generateSimilarImage(JSON.parse(pending));
    }
  } catch {
    setStorageMode('unavailable', 'Workspace unavailable · refresh to retry');
  }
}
const assetPage = el('asset-page');
const assetGrid = el('asset-grid');
const assetStatus = el('asset-status');
const similarImageKey = 'socialforge-similar-image';
let similarImagePending = '';
let similarImageError = '';
let assetPageFiles = [];
let assetPageRequest = 0;
const assetPosterObserver = new IntersectionObserver(entries => {
  for (const { target, isIntersecting } of entries) {
    if (!isIntersecting) continue;
    target.poster = target.getAttribute('src') + '?poster';
    assetPosterObserver.unobserve(target);
  }
}, { rootMargin:'150px' });

function closeAssetPage() {
  assetPageRequest++;
  assetPosterObserver.disconnect();
  assetPage.hidden = true;
  assetPage.parentElement.classList.remove('is-showing-assets');
  el('breadcrumb').innerHTML = 'Workspace <span>/</span> ' + titles[view];
}

function isRecreatedAd(name) {
  return /^(?:AI\s*·\s*(?:Ad inspired by\s|Brand ad\s*·)|Similar video ad\.mp4$)/i.test(name);
}

function renderAssetPage() {
  assetPosterObserver.disconnect();
  const type = el('asset-filter').value;
  const oldest = el('asset-sort').value === 'oldest';
  const visible = assetPageFiles.filter(item => type === 'all' || item.type === type).sort((a, b) => {
    const left = Date.parse(a.created_at) || 0;
    const right = Date.parse(b.created_at) || 0;
    return oldest ? left - right : right - left;
  });
  assetGrid.replaceChildren();
  if (similarImagePending && (type === 'all' || type === similarImagePending)) {
    const pending = document.createElement('article');
    pending.className = 'library-pending';
    pending.setAttribute('role', 'status');
    const spinner = document.createElement('span');
    spinner.className = 'library-spinner';
    spinner.setAttribute('aria-hidden', 'true');
    pending.append(spinner, similarImagePending === 'video/mp4' ? 'Creating similar video…' : 'Creating similar image…');
    assetGrid.append(pending);
  }
  if (!visible.length && !assetGrid.childElementCount) {
    const empty = document.createElement('p');
    empty.textContent = 'No matching assets. Upload a file or generate content to get started.';
    assetGrid.append(empty);
  }
  for (const item of visible) {
    const card = document.createElement('article');
    const url = '/api/media/' + encodeURIComponent(item.id);
    const video = item.type === 'video/mp4';
    const media = document.createElement(video ? 'video' : 'img');
    media.src = url;
    if (video) {
      media.controls = true;
      media.playsInline = true;
      media.preload = 'none';
      assetPosterObserver.observe(media);
    } else {
      media.alt = item.name;
      media.loading = 'lazy';
    }
    const caption = document.createElement('div');
    caption.className = 'asset-caption';
    const title = document.createElement('strong');
    title.textContent = item.name;
    const actions = document.createElement('div');
    actions.className = 'draft-actions';
    const post = document.createElement('button');
    post.type = 'button';
    post.className = 'primary';
    post.textContent = isRecreatedAd(item.name) ? 'Review ad for posting' : 'Create post';
    post.addEventListener('click', () => openCreation(item));
    const download = document.createElement('a');
    download.className = 'secondary asset-icon-action';
    download.href = url;
    download.download = item.name;
    download.setAttribute('aria-label', 'Download');
    download.title = 'Download';
    download.innerHTML = icon('download');
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'secondary asset-icon-action';
    remove.setAttribute('aria-label', 'Remove');
    remove.title = 'Remove';
    remove.innerHTML = icon('trash');
    remove.addEventListener('click', async () => {
      if (!window.confirm('Remove this file from the Media Library?')) return;
      remove.disabled = true;
      try {
        await mediaRequest(url, { method:'DELETE' });
        assetPageFiles = assetPageFiles.filter(file => file.id !== item.id);
        if (!assetPage.hidden) renderAssetPage();
      } catch (error) {
        assetStatus.textContent = error.message;
        remove.disabled = false;
      }
    });
    actions.append(post);
    if (item.type === 'image/jpeg') {
      const story = document.createElement('button');
      story.type = 'button';
      story.className = 'secondary';
      story.textContent = 'Add a Story link sticker';
      story.addEventListener('click', () => openInstagramStoryHandoff(item.id));
      actions.append(story);
    }
    actions.append(download, remove);
    caption.append(title, actions);
    card.append(media, caption);
    assetGrid.append(card);
  }
}

async function openAssetPage() {
  if (creation?.working || storageMode !== 'shared') return;
  closeCreation();
  const request = ++assetPageRequest;
  assetPage.hidden = false;
  assetPage.parentElement.classList.add('is-showing-assets');
  el('breadcrumb').textContent = 'Workspace / Media Library';
  el('asset-title').focus();
  assetStatus.textContent = 'Loading assets…';
  renderAssetPage();
  try {
    const { items } = await mediaRequest('/api/media');
    if (request !== assetPageRequest) return;
    assetPageFiles = items;
    assetStatus.textContent = similarImageError;
    renderAssetPage();
  } catch (error) {
    if (request === assetPageRequest) assetStatus.textContent = error.message;
  }
}

async function generateSimilarImage(pending) {
  similarImagePending = pending.recipe ? 'video/mp4' : 'image/jpeg';
  el('asset-nav-progress').hidden = false;
  if (!assetPage.hidden) renderAssetPage();
  const post = (path, body) => mediaRequest(path, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
  });
  try {
    if (pending.recipe) {
      const path = recipePath({ recipe: pending.recipe, requestId: pending.requestId });
      let { job } = await mediaRequest(path);
      if (!job) {
        if (!pending.prompt) {
          const { brief, overlay } = await post('/api/competitors', {
            ...pending.reference, output: 'video', direction: pending.direction, productMediaId: pending.productMediaId, videoLayout: pending.videoLayout
          });
          pending.prompt = brief;
          pending.overlay = overlay;
          sessionStorage.setItem(similarImageKey, JSON.stringify(pending));
        }
        await post(path, { requestId: pending.requestId, quotedCost: pending.recipe.cost, prompt: pending.prompt, overlay: pending.overlay, captions: pending.captions, productMediaId: pending.productMediaId });
      }
      ({ job } = await mediaRequest(path));
      while (job?.status === 'running') {
        await new Promise(resolve => setTimeout(resolve, 4000));
        ({ job } = await mediaRequest(path));
      }
      const ids = new Set(job?.outputs?.map(item => item.id));
      if (!ids.size) throw new Error(job?.error || 'The similar video could not be generated.');
      const { items } = await mediaRequest('/api/media');
      assetPageFiles = [...items.filter(item => ids.has(item.id)), ...assetPageFiles.filter(item => !ids.has(item.id))];
      announce('Video saved to the Media Library.', 'success');
      void loadGenerationUsage();
      return;
    }
    if (!pending.input) {
      const { brief, brandName, savedAdUrl, foreplayImageReference } = await post('/api/competitors', pending.reference);
      const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(crypto.randomUUID()));
      const key = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
      pending = { key, input: {
        title: 'Brand ad · ' + (brandName || business()).slice(0, 100),
        copy: '', brief,
        creativeDirection: pending.direction, brandLogoId: pending.brandLogoId, offerText: pending.offerText,
        count: 1, adAdaptation: true, savedAdUrl, foreplayImageReference, requestId: crypto.randomUUID()
      } };
      sessionStorage.setItem(similarImageKey, JSON.stringify(pending));
    }
    const path = '/api/image-generation';
    const query = '?draft=' + pending.key;
    let { job } = await mediaRequest(path + query);
    if (!job) ({ job } = await post(path + query, pending.input));
    while (job.status === 'running') {
      await new Promise(resolve => setTimeout(resolve, 3000));
      ({ job } = await mediaRequest(path + '/' + encodeURIComponent(job.id) + query));
    }
    if (!job.outputIds.length) throw new Error(job.error || 'The similar image could not be generated.');
    const { items } = await mediaRequest('/api/media');
    const outputs = items.filter(item => job.outputIds.includes(item.id));
    assetPageFiles = [...outputs, ...assetPageFiles.filter(item => !job.outputIds.includes(item.id))];
    announce('Image saved to the Media Library.', 'success');
    void loadGenerationUsage();
  } catch (error) {
    similarImageError = error.message;
    if (!assetPage.hidden) assetStatus.textContent = similarImageError;
    announce(similarImageError);
  } finally {
    sessionStorage.removeItem(similarImageKey);
    similarImagePending = '';
    el('asset-nav-progress').hidden = true;
    if (!assetPage.hidden) renderAssetPage();
  }
}

el('open-asset-page').addEventListener('click', () => void openAssetPage());
el('asset-back').addEventListener('click', () => {
  closeAssetPage();
  el('open-asset-page').focus();
});
el('asset-filter').addEventListener('change', renderAssetPage);
el('asset-sort').addEventListener('change', renderAssetPage);

function uploadLibraryFile(file) {
  return mediaRequest('/api/media', {
    method:'POST',
    headers:{ 'Content-Type':file.type, 'X-File-Name':encodeURIComponent(file.name) },
    body:file
  });
}

el('asset-upload').addEventListener('change', async event => {
  const input = event.currentTarget;
  const files = [...input.files];
  input.disabled = true;
  assetStatus.textContent = 'Uploading…';
  try {
    for (const file of files) {
      const { item } = await uploadLibraryFile(file);
      assetPageFiles.unshift(item);
    }
    assetStatus.textContent = 'Upload complete.';
  } catch (error) {
    assetStatus.textContent = error.message;
  } finally {
    input.value = '';
    input.disabled = false;
    if (!assetPage.hidden) renderAssetPage();
  }
});

const creationStyles = {
  image: [
    ['Product focus', 'Put the product or service at the center with one clear focal point and purposeful negative space.'],
    ['In the real world', 'Show the offer in a natural, believable customer setting. Use available light and candid framing.'],
    ['Editorial', 'Use a deliberate composition, textured details, and restrained brand colors.'],
    ['How it works', 'Illustrate one visible step or benefit with a simple, clear composition.']
  ],
  video: [
    ['App walkthrough', 'Introduce a workflow through the problem it solves and the steps someone can take.', 'Problem → workflow', 'walkthrough'],
    ['Feature reveal', 'Build anticipation around one new feature and end with a clear reveal.', 'Build → payoff', 'reveal'],
    ['Quick explainer', 'Break one idea into simple, useful steps with short lines.', 'Clear and practical', 'explainer'],
    ['POV reel', 'Open with a relatable moment and tell the story in a direct, conversational voice.', 'Fast and conversational', 'pov'],
    ['Brand story', 'Tell a grounded story about why the business exists and who it helps.', 'Personal and grounded', 'story'],
    ['Auto direction', '', 'Use my brief and brand', 'auto']
  ]
};
const creationTuning = [
  { label:'Structure', type:'video', options:['Product reveal', 'Step-by-step', 'Customer perspective', 'Brand narrative'] },
  { label:'Text style', type:'video', options:['Minimal copy', 'Bold headlines', 'Short callouts'] },
  { label:'Purpose', type:'image', options:['Product launch', 'Educational post', 'Brand story', 'Offer spotlight'] },
  { label:'Tone', options:['Conversational', 'Calm and confident', 'Bold and energetic', 'Playful'] },
  { label:'Angle', options:['Problem to solution', 'Before and after', 'How it works', 'Day in the life'] },
  { label:'Opening hook', type:'video', options:['Direct question', 'Name the frustration', 'Lead with the benefit', 'Relatable moment'] },
  { label:'Narration pace', type:'video', options:['Short, punchy lines', 'Steady explanation', 'Build to a payoff'] },
  { label:'Visual treatment', type:'image', options:['Natural photography', 'Editorial illustration', 'Graphic collage', 'Minimal still life'] },
  { label:'Lighting', type:'image', options:['Soft daylight', 'Golden hour', 'Dramatic contrast', 'Even studio light'] },
  { label:'Palette', type:'image', options:['Brand colors', 'Warm neutrals', 'Cool tones', 'Black and white'] },
  { label:'Text on image', type:'image', options:['No text', 'One short headline', 'Small product label'] }
];
const creationPresetOptions = {
  image: [
    ['Offer spotlight', 'Natural photography', 'Even studio light', 'Brand colors', 'No text'],
    ['Day in the life', 'Conversational', 'Natural photography', 'Soft daylight', 'No text'],
    ['Brand story', 'Editorial illustration', 'Dramatic contrast', 'Brand colors'],
    ['Educational post', 'How it works', 'Graphic collage', 'One short headline']
  ],
  video: [
    ['Step-by-step', 'Short callouts', 'Conversational', 'Name the frustration'],
    ['Product reveal', 'Bold headlines', 'Calm and confident', 'Build to a payoff'],
    ['Step-by-step', 'Short callouts', 'Steady explanation'],
    ['Customer perspective', 'Relatable moment', 'Short, punchy lines', 'Bold and energetic'],
    ['Brand narrative', 'Minimal copy', 'Calm and confident'],
    []
  ]
};
const creationPage = el('creation-page');
const creationStoryDestination = 'instagram-story';
const creationSocials = el('creation-socials');
const creationPrompt = el('creation-prompt');
const creationReview = el('creation-review');
let creationReturn;
let creationOverlayPreviewUrl;
const creationStatus = el('creation-status');
const creationSections = [el('creation-types'), creationSocials, creationPrompt, creationReview];
let creation;

function showCreationStep(step) {
  creation.step = step;
  creationSections.forEach((section, index) => { section.hidden = index !== step; });
  el('creation-step').textContent = 'Step ' + (step + 1) + ' of 4';
  const title = el('creation-title');
  title.textContent = ['Create content', 'Choose socials', creation.type === 'video' ? 'Direct your video' : 'Direct your images', 'Review and publish'][step];
  creationStatus.textContent = '';
  el('creation-review-status').textContent = '';
  title.focus();
  window.scrollTo(0, 0);
}

function updateCreationScriptModels() {
  const select = creationPrompt.elements.scriptModel;
  const claude = select.options[1];
  const available = generationUsage?.claudeScriptAvailable === true;
  claude.disabled = !available;
  claude.textContent = 'Claude · Fable 5.2' + (generationUsage && !available ? ' (unavailable)' : '');
  if (!available && select.value === claude.value) select.value = 'gpt-5-mini';
}

function setCreationWorking(working) {
  creation.working = working;
  el('creation-back').disabled = working;
  for (const section of [creationPrompt, creationReview]) {
    for (const control of section.querySelectorAll('button, select, input, textarea')) {
      const editableVideoBrief = control.id === 'creation-brief' && creation.type === 'video';
      control.disabled = (working && !editableVideoBrief) || (control.id === 'creation-suggest' && Boolean(creation.copyPending));
    }
  }
}

function closeCreation() {
  if (!creation) return;
  for (const shot of creation.storyAdPlan?.shots ?? []) {
    if (shot.previewUrl) URL.revokeObjectURL(shot.previewUrl);
  }
  clearTextReel();
  clearInlineAdPreview();
  lineEditor.hidden = true;
  creation = null;
  creationPage.hidden = true;
  creationPage.parentElement.classList.remove('is-creating');
  el('breadcrumb').innerHTML = 'Workspace <span>/</span> ' + titles[view];
}

function openCreation(asset) {
  if (creation?.working || storageMode !== 'shared' || busy) return;
  closeAssetPage();
  clearTextReel();
  creationReturn = undefined;
  creation = { type: asset?.type === 'video/mp4' ? 'video' : 'image', destinations: [], assets: asset ? [asset] : [], existing: Boolean(asset) };
  creationSocials.reset();
  creationPrompt.reset();
  el('creation-storyboard').replaceChildren();
  creationReview.reset();
  updateCreationScriptModels();
  setCreationWorking(false);
  creationPage.hidden = false;
  creationPage.parentElement.classList.add('is-creating');
  el('breadcrumb').textContent = 'Workspace / Create';
  showCreationStep(0);
  if (asset) void chooseCreationSocials();
}

function reopenCreationReview(index) {
  if (busy || isScheduled(index) || publishedPlatforms(index).length ||
      activePublications.has(publicationKey(index))) return false;
  const draft = assets[index];
  const id = draft?.[8];
  if (!id) return false;
  if (creationReturn?.draftIds[0] === id) {
    creation = creationReturn.session;
    setCreationWorking(false);
    creationPage.hidden = false;
    creationPage.parentElement.classList.add('is-creating');
    el('breadcrumb').textContent = 'Workspace / Create';
  } else {
    const saved = campaign.adOverlays?.[id];
    if (!saved || saved.outputId !== campaign.media?.[index]?.ids?.[0] || storageMode !== 'shared') return false;
    openCreation();
    const companion = campaign.instagramStories?.[index];
    const storyOnly = draft[6] === 'story';
    const video = campaign.media?.[index]?.format === 'reel';
    creation.type = video ? 'video' : 'image';
    creation.assets = [{ id:saved.sourceId, type:video ? 'video/mp4' : 'image/jpeg', name:'Original ad media' }];
    creation.existing = true;
    creation.destinations = storyOnly ? [creationStoryDestination] :
      [...postChannels(index), ...(companion ? [creationStoryDestination] : [])];
    creation.savedDraftIds = [id, ...(companion ? [companion] : [])];
    creation.lineLayout = saved.lines && structuredClone(saved.lines);
    creation.overlayInitialized = true;
    creation.copyRequested = true;
    creation.brief = campaign.draftBriefs?.[index] ?? '';
    const fields = creationReview.elements;
    fields.title.value = draft[2];
    const link = saved.postLink || '';
    const copy = draft[3].trim();
    fields.caption.value = link && copy.endsWith('\n\n'+link) ? copy.slice(0,-link.length-2) : copy;
    fields.postLink.value = link;
    fields.adOverlay.checked = true;
    for (const [field,value] of Object.entries({
      overlayBrand:saved.brand,overlayBenefit:saved.benefit,overlayCta:saved.cta,
      overlayStyle:saved.style,overlayFont:saved.font,overlayColor:saved.color,overlaySize:saved.size,
      overlayX:saved.position?.x ?? 50,overlayY:saved.position?.y ?? 80
    })) fields[field].value = value;
  }
  showCreationReview();
  return true;
}

async function chooseCreationSocials(refresh = false) {
  const session = creation;
  if (!refresh) showCreationStep(1);
  const options = el('creation-destinations');
  const next = creationSocials.querySelector('button[type=submit]');
  const status = el('creation-connections');
  if (!refresh) {
    options.replaceChildren();
    next.disabled = true;
  }
  const checkId = session.connectionCheck = Symbol();
  status.textContent = 'Checking connected accounts…';
  const accounts = await Promise.all(['instagram', 'facebook', 'tiktok'].map(async provider => {
    const { connection, configured } = await mediaRequest('/api/' + provider, {
      signal:AbortSignal.timeout(10000)
    }).catch(() => ({}));
    return { provider, connection, configured, ready:Boolean(connection && !connection.expired && !connection.statusUnknown) };
  }));
  if (creation !== session || session.step !== 1 || session.connectionCheck !== checkId) return;
  const selected = refresh ? new FormData(creationSocials).getAll('destination') : session.destinations;
  session.refreshConnections = false;
  if (session.connectionTab?.closed || accounts.some(({ provider, ready }) => provider === session.connectionProvider && ready)) {
    session.connectionTab = null;
    session.connectionProvider = null;
  }
  options.replaceChildren();
  const destinations = accounts.flatMap(account => account.provider === 'instagram'
    ? [account, { ...account, story: true }] : [account]);
  for (const { provider, connection:account, configured, ready, story } of destinations) {
    const row = document.createElement('div');
    row.className = 'create-channel-row';
    const label = document.createElement('label');
    const check = document.createElement('input');
    check.type = 'checkbox';
    check.name = 'destination';
    check.value = story ? creationStoryDestination : provider;
    check.checked = selected.includes(check.value);
    const platform = document.createElement('span');
    platform.className = 'connection-icon ' + provider;
    platform.setAttribute('aria-hidden', 'true');
    platform.innerHTML = icon(story ? 'story' : provider);
    const name = document.createElement('strong');
    name.textContent = story ? labels.story : channels[provider][0];
    const identity = document.createElement('small');
    identity.className = 'creation-account';
    const handle = account?.username ? '@' + account.username.replace(/^@/, '') : account?.name;
    if (account && handle) {
      const avatar = document.createElement('span');
      avatar.className = 'connection-avatar';
      avatar.setAttribute('aria-hidden', 'true');
      const accountName = handle.trim().toLowerCase();
      const avatarPath = provider === 'tiktok' ? account.avatarUrl
        : ['@get.maia', 'maia front desk'].includes(accountName) ? '/maia-account-avatar.png'
        : accountName === '@get.socialforge' || (provider === 'facebook' && accountName === 'socialforge' && business().toLowerCase() === 'socialforge')
          ? '/socialforge-icon.svg' : '';
      const platformAvatar = () => {
        const fallback = platform.cloneNode(true);
        fallback.style.width = '100%';
        fallback.style.height = '100%';
        return fallback;
      };
      if (avatarPath) {
        const image = document.createElement('img');
        image.alt = '';
        if (provider === 'tiktok') {
          image.referrerPolicy = 'no-referrer';
          image.addEventListener('error', () => image.replaceWith(platformAvatar()), { once: true });
        }
        image.src = avatarPath;
        avatar.append(image);
      } else if (provider === 'tiktok') {
        avatar.append(platformAvatar());
      } else {
        avatar.textContent = handle.replace(/^@/, '').split(/\s+/).slice(0, 2)
          .map(word => Array.from(word)[0] ?? '').join('').toUpperCase();
      }
      identity.append(avatar);
    }
    const handleText = document.createElement('span');
    handleText.textContent = (handle || (account ? 'Connected' : 'No account connected')) +
      (account && !ready ? ' · Needs attention' : '');
    identity.append(handleText);
    const text = document.createElement('span');
    text.className = 'create-channel-text';
    text.append(name, identity);
    label.append(platform, text, check);
    row.append(label);
    if (!ready && !story) {
      const action = document.createElement(configured ? 'button' : 'a');
      action.className = 'secondary create-channel-connect';
      action.textContent = configured ? (account ? 'Reconnect' : 'Connect') : 'Manage';
      action.setAttribute('aria-label', action.textContent + ' ' + channels[provider][0]);
      if (configured) {
        action.type = 'button';
        action.disabled = session.connectionProvider === provider;
        action.addEventListener('click', () => void connectComposerAccount(provider, action, session));
      } else {
        action.href = '/connections#connect-' + provider;
        action.target = '_blank';
        action.rel = 'noopener';
        action.addEventListener('click', () => { session.refreshConnections = true; });
      }
      row.append(action);
    }
    options.append(row);
  }
  next.disabled = !options.querySelector(':checked');
  status.textContent = session.connectionTab ? 'Finish connecting in the new tab, then return here.'
    : 'Publish directly to Instagram or a connected Facebook Page. TikTok posts can be saved and planned for manual publishing.';
}

creationSocials.addEventListener('change', () => {
  creationSocials.querySelector('button[type=submit]').disabled = !creationSocials.querySelector(':checked');
});
el('creation-types').addEventListener('click', event => {
  const button = event.target.closest('[data-creation-type]');
  if (!button) return;
  if (creation.type !== button.dataset.creationType) {
    creation.type = button.dataset.creationType;
    creation.assets = [];
    const referenceBrief = creation.referenceBrief ? creationPrompt.elements.brief.value : '';
    creationPrompt.reset();
    el('creation-storyboard').replaceChildren();
    creation.videoDirection = '';
    creationPrompt.elements.brief.value = referenceBrief;
  }
  void chooseCreationSocials();
});
el('creation-back').addEventListener('click', () => {
  if (creation.working) return;
  if (creation.step === 0 || (creation.existing && creation.step === 1)) {
    const fromAsset = creation.existing;
    closeCreation();
    if (fromAsset) void openAssetPage();
    else el('create-post').focus();
  } else if (creation.step === 2 || (creation.existing && creation.step === 3)) {
    void chooseCreationSocials();
  } else if (creation.step === 3) {
    showCreationStep(2);
  } else {
    showCreationStep(0);
  }
});
creationSocials.addEventListener('submit', async event => {
  event.preventDefault();
  creation.destinations = new FormData(creationSocials).getAll('destination');
  if (!creation.destinations.length) return;
  if (creation.assets.length) return showCreationReview();
  const session = creation;
  showCreationStep(2);
  showImageBriefIdeas();
  creationPrompt.elements.brief.disabled = false;
  if (session.sourcesType === session.type) return;
  const isVideo = session.type === 'video';
  el('creation-animation').hidden = !isVideo;
  el('creation-video-look').hidden = !isVideo;
  el('creation-animation-status').textContent = '';
  el('creation-animation-result').replaceChildren();
  el('creation-animation-progress').hidden = true;
  creationPrompt.elements.animationReferenceId.replaceChildren(new Option('No library reference', ''));
  el('creation-animation-reference-clear').hidden = true;
  const mediaPanel = el('creation-media');
  creationPrompt.classList.toggle('is-video', isVideo);
  mediaPanel.hidden = isVideo;
  mediaPanel.open = false;
  el('creation-direction-preview').hidden = isVideo;
  el('creation-brief-count').hidden = !isVideo;
  el('creation-style-legend').textContent = isVideo ? 'Start with a style' : 'Creative style';
  el('creation-tuning-label').textContent = isVideo ? 'Fine-tune structure, text, tone, and hook' : 'Fine-tune the prompt';
  const styles = el('creation-styles');
  const presets = creationStyles[session.type];
  styles.innerHTML = presets.map(([label, , hint], index) =>
    '<label><input type="radio" name="style" value="' + index + '"' +
    (index === (isVideo ? presets.length - 1 : 0) ? ' checked' : '') + '><span>' + safe(label) +
    (hint ? '<small>' + safe(hint) + '</small>' : '') + '</span></label>').join('');
  el('creation-brand').textContent = 'Brand context: ' + business();
  const sources = el('creation-sources');
  sources.replaceChildren();
  const button = el('creation-generate');
  const upload = el('creation-upload');
  el('creation-generate-label').textContent = isVideo ? 'Generate video' : 'Generate 4 images';
  const videoCost = generationUsage?.costs?.appDemo ?? 30;
  el('creation-credit-count').textContent = isVideo ? String(videoCost) : '20';
  el('creation-cost-help').textContent = isVideo
    ? videoCost + ' credits when the finished video is saved to your Media Library.'
    : '5 credits per image saved. Four finished images use 20 credits.';
  updateAnimationMode();
  el('creation-tuning-options').innerHTML = creationTuning.filter(group => !group.type || group.type === session.type)
    .map(group => '<fieldset class="creation-fieldset"><legend>' + safe(group.label) + '</legend><div class="creation-styles">' +
      group.options.map(option => '<label><input type="checkbox" data-tuning-group="' + safe(group.label) + '" value="' +
        safe(option) + '"> ' + safe(option) + '</label>').join('') + '</div></fieldset>').join('');
  applyCreationPreset();
  button.disabled = false;
  if (isVideo) {
    session.sourcesType = 'video';
    void loadVideoReferences(session);
    return;
  }
  el('creation-media-title').textContent = 'Add a brand reference (optional)';
  el('creation-media-help').textContent = 'Use a logo, product photo, screenshot, or clip to guide the look. Your active business name replaces other brand identities; generated images are checked before saving.';
  upload.disabled = true;
  try {
    const { items } = await mediaRequest('/api/media');
    if (creation !== session || session.step !== 2 || session.type !== 'image') return;
    const label = document.createElement('label');
    label.textContent = 'Choose an existing reference';
    const select = document.createElement('select');
    select.name = 'source0';
    select.setAttribute('aria-describedby', 'creation-media-help');
    select.replaceChildren(new Option('Choose from Media Library', ''), ...items.map(item => new Option(item.name, item.id)));
    label.append(select);
    sources.append(label);
    upload.disabled = false;
    session.sourcesType = 'image';
  } catch (error) {
    if (creation === session && session.step === 2) creationStatus.textContent = error.message;
  }
});

el('creation-upload').addEventListener('change', async event => {
  const input = event.currentTarget;
  const file = input.files[0];
  if (!file || creation.working) return;
  setCreationWorking(true);
  creationStatus.textContent = 'Uploading your reference…';
  const sources = el('creation-sources');
  try {
    const isPng = file.type === 'image/png' || /\.png$/i.test(file.name);
    const { item } = await uploadLibraryFile(isPng ? await pngReferenceAsJpeg(file) : file);
    const select = sources.querySelector('select');
    if (select) {
      select.add(new Option(item.name,item.id));
      select.value = item.id;
      select.dispatchEvent(new Event('change', { bubbles:true }));
    }
    creationStatus.textContent = 'Reference saved to the Media Library.';
  } catch (error) {
    creationStatus.textContent = error.message;
  } finally {
    input.value = '';
    setCreationWorking(false);
  }
});

function applyCreationPreset() {
  const { brief, style } = creationPrompt.elements;
  const index = Number(style.value);
  const [, template] = creationStyles[creation.type][index];
  if (creation.type === 'image') {
    if (!brief.value.trim() || brief.value === creation.presetBrief) brief.value = template;
    creation.presetBrief = template;
  }
  const defaults = creationPresetOptions[creation.type][index];
  for (const input of creationPrompt.querySelectorAll('[data-tuning-group]')) {
    input.checked = defaults.includes(input.value);
  }
  updateCreationDirection();
}

function updateVideoBriefCount() {
  const brief = creationPrompt.elements.brief;
  el('creation-brief-count').textContent = brief.value.length + ' / ' + brief.maxLength;
}

creationPrompt.elements.brief.addEventListener('input', () => {
  if (creation?.type !== 'video') return;
  updateVideoBriefCount();
  updateCreationStoryboard();
});

function updateCreationDirection() {
  const index = Number(creationPrompt.elements.style.value);
  const [, direction, , videoStyle] = creationStyles[creation.type][index];
  const options = Array.from(creationPrompt.querySelectorAll('[data-tuning-group]:checked'), input =>
    input.dataset.tuningGroup + ': ' + input.value + '.');
  if (creation.type === 'image') {
    el('creation-direction').textContent = [direction, ...options].join(' ');
    return;
  }
  const brief = creationPrompt.elements.brief;
  const previous = creation.videoDirection?.trim();
  const current = brief.value.trim();
  const generatedLines = new Set(previous?.split('\n').map(line => line.trim()) ?? []);
  const custom = previous && current.endsWith(previous)
    ? current.slice(0, -previous.length).trim()
    : current.split('\n').filter(line => !generatedLines.has(line.trim())).join('\n').trim();
  const separator = custom ? '\n\n' : '';
  const room = Math.max(0, brief.maxLength - custom.length - separator.length);
  const [hook, show, close, cta] = brandedVideoDirection(business(), profile, videoStyle);
  const styleLine = 'Style: ' + creationStyles.video[index][0] + '.';
  const authoredSections = new Set([...custom.matchAll(/^\s*(hook|show|close|cta)\s*:/gim)]
    .map(match => match[1].toLowerCase()));
  const generated = [];
  for (const line of [styleLine, hook, show, close, cta, options.join(' ')].filter(Boolean)) {
    if (authoredSections.has(line.split(':', 1)[0].toLowerCase())) continue;
    if ([...generated, line].join('\n').length <= room) generated.push(line);
  }
  creation.videoDirection = generated.length ? separator + generated.join('\n') : '';
  brief.value = custom + creation.videoDirection;
  updateVideoBriefCount();
  updateCreationStoryboard();
}
creationPrompt.addEventListener('change', event => {
  const choice = event.target;
  if (choice.name === 'style') {
    applyCreationPreset();
    return;
  }
  if (!choice.dataset.tuningGroup) return;
  if (choice.checked) {
    for (const input of choice.closest('fieldset').querySelectorAll('input:checked')) {
      if (input !== choice) input.checked = false;
    }
  }
  updateCreationDirection();
});

async function generateCreationImages(session, input) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(crypto.randomUUID()));
  const key = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
  const path = '/api/image-generation';
  const query = '?draft=' + key;
  const { job } = await mediaRequest(path + query, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...input, count: 4, variants: true, requestId: crypto.randomUUID() })
  });
  let result = job;
  for (let attempt = 0; result.status === 'running' && attempt < 180; attempt++) {
    await new Promise(resolve => setTimeout(resolve, 4000));
    result = (await mediaRequest(path + '/' + job.id + query)).job;
    creationStatus.textContent = 'Generated ' + result.outputIds.length + ' of 4 images…';
  }
  if (!result.outputIds.length) throw new Error(result.error || 'Generation is still running. Finished images will appear in the Media Library.');
  const { items } = await mediaRequest('/api/media');
  session.generationNote = result.status === 'completed' ? '' : (result.error || 'Additional images may still appear in the library.');
  return result.outputIds.map(id => items.find(item => item.id === id)).filter(Boolean);
}

const animatedVideoDirections = {
  creator: 'Open with a fictional creator speaking directly to the camera. Use a natural handheld vertical shot, a relatable hook, and show the benefit in action. Avoid invented testimonials and readable interfaces.',
  product: 'Use original live-action-style motion. Open on the product or service in use, show one concrete step, and finish on the result. Avoid invented brand marks or interfaces.',
  realism: 'Use lifelike movement and intentionally composed live-action-style shots.',
  cartoon: 'Use expressive animated characters and clear motion.'
};

function renderAnimatedStoryAd() {
  const panel = el('creation-story-ad');
  const session = creation;
  const brief = creationPrompt.elements.brief.value.trim();
  if (session.storyAdPlan && panel.dataset.initialized === '1') return;
  const plan = session.storyAdPlan = animatedStoryPlan(business(), profile, brief);
  panel.dataset.initialized = '1';
  panel.replaceChildren();
  const title = document.createElement('h2');
  title.textContent = 'Animated Story Ad';
  panel.append(title);
  const context = document.createElement('p');
  context.className = 'date';
  context.textContent = 'Brand: ' + plan.name + ' · Audience: ' + plan.audience + ' · Offer: ' + plan.offer + ' · CTA: ' + plan.cta;
  panel.append(context);
  const createField = (labelText, value, change, rows = 3) => {
    const label = document.createElement('label');
    label.textContent = labelText;
    const field = document.createElement('textarea');
    field.rows = rows;
    field.value = value;
    field.addEventListener('input', () => { change(field.value); refreshChecks(); });
    label.append(field);
    return label;
  };
  panel.append(createField('Character and visual continuity', plan.character, value => plan.character = value));
  const production = document.createElement('p');
  production.className = 'date';
  production.textContent = 'Use timed camera cuts, exaggerated physical comedy and real product footage. Sound effects are mixed with narration in editing. Enter cue offsets within each scene, e.g. 0.5 buzz, 2.0 whoosh. Available sounds: clipper, buzz, ping, boing, whoosh, rustle, thud, chime.';
  panel.append(production);
  const timings = [];
  const recordingPickers = [];
  const mediaTypes = new Map();
  for (const shot of plan.shots) {
    const section = document.createElement('fieldset');
    section.className = 'creation-fieldset form-stack story-scene';
    const legend = document.createElement('legend');
    timings.push(legend);
    section.append(legend);
    const lengthLabel = document.createElement('label');
    lengthLabel.textContent = 'Seconds';
    const length = document.createElement('input');
    length.type = 'number';
    length.min = shot.source === 'mixed' ? 5 : shot.source === 'animation' ? 3 : 1;
    length.max = 15;
    length.value = shot.duration;
    length.addEventListener('input', () => { shot.duration = Number(length.value); refreshChecks(); });
    lengthLabel.append(length);
    const sceneRequirement = document.createElement('p');
    sceneRequirement.className = 'date';
    sceneRequirement.textContent = 'Required action: ' + shot.requiredAction + ' · Speaker: ' + shot.speaker;
    section.append(lengthLabel, sceneRequirement,
      createField('Visual direction', shot.visual, value => shot.visual = value),
      createField('Dialogue / exact spoken words', shot.narration, value => shot.narration = value, 2),
      createField('Timed sound effects (seconds within scene)', shot.soundEffects, value => shot.soundEffects = value, 2));
    let proofSelector;
    if (shot.source === 'mixed') {
      const label = document.createElement('label');
      label.textContent = 'Resolution visual';
      proofSelector = document.createElement('select');
      proofSelector.append(new Option('Illustrative phone with incoming messages','phone'),new Option('Real Maia screenshot or recording','recording'));
      proofSelector.value = shot.proofMode;
      label.append(proofSelector);
      section.append(label);
    }
    if (shot.attachmentKind) section.append(
      createField(shot.source === 'end-card' ? 'Required brand logo' : 'Required real footage', shot.footage, value => shot.footage = value, 2));
    if (shot.attachmentKind) {
      const mediaLabel = document.createElement('label');
      mediaLabel.textContent = shot.source === 'end-card' ? 'Actual brand logo image' : 'Real screenshot or recording';
      const select = document.createElement('select');
      select.append(new Option('Loading media…', ''));
      select.disabled = true;
      mediaLabel.append(select);
      const fileLabel = document.createElement('label');
      fileLabel.textContent = shot.source === 'end-card' ? 'Or choose a JPEG or PNG logo' : 'Or choose a JPEG, PNG, or MP4 for this scene';
      const file = document.createElement('input');
      file.type = 'file';
      file.accept = shot.source === 'end-card' ? 'image/jpeg,image/png,.jpg,.jpeg,.png' : 'image/jpeg,image/png,video/mp4,.jpg,.jpeg,.png,.mp4';
      fileLabel.append(file);
      const preview = document.createElement('video');
      preview.controls = true;
      preview.playsInline = true;
      preview.preload = 'metadata';
      preview.hidden = true;
      preview.style.maxWidth = '100%';
      const screenshot = document.createElement('img');
      screenshot.hidden = true;
      screenshot.alt = 'Selected real workflow screenshot';
      screenshot.style.maxWidth = '100%';
      const confirmLabel = document.createElement('label');
      const confirm = document.createElement('input');
      confirm.type = 'checkbox';
      confirm.disabled = true;
      confirmLabel.append(confirm, shot.source === 'end-card' ? ' I reviewed this attachment and it is the actual brand logo.' : ' I reviewed this attachment and it shows the required real workflow.');
      const updateAttachment = () => {
        if (shot.previewUrl) URL.revokeObjectURL(shot.previewUrl);
        delete shot.previewUrl;
        delete shot.recordingId;
        delete shot.recordingFile;
        shot.recordingReviewed = false;
        shot.recordingDuration = null;
        confirm.checked = false;
        confirm.disabled = true;
        preview.hidden = true;
        screenshot.hidden = true;
        delete shot.recordingIsImage;
        preview.removeAttribute('src');
        screenshot.removeAttribute('src');
        let source;
        let type;
        if (file.files[0]) {
          shot.recordingFile = file.files[0];
          shot.previewUrl = URL.createObjectURL(shot.recordingFile);
          source = shot.previewUrl;
          type = shot.recordingFile.type;
        } else if (select.value) {
          shot.recordingId = select.value;
          source = '/api/media/' + encodeURIComponent(select.value);
          type = mediaTypes.get(select.value);
        }
        if (source && type?.startsWith('image/')) {
          shot.recordingIsImage = true;
          screenshot.src = source;
          screenshot.hidden = false;
        } else if (source) {
          preview.src = source;
          preview.hidden = false;
        }
        refreshChecks();
      };
      select.addEventListener('change', () => { file.value = ''; updateAttachment(); });
      file.addEventListener('change', () => { select.value = ''; updateAttachment(); });
      preview.addEventListener('loadedmetadata', () => {
        shot.recordingDuration = Number.isFinite(preview.duration) ? preview.duration : null;
        confirm.disabled = shot.recordingDuration === null;
        refreshChecks();
      });
      screenshot.addEventListener('load', () => { confirm.disabled = false; refreshChecks(); });
      const attachmentError = () => {
        shot.recordingDuration = null;
        shot.recordingReviewed = false;
        confirm.checked = false;
        confirm.disabled = true;
        delete shot.recordingIsImage;
        refreshChecks();
      };
      preview.addEventListener('error', attachmentError);
      screenshot.addEventListener('error', attachmentError);
      confirm.addEventListener('change', () => { shot.recordingReviewed = confirm.checked; refreshChecks(); });
      recordingPickers.push({select, logo:shot.source === 'end-card'});
      const attachments = document.createElement('div');
      attachments.className = 'form-stack';
      attachments.append(mediaLabel,fileLabel,preview,screenshot,confirmLabel);
      section.append(attachments);
      if (proofSelector) {
        const updateProof = () => { shot.proofMode = proofSelector.value; attachments.hidden = !storyNeedsAttachment(shot); refreshChecks(); };
        attachments.hidden = !storyNeedsAttachment(shot);
        proofSelector.addEventListener('change',updateProof);
      }
    }
    panel.append(section);
  }
  const quality = document.createElement('section');
  quality.className = 'story-quality';
  quality.setAttribute('aria-label', 'Storyboard quality checks');
  quality.setAttribute('aria-live', 'polite');
  const summary = document.createElement('h3');
  const checks = document.createElement('ul');
  const footageStatus = document.createElement('p');
  footageStatus.className = 'date';
  const cost = document.createElement('p');
  cost.className = 'creation-output';
  const textReview = document.createElement('p');
  textReview.className = 'date';
  textReview.textContent = 'Scene protection: the ringing phone must be visible, with blank glass or its reverse side. Every generated scene is inspected for the specified actions, props, characters and speaker. Spoken dialogue is checked for accuracy; captions, clearly labeled illustrative messages or authentic footage, and logo are verified before saving. Failed animated scenes retry up to three times; approved scenes are retained. If checks still fail, reserved credits are released.';
  quality.append(summary, checks, textReview, footageStatus, cost);
  panel.append(quality);
  const reset = document.createElement('button');
  reset.type = 'button';
  reset.className = 'secondary';
  reset.textContent = 'Rebuild storyboard from current brief · Free';
  reset.addEventListener('click', () => {
    for (const shot of plan.shots) {
      if (shot.previewUrl) URL.revokeObjectURL(shot.previewUrl);
    }
    delete session.storyAdPlan;
    renderAnimatedStoryAd();
  });
  const actions = document.createElement('div');
  actions.className = 'draft-actions story-actions';
  actions.append(reset);
  panel.append(actions);
  const generate = document.createElement('button');
  generate.type = 'button';
  const progress = document.createElement('progress');
  progress.max = 1;
  progress.hidden = true;
  const status = document.createElement('p');
  status.setAttribute('role', 'status');
  actions.append(generate);
  panel.append(progress, status);
  let requestId;
  generate.addEventListener('click', async () => {
    if (session.working) return;
    setCreationWorking(true);
    progress.hidden = false;
    try {
      if (!requestId) {
        const shots = [];
        for (const shot of plan.shots) {
          const { recordingFile, previewUrl, ...payload } = shot;
          if (recordingFile && !payload.recordingId) {
            const {item} = await uploadLibraryFile(recordingFile.type === 'image/png' ? await pngReferenceAsJpeg(recordingFile) : recordingFile);
            payload.recordingId = shot.recordingId = item.id;
          }
          shots.push(payload);
        }
        requestId = crypto.randomUUID();
        await mediaRequest('/api/animated-story?id=' + requestId, {
          method:'POST', headers:{'Content-Type':'application/json'},
          body:JSON.stringify({character:plan.character,shots,quotedCost:animatedStoryEstimate(plan,generationUsage?.costs?.appDemo ?? 30).total})
        });
      }
      for (let attempt = 0; attempt < 600; attempt++) {
        const {job} = await mediaRequest('/api/animated-story?id=' + requestId);
        if (!job || job.status === 'failed') {
          requestId = undefined;
          throw new Error(job?.error || 'Story generation could not be found.');
        }
        status.textContent = job.message;
        progress.value = job.progress;
        if (job.status === 'completed') {
          session.assets = [job.item];
          session.brief = plan.shots.map(shot => shot.narration).join(' ');
          requestId = undefined;
          showCreationReview();
          return;
        }
        await new Promise(resolve => setTimeout(resolve, 5000));
      }
      status.textContent = 'Still rendering. Check progress using the same button.';
    } catch (error) {
      status.textContent = error.message;
      if (requestId) {
        try {
          const {job} = await mediaRequest('/api/animated-story?id=' + requestId);
          if (!job || job.status === 'failed') requestId = undefined;
        } catch {}
      }
    } finally {
      progress.hidden = true;
      if (creation === session) {
        setCreationWorking(false);
        refreshChecks();
      }
      void loadGenerationUsage();
    }
  });

  function refreshChecks() {
    let start = 0;
    plan.shots.forEach((shot, index) => {
      timings[index].textContent = start + '–' + (start + shot.duration) + 's · ' + shot.beat;
      start += shot.duration;
    });
    const result = checkAnimatedStoryPlan(plan);
    summary.textContent = result.duration + ' seconds · ' + (result.passed ? 'Storyboard checks passed' : 'Review storyboard checks');
    checks.replaceChildren(...result.checks.map(check => {
      const item = document.createElement('li');
      item.textContent = (check.passed ? '✓ ' : 'Needs attention · ') + check.label;
      return item;
    }));
    const required = plan.shots.filter(storyNeedsAttachment);
    const ready = required.filter(shot => (shot.recordingId || shot.recordingFile) &&
      shot.recordingReviewed && (shot.recordingIsImage || (shot.source !== 'end-card' && shot.recordingDuration >= storyFootageDuration(shot)))).length;
    footageStatus.textContent = 'Attachment readiness: ' + ready + ' of ' + required.length +
      ' required attachments reviewed. Storyboard planning is free.';
    const estimate = animatedStoryEstimate(plan, generationUsage?.costs?.appDemo ?? 30);
    const enoughCredits = (generationUsage?.creditsRemaining ?? 0) >= estimate.total;
    generate.textContent = requestId ? 'Check rendering progress' : 'Render 3D comedy · ' + estimate.total + ' credits';
    generate.disabled = session.working || (!requestId && (!result.passed || ready !== required.length || !enoughCredits));
    cost.textContent = result.passed
      ? 'Estimated full reel: ' + estimate.total + ' credits · ' + estimate.animationSeconds +
        ' animated seconds × ' + estimate.creditsPerSecond + ' = ' + estimate.animationCredits +
        ' credits · ' + estimate.recordingSeconds + ' product proof or illustrative graphic seconds, 0 animation credits · ' +
        estimate.assemblyCredits + ' credits for narration, sound effects, end card and assembly. Kling through Runway + OpenAI narration.'
      : 'Fix storyboard checks to calculate a valid production estimate.';
  }
  refreshChecks();
  void mediaRequest('/api/media').then(({ items }) => {
    if (creation !== session || session.storyAdPlan !== plan) return;
    for (const item of items) mediaTypes.set(item.id,item.type);
    for (const {select,logo} of recordingPickers) {
      select.replaceChildren(new Option('Choose a Media Library attachment', ''), ...items
        .filter(item => logo ? item.type === 'image/jpeg' : ['video/mp4','image/jpeg'].includes(item.type)).map(item => new Option(item.name, item.id)));
      select.disabled = false;
    }
  }).catch(() => {
    for (const {select} of recordingPickers) select.replaceChildren(new Option('Library unavailable. Choose a local JPEG, PNG, or MP4.', ''));
  });
}

const textReelVideo = el('creation-text-reel-video');
const textReelCopy = el('creation-text-reel-copy');
const textReelFile = el('creation-text-reel-file');
const textReelStatus = el('creation-text-reel-status');
const textReelPlay = el('creation-text-reel-play');
const textReelSample = '/idea-previews/selfie-reel.mp4';
let textReelClipUrl;

function clearTextReel() {
  textReelVideo.pause();
  textReelVideo.removeAttribute('src');
  textReelVideo.load();
  if (textReelClipUrl) URL.revokeObjectURL(textReelClipUrl);
  textReelClipUrl = undefined;
  textReelFile.value = '';
  textReelStatus.textContent = '';
  el('creation-text-reel-credit').hidden = false;
}

function syncTextReelCopy() {
  el('creation-text-reel-overlay').textContent = textReelCopy.value;
  if (creation) creation.textReelCopy = textReelCopy.value;
}

textReelCopy.addEventListener('input', syncTextReelCopy);
textReelFile.addEventListener('change', () => {
  const file = textReelFile.files[0];
  if (!file) return;
  if (!/\.mp4$/i.test(file.name) || file.size > 24 * 1024 * 1024) {
    textReelStatus.textContent = 'Choose an MP4 up to 24 MB.';
    textReelFile.value = '';
    return;
  }
  textReelVideo.pause();
  if (textReelClipUrl) URL.revokeObjectURL(textReelClipUrl);
  textReelClipUrl = URL.createObjectURL(file);
  textReelVideo.src = textReelClipUrl;
  el('creation-text-reel-credit').hidden = true;
  textReelStatus.textContent = '';
});
textReelVideo.addEventListener('timeupdate', () => {
  if (textReelVideo.currentTime >= 6) textReelVideo.currentTime = 0;
});
textReelVideo.addEventListener('play', () => { textReelPlay.textContent = 'Pause preview'; });
textReelVideo.addEventListener('pause', () => { textReelPlay.textContent = 'Play free preview'; });
textReelVideo.addEventListener('error', () => {
  textReelStatus.textContent = 'This clip could not be played. Choose another MP4.';
});
textReelPlay.addEventListener('click', async () => {
  if (!textReelVideo.paused) {
    textReelVideo.pause();
    return;
  }
  try {
    await textReelVideo.play();
    textReelStatus.textContent = 'Playing a silent preview · 0 credits';
  } catch {
    textReelStatus.textContent = 'This clip could not be played. Choose another MP4.';
  }
});

function updateAnimationMode() {
  const isVideo = creation?.type === 'video';
  const picker = creationPrompt.elements.animationLook;
  picker.required = isVideo;
  picker.disabled = !isVideo;
  const mode = isVideo ? picker.value : '';
  const animated = Object.hasOwn(animatedVideoDirections, mode);
  const storyAd = mode === 'story-ad';
  const textReel = mode === 'text-over-video';
  el('creation-text-reel').hidden = !textReel;
  if (textReel) {
    if (!textReelVideo.hasAttribute('src')) textReelVideo.src = textReelSample;
    textReelCopy.value = creation.textReelCopy ?? (business() === 'Maia Front Desk'
      ? 'POV: it’s 9 pm and you’re still chasing booking deposits.\nMaia Front Desk keeps bookings and deposits together.\n' + (profile?.cta?.trim().replace(/\s*↗$/, '') || 'Create your account')
      : [business(), profile?.cta].filter(Boolean).join('\n')).slice(0, 240);
    syncTextReelCopy();
  } else {
    textReelVideo.pause();
  }
  creationPrompt.classList.toggle('is-story-ad', storyAd);
  const existing = mode === 'existing';
  const cards = mode === 'cards';
  const { opening, full } = animatedReelOptions;
  for (const option of picker.options) {
    if (!Object.hasOwn(animatedVideoDirections, option.value)) continue;
    if (!option.dataset.label) option.dataset.label = option.textContent;
    option.textContent = option.dataset.label + ' · ' + opening.cost + ' opening / ' + full.cost + ' full reel credits';
  }
  animationReferenceFile.multiple = mode === 'walkthrough';
  updateAnimationReferenceClear();
  el('creation-story-ad').hidden = !storyAd;
  if (storyAd) renderAnimatedStoryAd();
  el('creation-animation').hidden = !isVideo || !mode || cards || storyAd || textReel;
  el('creation-animation-controls').hidden = !animated;
  el('creation-standard-output').hidden = isVideo && (!mode || animated || storyAd || textReel);
  el('creation-video-output').hidden = !isVideo || existing;
  if (animated) updateCreationStoryboard();
  updateScreenCaptureRequirement();
  if (isVideo) {
    const guidance = {
      'text-over-video': 'Put editable text over a short selfie clip. Preview for free.',
      'story-ad': 'Plan a 35–38 second original 3D comedy with real product footage. Free storyboard.',
      walkthrough: 'Show your real app or service footage. Narration plays over your full recordings.',
      existing: 'Use a ready-to-post MP4 with its original sound. No generation credits.',
      cards: 'Create motion graphics with narration and illustrated cards.'
    };
    el('creation-video-look-help').textContent = guidance[mode] || animatedVideoDirections[mode] || 'Pick how your video should be made.';
    el('creation-generate-label').textContent = existing ? 'Review video' : 'Generate video';
    el('creation-credit-count').textContent = existing ? '0' : String(generationUsage?.costs?.appDemo ?? 30);
    el('creation-cost-help').textContent = existing ? 'Uses your uploaded video. No generation credits.'
      : (generationUsage?.costs?.appDemo ?? 30) + ' credits when the finished video is saved to your Media Library.';
  }
  el('creation-animation-reference-help').textContent = animated
    ? 'A JPEG or PNG up to 8 MB, or the first frame of an MP4 up to 24 MB, guides the opening.'
    : existing ? 'Choose one MP4 up to 24 MB.'
      : 'Choose one or two MP4 recordings, up to 24 MB each. Narration replaces their original audio.';
}

function updateScreenCaptureRequirement() {
  const required = creation?.type === 'video' && creationPrompt.elements.animationLook.value === 'walkthrough' &&
    requiresVideoScreenCapture(creationPrompt.elements.brief.value);
  el('creation-screen-capture-confirmation').hidden = !required;
  el('creation-screen-capture-help').hidden = !required;
}

creationPrompt.elements.brief.addEventListener('input', updateScreenCaptureRequirement);
creationPrompt.elements.animationLook.addEventListener('change', updateAnimationMode);

async function loadVideoReferences(session) {
  if (session.loadingAnimationReferences) return;
  session.loadingAnimationReferences = true;
  const select = creationPrompt.elements.animationReferenceId;
  const status = el('creation-animation-reference-status');
  status.hidden = true;
  try {
    const { items } = await mediaRequest('/api/media');
    if (creation !== session || session.type !== 'video') return;
    const selected = select.value;
    select.replaceChildren(new Option('No library reference', ''), ...items
      .filter(item => ['image/jpeg','video/mp4'].includes(item.type))
      .map(item => {
        const option = new Option(item.name,item.id);
        option.dataset.type = item.type;
        return option;
      }));
    if ([...select.options].some(option => option.value === selected)) select.value = selected;
  } catch {
    if (creation === session) {
      status.textContent = 'The Media Library could not be loaded. You can still attach a file.';
      status.hidden = false;
    }
  } finally {
    session.loadingAnimationReferences = false;
  }
}

const animationReferenceId = creationPrompt.elements.animationReferenceId;
const animationReferenceFile = creationPrompt.elements.animationReferenceFile;
const clearAnimationReference = el('creation-animation-reference-clear');
let reverseReferenceOrder = false;
function orderedReferenceFiles() {
  const files = [...animationReferenceFile.files];
  return reverseReferenceOrder ? files.reverse() : files;
}
function updateAnimationReferenceClear() {
  const files = orderedReferenceFiles();
  clearAnimationReference.hidden = !animationReferenceId.value && !files.length;
  const order = el('creation-reference-order');
  order.hidden = files.length < 2;
  order.replaceChildren(...files.map(file => {
    const row = document.createElement('li');
    row.textContent = file.name;
    row.style.overflowWrap = 'anywhere';
    return row;
  }));
  el('creation-reference-swap').hidden = files.length !== 2 || !animationReferenceFile.multiple;
}
el('creation-reference-swap').addEventListener('click', () => {
  reverseReferenceOrder = !reverseReferenceOrder;
  updateAnimationReferenceClear();
});
animationReferenceId.addEventListener('change', () => {
  creationPrompt.elements.screenCapture.checked = false;
  if (animationReferenceId.value) animationReferenceFile.value = '';
  updateAnimationReferenceClear();
});
animationReferenceFile.addEventListener('change', () => {
  reverseReferenceOrder = false;
  creationPrompt.elements.screenCapture.checked = false;
  if (animationReferenceFile.files.length) animationReferenceId.value = '';
  updateAnimationReferenceClear();
});
clearAnimationReference.addEventListener('click', () => {
  creationPrompt.elements.screenCapture.checked = false;
  animationReferenceId.value = '';
  animationReferenceFile.value = '';
  updateAnimationReferenceClear();
  animationReferenceId.focus();
});
function updateCreationStoryboard() {
  const panel = el('creation-storyboard');
  const brief = creationPrompt.elements.brief.value;
  const mode = creationPrompt.elements.animationLook.value;
  if (creation?.type !== 'video' || !Object.hasOwn(animatedVideoDirections, mode)) return;
  const shots = animatedReelStoryboard(brief, business(), profile)
    .map(shot => {
      const style = creationStyles.video[Number(creationPrompt.elements.style.value)][1];
      return (style + ' ' + shot + ' ' + animatedVideoDirections[mode]).slice(0, 320);
    });
  const existingShots = [...panel.querySelectorAll('[data-animated-shot]')];
  if (existingShots.length) {
    for (const [index, prompt] of existingShots.entries()) {
      const edited = prompt.value !== prompt.defaultValue;
      prompt.defaultValue = shots[index];
      if (!edited) prompt.value = shots[index];
    }
    updateStoryboardActions(panel);
    return;
  }
  const heading = document.createElement('h3');
  heading.textContent = 'Storyboard';
  panel.append(heading);
  for (const [index, shot] of shots.entries()) {
    const label = document.createElement('label');
    label.textContent = ['Opening shot', 'Product or action', 'Closing shot'][index] + ' · ' + index * 5 + '–' + (index + 1) * 5 + 's';
    const prompt = document.createElement('textarea');
    prompt.defaultValue = shot;
    prompt.dataset.animatedShot = '';
    prompt.maxLength = 320;
    prompt.rows = 3;
    label.append(prompt);
    panel.append(label);
  }
  const actions = document.createElement('div');
  actions.className = 'draft-actions';
  for (const [key, option] of Object.entries(animatedReelOptions)) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = key === 'opening' ? 'secondary' : 'primary';
    button.dataset.storyboardAction = key;
    button.addEventListener('click', () => void generateAnimatedReel(option));
    actions.append(button);
  }
  panel.append(actions);
  updateStoryboardActions(panel);
}

function updateStoryboardActions(panel) {
  for (const button of panel.querySelectorAll('[data-storyboard-action]')) {
    const key = button.dataset.storyboardAction;
    const option = animatedReelOptions[key];
    button.textContent = sessionStorage.getItem(animationJobKey(option))
      ? 'Check ' + (key === 'opening' ? 'opening shot' : 'full reel') + ' progress'
      : (key === 'opening' ? 'Generate opening shot' : 'Generate full reel') + ' · ' + option.cost + ' credits';
  }
}

function animationJobKey(option) {
  return 'socialforge:animated-reel:' + workspace + ':' + creationPrompt.elements.animationLook.value + ':' + option.id;
}

async function generateAnimatedReel(option) {
  const session = creation;
  if (!session || session.working) return;
  const status = el('creation-animation-status');
  const progress = el('creation-animation-progress');
  const shots = [...el('creation-storyboard').querySelectorAll('[data-animated-shot]')]
    .slice(0, option.duration / 5).map(input => input.value.trim());
  if (shots.length !== option.duration / 5 || shots.some(shot => !shot)) {
    status.textContent = 'Describe each shot before generating.';
    return;
  }
  const jobKey = animationJobKey(option);
  const previous = sessionStorage.getItem(jobKey);
  if (!previous && generationUsage?.creditsRemaining < option.cost) {
    status.textContent = 'You need ' + option.cost + ' credits for this render.';
    return;
  }
  const mode = creationPrompt.elements.animationLook.value;
  if (!Object.hasOwn(animatedVideoDirections, mode)) return;
  const look = mode === 'cartoon' ? 'cartoon' : 'realism';
  const requestId = previous || crypto.randomUUID();
  const path = recipePath({recipe:option, requestId});
  if (animationReferenceFile.files.length > 1) {
    status.textContent = 'Choose one reference for an animated Reel.';
    return;
  }
  const file = animationReferenceFile.files[0];
  const referenceId = animationReferenceId.value;
  const isPng = file && (file.type === 'image/png' || /\.png$/i.test(file.name));
  if (!previous && file) {
    const maxSize = isPng || file.type === 'image/jpeg' ? 8 : file.type === 'video/mp4' ? 24 : 0;
    if (!maxSize || !file.size || file.size > maxSize * 1024 * 1024) {
      status.textContent = 'Choose a JPEG or PNG up to 8 MB, or an MP4 up to 24 MB.';
      return;
    }
  }
  setCreationWorking(true);
  progress.removeAttribute('value');
  progress.hidden = false;
  const generating = option.duration === 5 ? 'Generating the opening shot…' : 'Generating the animated reel…';
  status.textContent = generating;
  try {
    if (!previous) {
      const attachment = isPng ? await pngReferenceAsJpeg(file) : file;
      sessionStorage.setItem(jobKey, requestId);
      try {
        const payload = {requestId,prompt:shots.join(' '),quotedCost:option.cost,look,shots,
          ...(referenceId ? {referenceId} : {})};
        const body = file ? new FormData() : JSON.stringify(payload);
        if (file) {
          body.set('input', JSON.stringify(payload));
          body.set('reference', attachment);
        }
        await mediaRequest(path,{method:'POST',body,...(file ? {} : {headers:{'Content-Type':'application/json'}})});
      } catch (error) {
        const known = await mediaRequest(path);
        if (!known.job || known.job.status === 'failed') {
          sessionStorage.removeItem(jobKey);
          throw error;
        }
      }
    }
    for (let attempt = 0; attempt < 100; attempt++) {
      const {job,warning} = await mediaRequest(path);
      if (job?.status === 'running' && typeof job.progress === 'number') {
        progress.value = Math.max(progress.position >= 0 ? progress.value : 0, Math.min(99, Math.floor(job.progress * 100)));
      }
      status.textContent = warning || generating;
      if (!job || ['failed','completed'].includes(job.status)) sessionStorage.removeItem(jobKey);
      if (!job || job.status === 'failed' || (job.status === 'completed' && !job.outputs?.length)) {
        throw new Error(job?.error || 'The finished video could not be found.');
      }
      if (job?.outputs?.length) {
        const item = job.outputs[0];
        status.textContent = 'Saved to your Media Library.';
        if (option.duration === 5) {
          const video = document.createElement('video');
          video.controls = true;
          video.playsInline = true;
          video.preload = 'metadata';
          video.style.maxWidth = 'min(100%, 320px)';
          video.src = '/api/media/' + encodeURIComponent(item.id);
          el('creation-animation-result').replaceChildren(video);
        } else {
          session.assets = [item];
          session.brief = shots.join('\n');
          showCreationReview();
        }
        return;
      }
      await new Promise(resolve => setTimeout(resolve, 5000));
    }
    status.textContent = 'Generation is still running. Use the same action to check progress without starting again.';
  } catch (error) {
    status.textContent = error.message;
  } finally {
    if (creation === session) {
      progress.hidden = true;
      setCreationWorking(false);
      updateStoryboardActions(el('creation-storyboard'));
    }
    void loadGenerationUsage();
  }
}

function imageBriefIdeas() {
  const offer = profile?.offer?.trim() || 'the business’s main offer';
  const audience = profile?.audience?.trim() || 'the customers who use it';
  const context = ' Brand: ' + business().slice(0, 65) + '. Offer: ' + offer.slice(0, 145).replace(/[.!?]+$/, '') +
    '. Audience: ' + audience.slice(0, 110).replace(/[.!?]+$/, '') + '.';
  return [
    ['Show the workflow', 'Show a customer doing one specific task with the service. Use a real screenshot if provided; otherwise show the action and its visible result in a realistic setting.' + context],
    ['Show the before and after', 'Show the same customer before and after one part of the service solves a practical problem. Make the change visible in the action or workspace.' + context],
    ['Show what customers get', 'Make a specific product result or customer deliverable the subject. Show what goes in and what comes out, using real product references when available.' + context]
  ];
}

function showImageBriefIdeas() {
  const panel = el('creation-image-ideas');
  panel.hidden = creation.type !== 'image';
  if (panel.hidden) return;
  const choices = panel.querySelector('.draft-actions');
  choices.replaceChildren();
  for (const [label, idea] of imageBriefIdeas()) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'secondary';
    button.textContent = label;
    button.addEventListener('click', () => {
      const field = creationPrompt.elements.brief;
      if (field.value.trim() && field.value !== creation.imageIdea && !window.confirm('Replace the current creative direction with this suggested brief?')) return;
      field.value = creation.imageIdea = idea;
      field.focus();
      field.setSelectionRange(0, 0);
    });
    choices.append(button);
  }
}

async function narratedVideoSource(session, requireVideo = false) {
  const files = orderedReferenceFiles();
  const describe = name => ('User-provided reel media: ' + name.replace(/\.[a-z0-9]+$/i, '')).slice(0, 140);
  if (requireVideo && files.some(file => file.type !== 'video/mp4')) throw new Error('Choose an MP4 recording.');
  if (!files.length) {
    const id = animationReferenceId.value;
    if (requireVideo && animationReferenceId.selectedOptions[0]?.dataset.type !== 'video/mp4') {
      throw new Error('Choose an MP4 from your Media Library or upload one.');
    }
    return id ? [{ id, description: describe(animationReferenceId.selectedOptions[0]?.textContent ?? '') }] : [];
  }
  if (files.length > 2 || (files.length === 2 && files.some(file => file.type !== 'video/mp4'))) {
    throw new Error('Choose one JPEG or PNG image, or up to two MP4 clips.');
  }
  const uploads = files.map(file => {
    const isPng = file.type === 'image/png' || /\.png$/i.test(file.name);
    const maxSize = isPng || file.type === 'image/jpeg' ? 8 : file.type === 'video/mp4' ? 24 : 0;
    if (!maxSize || !file.size || file.size > maxSize * 1024 * 1024) {
      throw new Error('Choose a JPEG or PNG up to 8 MB, or MP4 clips up to 24 MB each.');
    }
    return { file, isPng };
  });
  session.uploadedVideoReferences ??= new WeakMap();
  const screens = [];
  for (const { file, isPng } of uploads) {
    let item = session.uploadedVideoReferences.get(file);
    if (!item) {
      ({ item } = await uploadLibraryFile(isPng ? await pngReferenceAsJpeg(file) : file));
      session.uploadedVideoReferences.set(file, item);
    }
    screens.push({ id: item.id, description: describe(file.name) });
  }
  return screens;
}

creationPrompt.addEventListener('submit', async event => {
  event.preventDefault();
  const mode = creationPrompt.elements.animationLook.value;
  if (creation?.type === 'video' && (!mode || mode === 'story-ad' || mode === 'text-over-video' || Object.hasOwn(animatedVideoDirections, mode))) return;
  if (creation.working) return;
  const session = creation;
  const values = new FormData(creationPrompt);
  const direction = session.type === 'image' ? el('creation-direction').textContent : '';
  const customBrief = String(values.get('brief')).trim();
  const brief = customBrief || (session.type === 'image' ? imageBriefIdeas()[0][1] : '');
  const screenCapture = values.get('screenCapture') === 'on';
  if (session.type === 'video' && mode === 'walkthrough' && requiresVideoScreenCapture(brief) && !screenCapture) {
    creationStatus.textContent = 'Attach the requested screenshot or recording and confirm that it shows the app screen.';
    return;
  }
  const title = customBrief.split(/[\n.!?]/)[0].trim().slice(0, 100) || creationStyles[session.type][Number(values.get('style'))][0] + ' for ' + business();
  setCreationWorking(true);
  el('creation-progress').hidden = false;
  creationStatus.textContent = session.type === 'image' ? 'Creating four concepts…'
    : mode === 'existing' ? 'Preparing your video for review…' : 'Rendering your video… You can edit the prompt for the next version.';
  try {
    if (session.type === 'image') {
      const referenceId = values.get('source0') || undefined;
      session.assets = await generateCreationImages(session, {
        title, copy: '', brief: [brief, direction, 'Leave room near the lower edge for readable ad text added in review.'].filter(Boolean).join('\n').slice(0,1200),
        channel: session.destinations[0], referenceId
      });
    } else if (mode === 'existing') {
      const [screen] = await narratedVideoSource(session, true);
      const { items } = await mediaRequest('/api/media');
      const item = items.find(item => item.id === screen?.id && item.type === 'video/mp4');
      if (!item) throw new Error('Choose an MP4 from your Media Library or upload one.');
      session.videoInput = null;
      session.assets = [item];
    } else {
      const [, , , videoStyle] = creationStyles.video[Number(values.get('style'))];
      const input = { brief: brief || 'Create a short brand video about ' + business() + '.', videoStyle, screenCapture, spokenCaptions: values.has('spokenCaptions'), model: values.get('scriptModel'), aspectRatio: values.get('aspectRatio'), screens: mode === 'walkthrough' ? await narratedVideoSource(session, true) : [] };
      const item = await generateCreationVideo(input);
      session.videoInput = input;
      const latestBrief = creationPrompt.elements.brief.value.trim();
      if (latestBrief && latestBrief !== brief) session.pendingVideoBrief = latestBrief;
      session.assets = [item];
    }
    if (!session.assets.length) throw new Error('The generated assets could not be loaded. Check the Media Library.');
    session.selected = null;
    session.brief = session.videoInput?.brief ?? [brief, direction].filter(Boolean).join('\n');
    showCreationReview();
  } catch (error) {
    creationStatus.textContent = error.message;
  } finally {
    setCreationWorking(false);
    el('creation-progress').hidden = true;
    updateCreationTiming();
    void loadGenerationUsage();
  }
});

async function generateCreationVideo(input) {
  const { item } = await mediaRequest('/api/app-demo', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input)
  });
  if (!item?.id) throw new Error('The video could not be loaded. Check the Media Library.');
  return item;
}

el('creation-video-prompt').addEventListener('input', event => {
  if (creation?.videoInput) creation.pendingVideoBrief = event.currentTarget.value;
});

el('creation-video-regenerate').addEventListener('click', async () => {
  const session = creation;
  if (!session?.videoInput || session.working) return;
  const prompt = el('creation-video-prompt');
  const status = el('creation-video-regenerate-status');
  const brief = prompt.value.trim();
  if (!brief) {
    status.textContent = 'Enter a prompt to regenerate the video.';
    prompt.focus();
    return;
  }

  setCreationWorking(true);
  status.textContent = 'Writing a new script and rendering the video…';
  try {
    const input = { ...session.videoInput, brief };
    const item = await generateCreationVideo(input);
    session.videoInput = input;
    delete session.pendingVideoBrief;
    creationPrompt.elements.brief.value = brief;
    session.assets = [item];
    session.selected = item.id;
    session.brief = [brief, input.direction].filter(Boolean).join('\n');
    showCreationReview();
    el('creation-regenerate-video').open = true;
    status.textContent = 'New video saved to the Media Library and selected for preview.';
  } catch (error) {
    status.textContent = error.message;
  } finally {
    setCreationWorking(false);
    updateCreationTiming();
    void loadGenerationUsage();
  }
});

function showCreationReview() {
  const session = creation;
  clearInlineAdPreview();
  showCreationStep(3);
  if (!session.overlayInitialized) {
    session.overlayInitialized = true;
    const fields = creationReview.elements;
    fields.adOverlay.checked = false;
    fields.overlayBrand.value = business().slice(0,54);
    const shortOffer = profile?.offer?.trim().split(/[.!?](?:\s|$)|\n/)[0] ?? '';
    fields.overlayBenefit.value = shortOffer.length <= 76 ? shortOffer : shortOffer.slice(0,77).replace(/\s+\S*$/,'').slice(0,76);
    const cta = profile?.cta?.trim().replace(/\s*↗$/,'') || 'Learn more';
    fields.overlayCta.value = cta.length <= 48 ? cta : 'Learn more';
  }
  updateAdOverlayFields();
  const regenerate = el('creation-regenerate-video');
  regenerate.hidden = !session.videoInput;
  const pendingBrief = session.pendingVideoBrief;
  regenerate.open = pendingBrief !== undefined;
  el('creation-video-prompt').value = pendingBrief ?? session.videoInput?.brief ?? '';
  el('creation-video-regenerate-status').textContent = pendingBrief?.trim()
    ? 'Your updated prompt is ready for the next version.' : '';
  el('creation-video-regenerate').textContent = 'Regenerate video · ' + (generationUsage?.costs?.appDemo ?? 30) + ' credits';
  const results = el('creation-results');
  results.replaceChildren();
  session.assets.forEach((item, index) => {
    const card = document.createElement('div');
    const label = document.createElement('label');
    const choice = document.createElement('input');
    choice.type = 'radio';
    choice.name = 'asset';
    choice.value = item.id;
    choice.checked = session.selected ? session.selected === item.id : index === 0;
    choice.addEventListener('change', () => { session.selected = item.id; });
    label.append(choice, session.assets.length > 1 ? 'Concept ' + (index + 1) : 'Selected asset');
    const preview = document.createElement(item.type === 'video/mp4' ? 'video' : 'img');
    preview.src = '/api/media/' + encodeURIComponent(item.id);
    if (item.type === 'video/mp4') {
      preview.controls = true;
      preview.playsInline = true;
      preview.preload = 'metadata';
    } else preview.alt = 'Generated concept ' + (index + 1);
    card.append(preview, label);
    results.append(card);
  });
  el('creation-saved').textContent = (session.existing ? 'This asset is in the Media Library.' : 'All finished assets were saved to the Media Library.') +
    (session.generationNote ? ' ' + session.generationNote : '');
  const copyStatus = el('creation-copy-status');
  if (!session.copyRequested) {
    copyStatus.hidden = true;
    copyStatus.textContent = '';
  }
  updateCreationTiming();
  if (!session.copyRequested) {
    session.copyRequested = true;
    void suggestCreationCopy(session, true);
  }
}

function updateCreationTiming() {
  if (creation?.step !== 3) return;
  el('creation-preview-post').disabled = creation.working;
  el('creation-review-destinations').textContent = 'Selected socials: ' +
    creation.destinations.map(destination => destination === creationStoryDestination ? labels.story : channels[destination][0]).join(', ');
}

async function suggestCreationCopy(session, automatic) {
  if (session.copyPending || (!automatic && session.working)) return;
  session.copyPending = true;
  const status = el('creation-copy-status');
  const button = el('creation-suggest');
  const fields = creationReview.elements;
  const originalTitle = fields.title.value;
  const originalCaption = fields.caption.value;
  button.disabled = true;
  status.hidden = false;
  status.textContent = 'Writing a title and caption…';
  try {
    const asset = session.assets.find(item => item.id === session.selected) || session.assets[0];
    const result = await mediaRequest('/api/post-draft/asset-copy', {
      method:'POST', headers:{ 'Content-Type':'application/json' },
      signal:AbortSignal.timeout(60000),
      body: JSON.stringify({
        assetId: asset.id,
        format: session.destinations.every(destination => destination === creationStoryDestination)
          ? 'story' : session.type === 'video' ? 'reel' : 'graphic',
        channels:[...new Set(session.destinations.map(destination => destination === creationStoryDestination ? 'instagram' : destination))],
        brief: (session.brief || (isRecreatedAd(asset.name) ? '' : asset.name.replace(/\.[a-z0-9]+$/i, ''))).slice(0, 1200),
        existing:{ title:originalTitle, copy:originalCaption, details:'' }
      })
    });
    if (creation !== session) return;
    if (fields.title.value === originalTitle && (!automatic || !originalTitle)) fields.title.value = result.title.slice(0, 150);
    if (!fields.overlayBenefit.value.trim() && typeof result.title === 'string') {
      const title = result.title.trim();
      fields.overlayBenefit.value = title.length <= 76 ? title : title.slice(0,77).replace(/\s+\S*$/,'').slice(0,76);
    }
    if (fields.caption.value === originalCaption && (!automatic || !originalCaption)) fields.caption.value = result.copy.slice(0, 1500);
    status.textContent = 'Title and caption suggestions are ready to review.';
  } catch (error) {
    if (creation === session) status.textContent = error.name === 'TimeoutError'
      ? 'Suggestions took too long. Try again or enter your own title and caption.' : error.message;
  } finally {
    session.copyPending = false;
    if (creation === session) button.disabled = session.working;
  }
}

el('creation-suggest').addEventListener('click', () => void suggestCreationCopy(creation, false));

function updateAdOverlayFields() {
  const fields = creationReview.elements;
  el('creation-ad-overlay-fields').hidden = !fields.adOverlay.checked;
  el('creation-edit-lines').hidden = !fields.adOverlay.checked || creation?.type !== 'image';
  el('creation-overlay-group-layout').hidden = Boolean(creation?.lineLayout);
  for (const input of [fields.overlayBrand, fields.overlayBenefit, fields.overlayCta]) {
    input.required = fields.adOverlay.checked;
  }
}

creationReview.elements.adOverlay.addEventListener('change', updateAdOverlayFields);

async function prepareCreationAdOverlay(session, item) {
  const fields = creationReview.elements;
  if (!fields.adOverlay.checked) return null;
  const overlay = {
    brand: fields.overlayBrand.value.trim(),
    benefit: fields.overlayBenefit.value.trim(),
    cta: fields.overlayCta.value.trim(),
    style: fields.overlayStyle.value,
    font: fields.overlayFont.value,
    color: fields.overlayColor.value,
    size: Number(fields.overlaySize.value),
    ...(item.type === 'image/jpeg' && session.lineLayout ? {lines:structuredClone(session.lineLayout)} : {})
  };
  if (Object.values(overlay).some(value => !value)) throw new Error('Enter your business name, a benefit, and a call to action.');
  const x = Number(fields.overlayX.value);
  const y = Number(fields.overlayY.value);
  if (x !== 50 || y !== 80) overlay.position = { x, y };
  const key = JSON.stringify([item.id,overlay]);
  if (session.renderedOverlay?.key === key) return session.renderedOverlay;
  if (overlay.lines) {
    const image = await loadLineEditorImage(item);
    const canvas = document.createElement('canvas');
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    const context = canvas.getContext('2d');
    context.drawImage(image,0,0);
    for (const [key] of adTextLayers) {
      drawAdTextLine(context,canvas,overlay[key],overlay.lines[key],fields);
    }
    const blob = await new Promise(resolve => canvas.toBlob(resolve,'image/jpeg',.9));
    if (!blob || blob.size > 8 * 1024 * 1024) throw new Error('The edited image exceeds the Media Library size limit.');
    const file = new File([blob],'Ad · ' + overlay.brand + '.jpg',{type:'image/jpeg'});
    return session.renderedOverlay = {key,file,overlay};
  }
  const response = await fetch('/api/media/' + encodeURIComponent(item.id) + '?ad-overlay', {
    method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(overlay),
    signal:AbortSignal.timeout(75000)
  });
  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new Error(error.error || 'Could not render your on-screen ad text.');
  }
  const blob = await response.blob();
  const type = item.type;
  if (blob.type !== type || !blob.size) throw new Error('The ad preview could not be loaded.');
  const file = new File([blob],'Ad · ' + overlay.brand + (type === 'video/mp4' ? '.mp4' : '.jpg'),{type});
  return session.renderedOverlay = { key, file, overlay };
}

function clearInlineAdPreview() {
  const status = el('creation-overlay-preview-status');
  status.textContent = '';
  status.hidden = true;
  el('creation-inline-preview').hidden = true;
  el('creation-inline-preview-media').replaceChildren();
  if (creationOverlayPreviewUrl) URL.revokeObjectURL(creationOverlayPreviewUrl);
  creationOverlayPreviewUrl = undefined;
}

function creationCaption(caption, link) {
  const copy = caption.trim();
  return link && !copy.split(/\s+/).includes(link) ? [copy,link].filter(Boolean).join('\n\n') : copy;
}

const adTextLayers = [['brand','overlayBrand'],['benefit','overlayBenefit'],['cta','overlayCta']];
const lineEditor = el('creation-line-editor');

function loadLineEditorImage(item) {
  const image = new Image();
  image.src = '/api/media/' + encodeURIComponent(item.id);
  return image.decode().then(() => image);
}

function drawAdTextLine(context, canvas, text, line, fields) {
  const style = fields.overlayStyle.value;
  const font = ({serif:'serif',handwritten:'cursive',sans:'sans-serif'})[fields.overlayFont.value] ?? 'sans-serif';
  const color = ({white:'#fff',ink:'#1a1a1a',green:'#163d2f',gold:'#ffd163'})[fields.overlayColor.value];
  const size = Math.min(canvas.width,canvas.height) * line.size / 100;
  const x = canvas.width * line.x / 100;
  const y = canvas.height * line.y / 100;
  context.save();
  context.font = 'bold ' + size + 'px ' + font;
  context.textBaseline = 'middle';
  context.textAlign = 'center';
  const padding = size * .35;
  const maxWidth = Math.max(1,2 * (Math.min(x,canvas.width-x) - padding));
  const words = text.trim().split(/\s+/);
  const rows = [];
  for (const word of words) {
    const previous = rows.at(-1);
    if (previous && context.measureText(previous+' '+word).width <= maxWidth) rows[rows.length-1] += ' '+word;
    else rows.push(word);
  }
  const leading = size * 1.15;
  const top = Math.max(padding,Math.min(y-leading*rows.length/2,canvas.height-leading*rows.length-padding));
  const width = Math.min(maxWidth,Math.max(...rows.map(row => context.measureText(row).width)));
  const angle = (line.angle ?? 0) * Math.PI / 180;
  if (angle) {
    const center = top + leading * rows.length / 2;
    context.translate(x,center);
    context.rotate(angle);
    context.translate(-x,-center);
  }
  if (style === 'panel' || style === 'light') {
    context.fillStyle = style === 'light' ? '#fffdf7' : '#151c19';
    context.beginPath();
    context.roundRect(x-width/2-padding,top-padding,width+2*padding,leading*rows.length+2*padding,padding);
    context.fill();
  }
  context.fillStyle = color || (style === 'light' || style === 'sign' ? '#163d2f' : '#fff');
  rows.forEach((row,index) => context.fillText(row,x,top+leading*(index+.5),maxWidth));
  context.restore();
  return {x,top:top-padding,width:width+2*padding,height:leading*rows.length+2*padding};
}

el('creation-edit-lines').addEventListener('click', async () => {
  const session = creation;
  const fields = creationReview.elements;
  const item = session?.assets.find(candidate => candidate.id === fields.asset.value);
  if (session?.working || item?.type !== 'image/jpeg' || !fields.adOverlay.checked) return;
  try {
    const image = await loadLineEditorImage(item);
    if (creation !== session || fields.asset.value !== item.id) return;
    session.lineLayout ??= {brand:{x:50,y:67,size:3},benefit:{x:50,y:78,size:5},cta:{x:50,y:90,size:3}};
    updateAdOverlayFields();
    const canvas = el('creation-line-canvas');
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    const context = canvas.getContext('2d');
    const surface = el('creation-line-targets');
    const picker = el('creation-line-select');
    const text = el('creation-line-text');
    const ranges = ['x','y','size','angle'].map(key => [key,el('creation-line-'+key)]);
    const active = () => session.lineLayout[picker.value];
    const field = () => fields[adTextLayers.find(([key]) => key === picker.value)[1]];
    const targets = [];
    const refresh = !lineEditor.hidden;
    const handles = document.createElement('div');
    handles.className = 'ad-line-handles';
    const inline = document.createElement('textarea');
    inline.className = 'ad-line-inline-edit';
    inline.rows = 2;
    inline.hidden = true;
    let editing;

    function finishInlineEdit(commit, restoreFocus = false) {
      if (!editing) return;
      const {name,button} = editing;
      editing = undefined;
      if (commit && inline.value.trim()) fields[name].value = inline.value.trim();
      inline.hidden = true;
      handles.hidden = false;
      select();
      if (restoreFocus) button.focus();
    }

    function startInlineEdit(key, name, button) {
      finishInlineEdit(true);
      picker.value = key;
      editing = {key,name,button};
      inline.value = fields[name].value;
      inline.maxLength = fields[name].maxLength;
      inline.setAttribute('aria-label','Edit ' + picker.selectedOptions[0].textContent.toLowerCase() + ' on image');
      inline.style.left = Math.max(30,Math.min(70,active().x)) + '%';
      inline.style.top = Math.max(12,Math.min(88,active().y)) + '%';
      inline.hidden = false;
      handles.hidden = true;
      select();
      inline.focus();
      inline.select();
    }

    inline.onblur = () => finishInlineEdit(true);
    inline.onkeydown = event => {
      if (event.isComposing || !['Enter','Escape'].includes(event.key)) return;
      event.preventDefault();
      if (event.key === 'Escape' || inline.value.trim()) finishInlineEdit(event.key === 'Enter',true);
      else inline.focus();
    };


    function positionTarget(target, box, line) {
      target.style.left = line.x + '%';
      target.style.top = 100 * box.top / canvas.height + '%';
      target.style.width = 100 * box.width / canvas.width + '%';
      target.style.height = 100 * box.height / canvas.height + '%';
      target.style.setProperty('--ad-line-angle',(line.angle ?? 0) + 'deg');
    }

    function addHandle(key, label, icon) {
      const handle = document.createElement('button');
      handle.type = 'button';
      handle.className = 'ad-line-handle ad-line-handle-' + key;
      handle.setAttribute('aria-label',label);
      handle.textContent = icon;
      let gesture;
      const measure = (event, cx, cy) => key === 'size'
        ? Math.hypot(event.clientX-cx,event.clientY-cy)
        : Math.atan2(event.clientY-cy,event.clientX-cx) * 180 / Math.PI;
      const update = (line, value) => {
        line[key] = key === 'size' ? Math.max(2,Math.min(10,Math.round(value*2)/2))
          : ((Math.round(value)+180)%360+360)%360-180;
        select();
      };
      handle.onpointerdown = event => {
        if (event.button !== 0) return;
        const bounds = handles.getBoundingClientRect();
        const cx = bounds.left+bounds.width/2;
        const cy = bounds.top+bounds.height/2;
        const line = active();
        gesture = {cx,cy,line,start:measure(event,cx,cy),value:line[key] ?? 0};
        handle.setPointerCapture(event.pointerId);
      };
      handle.onpointermove = event => {
        if (!gesture || !handle.hasPointerCapture(event.pointerId)) return;
        const {cx,cy,line,start,value} = gesture;
        const current = measure(event,cx,cy);
        update(line,key === 'size' ? value*current/Math.max(1,start) : value+current-start);
      };
      handle.onlostpointercapture = () => { gesture = undefined; };
      handle.onkeydown = event => {
        const direction = ({ArrowUp:1,ArrowRight:1,ArrowDown:-1,ArrowLeft:-1})[event.key];
        if (!direction) return;
        event.preventDefault();
        const line = active();
        update(line,(line[key] ?? 0) + direction*(key === 'size' ? .5 : 1));
      };
      handles.append(handle);
    }

    function paint() {
      context.drawImage(image,0,0);
      for (const [key,name,button] of targets) {
        const line = session.lineLayout[key];
        context.save();
        if (editing?.key === key) context.globalAlpha = 0;
        const box = drawAdTextLine(context,canvas,fields[name].value,line,fields);
        context.restore();
        positionTarget(button,box,line);
        const selected = key === picker.value;
        button.setAttribute('aria-pressed',String(selected));
        if (selected) positionTarget(handles,box,line);
      }
    }
    function select() {
      text.value = field().value;
      text.maxLength = field().maxLength;
      for (const [key,range] of ranges) range.value = active()[key] ?? 0;
      repaint();
    }
    function repaint() {
      const angle = active().angle ?? 0;
      el('creation-line-angle-value').value = angle + '°';
      el('creation-line-angle').setAttribute('aria-valuetext',angle + (Math.abs(angle) === 1 ? ' degree' : ' degrees'));
      paint();
    }
    surface.replaceChildren();
    for (const [key,name] of adTextLayers) {
      const button = document.createElement('button');
      button.type = 'button';
      button.setAttribute('aria-label','Select or drag '+picker.querySelector('option[value='+key+']').textContent);
      button.onclick = () => { picker.value = key; select(); };
      button.ondblclick = () => startInlineEdit(key,name,button);
      button.onkeydown = event => {
        if (event.key !== 'F2') return;
        event.preventDefault();
        startInlineEdit(key,name,button);
      };
      button.setAttribute('aria-keyshortcuts','F2');
      let dragOrigin;
      button.onpointerdown = event => {
        if (event.button !== 0) return;
        picker.value = key;
        select();
        dragOrigin = {clientX:event.clientX,clientY:event.clientY,x:active().x,y:active().y};
        button.setPointerCapture(event.pointerId);
      };
      button.onpointermove = event => {
        if (!dragOrigin || !button.hasPointerCapture(event.pointerId)) return;
        const bounds = surface.getBoundingClientRect();
        active().x = Math.round(Math.max(10,Math.min(90,dragOrigin.x+100*(event.clientX-dragOrigin.clientX)/bounds.width)));
        active().y = Math.round(Math.max(5,Math.min(95,dragOrigin.y+100*(event.clientY-dragOrigin.clientY)/bounds.height)));
        select();
      };
      surface.append(button);
      targets.push([key,name,button]);
    }
    addHandle('size','Resize selected text. Drag or use arrow keys.','⤡');
    addHandle('angle','Rotate selected text. Drag or use arrow keys.','↻');
    surface.append(handles,inline);
    picker.onchange = select;
    text.oninput = () => { field().value = text.value; paint(); };
    for (const [key,range] of ranges) range.oninput = () => { active()[key] = Number(range.value); repaint(); };
    lineEditor.hidden = false;
    select();
    if (!refresh) lineEditor.scrollIntoView({block:'nearest'});
  } catch {
    el('creation-review-status').textContent = 'Could not load the original image for text editing.';
  }
});

creationReview.addEventListener('input', event => {
  if (lineEditor.contains(event.target)) return;
  if (!lineEditor.hidden) {
    if (['asset','adOverlay'].includes(event.target.name)) lineEditor.hidden = true;
    else if (event.target.name.startsWith('overlay')) el('creation-edit-lines').click();
  }
  clearInlineAdPreview();
});

creationReview.addEventListener('change', clearInlineAdPreview);
async function previewCreationAd(overlayOnly) {
  const session = creation;
  if (!session || session.working) return;
  const fields = creationReview.elements;
  if (overlayOnly && !fields.adOverlay.checked) return;
  if (!overlayOnly && !fields.postLink.reportValidity()) return;
  clearInlineAdPreview();
  const status = el(overlayOnly ? 'creation-overlay-preview-status' : 'creation-review-status');
  status.hidden = false;
  const item = session.assets.find(candidate => candidate.id === fields.asset.value);
  if (!item) {
    status.textContent = 'Choose a concept to preview.';
    return;
  }
  setCreationWorking(true);
  status.textContent = 'Preparing your preview…';
  try {
    const rendered = await prepareCreationAdOverlay(session,item);
    if (creation !== session) return;
    creationOverlayPreviewUrl = rendered ? URL.createObjectURL(rendered.file) : undefined;
    const media = document.createElement(item.type === 'video/mp4' ? 'video' : 'img');
    media.src = creationOverlayPreviewUrl || '/api/media/' + encodeURIComponent(item.id);
    media.alt = 'Selected ad preview';
    if (item.type === 'video/mp4') {
      media.controls = true;
      media.playsInline = true;
    }
    if (!overlayOnly) lineEditor.hidden = true;
    el('creation-inline-preview-media').replaceChildren(media);
    const caption = el('creation-inline-preview-caption');
    caption.hidden = overlayOnly;
    caption.textContent = overlayOnly ? '' : creationCaption(fields.caption.value,fields.postLink.value.trim());
    const preview = el('creation-inline-preview');
    preview.setAttribute('aria-label',overlayOnly ? 'On-screen text preview' : 'Post preview');
    el(overlayOnly ? 'creation-overlay-preview-slot' : 'creation-post-preview-slot').append(preview);
    preview.hidden = false;
    preview.scrollIntoView({block:'nearest'});
    status.textContent = '';
    if (overlayOnly) status.hidden = true;
  } catch (error) {
    status.textContent = error.message;
  } finally {
    if (creation === session) setCreationWorking(false);
  }
}

el('creation-preview-post').addEventListener('click', () => void previewCreationAd(false));
el('creation-preview-overlay').addEventListener('click', () => void previewCreationAd(true));

creationReview.addEventListener('submit', async event => {
  event.preventDefault();
  const session = creation;
  if (session.working) return;
  const { title, caption, postLink, asset } = Object.fromEntries(new FormData(creationReview));
  const status = el('creation-review-status');
  status.textContent = '';
  const item = session.assets.find(candidate => candidate.id === asset);
  if (!item || !title?.trim() || !caption?.trim()) {
    status.textContent = 'Choose a concept and enter a title and caption.';
    return;
  }
  const openPreview = event.submitter?.value === 'continue';
  const draftVersion = version;
  const drafts = originalDrafts();
  const channels = session.destinations.filter(destination => destination !== creationStoryDestination);
  const includeStory = session.destinations.includes(creationStoryDestination);
  const companionStory = includeStory && channels.includes('instagram');
  const requestedPosts = [
    ...(channels.length ? [{ channels, format: session.type === 'video' ? 'reel' : 'graphic' }] : []),
    ...(includeStory ? [{ channels:['instagram'], format:'story' }] : [])
  ];
  const existingPositions = (session.savedDraftIds ?? []).map(id => drafts.findIndex(draft => draft[8] === id));
  if (existingPositions.some(position => position < 0 || publishedPlatforms(position).length || isScheduled(position))) {
    status.textContent = 'This draft changed after review. Reopen it from the Content Library.';
    return;
  }
  if (existingPositions.length && (existingPositions.length !== requestedPosts.length ||
      existingPositions.some((position,i) => drafts[position][6] !== requestedPosts[i].format ||
        JSON.stringify(postChannels(position)) !== JSON.stringify(requestedPosts[i].channels)))) {
    status.textContent = 'The destinations for this saved draft changed. Restore the original destinations or start a new post.';
    return;
  }
  const index = existingPositions[0] ?? drafts.length;
  const updatedDrafts = [...drafts];
  const savedDraftIds = [];
  const destinations = { ...campaign.destinations };
  const media = { ...campaign.media };
  const draftBriefs = { ...campaign.draftBriefs };
  const instagramStories = { ...campaign.instagramStories };
  const adOverlays = Object.fromEntries(drafts.flatMap(draft => {
    const id = draft[8];
    return id && campaign.adOverlays?.[id] ? [[id,campaign.adOverlays[id]]] : [];
  }));
  const source = campaign.source ?? (profile ? { kind:'business', source:profile.website, links:{ website:profile.ctaUrl } }
    : { source:'https://www.embellishedstudios.com/', links:studioLinks, checkedAt:null });
  let finalAsset = asset;
  let savedOverlay;
  function addDraft(draftChannels, format, draftTitle) {
    const position = existingPositions[savedDraftIds.length] ?? updatedDrafts.length;
    const id = drafts[position]?.[8] ?? crypto.randomUUID();
    savedDraftIds.push(id);
    updatedDrafts[position] = [1,draftChannels[0],draftTitle,creationCaption(caption,postLink.trim()),'',profile ? 'website' : 'tattoo',format,'manual',id];
    destinations[position] = draftChannels;
    media[position] = { format:session.type === 'video' ? 'reel' : 'photo', ids:[finalAsset], approved:true };
    draftBriefs[position] = (session.brief ?? '').slice(0,1200);
    if (savedOverlay) adOverlays[id] = savedOverlay;
    else delete adOverlays[id];
    return id;
  }
  if (drafts.length - existingPositions.length + requestedPosts.length > maxCampaignDrafts) {
    status.textContent = 'Your campaign is full. Free up draft space to save this post, or use Preview post to review it now.';
    return;
  }
  setCreationWorking(true);
  try {
    if (creationReview.elements.adOverlay.checked) status.textContent = 'Preparing your ad for publishing options…';
    const rendered = await prepareCreationAdOverlay(session,item);
    if (rendered) {
      if (!rendered.item) ({ item: rendered.item } = await uploadLibraryFile(rendered.file));
      finalAsset = rendered.item.id;
      savedOverlay = { sourceId:asset, outputId:finalAsset, ...rendered.overlay, postLink:postLink.trim() };
    }
    if (version !== draftVersion) {
      status.textContent = 'The campaign changed while preparing the ad. Try again to save against the latest draft list.';
      return;
    }
    if (channels.length) addDraft(channels,session.type === 'video' ? 'reel' : 'graphic',title.trim());
    if (includeStory) {
      const storyId = addDraft(['instagram'],'story',channels.length ? ('Story: ' + title.trim()).slice(0,150) : title.trim());
      if (companionStory) instagramStories[index] = storyId;
    }
    const saved = await updateCampaign({
      source, drafts:updatedDrafts, destinations, media, draftBriefs, instagramStories, adOverlays
    });
    if (!saved) {
      status.textContent = 'Could not save the post. Your media is still in the library. Try again.';
      return;
    }
    session.savedDraftIds = savedDraftIds;
    if (openPreview) creationReturn = { session, draftIds:savedDraftIds };
    closeCreation();
    document.querySelector('[data-view="library"]').click();
    if (openPreview) preview(index, true);
    else announce('Draft saved.');
  } catch (error) {
    status.textContent = error.message;
  } finally {
    if (creation === session) setCreationWorking(false);
  }
});

updateControls();
initializeWorkspace();
