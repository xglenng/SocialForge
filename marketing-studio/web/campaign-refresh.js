export const reelDurations = [15, 20, 30, 45];
export const reelCreditCost = (seconds, imageCost = 5) => Math.ceil(seconds * imageCost / 5);

export const campaignPeriods = { week: { drafts: 5, credits: 25 }, month: { drafts: 20, credits: 100 } };
export const campaignReel = { seconds: 10, credits: 130 };
export function campaignFormat(slot, platforms) {
  const format = ['reel', 'graphic', 'carousel', 'reel', 'graphic'][slot % 5];
  return compatibleChannels(platforms, format).length < platforms.length ? 'reel' : format;
}
export function campaignReelCount(drafts, platforms) {
  return Array.from({length:drafts}, (_,slot) => campaignFormat(slot, platforms))
    .filter(format => format === 'reel').length;
}
export const campaignPeriod = key => Object.hasOwn(campaignPeriods, key) ? campaignPeriods[key] : null;
export const campaignMediaIndices = ({ mediaPreparation }) => mediaPreparation.indices ??
  Array.from({ length: mediaPreparation.total }, (_, index) => index);

export const maxCampaignDrafts = 200;
export const draftSlot = ([day, channel, , , , , format, , id]) =>
  id ? 'manual:' + id : [day, channel, format ?? (channel === 'instagram' ? 'reel' : '')].join(':');

export const creatorScheduleKey = draft => draft[8] ?? draftSlot(draft);

export const canBundle = draft => draft?.[1] === 'facebook' ||
  (draft?.[1] === 'instagram' && draft[6] !== 'story');

const formatsByChannel = {
  instagram: ['graphic', 'reel', 'carousel', 'story'],
  facebook: ['graphic', 'reel'],
  tiktok: ['graphic', 'reel', 'carousel']
};

export function compatibleChannels(channels, format) {
  return channels.filter(channel => formatsByChannel[channel]?.includes(format));
}

export function destinationsFor(campaign, draft, index) {
  if (campaign.destinations?.[index]) return campaign.destinations[index];
  if (campaign.bundles?.[index]) return ['instagram', 'facebook'];
  return [draft[1]];
}

export function removeCampaignDrafts(campaign, drafts, removed) {
  const positions = new Map();
  const kept = drafts.filter((draft,index) => {
    if (removed.has(index)) return false;
    positions.set(index,positions.size);
    return true;
  });
  const ids = new Set(kept.map(draft => draft[8]).filter(Boolean));
  const next = {drafts:kept};
  for (const key of ['approved','scheduled','calendarHidden','dashboardHidden']) {
    next[key] = (campaign[key] ?? []).filter(index => positions.has(index)).map(index => positions.get(index));
  }
  for (const key of ['edits','planDates','media','bundles','destinations','immediate','instagramStories','draftBriefs']) {
    next[key] = Object.fromEntries(Object.entries(campaign[key] ?? {}).flatMap(([index,value]) =>
      positions.has(Number(index)) && (key !== 'instagramStories' || ids.has(value))
        ? [[positions.get(Number(index)),value]] : []));
  }
  next.adOverlays = Object.fromEntries(Object.entries(campaign.adOverlays ?? {}).filter(([id]) => ids.has(id)));
  return {changes:next,positions};
}

export function preserveApprovedPosts(previous, previousDrafts, next) {
  if (!previous || !previousDrafts?.length) return next;

  const protectedDrafts = previousDrafts.map((draft, index) => ({ draft, index }))
    .filter(({ draft, index }) => draft[8] || previous.approved?.includes(index) || previous.media?.[index]?.approved || previous.bundles?.[index] || previous.immediate?.[index]);
  if (!protectedDrafts.length) return next;

  const bySlot = new Map(protectedDrafts.map(entry => [draftSlot(entry.draft), entry]));
  const refreshed = next.drafts.filter(draft => !bySlot.has(draftSlot(draft))).slice(0, maxCampaignDrafts - bySlot.size);
  const drafts = [...refreshed, ...protectedDrafts.map(({ draft }) => draft)].sort((a, b) => a[0] - b[0]);
  const scheduled = new Set();
  const scheduledSlots = new Set(previous.scheduled.map(index => previousDrafts[index] && draftSlot(previousDrafts[index])));
  const dates = new Map(previousDrafts.map((draft, index) => [draftSlot(draft), previous.planDates?.[index]]));
  const incoming = new Map(next.drafts.map((draft, index) => [draftSlot(draft), index]));
  const nextScheduled = new Set(next.scheduled);
  const result = { ...next, drafts, approved: [], edits: {}, planDates: {}, media: {}, bundles: {}, destinations: {}, immediate: {}, instagramStories: {}, draftBriefs: {}, calendarHidden: [], dashboardHidden: [] };
  const links = { ...next.source.links };
  drafts.forEach((draft, index) => {
    const destination = draft[5];
    const slot = draftSlot(draft);
    const entry = bySlot.get(slot);
    if (!entry) {
      const newIndex = incoming.get(slot);
      if (nextScheduled.has(newIndex)) scheduled.add(index);
      if (next.planDates?.[newIndex]) result.planDates[index] = next.planDates[newIndex];
      if (next.destinations?.[newIndex]) result.destinations[index] = next.destinations[newIndex];
      return;
    }
    if (scheduledSlots.has(slot)) scheduled.add(index);
    if (dates.get(slot)) result.planDates[index] = dates.get(slot);
    const oldIndex = entry.index;
    if (previous.calendarHidden?.includes(oldIndex)) result.calendarHidden.push(index);
    if (previous.dashboardHidden?.includes(oldIndex)) result.dashboardHidden.push(index);
    if (previous.approved?.includes(oldIndex)) result.approved.push(index);
    if (previous.edits?.[oldIndex]) result.edits[index] = previous.edits[oldIndex];
    if (previous.destinations?.[oldIndex]) result.destinations[index] = previous.destinations[oldIndex];
    if (previous.draftBriefs?.[oldIndex]) result.draftBriefs[index] = previous.draftBriefs[oldIndex];
    if (previous.instagramStories?.[oldIndex]) result.instagramStories[index] = previous.instagramStories[oldIndex];
    if (previous.immediate?.[oldIndex]) result.immediate[index] = true;
    if (previous.bundles?.[oldIndex]) result.bundles[index] = true;
    if (previous.media?.[oldIndex]) result.media[index] = previous.media[oldIndex];
    if (previous.source?.links[destination]) links[destination] = previous.source.links[destination];
  });

  result.scheduled = [...scheduled];
  if (previous.creatorSchedule) result.creatorSchedule = { ...previous.creatorSchedule };
  result.source = { ...next.source, links };
  return result;
}

