import { randomUUID } from 'node:crypto';
import { readJson, respond } from './campaign-store.mjs';
import { referenceFrame, renderAdOverlay, renderStoryPhoto } from './reels.mjs';

const limits = { 'image/jpeg': 8 * 1024 * 1024, 'video/mp4': 24 * 1024 * 1024 };
const idPattern = /^[a-f0-9-]{36}$/;
const videoPosters = new Map();
const activeAdOverlays = new Set();
const storyPhotos = new Map();

export function storyPhoto(workspace, id, file) {
  const key = workspace + ':' + id;
  let prepared = storyPhotos.get(key);
  if (!prepared) {
    if (storyPhotos.size >= 12) storyPhotos.delete(storyPhotos.keys().next().value);
    prepared = renderStoryPhoto(file.bytes).then(bytes => ({ bytes, type:'image/jpeg' })).catch(error => {
      if (storyPhotos.get(key) === prepared) storyPhotos.delete(key);
      throw error;
    });
    storyPhotos.set(key, prepared);
  }
  return prepared;
}

function matchesMedia(bytes, type) {
  return type === 'image/jpeg'
    ? bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff
    : bytes.length > 12 && bytes.toString('ascii', 4, 8) === 'ftyp';
}

export function sendMedia(request, response, item) {
  const length = item.bytes.length;
  const headers = {
    'Content-Type': item.type, 'Content-Length': length, 'Cache-Control': 'private, no-store',
    'Accept-Ranges': 'bytes', 'X-Content-Type-Options': 'nosniff'
  };
  if (request.method === 'HEAD') {
    response.writeHead(200, headers).end();
    return;
  }
  const range = request.headers.range;
  if (range) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(range);
    const start = match?.[1] ? Number(match[1]) : Math.max(0, length - Number(match?.[2]));
    const end = match?.[1] && match[2] ? Math.min(length - 1, Number(match[2])) : length - 1;
    if (!match || (!match[1] && !match[2]) || !Number.isSafeInteger(start) || start > end) {
      response.writeHead(416, { 'Content-Range': 'bytes */' + length, 'Cache-Control': 'private, no-store' }).end();
      return;
    }
    response.writeHead(206, { ...headers, 'Content-Length': end - start + 1,
      'Content-Range': 'bytes ' + start + '-' + end + '/' + length }).end(item.bytes.subarray(start, end + 1));
    return;
  }
  response.writeHead(200, headers).end(item.bytes);
  return;
}

