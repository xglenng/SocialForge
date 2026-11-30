import { campaignMediaIndices } from './web/campaign-refresh.js';
import { createHash, randomUUID } from 'node:crypto';
import { creditCosts, readJson, respond } from './campaign-store.mjs';

const validJobId = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;
const validDraftKey = /^[a-f0-9]{64}$/;
const maxJpegBytes = 8 * 1024 * 1024;
const directions = ['a close-up with a strong focal point', 'a wide scene with a clear visual story',
  'a layered editorial composition', 'a minimal composition with intentional negative space'];
const slideIdeas = [
  'Introduce the subject with a clear hook and a strong focal point.',
  'Illustrate the central idea with a distinct close-up or example.',
  'Show a practical outcome or useful benefit.',
  'Finish with an uncluttered visual that can accompany the call to action.'
];

function promptFor({ brief, title, copy, details, profile, count, index, direction, channel = 'instagram' }) {
  const brand = profile ? [profile.name, profile.offer, profile.audience, profile.voice].filter(Boolean).join(' | ')
    : 'Embellished Studios, a tattoo and piercing studio in St. George, Utah.';
  return [
    'Create one original portrait-oriented marketing image for the ' + channel + ' draft.',
    'Use the creative brief and business context below. Avoid fake product screenshots, customer likenesses, testimonials, pricing, and fabricated logos.',
    'Keep the composition legible at phone size. Avoid text and watermarks unless the creative brief explicitly asks for short display text.',
    'Business, offer, audience, and voice: ' + brand,
    profile?.themes ? 'Recurring brand topics for inspiration (use only when relevant to this draft): ' + profile.themes : '',
    'Draft headline: ' + title,
    'Draft caption for context (do not print it): ' + copy,
    details ? 'Storyboard for context (do not print it): ' + details : '',
    'Make the main subject, setting, and composition specific to this draft. Keep recurring brand elements and avoid generic brand imagery that could fit any post.',
    'When consistent with the brief, compose this image as ' + direction + '.',
    'Creative brief: ' + (brief || 'Create an editorial illustration that supports the caption.'),
    count > 1 ? 'This is slide ' + (index + 1) + ' of ' + count +
      ' in a set. Use a consistent editorial illustration style, charcoal ink, warm cream, and restrained emerald accents unless the brief specifies another palette. ' +
      slideIdeas[index] + ' Return a single standalone slide, never a grid of slides.' : ''
  ].filter(Boolean).join('\n');
}

async function generateImage(apiKey, workspace, prompt) {
  const response = await fetch('https://api.openai.com/v1/images/generations', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + apiKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: 'gpt-image-2.6-flare', prompt, n: 1, size: '1024x1280', quality: 'medium',
      output_format: 'jpeg', output_compression: 85,
      safety_identifier: createHash('sha256').update('socialforge:' + workspace).digest('hex')
    }),
    redirect: 'error', signal: AbortSignal.timeout(150000)
  });
  if (response.status === 401 || response.status === 403 || response.status === 404) {
    throw new Error('Image generation is unavailable for the configured OpenAI project. Check its model access and organization verification.');
  }
  if (response.status === 429) throw new Error('OpenAI could not start another image right now. Check the project limits or try again.');
  if (response.status === 400) {
    throw new Error('OpenAI could not use this image request. Try a simpler creative brief.');
  }
  if (!response.ok) throw new Error('OpenAI did not finish generating this image.');
  const { data } = await response.json();
  const encoded = data?.[0]?.b64_json;
  if (typeof encoded !== 'string' || encoded.length > Math.ceil(maxJpegBytes * 4 / 3) + 4) {
    throw new Error('The generated image is missing or exceeds the media size limit.');
  }
  const bytes = Buffer.from(encoded, 'base64');
  if (bytes.length > maxJpegBytes || bytes.length < 4 || bytes[0] !== 255 || bytes[1] !== 216 || bytes[2] !== 255) {
    throw new Error('OpenAI did not return a usable JPEG.');
  }
  return bytes;
}

async function runJob(store, apiKey, workspace, job, input) {
  try {
    for (let index = 0; index < job.total; index++) {
      const directionIndex = (parseInt(job.id.slice(0, 4), 16) + index) % directions.length;
      const prompt = promptFor({ ...input, count: job.total, index, direction: directions[directionIndex] });
      const name = 'AI · ' + input.title.slice(0, 70) + (job.total > 1 ? ' · Slide ' + (index + 1) : '') + '.jpg';
      const save = async instruction => {
        const bytes = await generateImage(apiKey, workspace, instruction);
        return store.saveGeneratedImage(workspace, job.id, randomUUID(), { name, type: 'image/jpeg', bytes });
      };
      let result = await save(prompt);
      if (result === 'duplicate') {
        result = await save(prompt + '\nUse a different camera angle, focal point, and arrangement. The previous output duplicated an existing image.');
      }
      if (result === 'duplicate') throw new Error('The generated image duplicated an existing image. Try a more specific creative prompt.');
      if (result !== 'saved') {
        throw new Error('The workspace media limit was reached or this job expired. Images already saved are still in the library.');
      }
    }
    await store.finishImageJob(workspace, job.id, null);
  } catch (error) {
    const message = error.name === 'TimeoutError'
      ? 'Image generation timed out. Images already saved are still in the library.'
      : error instanceof Error && /^(Image generation|OpenAI|The generated|The workspace)/.test(error.message)
        ? error.message : 'Could not finish image generation. Images already saved are still in the library.';
    await store.finishImageJob(workspace, job.id, message);
  }
}

