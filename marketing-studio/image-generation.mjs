import { readForeplayImageReference, readSavedMetaAdImage } from './ad-reference.mjs';
import { readReferenceFrame, readReferenceRequest, recipeImageJpeg, referenceFrame } from './reels.mjs';
import { renderCampaignReel } from './video-reels.mjs';
import { campaignMediaIndices, campaignReel } from './web/campaign-refresh.js';
import { spawn } from 'node:child_process';
import ffmpeg from 'ffmpeg-static';
import { createHash, randomUUID } from 'node:crypto';
import { creditCosts, respond } from './campaign-store.mjs';

const validJobId = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;
const validDraftKey = /^[a-f0-9]{64}$/;
const maxJpegBytes = 8 * 1024 * 1024;
const directions = ['a close-up with a strong focal point', 'a wide scene with a clear visual story',
  'a layered editorial composition', 'a minimal composition with intentional negative space'];
const alternateConcepts = [
  'A clean overhead flat lay on a studio surface, with real objects as the focal point and no people.',
  'A wide environmental photograph with a candid subject, natural light, and an off-center composition.',
  'A graphic editorial collage with bold color blocking, cut-paper shapes, and a single large visual metaphor.',
  'A minimalist three-dimensional still life, with sculptural objects, soft shadows, and generous negative space.',
  'A dramatic macro photograph with tactile textures and a tightly cropped subject.',
  'An illustrated scene with hand-drawn textures and a strong diagonal composition.'
];
const brandConcepts = [
  'Show the workflow from a recognizable starting input to a tangible output, using a clear left-to-right or top-to-bottom sequence.',
  'Show a before-and-after of the same task, made distinct by the change the business enables.',
  'Make the actual deliverable the hero. Show concrete examples of what this customer receives or gets done.',
  'Show the customer using the offer at the moment it helps, with the resulting outcome visible in the same frame.'
];
const socialForgeWorkflow = 'SocialForge accepts a business website URL and generates a week of social post drafts for review. Make the progression from a website to a weekly set of distinct post drafts unmistakable in every concept: use a recognizable website card or URL field, then a clear sequence of draft post tiles arranged across a week. Keep this a simplified visual explanation unless an actual SocialForge screenshot is attached. Keep the lower edge quiet for the editable benefit and call to action.';

const slideIdeas = [
  'Introduce the subject with a clear hook and a strong focal point.',
  'Illustrate the central idea with a distinct close-up or example.',
  'Show a practical outcome or useful benefit.',
  'Finish with an uncluttered visual that can accompany the call to action.'
];

