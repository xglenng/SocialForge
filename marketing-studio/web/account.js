const el = id => document.getElementById(id);
const status = el('account-status');
const query = new URLSearchParams(location.search);
const fragment = new URLSearchParams(location.hash.slice(1));
const billingStep = query.get('billing');
for (const field of document.querySelectorAll('input[type="password"]')) {
  const wrapper = document.createElement('span');
  wrapper.className = 'password-field';
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'password-toggle';
  const container = field.parentElement;
  const label = container.firstChild.textContent.trim();
  const caption = document.createElement('label');
  field.id = field.form.id + '-' + field.name;
  caption.htmlFor = field.id;
  caption.textContent = label;
  button.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M2 12c2.2-4 5.8-6 10-6s7.8 2 10 6c-2.2 4-5.8 6-10 6s-7.8-2-10-6Z"/><circle cx="12" cy="12" r="2.5"/><path d="m4 4 16 16" class="password-slash"/></svg>';
  button.setAttribute('aria-label', 'Show ' + label.toLowerCase());
  const fieldGroup = document.createElement('div');
  fieldGroup.className = 'password-group';
  for (const { name, value } of container.attributes) fieldGroup.setAttribute(name, value);
  fieldGroup.append(caption, wrapper, ...container.querySelectorAll('small'));
  wrapper.append(field, button);
  container.replaceWith(fieldGroup);
  button.addEventListener('click', () => {
    const visible = field.type === 'password';
    field.type = visible ? 'text' : 'password';
    button.classList.toggle('password-visible', visible);
    button.setAttribute('aria-label', (visible ? 'Hide ' : 'Show ') + label.toLowerCase());
  });
}
const inviteToken = fragment.get('invite');
const resetToken = fragment.get('reset');
const isSignupInvite = fragment.get('signup') === '1';
const isSignup = query.get('signup') === '1';
const isForgot = query.get('forgot') === '1';
const isMaiaInvite = fragment.get('workspace') === 'maia';
const isProfile = query.get('setup') === 'maia' || query.get('profile') === '1';
const isInvite = !inviteToken && query.get('invite') === '1';
const profileForm = el('profile-form');
const profileSteps = [...profileForm.querySelectorAll('[data-profile-step]')];
const wizard = Boolean(inviteToken && !isMaiaInvite);
let profileStep = 0;
const verifiedEmail = el('signup-verified-email');
const verifiedEmailInput = verifiedEmail.querySelector('input');

function showProfileStep(index, focus = false) {
  profileStep = index;
  const stepTitle = ['Tell us about your business', 'Shape your campaign'][index];
  el('onboarding').querySelector('h1').textContent = stepTitle;
  el('profile-progress').hidden = false;
  el('profile-progress').textContent = 'Step ' + (index + 1) + ' of ' + profileSteps.length;
  el('profile-step-actions').hidden = false;
  el('profile-previous').hidden = index === 0;
  el('profile-next').hidden = index === profileSteps.length - 1;
  profileSteps.forEach((step, position) => { step.hidden = position !== index; });
  for (const id of ['invite-email-field', 'maia-password', 'invite-confirmation-field']) {
    const inactive = index === 0 || (isSignupInvite && id === 'invite-email-field');
    el(id).hidden = inactive;
    el(id).querySelector('input').disabled = inactive;
  }
  verifiedEmail.hidden = !isSignupInvite || index === 0 || !verifiedEmailInput.value;
  profileForm.querySelector('button[type=submit]').hidden = index === 0;
  if (focus) profileSteps[index].querySelector('input,textarea').focus();
}

function nextProfileStep() {
  for (const field of profileSteps[profileStep].querySelectorAll('input,textarea')) {
    if (!field.reportValidity()) return;
  }
  showProfileStep(profileStep + 1, true);
}
el('profile-next').addEventListener('click', nextProfileStep);
el('profile-previous').addEventListener('click', () => showProfileStep(profileStep - 1, true));


async function request(path, options) {
  const response = await fetch(path, { cache: 'no-store', ...options });
  if (response.status === 401 && path === '/api/business') {
    location.replace('/account');
    return null;
  }
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Please try again.');
  return data;
}

async function send(form, path, method, payload, onSuccess) {
  const submit = form.querySelector('button[type=submit]');
  submit.disabled = true;
  status.textContent = 'Working…';
  try {
    const data = await request(path, { method, headers: {'Content-Type':'application/json'}, body: JSON.stringify(payload) });
    if (data) onSuccess(data);
  } catch (error) {
    status.textContent = error.message || 'Please try again.';
  } finally {
    submit.disabled = false;
  }
}

const openWorkspace = () => { location.href = '/'; };
const userValues = form => Object.fromEntries(new FormData(form));

