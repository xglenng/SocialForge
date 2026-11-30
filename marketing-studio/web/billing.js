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

billingRequest().then(data => {
  if (data.status === 'pilot') {
    el('billing-current').textContent = 'Pilot access';
    el('billing-summary').textContent = 'This workspace has no paid subscription.';
    return;
  }
  el('billing-current').textContent = data.plan;
  const details = [data.status.replaceAll('_', ' ')];
  if (data.amount != null && data.currency && data.interval) {
    const amount = new Intl.NumberFormat(undefined, { style:'currency', currency:data.currency,
      currencyDisplay:'code' });
    const divisor = 10 ** amount.resolvedOptions().maximumFractionDigits;
    const interval = data.intervalCount > 1 ? data.intervalCount + ' ' + data.interval + 's' : data.interval;
    details.push(amount.format(data.amount / divisor) + ' / ' + interval);
  }
  if (data.endsAt) details.push('Ends ' + formatDate(data.endsAt));
  else if (data.nextAt && data.status === 'trialing') details.push('Trial ends ' + formatDate(data.nextAt));
  else if (data.nextAt && data.status === 'active') details.push('Renews ' + formatDate(data.nextAt));
  el('billing-summary').textContent = details.join(' · ');
  for (const button of buttons) button.hidden = !data[{
    change: 'canChange', manage: 'canManage', cancel: 'canCancel'
  }[button.dataset.billingAction]];
  actions.hidden = !data.canManage;
  if (!data.canManage) message.textContent = 'The billing portal is currently unavailable.';
}).catch(error => {
  el('billing-summary').textContent = 'Subscription details unavailable.';
  message.textContent = error.message;
});

fetch('/api/generation-usage', { cache:'no-store' }).then(async response => {
  if (!response.ok) return;
  const data = await response.json();
  el('billing-usage').textContent = data.campaignsRemaining + ' campaigns and ' + data.imagesRemaining +
    ' extra AI images remaining · Resets ' + formatDate(Date.parse(data.resetAt) / 1000);
}).catch(() => {});

actions.addEventListener('click', async event => {
  const action = event.target.closest('[data-billing-action]')?.dataset.billingAction;
  if (!action) return;
  buttons.forEach(button => { button.disabled = true; });
  message.textContent = 'Opening Stripe…';
  try {
    const data = await billingRequest(action);
    location.assign(data.url);
  } catch (error) {
    message.textContent = error.message;
    buttons.forEach(button => { button.disabled = false; });
  }
});
