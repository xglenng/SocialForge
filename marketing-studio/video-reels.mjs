import { setTimeout as delay } from 'node:timers/promises';
import { campaignReel } from './web/campaign-refresh.js';
import { createHash } from 'node:crypto';
import { creditCosts, readJson, respond } from './campaign-store.mjs';
import { sendMedia } from './media.mjs';
import { assembleStoryClips, cleanVideoDirection, parseVideoCaptions, readReferenceFrame, readReferenceRequest, referenceFrame, storyReelSegments } from './reels.mjs';

const legacySlots = [0, 1, 2];
const reelCosts = Object.fromEntries(Object.keys(storyReelSegments).map(seconds =>
  [seconds, Number(seconds) * creditCosts.videoClip / 5]));
const taskIdPattern = /^[a-f0-9-]{36}$/i;
const maxClipBytes = 24 * 1024 * 1024;
const audioFormats = { mp3:'mp3', wav:'wav', m4a:'mov' };
const maxAudioBytes = 12 * 1024 * 1024;
const runwayUrl = 'https://api.dev.runwayml.com/v1';
const syncing = new Map();
const saving = new Map();
const hash = text => createHash('sha256').update(text).digest('hex');

function reelBrief(title, storyboard, profile) {
  const brand = profile?.name?.slice(0,48) ?? '';
  const offer = profile?.offer?.slice(0,160) ||
    (/socialforge/i.test(brand) ? 'Turns ideas into social posts with captions, visuals, and a publishing plan.' : '');
  const cta = (profile?.cta || 'Learn more').slice(0,34);
  const scenes = storyboard.split(/\n/).map(line => line.trim()).filter(line =>
    /^[-–•]?\s*(?:\d{1,2}[.)]|\d{1,2}(?::\d{2}|\s*[–-])|(?:scene|shot|clip)\s+\d)/i.test(line));
  const safeScenes = scenes.filter(line => !/screen|dashboard|logo|interface|mockup|website|phone|caption card/i.test(line));
  const visuals = scenes.length ? safeScenes.join(' ') : /screen|dashboard|logo|interface|mockup|website|phone/i.test(storyboard) ? '' : storyboard;
  const benefit = offer ? ' Show how it helps: ' + offer : '';
  return {
    headline:title.trim().slice(0,64), cta, brand,
    prompt:('Create a vertical ad' + (brand ? ' for ' + brand : '') + ' about “' + title.slice(0,90) + '”.' + benefit +
      (brand ? ' Have the speaker say “' + brand + '” and explain what it does in plain language.' : '') +
      ' End with a spoken invitation to ' + cta.toLowerCase() + '. ' +
      (visuals ? 'Visual direction: ' + visuals.replace(/\s+/g,' ').slice(0,430) : 'Show a presenter talking to camera with simple props and a clean background.')).trim().slice(0,850)
  };
}
function runPrompt(prompt, slot, duration, count) {
  const beat = ['Hook viewers.', 'Show and explain the product benefit.', 'Give the spoken call to action.'][slot];
  return duration + ' seconds. ' + (count === 3 ? beat : count === 2 && slot === 0 ? 'Open with the hook and introduce the main benefit.' : 'Show the benefit and close with a call to action.') + ' Speak clear English with synced lips. ' + cleanVideoDirection + ' ' + prompt;
}
function generationSlots(clips, slots) {
  const missing = slots.filter(slot => !clips.some(clip => clip.slot === slot && clip.revision));
  return missing.length ? missing : slots;
}

export async function runway(key, path, input) {
  const response = await fetch(runwayUrl + path, {
    method: input ? 'POST' : 'GET',
    headers: { Authorization: 'Bearer ' + key, 'X-Runway-Version': '2024-11-06', 'Content-Type': 'application/json' },
    redirect: 'error',
    signal: AbortSignal.timeout(12000),
    ...(input ? { body: JSON.stringify(input) } : {})
  });
  if (!response.ok) {
    const details = await response.json().catch(() => null);
    if (details?.error === 'You do not have enough credits to run this task.') {
      const error = new Error('Runway is out of credits. Add credits in Runway and try again.');
      error.code = 'RUNWAY_INSUFFICIENT_CREDITS';
      throw error;
    }
    const error = new Error(response.status === 401 || response.status === 403
      ? 'Generation is temporarily unavailable. Try again later.'
      : response.status === 429 ? 'Generation is busy. Try again shortly.'
        : 'Generation could not process the request. Try again shortly.');
    throw error;
  }
  return response.json();
}

