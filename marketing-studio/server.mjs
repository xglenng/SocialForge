import { runScheduledPublishing } from './scheduled-publishing.mjs';
import { handleGrowthAgent } from './growth-agent.mjs';
import { initialGrowthSettings } from './growth-config.mjs';
import { suggestWebsiteProfile } from './website-profile.mjs';
import { createMetaAdConnection } from './meta-ad-connection.mjs';
import { createMetaAdAccount, metaAdAccountPath } from './meta-ad-account.mjs';
import { createMetaPausedCampaign } from './meta-paused-campaign.mjs';
import { handlePaidAdDraft, paidAdPath } from './paid-ad-draft.mjs';
import { handleCompetitors } from './competitors.mjs';
import { upcomingAutoWeeks, validateAutoPosting } from './auto-posting.mjs';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import app, { generateAssetPostCopy, generateComposerDraft } from './dist/server/index.js';
import { campaignPeriod, campaignReel, campaignReelCount, compatibleChannels } from './web/campaign-refresh.js';
import { createCampaignStore, creditCosts, readJson, respond } from './campaign-store.mjs';
import { createSignupBilling } from './signup-billing.mjs';
import { createAccounts, ownerWorkspace } from './accounts.mjs';
import { createTikTokPrivateTest, privateTestPage, privateTestApi } from './tiktok-private-test.mjs';
import { tiktokMediaPath } from './tiktok-publishing.mjs';
import { createTikTok } from './tiktok.mjs';
import { createFacebook } from './facebook.mjs';
import { createInstagram } from './instagram.mjs';
import { instagramMediaPath, instagramPublishPath } from './instagram-publishing.mjs';
import { handleRunwayRecipes } from './runway-recipes.mjs';
import { handleVideoReels } from './video-reels.mjs';
import { handleReels } from './reels.mjs';
import { handleAnimatedStory } from './animated-story.mjs';
import { handleAppDemo } from './app-demo.mjs';
import { handleMedia } from './media.mjs';
import { handleImageGeneration, prepareCampaignMedia } from './image-generation.mjs';

const { PORT = '10000', SOCIALFORGE_HOST = '0.0.0.0', SOCIALFORGE_USERNAME = 'socialforge', SOCIALFORGE_PASSWORD, OPENAI_API_KEY, DATABASE_URL, SOCIALFORGE_LOCAL_SETUP, RESEND_API_KEY, RESEND_FROM_EMAIL, SOCIALFORGE_PUBLIC_URL, RENDER_EXTERNAL_URL, INSTAGRAM_APP_ID, INSTAGRAM_APP_SECRET, INSTAGRAM_REDIRECT_URL, META_APP_ID, META_APP_SECRET, META_FACEBOOK_APP_ID, META_FACEBOOK_APP_SECRET, META_FACEBOOK_CONFIG_ID, TIKTOK_CLIENT_KEY, TIKTOK_CLIENT_SECRET, TIKTOK_ADDITIONAL_ORIGIN, META_INSTAGRAM_CONFIG_ID } = process.env;
const localSetup = SOCIALFORGE_LOCAL_SETUP === '1' && ['127.0.0.1', '::1'].includes(SOCIALFORGE_HOST) && Boolean(DATABASE_URL);
if (!SOCIALFORGE_PASSWORD && !localSetup) throw new Error('Set SOCIALFORGE_PASSWORD or enable loopback account setup with a database.');

const includedCopyInFlight = new Set();
const campaignStore = DATABASE_URL ? await createCampaignStore(DATABASE_URL) : null;

const signupBilling = createSignupBilling(campaignStore, process.env);
campaignStore?.setCreditPlanResolver(signupBilling.creditPlan);
const accounts = createAccounts(campaignStore, SOCIALFORGE_USERNAME, SOCIALFORGE_PASSWORD, localSetup, { key: RESEND_API_KEY, from: RESEND_FROM_EMAIL, metaAdAdminEmail: process.env.META_AD_LIBRARY_ADMIN_EMAIL, accountUsageAdminEmail: process.env.SOCIALFORGE_ACCOUNT_USAGE_ADMIN_EMAIL, billingEnabled: signupBilling.enabled, publicUrl: SOCIALFORGE_PUBLIC_URL || RENDER_EXTERNAL_URL });

