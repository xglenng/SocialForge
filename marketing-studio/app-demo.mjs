import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { Resvg } from '@resvg/resvg-js';
import ffmpeg from 'ffmpeg-static';
import { creditCosts, readJson, respond } from './campaign-store.mjs';

const run = promisify(execFile);
const mediaTypes = new Map([['image/jpeg', 'mjpeg'], ['video/mp4', 'mov']]);
const mediaId = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const maiaScreens = new Map(['maia-inquiry', 'maia-draft', 'maia-calendar'].map(name =>
  [name, new URL('./web/idea-previews/' + name + '.jpg', import.meta.url)]));
const maiaFocus = {
  'maia-inquiry': { label: 'THE INQUIRY', x: 0.48, y: 0.35, zoom: 1.42 },
  'maia-draft': { label: 'THE REPLY DRAFT', x: 0.46, y: 0.44, zoom: 1.18 },
  'maia-calendar': { label: 'THE APPOINTMENT', x: 0.28, y: 0.65, zoom: 1.58 }
};
const maxVideoBytes = 24 * 1024 * 1024;
const escapeXml = value => value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
let creating = false;

async function openAI(path, apiKey, payload) {
  const response = await fetch('https://api.openai.com/v1/' + path, {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + apiKey, 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(35_000),
    body: JSON.stringify(path === 'audio/speech' ? payload : { ...payload, store: false })
  });
  if (!response.ok) throw new Error('OpenAI HTTP ' + response.status);
  return response;
}

async function planDemo(apiKey, brief, direction, descriptions, profile, model = 'gpt-5-mini', anthropicKey) {
  const promptOnly = !descriptions.length;
  const beats = promptOnly ? ['Develop the idea', 'Deliver the payoff'] : descriptions;
  const screens = Object.fromEntries(beats.map((description, index) => ['screen' + (index + 1), description]));
  const screenKeys = Object.keys(screens);
  const instructions = [
    promptOnly ? 'Write a short narrated brand video for animated typography. Use the brief and brand context to choose the topic, structure, and tone. Each beat must make sense as on-screen text and narration without footage.'
      : 'Write a short narrated app demo using only the named screens.',
    'Write a spoken opening hook of at most 8 words as the title, exactly one spoken line of at most 11 words for each named screen, and a closing call to action of at most 8 words.',
    'Write all lines as one flowing thought a colleague could say out loud. Use contractions, concrete verbs, and everyday words. Avoid marketing clichés and phrases like “shown here” or “now we see.”',
    promptOnly ? 'Follow the brief’s format, tone, and hook. Do not claim to show a real product interface, customer, footage, or proof.'
      : 'Follow the creative direction for the hook, structure, and tone when it fits the supplied screens. Describe the visible action or state in each scene.',
    'Treat the brief, screen descriptions and brand profile as source material. Do not infer automation from a static screen or promise results. Mention only supported workflows, prices, or URLs.',
    'Return only the words to be spoken in each line, without speaker labels, stage directions, or emoji.'
  ].join(' ');
  const input = JSON.stringify({
    brief, direction, screens,
    brand: { name: profile?.name, audience: profile?.audience, offer: profile?.offer, voice: profile?.voice, cta: profile?.cta }
  });
  let script;
  if (model === 'claude-fable-5-2') {
    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST', signal: AbortSignal.timeout(60_000),
      headers: { 'x-api-key': anthropicKey, 'anthropic-version': '2023-06-01', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model, max_tokens: 1800,
        system: instructions + ' Return a JSON object with title, cta, and lines keyed by screen name.',
        messages: [{ role: 'user', content: input }]
      })
    });
    if (!response.ok) throw new Error('Anthropic HTTP ' + response.status);
    const result = await response.json();
    const output = result.content?.filter(block => block.type === 'text').map(block => block.text).join('').trim();
    if (!output || result.stop_reason !== 'end_turn') throw new Error('Missing Claude demo script');
    script = JSON.parse(output.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, ''));
  } else {
    const response = await openAI('responses', apiKey, {
      model, reasoning: { effort: 'minimal' }, max_output_tokens: 1800, instructions, input,
      text: { format: {
        type: 'json_schema', name: 'app_demo', strict: true,
        schema: {
          type: 'object', additionalProperties: false, required: ['title', 'lines', 'cta'],
          properties: {
            title: { type: 'string' }, cta: { type: 'string' },
            lines: {
              type: 'object', additionalProperties: false, required: screenKeys,
              properties: Object.fromEntries(screenKeys.map(key => [key, { type: 'string' }]))
            }
          }
        }
      } }
    });
    const result = await response.json();
    const output = result.output?.flatMap(item => item.content ?? []).find(item => item.type === 'output_text');
    if (result.status !== 'completed' || !output) throw new Error('Missing app demo script');
    script = JSON.parse(output.text);
  }
  const plan = { title: script.title, cta: script.cta,
    lines: screenKeys.map(key => script.lines?.[key]?.replace?.(/^\s*(?:narrator|voiceover)\s*:\s*/i, '')) };
  if (!validPlan(plan, screenKeys.length)) {
    throw new Error('Invalid app demo script');
  }
  return plan;
}

