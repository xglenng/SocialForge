import { randomUUID } from 'node:crypto';
import { mkdtemp, writeFile, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { setTimeout as delay } from 'node:timers/promises';
import ffmpeg from 'ffmpeg-static';
import { animatedStoryPlan, animatedStoryEstimate, checkAnimatedStoryPlan, parseStorySoundEffects } from './web/campaign-refresh.js';
import { creditCosts, readJson, respond } from './campaign-store.mjs';
import { runway, downloadRunwayAsset } from './video-reels.mjs';
import { assembleStoryClips, cleanVideoDirection, referenceFrame } from './reels.mjs';
import { comedySoundtrack } from './video-soundtrack.mjs';
import { narrateSpeech, mediaRuntime } from './app-demo.mjs';

const run = promisify(execFile);
const jobs = new Map();
const active = new Set();
const text = (value, max) => typeof value === 'string' && value.trim() && value.length <= max;

export function validateStory(input, profile) {
  const plan = animatedStoryPlan(profile?.name, profile);
  if (!text(input?.character, 600) || !Array.isArray(input.shots) || input.shots.length !== 7) throw new Error('Review all seven storyboard scenes.');
  plan.character = input.character;
  plan.shots = plan.shots.map((original, index) => {
    const shot = input.shots[index];
    if (!text(shot?.visual, 900) || !text(shot.narration, 200) || !Number.isInteger(shot.duration) ||
        shot.duration < 1 || shot.duration > 15 || (original.source === 'animation' && shot.duration < 3)) throw new Error('Review scene text and lengths. Animated scenes need 3–15 seconds.');
    if (original.source === 'recording' && (!shot.recordingReviewed || !text(shot.recordingId, 36))) throw new Error('Attach and review both real workflow screenshots or recordings.');
    const soundEffects = shot.soundEffects ?? original.soundEffects;
    if (parseStorySoundEffects(soundEffects,shot.duration) === null) throw new Error('Review timed sound cues for '+original.beat+'.');
    return { ...original, visual:shot.visual, narration:shot.narration, duration:shot.duration, soundEffects, recordingId:shot.recordingId };
  });
  if (!checkAnimatedStoryPlan(plan).passed) throw new Error('Fix the storyboard quality checks.');
  const quote = animatedStoryEstimate(plan, creditCosts.appDemo);
  if (input.quotedCost !== quote.total) throw new Error('The credit quote changed. Review the storyboard.');
  return { plan, quote };
}

async function generateClip(key, shot, character, frame) {
  const promptText = ('Original cinematic 3D cartoon physical comedy. Use fast, distinct camera cuts at the timed beats; exaggerated poses, reaction shots and visible actions. ' +
    cleanVideoDirection + ' ' + character + ' ' + shot.visual).slice(0,1000);
  const task = await runway(key, frame ? '/image_to_video' : '/text_to_video', {
    model:'kling3.0_standard', ratio:'720:1280', duration:shot.duration, audio:false, promptText,
    ...(frame ? {promptImage:'data:image/jpeg;base64,' + frame.toString('base64')} : {})
  });
  if (!/^[a-f0-9-]{36}$/i.test(task.id ?? '')) throw new Error('Kling did not return a generation task.');
  for (let attempt = 0; attempt < 120; attempt++) {
    await delay(5000);
    const result = await runway(key, '/tasks/' + task.id);
    if (result.status === 'SUCCEEDED') return downloadRunwayAsset(result.output[0]);
    if (['FAILED','CANCELED','CANCELLED'].includes(result.status)) throw new Error('Kling could not generate a scene.');
  }
  throw new Error('Kling generation timed out.');
}

async function produce(job, plan, quote, recordings, directory, store, workspace, runwayKey, apiKey, reservation) {
  try {
    const clips = [];
    const captions = [];
    let start = 0;
    let frame;
    const voices = [];
    const soundCues = [];
    for (const [index, shot] of plan.shots.entries()) {
      job.message = 'Creating scene ' + (index + 1) + ' of 7 · ' + shot.beat;
      let bytes;
      if (shot.source === 'animation') {
        bytes = await generateClip(runwayKey, shot, plan.character, frame);
        try { frame = await referenceFrame({type:'video/mp4', bytes}, true, Math.max(0,shot.duration - 0.5)); }
        catch { frame = await referenceFrame({type:'video/mp4', bytes}, true); }
      } else if (shot.source === 'recording') {
        bytes = recordings.get(index);
      } else {
        const path = join(directory,'end.mp4');
        await run(ffmpeg,['-v','error','-f','lavfi','-i','color=c=0x151515:s=720x1280:r=24','-t',String(shot.duration),'-c:v','libx264','-pix_fmt','yuv420p',path],{timeout:30000});
        bytes = await readFile(path);
      }
      clips.push({bytes});
      const voice = await narrateSpeech(apiKey, shot.narration.replace(/↗/g,'').trim());
      const voiceFile = 'voice-' + index + '.wav';
      await writeFile(join(directory,voiceFile),voice.bytes);
      const runtime = await mediaRuntime(directory,voiceFile,['-f','wav'],'0:a:0');
      const speed = Math.max(1,runtime / shot.duration);
      const fitted = join(directory,'fitted-' + index + '.wav');
      await run(ffmpeg,['-v','error','-i',join(directory,voiceFile),'-af', 'atempo=' + speed + ',apad,atrim=duration=' + shot.duration,'-ar','48000','-ac','2',fitted],{timeout:30000});
      voices.push(fitted);
      if (shot.source !== 'end-card') captions.push({text:shot.narration,start,end:start+shot.duration});
      for (const cue of parseStorySoundEffects(shot.soundEffects,shot.duration)) soundCues.push({...cue,time:start+cue.time});
      start += shot.duration;
      job.progress = (index + 1) / 8;
    }
    job.message = 'Assembling recordings, animation and readable captions';
    const audioPath = join(directory,'voiceover.wav');
    await run(ffmpeg,['-v','error',...voices.flatMap(path=>['-i',path]),'-filter_complex',voices.map((_,i)=>'['+i+':a]').join('')+'concat=n='+voices.length+':v=0:a=1','-ar','48000',audioPath],{timeout:30000});
    const foleyPath = join(directory,'foley.wav');
    await writeFile(foleyPath,comedySoundtrack(start,soundCues));
    const mixedPath = join(directory,'mixed.wav');
    await run(ffmpeg,['-v','error','-i',audioPath,'-i',foleyPath,'-filter_complex',
      '[0:a]volume=1.5[voice];[1:a]volume=0.8[foley];[voice][foley]amix=inputs=2:normalize=0,alimiter=limit=0.89:latency=1',
      '-ar','48000','-ac','2',mixedPath],{timeout:30000});
    const bytes = await assembleStoryClips(clips,{format:'wav',bytes:await readFile(mixedPath)},
      {captions,cta:plan.cta,neutralCaptions:true,storyEndCard:true,brand:plan.name,recordingSlots:plan.shots.map(s=>s.source==='recording'),endDuration:plan.shots.at(-1).duration},start,plan.shots.map(s=>s.duration));
    const item = await store.saveAppDemo(workspace,reservation,randomUUID(),{name:'Animated Story Ad - '+plan.name+'.mp4',type:'video/mp4',bytes},quote.total);
    if (!item) throw new Error('Could not save the finished video.');
    Object.assign(job,{status:'completed',item,progress:1,message:'Saved to Media Library.'});
  } catch (error) {
    await store.settleGeneration(workspace,reservation,0);
    Object.assign(job,{status:'failed',error:error.message || 'Story generation failed.'});
  } finally {
    active.delete(workspace);
    await rm(directory,{recursive:true,force:true});
  }
}

export async function handleAnimatedStory(request,response,url,workspace,store,runwayKey,apiKey,profile) {
  const jobId = url.searchParams.get('id');
  const jobKey = workspace + ':' + jobId;
  if (request.method === 'GET') return respond(response,200,{job:jobs.get(jobKey) ?? null});
  if (request.method !== 'POST' || request.headers.origin !== url.origin) return respond(response,403,{error:'Open SocialForge to create a story.'});
  if (!store || !runwayKey || !apiKey || !ffmpeg) return respond(response,503,{error:'Story rendering is unavailable.'});
  if (!/^[a-f0-9-]{36}$/i.test(jobId ?? '')) return respond(response,400,{error:'Invalid story request.'});
  if (jobs.has(jobKey)) return respond(response,202,{job:jobs.get(jobKey)});
  if (active.has(workspace)) return respond(response,409,{error:'A story is already rendering.'});
  active.add(workspace);
  let directory, reservation;
  try {
    const { plan, quote } = validateStory(await readJson(request),profile);
    if (!await store.hasMediaRoom(workspace)) throw new Error('Make room in the Media Library.');
    directory = await mkdtemp(join(tmpdir(),'socialforge-comedy-'));
    const recordings = new Map();
    for (const [index, shot] of plan.shots.entries()) {
      if (shot.source !== 'recording') continue;
      const source = await store.readMedia(workspace,shot.recordingId);
      if (!['video/mp4','image/jpeg'].includes(source?.type)) throw new Error('Choose a real JPEG screenshot or MP4 recording for '+shot.beat+'.');
      const file = 'recording-'+index+'.mp4';
      if (source.type === 'image/jpeg') {
        const imagePath = join(directory,'screen-'+index+'.jpg');
        await writeFile(imagePath,source.bytes);
        await run(ffmpeg,['-v','error','-loop','1','-framerate','24','-i',imagePath,'-vf',
          'scale=720:1280:force_original_aspect_ratio=decrease:force_divisible_by=2,pad=720:1280:(ow-iw)/2:(oh-ih)/2:color=black,setsar=1',
          '-t',String(shot.duration),'-c:v','libx264','-pix_fmt','yuv420p','-threads','2',join(directory,file)],{timeout:30000});
        recordings.set(index,await readFile(join(directory,file)));
      } else {
        await writeFile(join(directory,file),source.bytes);
        if (await mediaRuntime(directory,file,['-f','mov','-enable_drefs','0'],'0:v:0') < shot.duration) throw new Error('Recording too short for '+shot.beat+'.');
        recordings.set(index,source.bytes);
      }
    }
    reservation = await store.reserveGeneration(workspace,quote.total,'2 hours');
    if (!reservation) throw new Error('You need '+quote.total+' credits.');
    const job = {status:'running',progress:0,message:'Preparing story'};
    jobs.set(jobKey,job);
    void produce(job,plan,quote,recordings,directory,store,workspace,runwayKey,apiKey,reservation);
    return respond(response,202,{job});
  } catch (error) {
    active.delete(workspace);
    if (reservation) await store.settleGeneration(workspace,reservation,0);
    if (directory) await rm(directory,{recursive:true,force:true});
    return respond(response,422,{error:error.message});
  }
}
