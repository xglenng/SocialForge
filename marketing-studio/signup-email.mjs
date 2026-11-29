const escapeHtml = value => value.replace(/[&<>"']/g, character => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[character]);

export function signupEmail(link, businessName) {
  const confirmed = Boolean(businessName);
  const subject = confirmed ? 'Your SocialForge workspace is ready' : 'Confirm your SocialForge email';
  const title = confirmed ? 'Signup confirmed' : 'Confirm your email';
  const intro = confirmed
    ? 'Your ' + businessName + ' workspace is ready. You can start creating and planning content for your business.'
    : 'Confirm this email address to create your business workspace in SocialForge.';
  const button = confirmed ? 'Open your workspace' : 'Confirm email';
  const note = confirmed
    ? 'You joined the SocialForge pilot. There is no payment due for this signup.'
    : 'This one-time link expires in one hour. If you didn’t request a SocialForge account, you can ignore this email.';
  const summary = confirmed
    ? '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:22px 0;background:#edf5ef;border:1px solid #d9e7de;border-radius:12px"><tr><td style="padding:16px;color:#193d2c;font:16px/1.5 Arial,sans-serif"><strong>' +
      escapeHtml(businessName) + '</strong><br>SocialForge pilot workspace</td></tr></table>'
    : '';

  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${title}</title></head>
<body style="margin:0;background:#f3f7f2;color:#18251f">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f3f7f2">
<tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#fff;border:1px solid #d9e7de;border-radius:16px">
<tr><td style="padding:26px;font:16px/1.6 Arial,sans-serif">
<p style="margin:0 0 22px;color:#15543e;font:bold 23px Arial,sans-serif">SocialForge</p>
<h1 style="margin:0 0 12px;color:#18251f;font:32px/1.15 Georgia,serif">${title}</h1>
<p style="margin:0 0 18px">${escapeHtml(intro)}</p>
${summary}
<p style="margin:22px 0"><a href="${escapeHtml(link)}" style="display:inline-block;background:#15543e;color:#fff;border-radius:8px;padding:12px 19px;text-decoration:none;font-weight:bold">${button}</a></p>
<p style="margin:0;color:#40584b;font-size:14px">${note}</p>
</td></tr></table>
</td></tr></table>
</body></html>`;
  return { subject, html, text: [title, intro, button + '\n' + link, note].join('\n\n') };
}
