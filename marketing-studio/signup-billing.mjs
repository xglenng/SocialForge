import { readJson, respond } from './campaign-store.mjs';

const stripeApi = 'https://api.stripe.com/v1';
const checkoutPath = '/checkout/sessions';
const offer = 'SF3MONTHS';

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
  const price = env.SOCIALFORGE_STRIPE_PRICE_ID;
  const portalConfiguration = env.SOCIALFORGE_STRIPE_PORTAL_CONFIGURATION_ID;
  const portalEnabled = /^bpc_[A-Za-z0-9]+$/.test(portalConfiguration ?? '');
  const promoEnabled = env.SOCIALFORGE_THREE_MONTH_PROMO_ENABLED === 'true';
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
    if (request.method === 'GET') return respond(response, 200, { promoEnabled: enabled && promoEnabled });
    if (request.method !== 'POST' || request.headers.origin !== origin || origin !== publicOrigin) {
      return respond(response, 403, { error: 'Open SocialForge at its billing address to continue.' });
    }
    if (!enabled) return respond(response, 503, { error: 'Billing is unavailable. Try again later.' });
    let input;
    try { input = await readJson(request); } catch { return respond(response, 400, { error: 'Invalid billing request.' }); }
    const code = typeof input?.code === 'string' ? input.code.trim().toUpperCase() : '';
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
            return { completed: true, subscription: session.subscription.id };
          }
          if (session.status === 'open') {
            if ((session.metadata?.trial_offer || '') === code || input?.verifyOnly) return { url: session.url };
            await stripe(checkoutPath + '/' + encodeURIComponent(account.billing_checkout_id) + '/expire', new URLSearchParams());
          }
        }
        if (input?.verifyOnly) return { error: 'Checkout has not been completed.' };
        const trialEnd = code ? threeMonthsFromNow() : '';
        const params = new URLSearchParams({
          mode: 'subscription', customer_email: account.email, client_reference_id: workspace,
          'line_items[0][price]': price, 'line_items[0][quantity]': '1',
          success_url: publicOrigin + '/account?billing=complete', cancel_url: publicOrigin + '/account?billing=1',
          'payment_method_collection': 'always'
        });
        if (code) {
          params.set('metadata[trial_offer]', code);
          params.set('subscription_data[trial_end]', trialEnd);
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
      if (!action) return respond(response, 200, {
        status: subscription.status,
        plan: item?.price?.nickname || (item?.price?.id === price ? 'Starter' : 'SocialForge subscription'),
        interval: item?.price?.recurring?.interval,
        intervalCount: item?.price?.recurring?.interval_count,
        amount: item?.price?.unit_amount, currency: item?.price?.currency,
        endsAt: subscription.cancel_at ?? (subscription.cancel_at_period_end ? item?.current_period_end ?? subscription.current_period_end : null),
        nextAt: subscription.status === 'trialing' ? subscription.trial_end : item?.current_period_end ?? subscription.current_period_end,
        canManage: portalEnabled,
        canChange: portalEnabled && items.length === 1 && ['active', 'trialing'].includes(subscription.status) && !subscription.cancel_at_period_end && !subscription.cancel_at,
        canCancel: portalEnabled && ['active', 'trialing', 'past_due', 'unpaid'].includes(subscription.status) && !subscription.cancel_at_period_end && !subscription.cancel_at
      });
      if (!portalEnabled) return respond(response, 503, { error: 'The SocialForge billing portal is not configured.' });
      let input;
      try { input = await readJson(request); } catch { return respond(response, 400, { error: 'Invalid billing action.' }); }
      if (!['manage', 'change', 'cancel'].includes(input?.action)) return respond(response, 400, { error: 'Choose a billing action.' });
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
      return respond(response, 503, { error: 'Could not open Stripe billing. Try again shortly.' });
    }
  }

  return { enabled, handle, manage };
}
