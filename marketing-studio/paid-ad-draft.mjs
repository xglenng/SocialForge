import { readJson, respond } from './campaign-store.mjs';

export const paidAdPath = '/api/paid-ad-draft';
const placements = new Set(['facebook-feed', 'facebook-stories', 'instagram-feed', 'instagram-stories']);
const countries = new Set(['US', 'CA', 'GB', 'AU', 'NZ']);

export function validatePaidAdDraft(input) {
  const { name, country, ageMin, ageMax, dailyBudgetCents, mediaId } = input ?? {};
  const selected = input?.placements;
  const caption = typeof input?.caption === 'string' ? input.caption.trim() : '';
  let destination;
  try { destination = new URL(input?.destination); } catch { return null; }
  if (destination.protocol !== 'https:' || destination.username || destination.password || destination.href.length > 2048 ||
      typeof name !== 'string' || !name.trim() || name.length > 100 || !caption || caption.length > 2200 ||
      !countries.has(country) || !Number.isInteger(ageMin) || !Number.isInteger(ageMax) ||
      ageMin < 18 || ageMax > 65 || ageMax < ageMin ||
      !Number.isSafeInteger(dailyBudgetCents) || dailyBudgetCents < 100 || dailyBudgetCents > 1000000 ||
      !Array.isArray(selected) || !selected.length || new Set(selected).size !== selected.length ||
      selected.some(item => !placements.has(item)) ||
      typeof mediaId !== 'string' || !/^[0-9a-f-]{36}$/i.test(mediaId)) return null;
  return {
    name: name.trim(), country, ageMin, ageMax, dailyBudgetCents, placements: selected, mediaId,
    caption, destination: destination.href, objective: 'Website traffic', currency: 'USD', status: 'preview'
  };
}

export async function handlePaidAdDraft(request, response, url, workspace, store) {
  if (!store) return respond(response, 503, { error: 'Paid ad previews require workspace storage.' });
  if (request.method === 'GET') {
    return respond(response, 200, { draft: await store.readPaidAdDraft(workspace) ?? null });
  }
  if (request.method !== 'PUT') return respond(response, 405, { error: 'Method not allowed.' });
  if (request.headers.origin !== url.origin) return respond(response, 403, { error: 'Open SocialForge to save an ad preview.' });
  let input;
  try { input = await readJson(request); } catch { return respond(response, 400, { error: 'Could not read the campaign settings.' }); }
  const draft = validatePaidAdDraft(input);
  if (!draft) return respond(response, 422, { error: 'Check the audience, daily budget, placements, and ad creative.' });
  const assets = await store.listMedia(workspace);
  if (!assets.some(item => item.id === draft.mediaId && ['image/jpeg', 'video/mp4'].includes(item.type))) {
    return respond(response, 422, { error: 'Select an image or video from this workspace.' });
  }
  await store.savePaidAdDraft(workspace, draft);
  return respond(response, 200, { draft });
}
