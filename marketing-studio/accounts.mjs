import { createHash, createHmac, randomBytes, randomUUID, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { readJson, respond } from './campaign-store.mjs';
import { signupEmail } from './signup-email.mjs';

const derive = promisify(scrypt);
const cookieName = 'socialforge_session';
const sessionSeconds = 8 * 3600;
export const ownerWorkspace = 'embellished-studios';
export const maiaWorkspace = 'maia';
const isBusiness = workspace => /^biz-[a-f0-9-]{36}$/.test(workspace ?? '');
const emailInput = value => typeof value === 'string' ? value.trim().toLowerCase() : '';
const validEmail = email => email.length <= 254 && /^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/.test(email);
const validPassword = value => typeof value === 'string' && value.length >= 12 && value.length <= 256;
const inviteHash = token => createHash('sha256').update(token).digest('hex');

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

function validatedProfile(input, optionalLinks = false) {
  const profile = {};
  for (const key of Object.keys(maiaDefaults)) {
    const link = key === 'website' || key === 'ctaUrl';
    const value = input?.[key] ?? (optionalLinks && link ? '' : undefined);
    if (optionalLinks && link && typeof value === 'string' && !value.trim()) {
      profile[key] = '';
      continue;
    }
    if (typeof value !== 'string' || !value.trim() || value.length > 500) return null;
    profile[key] = value.trim();
  }
  if (input?.themes !== undefined) {
    if (typeof input.themes !== 'string' || input.themes.length > 500) return null;
    if (input.themes.trim()) profile.themes = input.themes.trim();
  }
  if (input?.businessType !== undefined) {
    if (!['products', 'services', 'software', 'mixed'].includes(input.businessType)) return null;
    profile.businessType = input.businessType;
  }
  for (const key of ['website', 'ctaUrl']) {
    if (!profile[key]) continue;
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

export function createAccounts(store, username, password, localSetup = false, emailConfig = {}) {
  const secret = createHmac('sha256', store?.sessionKey ?? randomBytes(32)).update(password ?? '').digest();
  const signature = data => createHmac('sha256', secret).update(data).digest('base64url');
  const attempts = new Map();
  let publicOrigin;
  try {
    const url = new URL(emailConfig.publicUrl);
    if (url.protocol === 'https:' && !url.username && !url.password) publicOrigin = url.origin;
  } catch { /* Account email requires a configured HTTPS URL. */ }
  function sessionClaims(request) {
    const token = request.headers.cookie?.split(';').map(part => part.trim())
      .find(part => part.startsWith(cookieName + '='))?.split('=')[1];
    const parts = token?.split('.') ?? [];
    if (parts.length !== 3 && parts.length !== 4) return null;
    const proof = parts.pop();
    const [workspace, expiry, identity] = parts;
    if (!([ownerWorkspace, maiaWorkspace].includes(workspace) || isBusiness(workspace)) ||
        !(Number(expiry) > Date.now()) || !equal(proof, signature(parts.join('.')))) return null;
    const email = identity ? Buffer.from(identity, 'base64url').toString('utf8') : '';
    return { workspace, issuedAt: Number(expiry) - sessionSeconds * 1000, email: validEmail(email) ? email : null };
  }

  async function identify(request) {
    const claims = sessionClaims(request);
    if (claims && (claims.workspace === ownerWorkspace || !await store?.sessionRevoked(claims.workspace, claims.issuedAt))) {
      return claims.workspace;
    }
    return null;
  }

  async function hasAdminEmail(request, workspace, configuredEmail) {
    const allowed = configuredEmail?.trim().toLowerCase();
    if (!store || !isBusiness(workspace) || !validEmail(allowed ?? '') ||
        sessionClaims(request)?.email !== allowed) return false;
    return await store.businessEmailMatches(workspace, allowed);
  }

  async function canManageMetaAdLibrary(request, workspace) {
    return workspace === ownerWorkspace || await hasAdminEmail(request, workspace, emailConfig.metaAdAdminEmail);
  }

  async function canViewAccountUsage(request, workspace) {
    return workspace === ownerWorkspace || await hasAdminEmail(request, workspace, emailConfig.accountUsageAdminEmail);
  }

  function cookie(response, workspace, secure, issuedAt = Date.now(), login = '') {
    const identity = validEmail(login) ? '.' + Buffer.from(login).toString('base64url') : '';
    const data = workspace + '.' + (issuedAt + sessionSeconds * 1000) + identity;
    const value = workspace ? data + '.' + signature(data) : '';
    response.setHeader('Set-Cookie', cookieName + '=' + value + '; Path=/; HttpOnly; SameSite=Lax; Max-Age=' +
      (workspace ? sessionSeconds : 0) + (secure ? '; Secure' : ''));
  }

  async function readProfile(workspace) {
    if (workspace === maiaWorkspace) return (await store?.readMaia())?.profile;
    if (isBusiness(workspace)) return (await store?.readBusiness(workspace))?.profile;
    return null;
  }

  async function session(request, response, origin, workspace) {
    if (request.method === 'GET') {
      if (!workspace) return respond(response, 401, { error: 'Sign in to SocialForge.' });
      const profile = await readProfile(workspace);
      if (workspace !== ownerWorkspace && !profile) return respond(response, 401, { error: 'This workspace is unavailable.' });
      return respond(response, 200, { workspace, profile, email: sessionClaims(request)?.email ?? null, canManageMetaAdLibrary: await canManageMetaAdLibrary(request, workspace), canViewAccountUsage: await canViewAccountUsage(request, workspace), canInvite: workspace === ownerWorkspace && Boolean(store), canEmailInvite: workspace === ownerWorkspace && Boolean(emailConfig.key && emailConfig.from) });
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
    if (typeof input?.username !== 'string' || typeof input.password !== 'string' || input.password.length > 256 || input.username.length > 254) {
      return respond(response, 400, { error: 'Enter your email or username and password.' });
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
    if (password && login === username.toLowerCase() && equal(signature(input.password), signature(password))) {
      signedIn = ownerWorkspace;
    } else {
      const maia = await store?.readMaia();
      const account = maia?.username === login ? { ...maia, workspace: maiaWorkspace } : await store?.readBusinessLogin(login);
      if (account) {
        const candidate = await derive(input.password, account.salt, 64);
        if (equal(candidate, account.password_hash)) signedIn = account.workspace;
      }
    }
    if (!signedIn) return respond(response, 401, { error: 'Incorrect username or password.' });
    attempts.delete(address);
    cookie(response, signedIn, origin.startsWith('https:'), now, login);
    return respond(response, 200, { workspace: signedIn });
  }

  async function business(request, response, origin, workspace) {
    if (!workspace) return respond(response, 401, { error: 'Sign in to manage your business profile.' });
    if (!store) return respond(response, 503, { error: 'Business onboarding needs shared Postgres storage.' });
    if (isBusiness(workspace)) {
      const account = await store.readBusiness(workspace);
      if (!account) return respond(response, 401, { error: 'Sign in again to open your workspace.' });
      if (request.method === 'GET') return respond(response, 200, { profile: account.profile, configured: true });
      if (request.method !== 'PUT' || request.headers.origin !== origin) {
        return respond(response, 403, { error: 'Open SocialForge to edit your business profile.' });
      }
      let input;
      try { input = await readJson(request); } catch { return respond(response, 400, { error: 'Invalid business profile.' }); }
      const profile = validatedProfile(input?.profile, true);
      if (!profile) return respond(response, 400, { error: 'Complete all profile fields and use HTTPS links.' });
      if (!profile.businessType && account.profile.businessType) profile.businessType = account.profile.businessType;
      await store.updateBusiness(workspace, profile);
      return respond(response, 200, { profile, configured: true });
    }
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
    return await registerMaia(response, origin, profile, input.email, input.password);
  }

  async function registerMaia(response, origin, profile, requestedEmail, passwordValue) {
    const login = emailInput(requestedEmail);
    if (!validEmail(login)) {
      return respond(response, 400, { error: 'Enter a valid email address.' });
    }
    if ((password && login === username.toLowerCase()) || await store.readBusinessLogin(login)) {
      return respond(response, 409, { error: 'That email already has an account. Sign in instead.' });
    }
    if (!validPassword(passwordValue)) {
      return respond(response, 400, { error: 'Choose a password with 12 to 256 characters.' });
    }
    const salt = randomBytes(24).toString('base64url');
    const hash = await derive(passwordValue, salt, 64);
    if (!await store.createMaia(profile, login, salt, hash)) {
      return respond(response, 409, { error: 'An account already exists. Sign in instead.' });
    }
    cookie(response, maiaWorkspace, origin.startsWith('https:'), Date.now(), login);
    return respond(response, 201, { profile, configured: true });
  }

  async function setup(request, response, origin) {
    const loopback = ['127.0.0.1', '::ffff:127.0.0.1', '::1'].includes(request.socket.remoteAddress);
    const hostname = new URL(origin).hostname;
    if (!localSetup || !loopback || !['127.0.0.1', 'localhost', '[::1]'].includes(hostname)) {
      return respond(response, 404, { error: 'Local account setup is unavailable.' });
    }
    const configured = Boolean(await store.readMaia());
    if (request.method === 'GET') return respond(response, 200, { configured });
    if (request.method !== 'POST' || request.headers.origin !== origin) {
      return respond(response, 403, { error: 'Open SocialForge on this computer to create an account.' });
    }
    if (configured) return respond(response, 409, { error: 'An account already exists. Sign in instead.' });
    let input;
    try { input = await readJson(request); } catch { return respond(response, 400, { error: 'Invalid account details.' }); }
    return await registerMaia(response, origin, maiaDefaults, input?.email, input?.password);
  }

  const emailAttempts = new Map();
  function emailAllowed(request, action) {
    const now = Date.now();
    const address = request.headers['x-forwarded-for']?.split(',').at(-1).trim() ?? request.socket.remoteAddress;
    const key = action + ':' + address;
    for (const [id, record] of emailAttempts) if (record.expiry <= now) emailAttempts.delete(id);
    const record = emailAttempts.get(key) ?? { count: 0, expiry: now + 900000 };
    if (record.count >= 8 || (!emailAttempts.has(key) && emailAttempts.size >= 5000)) return false;
    record.count++;
    emailAttempts.set(key, record);
    return true;
  }

  async function sendAccountEmail(email, content) {
    try {
      const result = await fetch('https://api.resend.com/emails', {
        method: 'POST', headers: { Authorization: 'Bearer ' + emailConfig.key, 'Content-Type': 'application/json' },
        body: JSON.stringify({ from: emailConfig.from, to: [email], ...content }),
        redirect: 'error', signal: AbortSignal.timeout(12000)
      });
      if (!result.ok) console.warn('Account email rejected by Resend (HTTP ' + result.status + ').');
    } catch {
      console.warn('Account email delivery could not be confirmed.');
    }
  }

  async function accountLink(request, response, origin, action) {
    if (!store) return respond(response, 503, { error: 'Account setup needs shared storage.' });
    if (request.method !== 'POST' || request.headers.origin !== origin) {
      return respond(response, 403, { error: 'Open SocialForge to manage your account.' });
    }
    if (!emailAllowed(request, action)) return respond(response, 429, { error: 'Too many requests. Try again in 15 minutes.' });
    let input;
    try { input = await readJson(request); } catch { return respond(response, 400, { error: 'Invalid account request.' }); }

    if (action === 'complete-reset') {
      if (typeof input?.token !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(input.token) || !validPassword(input.password)) {
        return respond(response, 400, { error: 'Use the reset link and choose a password of at least 12 characters.' });
      }
      const salt = randomBytes(24).toString('base64url');
      const hash = await derive(input.password, salt, 64);
      if (!await store.redeemPasswordReset(inviteHash(input.token), salt, hash)) {
        return respond(response, 400, { error: 'This reset link has expired or already been used. Request a new one.' });
      }
      cookie(response, null, origin.startsWith('https:'));
      return respond(response, 200, { reset: true });
    }

    if (!emailConfig.key || !emailConfig.from || !publicOrigin) {
      return respond(response, 503, { error: 'Account email is temporarily unavailable.' });
    }
    const email = emailInput(input?.email);
    if (!validEmail(email)) return respond(response, 400, { error: 'Enter a valid email address.' });

    const signup = action === 'signup';
    const token = randomBytes(32).toString('base64url');
    const owner = email === username.toLowerCase();
    const exists = owner || Boolean(email === (await store.readMaia())?.username || await store.readBusinessLogin(email));
    if (!owner && (signup ? !exists : exists)) {
      const issued = signup ? await store.issueSignup(inviteHash(token), email) : await store.issuePasswordReset(inviteHash(token), email);
      if (issued) {
        const link = new URL('/account', publicOrigin);
        link.hash = new URLSearchParams(signup ? { invite: token, signup: '1' } : { reset: token }).toString();
        const content = signup ? signupEmail(link.href) : {
          subject: 'Reset your SocialForge password',
          text: 'Use this link to choose a new SocialForge password.\n\n' + link.href +
            '\n\nThe link expires in 30 minutes. If you did not request it, you can ignore this email.'
        };
        void sendAccountEmail(email, content);
      }
    }
    return respond(response, 202, { accepted: true });
  }

  async function signupIdentity(request, response, origin) {
    if (!store) return respond(response, 503, { error: 'Signup is unavailable.' });
    if (request.method !== 'POST' || request.headers.origin !== origin) {
      return respond(response, 403, { error: 'Open SocialForge to use a verification link.' });
    }
    let input;
    try { input = await readJson(request); } catch { return respond(response, 400, { error: 'Invalid verification request.' }); }
    const token = input?.token;
    const email = typeof token === 'string' && /^[A-Za-z0-9_-]{43}$/.test(token)
      ? await store.signupEmailForToken(inviteHash(token)) : null;
    if (!email) return respond(response, 400, { error: 'This verification link has expired or was already used. Start signup again to request a new link.' });
    return respond(response, 200, { email });
  }

  async function invite(request, response, origin, workspace, redeem) {
    if (!store) return respond(response, 503, { error: 'Invitations need shared storage.' });
    if (request.method !== 'POST' || request.headers.origin !== origin) {
      return respond(response, 403, { error: 'Open SocialForge to use an invitation.' });
    }
    if (!redeem && workspace !== ownerWorkspace) return respond(response, 403, { error: 'Only the owner can invite a business.' });

    let input;
    try { input = await readJson(request); } catch { return respond(response, 400, { error: 'Invalid invitation request.' }); }
    let email = emailInput(input?.email);
    if (!redeem) {
      if (!validEmail(email)) return respond(response, 400, { error: 'Enter a valid email address.' });
      if (email === username.toLowerCase() || email === (await store.readMaia())?.username || await store.readBusinessLogin(email)) {
        return respond(response, 409, { error: 'That email already has an account. Sign in instead.' });
      }
      if (input.send === true && (!emailConfig.key || !emailConfig.from)) {
        return respond(response, 503, { error: 'Resend is not configured for SocialForge.' });
      }
      const target = input.target ?? 'new';
      if (!['new', 'maia'].includes(target)) return respond(response, 400, { error: 'Choose a valid workspace.' });
      if (target === 'maia' && !await store.readMaia()) return respond(response, 409, { error: 'Set up Maia before inviting someone to it.' });
      const token = randomBytes(32).toString('base64url');
      await store.issueInvite(inviteHash(token), email, target);
      const link = new URL('/account', origin);
      link.hash = new URLSearchParams({ invite: token, ...(target === 'maia' ? { workspace: 'maia' } : {}) }).toString();
      if (input.send !== true) return respond(response, 201, { link: link.href });
      const workspaceName = target === 'maia' ? 'Maia Front Desk' : 'SocialForge';
      try {
        const delivery = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: { Authorization: 'Bearer ' + emailConfig.key, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            from: emailConfig.from,
            to: [email],
            subject: 'Your invitation to ' + workspaceName,
            text: 'You’re invited to ' + workspaceName + ' on SocialForge.\n\nOpen this link, use this email address, and choose a password:\n' +
              link.href + '\n\nThe link can be used once and expires in seven days.'
          }),
          redirect: 'error',
          signal: AbortSignal.timeout(12000)
        });
        if (delivery.ok) return respond(response, 201, { link: link.href, emailAccepted: true });
        console.warn('Invite email rejected by Resend (HTTP ' + delivery.status + ').');
      } catch {
        console.warn('Could not confirm invite email acceptance from Resend.');
      }
      return respond(response, 201, { link: link.href, emailAccepted: false });
    }

    const token = input?.token;
    if (!validPassword(input?.password) || typeof token !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(token)) {
      return respond(response, 400, { error: 'Use the invitation link and choose a password of at least 12 characters.' });
    }

    const tokenHash = inviteHash(token);
    if (input?.signup === true) {
      email = await store.signupEmailForToken(tokenHash);
      if (!email) return respond(response, 400, { error: 'This verification link has expired or was already used. Start signup again to request a new link.' });
    } else if (!validEmail(email)) {
      return respond(response, 400, { error: 'Enter a valid email address.' });
    }
    const target = await store.inviteTarget(tokenHash, email);
    if (!target) {
      return respond(response, 400, { error: 'This invitation is expired, used, or belongs to another email address.' });
    }
    if (email === username.toLowerCase() || email === (await store.readMaia())?.username) {
      return respond(response, 409, { error: 'That email already has an account. Sign in instead.' });
    }
    const profile = target === 'maia' ? null : validatedProfile(input?.profile, target === 'signup');
    if (target !== 'maia' && !profile) return respond(response, 400, { error: 'Complete the required business fields and use HTTPS for any links.' });
    const salt = randomBytes(24).toString('base64url');
    const hash = await derive(input.password, salt, 64);
    const nextWorkspace = target === 'maia' ? maiaWorkspace : 'biz-' + randomUUID();
    try {
      if (!await store.redeemInvite(tokenHash, email, nextWorkspace, profile, salt, hash, target === 'signup')) {
        return respond(response, 409, { error: 'This invitation is no longer available.' });
      }
    } catch (error) {
      if (error.code === '23505') return respond(response, 409, { error: 'That email already has an account. Sign in instead.' });
      throw error;
    }
    if (target === 'signup' && emailConfig.key && emailConfig.from && publicOrigin) {
      void sendAccountEmail(email, signupEmail(new URL('/account', publicOrigin).href, profile.name));
    }
    cookie(response, nextWorkspace, origin.startsWith('https:'), Date.now(), email);
    return respond(response, 201, { workspace: nextWorkspace });
  }

  return { identify, session, business, setup, readProfile, invite, accountLink, signupIdentity, canManageMetaAdLibrary, canViewAccountUsage };
}