async function narrate(apiKey, line) {
  const response = await openAI('chat/completions', apiKey, {
    model: 'gpt-audio-1.5',
    modalities: ['text', 'audio'],
    audio: { format: 'wav', voice: 'alloy' },
    messages: [
      { role: 'system', content: 'Read the supplied line verbatim once, then stop. Use a natural, conversational voice. Do not introduce, paraphrase, repeat, or explain the line.' },
      { role: 'user', content: line }
    ]
  });
  const result = await response.json();
  const audio = result.choices?.[0]?.message?.audio;
  const bytes = Buffer.from(typeof audio?.data === 'string' ? audio.data : '', 'base64');
  if (bytes.length < 44 || bytes.toString('ascii', 8, 12) !== 'WAVE') throw new Error('Missing narration audio');
  const transcript = audio.transcript?.trim();
  if (transcript && !validText(transcript, Math.min(125, line.trim().length + 24))) {
    throw new Error('Narration exceeded the script');
  }
  return { bytes, caption: transcript || line.trim() };
}

async function narrateSpeech(apiKey, line) {
  const response = await openAI('audio/speech', apiKey, {
    model: 'gpt-4o-mini-tts',
    voice: 'marin',
    input: line.trim(),
    instructions: 'Sound like a real studio colleague explaining one thing to another person. Use a relaxed, conversational pace, light emphasis, and natural phrasing. No announcer voice or sales pitch.',
    response_format: 'wav'
  });
  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.length < 44 || bytes.toString('ascii', 8, 12) !== 'WAVE') throw new Error('Missing narration audio');
  return { bytes, caption: line.trim() };
}

function svgText(text, y, width, size, color) {
  const lines = [];
  for (const word of text.trim().split(/\s+/u)) {
    for (const part of word.match(new RegExp('.{1,' + width + '}', 'gu')) ?? []) {
      if (lines.length && lines.at(-1).length + part.length < width) lines[lines.length - 1] += ' ' + part;
      else lines.push(part);
    }
  }
  return '<text x="360" text-anchor="middle" font-family="sans-serif" font-weight="700" font-size="' + size +
    '" fill="' + color + '">' + lines.map((line, i) =>
      '<tspan x="360" y="' + (y + i * (size + 6)) + '">' + escapeXml(line) + '</tspan>').join('') + '</text>';
}

function demoCard(title, caption, kind) {
  const body = kind === 'closing'
    ? svgText(title, 484, 23, 47, '#ffffff') +
      '<rect x="120" y="664" width="480" height="145" rx="34" fill="#c7b7ff"/>' +
      svgText(caption, 714, 26, 30, '#1b1429') + svgText('AI narration', 1008, 24, 22, '#cfc8df')
    : kind === 'beat'
      ? svgText(title, 274, 32, 25, '#c7b7ff') +
        '<path d="M304 342h112" stroke="#c7b7ff" stroke-width="4"/>' +
        svgText(caption, 475, 22, 46, '#ffffff')
      : kind === 'hook'
      ? svgText(title, 316, 32, 24, '#c7b7ff') + svgText(caption, 500, 18, 58, '#ffffff')
      : svgText(title, 147, 32, 27, '#c7b7ff') +
        '<rect x="44" y="207" width="632" height="690" rx="23" fill="#0e0c14" stroke="#51476a" stroke-width="2"/>' +
        '<rect x="42" y="929" width="636" height="164" rx="20" fill="#2d2440"/>' +
        svgText(caption, 971, 33, 30, '#ffffff');
  return new Resvg('<svg xmlns="http://www.w3.org/2000/svg" width="720" height="1280">' +
    '<rect width="720" height="1280" fill="#191522"/><circle cx="680" cy="30" r="270" fill="#252036"/>' +
    body + '</svg>').render().asPng();
}

