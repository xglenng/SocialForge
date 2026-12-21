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

export function animatedStoryPlan(brand, profile, brief = '') {
  const name = String(profile?.name || brand || '').trim();
  const audience = String(profile?.audience || '').trim();
  const offer = String(profile?.offer || '').trim();
  const cta = String(profile?.cta || '').trim();
  const maia = /\bmaia\b/i.test(name) && /booking|booking[s]?|appointment|schedule/i.test(offer);
  const character = maia
    ? 'Original 3D cartoon appointment-based studio owner: expressive face, charcoal work apron, short wavy hair, same wardrobe, studio and proportions throughout. New fictional client.'
    : 'Original 3D cartoon business owner appropriate for ' + (audience || 'the saved audience') + '. Keep face, wardrobe, proportions and setting consistent throughout.';
  const story = maia ? [
    [5, 'Hook', 'Busy independent studio owner concentrates on a client. Phone vibrates on the counter; the owner gives it a weary side-eye.', 'When you run your own studio, the messages never stop.', ''],
    [6, 'Escalation', 'Quick reaction cuts: owner checks an incoming message after stepping away from the client, then another buzz. Animate eyes, hands and shoulders; keep display out of frame.', 'A booking question. A reschedule. Another message.', ''],
    [6, 'Comic peak', 'After the appointment, owner wrestles with a tangled roll of paper notes, searching for a deposit reminder; exaggerated sigh and a harmless paper spill.', 'And somehow, you still need to chase deposits.', ''],
    [6, 'Solution', 'Cut to real Maia conversation and deposit workflow. Use sample client data; show the message reply and deposit request step.', 'Maia brings client conversations and deposit requests into one workflow.', 'Maia conversation and deposit request screen recording'],
    [6, 'Product proof', 'Cut to actual Maia calendar. Show available times and an example booking in the real app.', 'See the schedule and move bookings forward.', 'Maia calendar screen recording showing available times and booking'],
    [5, 'Relief', 'Back to the same owner and client. Owner sets the phone aside, relaxes, and returns to working with the client.', 'More time for your craft. Less time juggling admin.', ''],
    [3, 'Call to action', 'End on the original brand name and approved CTA, composited as crisp type on a clean background.', cta, '']
  ] : [
    [5, 'Hook', 'Open with a character from the saved audience during a recognizable task related to the offer: ' + offer, 'Every busy day has its moments.', ''],
    [6, 'Escalation', 'Two short reaction cuts showing the actual customer problem in the brief. ' + brief, 'Little interruptions can add up fast.', ''],
    [6, 'Comic peak', 'A harmless, exaggerated visual gag grows out of the same problem. Keep the character and scene continuous.', 'There has to be an easier way.', ''],
    [6, 'Solution', 'Show the actual product or service in action using a real capture. ' + offer, 'See how ' + name + ' can help.', 'Real product or service workflow recording'],
    [6, 'Product proof', 'Show one additional verified step or customer outcome from the saved offer.', 'See the next step in action.', 'Real recording of the demonstrated result'],
    [5, 'Relief', 'Return to the original character and show relief after the verified workflow.', 'Get back to what matters.', ''],
    [3, 'Call to action', 'Composite the saved brand name and CTA on a clean end card.', cta, '']
  ];
  return { name, audience, offer, cta, character, brief, shots: story.map(([duration, beat, visual, narration, footage]) =>
    ({ duration, beat, visual, narration, footage, source: footage ? "recording" : beat === "Call to action" ? "end-card" : "animation" })) };
}

export function checkAnimatedStoryPlan(plan) {
  const shots = plan.shots;
  const duration = shots.reduce((sum, shot) => sum + Number(shot.duration), 0);
  const checks = [
    { label: '35–38 second timeline', passed: duration >= 35 && duration <= 38 && shots.every(shot => Number.isInteger(shot.duration) && shot.duration >= (shot.source === 'animation' ? 3 : 1) && shot.duration <= 15) },
    { label: 'Saved brand, offer, audience and CTA', passed: Boolean(plan.name && plan.offer && plan.audience && plan.cta) },
    { label: 'Consistent original 3D character direction', passed: Boolean(plan.character.trim()) },
    { label: 'Problem, escalation, comic peak, solution, proof and resolution', passed: shots.length === 7 && shots.every(shot => shot.visual.trim()) },
    { label: 'Real product footage identified', passed: shots.filter(shot => shot.source === "recording" && shot.footage.trim()).length >= 2 },
    { label: 'Narration fits each shot', passed: shots.every(shot => shot.narration.trim() && shot.narration.trim().split(/\s+/).length <= Math.floor(shot.duration * 2.6)) },
    { label: 'Closing narration uses saved CTA', passed: Boolean(plan.cta && shots.at(-1)?.narration.trim() === plan.cta) }
  ];
  return { duration, checks, passed: checks.every(check => check.passed) };
}

export function animatedStoryEstimate(plan, assemblyCredits = 30) {
  const animationSeconds = plan.shots.filter(shot => shot.source === 'animation')
    .reduce((sum, shot) => sum + Number(shot.duration), 0);
  const recordingSeconds = plan.shots.filter(shot => shot.source === 'recording')
    .reduce((sum, shot) => sum + Number(shot.duration), 0);
  const animationCredits = animationSeconds * animatedCreditsPerSecond;
  return { animationSeconds, recordingSeconds, animationCredits, assemblyCredits,
    creditsPerSecond: animatedCreditsPerSecond, total: animationCredits + assemblyCredits };
}
