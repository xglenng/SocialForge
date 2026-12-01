import { createHash } from 'node:crypto';
import { creditCosts, readJson, respond } from './campaign-store.mjs';
import { sendMedia } from './media.mjs';
import { assembleStoryClips } from './reels.mjs';

const slots = [0, 1, 2];
const taskIdPattern = /^[a-f0-9-]{36}$/i;
const maxClipBytes = 24 * 1024 * 1024;
const audioFormats = { mp3:'mp3', wav:'wav', m4a:'mov' };
const maxAudioBytes = 12 * 1024 * 1024;
const runwayUrl = 'https://api.dev.runwayml.com/v1';
const syncing = new Map();
const saving = new Map();
const hash = text => createHash('sha256').update(text).digest('hex');

export function storyboardPrompts(title, storyboard) {
  const scenes = storyboard.trim().split(/\n+/).map(line => line.trim()).filter(Boolean);
  const beats = scenes.filter(line => /^(?:\d{1,2}[.)]|(?:scene|shot|clip)\s+\d)/i.test(line));
  const source = beats.length >= 3 ? beats : scenes.flatMap(line => line.split(/(?<=[.!?])\s+/));
  const roles = ['Opening hook', 'Show the main action or benefit', 'Closing payoff'];
  return roles.map((role, slot) => {
    const from = Math.floor(slot * source.length / 3);
    const to = Math.floor((slot + 1) * source.length / 3);
    const beat = source.slice(from,to).join(' ') || source[slot % source.length] || title;
    return ('Five-second vertical social video with continuous subject and camera motion. ' +
      'Show a single clear action. Maintain a consistent visual style. No lettering or watermarks. ' +
      'Reel: ' + title.slice(0,120) + '. ' + role + ': ' + beat).slice(0,1000);
  });
}

async function runway(key, path, input) {
  const response = await fetch(runwayUrl + path, {
    method: input ? 'POST' : 'GET',
    headers: { Authorization: 'Bearer ' + key, 'X-Runway-Version': '2024-11-06', 'Content-Type': 'application/json' },
    redirect: 'error',
    signal: AbortSignal.timeout(12000),
    ...(input ? { body: JSON.stringify(input) } : {})
  });
  if (!response.ok) {
    const error = new Error(response.status === 401 || response.status === 403
      ? 'Runway rejected the request. Check the API key and project billing.'
      : response.status === 429 ? 'Runway is busy. Try again shortly.'
        : 'Runway could not process the request. Check project credits or try again.');
    throw error;
  }
  return response.json();
}

async function downloadClip(output) {
  const url = new URL(output);
  if (url.protocol !== 'https:' || url.username || url.password || url.port ||
      !/(?:^|\.)(?:cloudfront\.net|runwayml\.com|runway\.com|amazonaws\.com)$/.test(url.hostname)) {
    throw new Error('Unexpected Runway output host.');
  }
  const response = await fetch(url, { redirect:'error', signal:AbortSignal.timeout(20000) });
  if (!response.ok || !response.body) throw new Error('Runway clip download failed.');
  const reader = response.body.getReader();
  const chunks = [];
  let size = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxClipBytes) throw new Error('Runway clip exceeds the size limit.');
      chunks.push(value);
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
  const bytes = Buffer.concat(chunks,size);
  if (bytes.toString('ascii',4,8) !== 'ftyp') throw new Error('Runway did not return an MP4.');
  return bytes;
}