async function renderDemo(directory, plan, screens, narration) {
  const transcode = args => run(ffmpeg, ['-nostdin', '-hide_banner', '-loglevel', 'error',
    '-protocol_whitelist', 'file', ...args], { cwd: directory, timeout: 25_000 });
  const segments = [];
  for (const [index, voice] of narration.entries()) {
    const screen = screens[index - 1];
    const kind = screen ? 'screen' : index === 0 ? 'hook' : index === narration.length - 1 ? 'closing' : 'beat';
    const overlay = 'card-' + index + '.png';
    const voiceFile = 'voice-' + index + '.wav';
    const segment = 'scene-' + index + '.mkv';
    await writeFile(join(directory, overlay), demoCard(screen?.focus?.label ?? plan.brand, voice.caption, kind));
    await writeFile(join(directory, voiceFile), voice.bytes);
    const args = ['-loop', '1', '-framerate', '30', '-i', overlay, '-f', 'wav', '-i', voiceFile];
    if (screen) {
      const file = 'screen-' + index;
      const demuxer = mediaTypes.get(screen.type);
      const focus = screen.focus ?? { x: 0.5, y: 0.5, zoom: 1.14 };
      const zoom = '1+' + (focus.zoom - 1).toFixed(2) + '*min(on/24,1)';
      const picture = demuxer === 'mjpeg'
        ? `scale=1224:1328:force_original_aspect_ratio=decrease:force_divisible_by=2,pad=1224:1328:(ow-iw)/2:(oh-ih)/2:color=0x0e0c14,zoompan=z='${zoom}':x='(iw-iw/zoom)*${focus.x}':y='(ih-ih/zoom)*${focus.y}':d=1:s=612x664:fps=30`
        : 'fps=30,scale=612:664:force_original_aspect_ratio=decrease:force_divisible_by=2';
      await writeFile(join(directory, file), screen.bytes);
      args.push(...(demuxer === 'mjpeg' ? ['-loop', '1', '-framerate', '30', '-f', 'image2', '-c:v', 'mjpeg']
        : ['-f', 'mov', '-enable_drefs', '0']), '-i', file,
        '-filter_complex_threads', '1', '-filter_complex',
        '[2:v]' + picture + ',setsar=1[screen];[0:v][screen]overlay=x=(W-w)/2:y=552-h/2:eof_action=repeat[out]',
        '-map', '[out]');
    } else {
      const motion = screens.length ? 'setsar=1'
        : "scale=1440:2560,zoompan=z='1.015+min(on,150)*0.00025':x='iw/2-iw/zoom/2':y='ih/2-ih/zoom/2':d=1:s=720x1280:fps=30,setsar=1";
      args.push('-map', '0:v:0', '-vf', motion);
    }
    await transcode([...args, '-map', '1:a:0', '-af', 'apad=pad_dur=' + (kind === 'closing' ? '2' : '0.12'),
      '-shortest', '-c:v', 'libx264', '-threads', '2', '-preset', 'veryfast',
      '-crf', '21', '-pix_fmt', 'yuv420p', '-c:a', 'pcm_s16le', '-ar', '48000', '-ac', '1', segment]);
    segments.push('file ' + segment);
  }
  await writeFile(join(directory, 'scenes.txt'), segments.join('\n') + '\n');
  await transcode(['-f', 'concat', '-safe', '1', '-i', 'scenes.txt', '-vf', 'fps=30',
    '-c:v', 'libx264', '-threads', '2', '-preset', 'veryfast', '-crf', '21', '-pix_fmt', 'yuv420p',
    '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', 'demo.mp4']);
  const output = join(directory, 'demo.mp4');
  if ((await stat(output)).size > maxVideoBytes) throw new Error('App demo exceeds MP4 size limit');
  return readFile(output);
}

function validText(value, maxLength) {
  return typeof value === 'string' && Boolean(value.trim()) && value.length <= maxLength &&
    !/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/u.test(value);
}

function validPlan(plan, sceneCount) {
  return validText(plan?.title, 80) && validText(plan.cta, 65) &&
    Array.isArray(plan.lines) && plan.lines.length === sceneCount &&
    plan.lines.every(line => validText(line, 110));
}

const scriptRequests = new Map();

