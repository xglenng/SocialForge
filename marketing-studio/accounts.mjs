import { createHmac, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { readJson, respond } from './campaign-store.mjs';

const derive = promisify(scrypt);
const cookieName = 'socialforge_session';
const sessionSeconds = 8 * 3600;
export const ownerWorkspace = 'embellished-studios';
export const maiaWorkspace = 'maia';

export const maiaDefaults = {
  name: 'Maia Front Desk',
  website: 'https://maia.gavakatasoftware.com/',
  audience: 'Independent tattoo and piercing studios, artists, and front-desk teams',
  offer: 'AI front desk for client conversations, artist estimates, scheduling, and deposits',
  goal: 'Drive qualified studio owners to explore the interactive demo',
  voice: 'Warm, straightforward, and respectful of the artist’s time and expertise',
  cta: 'Try the Maia demo',
  ctaUrl: 'https://maia.gavakatasoftware.com/#demo'
};

function validatedProfile(input) {
  const profile = {};
  for (const key of Object.keys(maiaDefaults)) {
    const value = input?.[key];
    if (typeof value !== 'string' || !value.trim() || value.length > 500) return null;
    profile[key] = value.trim();
  }
  for (const key of ['website', 'ctaUrl']) {
    try {
      const url = new URL(profile[key]);
      if (url.protocol !== 'https:' || url.username || url.password) return null;
      profile[key] = url.href;
    } catch { return null; }
  }
  return profile;
}

function equal(first, second) {
  const a = Buffer.from(first);
  const b = Buffer.from(second);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function createAccounts(store, username, password) {
  const secret = createHmac('sha256', store?.sessionKey ?? randomBytes(32)).update(password).digest();
  const signature = data => createHmac('sha256', secret).update(data).digest('base64url');
  const attempts = new Map();
  function identify(request) {
    const token = request.headers.cookie?.split(';').map(part => part.trim())
      .find(part => part.startsWith(cookieName + '='))?.split('=')[1];
    const [workspace, expiry, proof] = token?.split('.') ?? [];
    if ([ownerWorkspace, maiaWorkspace].includes(workspace) && Number(expiry) > Date.now() &&
        proof && equal(proof, signature(workspace + '.' + expiry))) return workspace;

    return null;
  }

  function cookie(response, workspace, secure) {
    const data = workspace + '.' + (Date.now() + sessionSeconds * 1000);
    const value = workspace ? data + '.' + signature(data) : '';
    response.setHeader('Set-Cookie', cookieName + '=' + value + '; Path=/; HttpOnly; SameSite=Lax; Max-Age=' +
      (workspace ? sessionSeconds : 0) + (secure ? '; Secure' : ''));
  }

  async function session(request, response, origin, workspace) {
    if (request.method === 'GET') {
      if (!workspace) return respond(response, 401, { error: 'Sign in to SocialForge.' });
      const profile = workspace === maiaWorkspace ? (await store?.readMaia())?.profile : null;
      if (workspace === maiaWorkspace && !profile) return respond(response, 401, { error: 'Maia is not configured.' });
      return respond(response, 200, { workspace, profile });
    }
    if (!['POST', 'DELETE'].includes(request.method) || request.headers.origin !== origin) {
      return respond(response, 403, { error: 'Open SocialForge to sign in or out.' });
    }
    if (request.method === 'DELETE') {
      cookie(response, null, origin.startsWith('https:'));
      return respond(response, 200, { signedOut: true });
    }

    let input;
    try { input = await readJson(request); } catch { return respond(response, 400, { error: 'Invalid sign-in request.' }); }
    if (typeof input?.username !== 'string' || typeof input.password !== 'string' || input.password.length > 256 || input.username.length > 128) {
      return respond(response, 400, { error: 'Enter a username and password.' });
    }

    const now = Date.now();
    for (const [id, record] of attempts) {
      if (record.expiry <= now) attempts.delete(id);
    }
    const address = request.headers['x-forwarded-for']?.split(',').at(-1).trim() ?? request.socket.remoteAddress;
    const record = attempts.get(address) ?? { count: 0, expiry: now + 300000 };
    if (record.count >= 10) return respond(response, 429, { error: 'Too many sign-in attempts. Try again in five minutes.' });
    record.count++;
    if (attempts.size < 5000 || attempts.has(address)) attempts.set(address, record);

    const login = input.username.trim().toLowerCase();
    let signedIn;
    if (login === username.toLowerCase() && equal(signature(input.password), signature(password))) signedIn = ownerWorkspace;
    else if (login === maiaWorkspace) {
      const account = await store?.readMaia();
      if (account) {
        const candidate = await derive(input.password, account.salt, 64);
        if (equal(candidate, account.password_hash)) signedIn = maiaWorkspace;
      }
    }
    if (!signedIn) return respond(response, 401, { error: 'Incorrect username or password.' });
    attempts.delete(address);
    cookie(response, signedIn, origin.startsWith('https:'));
    return respond(response, 200, { workspace: signedIn });
  }

  async function business(request, response, origin, workspace) {
    if (!workspace) return respond(response, 401, { error: 'Sign in to manage the Maia workspace.' });
    if (!store) return respond(response, 503, { error: 'Business onboarding needs shared Postgres storage.' });
    const account = await store.readMaia();
    if (request.method === 'GET') return respond(response, 200, { profile: account?.profile ?? maiaDefaults, configured: Boolean(account) });
    if (request.method !== 'PUT' || request.headers.origin !== origin) {
      return respond(response, 403, { error: 'Open SocialForge to set up Maia.' });
    }
    let input;
    try { input = await readJson(request); } catch { return respond(response, 400, { error: 'Invalid business profile.' }); }
    const profile = validatedProfile(input?.profile);
    if (!profile) return respond(response, 400, { error: 'Complete all profile fields and use HTTPS links.' });
    if (account) {
      await store.updateMaia(profile);
      return respond(response, 200, { profile, configured: true });
    }
    if (workspace !== ownerWorkspace) return respond(response, 403, { error: 'The owner must set up Maia first.' });
    if (typeof input.password !== 'string' || input.password.length < 12 || input.password.length > 256) {
      return respond(response, 400, { error: 'Choose a Maia password with 12 to 256 characters.' });
    }
    const salt = randomBytes(24).toString('base64url');
    const hash = await derive(input.password, salt, 64);
    if (!await store.createMaia(profile, salt, hash)) return respond(response, 409, { error: 'Maia is already set up. Refresh to continue.' });
    cookie(response, maiaWorkspace, origin.startsWith('https:'));
    return respond(response, 201, { profile, configured: true });
  }

  return { identify, session, business };
}
