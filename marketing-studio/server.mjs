import { createHash, timingSafeEqual } from 'node:crypto';
import { createServer } from 'node:http';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import app from './dist/server/index.js';
import { createCampaignStore } from './campaign-store.mjs';

const { PORT = '10000', SOCIALFORGE_HOST = '0.0.0.0', SOCIALFORGE_USERNAME = 'socialforge', SOCIALFORGE_PASSWORD, OPENAI_API_KEY, DATABASE_URL } = process.env;
if (!SOCIALFORGE_PASSWORD) throw new Error('Set SOCIALFORGE_PASSWORD before starting SocialForge.');

const campaignStore = DATABASE_URL ? await createCampaignStore(DATABASE_URL) : null;

const digest = value => createHash('sha256').update(value).digest();
const expected = digest(SOCIALFORGE_USERNAME + ':' + SOCIALFORGE_PASSWORD);

createServer(async (request, response) => {
  try {
    const forwardedProtocol = request.headers['x-forwarded-proto']?.split(',')[0].trim();
    const protocol = forwardedProtocol === 'https' || request.socket.encrypted ? 'https' : 'http';
    const origin = new URL(protocol + '://' + request.headers.host);
    const url = new URL(request.url, origin);
    if (url.origin !== origin.origin) {
      response.writeHead(400).end('Invalid request URL');
      return;
    }

    if (url.pathname === '/healthz' && ['GET', 'HEAD'].includes(request.method)) {
      response.writeHead(200, { 'Content-Type': 'text/plain', 'Cache-Control': 'no-store' });
      response.end(request.method === 'HEAD' ? undefined : 'OK');
      return;
    }

    const [scheme, token] = (request.headers.authorization ?? '').split(' ');
    const supplied = scheme?.toLowerCase() === 'basic' && token
      ? Buffer.from(token, 'base64')
      : Buffer.alloc(0);
    if (!timingSafeEqual(digest(supplied), expected)) {
      response.writeHead(401, {
        'WWW-Authenticate': 'Basic realm="SocialForge", charset="UTF-8"',
        'Cache-Control': 'no-store'
      }).end('Sign in to SocialForge.');
      return;
    }

    if (url.pathname === '/api/campaign-state' && campaignStore) {
      await campaignStore(request, response, origin.origin);
      return;
    }

    const headers = new Headers(request.headers);
    headers.delete('Authorization');
    const result = await app.fetch(new Request(url, { method: request.method, headers }), { OPENAI_API_KEY });
    const responseHeaders = Object.fromEntries(result.headers);
    responseHeaders['cache-control'] = 'private, no-store';
    response.writeHead(result.status, responseHeaders);
    if (!result.body || request.method === 'HEAD') {
      response.end();
      return;
    }
    await pipeline(Readable.fromWeb(result.body), response);
  } catch (error) {
    if (response.destroyed) return;
    console.error('SocialForge request failed:', error.name);
    if (!response.headersSent) response.writeHead(500, { 'Cache-Control': 'no-store' });
    response.end('SocialForge could not complete the request.');
  }
}).listen(Number(PORT), SOCIALFORGE_HOST, () => {
  console.log('SocialForge is listening on port ' + PORT);
});
