const el = id => document.getElementById(id);
const actions = el('billing-actions');
const message = el('billing-message');
const buttons = [...actions.querySelectorAll('button')];

async function billingRequest(action) {
  const response = await fetch('/api/billing/manage', action ? {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action })
  } : { cache: 'no-store' });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Could not load your billing details.');
  return data;
}

function formatDate(timestamp) {
  return new Date(timestamp * 1000).toLocaleDateString(undefined, { dateStyle: 'medium' });
}

function showBilling(data) {
  if (data.status === 'pilot') {
    el('billing-current').textContent = 'Pilot access';
    el('billing-summary').textContent = 'This workspace has no paid subscription.';
    return;
  }
  el('billing-current').textContent = data.plan;
  const details = [data.paidIntro ? 'Paid intro' : data.status.replaceAll('_', ' ')];
  if (data.amount != null && data.currency && data.interval) {
    const amount = new Intl.NumberFormat(undefined, { style:'currency', currency:data.currency,
      currencyDisplay:'code' });
    const divisor = 10 ** amount.resolvedOptions().maximumFractionDigits;
    const interval = data.intervalCount > 1 ? data.intervalCount + ' ' + data.interval + 's' : data.interval;
    details.push(amount.format(data.amount / divisor) + ' / ' + interval);
  }
  if (data.endsAt) details.push('Ends ' + formatDate(data.endsAt));
  else if (data.nextAt && data.status === 'trialing') details.push((data.paidIntro ? 'Monthly billing starts ' : 'Trial ends ') + formatDate(data.nextAt));
  else if (data.nextAt && data.status === 'active') details.push('Renews ' + formatDate(data.nextAt));
  el('billing-summary').textContent = details.join(' · ');
  for (const button of buttons) button.hidden = !data[{
    change: 'canChange', manage: 'canManage', cancel: 'canCancel'
  }[button.dataset.billingAction]];
  actions.hidden = buttons.every(button => button.hidden);
}

billingRequest().then(showBilling).catch(error => {
  el('billing-summary').textContent = 'Subscription details unavailable.';
  message.textContent = error.message;
});

async function loadCredits() {
  const response = await fetch('/api/generation-usage', { cache:'no-store' });
  if (!response.ok) throw new Error('Credit balance unavailable.');
  const data = await response.json();
  const reset = new Intl.DateTimeFormat(undefined, { dateStyle:'medium', timeZone:'America/Denver' });
  el('billing-usage').textContent = data.creditsRemaining + ' credits available · ' + data.monthly + ' of ' + data.allowance +
    ' monthly credits · ' + data.purchased + ' purchased credits · Monthly reset ' + reset.format(new Date(data.resetAt));
}

const buyCredits = el('buy-credits');
const creditStatus = el('credit-status');
async function creditRequest(payload) {
  const response = await fetch('/api/billing/credits', payload ? {
    method:'POST', headers:{ 'Content-Type':'application/json' }, body:JSON.stringify(payload)
  } : { cache:'no-store' });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Credit checkout is temporarily unavailable.');
  return data;
}
async function initializeCredits() {
  const params = new URLSearchParams(location.search);
  if (params.get('credits') === 'complete') {
    try {
      const result = await creditRequest({ action:'verify', id:params.get('session_id') });
      creditStatus.textContent = result.credited ? 'Credits added to your balance.' : 'Stripe is still confirming your payment.';
      if (result.credited) history.replaceState(null, '', '/billing#credits');
    } catch (error) { creditStatus.textContent = error.message; }
  }
  await Promise.allSettled([
    loadCredits().catch(error => { el('billing-usage').textContent = error.message; }),
    creditRequest().then(data => {
      if (!data.enabled) {
        if (!creditStatus.textContent) creditStatus.textContent = 'Credit purchases are unavailable.';
        return;
      }
      const formatter = new Intl.NumberFormat(undefined, { style:'currency', currency:data.currency });
      const denominator = 10 ** formatter.resolvedOptions().maximumFractionDigits;
      buyCredits.textContent = 'Buy ' + data.credits + ' credits · ' + formatter.format(data.amount / denominator);
      buyCredits.hidden = false;
    }).catch(error => { if (!creditStatus.textContent) creditStatus.textContent = error.message; })
  ]);
}
void initializeCredits();
buyCredits.addEventListener('click', async () => {
  buyCredits.disabled = true;
  try {
    const data = await creditRequest({ action:'buy' });
    location.assign(data.url);
  } catch (error) {
    creditStatus.textContent = error.message;
    buyCredits.disabled = false;
  }
});

actions.addEventListener('click', async event => {
  const action = event.target.closest('[data-billing-action]')?.dataset.billingAction;
  if (!action) return;
  if (action === 'cancel' && !window.confirm('Turn off automatic renewal? Your subscription stays active until the end of your current intro or billing period.')) return;
  buttons.forEach(button => { button.disabled = true; });
  message.textContent = action === 'cancel' ? 'Turning off renewal…' : 'Opening Stripe…';
  try {
    const data = await billingRequest(action);
    if (action === 'cancel' && data.endsAt) {
      buttons.find(button => button.dataset.billingAction === 'cancel').hidden = true;
      actions.hidden = buttons.every(button => button.hidden);
      message.textContent = 'Automatic renewal is off. Your subscription ends ' + formatDate(data.endsAt) + '.';
      buttons.forEach(button => { button.disabled = false; });
      await billingRequest().then(showBilling).catch(() => {});
      return;
    }
    location.assign(data.url);
  } catch (error) {
    message.textContent = error.message;
    buttons.forEach(button => { button.disabled = false; });
  }
});

fetch('/api/billing/signup',{cache:'no-store'}).then(response => response.ok ? response.json() : null).then(data => {
  if (!data?.starterIntro) return;
  const dollars = cents => new Intl.NumberFormat(undefined,{style:'currency',currency:'USD'}).format(cents/100);
  el('starter-plan-price').textContent = dollars(data.starterIntro.renewal)+' / month after intro';
  el('starter-plan-intro').textContent = data.starterIntro.offers
    .map(offer => offer.weeks+' weeks for '+dollars(offer.amount)).join(' · ');
}).catch(() => {});