export function instagramStoryParent(campaign, index) {
  const id = campaign.drafts?.[index]?.[8];
  if (!id) return null;
  const match = Object.entries(campaign.instagramStories ?? {}).find(([, storyId]) => storyId === id);
  return match ? Number(match[0]) : null;
}

export function campaignTimingGroup(campaign, index) {
  const parent = instagramStoryParent(campaign, index) ?? index;
  const story = campaign.instagramStories?.[parent];
  const companion = story ? campaign.drafts?.findIndex(draft => draft[8] === story) : -1;
  return companion >= 0 && companion !== parent ? [parent, companion] : [parent];
}

export function isImmediatePost(campaign, index) {
  const parent = instagramStoryParent(campaign, index);
  return Boolean(campaign.immediate?.[parent ?? index] || campaign.immediate?.[index]);
}

const animatedCreditsPerSecond = 13;
export function requiresVideoScreenCapture(brief) {
  return /\b(?:screen\s*(?:capture|recording|shot)|screenshot)\s+required\b/i.test(brief);
}

export const animatedReelOptions = {
  opening: { id:'animated_opening', duration:5, cost:5 * animatedCreditsPerSecond },
  full: { id:'animated_reel', duration:15, cost:15 * animatedCreditsPerSecond }
};
export const animatedReelLooks = {
  cartoon:'Original 2D cartoon animation. Bold outlines, flat shading, consistent drawn characters and prop designs. Animate body and hands within the shot.',
  realism:'Photorealistic original footage with natural lighting, believable human motion and consistent people and props.'
};

function profilePhrase(value, limit) {
  if (typeof value !== 'string') return '';
  const phrase = value.trim().replace(/\s+/g, ' ').replace(/[.!?]+$/, '');
  if (phrase.length <= limit) return phrase;
  const cut = phrase.slice(0, limit + 1).lastIndexOf(' ');
  return phrase.slice(0, cut > 0 ? cut : limit).replace(/[,:;]+$/, '');
}

export function brandedVideoDirection(brand, profile, style, options = []) {
  const name = profilePhrase(brand, 72) || 'this business';
  const offer = profilePhrase(profile?.offer, 210);
  const audience = profilePhrase(profile?.audience, 155);
  const cta = profilePhrase(profile?.cta, 48);
  const opening = {
    walkthrough:'Open on a task customers need help with.',
    reveal:'Build curiosity around a real part of the offer.',
    explainer:'Open with one question customers actually ask.',
    pov:'Start in a recognizable moment from the customer’s point of view.',
    story:'Start with the customer problem that motivated the business.',
    auto:'Open with a specific customer problem or goal.'
  }[style] || 'Open with a specific customer problem or goal.';
  const show = offer ? 'Show how ' + name + ' helps through this offer: ' + offer + '.'
    : 'Show one real product or service from ' + name + ' in use.';
  return [
    'Hook: ' + opening + (audience ? ' Speak to ' + audience + '.' : ''),
    'Show: ' + show + (options.length ? ' ' + options.join(' ') : ''),
    'Close: End on the benefit for a customer.',
    cta ? 'CTA: ' + cta + '.' : 'CTA: Invite viewers to learn more about ' + name + '.'
  ];
}

export function animatedReelStoryboard(brief, brand, profile) {
  const sections = [...brief.matchAll(/(?:^|\n|\*\*)\s*\**(on-screen hook|hook|show|close|cta)\s*:\**\s*/gi)];
  const parts = Object.fromEntries(sections.map((match, index) => [
    match[1].toLowerCase(), brief.slice(match.index + match[0].length, sections[index + 1]?.index).trim()
  ]));
  const opening = parts['on-screen hook'] || parts.hook || brief.trim().split(/\n/)[0];
  const [, show, closeDirection, cta] = brandedVideoDirection(brand, profile, 'auto');
  const middle = parts.show || show.replace(/^Show: /, '');
  const close = [parts.close || closeDirection.replace(/^Close: /, ''), parts.cta || cta].join(' ');
  return [opening || 'Open on a recognizable problem your audience faces.', middle, close].map(shot=>shot.slice(0,320));
}