const instagram = createInstagram(campaignStore, {
  appId: INSTAGRAM_APP_ID, appSecret: INSTAGRAM_APP_SECRET, callbackUrl: INSTAGRAM_REDIRECT_URL,
  metaAppId: META_APP_ID, metaAppSecret: META_APP_SECRET, metaConfigId: META_INSTAGRAM_CONFIG_ID
});

const facebook = createFacebook(campaignStore, {
  appId: META_FACEBOOK_APP_ID, appSecret: META_FACEBOOK_APP_SECRET, configId: META_FACEBOOK_CONFIG_ID,
  publicUrl: SOCIALFORGE_PUBLIC_URL || RENDER_EXTERNAL_URL
});

const metaAdConnection = createMetaAdConnection(campaignStore, {
  appId: process.env.META_AD_LIBRARY_APP_ID || META_FACEBOOK_APP_ID,
  appSecret: process.env.META_AD_LIBRARY_APP_SECRET || META_FACEBOOK_APP_SECRET,
  configId: process.env.META_AD_LIBRARY_CONFIG_ID,
  publicUrl: SOCIALFORGE_PUBLIC_URL || RENDER_EXTERNAL_URL,
  fallbackToken: process.env.META_AD_LIBRARY_ACCESS_TOKEN,
  canManage: accounts.canManageMetaAdLibrary
});

const tiktok = createTikTok(campaignStore, {
  clientKey: TIKTOK_CLIENT_KEY, clientSecret: TIKTOK_CLIENT_SECRET, additionalOrigin: TIKTOK_ADDITIONAL_ORIGIN,
  publicUrl: SOCIALFORGE_PUBLIC_URL || RENDER_EXTERNAL_URL
});

const tiktokPrivateTest = createTikTokPrivateTest(campaignStore, {
  publicUrl: SOCIALFORGE_PUBLIC_URL || RENDER_EXTERNAL_URL,
  clientKey: process.env.TIKTOK_SANDBOX_CLIENT_KEY,
  clientSecret: process.env.TIKTOK_SANDBOX_CLIENT_SECRET
});

const tiktokVerificationFiles = new Set([
  'tiktokQnNdyFvr9I8bAM0ZXtLGNv811OeAmJye.txt',
  'tiktokHYqKbyTyYwZHhYhIQLYaetB6KxQUydj8.txt'
]);

const marketingAppId = process.env.META_MARKETING_APP_ID;
const metaAdAccount = createMetaAdAccount(campaignStore, {
  linkedInstagram: facebook.linkedInstagram,
  pageProfile: facebook.pageProfile,
  appId: marketingAppId,
  appSecret: process.env.META_MARKETING_APP_SECRET ||
    (marketingAppId && marketingAppId === META_APP_ID ? META_APP_SECRET : undefined),
  configId: process.env.META_MARKETING_CONFIG_ID,
  publicUrl: SOCIALFORGE_PUBLIC_URL || RENDER_EXTERNAL_URL
});
const metaPausedCampaign = createMetaPausedCampaign(campaignStore, { connection: metaAdAccount.connection, linkedInstagram: facebook.linkedInstagram });

const accountActions = new Map([
  ['/api/account/signup', 'signup'],
  ['/api/account/password-reset', 'reset'],
  ['/api/account/password-reset/complete', 'complete-reset']
]);

let draftingAutoWeeks = false;
async function draftDueAutoPostingWeeks() {
  if (draftingAutoWeeks) return;
  draftingAutoWeeks = true;
  try {
    for (const workspace of await campaignStore.autoPostingWorkspaces()) {
      try {
        const profile = await accounts.readProfile(workspace);
        if (profile) await campaignStore.draftAutoPostingWeek(workspace, profile);
      } catch (error) {
        console.error('Auto Posting draft generation failed:', error.code ?? error.name);
      }
    }
  } catch (error) {
    console.error('Auto Posting scan failed:', error.code ?? error.name);
  } finally {
    draftingAutoWeeks = false;
  }
}
if (campaignStore) {
  void draftDueAutoPostingWeeks();
  setInterval(draftDueAutoPostingWeeks, 60_000).unref();
}