el('login-form').addEventListener('submit', event => {
  event.preventDefault();
  const form = event.currentTarget;
  send(form, '/api/session', 'POST', userValues(form), openWorkspace);
});
el('setup-form').addEventListener('submit', event => {
  event.preventDefault();
  const form = event.currentTarget;
  const { email, password, confirmation } = userValues(form);
  if (password !== confirmation) {
    status.textContent = 'The passwords must match.';
    form.elements.confirmation.focus();
    return;
  }
  send(form, '/api/setup', 'POST', { email, password }, openWorkspace);
});

el('account-link-form').addEventListener('submit', event => {
  event.preventDefault();
  const form = event.currentTarget;
  const { email } = userValues(form);
  send(form, isSignup ? '/api/account/signup' : '/api/account/password-reset', 'POST', { email }, () => {
    form.hidden = true;
    if (!isSignup) {
      status.textContent = 'If this email has an account, we’ll send a password reset link.';
      return;
    }
    const heading = el('account-link-heading');
    heading.textContent = 'Check your email';
    el('account-link-instructions').textContent = 'Look for “Confirm your SocialForge email” at ' + email.trim() +
      '. Open the email and select Confirm email to verify your address and finish setting up your account.';
    el('signup-email-help').hidden = false;
    heading.focus();
  });
});

el('reset-form').addEventListener('submit', event => {
  event.preventDefault();
  const form = event.currentTarget;
  const { password, confirmation } = userValues(form);
  if (password !== confirmation) {
    status.textContent = 'The passwords must match.';
    form.elements.confirmation.focus();
    return;
  }
  send(form, '/api/account/password-reset/complete', 'POST', { token: resetToken, password }, () => {
    form.reset();
    location.replace('/account?password=updated');
  });
});