export async function downloadRunwayAsset(output, maxBytes = maxClipBytes) {
  const url = new URL(output);
  if (url.protocol !== 'https:' || url.username || url.password || url.port ||
      !/(?:^|\.)(?:cloudfront\.net|runwayml\.com|runway\.com|amazonaws\.com)$/.test(url.hostname)) {
    throw new Error('Unexpected generated file host.');
  }
  const response = await fetch(url, { redirect:'error', signal:AbortSignal.timeout(20000) });
  if (!response.ok || !response.body) throw new Error('Generated video download failed.');
  const reader = response.body.getReader();
  const chunks = [];
  let size = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) throw new Error('Generated video exceeds the size limit.');
      chunks.push(value);
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
  return Buffer.concat(chunks,size);
}

async function downloadClip(output) {
  const bytes = await downloadRunwayAsset(output);
  if (bytes.toString('ascii',4,8) !== 'ftyp') throw new Error('Generation did not return an MP4.');
  return bytes;
}

export async function renderCampaignReel(key, draft, profile) {
  const [, , title, , direction] = draft;
  const brief = reelBrief(title,direction,profile);
  const {seconds} = campaignReel;
  const job = await runway(key,'/text_to_video',{
    model:'kling3.0_standard',ratio:'720:1280',duration:seconds,audio:true,
    promptText:runPrompt(brief.prompt,0,seconds,1).slice(0,1000)
  });
  if (!taskIdPattern.test(job.id ?? '')) throw new Error('Generation did not return a task ID.');
  const deadline = Date.now() + 240000;
  while (Date.now() < deadline) {
    await delay(5000);
    const task = await runway(key,'/tasks/'+job.id);
    if (task.status === 'SUCCEEDED') {
      const bytes = await downloadClip(task.output?.[0]);
      return assembleStoryClips([{bytes}],null,brief,seconds);
    }
    if (['FAILED','CANCELED','CANCELLED'].includes(task.status)) break;
  }
  throw new Error('Campaign Reel generation did not finish.');
}

async function refreshClips(store, workspace, draftKey, clips, key, clipCosts) {
  return new Map(await Promise.all(clips.filter(clip => clip.task).map(async clip => {
    const scopedAttempt = workspace + ':' + clip.attempt;
    if (syncing.has(scopedAttempt)) return [clip.attempt, await syncing.get(scopedAttempt)];
    const work = (async () => {
      if (Date.now() - new Date(clip.started_at).getTime() > 23 * 60 * 60 * 1000) {
        await store.finishReelClip(workspace,draftKey,clip,null,'Generation did not finish in time. Try again.');
        return;
      }
      const task = await runway(key, '/tasks/' + clip.task);
      if (['FAILED','CANCELED','CANCELLED'].includes(task.status)) {
        await store.finishReelClip(workspace,draftKey,clip,null,'Generation could not generate this clip. Try a different prompt.');
      } else if (task.status === 'SUCCEEDED') {
        const bytes = await downloadClip(task.output?.[0]);
        await store.finishReelClip(workspace,draftKey,clip,bytes,null,clipCosts[clip.slot]);
      }
      return task.status === 'RUNNING' && typeof task.progress === 'number' && task.progress >= 0 && task.progress < 1
        ? task.progress : null;
    })();
    syncing.set(scopedAttempt, work);
    try { return [clip.attempt, await work]; } finally { syncing.delete(scopedAttempt); }
  })));
}

async function readSoundtrack(request, format) {
  if (Number(request.headers['content-length']) > maxAudioBytes) {
    request.resume();
    return null;
  }
  const chunks = [];
  let length = 0;
  for await (const chunk of request.iterator({ destroyOnReturn:false })) {
    length += chunk.length;
    if (length > maxAudioBytes) {
      request.resume();
      return null;
    }
    chunks.push(chunk);
  }
  return { format, bytes:Buffer.concat(chunks,length) };
}

