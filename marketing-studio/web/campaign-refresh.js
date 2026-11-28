export function preserveApprovedPosts(previous, previousDrafts, next) {
  if (!previous || !previousDrafts?.length) return next;

  const protectedDrafts = previousDrafts.map((draft, index) => ({ draft, index }))
    .filter(({ index }) => previous.approved?.includes(index) || previous.media?.[index]?.approved);
  if (!protectedDrafts.length) return next;

  const byDay = new Map(protectedDrafts.map(entry => [entry.draft[0], entry]));
  const refreshed = next.drafts.filter(draft => !byDay.has(draft[0])).slice(0, 12 - byDay.size);
  const drafts = [...refreshed, ...protectedDrafts.map(({ draft }) => draft)].sort((a, b) => a[0] - b[0]);
  const scheduled = new Set();
  const scheduledDays = new Set(previous.scheduled.map(index => previousDrafts[index]?.[0]));
  const dates = new Map(previousDrafts.map(([day], index) => [day, previous.planDates?.[index]]));
  const result = { ...next, drafts, approved: [], edits: {}, planDates: {}, media: {} };
  const links = { ...next.source.links };
  drafts.forEach(([day, , , , , destination], index) => {
    if (scheduledDays.has(day)) scheduled.add(index);
    if (dates.get(day)) result.planDates[index] = dates.get(day);
    const entry = byDay.get(day);
    if (!entry) return;
    const oldIndex = entry.index;
    if (previous.approved?.includes(oldIndex)) result.approved.push(index);
    if (previous.edits?.[oldIndex]) result.edits[index] = previous.edits[oldIndex];
    if (previous.media?.[oldIndex]) result.media[index] = previous.media[oldIndex];
    if (previous.source?.links[destination]) links[destination] = previous.source.links[destination];
  });

  result.scheduled = [...scheduled];
  result.source = { ...next.source, links };
  return result;
}