export async function prepareCampaignMedia(store, apiKey, workspace, campaign, profile) {
  const { id } = campaign.mediaPreparation;
  for (const index of campaignMediaIndices(campaign)) {
    const draft = campaign.drafts[index];
    const { campaign: current } = await store.readCampaign(workspace);
    if (current?.mediaPreparation?.id !== id || current.mediaPreparation.status !== 'running') return;
    if (current.mediaPreparation.fulfilled?.includes(index) || current.media?.[index] || current.approved?.includes(index) || draft[6] === 'story' || ['testimonial','manual'].includes(draft[7])) {
      await store.commitSuggestedMedia(workspace, id, index, null);
      continue;
    }
    const [, channel, originalTitle, originalCopy, originalDetails] = draft;
    const [title, copy, details] = current.edits?.[index] ?? [originalTitle, originalCopy, originalDetails];
    const prompt = promptFor({
      title: title.slice(0, 150), copy: copy.slice(0, 1500), details: details.slice(0, 1500),
      brief: (channel === 'video' || channel === 'tiktok' || (channel === 'instagram' && (!draft[6] || draft[6] === 'reel'))) ? 'Create a still concept image that can be used as a cover or replaced with final media.' : '',
      profile, count: 1, index: 0, direction: directions[index % directions.length], channel
    });
    const reservation = await store.reserveGeneration(workspace, creditCosts.image);
    if (!reservation) {
      await store.commitSuggestedMedia(workspace, id, index, null, true);
      return;
    }
    const save = async instruction => {
      const bytes = await generateImage(apiKey, workspace, instruction);
      return store.commitSuggestedMedia(workspace, id, index, {
        bytes, name: 'AI · ' + title.slice(0, 70) + '.jpg', type: 'image/jpeg'
      }, false, reservation);
    };
    let result;
    try {
      result = await save(prompt);
      if (result === 'duplicate') result = await save(prompt + '\nChange the subject framing and layout to make this image distinct.');
    } catch (error) {
      const stop = /unavailable for the configured OpenAI project|Check the project limits/.test(error.message);
      result = await store.commitSuggestedMedia(workspace, id, index, null, stop);
    } finally {
      if (result !== 'saved') await store.settleGeneration(workspace, reservation, 0);
    }
    if (result === 'duplicate') result = await store.commitSuggestedMedia(workspace, id, index, null);
    if (result === 'stopped') return;
  }
}

export async function handleImageGeneration(request, response, url, workspace, store, apiKey, profile) {
  if (!store) return respond(response, 503, { error: 'Image generation requires shared workspace storage.' });
  const id = url.pathname.split('/')[3];
  if (id && !validJobId.test(id)) return respond(response, 404, { error: 'Generation job not found.' });
  const draftKey = url.searchParams.get('draft');
  if (!validDraftKey.test(draftKey ?? '')) return respond(response, 400, { error: 'Open a draft to generate or view its images.' });
  if (request.method === 'GET') {
    const job = await store.readImageJob(workspace, draftKey, id);
    if (id && !job) return respond(response, 404, { error: 'Generation job not found.' });
    return respond(response, 200, { enabled: Boolean(apiKey), job });
  }
  if (request.headers.origin !== url.origin) return respond(response, 403, { error: 'Open SocialForge to generate images.' });
  if (request.method !== 'POST' || id) return respond(response, 405, { error: 'Method not allowed.' });
  if (!apiKey) return respond(response, 503, { error: 'OpenAI is not configured for this app.' });

  let input;
  try { input = await readJson(request); } catch { return respond(response, 400, { error: 'Invalid image request.' }); }
  const { requestId, count, brief, title, copy, details = '', channel = 'instagram' } = input ?? {};
  if (typeof requestId !== 'string' || !validJobId.test(requestId) || ![1, 2, 3, 4].includes(count) ||
      typeof title !== 'string' || !title.trim() || title.length > 150 ||
      typeof brief !== 'string' || brief.length > 1200 || typeof copy !== 'string' || copy.length > 1500 || typeof details !== 'string' || details.length > 1500) {
    return respond(response, 400, { error: 'Choose one image or up to four carousel slides and enter a short brief.' });
  }

  const { job, started, blocked, quotaReached } = await store.startImageJob(workspace, draftKey, requestId, count);
  if (quotaReached) return respond(response, 429, { error: 'You don’t have enough credits for these images.' });
  if (blocked) return respond(response, 409, { error: 'Another draft is generating images. Try again when it finishes.' });
  if (!job) return respond(response, 409, { error: 'Make room in the Media Library before generating more images.' });
  if (started) {
    void runJob(store, apiKey, workspace, job, { title, brief: brief.trim(), copy, details, profile, channel: ['instagram','facebook','tiktok','email','video'].includes(channel) ? channel : 'instagram' }).catch(() => {
      console.error('Image generation status could not be saved.');
    });
  }
  return respond(response, 202, { job });
}
