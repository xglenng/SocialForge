import { requiresVideoScreenCapture } from './web/campaign-refresh.js';
import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { Resvg } from '@resvg/resvg-js';
import ffmpeg from 'ffmpeg-static';
import { generateImage } from './image-generation.mjs';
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
const videoFrames = { '9:16': [720, 1280], '1:1': [1080, 1080], '4:5': [1080, 1350], '16:9': [1280, 720] };
const maxBriefLength = 600;
const maxVideoBytes = 24 * 1024 * 1024;
const escapeXml = value => value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const videoStyles = {
  walkthrough: {
    hook: 'Open on a concrete task or obstacle that the product helps with.',
    beats: ['Start the workflow', 'Show what the next step accomplishes'],
    voice: 'Use a steady, helpful delivery, as if guiding someone through a workflow.',
    colors: ['#10223c', '#85c8ff', '#f3f8ff'], layout: 'steps', motion: 0.00015
  },
  reveal: {
    hook: 'Build curiosity without naming the feature until the reveal. Make the payoff specific.',
    beats: ['Set up the before state', 'Reveal the feature', 'Give one practical payoff'],
    voice: 'Start measured, pause before the reveal, then land the payoff with energy.',
    colors: ['#200e36', '#f5adff', '#fff2ff'], layout: 'spotlight', motion: 0.00036
  },
  explainer: {
    hook: 'Ask a useful question the audience can answer by the end.',
    beats: ['Explain the mechanism in plain language', 'Give a concrete example'],
    voice: 'Use clear, deliberate phrasing and emphasize the key terms.',
    colors: ['#e9f7ef', '#187447', '#123b2e'], layout: 'panel', motion: 0.00012
  },
  pov: {
    hook: 'Use a recognizable second-person situation in the first line. Skip the brand introduction.',
    beats: ['Describe the frustration in the moment', 'Show the change in a punchy line'],
    voice: 'Keep the lines brisk and conversational, like a candid creator talking to a friend.',
    colors: ['#271710', '#ffab69', '#fff4e7'], layout: 'pov', motion: 0.00055
  },
  story: {
    hook: 'Start with a human problem that explains why the business exists. Avoid a generic slogan.',
    beats: ['Show who the business helps and their situation', 'Connect a specific brand choice to that need'],
    voice: 'Read warmly and calmly, with more space between thoughts.',
    colors: ['#f5ead8', '#9a422f', '#3c261f'], layout: 'editorial', motion: 0.00010
  },
  auto: {
    hook: 'Choose a specific hook based on the brief. Avoid generic promises and brand slogans.',
    beats: ['Develop the idea with a concrete detail', 'Deliver a useful payoff'],
    voice: 'Read naturally with light emphasis and a conversational pace.',
    colors: ['#13263b', '#81e1d3', '#f4fffe'], layout: 'panel', motion: 0.00025
  }
};
let creating = false;

export async function openAI(path, apiKey, payload) {
  const response = await fetch('https://api.openai.com/v1/' + path, {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + apiKey, 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(35_000),
    body: JSON.stringify(path === 'audio/speech' ? payload : { ...payload, store: false })
  });
  if (!response.ok) throw new Error('OpenAI HTTP ' + response.status);
  return response;
}