if (billingStep) {
  el('billing-panel').hidden = false;
  const form = el('billing-form');
  const checkout = data => {
    if (data.completed) openWorkspace();
    else if (data.url) location.assign(data.url);
  };
  form.addEventListener('submit', event => {
    event.preventDefault();
    send(form, '/api/billing/signup', 'POST', userValues(form), checkout);
  });
  const submit = form.querySelector('button[type=submit]');
  submit.disabled = true;
  request('/api/billing/signup').then(config => {
    if (config.starterIntro) {
      const {offers,extra,renewal,reelCredits,imageCredits} = config.starterIntro;
      const dollars = cents => new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(cents/100);
      const count = credits => new Intl.NumberFormat('en-US').format(credits);
      for (const [index,option] of offers.entries()) {
        const label = document.createElement('label');
        label.className = 'starter-plan-option';
        const input = document.createElement('input');
        input.type = 'radio';
        input.name = 'intro';
        input.value = option.id;
        input.checked = index === 0;
        const details = document.createElement('span');
        details.className = 'starter-plan-details';
        const title = document.createElement('strong');
        title.textContent = option.weeks+'-week plan';
        const costs = document.createElement('span');
        costs.textContent = dollars(option.amount)+' upfront';
        const credits = document.createElement('small');
        credits.textContent = count(option.credits)+' credits';
        details.append(title,costs,credits);

        const rate = document.createElement('span');
        rate.className = 'starter-plan-rate';
        const daily = document.createElement('strong');
        daily.textContent = dollars(option.amount/(option.weeks*7));
        const unit = document.createElement('small');
        unit.textContent = 'per day';
        rate.append(daily,unit);
        label.append(input,details,rate);
        if (option.id === '4-week') {
          const badge = document.createElement('span');
          badge.className = 'starter-plan-badge';
          badge.textContent = 'Popular';
          label.append(badge);
        }
        el('billing-intro-options').append(label);
      }
      const addon = document.createElement('input');
      addon.type = 'checkbox';
      addon.name = 'extraCredits';
      el('billing-intro-extra').append(addon,' Add '+count(extra.credits)+' credits for '+dollars(extra.amount)+' once');
      el('billing-renewal-price').textContent = dollars(renewal);
      const quote = () => {
        const choice = offers.find(option => option.id === form.elements.intro.value);
        el('billing-intro-included').textContent = choice.weeks+' weeks of access and '+
          count(choice.credits+(addon.checked ? extra.credits : 0))+' credits';
        el('billing-intro-total').textContent = dollars(choice.amount+(addon.checked ? extra.amount : 0));
        if (reelCredits > 0 && imageCredits > 0) {
          const reels = Math.floor(choice.credits/reelCredits);
          const images = Math.floor((choice.credits-reels*reelCredits)/imageCredits);
          el('billing-intro-pace').textContent = 'Base bundle example over '+choice.weeks+' weeks · '+
            reels+' finished 10-second Reels ('+reelCredits+' credits each) and '+
            images+' generated images ('+imageCredits+' credits each).';
        }
        el('billing-renewal-start').textContent = 'Starter renews automatically after '+choice.weeks+
          ' weeks. Cancel in Billing before the renewal date.';
      };
      form.addEventListener('change',quote);
      quote();
      el('billing-intro').hidden = false;
    }
    submit.disabled = false;
    el('billing-offer').hidden = !config.promoEnabled;
    el('billing-interval-field').hidden = !config.annualEnabled;
    form.elements.interval.disabled = !config.annualEnabled;
    if (billingStep === 'complete') send(form, '/api/billing/signup', 'POST', { verifyOnly: true }, checkout);
  }).catch(error => { status.textContent = error.message; });
} else if (resetToken) {
  el('reset-panel').hidden = false;
} else if (inviteToken) {
  el('onboarding').hidden = false;
  el('profile-back').textContent = 'Sign in instead';
  el('profile-back').href = '/account';
  el('onboarding').querySelector('h1').textContent = isMaiaInvite ? 'Join Maia Front Desk' : 'Set up your business';
  if (isMaiaInvite) {
    el('onboarding').querySelector('p').textContent = 'Use the invited email address and choose a password to open the existing Maia workspace.';
    const fields = el('business-fields');
    fields.hidden = true;
    fields.querySelectorAll('input,textarea').forEach(field => { field.disabled = true; });
  }
  el('invite-email-field').hidden = isSignupInvite;
  el('invite-confirmation-field').hidden = false;
  for (const name of isSignupInvite ? ['confirmation', 'password'] : ['email', 'confirmation', 'password']) {
    profileForm.elements[name].disabled = false;
    profileForm.elements[name].required = true;
  }
  const submit = profileForm.querySelector('button[type=submit]');
  submit.textContent = isSignupInvite ? 'Finish setup' : 'Accept invite';
  submit.disabled = false;
  if (wizard) showProfileStep(0);
  if (isSignupInvite) {
    request('/api/account/signup-identity', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token: inviteToken })
    }).then(data => {
      verifiedEmailInput.value = data.email;
      verifiedEmail.hidden = profileStep === 0;
    }).catch(error => { status.textContent = error.message; });
  }
} else if (isSignup || isForgot) {
  el('account-link-panel').hidden = false;
  el('signup-forgot').hidden = !isSignup;
  el('signup-sidekick').hidden = !isSignup;
  if (isSignup) el('account-link-form').querySelector('button[type=submit]').textContent = 'Sign up';
  el('forgot-signup').hidden = !isForgot;
  el('account-link-heading').textContent = isSignup ? 'Create a business account' : 'Reset your password';
  el('account-link-instructions').textContent = isSignup ? 'Enter your email. You’ll verify your address before setting up your business workspace.'
    : 'Enter the email you use to sign in.';
} else if (isInvite) {
  request('/api/session').then(account => {
    if (!account.canInvite) throw new Error('Only the owner can invite a business.');
    el('invite-panel').hidden = false;
    el('invite-send-field').hidden = !account.canEmailInvite;
  }).catch(error => { status.textContent = error.message; });
} else if (isProfile) {
  el('onboarding').hidden = false;
  request('/api/session').then(session => {
    if (session) el('settings-admin').hidden = !(session.canManageMetaAdLibrary || session.canViewAccountUsage);
  }).catch(() => {});

  request('/api/business').then(data => {
    if (!data) return;
    for (const [key, value] of Object.entries(data.profile)) {
      if (profileForm.elements[key]) profileForm.elements[key].value = value;
    }
    savedWebsite = data.profile.website;
    el('website-refresh').hidden = !data.configured || !savedWebsite;
    el('invite-email-field').hidden = data.configured;
    el('invite-email-field').firstChild.textContent = 'Email address';
    profileForm.elements.email.disabled = data.configured;
    profileForm.elements.email.required = !data.configured;
    el('maia-password').hidden = data.configured;
    profileForm.elements.password.disabled = data.configured;
    profileForm.elements.password.required = !data.configured;
    el('onboarding').querySelector('h1').textContent = data.configured ? 'Business profile' : 'Set up Maia';
    profileForm.querySelector('button[type=submit]').disabled = false;
  }).catch(error => { status.textContent = error.message; });
} else if (query.get('switch') === '1') {
  const panel = el('sign-in');
  panel.hidden = false;
  el('switch-back').hidden = false;
  panel.querySelector('h1').textContent = 'Switch business profile';
  panel.querySelector('p').textContent = 'Sign in with the email or username for the workspace you want to open.';
  el('login-form').querySelector('button[type=submit]').textContent = 'Switch profile';
} else {
  el('sign-in').hidden = false;
  if (query.get('password') === 'updated') status.textContent = 'Password updated. Sign in with your new password.';
  fetch('/api/setup', { cache: 'no-store' }).then(response => response.ok ? response.json() : null).then(setup => {
    if (setup && !setup.configured) {
      el('sign-in').hidden = true;
      el('first-account').hidden = false;
    }
  }).catch(() => {});
}

