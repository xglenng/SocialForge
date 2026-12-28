import { readJson, respond } from './campaign-store.mjs';
import { initialGrowthSettings, validateGrowthSettings } from './growth-config.mjs';

export async function handleGrowthAgent(req, res, origin, workspace, profile, store) {
  if (!workspace) return respond(res, 401, { error: 'Sign in to SocialForge.' });
  if (!store) return respond(res, 503, { error: 'Growth settings require shared storage.' });
  if (req.method === 'GET') {
    const [saved, activity, publishing] = await Promise.all([
      store.readGrowthSettings(workspace), store.growthPublicationActivity(workspace), store.growthPublishingAttention(workspace)
    ]);
    return respond(res, 200, { settings: saved ?? initialGrowthSettings(workspace, profile), activity, publishing });
  }
  if (req.method !== 'PUT') return respond(res, 405, { error: 'Method not allowed.' });
  if (req.headers.origin !== origin) return respond(res, 403, { error: 'Open SocialForge to change the growth strategy.' });
  let settings;
  try { settings = validateGrowthSettings(await readJson(req)); } catch { /* Invalid body. */ }
  if (!settings) return respond(res, 400, { error: 'Choose a goal, enter an audience, and set a content mix totaling 100%.' });
  await store.saveGrowthSettings(workspace, settings);
  return respond(res, 200, { settings });
}