if (instagram.configured || facebook.configured) {
  let publishing = false;
  const adapters = {
    ...(instagram.configured ? {
      instagram: async (workspace, id) => instagram.publishScheduled(workspace, id, await accounts.readProfile(workspace))
    } : {}),
    ...(facebook.configured ? { facebook: facebook.publishScheduled } : {})
  };
  const publishDueContent = async () => {
    if (publishing) return;
    publishing = true;
    try {
      await runScheduledPublishing(campaignStore, adapters);
    } catch (error) {
      console.warn('Scheduled publishing scan failed:', error.code ?? error.name);
    } finally {
      publishing = false;
    }
  };
  void publishDueContent();
  setInterval(publishDueContent, 30_000).unref();
}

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

    const tiktokVerificationFile = url.pathname.startsWith(tiktokMediaPath) && url.pathname.slice(tiktokMediaPath.length);
    if (tiktokVerificationFiles.has(tiktokVerificationFile) && ['GET', 'HEAD'].includes(request.method)) {
      const body = await readFile(new URL('./web/tiktok-media/' + tiktokVerificationFile, import.meta.url));
      response.writeHead(200, { 'Content-Type': 'text/plain', 'Cache-Control': 'no-store' });
      return response.end(request.method === 'HEAD' ? undefined : body);
    }

    if (url.pathname === '/healthz' && ['GET', 'HEAD'].includes(request.method)) {
      response.writeHead(200, { 'Content-Type': 'text/plain', 'Cache-Control': 'no-store' });
      response.end(request.method === 'HEAD' ? undefined : 'OK');
      return;
    }

    if (url.pathname === '/api/account/signup-identity') return await accounts.signupIdentity(request, response, origin.origin);

    const accountAction = accountActions.get(url.pathname);
    if (accountAction) return await accounts.accountLink(request, response, origin.origin, accountAction);

    if (url.pathname === '/api/billing/credits/webhook') return await signupBilling.creditWebhook(request, response);
    if (url.pathname.startsWith(instagramMediaPath)) return await instagram(request, response, url);
    if (url.pathname.startsWith(tiktokMediaPath)) return await tiktokPrivateTest.media(request, response, url);
    const workspace = await accounts.identify(request);
    if (url.pathname === '/api/billing/credits') return await signupBilling.credits(request, response, origin.origin, workspace);
    if (url.pathname === '/api/billing/manage') return await signupBilling.manage(request, response, origin.origin, workspace);
    if (url.pathname === '/api/billing/signup') return await signupBilling.handle(request, response, origin.origin, workspace);
    if (workspace?.startsWith('biz-') && (await campaignStore.readBusiness(workspace))?.billing_pending &&
        !['/account', '/account.js', '/styles.css', '/theme.js', '/socialforge-icon.svg', '/apple-touch-icon.png', '/ember-tiger.png'].includes(url.pathname) &&
        !(url.pathname === '/api/session' && ['POST', 'DELETE'].includes(request.method))) {
      if (['/', '/connections', '/paid-ads', '/auto-posting', '/growth', '/competitors', '/recipes', '/billing', '/admin'].includes(url.pathname)) {
        return response.writeHead(303, { Location: '/account?billing=1', 'Cache-Control': 'no-store' }).end();
      }
      return respond(response, 402, { error: 'Complete billing setup to open your workspace.' });
    }
    if (url.pathname === '/api/session') return await accounts.session(request, response, origin.origin, workspace);
    if (url.pathname === '/api/setup') return await accounts.setup(request, response, origin.origin);
    if (url.pathname === '/api/business-invites' || url.pathname === '/api/business-invites/accept') {
      return await accounts.invite(request, response, origin.origin, workspace, url.pathname.endsWith('/accept'));
    }
    if (url.pathname === '/api/business/website-preview' && request.method === 'POST') {
      if (!workspace || request.headers.origin !== origin.origin) return respond(response, 403, { error: 'Open SocialForge to refresh your business profile.' });
      const profile = await accounts.readProfile(workspace);
      if (!profile?.website) return respond(response, 400, { error: 'Save your website in the business profile first.' });
      if (!OPENAI_API_KEY) return respond(response, 503, { error: 'Website refresh is unavailable.' });
      try {
        const suggestions = await suggestWebsiteProfile(profile.website, OPENAI_API_KEY);
        return respond(response, 200, { website: profile.website, suggestions });
      } catch (error) {
        console.error('Business website refresh failed:', error.name, error.code ?? '');
        return respond(response, 502, { error: 'Could not read business details from your website. Try again or edit the profile directly.' });
      }
    }
    if (url.pathname === '/api/business') return await accounts.business(request, response, origin.origin, workspace);

    const publicAsset = ['/account', '/account.js', '/styles.css', '/theme.js', '/socialforge-icon.svg', '/apple-touch-icon.png', '/ember-tiger.png'].includes(url.pathname);
    if (!workspace && !publicAsset) {
      if (['/', '/connections', '/paid-ads', '/auto-posting', '/growth', '/competitors', '/recipes', '/billing', '/admin'].includes(url.pathname)) {
        response.writeHead(303, { Location: '/account', 'Cache-Control': 'no-store' }).end();
      } else {
        response.writeHead(401, { 'Cache-Control': 'no-store' }).end('Sign in to SocialForge.');
      }
      return;
    }

    const profile = !publicAsset && workspace ? await accounts.readProfile(workspace) : null;
    if (workspace !== ownerWorkspace && !profile && !publicAsset) {
      response.writeHead(401, { 'Cache-Control': 'no-store' }).end('This workspace is unavailable.');
      return;
    }
    if (url.pathname === '/api/admin/test-credits') {
      if (workspace !== ownerWorkspace || request.headers.origin !== origin.origin) {
        return respond(response, 403, { error: 'Open SocialForge as the owner to grant test credits.' });
      }
      if (request.method !== 'POST') return respond(response, 405, { error: 'Method not allowed.' });
      if (!campaignStore) return respond(response, 503, { error: 'Credit storage is unavailable.' });
      let input;
      try { input = await readJson(request); } catch { return respond(response, 400, { error: 'Invalid grant request.' }); }
      const { target, id, credits } = input ?? {};
      if (typeof target !== 'string' || typeof id !== 'string' ||
          !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id) ||
          !Number.isInteger(credits) || credits < 1 || credits > 10000) {
        return respond(response, 400, { error: 'Select a workspace and enter 1 to 10,000 test credits.' });
      }
      if (target !== ownerWorkspace && !await accounts.readProfile(target)) {
        return respond(response, 404, { error: 'Workspace not found.' });
      }
      const result = await campaignStore.grantTestCredits(target, id, credits, SOCIALFORGE_USERNAME);
      if (result === 'conflict') return respond(response, 409, { error: 'This grant request already exists with different details.' });
      return respond(response, 200, { result, credits, usage: await campaignStore.currentUsage(target) });
    }
    if (url.pathname === '/api/admin/users') {
      if (!await accounts.canViewAccountUsage(request, workspace)) return respond(response, 403, { error: 'Account usage admin access is required.' });
      if (request.method !== 'GET') return respond(response, 405, { error: 'Method not allowed.' });
      if (!campaignStore) return respond(response, 503, { error: 'Account usage requires shared storage.' });
      return respond(response, 200, { users: await campaignStore.listActiveAccountUsage(SOCIALFORGE_PASSWORD ? SOCIALFORGE_USERNAME : null, workspace === ownerWorkspace) });
    }
    if (url.pathname === '/admin' || url.pathname === '/admin.js') {
      if (!await accounts.canManageMetaAdLibrary(request, workspace) && !await accounts.canViewAccountUsage(request, workspace)) {
        return respond(response, 403, { error: 'Admin access is required.' });
      }
    }
    if (['/api/meta-ad-library', '/api/meta-ad-library/start', '/api/meta-ad-library/callback'].includes(url.pathname)) {
      return await metaAdConnection.handle(request, response, url, workspace);
    }
    if (url.pathname === metaAdAccountPath || url.pathname.startsWith(metaAdAccountPath + '/')) {
      return await metaAdAccount.handle(request, response, url, workspace);
    }
    if (['/api/paid-ad-draft/paused-test', '/api/paid-ad-draft/paused-test/publish'].includes(url.pathname)) {
      return await metaPausedCampaign(request, response, url, workspace);
    }
    if (url.pathname === paidAdPath) return await handlePaidAdDraft(request, response, url, workspace, campaignStore);
    if (url.pathname === '/api/competitors') {
      return await handleCompetitors(request, response, url, workspace, profile, campaignStore, OPENAI_API_KEY, metaAdConnection.token);
    }
    if (url.pathname === '/api/growth/drafts/save') {
      if (request.method !== 'POST') return respond(response, 405, { error: 'Method not allowed.' });
      if (request.headers.origin !== origin.origin) return respond(response, 403, { error: 'Open SocialForge to save Growth drafts.' });
      if (!campaignStore || !profile) return respond(response, 503, { error: 'Saving requires a business profile and shared storage.' });
      let draftedAt;
      try { ({ draftedAt } = await readJson(request)); } catch { /* Validated below. */ }
      if (typeof draftedAt !== 'string' || !/^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/.test(draftedAt)) {
        return respond(response, 400, { error: 'Select a draft week to save.' });
      }
      const saved = await campaignStore.importGrowthDrafts(workspace, profile, draftedAt);
      return respond(response, saved.error ? 409 : 200, saved);
    }
    if (url.pathname === '/api/growth/drafts') {
      if (!campaignStore || !profile) return respond(response, 503, { error: 'Growth drafts require a business profile and shared storage.' });
      const period = campaignPeriod('week');
      if (request.method === 'GET') {
        return respond(response, 200, { preview: await campaignStore.readGrowthDraft(workspace), cost: period.credits });
      }
      if (request.method !== 'POST') return respond(response, 405, { error: 'Method not allowed.' });
      if (request.headers.origin !== origin.origin) return respond(response, 403, { error: 'Open SocialForge to generate Growth drafts.' });
      if (!OPENAI_API_KEY) return respond(response, 503, { error: 'AI campaign generation is unavailable.' });
      const growth = await campaignStore.readGrowthSettings(workspace) ?? initialGrowthSettings(workspace, profile);
      const connected = await campaignStore.connectedChannels(workspace);
      const reservation = await campaignStore.reserveGeneration(workspace, period.credits);
      if (!reservation) return respond(response, 429, { error: 'You need ' + period.credits + ' credits to generate these drafts.' });
      try {
        const campaignUrl = new URL('/api/campaign?period=week', origin.origin);
        const result = await app.fetch(new Request(campaignUrl, { method: 'POST', headers: { Origin: origin.origin } }), {
          OPENAI_API_KEY, BUSINESS_PROFILE: profile, WORKSPACE: workspace, CAMPAIGN_CHANNELS: connected, GROWTH_STRATEGY: growth
        });
        const data = await result.json();
        if (!result.ok) {
          await campaignStore.settleGeneration(workspace, reservation, 0);
          return respond(response, result.status, data);
        }
        const preview = { growth, draftedAt: new Date().toISOString(), drafts: data.drafts, destinations: data.destinations };
        await campaignStore.saveGrowthDraft(workspace, reservation, period.credits, preview);
        return respond(response, 200, { preview, cost: period.credits });
      } catch (error) {
        await campaignStore.settleGeneration(workspace, reservation, 0);
        console.warn('Growth draft generation failed:', error.code ?? error.name);
        return respond(response, 502, { error: 'Growth drafts could not be generated. Try again.' });
      }
    }
    if (url.pathname === '/api/growth') {
      return await handleGrowthAgent(request, response, origin.origin, workspace, profile, campaignStore);
    }
    if (url.pathname === '/api/auto-posting') {
      if (!campaignStore || !profile) return respond(response, 503, { error: 'Auto Posting requires a saved business profile and shared storage.' });
      if (request.method === 'PUT') {
        if (request.headers.origin !== origin.origin) return respond(response, 403, { error: 'Open SocialForge to edit Auto Posting.' });
        let settings;
        try { settings = validateAutoPosting(await readJson(request)); } catch { /* Invalid form. */ }
        if (!settings) return respond(response, 400, { error: 'Choose valid settings and at least one compatible format for each channel.' });
        await campaignStore.saveAutoPosting(workspace, settings);
        if (settings.enabled) await campaignStore.draftAutoPostingWeek(workspace, profile);
      } else if (request.method !== 'GET') {
        return respond(response, 405, { error: 'Method not allowed.' });
      }
      const setup = await campaignStore.readAutoPosting(workspace);
      const channels = await campaignStore.connectedChannels(workspace);
      return respond(response, 200, { ...setup, channels, upcoming: setup.settings ? upcomingAutoWeeks(setup.settings) : [] });
    }
    if ([privateTestPage, privateTestPage + '.js'].includes(url.pathname) || url.pathname.startsWith(privateTestApi + '/')) {
      return await tiktokPrivateTest.handle(request, response, url, workspace);
    }
    if (['/api/tiktok', '/api/tiktok/start', '/api/tiktok/callback', '/api/tiktok/confirm'].includes(url.pathname)) {
      await tiktok(request, response, url, workspace);
      return;
    }
    if (['/api/facebook', '/api/facebook/start', '/api/facebook/callback', '/api/facebook/publish'].includes(url.pathname)) {
      await facebook(request, response, url, workspace);
      return;
    }
    if (['/api/instagram', '/api/instagram/start', '/api/instagram/callback', '/api/instagram/confirm', instagramPublishPath].includes(url.pathname)) {
      await instagram(request, response, url, workspace, profile);
      return;
    }
    if (/^\/api\/image-generation(?:\/[^/]+)?$/.test(url.pathname)) {
      await handleImageGeneration(request, response, url, workspace, campaignStore, OPENAI_API_KEY, profile);
      return;
    }
    if (['/api/creative-recipes', '/api/runway-recipes'].includes(url.pathname)) {
      return await handleRunwayRecipes(request,response,url,workspace,campaignStore,process.env.RUNWAYML_API_SECRET,profile);
    }
    if (/^\/api\/video-reels(?:\/(?:generate|save|clip))?$/.test(url.pathname)) {
      return await handleVideoReels(request, response, url, workspace, campaignStore, process.env.RUNWAYML_API_SECRET, profile);
    }
    if (url.pathname === '/api/reels') {
      return await handleReels(request, response, url, workspace, campaignStore);
    }
    if (url.pathname === '/api/animated-story') return await handleAnimatedStory(request,response,url,workspace,campaignStore,process.env.RUNWAYML_API_SECRET,OPENAI_API_KEY,profile);
    if (['/api/app-demo', '/api/app-demo/script'].includes(url.pathname)) {
      return await handleAppDemo(request, response, url, workspace, campaignStore, OPENAI_API_KEY, profile, process.env.ANTHROPIC_API_KEY);
    }
    if (/^\/api\/media(?:\/[^/]+)?$/.test(url.pathname)) {
      await handleMedia(request, response, url, workspace, campaignStore);
      return;
    }
    if (['/api/post-draft', '/api/post-draft/asset-copy'].includes(url.pathname)) {
      const included = url.pathname.endsWith('/asset-copy');
      if (request.method !== 'POST') return respond(response, 405, { error: 'Method not allowed.' });
      if (request.headers.origin !== origin.origin) return respond(response, 403, { error: 'Open SocialForge to generate a draft.' });
      if (!campaignStore || !OPENAI_API_KEY) return respond(response, 503, { error: 'AI draft generation is unavailable.' });
      let input;
      try { input = await readJson(request); } catch { return respond(response, 400, { error: 'Invalid draft request.' }); }
      const { format, channels, brief, existing, assetId } = input ?? {};
      if (!Array.isArray(channels) || !channels.length || channels.length > 3 ||
          new Set(channels).size !== channels.length ||
          !channels.every(channel => ['instagram','facebook','tiktok'].includes(channel)) ||
          !['graphic','carousel','reel','story'].includes(format) ||
          compatibleChannels(channels, format).length !== channels.length ||
          typeof brief !== 'string' || brief.length > 1200 ||
          !existing || !['title','copy','details'].every(field => typeof existing[field] === 'string' && existing[field].length <= 8000)) {
        return respond(response, 400, { error: 'Choose a compatible post format and keep your prompt under 1,200 characters.' });
      }
      if (included) {
        if (typeof assetId !== 'string' || assetId.length > 64) return respond(response, 400, { error: 'Choose media for the post first.' });
        if (includedCopyInFlight.has(workspace)) return respond(response, 429, { error: 'A title and caption are already being written. Try again in a moment.' });
        includedCopyInFlight.add(workspace);
        try {
          const asset = (await campaignStore.listMedia(workspace)).find(item => item.id === assetId);
          if (!asset) return respond(response, 404, { error: 'This asset is no longer in your Media Library.' });
          const draft = await generateAssetPostCopy(OPENAI_API_KEY, profile, {
            format, channels, title: existing.title, brief: brief.trim()
          });
          return respond(response, 200, draft);
        } catch (error) {
          const code = /^Post copy request failed \(HTTP (\d+)\)$/.exec(error.message)?.[1];
          console.warn('Included post copy failed:', code ? 'HTTP ' + code : error.message === 'Incomplete post copy' || error.message === 'Invalid public post copy' ? error.message : error.name);
          const detail = code === '403' || code === '404' ? 'The title and caption model is temporarily unavailable.'
            : code === '429' ? 'Title and caption suggestions are temporarily limited.' : 'Could not write suggestions.';
          return respond(response, 502, { error: detail + ' Try again or enter your own title and caption.' });
        } finally {
          includedCopyInFlight.delete(workspace);
        }
      }
      const reservation = await campaignStore.reserveGeneration(workspace, creditCosts.post);
      if (!reservation) return respond(response, 429, { error: 'You need ' + creditCosts.post + ' credits to generate this draft.' });
      try {
        const draft = await generateComposerDraft(OPENAI_API_KEY, profile, { format, channels, brief: brief.trim(),
          existing: { title: existing.title, copy: existing.copy, details: existing.details } });
        await campaignStore.settleGeneration(workspace, reservation, creditCosts.post);
        return respond(response, 200, draft);
      } catch (error) {
        await campaignStore.settleGeneration(workspace, reservation, 0);
        console.warn('Composer drafting failed:', error.name);
        return respond(response, 502, { error: 'AI could not finish this draft. Try again or keep writing it yourself.' });
      }
    }
    if (url.pathname === '/api/generation-usage' && request.method === 'GET') {
      return campaignStore ? respond(response, 200, {
        ...await campaignStore.currentUsage(workspace),
        claudeScriptAvailable: Boolean(process.env.ANTHROPIC_API_KEY),
        campaignReels: OPENAI_API_KEY && process.env.RUNWAYML_API_SECRET ? {
          ...campaignReel,
          count:campaignReelCount(campaignPeriod('month').drafts,await campaignStore.connectedChannels(workspace))
        } : null
      })
        : respond(response, 503, { error: 'Generation requires shared workspace storage.' });
    }
    if (url.pathname === '/api/campaign/retry-media' && request.method === 'POST') {
      if (request.headers.origin !== origin.origin) return respond(response, 403, { error: 'Open SocialForge to retry media.' });
      if (!campaignStore || !OPENAI_API_KEY) return respond(response, 503, { error: 'Image generation is unavailable.' });
      const saved = await campaignStore.retryCampaignMedia(workspace);
      if (!saved) return respond(response, 409, { error: 'This campaign has no automatic media retry available.' });
      void prepareCampaignMedia(campaignStore, OPENAI_API_KEY, workspace, saved.campaign, profile, process.env.RUNWAYML_API_SECRET)
        .catch(error => console.error('Campaign media retry interrupted:', error.code ?? error.name));
      return respond(response, 202, saved);
    }
    if (url.pathname === '/api/campaign' && request.method === 'POST') {
      if (request.headers.origin !== origin.origin) return respond(response, 403, { error: 'Open SocialForge to generate a campaign.' });
      if (!campaignStore || !OPENAI_API_KEY) return respond(response, 503, { error: 'Campaign generation is unavailable.' });
      const period = campaignPeriod(url.searchParams.get('period') ?? 'month');
      if (!period) return respond(response, 400, { error: 'Choose a week or a month.' });
      const current = await campaignStore.readCampaign(workspace);
      if (current.campaign?.mediaPreparation?.reels && current.campaign.mediaPreparation.status === 'running') {
        return respond(response,409,{error:'Wait for the current campaign Reels to finish before starting another campaign.'});
      }
      const connected = await campaignStore.connectedChannels(workspace);
      let reelCount = 0;
      const prepareImages = url.searchParams.get('images') === '1';
      if (url.searchParams.has('reels')) {
        const count = campaignReelCount(period.drafts,connected);
        if (period !== campaignPeriod('month') || !process.env.RUNWAYML_API_SECRET) {
          return respond(response,422,{error:'Finished campaign Reels are unavailable.'});
        }
        const total = period.credits + count*campaignReel.credits +
          (prepareImages ? (period.drafts-count)*creditCosts.image : 0);
        if (url.searchParams.get('quote') !== String(total)) {
          return respond(response,409,{error:'The campaign quote changed. Reopen the options to review the new price.'});
        }
        if ((await campaignStore.currentUsage(workspace)).creditsRemaining < total) {
          return respond(response,429,{error:'Your balance cannot cover this campaign and its media.'});
        }
        reelCount = count;
      }
      const token = await campaignStore.reserveCampaign(workspace, period.credits);
      if (!token) {
        const usage = await campaignStore.currentUsage(workspace);
        return respond(response, 429, { error: usage.campaignPending
          ? 'A campaign is already being generated. Try again in a few minutes.'
          : 'You need ' + period.credits + ' credits to generate this campaign.', ...usage });
      }
      let keepReservation = false;
      try {
        const growth = await campaignStore.readGrowthSettings(workspace) ??
          (profile ? initialGrowthSettings(workspace, profile) : null);
        const result = await app.fetch(new Request(url, { method: 'POST', headers: { Origin: origin.origin } }), {
          OPENAI_API_KEY, BUSINESS_PROFILE: profile, WORKSPACE: workspace,
          CAMPAIGN_CHANNELS: connected, GROWTH_STRATEGY: growth
        });
        const data = await result.json();
        const reelRequest = result.ok && reelCount
          ? campaignStore.signCampaignReels(workspace,token,reelCount,prepareImages) : undefined;
        respond(response, result.status, result.ok ? { ...data, generationToken:token, reelRequest } : data);
        keepReservation = result.ok;
      } finally {
        if (!keepReservation) await campaignStore.releaseCampaign(workspace, token);
      }
      return;
    }

    if (url.pathname === '/api/campaign-state' && campaignStore) {
      await campaignStore.campaignState(request, response, origin.origin, workspace, profile,
        OPENAI_API_KEY ? campaign => prepareCampaignMedia(campaignStore, OPENAI_API_KEY, workspace, campaign, profile, process.env.RUNWAYML_API_SECRET) : null);
      return;
    }

    const headers = new Headers(request.headers);
    headers.delete('Authorization');
    headers.delete('Cookie');
    const result = await app.fetch(new Request(url, { method: request.method, headers }), {
      OPENAI_API_KEY, BUSINESS_PROFILE: profile, WORKSPACE: workspace
    });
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