async function refreshClips(store, workspace, draftKey, clips, key) {
  return new Map(await Promise.all(clips.filter(clip => clip.task).map(async clip => {
    const scopedAttempt = workspace + ':' + clip.attempt;
    if (syncing.has(scopedAttempt)) return [clip.attempt, await syncing.get(scopedAttempt)];
    const work = (async () => {
      if (Date.now() - new Date(clip.started_at).getTime() > 23 * 60 * 60 * 1000) {
        await store.finishReelClip(workspace,draftKey,clip,null,'Runway did not finish in time. Try again.');
        return;
      }
      const task = await runway(key, '/tasks/' + clip.task);
      if (['FAILED','CANCELED','CANCELLED'].includes(task.status)) {
        await store.finishReelClip(workspace,draftKey,clip,null,'Runway could not generate this clip. Try a different prompt.');
      } else if (task.status === 'SUCCEEDED') {
        const bytes = await downloadClip(task.output?.[0]);
        await store.finishReelClip(workspace,draftKey,clip,bytes,null);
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

export async function handleVideoReels(request,response,url,workspace,store,key) {
  const method = request.method;
  const action = url.pathname.split('/')[3] || '';
  if (!store) return respond(response,503,{ error:'Reel storage is unavailable.' });
  if (method === 'POST' && request.headers.origin !== url.origin) return respond(response,403,{error:'Open SocialForge to create a Reel.'});
  if (action === 'clip' && ['GET','HEAD'].includes(method)) {
    const id = url.searchParams.get('draft');
    const revision = url.searchParams.get('revision');
    const slot = Number(url.searchParams.get('slot') ?? -1);
    if (!/^[a-f0-9]{64}$/.test(id ?? '') || !taskIdPattern.test(revision ?? '') || !slots.includes(slot)) return respond(response,404,{});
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
    draftKey:url.searchParams.get('draftKey')
  } : method === 'POST' ? await readJson(request) : {}; }
  catch { return respond(response,400,{error:'Invalid Reel request.'}); }
  const index = method === 'GET' ? Number(url.searchParams.get('index') ?? -1) : input?.index;
  const current = await store.readCampaign(workspace);
  const draft = Number.isInteger(index) && current.campaign?.drafts?.[index];
  if (!draft || draft[6] !== 'reel') return respond(response,404,{error:'Open an Instagram Reel draft to create a video.'});
  if (method === 'POST' && input.version !== current.version) return respond(response,409,{error:'The draft changed. Refresh it before continuing.'});
  const draftKey = hash(JSON.stringify(draft[8] ?? draft));
  if (method === 'POST' && input.draftKey !== draftKey) return respond(response,409,{error:'This Reel draft changed. Reopen the video creator.'});
  const edit = current.campaign.edits?.[index];
  const title = edit?.[0] ?? draft[2];
  const storyboard = edit?.[2] ?? draft[4] ?? '';
  try {
    if (method === 'GET' && !action) {
      let clips = await store.reelClips(workspace,draftKey);
      let warning = '';
      let progress = new Map();
      if (key && clips.some(clip => clip.task)) {
        try { progress = await refreshClips(store,workspace,draftKey,clips,key); }
        catch { warning = 'Checking Runway again shortly. Your saved previews are available.'; }
        clips = await store.reelClips(workspace,draftKey);
      }
      return respond(response,200,{
        enabled:Boolean(key), draftKey, version:current.version, cost:creditCosts.videoClip, prompts:storyboardPrompts(title,storyboard), warning,
        clips: slots.map(slot => {
          const clip = clips.find(row => row.slot === slot);
          const running = Boolean(clip?.attempt && (clip.task || Date.now() - new Date(clip.started_at).getTime() < 60000));
          return { running, attempt:running ? clip.attempt : null, progress:progress.get(clip?.attempt) ?? null,
            startedAt:running ? clip.started_at : null, error:clip?.error || (clip?.attempt && !running ? 'Runway did not confirm this clip. Try again.' : ''), url:clip?.revision
            ? '/api/video-reels/clip?draft=' + draftKey + '&slot=' + slot + '&revision=' + clip.revision : null };
        })
      });
    }
    if (method === 'POST' && action === 'generate') {
      if (!key) return respond(response,503,{error:'Runway is unavailable. Check the server setup.'});
      const selected = input.slot === null ? slots : slots.includes(input.slot) ? [input.slot] : [];
      if (!selected.length || !Array.isArray(input.prompts) || !selected.every(slot =>
        typeof input.prompts[slot] === 'string' && input.prompts[slot].trim() && input.prompts[slot].length <= 1000)) {
        return respond(response,400,{error:'Provide a shot description for each selected clip.'});
      }
      if (input.quotedClipCost !== creditCosts.videoClip) {
        return respond(response,409,{error:'The clip price changed. Refresh SocialForge to see the current credit cost.'});
      }
      const claim = await store.beginReelClips(workspace,draftKey,selected);
      if (claim.error) return respond(response,409,{error:claim.error});
      await Promise.all(claim.attempts.map(async ({slot,id}) => {
        let task = null;
        let error = null;
        try {
          const result = await runway(key,'/text_to_video',{model:'kling3.0_standard',ratio:'720:1280',duration:5,audio:true,
            promptText:('Generate natural synchronized audio. If a character speaks, sync their lips to the spoken line. ' + input.prompts[slot].trim()).slice(0,1000)});
          if (!taskIdPattern.test(result.id ?? '')) throw new Error('Runway did not return a task ID.');
          task = result.id;
        } catch (failure) { error = failure.name === 'Error' ? failure.message : 'Runway did not confirm the request. Try again.'; }
        await store.recordReelTask(workspace,draftKey,slot,id,task,error);
      }));
      return respond(response,202,{});
    }
    if (method === 'POST' && action === 'save') {
      const clips = await store.reelClips(workspace,draftKey,true);
      if (clips.length !== 3 || clips.some(clip => !clip.bytes || clip.attempt)) return respond(response,409,{error:'Wait until all three clips are ready.'});
      const audio = audioExtension === null ? null : await readSoundtrack(request,audioFormats[audioExtension]);
      if (audioExtension !== null && !audio?.bytes.length) {
        return respond(response,audio ? 400 : 413,{error:'Choose an audio file up to 12 MB.'});
      }
      const saveKey = 'native-audio-v1:' + workspace + ':' + clips.map(clip => clip.revision).join(':') +
        (audio ? ':' + audio.format + ':' + hash(audio.bytes) : '');
      const digest = hash(saveKey);
      const id = [digest.slice(0,8),digest.slice(8,12),digest.slice(12,16),digest.slice(16,20),digest.slice(20,32)].join('-');
      if (!saving.has(saveKey)) {
        saving.set(saveKey,(async () => {
          const existing = (await store.listMedia(workspace)).find(item => item.id === id);
          if (existing) return existing;
          const bytes = await assembleStoryClips(clips,audio);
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
