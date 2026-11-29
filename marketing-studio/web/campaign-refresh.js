export const maxCampaignDrafts = 96;
export const draftSlot = ([day, channel, , , , , format, , id]) =>
  id ? 'manual:' + id : [day, channel, format ?? (channel === 'instagram' ? 'reel' : '')].join(':');

export const canBundle = draft => draft?.[1] === 'facebook' ||
  (draft?.[1] === 'instagram' && draft[6] !== 'story');

export function preserveApprovedPosts(previous, previousDrafts, next) {
  if (!previous || !previousDrafts?.length) return next;

  const protectedDrafts = previousDrafts.map((draft, index) => ({ draft, index }))
    .filter(({ draft, index }) => draft[8] || previous.approved?.includes(index) || previous.media?.[index]?.approved || previous.bundles?.[index]);
  if (!protectedDrafts.length) return next;

  const bySlot = new Map(protectedDrafts.map(entry => [draftSlot(entry.draft), entry]));
  const refreshed = next.drafts.filter(draft => !bySlot.has(draftSlot(draft))).slice(0, maxCampaignDrafts - bySlot.size);
  const drafts = [...refreshed, ...protectedDrafts.map(({ draft }) => draft)].sort((a, b) => a[0] - b[0]);
  const scheduled = new Set();
  const scheduledSlots = new Set(previous.scheduled.map(index => previousDrafts[index] && draftSlot(previousDrafts[index])));
  const dates = new Map(previousDrafts.map((draft, index) => [draftSlot(draft), previous.planDates?.[index]]));
  const result = { ...next, drafts, approved: [], edits: {}, planDates: {}, media: {}, bundles: {} };
  const links = { ...next.source.links };
  drafts.forEach((draft, index) => {
    const destination = draft[5];
    const slot = draftSlot(draft);
    if (scheduledSlots.has(slot)) scheduled.add(index);
    if (dates.get(slot)) result.planDates[index] = dates.get(slot);
    const entry = bySlot.get(slot);
    if (!entry) return;
    const oldIndex = entry.index;
    if (previous.approved?.includes(oldIndex)) result.approved.push(index);
    if (previous.edits?.[oldIndex]) result.edits[index] = previous.edits[oldIndex];
    if (previous.bundles?.[oldIndex]) result.bundles[index] = true;
    if (previous.media?.[oldIndex]) result.media[index] = previous.media[oldIndex];
    if (previous.source?.links[destination]) links[destination] = previous.source.links[destination];
  });

  result.scheduled = [...scheduled];
  result.source = { ...next.source, links };
  return result;
}