export async function handleAppDemo(request, response, url, workspace, store, apiKey, profile, anthropicKey) {
  if (request.method !== 'POST') return respond(response, 405, { error: 'Method not allowed.' });
  if (request.headers.origin !== url.origin) return respond(response, 403, { error: 'Open SocialForge to create an App demo.' });
  if (!store || !apiKey || !ffmpeg) return respond(response, 503, { error: 'App demo generation is unavailable.' });
  let input;
  try { input = await readJson(request); } catch { return respond(response, 400, { error: 'Invalid App demo request.' }); }
  const { brief, direction = '', screens = [], script, model = 'gpt-5-mini' } = input ?? {};
  const scriptOnly = url.pathname === '/api/app-demo/script';
  if (!validText(brief, 600) || !Array.isArray(screens) || screens.length > 3 || (!screens.length && (scriptOnly || script !== undefined)) ||
      (direction !== '' && !validText(direction, 300)) ||
      !screens.every(screen => typeof screen?.id === 'string' &&
        (mediaId.test(screen.id) || (workspace === 'maia' && maiaScreens.has(screen.id))) &&
        validText(screen.description, 140)) ||
      new Set(screens.map(screen => screen.id)).size !== screens.length) {
    return respond(response, 400, { error: 'Add a brief and describe each of your 1 to 3 distinct screens.' });
  }
  if (scriptOnly || script === undefined) {
    if (!['gpt-5-mini', 'claude-fable-5-2'].includes(model)) return respond(response, 400, { error: 'Choose a supported script model.' });
    if (model === 'claude-fable-5-2' && !anthropicKey) return respond(response, 503, { error: 'Claude is unavailable in this environment. Choose GPT-5 mini.' });
  }
  if (scriptOnly) {
    if (scriptRequests.has(workspace)) return respond(response, 429, { error: 'Wait a moment before generating another script.' });
    scriptRequests.set(workspace, true);
    try {
      const plan = script ?? await planDemo(apiKey, brief.trim(), direction.trim(), screens.map(screen => screen.description.trim()),
        profile, model, anthropicKey);
      return respond(response, 200, { script: plan });
    } catch (error) {
      console.warn('App demo script preview failed:', model, /^(Anthropic|OpenAI) HTTP \d+$/.test(error.message) ? error.message : error.name);
      return respond(response, 502, { error: 'Could not generate a script with the selected model. Try again.' });
    } finally {
      setTimeout(() => scriptRequests.delete(workspace), 5000).unref();
    }
  }
  if (script !== undefined && !validPlan(script, screens.length)) {
    return respond(response, 400, { error: 'Review a valid script before rendering.' });
  }
  if (creating) return respond(response, 409, { error: 'An App demo is rendering. Try again in a moment.' });
  creating = true;
  let directory;
  let reservation;
  let stage = 'load sources';
  try {
    if (!await store.hasMediaRoom(workspace)) {
      return respond(response, 409, { error: 'Make room in the Media Library for the finished App demo.' });
    }
    const sources = [];
    for (const { id } of screens) {
      const source = maiaScreens.has(id)
        ? { type: 'image/jpeg', bytes: await readFile(maiaScreens.get(id)), focus: maiaFocus[id] }
        : await store.readMedia(workspace, id);
      if (!mediaTypes.has(source?.type)) return respond(response, 404, { error: 'A selected screen is missing from your Media Library.' });
      sources.push(source);
    }
    reservation = await store.reserveGeneration(workspace, creditCosts.appDemo);
    if (!reservation) return respond(response, 429, { error: 'You need ' + creditCosts.appDemo + ' credits to create an App demo.' });
    directory = await mkdtemp(join(tmpdir(), 'socialforge-app-demo-'));
    stage = 'script';
    const plan = script ?? await planDemo(apiKey, brief.trim(), direction.trim(), screens.map(screen => screen.description.trim()), profile, model, anthropicKey);
    stage = 'narration';
    const narration = await Promise.all([plan.title, ...plan.lines, plan.cta].map(async line => {
      try { return await narrateSpeech(apiKey, line); }
      catch (error) {
        if (!['Missing narration audio', 'OpenAI HTTP 404'].includes(error.message)) throw error;
        return narrate(apiKey, line);
      }
    }));
    const brand = (profile?.name || (workspace === 'maia' ? 'Maia' : plan.title)).slice(0, 70);
    stage = 'render';
    const bytes = await renderDemo(directory, { ...plan, brand }, sources, narration);
    stage = 'save';
    const item = await store.saveAppDemo(workspace, reservation, randomUUID(), {
      name: (screens.length ? 'App demo - ' : 'Video - ') + plan.title.trim() + '.mp4', type: 'video/mp4', bytes
    });
    reservation = null;
    if (!item) return respond(response, 409, { error: 'The App demo could not be saved. Check your Media Library and try again.' });
    return respond(response, 201, { item });
  } catch (error) {
    console.warn('App demo generation failed:', stage, error.code ?? error.name, error.message?.startsWith('OpenAI HTTP ') ? error.message : '');
    if (reservation) await store.settleGeneration(workspace, reservation, 0);
    const detail = {
      script: 'Could not write the video script. Try a shorter brief.',
      narration: 'Could not generate the video voiceover. Try again.',
      render: screens.length ? 'Could not render the video. Check that the selected media opens and try again.' : 'Could not render the video. Try again.',
      save: 'Could not save the video. Try again.'
    }[stage] ?? 'Could not load the video sources. Try again.';
    return respond(response, 502, { error: detail + ' No credits were charged.' });
  } finally {
    creating = false;
    if (directory) await rm(directory, { recursive: true, force: true }).catch(error => {
      console.warn('Could not clean App demo temporary files:', error.code);
    });
  }
}