export async function handleVideoReels(request,response,url,workspace,store,key,profile) {
  const method = request.method;
  const action = url.pathname.split('/')[3] || '';
  if (!store) return respond(response,503,{ error:'Reel storage is unavailable.' });
  if (method === 'POST' && request.headers.origin !== url.origin) return respond(response,403,{error:'Open SocialForge to create a Reel.'});
  if (action === 'clip' && ['GET','HEAD'].includes(method)) {
    const id = url.searchParams.get('draft');
    const revision = url.searchParams.get('revision');
    const slot = Number(url.searchParams.get('slot') ?? -1);
    if (!/^[a-f0-9]{64}$/.test(id ?? '') || !taskIdPattern.test(revision ?? '') || !legacySlots.includes(slot)) return respond(response,404,{});
    const bytes = await store.readReelClip(workspace,id,slot,revision);
    if (!bytes) return respond(response,404,{});
    return sendMedia(request,response,{bytes,type:'video/mp4'});
  }
  if (method !== 'GET' && method !== 'POST') return respond(response,405,{error:'Method not allowed.'});
  const audioExtension = method === 'POST' && action === 'save' ? url.searchParams.get('audio') : null;
  if (audioExtension !== null && !Object.hasOwn(audioFormats,audioExtension)) {
    return respond(response,415,{error:'Choose MP3, WAV, or M4A audio.'});
  }
  let input;
  try { input = audioExtension !== null ? {
    index:Number(url.searchParams.get('index') ?? -1), version:Number(url.searchParams.get('version')),
    draftKey:url.searchParams.get('draftKey'), headline:url.searchParams.get('headline'), cta:url.searchParams.get('cta'), captions:url.searchParams.get('captions'), seconds:Number(url.searchParams.get('seconds') ?? 15)
  } : method === 'POST' ? await (action === 'generate' ? readReferenceRequest(request) : readJson(request)) : {}; }
  catch {
    console.warn('Reel request rejected before generation', {stage:'read-request',action});
    return respond(response,400,{error:'Could not read the Reel request. Check the reference file and try again.'});
  }
  const index = method === 'GET' ? Number(url.searchParams.get('index') ?? -1) : input?.index;
  const current = await store.readCampaign(workspace);
  const draft = Number.isInteger(index) && current.campaign?.drafts?.[index];
  if (!draft || draft[6] !== 'reel') return respond(response,404,{error:'Open an Instagram Reel draft to create a video.'});
  if (method === 'POST' && input.version !== current.version) return respond(response,409,{error:'The draft changed. Refresh it before continuing.'});
  const seconds = method === 'GET' ? Number(url.searchParams.get('seconds') ?? 15) : input?.seconds ?? 15;
  if (typeof seconds !== 'number' || !Object.hasOwn(storyReelSegments,seconds)) return respond(response,400,{error:'Choose a supported Reel length.'});
  const durations = storyReelSegments[seconds];
  const slots = durations.map((_,slot) => slot);
  const clipCosts = durations.map(duration => creditCosts.videoClip * duration / 5);
  const costFor = selected => selected.reduce((total,slot) => total + clipCosts[slot],0);
  const draftIdentity = JSON.stringify(draft[8] ?? draft);
  const draftKey = hash(seconds === 15 ? draftIdentity : draftIdentity + ':' + seconds);
  if (method === 'POST' && input.draftKey !== draftKey) return respond(response,409,{error:'This Reel draft changed. Reopen the video creator.'});
  const edit = current.campaign.edits?.[index];
  const title = edit?.[0] ?? draft[2];
  const brief = reelBrief(title,edit?.[2] ?? draft[4] ?? '',profile);
  try {
    if (method === 'GET' && !action) {
      let clips = await store.reelClips(workspace,draftKey);
      let warning = '';
      let progress = new Map();
      if (key && clips.some(clip => clip.task)) {
        try { progress = await refreshClips(store,workspace,draftKey,clips,key,clipCosts); }
        catch { warning = 'Checking video generation again shortly. Your saved previews are available.'; }
        clips = await store.reelClips(workspace,draftKey);
      }
      return respond(response,200,{
        enabled:Boolean(key), reelCosts, mediaRoom:await store.hasMediaRoom(workspace), draftKey, version:current.version, generationCost:costFor(generationSlots(clips,slots)), ...brief, warning,
        clips: slots.map(slot => {
          const clip = clips.find(row => row.slot === slot);
          const running = Boolean(clip?.attempt && (clip.task || Date.now() - new Date(clip.started_at).getTime() < 60000));
          return { running, attempt:running ? clip.attempt : null, progress:progress.get(clip?.attempt) ?? null,
            startedAt:running ? clip.started_at : null, error:clip?.error?.replace(/Runway/gi, 'Generation') || (clip?.attempt && !running ? 'Generation did not confirm this clip. Try again.' : ''), url:clip?.revision
            ? '/api/video-reels/clip?draft=' + draftKey + '&slot=' + slot + '&revision=' + clip.revision : null };
        })
      });
    }
    if (method === 'POST' && action === 'generate') {
      if (!key) return respond(response,503,{error:'Generation is unavailable. Check the server setup.'});
      const prompt = typeof input.prompt === 'string' && input.prompt.trim();
      if (!prompt || prompt.length > 850) return respond(response,400,{error:'Enter a video prompt up to 850 characters.'});
      const selected = generationSlots(await store.reelClips(workspace,draftKey),slots);
      if (input.quotedCost !== costFor(selected)) {
        return respond(response,409,{error:'The generation quote changed. Check the updated credit cost.'});
      }
      if (!await store.hasMediaRoom(workspace)) {
        return respond(response,409,{error:'Your Media Library is full. Free up a slot before generating a Reel so the finished video can be saved.'});
      }
      let promptImage;
      if (Buffer.isBuffer(input.reference?.bytes) || input.referenceId != null) {
        try {
          const frame = Buffer.isBuffer(input.reference?.bytes) ? await referenceFrame(input.reference,true) : await readReferenceFrame(store,workspace,input.referenceId,true);
          promptImage = 'data:image/jpeg;base64,' + frame.toString('base64');
        } catch (error) {
          console.warn('Reel request rejected before generation', {stage:'reference-frame'});
          return respond(response,422,{error:error.message});
        }
      }
      const claim = await store.beginReelClips(workspace,draftKey,selected,clipCosts);
      if (claim.error) return respond(response,409,{error:claim.error});
      await Promise.all(claim.attempts.map(async ({slot,id}) => {
        let task = null;
        let error = null;
        try {
          const result = await runway(key,promptImage ? '/image_to_video' : '/text_to_video',{model:'kling3.0_standard',ratio:'720:1280',duration:durations[slot],audio:true,...(promptImage ? {promptImage} : {}),
            promptText:runPrompt(prompt,slot,durations[slot],slots.length).slice(0,1000)});
          if (!taskIdPattern.test(result.id ?? '')) throw new Error('Generation did not return a task ID.');
          task = result.id;
        } catch (failure) { error = failure.name === 'Error' ? failure.message : 'Generation did not confirm the request. Try again.'; }
        await store.recordReelTask(workspace,draftKey,slot,id,task,error);
      }));
      return respond(response,202,{});
    }
    if (method === 'POST' && action === 'save') {
      const clips = await store.reelClips(workspace,draftKey,true);
      if (clips.length !== slots.length || clips.some(clip => !clip.bytes || clip.attempt)) return respond(response,409,{error:'Wait until the video is ready.'});
      const audio = audioExtension === null ? null : await readSoundtrack(request,audioFormats[audioExtension]);
      if (audioExtension !== null && !audio?.bytes.length) {
        return respond(response,audio ? 400 : 413,{error:'Choose an audio file up to 12 MB.'});
      }
      let captions;
      try { captions = parseVideoCaptions(input.captions,seconds); }
      catch (error) { return respond(response,400,{error:error.message}); }
      const overlay = {
        captions, brand:brief.brand, headline:typeof input.headline === 'string' ? input.headline.trim().slice(0,64) : brief.headline,
        cta:typeof input.cta === 'string' ? input.cta.trim().slice(0,34) : brief.cta
      };
      const saveKey = 'branded-reel-v1:' + workspace + ':' + clips.map(clip => clip.revision).join(':') + ':' + hash(JSON.stringify(overlay)) +
        (audio ? ':' + audio.format + ':' + hash(audio.bytes) : '');
      const digest = hash(saveKey);
      const id = [digest.slice(0,8),digest.slice(8,12),digest.slice(12,16),digest.slice(16,20),digest.slice(20,32)].join('-');
      if (!saving.has(saveKey)) {
        saving.set(saveKey,(async () => {
          const existing = (await store.listMedia(workspace)).find(item => item.id === id);
          if (existing) return existing;
          const bytes = await assembleStoryClips(clips,audio,overlay,seconds);
          return store.addMedia(workspace,id,{
            name:'Reel · ' + title.slice(0,70) + (audio ? ' · With audio' : '') + '.mp4',type:'video/mp4',bytes
          });
        })().finally(() => saving.delete(saveKey)));
      }
      let item;
      try { item = await saving.get(saveKey); }
      catch (error) {
        if (!audio || typeof error.code !== 'number') throw error;
        return respond(response,422,{error:'Could not mix this audio. Try a playable MP3, WAV, or M4A file.'});
      }
      return item ? respond(response,201,{item}) : respond(response,409,{error:'Make room in the Media Library and try saving again.'});
    }
    return respond(response,405,{error:'Method not allowed.'});
  } catch (error) {
    console.warn('Storyboard Reel request failed:',error.code ?? error.name);
    return respond(response,502,{error:'Could not complete this Reel request. Try again.'});
  }
}
