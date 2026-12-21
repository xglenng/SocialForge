import { socialForgeDemoFrame } from './product-demo-frames.mjs';
import { videoSoundtrack } from './video-soundtrack.mjs';
import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import ffmpeg from 'ffmpeg-static';
import { Resvg } from '@resvg/resvg-js';
import { reelCreditCost, reelDurations } from './web/campaign-refresh.js';
import { creditCosts, readJson, respond } from './campaign-store.mjs';

const run = promisify(execFile);
const maxVideoBytes = 24 * 1024 * 1024;
const signFont = fileURLToPath(new URL('./assets/fonts/Kalam-Bold.ttf',import.meta.url));
const mediaId = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;
const escapeXml = value => value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
let rendering = false;

function wrapLines(text, width) {
  const lines = [];
  let line = '';
  for (const word of text.trim().split(/\s+/)) {
    for (let offset = 0; offset < word.length; offset += width) {
      const part = word.slice(offset, offset + width);
      if (line && line.length + part.length + 1 > width) {
        lines.push(line);
        line = '';
      }
      line += (line ? ' ' : '') + part;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function titleCard(text, { background, top, fontSize, width, plateColor = "#112c22", center = 360, plateWidth = 624 }) {
  const lines = wrapLines(text, width);
  const height = lines.length * (fontSize + 10) + 38;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="720" height="1280">
    ${background ? '<rect width="720" height="1280" fill="#15543e"/><path d="M0 400L720 120V0H0Z" fill="#1c644d"/>' : ''}
    <rect x="${center - plateWidth / 2}" y="${top - fontSize - 8}" width="${plateWidth}" height="${height}" rx="22" fill="${plateColor}" fill-opacity=".9"/>
    <text x="${center}" y="${top}" fill="#fff" text-anchor="middle" font-family="sans-serif" font-weight="700" font-size="${fontSize}">
      ${lines.map((line, i) => `<tspan x="${center}" y="${top + i * (fontSize + 10)}">${escapeXml(line)}</tspan>`).join('')}
    </text>
    </svg>`;
  return new Resvg(svg).render().asPng();
}

export async function renderReel(item, { hook, caption, closing, seconds }) {
  const directory = await mkdtemp(join(tmpdir(), 'socialforge-reel-'));
  try {
    const still = item.type === 'image/jpeg';
    const source = join(directory, still ? 'source.jpg' : 'source.mp4');
    const hookPath = join(directory, 'hook.png');
    const captionPath = join(directory, 'caption.png');
    const closingPath = join(directory, 'closing.png');
    const output = join(directory, 'reel.mp4');
    await Promise.all([
      writeFile(source, item.bytes),
      writeFile(hookPath, titleCard(hook, { top: 225, fontSize: 44, width: 23 })),
      writeFile(captionPath, caption
        ? titleCard(caption, { top: 995, fontSize: 31, width: 34 })
        : new Resvg('<svg xmlns="http://www.w3.org/2000/svg" width="720" height="1280"/>').render().asPng()),
      writeFile(closingPath, titleCard(closing, { background: true, top: 590, fontSize: 51, width: 19 }))
    ]);
    const soundtrack = join(directory, 'soundtrack.wav');
    await writeFile(soundtrack, videoSoundtrack(seconds).bytes);
    const end = seconds - 3;
    const filter = [
      `[0:v]scale=720:1280:force_original_aspect_ratio=decrease:force_divisible_by=2,pad=720:1280:(ow-iw)/2:(oh-ih)/2:color=0x15543e,setsar=1,fps=24,tpad=stop_mode=clone:stop_duration=${end},trim=duration=${end},setpts=PTS-STARTPTS[base]`,
      "[base][1:v]overlay=shortest=1:enable='lt(t,3)'[hooked]",
      "[hooked][2:v]overlay=shortest=1:enable='gte(t,3)',format=yuv420p[body]",
      '[3:v]fps=24,setsar=1,format=yuv420p,trim=duration=3,setpts=PTS-STARTPTS[close]',
      '[body][close]concat=n=2:v=1:a=0[out]'
    ].join(';');
    const frameInput = path => ['-loop', '1', '-framerate', '24', '-i', path];
    await run(ffmpeg, [
      '-hide_banner', '-loglevel', 'error', '-nostdin', '-max_alloc', '67108864', '-filter_complex_threads', '1',
      '-threads', '1', '-protocol_whitelist', 'file', '-f', still ? 'image2' : 'mov',
      ...(still ? frameInput(source) : ['-i', source]),
      ...frameInput(hookPath), ...frameInput(captionPath), ...frameInput(closingPath),
      '-protocol_whitelist', 'file', '-f', 'wav', '-i', soundtrack,
      '-filter_complex', filter, '-map', '[out]', '-map_metadata', '-1', '-map', '4:a:0', '-c:a', 'aac', '-t', String(seconds),
      '-c:v', 'libx264', '-threads', '2', '-preset', 'veryfast', '-crf', '22', '-maxrate', '3M', '-bufsize', '6M',
      '-movflags', '+faststart', output
    ], { timeout: 65000, maxBuffer: 128 * 1024 });
    if ((await stat(output)).size > maxVideoBytes) throw new Error('Reel exceeds the Media Library size limit.');
    return await readFile(output);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

export async function handleReels(request, response, url, workspace, store) {
  if (request.method !== 'POST') return respond(response, 405, { error: 'Method not allowed.' });
  if (request.headers.origin !== url.origin) return respond(response, 403, { error: 'Open SocialForge to build a Reel.' });
  if (!store || !ffmpeg) return respond(response, 503, { error: 'Reel rendering is unavailable.' });
  if (rendering) return respond(response, 429, { error: 'A Reel is already rendering. Wait a moment and try again.' });
  rendering = true;
  try {
    let input;
    try { input = await readJson(request); } catch { return respond(response, 400, { error: 'Invalid Reel request.' }); }
    if (!input || typeof input.sourceId !== 'string' || !mediaId.test(input.sourceId) || !reelDurations.includes(input.seconds) ||
        ![['hook', 80], ['caption', 66], ['closing', 60]].every(([field, limit]) =>
          typeof input[field] === 'string' && input[field].length <= limit && !/[\u0000-\u001f]/.test(input[field])) ||
        !input.hook.trim() || !input.closing.trim()) {
      return respond(response, 400, { error: 'Choose source media, a duration, a hook, and a closing line.' });
    }
    const source = await store.readMedia(workspace, input.sourceId);
    if (!source || !['image/jpeg', 'video/mp4'].includes(source.type)) {
      return respond(response, 404, { error: 'Choose a JPEG or MP4 from this workspace’s Media Library.' });
    }
    const cost = reelCreditCost(input.seconds, creditCosts.image);
    const reservation = await store.reserveGeneration(workspace, cost);
    if (!reservation) return respond(response, 429, { error: 'You need ' + cost + ' credits to render this Reel.' });
    let item;
    try {
      const bytes = await renderReel(source, input);
      item = await store.addMedia(workspace, randomUUID(), {
        name: 'Reel · ' + input.hook.slice(0, 70) + '.mp4', type: 'video/mp4', bytes
      });
    } finally {
      await store.settleGeneration(workspace, reservation, item ? cost : 0);
    }
    if (!item) return respond(response, 409, { error: 'Make room in the Media Library before building another Reel.' });
    return respond(response, 201, { item });
  } catch (error) {
    console.warn('Reel rendering failed:', error.code ?? error.name);
    return respond(response, 422, { error: 'Could not render this file. Try a shorter or different MP4 or JPEG.' });
  } finally {
    rendering = false;
  }
}

export const cleanVideoDirection = 'Use plain backdrops and unmarked props. Keep screens, signs, posters, labels, logos, lettering, subtitles, and typography out of frame. Text will be added in editing.';

export { parseVideoCaptions } from './web/video-captions.js';

export const storyReelSegments = {
  5:[5], 7:[7], 10:[10], 15:[5,5,5], 20:[10,10], 25:[12,13], 30:[15,15]
};

function dashboardOverlay(title, rows) {
  const lines = rows.map((row,index) => {
    const y = 315 + index * 77;
    return `<rect x="101" y="${y - 39}" width="518" height="62" rx="10" fill="#edf2fa"/>
      <circle cx="128" cy="${y - 7}" r="6" fill="#26705c"/>
      <text x="151" y="${y}" font-size="25">${escapeXml(row)}</text>`;
  }).join('');
  return new Resvg(`<svg xmlns="http://www.w3.org/2000/svg" width="720" height="1280">
    <rect x="62" y="143" width="596" height="${186 + rows.length * 77}" rx="24" fill="#fafdff"/>
    <g font-family="sans-serif" font-weight="700" fill="#172338">
      <text x="101" y="229" font-size="30">${escapeXml(title)}</text>${lines}
    </g>
    <rect x="101" y="251" width="518" height="5" rx="2" fill="#3265d6"/>
  </svg>`).render().asPng();
}

export async function renderAdOverlay(item, { brand, benefit, cta, style, position, font, color, size }) {
  const video = item.type === 'video/mp4';
  const directory = await mkdtemp(join(tmpdir(),'socialforge-ad-overlay-'));
  try {
    const source = join(directory,video ? 'source.mp4' : 'source.jpg');
    const overlay = join(directory,'overlay.png');
    const output = join(directory,video ? 'ad.mp4' : 'ad.jpg');
    const sign = style === 'sign';
    const light = style === 'light';
    const transparent = sign || style === 'plain';
    const family = ({ sans:'DejaVu Sans, sans-serif', serif:'serif', handwritten:'Kalam' })[font] ||
      (sign ? 'Kalam' : 'sans-serif');
    const selectedColor = ({ white:'#ffffff', ink:'#1a1a1a', green:'#163d2f', gold:'#ffd163' })[color];
    const accent = selectedColor || (sign || light ? '#163d2f' : '#d8ebbd');
    const headline = selectedColor || (sign || light ? '#271b14' : '#ffffff');
    const brandLines = wrapLines(brand,36);
    const lines = wrapLines(benefit,sign ? 26 : 28);
    const ctaLines = wrapLines(cta,34);
    const benefitY = sign ? 132 : 112;
    const leading = sign ? 55 : 47;
    const ctaY = benefitY + lines.length * leading + (sign ? 19 : 20);
    const height = ctaY + ctaLines.length * 32 + (sign ? 37 : 15);
    const text = (value,y,size,color,angle=0) => {
      const width = [...value].reduce((total,letter) => total + (/[MW@%&]|[^\u0000-\u00ff]/u.test(letter) ? 1 : .66),0);
      const x = sign ? 360 : 72;
      return `<text x="${x}" y="${y}" transform="rotate(${angle} ${x} ${y})" font-size="${Math.min(size,Math.floor(568/width))}" fill="${color}">${escapeXml(value)}</text>`;
    };
    const png = new Resvg(`<svg xmlns="http://www.w3.org/2000/svg" width="720" height="${height}">
      ${transparent ? '' : '<rect x="36" width="648" height="'+height+'" rx="24" fill="'+(light ? '#fffdf7' : '#151c19')+'" fill-opacity=".96"/>'}
      <g font-family="${family}" font-weight="bold"
         text-anchor="${sign ? 'middle' : 'start'}" fill-opacity="${sign ? '.96' : '1'}">
        ${brandLines.map((line,i) => text(line,46+i*30,sign ? 36 : 24,accent,sign ? -1 : 0)).join('')}
        ${lines.map((line,i) => text(line,benefitY+i*leading,sign ? 49 : 39,headline,sign ? (i % 2 ? -.8 : .8) : 0)).join('')}
        ${ctaLines.map((line,i) => text(line,ctaY+i*32,sign ? 33 : 26,accent,sign ? 1 : 0)).join('')}
      </g>
    </svg>`,family === 'Kalam' ? { font:{ fontFiles:[signFont] } } : undefined).render().asPng();
    await Promise.all([writeFile(source,item.bytes),writeFile(overlay,png)]);
    const input = ['-threads','1','-protocol_whitelist','file','-f',video ? 'mov' : 'image2','-i',source];
    const { stderr } = await run(ffmpeg,[
      '-hide_banner','-nostdin',...input,'-map','0:v:0','-frames:v','1','-f','null','-'
    ],{timeout:12000,maxBuffer:128*1024});
    const dimensions = [...stderr.matchAll(/Video:[^\n]*?\b(\d{2,5})x(\d{2,5})\b/g)].at(-1);
    if (!dimensions) throw new Error('Ad overlay media dimensions are unavailable.');
    const [frameWidth,frameHeight] = dimensions.slice(1).map(Number);
    const width = Math.floor(Math.min(frameWidth * (size == null ? (position && position.x !== 50 ? .8 : 1) : size / 100),frameHeight * 1.65,frameHeight * 650 / height) / 2) * 2;
    const x = position ? `(W-w)*${position.x / 100}` : '(W-w)/2';
    const y = position ? `(H-h)*${.06 + position.y * .0088}` : `H-h-H*${sign ? .09 : .12}`;
    await run(ffmpeg,[
      '-hide_banner','-loglevel','error','-nostdin','-filter_complex_threads','1',...input,
      '-threads','1','-f','image2','-i',overlay,
      '-filter_complex',`[1:v]scale=${width}:-2[plate];[0:v][plate]overlay=x=${x}:y=${y}[out]`,
      '-map','[out]',...(video ? ['-map','0:a:0?','-c:a','aac','-b:a','128k','-c:v','libx264',
        '-pix_fmt','yuv420p','-threads','2','-preset','veryfast','-crf','22','-maxrate','2M','-bufsize','4M','-movflags','+faststart']
        : ['-frames:v','1','-c:v','mjpeg','-q:v','2','-update','1']),
      '-map_metadata','-1',output
    ],{timeout:65000,maxBuffer:128*1024});
    if ((await stat(output)).size > (video ? maxVideoBytes : 8 * 1024 * 1024)) {
      throw new Error('The styled ad exceeds the Media Library size limit.');
    }
    return await readFile(output);
  } finally {
    await rm(directory,{recursive:true,force:true});
  }
}

export async function renderStoryPhoto(bytes) {
  const directory = await mkdtemp(join(tmpdir(), 'socialforge-story-photo-'));
  try {
    const source = join(directory, 'source.jpg');
    const output = join(directory, 'story.jpg');
    await writeFile(source, bytes);
    // Reserve space for Story controls and leave room around artwork with edge-to-edge text.
    await run(ffmpeg, [
      '-hide_banner','-loglevel','error','-nostdin','-max_alloc','67108864','-filter_threads','1',
      '-threads','1','-protocol_whitelist','file','-f','image2','-i',source,
      '-vf','scale=960:1440:force_original_aspect_ratio=decrease:force_divisible_by=2,pad=1080:1920:(ow-iw)/2:(oh-ih)/2:color=0x151515,setsar=1',
      '-frames:v','1','-c:v','mjpeg','-threads','1','-q:v','2','-update','1',output
    ], { timeout:12000,maxBuffer:128*1024 });
    return await readFile(output);
  } finally {
    await rm(directory,{recursive:true,force:true});
  }
}

export async function renderProductReferenceReel(media, overlay, seconds) {
  const directory = await mkdtemp(join(tmpdir(), 'socialforge-product-reference-'));
  try {
    const video = media.type === 'video/mp4';
    const source = join(directory, video ? 'product.mp4' : 'product.jpg');
    const backdrop = join(directory, 'backdrop.png');
    const output = join(directory, 'product-reel.mp4');
    const headline = wrapLines(overlay.headline, 24).slice(0, 3)
      .map((line, i) => `<text y="${210 + i * 58}" font-size="48">${escapeXml(line)}</text>`).join('');
    const art = new Resvg(`<svg xmlns="http://www.w3.org/2000/svg" width="720" height="1280">
      <rect width="720" height="1280" fill="#ffcf54"/>
      <rect x="54" y="374" width="612" height="668" rx="24" fill="#fffaf5"/>
      <g font-family="sans-serif" font-weight="700" text-anchor="middle" fill="#27231f">
        <g transform="translate(360)"><text y="126" font-size="28">${escapeXml(overlay.brand)}</text>${headline}</g>
        <rect x="80" y="1090" width="560" height="90" rx="26" fill="#27231f"/>
        <text x="360" y="1147" font-size="30" fill="#fff0dd">${escapeXml(overlay.cta)}</text>
      </g>
    </svg>`).render().asPng();
    await Promise.all([writeFile(source, media.bytes), writeFile(backdrop, art)]);
    await run(ffmpeg, [
      '-hide_banner','-loglevel','error','-nostdin','-filter_complex_threads','1',
      '-loop','1','-framerate','24','-i',backdrop,
      ...(video ? ['-stream_loop','-1','-protocol_whitelist','file','-f','mov'] : ['-loop','1','-framerate','24']),
      '-i',source, '-filter_complex',
      "[1:v]fps=24,setpts=PTS-STARTPTS,scale=568:620:force_original_aspect_ratio=decrease:force_divisible_by=2,setsar=1[screen];[0:v][screen]overlay=x=(W-w)/2:y='708-h/2+32*max(0,1-t*3)',format=yuv420p[out]",
      '-map','[out]','-an','-t',String(seconds),'-c:v','libx264','-threads','2','-preset','veryfast','-movflags','+faststart',output
    ], { timeout:45000,maxBuffer:128*1024 });
    const captions = overlay.captions ?? [];
    const productCallouts = (overlay.dashboardRows ?? []).map((text, index) => ({
      text, center: index % 2 ? 490 : 230, top: [470, 660, 870][index],
      timing: `gte(t,${1.5 + index * 2.3})*lt(t,${3.5 + index * 2.3})`
    }));
    return await assembleStoryClips([{ bytes: await readFile(output) }], null, { captions, productCallouts }, seconds, [seconds]);
  } finally {
    await rm(directory,{recursive:true,force:true});
  }
}

export async function assembleStoryClips(clips, audio, overlay, seconds = 15, durations = storyReelSegments[seconds], preserveFrame = false) {
  if (!ffmpeg || !durations || clips.length !== durations.length) throw new Error('The Reel footage is incomplete.');
  const directory = await mkdtemp(join(tmpdir(), 'socialforge-story-clips-'));
  try {
    const inputs = clips.map((_, slot) => join(directory, slot + '.mp4'));
    await Promise.all(inputs.map((path, slot) => writeFile(path, clips[slot].bytes)));
    const audioPath = join(directory,'soundtrack');
    const output = join(directory, 'reel.mp4');
    const framing = preserveFrame ? 'scale=trunc(iw/2)*2:trunc(ih/2)*2' :
      'scale=720:1280:force_original_aspect_ratio=increase,crop=720:1280';
    const filters = inputs.map((_, slot) =>
      `[${slot}:v]${overlay?.recordingSlots?.[slot] ? "scale=720:1280:force_original_aspect_ratio=decrease:force_divisible_by=2,pad=720:1280:(ow-iw)/2:(oh-ih)/2:color=black" : framing},setsar=1,fps=24,format=yuv420p,tpad=stop_mode=clone:stop_duration=${durations[slot]},trim=duration=${durations[slot]},setpts=PTS-STARTPTS[v${slot}]`);
    const hasAudio = audio ? [] : await Promise.all(inputs.map(async path => {
      try {
        const { stderr } = await run(ffmpeg,['-hide_banner','-nostdin','-protocol_whitelist','file','-f','mov','-i',path,
          '-map','0:a:0','-af','volumedetect','-f','null','-'], { timeout:5000 });
        const peak = stderr.match(/max_volume: (-?[\d.]+) dB/);
        return Boolean(peak && Number(peak[1]) > -60);
      } catch (error) {
        if (error.stderr?.includes('matches no streams')) return false;
        throw error;
      }
    }));
    const nativeAudio = hasAudio.some(Boolean);
    if (!audio && !nativeAudio) audio = videoSoundtrack(seconds);
    if (audio) await writeFile(audioPath,audio.bytes);
    if (nativeAudio) {
      for (const [slot, present] of hasAudio.entries()) {
        const source = present ? `[${slot}:a:0]aresample=48000,aformat=channel_layouts=stereo,apad` : 'anullsrc=r=48000:cl=stereo';
        filters.push(`${source},atrim=duration=${durations[slot]},asetpts=PTS-STARTPTS[a${slot}]`);
      }
      filters.push(hasAudio.map((_,slot) => `[v${slot}][a${slot}]`).join('') + `concat=n=${inputs.length}:v=1:a=1[out][sound]`);
    } else {
      filters.push(inputs.map((_,slot) => `[v${slot}]`).join('') + `concat=n=${inputs.length}:v=1:a=0[out]`);
    }
    const overlayInputs = [];
    let videoOutput = 'out';
    const upperDashboard = overlay?.layout === 'upper_dashboard' ||
      (!overlay?.layout && Array.isArray(overlay?.dashboardRows));
    if (upperDashboard) {
      // Replace the entire graphics region so generated marks cannot show between overlays.
      filters.push('[out]drawbox=x=0:y=0:w=iw:h=680:color=0xEEE9DF:t=fill[clean]');
      videoOutput = 'clean';
    }
    const presenterDemo = overlay?.layout === 'presenter_demo';
    const graphics = presenterDemo ? [
      {text:overlay.dashboardRows?.[0] || 'Start with an idea',top:135,fontSize:34,width:27,timing:'gte(t,0.5)*lt(t,2.8)'},
      {text:overlay.dashboardRows?.[1] || 'Plan your next posts',top:135,fontSize:34,width:27,timing:'gte(t,2.8)*lt(t,4.5)'},
      {demo:'create',timing:'gte(t,4.5)*lt(t,5.75)'},
      {demo:'review',timing:'gte(t,5.75)*lt(t,7)'}
    ] : [];
    for (const {text,top,fontSize,width,timing,dashboard,demo,center,plateWidth} of [
      {text:[overlay?.brand,overlay?.headline].filter(Boolean).join(' · '),top:overlay?.storyEndCard && overlay.endCardCompact ? 260 : overlay?.layout === 'full_frame' || presenterDemo ? 950 : 190,fontSize:36,width:27,timing:overlay?.storyEndCard ? `gte(t,${seconds-overlay.endDuration})` : `lt(t,${Math.min(4,seconds - 2)})`},
      ...(upperDashboard && overlay.dashboardTitle ? [{
        text:overlay.dashboardTitle,dashboard:true,timing:`gte(t,4)*lt(t,${seconds - 2})`
      }] : []),
      ...graphics,
      ...(overlay?.productCallouts ?? []).map(callout => ({ ...callout, fontSize:24, width:23, plateWidth:320 })),
      {text:overlay?.cta,top:overlay?.storyEndCard && overlay.endCardCompact ? 1050 : upperDashboard ? 190 : 950,fontSize:48,width:20,timing:overlay?.storyEndCard ? `gte(t,${seconds-overlay.endDuration})` : presenterDemo ? 'gte(t,7)' :`gte(t,${seconds - Math.min(upperDashboard ? 2 : 3,seconds / 2)})`},
      ...(overlay?.captions ?? []).map(({text,start,end,top}) =>
        ({text,top:top ?? (overlay?.storyEndCard ? 1030 : 760),fontSize:34,width:29,timing:`gte(t,${start})*lt(t,${end})`}))
    ]) {
      if (!text && !demo) continue;
      const path = join(directory,'overlay-' + overlayInputs.length + '.png');
      await writeFile(path,demo ? socialForgeDemoFrame(demo === 'review') :
        dashboard ? dashboardOverlay(text, overlay.dashboardRows) : titleCard(text,{top,fontSize,width,center,plateWidth,plateColor:overlay?.neutralCaptions || center ? '#151515' : undefined}));
      const inputIndex = inputs.length + Number(Boolean(audio)) + overlayInputs.length;
      const next = 'overlay' + overlayInputs.length;
      filters.push(`[${videoOutput}][${inputIndex}:v]overlay=enable='${timing}'[${next}]`);
      overlayInputs.push(path);
      videoOutput = next;
    }
    const audioInput = audio ? ['-threads','1','-protocol_whitelist','file','-f',audio.format,'-i',audioPath] : [];
    const encodeAudio = ['-c:a','aac','-b:a','160k','-ac','2'];
    const audioOutput = audio
      ? ['-map',inputs.length + ':a:0','-af',`aresample=48000,apad=whole_dur=${seconds},atrim=duration=${seconds}`,...encodeAudio]
      : ['-map','[sound]',...encodeAudio];
    await run(ffmpeg, [
      '-hide_banner', '-loglevel', 'error', '-nostdin', '-max_alloc', '67108864', '-filter_complex_threads', '1',
      ...inputs.flatMap(path => ['-threads','1','-protocol_whitelist','file','-f','mov','-i',path]),
      ...audioInput,
      ...overlayInputs.flatMap(path => ['-threads','1','-protocol_whitelist','file','-f','image2','-i',path]),
      '-filter_complex', filters.join(';'),
      '-map','[' + videoOutput + ']',...audioOutput,'-map_metadata','-1','-t',String(seconds),'-c:v','libx264','-threads','2',
      '-preset','veryfast','-crf','22','-maxrate','3M','-bufsize','6M','-movflags','+faststart',output
    ], { timeout:65000, maxBuffer:128 * 1024 });
    if ((await stat(output)).size > maxVideoBytes) throw new Error('Reel exceeds the Media Library size limit.');
    return await readFile(output);
  } finally {
    await rm(directory,{recursive:true,force:true});
  }
}


export async function readReferenceFrame(store, workspace, id, portrait = false) {
  if (typeof id !== 'string' || !mediaId.test(id)) throw new Error('Choose a JPEG or MP4 reference.');
  const item = await store.readMedia(workspace,id);
  return referenceFrame(item,portrait);
}

export async function readReferenceRequest(request, fields) {
  const contentType = request.headers['content-type'] ?? '';
  if (!contentType.startsWith('multipart/form-data;')) return readJson(request);
  const limit = (fields ? 40 : 24) * 1024 * 1024 + 16384;
  const chunks = [];
  let size = 0;
  for await (const chunk of request.iterator({destroyOnReturn:false})) {
    size += chunk.length;
    if (size > limit) {
      request.resume();
      throw new Error('Use a JPEG up to 8 MB or an MP4 up to 24 MB.');
    }
    chunks.push(chunk);
  }
  const form = await new Response(Buffer.concat(chunks,size),{headers:{'Content-Type':contentType}}).formData();
  const input = JSON.parse(form.get('input'));
  const references = {};
  for (const {name, type} of fields ?? [{name:'reference'}]) {
    const file = form.get(name);
    if (!file && fields) continue;
    const fileLimit = file?.type === 'image/jpeg' ? 8 : file?.type === 'video/mp4' ? 24 : 0;
    if (!fileLimit || (type && file.type !== type) || !file.size || file.size > fileLimit * 1024 * 1024) {
      throw new Error('Use a JPEG up to 8 MB or an MP4 up to 24 MB.');
    }
    const bytes = Buffer.from(await file.arrayBuffer());
    if (file.type === 'image/jpeg' ? bytes[0] !== 255 || bytes[1] !== 216 || bytes[2] !== 255 : bytes.toString('ascii',4,8) !== 'ftyp') {
      throw new Error('The reference file does not match its format.');
    }
    references[name] = {type:file.type,bytes};
  }
  return fields ? {...input,files:references} : {...input,reference:references.reference};
}

export async function referenceFrame(item, portrait = false, timestamp = 0) {
  if (!item || !['image/jpeg','video/mp4'].includes(item.type)) throw new Error('The reference could not be found in your Media Library.');
  if (!portrait && item.type === 'image/jpeg') return item.bytes;
  if (!ffmpeg) throw new Error('Reference processing is unavailable.');
  const directory = await mkdtemp(join(tmpdir(),'socialforge-reference-'));
  try {
    const source = join(directory,item.type === 'video/mp4' ? 'reference.mp4' : 'reference.jpg');
    const output = join(directory,'frame.jpg');
    await writeFile(source,item.bytes);
    const filters = portrait
      ? 'scale=720:1280:force_original_aspect_ratio=decrease,pad=720:1280:(ow-iw)/2:(oh-ih)/2:color=black,setsar=1'
      : "scale='min(960,iw)':'min(960,ih)':force_original_aspect_ratio=decrease,setsar=1";
    await run(ffmpeg,[
      '-hide_banner','-loglevel','error','-nostdin','-max_alloc','67108864','-filter_threads','1',
      '-threads','1','-protocol_whitelist','file','-f',item.type === 'video/mp4' ? 'mov' : 'image2','-i',source,
      ...(timestamp ? ['-ss', String(timestamp)] : []),'-map','0:v:0','-frames:v','1','-vf',filters,'-c:v','mjpeg','-threads','1','-q:v','3','-update','1',output
    ],{timeout:12000,maxBuffer:128*1024});
    return await readFile(output);
  } catch {
    throw new Error('Could not read a frame from this reference. Try another JPEG or MP4.');
  } finally {
    await rm(directory,{recursive:true,force:true});
  }
}


export async function recipeImageJpeg(bytes) {
  if (bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return bytes;
  const png = bytes.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex'));
  const webp = bytes.toString('ascii',0,4) === 'RIFF' && bytes.toString('ascii',8,12) === 'WEBP';
  if (!png && !webp) throw new Error('Generation returned an unsupported image format.');
  const directory = await mkdtemp(join(tmpdir(),'socialforge-recipe-image-'));
  try {
    const source = join(directory,png?'image.png':'image.webp');
    const output = join(directory,'image.jpg');
    await writeFile(source,bytes);
    await run(ffmpeg,['-v','error','-nostdin','-max_alloc','67108864','-threads','1','-protocol_whitelist','file',
      '-f','image2','-i',source,'-frames:v','1','-c:v','mjpeg','-threads','1','-q:v','3','-update','1',output],{timeout:10000});
    return await readFile(output);
  } finally { await rm(directory,{recursive:true,force:true}); }
}
