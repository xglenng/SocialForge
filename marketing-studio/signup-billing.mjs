import { createHmac, timingSafeEqual } from 'node:crypto';
import { creditCosts, creditPack, readJson, respond } from './campaign-store.mjs';

const stripeApi = 'https://api.stripe.com/v1';
const checkoutPath = '/checkout/sessions';
const offer = 'SF3MONTHS';
const starterIntros = [
  {id:'2-week',weeks:2,amount:4499,credits:850},
  {id:'4-week',weeks:4,amount:7999,credits:1550},
  {id:'8-week',weeks:8,amount:11999,credits:2400}
];
const starterExtra = {amount:2900,credits:850};
const starterRenewal = 9900;
function addOneTimeItem(params,index,name,amount) {
  params.set('line_items['+index+'][price_data][currency]','usd');
  params.set('line_items['+index+'][price_data][unit_amount]',String(amount));
  params.set('line_items['+index+'][price_data][product_data][name]',name);
  params.set('line_items['+index+'][quantity]','1');
}

function threeMonthsFromNow() {
  const date = new Date();
  const day = date.getUTCDate();
  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth() + 3);
  const lastDay = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
  date.setUTCDate(Math.min(day, lastDay));
  return String(Math.floor(date.getTime() / 1000));
}

export function createSignupBilling(store, env) {
  const key = env.STRIPE_SECRET_KEY;
  const price = env.SOCIALFORGE_STRIPE_STARTER_PRICE_ID || env.SOCIALFORGE_STRIPE_PRICE_ID;
  const annualPrice = env.SOCIALFORGE_STRIPE_STARTER_ANNUAL_PRICE_ID;
  const introEnabled = env.SOCIALFORGE_STARTER_INTRO_ENABLED === 'true';
  const annualEnabled = !introEnabled && /^price_[A-Za-z0-9]+$/.test(annualPrice ?? '');
  const topupPrice = env.SOCIALFORGE_STRIPE_CREDIT_PACK_PRICE_ID;
  const webhookSecret = env.SOCIALFORGE_STRIPE_CREDIT_WEBHOOK_SECRET;
  const portalConfiguration = env.SOCIALFORGE_STRIPE_PORTAL_CONFIGURATION_ID;
  const directCancellationEnabled = env.SOCIALFORGE_STRIPE_SUBSCRIPTION_CANCELLATION_ENABLED === 'true'
    || /^(sk|rk)_test_/.test(key ?? '');
  const portalEnabled = /^bpc_[A-Za-z0-9]+$/.test(portalConfiguration ?? '');
  const promoEnabled = !introEnabled && env.SOCIALFORGE_THREE_MONTH_PROMO_ENABLED === 'true';
  let publicOrigin;
  try {
    const url = new URL(env.SOCIALFORGE_PUBLIC_URL || env.RENDER_EXTERNAL_URL);
    if (url.protocol === 'https:' && !url.username && !url.password) publicOrigin = url.origin;
  } catch {}
  const enabled = Boolean(store && key && /^price_[A-Za-z0-9]+$/.test(price ?? '') && publicOrigin);

  async function stripe(path, body) {
    const headers = { Authorization: 'Bearer ' + key };
    if (body) headers['Content-Type'] = 'application/x-www-form-urlencoded';
    const response = await fetch(stripeApi + path, {
      method: body ? 'POST' : 'GET', headers, body, redirect: 'error', signal: AbortSignal.timeout(8000)
    });
    if (!response.ok) throw new Error('Stripe Checkout unavailable');
    return response.json();
  }

  async function handle(request, response, origin, workspace) {
    if (!workspace?.startsWith('biz-')) return respond(response, 401, { error: 'Sign in to your business account.' });
    if (request.method === 'GET') return respond(response, 200, { promoEnabled: enabled && promoEnabled, annualEnabled: enabled && annualEnabled,
      starterIntro:enabled && introEnabled ? {offers:starterIntros,extra:starterExtra,renewal:starterRenewal,reelCredits:2*creditCosts.videoClip,imageCredits:creditCosts.image} : null });
    if (request.method !== 'POST' || request.headers.origin !== origin || origin !== publicOrigin) {
      return respond(response, 403, { error: 'Open SocialForge at its billing address to continue.' });
    }
    if (!enabled) return respond(response, 503, { error: 'Billing is unavailable. Try again later.' });
    let input;
    try { input = await readJson(request); } catch { return respond(response, 400, { error: 'Invalid billing request.' }); }
    const code = typeof input?.code === 'string' ? input.code.trim().toUpperCase() : '';
    const interval = input?.interval ?? 'month';
    if (interval !== 'month' && !(interval === 'year' && annualEnabled)) {
      return respond(response, 400, { error: 'Choose an available billing interval.' });
    }
    const intro = introEnabled && starterIntros.find(option => option.id === input?.intro);
    const extra = Boolean(intro && input?.extraCredits === 'on');
    if (!input?.verifyOnly && introEnabled && !intro) return respond(response,400,{error:'Choose an introductory plan.'});
    const selectedPrice = interval === 'year' ? annualPrice : price;
    if (code && (!promoEnabled || code !== offer)) return respond(response, 400, { error: 'That offer code is invalid or unavailable.' });
    try {
      const result = await store.updateSignupBilling(workspace, async account => {
        if (!account.billing_pending) return { completed: true };
        if (account.billing_checkout_id) {
          const session = await stripe(checkoutPath + '/' + encodeURIComponent(account.billing_checkout_id) + '?expand[]=subscription');
          if (session.client_reference_id !== workspace || session.mode !== 'subscription') throw new Error('Checkout mismatch');
          if (session.status === 'complete') {
            if (!['active', 'trialing'].includes(session.subscription?.status)) {
              return { error: 'Stripe is still confirming the subscription. Try again shortly.' };
            }
            const purchasedIntro = starterIntros.find(option => option.id === session.metadata?.starter_intro);
            const purchasedExtra = session.metadata?.starter_extra === 'yes';
            if (purchasedIntro && (session.payment_status !== 'paid' || session.currency !== 'usd' ||
                session.amount_total !== purchasedIntro.amount + (purchasedExtra ? starterExtra.amount : 0))) {
              return { error:'Stripe is still confirming the introductory payment.' };
            }
            return { completed:true, subscription:session.subscription.id,
              credits:purchasedIntro ? purchasedIntro.credits + (purchasedExtra ? starterExtra.credits : 0) : 0 };
          }
          if (session.status === 'open') {
            if (input?.verifyOnly || ((session.metadata?.trial_offer || '') === code &&
                (session.metadata?.billing_interval || 'month') === interval &&
                (session.metadata?.starter_intro || '') === (intro?.id || '') &&
                (session.metadata?.starter_extra === 'yes') === extra)) return { url: session.url };
            await stripe(checkoutPath + '/' + encodeURIComponent(account.billing_checkout_id) + '/expire', new URLSearchParams());
          }
        }
        if (input?.verifyOnly) return { error: 'Checkout has not been completed.' };
        const trialEnd = code ? threeMonthsFromNow() : '';
        const params = new URLSearchParams({
          mode: 'subscription', customer_email: account.email, client_reference_id: workspace,
          'line_items[0][price]': selectedPrice, 'line_items[0][quantity]': '1',
          'metadata[billing_interval]': interval,
          success_url: publicOrigin + '/account?billing=complete', cancel_url: publicOrigin + '/account?billing=1',
          'payment_method_collection': 'always'
        });
        if (code) {
          params.set('metadata[trial_offer]', code);
          params.set('subscription_data[trial_end]', trialEnd);
        }
        if (intro) {
          const renewal = await stripe('/prices/'+encodeURIComponent(selectedPrice));
          if (!renewal.active || renewal.unit_amount !== starterRenewal || renewal.currency !== 'usd' ||
              renewal.recurring?.interval !== 'month' || renewal.recurring?.interval_count !== 1) {
            throw new Error('Starter renewal price does not match the signup offer.');
          }
          addOneTimeItem(params,1,'SocialForge Starter · '+intro.weeks+'-week intro',intro.amount);
          if (extra) addOneTimeItem(params,2,'SocialForge · '+starterExtra.credits+' extra credits',starterExtra.amount);
          params.set('subscription_data[trial_period_days]',String(intro.weeks*7));
          params.set('subscription_data[metadata][starter_intro]',intro.id);
          params.set('metadata[starter_intro]',intro.id);
          if (extra) params.set('metadata[starter_extra]','yes');
        }
        const session = await stripe(checkoutPath, params);
        return { url: session.url, id: session.id };
      });
      if (!result) return respond(response, 404, { error: 'Business account unavailable.' });
      if (result.error) return respond(response, 409, { error: result.error });
      return respond(response, 200, { completed: Boolean(result.completed), url: result.url });
    } catch {
      return respond(response, 503, { error: 'Could not confirm Stripe Checkout. Try again shortly.' });
    }
  }
  async function manage(request, response, origin, workspace) {
    if (!workspace) return respond(response, 401, { error: 'Sign in to manage billing.' });
    const action = request.method === 'POST';
    if (request.method !== 'GET' && !action) return respond(response, 405, { error: 'Method not allowed.' });
    if (action && (request.headers.origin !== origin || origin !== publicOrigin)) {
      return respond(response, 403, { error: 'Open SocialForge at its billing address.' });
    }
    const subscriptionId = workspace.startsWith('biz-') ? await store?.billingSubscription(workspace) : null;
    if (!subscriptionId) return action
      ? respond(response, 409, { error: 'This workspace has no paid subscription to manage.' })
      : respond(response, 200, { status: 'pilot', canManage: false });
    if (!enabled) return respond(response, 503, { error: 'Subscription information is temporarily unavailable.' });
    try {
      const subscription = await stripe('/subscriptions/' + encodeURIComponent(subscriptionId));
      const items = subscription.items?.data ?? [];
      const item = items[0];
      const periodEnd = subscription.status === 'trialing' ? subscription.trial_end
        : item?.current_period_end ?? subscription.current_period_end;
      const canCancel = ['active', 'trialing', 'past_due', 'unpaid'].includes(subscription.status)
        && Boolean(periodEnd) && !subscription.cancel_at_period_end && !subscription.cancel_at;
      if (!action) return respond(response, 200, {
        status: subscription.status,
        paidIntro:subscription.status === 'trialing' && starterIntros.some(option => option.id === subscription.metadata?.starter_intro),
        plan: item?.price?.nickname || (item?.price?.id === price ? 'Starter' : 'SocialForge subscription'),
        interval: item?.price?.recurring?.interval,
        intervalCount: item?.price?.recurring?.interval_count,
        amount: item?.price?.unit_amount, currency: item?.price?.currency,
        endsAt: subscription.cancel_at ?? (subscription.cancel_at_period_end ? periodEnd : subscription.ended_at ?? null),
        nextAt: periodEnd,
        canManage: portalEnabled,
        canChange: portalEnabled && items.length === 1 && ['active', 'trialing'].includes(subscription.status) && !subscription.cancel_at_period_end && !subscription.cancel_at,
        canCancel: canCancel && (directCancellationEnabled || portalEnabled)
      });
      let input;
      try { input = await readJson(request); } catch { return respond(response, 400, { error: 'Invalid billing action.' }); }
      if (!['manage', 'change', 'cancel'].includes(input?.action)) return respond(response, 400, { error: 'Choose a billing action.' });
      if (input.action === 'cancel' && directCancellationEnabled) {
        const scheduledEnd = subscription.cancel_at ?? (subscription.cancel_at_period_end ? periodEnd : null);
        if (scheduledEnd) return respond(response, 200, { endsAt: scheduledEnd });
        if (!canCancel) return respond(response, 409, { error: 'This subscription cannot be scheduled to cancel.' });
        const params = new URLSearchParams(subscription.status === 'trialing'
          ? { cancel_at: String(periodEnd), proration_behavior: 'none' }
          : { cancel_at_period_end: 'true' });
        const updated = await stripe('/subscriptions/' + encodeURIComponent(subscriptionId), params);
        const endsAt = updated.cancel_at ?? (updated.cancel_at_period_end ? periodEnd : null);
        if (!endsAt) throw new Error('Cancellation was not confirmed');
        return respond(response, 200, { endsAt });
      }
      if (!portalEnabled) return respond(response, 503, { error: 'The SocialForge billing portal is not configured.' });
      const customer = subscription.customer;
      if (typeof customer !== 'string' || !/^cus_[A-Za-z0-9]+$/.test(customer)) throw new Error('Invalid Stripe customer');
      const returnUrl = publicOrigin + '/billing';
      const params = new URLSearchParams({ customer, configuration: portalConfiguration, return_url: returnUrl });
      if (input.action !== 'manage') {
        const flow = input.action === 'cancel' ? 'subscription_cancel' : 'subscription_update';
        params.set('flow_data[type]', flow);
        params.set('flow_data[' + flow + '][subscription]', subscriptionId);
        params.set('flow_data[after_completion][type]', 'redirect');
        params.set('flow_data[after_completion][redirect][return_url]', returnUrl);
      }
      const portal = await stripe('/billing_portal/sessions', params);
      return respond(response, 200, { url: portal.url });
    } catch {
      return respond(response, 503, { error: 'Could not complete the billing request. Try again shortly.' });
    }
  }

  const creditCheckoutEnabled = Boolean(store && key && publicOrigin && /^price_[A-Za-z0-9]+$/.test(topupPrice ?? '') && webhookSecret?.startsWith('whsec_'));
  const planIds = new Map();
  for (const plan of ['starter','growth','studio']) {
    for (const suffix of ['PRICE_ID','ANNUAL_PRICE_ID']) {
      const id = env['SOCIALFORGE_STRIPE_' + plan.toUpperCase() + '_' + suffix];
      if (id) planIds.set(id, plan);
    }
  }
  if (price && !planIds.has(price)) planIds.set(price, 'starter');
  const planCache = new Map();

  async function creditPlan(subscriptionId) {
    const cached = planCache.get(subscriptionId);
    if (cached?.until > Date.now()) return cached.plan;
    if (!key) throw new Error('Stripe plan verification unavailable');
    const subscription = await stripe('/subscriptions/' + encodeURIComponent(subscriptionId));
    const paidIntro = subscription.status === 'trialing' && starterIntros.some(option => option.id === subscription.metadata?.starter_intro);
    const plan = !paidIntro && ['active','trialing'].includes(subscription.status)
      ? planIds.get(subscription.items?.data?.[0]?.price?.id) ?? 'starter' : null;
    if (planCache.size >= 1000) planCache.clear();
    planCache.set(subscriptionId, { plan, until:Date.now() + 60000 });
    return plan;
  }

  const validWorkspace = value => value === 'embellished-studios' || value === 'maia' ||
    (typeof value === 'string' && /^biz-[a-f0-9-]{36}$/.test(value));
  const validCheckout = value => typeof value === 'string' && /^cs_(test|live)_[A-Za-z0-9]+$/.test(value);
  async function fulfillCredits(id, expectedWorkspace) {
    const session = await stripe(checkoutPath + '/' + encodeURIComponent(id) + '?expand[]=line_items');
    const workspace = session.metadata?.workspace;
    const items = session.line_items?.data ?? [];
    if (!validWorkspace(workspace) || (expectedWorkspace && workspace !== expectedWorkspace) ||
        session.client_reference_id !== workspace || session.metadata?.purpose !== 'socialforge_credit_pack_v1' ||
        session.mode !== 'payment' || items.length !== 1 || items[0].quantity !== 1 ||
        items[0].price?.id !== topupPrice || !Number.isSafeInteger(session.amount_total) || session.amount_total <= 0 ||
        session.status !== 'complete' || session.payment_status !== 'paid') return false;
    await store.grantPurchasedCredits(workspace, id);
    return true;
  }

  async function credits(request, response, origin, workspace) {
    if (!validWorkspace(workspace)) return respond(response, 401, { error: 'Sign in to manage credits.' });
    if (request.method === 'GET' && !creditCheckoutEnabled) return respond(response, 200, { enabled:false });
    if (!creditCheckoutEnabled) return respond(response, 503, { error: 'Credit purchases are not configured.' });
    if (request.method === 'POST' && (request.headers.origin !== origin || origin !== publicOrigin)) {
      return respond(response, 403, { error: 'Open SocialForge at its billing address.' });
    }
    try {
      if (request.method === 'GET') {
        const pack = await stripe('/prices/' + encodeURIComponent(topupPrice));
        if (!pack.active || pack.type !== 'one_time' || !Number.isInteger(pack.unit_amount) || pack.unit_amount <= 0) {
          return respond(response, 200, { enabled:false });
        }
        return respond(response, 200, { enabled:true, credits:creditPack, amount:pack.unit_amount, currency:pack.currency });
      }
      if (request.method !== 'POST') return respond(response, 405, { error: 'Method not allowed.' });
      let input;
      try { input = await readJson(request); } catch { return respond(response, 400, { error: 'Invalid credit purchase request.' }); }
      if (input?.action === 'verify') {
        if (!validCheckout(input.id)) return respond(response, 400, { error: 'Invalid checkout reference.' });
        return respond(response, 200, { credited:await fulfillCredits(input.id, workspace) });
      }
      if (input?.action !== 'buy') return respond(response, 400, { error: 'Choose a credit purchase action.' });
      const checkout = await stripe(checkoutPath, new URLSearchParams({
        mode:'payment', client_reference_id:workspace,
        'metadata[workspace]':workspace, 'metadata[purpose]':'socialforge_credit_pack_v1',
        'line_items[0][price]':topupPrice, 'line_items[0][quantity]':'1',
        success_url:publicOrigin + '/billing?credits=complete&session_id={CHECKOUT_SESSION_ID}',
        cancel_url:publicOrigin + '/billing'
      }));
      return respond(response, 200, { url:checkout.url });
    } catch {
      return respond(response, 503, { error: 'Stripe credit checkout is temporarily unavailable.' });
    }
  }

  async function creditWebhook(request, response) {
    if (!creditCheckoutEnabled || request.method !== 'POST') return respond(response, 404, { error:'Not found.' });
    const signature = request.headers['stripe-signature'];
    if (typeof signature !== 'string') return respond(response, 400, { error:'Missing signature.' });
    const parts = signature.split(',');
    const time = parts.find(part => part.startsWith('t='))?.slice(2);
    if (!/^\d+$/.test(time ?? '') || Math.abs(Date.now()/1000 - Number(time)) > 300) {
      return respond(response, 400, { error:'Invalid signature timestamp.' });
    }
    const chunks = [];
    let size = 0;
    try {
      for await (const chunk of request) {
        size += chunk.length;
        if (size > 256 * 1024) return respond(response, 413, { error:'Event too large.' });
        chunks.push(chunk);
      }
      const body = Buffer.concat(chunks);
      const expected = createHmac('sha256',webhookSecret).update(time + '.').update(body).digest();
      if (!parts.some(part => /^v1=[a-f0-9]{64}$/.test(part) &&
        timingSafeEqual(expected, Buffer.from(part.slice(3),'hex')))) return respond(response, 400, { error:'Invalid signature.' });
      const event = JSON.parse(body);
      const session = event.data?.object;
      if (['checkout.session.completed','checkout.session.async_payment_succeeded'].includes(event.type) &&
          session?.metadata?.purpose === 'socialforge_credit_pack_v1' && validCheckout(session.id)) await fulfillCredits(session.id);
      return respond(response, 200, { received:true });
    } catch {
      return respond(response, 503, { error:'Could not process Stripe event.' });
    }
  }

  return { enabled, handle, manage, creditPlan, credits, creditWebhook };
}