el('invite-form').addEventListener('submit', event => {
  event.preventDefault();
  const form = event.currentTarget;
  const { email, target } = userValues(form);
  const sendEmail = !el('invite-send-field').hidden && form.elements.send.checked;
  send(form, '/api/business-invites', 'POST', { email, target, send: sendEmail }, data => {
    el('invite-link').value = data.link;
    el('invite-result').hidden = false;
    status.textContent = data.emailAccepted ? 'Invite email accepted by Resend.' : sendEmail ? 'Invite created. Email delivery could not be confirmed. You can copy the link.' : 'Invite ready to share.';
  });
});

el('copy-invite').addEventListener('click', async () => {
  const link = el('invite-link');
  try {
    await navigator.clipboard.writeText(link.value);
    status.textContent = 'Invite link copied.';
  } catch {
    link.select();
    status.textContent = 'The link is selected. Copy it to share.';
  }
});

profileForm.addEventListener('submit', event => {
  event.preventDefault();
  if (wizard && profileStep === 0) {
    nextProfileStep();
    return;
  }
  const { email, password, confirmation, ...profile } = userValues(profileForm);
  if (inviteToken && password !== confirmation) {
    status.textContent = 'The passwords must match.';
    profileForm.elements.confirmation.focus();
    return;
  }
  if (inviteToken) {
    send(profileForm, '/api/business-invites/accept', 'POST', { token: inviteToken, signup: isSignupInvite, email, password, profile }, openWorkspace);
  } else {
    send(profileForm, '/api/business', 'PUT', { profile, email, password }, openWorkspace);
  }
});

const websiteRefreshLabels = {
  offer: 'What you offer', audience: 'Target audience', cta: 'Call to action', ctaUrl: 'Call-to-action link'
};
const websiteReview = el('website-refresh-review');
const websiteChanges = el('website-refresh-changes');
const websiteStatus = el('website-refresh-status');
let savedWebsite;

el('website-refresh-button').addEventListener('click', async event => {
  const button = event.currentTarget;
  if (profileForm.elements.website.value.trim() !== savedWebsite) {
    websiteStatus.textContent = 'Save the new website address before refreshing.';
    return;
  }
  button.disabled = true;
  websiteReview.hidden = true;
  websiteStatus.textContent = 'Reading your website…';
  try {
    const { suggestions, website } = await request('/api/business/website-preview', { method: 'POST' });
    if (profileForm.elements.website.value.trim() !== website) {
      websiteStatus.textContent = 'The website address changed. Reopen the saved profile to refresh.';
      return;
    }
    websiteChanges.replaceChildren();
    for (const [key, label] of Object.entries(websiteRefreshLabels)) {
      const current = profileForm.elements[key].value;
      const suggested = suggestions[key];
      if (!suggested || current === suggested) continue;
      const row = document.createElement('div');
      const choice = document.createElement('label');
      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.checked = true;
      checkbox.dataset.field = key;
      checkbox.value = suggested;
      choice.append(checkbox, ' ' + label);
      const before = document.createElement('p');
      before.textContent = 'Current · ' + current;
      const after = document.createElement('p');
      after.textContent = 'Suggested · ' + suggested;
      row.append(choice, before, after);
      websiteChanges.append(row);
    }
    websiteReview.hidden = !websiteChanges.childElementCount;
    websiteStatus.textContent = websiteReview.hidden
      ? 'No changes found in the business details on your website.'
      : 'Choose the changes you want to apply, then save your business profile.';
  } catch (error) {
    websiteStatus.textContent = error.message;
  } finally {
    button.disabled = false;
  }
});

el('website-refresh-apply').addEventListener('click', () => {
  if (profileForm.elements.website.value.trim() !== savedWebsite) {
    websiteReview.hidden = true;
    websiteStatus.textContent = 'Save the new website address before refreshing.';
    return;
  }
  const selected = websiteChanges.querySelectorAll('input:checked');
  if (!selected.length) {
    websiteStatus.textContent = 'Select at least one change to apply.';
    return;
  }
  for (const checkbox of selected) profileForm.elements[checkbox.dataset.field].value = checkbox.value;
  websiteReview.hidden = true;
  websiteStatus.textContent = 'Suggestions applied. Save your business profile to use them in new content.';
});
