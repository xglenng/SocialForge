export const growthObjectives = ['followers', 'engagement', 'leads', 'traffic', 'trials', 'customers'];
export const growthPillars = ['customer pain points', 'product demonstrations', 'education', 'promotion'];
export const defaultMix = [40, 30, 20, 10];
export const maiaGrowthAudience = 'Tattoo artists, piercers, hairstylists, barbers, nail technicians, massage therapists, and estheticians';

export function initialGrowthSettings(workspace, profile) {
  return {
    objective: workspace === 'maia' ? 'customers' : 'leads',
    audience: workspace === 'maia' ? maiaGrowthAudience : profile?.audience ?? '',
    mix: defaultMix
  };
}

export function validateGrowthSettings(input) {
  const { objective, mix } = input ?? {};
  const audience = typeof input?.audience === 'string' ? input.audience.trim() : '';
  if (!growthObjectives.includes(objective) || !audience || audience.length > 500 ||
      !Array.isArray(mix) || mix.length !== growthPillars.length ||
      !mix.every(value => Number.isInteger(value) && value >= 0 && value <= 100) ||
      mix.reduce((total, value) => total + value, 0) !== 100) return null;
  return { objective, audience, mix };
}

export function allocateGrowthPillars(mix, count) {
  const quotas = mix.map(percent => percent * count / 100);
  const remaining = quotas.map(Math.floor);
  const remainderOrder = quotas.map((quota, index) => ({ index, fraction: quota - remaining[index] }))
    .sort((a, b) => b.fraction - a.fraction);
  const unassigned = count - remaining.reduce((sum, value) => sum + value, 0);
  for (const { index } of remainderOrder.slice(0, unassigned)) remaining[index]++;
  return Array.from({ length: count }, () => {
    const index = remaining.indexOf(Math.max(...remaining));
    remaining[index]--;
    return growthPillars[index];
  });
}
