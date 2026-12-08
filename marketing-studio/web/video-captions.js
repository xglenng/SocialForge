export function parseVideoCaptions(value, seconds) {
  if (value == null || value === '') return [];
  if (typeof value !== 'string' || value.length > 1600) throw new Error('Keep your captions under 1,600 characters.');
  const cues = [];
  for (const line of value.trim().split(/\n/)) {
    if (!line.trim()) continue;
    const match = /^\s*(\d+(?:\.\d{1,2})?)\s*-\s*(\d+(?:\.\d{1,2})?)\s*\|\s*(.{1,75})$/.exec(line.trim());
    const start = Number(match?.[1]), end = Number(match?.[2]);
    if (!match || end <= start || end > seconds || start < (cues.at(-1)?.end ?? 0) || cues.length >= 12) {
      throw new Error('Use up to 12 captions in time order, like 0-3 | Your caption. Keep each line under 76 characters and within the Reel length.');
    }
    cues.push({start,end,text:match[3]});
  }
  return cues;
}