function promptFor({ brief, title, copy, details, profile, count, index, direction, alternate, variants, adAdaptation, creativeDirection, brandLogo, offerText, channel = 'instagram' }) {
  const brand = profile ? [profile.name, profile.website, profile.offer, profile.audience, profile.voice].filter(Boolean).join(' | ')
    : 'Embellished Studios, a tattoo and piercing studio in St. George, Utah.';
  return [
    'Create one original portrait-oriented marketing image for the ' + channel + ' draft.',
    'Use the creative brief and business context below. Avoid fake product screenshots, customer likenesses, testimonials, and fabricated logos. Use pricing only when explicitly provided for this brand.',
    'Keep the composition legible at phone size. Avoid text and watermarks unless the creative brief explicitly asks for short display text.',
    'Business, offer, audience, and voice: ' + brand,
    profile?.themes ? 'Recurring brand topics for inspiration (use only when relevant to this draft): ' + profile.themes : '',
    'Draft headline: ' + title,
    'Draft caption for context (do not print it): ' + copy,
    details ? 'Storyboard for context (do not print it): ' + details : '',
    'Make the main subject, setting, and composition specific to this draft. Keep recurring brand elements and avoid generic brand imagery that could fit any post.',
    variants && /^social\s*forge$/i.test(profile?.name?.trim() ?? '') ? socialForgeWorkflow : '',
    variants ? 'Identify the actual customer task, a visible action, and the resulting deliverable from the brief and business context. Show at least two of those in the image, with the offer-specific result clearly recognizable. Every concept must communicate the same offer. Use a real supplied product screenshot as the product visual when applicable. Otherwise illustrate the workflow honestly with simplified shapes or tangible outputs. Avoid using stock desk scenes, generic people using laptops, or floating social icons as the main idea.' : '',
    adAdaptation
      ? 'Follow the creative brief’s layout, visual hierarchy, text treatment, and image-versus-type balance. Use its specified brand display copy. Keep text-only designs typographic.'
      : 'When consistent with the brief, compose this image as ' + direction + '.',
    alternate && variants ? 'Vary the framing or visual treatment while keeping the offer, workflow, and visible result. Style cue only: ' + alternate : '',
    alternate && !variants ? 'This is a regeneration. Keep the message and brand voice, but treat the storyboard’s visual layout as inspiration and make a distinctly different image. Change the subject framing, composition, and visual treatment. New art direction: ' + alternate : '',
    creativeDirection ? 'Prioritize this user direction over the reference styling and generated brief. Apply the requested brand colors: ' + creativeDirection : '',
    brandLogo ? 'Use the supplied brand logo. Preserve its lettering, artwork, proportions, and colors. Use its palette where consistent with the user direction.' : '',
    offerText ? 'Display this exact offer text at phone-readable size, in the reference offer block when present: ' + JSON.stringify(offerText) : '',
    'Creative brief: ' + (brief || 'Create an editorial illustration that supports the caption.'),
    variants ? 'Create a standalone concept with this visual approach, grounded in the same offer and reference: ' + brandConcepts[index] : '',
    count > 1 && !variants ? 'This is slide ' + (index + 1) + ' of ' + count +
      ' in a set. Use a consistent editorial illustration style, charcoal ink, warm cream, and restrained emerald accents unless the brief specifies another palette. ' +
      slideIdeas[index] + ' Return a single standalone slide, never a grid of slides.' : ''
  ].filter(Boolean).join('\n');
}