export async function handleMedia(request, response, url, workspace, store) {
  const id = url.pathname.split('/')[3];
  if (!store) return respond(response, 503, { error: 'Media requires shared workspace storage.' });
  if (id && !idPattern.test(id)) return respond(response, 404, { error: 'Media not found.' });
  if (request.method === 'GET' && !id) return respond(response, 200, { items: await store.listMedia(workspace) });
  if (['GET', 'HEAD'].includes(request.method) && id) {
    const item = await store.readMedia(workspace, id);
    if (!item) return respond(response, 404, { error: 'Media not found.' });
    if (url.searchParams.has('story')) {
      if (item.type !== 'image/jpeg') return respond(response, 415, { error: 'Choose a JPEG for a Story photo.' });
      try { return sendMedia(request,response,await storyPhoto(workspace,id,item)); }
      catch { return respond(response,422,{error:'Could not prepare this Story photo.'}); }
    }
    if (url.searchParams.has('poster')) {
      if (item.type !== 'video/mp4') return respond(response, 404, { error: 'Video not found.' });
      const key = workspace + ':' + id;
      let frame = videoPosters.get(key);
      if (!frame) {
        if (videoPosters.size >= 32) videoPosters.delete(videoPosters.keys().next().value);
        frame = referenceFrame(item);
        videoPosters.set(key, frame);
      }
      try {
        return sendMedia(request, response, { bytes: await frame, type:'image/jpeg' });
      } catch {
        if (videoPosters.get(key) === frame) videoPosters.delete(key);
        return respond(response, 422, { error: 'Could not preview this video.' });
      }
    }
    return sendMedia(request,response,item);
  }
  if (request.headers.origin !== url.origin) return respond(response, 403, { error: 'Open SocialForge to edit your media.' });
  if (request.method === 'POST' && id && url.searchParams.has('ad-overlay')) {
    let input;
    try { input = await readJson(request); }
    catch { return respond(response,400,{error:'Could not read the ad text.'}); }
    const fields = [['brand',54],['benefit',76],['cta',48]];
    if ((input?.style != null && !['panel','light','plain','sign'].includes(input.style)) || !fields.every(([key, limit]) => typeof input?.[key] === 'string' &&
        input[key].trim() && input[key].length <= limit)) {
      return respond(response,400,{error:'Enter a business name, benefit, and call to action within the limits shown.'});
    }
    const { position, font, color, size } = input;
    if ((font != null && !['auto','sans','serif','handwritten'].includes(font)) ||
        (color != null && !['auto','white','ink','green','gold'].includes(color)) ||
        (size != null && (!Number.isInteger(size) || size < 40 || size > 100))) {
      return respond(response,400,{error:'Choose a supported font, color, and size.'});
    }
    if (position != null && ![position.x,position.y].every(value => Number.isInteger(value) && value >= 0 && value <= 100)) {
      return respond(response,400,{error:'Choose a text position within the image or video.'});
    }
    if (activeAdOverlays.has(workspace)) return respond(response,409,{error:'An ad preview is already rendering.'});
    activeAdOverlays.add(workspace);
    try {
      const file = await store.readMedia(workspace,id);
      if (!file) return respond(response,404,{error:'This asset is no longer in the Media Library.'});
      const overlay = Object.fromEntries(fields.map(([key]) => [key,input[key].trim()]));
      return sendMedia(request,response,{type:file.type,bytes:await renderAdOverlay(file,{ ...overlay, style:input.style, position, font, color, size })});
    } catch (error) {
      console.warn('Ad overlay render failed:',error.code ?? error.name,String(error.stderr ?? '').slice(0,400));
      return respond(response,422,{error:'Could not render the ad text on this asset. Try a different image or video.'});
    } finally {
      activeAdOverlays.delete(workspace);
    }
  }
  if (request.method === 'DELETE' && id) {
    const result = await store.deleteMedia(workspace, id);
    return respond(response, result ? 200 : 409, result
      ? { removed: true } : { error: 'Media is missing or attached to a campaign item. Remove the attachment first.' });
  }
  if (request.method !== 'POST' || id) return respond(response, 405, { error: 'Method not allowed.' });
  const type = request.headers['content-type'];
  if (!Object.hasOwn(limits, type ?? '')) return respond(response, 415, { error: 'Choose a JPEG image or an MP4 video.' });
  if (Number(request.headers['content-length']) > limits[type]) {
    request.resume();
    return respond(response, 413, { error: 'This file is larger than the upload limit.' });
  }
  const chunks = [];
  let size = 0;
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    if (size > limits[type]) {
      request.resume();
      return respond(response, 413, { error: 'This file is larger than the upload limit.' });
    }
    chunks.push(chunk);
  }
  const bytes = Buffer.concat(chunks);
  if (!matchesMedia(bytes, type)) return respond(response, 400, { error: 'The file does not match its image or video format.' });
  let name = type === 'image/jpeg' ? 'Image' : 'Video';
  try { name = decodeURIComponent(request.headers['x-file-name'] ?? name).slice(0, 120) || name; } catch {}
  const item = await store.addMedia(workspace, randomUUID(), { name, type, bytes });
  return item ? respond(response, 201, { item })
    : respond(response, 409, { error: 'This workspace has reached its media limit. Remove unused files before uploading more.' });
}
