import { createHmac, timingSafeEqual } from 'node:crypto';
import { isSavedMetaAdImage } from './web/ad-reference.js';

export async function readSavedMetaAdImage(store, workspace, adUrl) {
  const saved = await store.readCompetitors(workspace);
  const ad = saved?.data?.references?.find(reference => reference.url === adUrl && isSavedMetaAdImage(reference));
  if (!ad) throw new Error('This saved Meta ad has no supported source image.');

  const stored = ad.previewMediaId && await store.readMedia(workspace, ad.previewMediaId);
  const bytes = stored?.type === 'image/jpeg' ? stored.bytes : await fetchMetaAdThumbnail(ad);
  return { ad, bytes };
}

export async function fetchMetaAdThumbnail(ad) {
  if (!isSavedMetaAdImage(ad)) throw new Error('This Meta ad has no supported source image.');
  const bytes = await fetchImage(ad.thumbnailUrl, ['image/jpeg']);
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff) {
    throw new Error('The Meta ad image is not a JPEG.');
  }
  return bytes;
}

export function isForeplayImageUrl(value) {
  try {
    const url = new URL(value);
    return url.origin === 'https://r2.foreplay.co' && !url.username && !url.password;
  } catch {
    return false;
  }
}

function referenceSignature(apiKey, workspace, payload) {
  return createHmac('sha256', apiKey)
    .update(JSON.stringify(['foreplay-image-reference', workspace, payload])).digest();
}

export function signForeplayImageReference(apiKey, workspace, url) {
  const payload = Buffer.from(JSON.stringify({ url, expires: Date.now() + 15 * 60 * 1000 })).toString('base64url');
  return payload + '.' + referenceSignature(apiKey, workspace, payload).toString('base64url');
}

export async function readForeplayImageReference(apiKey, workspace, token) {
  const match = typeof token === 'string' && /^([A-Za-z0-9_-]{1,8192})\.([A-Za-z0-9_-]{43})$/.exec(token);
  if (!match || !timingSafeEqual(referenceSignature(apiKey, workspace, match[1]), Buffer.from(match[2], 'base64url'))) {
    throw new Error('Invalid ad image reference.');
  }
  const { url, expires } = JSON.parse(Buffer.from(match[1], 'base64url').toString());
  if (Date.now() >= expires || !isForeplayImageUrl(url)) throw new Error('The ad image reference is unavailable.');
  return fetchImage(url, ['image/jpeg', 'image/png', 'image/webp']);
}

async function fetchImage(url, types) {
  const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(10000) });
  const maxBytes = 8 * 1024 * 1024;
  if (!response.ok || !response.body || !types.includes(response.headers.get('content-type')?.split(';')[0]) ||
      Number(response.headers.get('content-length')) > maxBytes) {
    await response.body?.cancel();
    throw new Error('The reference image is unavailable.');
  }
  const chunks = [];
  let length = 0;
  for await (const chunk of response.body) {
    length += chunk.length;
    if (length > maxBytes) throw new Error('The reference image is too large.');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}