export async function generateImage(apiKey, workspace, prompt, reference, brandLogo) {
  const input = {
    model:'gpt-image-2.6-flare', prompt, n:1, size:'1024x1280', quality:'medium',
    output_format:'jpeg', output_compression:85,
    safety_identifier:createHash('sha256').update('socialforge:' + workspace).digest('hex')
  };
  const headers = { Authorization:'Bearer ' + apiKey };
  let body;
  if (reference || brandLogo) {
    body = new FormData();
    for (const [key,value] of Object.entries(input)) body.set(key,String(value));
    if (reference) body.append('image[]', new Blob([reference], { type:'image/jpeg' }), 'ad-reference.jpg');
    if (brandLogo) body.append('image[]', new Blob([brandLogo], { type:'image/jpeg' }), 'brand-logo.jpg');
  } else {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(input);
  }
  const response = await fetch('https://api.openai.com/v1/images/' + ((reference || brandLogo) ? 'edits' : 'generations'), {
    method:'POST',headers,body,redirect:'error',signal:AbortSignal.timeout(150000)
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

function imageSample(bytes) {
  if (!ffmpeg) return Promise.resolve(null);
  return new Promise(resolve => {
    const decoder = spawn(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-threads', '1',
      '-f', 'mjpeg', '-i', 'pipe:0', '-vf', 'scale=16:16:flags=area', '-frames:v', '1',
      '-f', 'rawvideo', '-pix_fmt', 'rgb24', 'pipe:1'],
    { stdio:['pipe','pipe','ignore'], timeout:5000 });
    const chunks = [];
    decoder.stdout.on('data', chunk => chunks.push(chunk));
    decoder.stdin.on('error', () => {});
    decoder.on('error', () => resolve(null));
    decoder.on('close', code => {
      const data = Buffer.concat(chunks);
      resolve(code === 0 && data.length === 16 * 16 * 3 ? data : null);
    });
    decoder.stdin.end(bytes);
  });
}

function visuallySimilar(left, right) {
  if (!left || !right) return false;
  let distance = 0;
  for (let index = 0; index < left.length; index++) distance += Math.abs(left[index] - right[index]);
  return distance / left.length <= 8;
}

async function runJob(store, apiKey, workspace, draftKey, job, input) {
  try {
    const history = await store.imageGenerationHistory(workspace, draftKey);
    const samples = [];
    for (const id of history.ids) {
      const file = await store.readMedia(workspace, id);
      if (file?.type === 'image/jpeg') samples.push(await imageSample(file.bytes));
    }
    for (let index = 0; index < job.total; index++) {
      const directionIndex = (parseInt(job.id.slice(0, 4), 16) + index) % directions.length;
      const conceptIndex = Math.max(0, history.count - 1) % alternateConcepts.length;
      const prompt = alternate => promptFor({ ...input, count: job.total, index, direction: directions[directionIndex], alternate });
      const name = 'AI · ' + input.title.slice(0, 70) + (history.count ? ' · Variation ' + history.count : '') +
        (job.total > 1 ? (input.variants ? ' · Concept ' : ' · Slide ') + (index + 1) : '') + '.jpg';
      const save = async instruction => {
        if (!await store.touchImageJob(workspace, job.id)) return 'unavailable';
        const referenceDirection = input.foreplayAdaptation
          ? 'Use the reference as a composition guide. Keep the focal object, camera angle, relative framing, negative space, and placement and scale of the headline and any offer block. Make the imagery and copy original to the draft brand. Use the supplied brand offer in the source offer position. If none is supplied, use a verified benefit or CTA. Exclude source logos, wording, people, and branded interface details.\n'
          : input.variants
          ? 'Use the attached brand reference. Preserve recognizable colors, product details, and visible design. Avoid inventing product UI, claims, or branding.\n'
          : 'Use the attached image for visual inspiration. Create a new image using this brief.\n';
        const bytes = await generateImage(apiKey, workspace, input.reference ? referenceDirection + instruction : instruction, input.reference, input.brandLogo);
        const sample = await imageSample(bytes);
        if (samples.some(previous => visuallySimilar(sample, previous))) return 'duplicate';
        const result = await store.saveGeneratedImage(workspace, job.id, randomUUID(), { name, type: 'image/jpeg', bytes });
        if (result === 'saved') samples.push(sample);
        return result;
      };
      let result = await save(prompt(history.count ? alternateConcepts[conceptIndex] : ''));
      if (result === 'duplicate') {
        result = await save(prompt(alternateConcepts[(conceptIndex + 2) % alternateConcepts.length]) +
          (input.variants ? '\nThe last result was visually too similar. Change framing and design while preserving the customer task and visible outcome.' : '\nThe last result was too similar to an image already saved for this post. Change the main subject and layout substantially.'));
      }
      if (result === 'duplicate') throw new Error('The generated image was too similar to an existing image. Try a different creative brief.');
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

export async function prepareCampaignMedia(store, apiKey, workspace, campaign, profile, videoKey) {
  const { id, reels } = campaign.mediaPreparation;
  for (const index of campaignMediaIndices(campaign)) {
    const draft = campaign.drafts[index];
    const { campaign: current } = await store.readCampaign(workspace);
    if (current?.mediaPreparation?.id !== id || current.mediaPreparation.status !== 'running') return;
    if (current.mediaPreparation.fulfilled?.includes(index) || current.media?.[index] || current.approved?.includes(index) || draft[6] === 'story' || ['testimonial','manual'].includes(draft[7])) {
      await store.commitSuggestedMedia(workspace, id, index, null);
      continue;
    }
    if (reels && draft[6] === 'reel') {
      const reservation = videoKey && await store.reserveGeneration(workspace,campaignReel.credits);
      if (!reservation) {
        await store.commitSuggestedMedia(workspace,id,index,null,true);
        return;
      }
      let result;
      try {
        const bytes = await renderCampaignReel(videoKey,draft,profile);
        result = await store.commitSuggestedMedia(workspace,id,index,{
          bytes,type:'video/mp4',name:'Reel · '+draft[2].slice(0,70)+'.mp4'
        },false,reservation);
      } catch (error) {
        result = await store.commitSuggestedMedia(workspace,id,index,null,error.code === 'RUNWAY_INSUFFICIENT_CREDITS');
      } finally {
        if (result !== 'saved') await store.settleGeneration(workspace,reservation,0);
      }
      if (result === 'duplicate') result = await store.commitSuggestedMedia(workspace,id,index,null);
      if (result === 'stopped') return;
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
  try { input = await readReferenceRequest(request); } catch { return respond(response, 400, { error: 'Invalid image request.' }); }
  const { requestId, count, brief, title, copy, details = '', channel = 'instagram' } = input ?? {};
  if (typeof requestId !== 'string' || !validJobId.test(requestId) || ![1, 2, 3, 4].includes(count) ||
      typeof title !== 'string' || !title.trim() || title.length > 150 ||
      typeof brief !== 'string' || brief.length > 1200 || typeof copy !== 'string' || copy.length > 1500 || typeof details !== 'string' || details.length > 1500) {
    return respond(response, 400, { error: 'Choose one image or up to four carousel slides and enter a short brief.' });
  }

  const { creativeDirection = '', offerText = '', brandLogoId } = input;
  if (typeof creativeDirection !== 'string' || creativeDirection.length > 550 ||
      typeof offerText !== 'string' || offerText.length > 80 ||
      (brandLogoId != null && (typeof brandLogoId !== 'string' || !validJobId.test(brandLogoId)))) {
    return respond(response, 400, { error: 'Check your creative direction, offer text, and logo selection.' });
  }
  let brandLogo;
  if (brandLogoId) {
    const item = await store.readMedia(workspace, brandLogoId);
    if (item?.type !== 'image/jpeg') return respond(response, 422, { error: 'Choose an available JPEG logo from the Media Library.' });
    brandLogo = item.bytes;
  }
  let reference;
  if (input.foreplayImageReference != null) {
    try { reference = await recipeImageJpeg(await readForeplayImageReference(apiKey, workspace, input.foreplayImageReference)); }
    catch { return respond(response, 422, { error: 'Could not load the source ad image. Open the ad and try again.' }); }
  } else if (input.savedAdUrl != null) {
    try { ({ bytes: reference } = await readSavedMetaAdImage(store, workspace, input.savedAdUrl)); }
    catch { return respond(response, 422, { error: 'Could not load the saved Meta ad image for generation.' }); }
  } else if (Buffer.isBuffer(input.reference?.bytes) || input.referenceId != null) {
    try { reference = Buffer.isBuffer(input.reference?.bytes) ? await referenceFrame(input.reference) : await readReferenceFrame(store,workspace,input.referenceId); }
    catch (error) { return respond(response,422,{error:error.message}); }
  }
  const { job, started, blocked, quotaReached } = await store.startImageJob(workspace, draftKey, requestId, count);
  if (quotaReached) return respond(response, 429, { error: 'You don’t have enough credits for these images.' });
  if (blocked) return respond(response, 409, { error: 'Another draft is generating images. Try again when it finishes.' });
  if (!job) return respond(response, 409, { error: 'Make room in the Media Library before generating more images.' });
  if (started) {
    void runJob(store, apiKey, workspace, draftKey, job, { title, reference, brandLogo, creativeDirection: creativeDirection.trim(), offerText: offerText.trim(), foreplayAdaptation: input.foreplayImageReference != null, variants: input.variants === true, adAdaptation: input.adAdaptation === true, brief: brief.trim(), copy, details, profile, channel: ['instagram','facebook','tiktok','email','video'].includes(channel) ? channel : 'instagram' }).catch(() => {
      console.error('Image generation status could not be saved.');
    });
  }
  return respond(response, 202, { job });
}
