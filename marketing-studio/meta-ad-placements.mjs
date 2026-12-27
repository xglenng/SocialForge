const manualPlacements = {
  facebook: { feed: 'facebook-feed', story: 'facebook-stories', facebook_reels: 'facebook-reels' },
  instagram: { stream: 'instagram-feed', story: 'instagram-stories', reels: 'instagram-reels' }
};
export const placementOptions = new Set(Object.values(manualPlacements).flatMap(group => Object.values(group)));
export function readPlacements(targeting) {
  const platforms = targeting?.publisher_platforms;
  if (!Array.isArray(platforms) || !platforms.length) return null;
  const placements = [];
  for (const platform of platforms) {
    if (!Object.hasOwn(manualPlacements, platform)) return null;
    const positions = targeting[platform + '_positions'];
    const group = manualPlacements[platform];
    if (!Array.isArray(positions) || !positions.length || positions.some(position => !Object.hasOwn(group, position))) {
      return null;
    }
    placements.push(...positions.map(position => group[position]));
  }
  return placements;
}

export function updatePlacements(targeting, placements) {
  targeting.publisher_platforms = [];
  for (const [platform, options] of Object.entries(manualPlacements)) {
    const field = platform + '_positions';
    const selected = Object.keys(options).filter(position => placements.includes(options[position]));
    delete targeting[field];
    if (!selected.length) continue;
    targeting.publisher_platforms.push(platform);
    targeting[field] = selected;
  }
}
