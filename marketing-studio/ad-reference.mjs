import { isSavedMetaAdImage } from './web/ad-reference.js';

export async function readSavedMetaAdImage(store, workspace, adUrl) {
  const saved = await store.readCompetitors(workspace);
  const ad = saved?.data?.references?.find(reference => reference.url === adUrl && isSavedMetaAdImage(reference));
  if (!ad) throw new Error('This saved Meta ad has no supported source image.');

  const response = await fetch(ad.thumbnailUrl, { redirect: 'error', signal: AbortSignal.timeout(10000) });
  const maxBytes = 8 * 1024 * 1024;
  if (!response.ok || !response.body || response.headers.get('content-type')?.split(';')[0] !== 'image/jpeg' ||
      Number(response.headers.get('content-length')) > maxBytes) {
    await response.body?.cancel();
    throw new Error('The Meta ad image is unavailable.');
  }
  const chunks = [];
  let length = 0;
  for await (const chunk of response.body) {
    length += chunk.length;
    if (length > maxBytes) throw new Error('The Meta ad image is too large.');
    chunks.push(chunk);
  }
  const bytes = Buffer.concat(chunks);
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff) {
    throw new Error('The Meta ad image is not a JPEG.');
  }
  return { ad, bytes };
}