async function planDemo(apiKey, brief, direction, descriptions, profile, model = 'gpt-5-mini', anthropicKey, style = videoStyles.auto, cartoon = false, recordingDuration = null) {
  const promptOnly = !descriptions.length;
  const beats = promptOnly ? style.beats : descriptions;
  const screens = Object.fromEntries(beats.map((description, index) => ['screen' + (index + 1), description]));
  const screenKeys = Object.keys(screens);
  const instructions = [
    cartoon ? 'Write a short voiceover for an illustrated cartoon. Follow the requested opening, story beats, and closing call to action. Preserve any requested CTA keyword verbatim.'
      : promptOnly ? 'Write a short narrated brand video for animated typography. Use the brief and brand context to choose the topic, structure, and tone. Each beat must make sense as on-screen text and narration without footage.'
      : 'Write a short narrated app demo using only the named screens.',
    'Write a spoken opening hook of at most 8 words as the title, exactly one spoken line of at most 11 words for each named screen, and a closing call to action of at most 8 words.',
    'Write all lines as one flowing thought a colleague could say out loud. Use contractions, concrete verbs, and everyday words. Avoid marketing clichés and phrases like “shown here” or “now we see.”',
    promptOnly ? 'Follow the brief’s format, tone, and hook. Do not claim to show a real product interface, customer, footage, or proof.'
      : 'Follow the creative direction for the hook, structure, and tone when it fits the supplied screens. Describe the visible action or state in each scene.',
    'Treat the brief, screen descriptions and brand profile as source material. Do not infer automation from a static screen or promise results. Mention only supported workflows, prices, or URLs.',
    promptOnly ? style.hook + ' Use a concrete workflow, audience situation, feature, or offer from the brief or brand context. Treat each named beat as a distinct job for that line.' : '',
    recordingDuration ? 'Narration runs over the complete ' + Math.round(recordingDuration) +
      '-second recording. Make the three lines a connected hook, workflow explanation, and closing CTA. The recording stays visible throughout.' +
      ' Keep their combined length under ' + Math.max(3, Math.floor(recordingDuration * 2.2)) + ' words.' : '',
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
    const payload = {
      max_output_tokens: 1800, instructions, input,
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
    };
    let response;
    try {
      response = await openAI('responses', apiKey, { ...payload, model, reasoning: { effort: 'minimal' } });
    } catch (error) {
      if (error.message !== 'OpenAI HTTP 404') throw error;
      response = await openAI('responses', apiKey, { ...payload, model: 'gpt-4.1-mini' });
    }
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

export async function narrateSpeech(apiKey, line, style) {
  const response = await openAI('audio/speech', apiKey, {
    model: 'gpt-4o-mini-tts',
    voice: style?.voiceName ?? 'marin',
    input: line.trim(),
    instructions: style?.voice ?? 'Sound like a real studio colleague explaining one thing to another person. Use a relaxed, conversational pace, light emphasis, and natural phrasing. No announcer voice or sales pitch.',
    response_format: 'wav'
  });
  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.length < 44 || bytes.toString('ascii', 8, 12) !== 'WAVE') throw new Error('Missing narration audio');
  return { bytes, caption: line.trim() };
}

function svgText(text, y, width, size, color, x = 360, align = 'middle', family = 'sans-serif') {
  const lines = [];
  for (const word of text.trim().split(/\s+/u)) {
    for (const part of word.match(new RegExp('.{1,' + width + '}', 'gu')) ?? []) {
      if (lines.length && lines.at(-1).length + part.length < width) lines[lines.length - 1] += ' ' + part;
      else lines.push(part);
    }
  }
  return '<text x="' + x + '" text-anchor="' + align + '" font-family="' + family + '" font-weight="700" font-size="' + size +
    '" fill="' + color + '">' + lines.map((line, i) =>
      '<tspan x="' + x + '" y="' + (y + i * (size + 6)) + '">' + escapeXml(line) + '</tspan>').join('') + '</text>';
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

function styledVideoCard(brand, caption, kind, index, style) {
  const [background, accent, ink] = style.colors;
  const left = style.layout === 'editorial' || style.layout === 'steps';
  const x = left ? 72 : 360;
  const align = left ? 'start' : 'middle';
  const family = style.layout === 'editorial' ? 'serif' : 'sans-serif';
  const headline = svgText(caption, kind === 'closing' ? 625 : left ? 470 : 555,
    left ? 22 : 20, style.layout === 'pov' ? 54 : 48, ink, x, align, family);
  const ornaments = {
    steps: '<path d="M72 335h576M72 930h576" fill="none" stroke="' + accent + '" stroke-width="4"/>' +
      (kind === 'beat' ? svgText(String(index).padStart(2, '0'), 410, 8, 32, accent, 72, 'start') : ''),
    spotlight: '<circle cx="360" cy="630" r="308" fill="none" stroke="' + accent + '" stroke-opacity=".42" stroke-width="3"/>' +
      '<circle cx="360" cy="630" r="335" fill="none" stroke="' + accent + '" stroke-opacity=".18" stroke-width="2"/>',
    panel: '<rect x="48" y="387" width="624" height="515" rx="38" fill="' + accent + '" fill-opacity=".12"/>' +
      '<rect x="285" y="441" width="150" height="7" rx="3" fill="' + accent + '"/>',
    pov: '<path d="M54 376v-90h90m432 0h90v90m0 519v90h-90m-432 0h-90v-90" fill="none" stroke="' + accent + '" stroke-width="8"/>' +
      (kind === 'hook' ? svgText('POV', 421, 8, 37, accent) : ''),
    editorial: '<rect x="57" y="296" width="606" height="676" fill="none" stroke="' + accent + '" stroke-width="2"/>' +
      '<path d="M72 365h145" stroke="' + accent + '" stroke-width="5"/>'
  };
  return new Resvg('<svg xmlns="http://www.w3.org/2000/svg" width="720" height="1280">' +
    '<rect width="720" height="1280" fill="' + background + '"/>' + ornaments[style.layout] +
    svgText(brand, 205, 32, 25, accent, x, align) + headline + '</svg>').render().asPng();
}

async function illustrateCartoon(apiKey, workspace, brief, lines) {
  const story = lines.join(' / ');
  return Promise.allSettled(lines.map((line, index) => generateImage(apiKey, workspace, [
    'Create one portrait 2D cartoon illustration for this beat in a short brand video.',
    'Use drawn characters, bold clean outlines, flat shading, and a consistent warm editorial comic style. Follow any requested cartoon art direction from the brief.',
    'Center the main action for a 9:16 crop. Leave the lower quarter simple for captions. Use recognizable props and body language. Do not include generated text, logos, captions, a panel grid, or fake product UI.',
    'Creative brief: ' + brief,
    'Story for continuity: ' + story,
    'Illustrate only beat ' + (index + 1) + ': ' + line
  ].join('\n')))).then(results => results.map(result => {
    if (result.status === 'rejected') throw result.reason;
    return result.value;
  }));
}

function cartoonCaption(caption) {
  return new Resvg('<svg xmlns="http://www.w3.org/2000/svg" width="720" height="1280">' +
    '<rect x="42" y="882" width="636" height="274" rx="35" fill="#231a35" fill-opacity=".93"/>' +
    '<rect x="292" y="912" width="136" height="6" rx="3" fill="#ffd778"/>' +
    svgText(caption, 974, 32, 32, '#ffffff') + '</svg>').render().asPng();
}

export async function mediaRuntime(directory, file, input, stream) {
  const { stdout } = await run(ffmpeg, ['-nostdin', '-hide_banner', '-loglevel', 'error',
    '-protocol_whitelist', 'file', ...input, '-i', file, '-map', stream,
    '-progress', 'pipe:1', '-f', 'null', '-'], { cwd: directory, timeout: 60_000 });
  const elapsed = [...stdout.matchAll(/^out_time_us=(\d+)$/gm)].at(-1);
  const seconds = Number(elapsed?.[1]) / 1_000_000;
  if (!(seconds > 0)) throw new Error('Missing media runtime');
  return seconds;
}

async function renderRecording(directory, recordings, narration, duration, aspectRatio, spokenCaptions) {
  const voices = await Promise.all(narration.map(async (voice, index) => {
    const file = 'voice-' + index + '.wav';
    await writeFile(join(directory, file), voice.bytes);
    return { file, duration: await mediaRuntime(directory, file, ['-f', 'wav'], '0:a:0') };
  }));
  const speechDuration = voices.reduce((total, voice) => total + voice.duration, 0);
  const edge = Math.min(0.12, duration * 0.04);
  const available = duration - edge * 2;
  const speed = Math.max(1, speechDuration / available);
  const gap = Math.max(0, (available - speechDuration / speed) / Math.max(voices.length - 1, 1));
  // Place the hook at the start, the walkthrough in the middle, and the CTA near the end.
  let offset = edge;
  const tempo = Array.from({ length: Math.floor(Math.log2(speed)) }, () => 'atempo=2');
  tempo.push('atempo=' + (speed / 2 ** (tempo.length)).toFixed(6));
  const timing = [];
  const filters = voices.map((voice, index) => {
    timing.push([offset,offset + voice.duration / speed]);
    const delay = Math.round(offset * 1000);
    offset += voice.duration / speed + gap;
    return '[' + (index + recordings.length) + ':a]' + tempo.join(',') + ',adelay=' + delay + ':all=1[a' + index + ']';
  });
  filters.push(voices.map((_, index) => '[a' + index + ']').join('') +
    'amix=inputs=' + voices.length + ':normalize=0,apad,atrim=duration=' + duration.toFixed(6) + '[voice]');
  const [width, height] = videoFrames[aspectRatio];
  const picture = 'fps=30,scale=' + width + ':' + height +
    ':force_original_aspect_ratio=decrease:force_divisible_by=2,pad=' + width + ':' + height +
    ':(ow-iw)/2:(oh-ih)/2:color=0x191522,setsar=1';
  const videoInputs = recordings.map((_, index) => '[video' + index + ']');
  recordings.forEach((_, index) => filters.push('[' + index + ':v]' + picture + ',setpts=PTS-STARTPTS' + videoInputs[index]));
  if (recordings.length > 1) filters.push(videoInputs.join('') + 'concat=n=' + recordings.length + ':v=1:a=0[video]');
  let pictureOutput = recordings.length === 1 ? videoInputs[0] : '[video]';
  const captionInputs = [];
  if (spokenCaptions) {
    for (const [index,[start,end]] of timing.entries()) {
      const label = narration[index].caption;
      if (!label) continue;
      const file = 'spoken-' + index + '.png';
      const card = new Resvg(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 720 1280" preserveAspectRatio="xMidYMin meet">
        <rect x="60" y="154" width="600" height="240" rx="20" fill="#151515" fill-opacity=".93"/>
        ${svgText(label,204,30,29,'#ffffff')}
      </svg>`).render().asPng();
      await writeFile(join(directory,file),card);
      filters.push(`${pictureOutput}[${recordings.length + voices.length + captionInputs.length}:v]overlay=enable='between(t,${start.toFixed(3)},${end.toFixed(3)})'[spoken${index}]`);
      captionInputs.push(file);
      pictureOutput = `[spoken${index}]`;
    }
  }
  await run(ffmpeg, ['-nostdin', '-hide_banner', '-loglevel', 'error', '-protocol_whitelist', 'file',
    ...recordings.flatMap(file => ['-f', 'mov', '-enable_drefs', '0', '-i', file]),
    ...voices.flatMap(voice => ['-f', 'wav', '-i', voice.file]),
    ...captionInputs.flatMap(file => ['-f','image2','-i',file]),
    '-filter_complex_threads', '1', '-filter_complex', filters.join(';'),
    '-map', pictureOutput, '-map', '[voice]', '-c:v', 'libx264', '-threads', '2',
    '-preset', 'veryfast', '-crf', '21', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '128k',
    '-movflags', '+faststart', 'demo.mp4'], { cwd: directory, timeout: 120_000 });
  const output = join(directory, 'demo.mp4');
  if ((await stat(output)).size > maxVideoBytes) throw new Error('App demo exceeds MP4 size limit');
  return readFile(output);
}

async function renderDemo(directory, plan, screens, narration, style, illustrations = [], aspectRatio = '9:16', spokenCaptions = true) {
  const transcode = args => run(ffmpeg, ['-nostdin', '-hide_banner', '-loglevel', 'error',
    '-protocol_whitelist', 'file', ...args], { cwd: directory, timeout: 25_000 });
  const segments = [];
  for (const [index, voice] of narration.entries()) {
    const screen = screens[index - 1];
    const kind = screen ? 'screen' : index === 0 ? 'hook' : index === narration.length - 1 ? 'closing' : 'beat';
    const overlay = 'card-' + index + '.png';
    const voiceFile = 'voice-' + index + '.wav';
    const segment = 'scene-' + index + '.mkv';
    const illustration = illustrations[index];
    const caption = spokenCaptions ? voice.caption : kind === 'hook' ? plan.title : kind === 'closing' ? plan.cta : '';
    const card = illustration && !caption
      ? new Resvg('<svg xmlns="http://www.w3.org/2000/svg" width="720" height="1280"/>').render().asPng()
      : illustration ? cartoonCaption(caption) : style ? styledVideoCard(plan.brand,caption,kind,index,style)
        : demoCard(screen?.focus?.label ?? plan.brand,caption,kind);
    await writeFile(join(directory, overlay), card);
    await writeFile(join(directory, voiceFile), voice.bytes);
    const args = ['-loop', '1', '-framerate', '30', '-i', overlay, '-f', 'wav', '-i', voiceFile];
    if (illustration) {
      const file = 'illustration-' + index + '.jpg';
      await writeFile(join(directory, file), illustration);
      args.push('-loop', '1', '-framerate', '30', '-f', 'image2', '-c:v', 'mjpeg', '-i', file,
        '-filter_complex_threads', '1', '-filter_complex',
        "[2:v]scale=1440:2560:force_original_aspect_ratio=increase:force_divisible_by=2,crop=1440:2560,zoompan=z='1+min(on,150)*0.00045':x='iw/2-iw/zoom/2':y='ih/2-ih/zoom/2':d=1:s=720x1280:fps=30,setsar=1[scene];[scene][0:v]overlay[out]",
        '-map', '[out]');
    } else if (screen) {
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
      const motion = !style ? 'setsar=1'
        : "scale=1440:2560,zoompan=z='1.015+min(on,150)*" + style.motion.toFixed(5) + "':x='iw/2-iw/zoom/2':y='ih/2-ih/zoom/2':d=1:s=720x1280:fps=30,setsar=1";
      args.push('-map', '0:v:0', '-vf', motion);
    }
    await transcode([...args, '-map', '1:a:0', '-af', 'apad=pad_dur=' + (kind === 'closing' ? '2' : '0.12'),
      '-shortest', '-c:v', 'libx264', '-threads', '2', '-preset', 'veryfast',
      '-crf', '21', '-pix_fmt', 'yuv420p', '-c:a', 'pcm_s16le', '-ar', '48000', '-ac', '1', segment]);
    segments.push('file ' + segment);
  }
  await writeFile(join(directory, 'scenes.txt'), segments.join('\n') + '\n');
  const [width, height] = videoFrames[aspectRatio];
  const outputFilter = aspectRatio === '9:16' ? 'fps=30' :
    `fps=30,scale=${width}:${height}:force_original_aspect_ratio=decrease:force_divisible_by=2,pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2:color=0x191522,setsar=1`;
  await transcode(['-f', 'concat', '-safe', '1', '-i', 'scenes.txt', '-vf', outputFilter,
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

function scriptErrorMessage(error) {
  return /^(OpenAI|Anthropic) HTTP (403|404)$/.test(error.message)
    ? 'The script model is unavailable. Try a different model or try again later.'
    : 'Could not write the video script. Keep your brief and try again.';
}

const scriptRequests = new Map();

export async function handleAppDemo(request, response, url, workspace, store, apiKey, profile, anthropicKey) {
  if (request.method !== 'POST') return respond(response, 405, { error: 'Method not allowed.' });
  if (request.headers.origin !== url.origin) return respond(response, 403, { error: 'Open SocialForge to create an App demo.' });
  if (!store || !apiKey || !ffmpeg) return respond(response, 503, { error: 'App demo generation is unavailable.' });
  let input;
  try { input = await readJson(request); } catch { return respond(response, 400, { error: 'Invalid App demo request.' }); }
  const { brief, direction = '', screens = [], script, screenCapture, model = 'gpt-5-mini', videoStyle = 'auto', aspectRatio = '9:16', spokenCaptions } = input ?? {};
  const scriptOnly = url.pathname === '/api/app-demo/script';
  if (typeof brief === 'string' && brief.length > maxBriefLength) {
    return respond(response, 400, { error: 'Keep the creative brief to ' + maxBriefLength + ' characters or fewer.' });
  }
  if (!validText(brief, maxBriefLength) || !Array.isArray(screens) || screens.length > 3 || (!screens.length && (scriptOnly || script !== undefined)) ||
      (direction !== '' && !validText(direction, 300)) ||
      !screens.every(screen => typeof screen?.id === 'string' &&
        (mediaId.test(screen.id) || (workspace === 'maia' && maiaScreens.has(screen.id))) &&
        validText(screen.description, 140)) ||
      new Set(screens.map(screen => screen.id)).size !== screens.length) {
    return respond(response, 400, { error: 'Add a brief and describe each of your 1 to 3 distinct screens.' });
  }
  if (!scriptOnly && script === undefined && requiresVideoScreenCapture(brief) && (!screens.length || screenCapture !== true)) {
    return respond(response, 400, { error: 'Attach the requested screenshot or recording and confirm that it shows the app screen before rendering.' });
  }
  if (typeof videoStyle !== 'string' || !Object.hasOwn(videoStyles, videoStyle)) {
    return respond(response, 400, { error: 'Choose a supported video style.' });
  }
  if (typeof aspectRatio !== 'string' || !Object.hasOwn(videoFrames, aspectRatio)) {
    return respond(response, 400, { error: 'Choose a supported video format.' });
  }
  const style = screens.length ? undefined : videoStyles[videoStyle];
  const cartoon = !screens.length && /\b(?:cartoon|comic[- ](?:book|style)|cel[- ]shaded)\b/i.test(brief);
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
      return respond(response, 502, { error: scriptErrorMessage(error) });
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
    let recordingDuration = null;
    const recordings = [];
    if (sources.length && sources.every(source => source.type === 'video/mp4')) {
      recordingDuration = 0;
      for (const [index, source] of sources.entries()) {
        const file = 'recording-' + index + '.mp4';
        await writeFile(join(directory, file), source.bytes);
        recordingDuration += await mediaRuntime(directory, file, ['-f', 'mov', '-enable_drefs', '0'], '0:v:0');
        recordings.push(file);
      }
    }
    stage = 'script';
    const plan = script ?? await planDemo(apiKey, brief.trim(), direction.trim(), screens.map(screen => screen.description.trim()),
      profile, model, anthropicKey, style, cartoon, recordingDuration);
    const lines = [plan.title, ...plan.lines, plan.cta];
    stage = 'illustrations';
    const illustrations = cartoon ? await illustrateCartoon(apiKey, workspace, brief, lines) : [];
    stage = 'narration';
    const narration = await Promise.all(lines.map(async line => {
      try { return await narrateSpeech(apiKey, line, style); }
      catch (error) {
        if (!['Missing narration audio', 'OpenAI HTTP 404'].includes(error.message)) throw error;
        return narrate(apiKey, line);
      }
    }));
    const brand = (profile?.name || (workspace === 'maia' ? 'Maia' : plan.title)).slice(0, 70);
    stage = 'render';
    const bytes = recordingDuration
      ? await renderRecording(directory,recordings,narration,recordingDuration,aspectRatio,spokenCaptions === true)
      : await renderDemo(directory,{ ...plan, brand },sources,narration,style,illustrations,aspectRatio,spokenCaptions !== false);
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
      script: scriptErrorMessage(error),
      illustrations: 'Could not create the cartoon scenes. Try again.',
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
