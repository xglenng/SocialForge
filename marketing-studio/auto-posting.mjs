import { randomUUID } from 'node:crypto';
import { compatibleChannels, maxCampaignDrafts } from './web/campaign-refresh.js';

const day = 86400000;
const formats = ['graphic', 'carousel', 'reel', 'story'];
const channels = ['instagram', 'facebook', 'tiktok'];
const tones = ['brand', 'friendly', 'professional', 'bold'];
const directions = ['education', 'process', 'promotion', 'faq'];

export function validateAutoPosting(input) {
  if (!input || !Number.isInteger(input.frequency) || input.frequency < 1 || input.frequency > 7 ||
      typeof input.time !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(input.time) || !tones.includes(input.tone) ||
      typeof input.timezone !== 'string' || input.timezone.length > 80 ||
      typeof input.topics !== 'string' || input.topics.length > 500 ||
      typeof input.enabled !== 'boolean') return null;
  const validList = (list, allowed) => Array.isArray(list) && list.length > 0 &&
    list.length <= allowed.length && new Set(list).size === list.length && list.every(value => allowed.includes(value));
  if (!validList(input.channels, channels) || !validList(input.formats, formats) ||
      !validList(input.directions, directions) ||
      !input.channels.every(channel => input.formats.some(format => compatibleChannels([channel], format).length)) ||
      !input.formats.every(format => compatibleChannels(input.channels, format).length)) return null;
  try { new Intl.DateTimeFormat('en', { timeZone: input.timezone }); } catch { return null; }
  const { enabled, frequency, time, timezone, tone, topics } = input;
  return { enabled, frequency, time, timezone, tone, topics: topics.trim(), channels: input.channels,
    formats: input.formats, directions: input.directions };
}

function localTime(zone, timestamp) {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: zone, year: 'numeric', month: 'numeric',
    day: 'numeric', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' }).formatToParts(timestamp);
  const { year, month, day, hour, minute } = Object.fromEntries(parts.map(({type,value}) => [type, Number(value)]));
  return Date.UTC(year, month - 1, day, hour, minute);
}

function utcTime(zone, date, time) {
  const desired = Date.parse(date + 'T' + time + ':00Z');
  const offsets = [-day, day].map(delta => localTime(zone, desired + delta) - desired - delta);
  const candidates = offsets.map(offset => desired - offset);
  // On a skipped clock hour, select the first candidate after the requested local time.
  return Math.min(...candidates.filter(candidate => localTime(zone, candidate) >= desired));
}

export function upcomingAutoWeeks(settings, now = Date.now(), includeCurrent = false) {
  const local = new Date(localTime(settings.timezone, now));
  local.setUTCHours(0, 0, 0, 0);
  const monday = local.getTime() - ((local.getUTCDay() + 6) % 7) * day + (includeCurrent ? 0 : 7 * day);
  return Array.from({length:4}, (_, index) => {
    const start = new Date(monday + index * 7 * day).toISOString().slice(0, 10);
    return { start, opens: utcTime(settings.timezone, new Date(monday + (index * 7 - 1) * day).toISOString().slice(0,10), '00:00') };
  });
}

const copy = {
  education: { brand: 'Here’s one thing to know about', friendly: 'Let’s talk about', professional: 'What to consider about', bold: 'Start here if you want to understand' },
  process: { brand: 'Take a look behind the scenes at', friendly: 'Come behind the scenes with us for', professional: 'A look at the steps behind', bold: 'See what really goes into' },
  promotion: { brand: 'Explore', friendly: 'Want to check out', professional: 'Learn more about', bold: 'Ready to take the next step with' },
  faq: { brand: 'Got questions about', friendly: 'Curious about', professional: 'A common question about', bold: 'Let’s clear up a question about' }
};
const notes = {
  education: 'Add a specific tip your audience can act on.',
  process: 'Show an actual step, example, or process from the business.',
  promotion: 'Verify offer terms and availability before sharing.',
  faq: 'Replace the starter hook with a real customer question and a clear answer.'
};

export function appendAutoPostingWeek(campaign, profile, settings, start, now = Date.now()) {
  const drafts = [...(campaign?.drafts ?? [])];
  const scheduled = [...(campaign?.scheduled ?? [])];
  const planDates = { ...campaign?.planDates };
  const destinations = { ...campaign?.destinations };
  const options = settings.formats.filter(format => compatibleChannels(settings.channels, format).length);
  if (!options.length) return { campaign, count: 0 };
  const themes = [...new Set((settings.topics || profile.themes || '').split(/[,;\n]+/).map(text => text.trim()).filter(Boolean))];
  if (!themes.length) themes.push(profile.offer);
  const week = Math.floor(Date.parse(start) / (7 * day));
  let count = 0;
  for (let slot = 0; slot < settings.frequency; slot++) {
    if (drafts.length >= maxCampaignDrafts) break;
    const date = new Date(Date.parse(start) + Math.floor(slot * 7 / settings.frequency) * day).toISOString().slice(0,10);
    const stamp = utcTime(settings.timezone, date, settings.time);
    if (stamp <= now) continue;
    const format = options[(week + slot) % options.length];
    const targets = compatibleChannels(settings.channels, format);
    const [channel] = targets;
    const theme = themes[(week + slot) % themes.length];
    const direction = settings.directions[(week + slot) % settings.directions.length];
    const hook = copy[direction][settings.tone] + ' ' + theme.replace(/[.!?]+$/, '') + (direction === 'faq' ? '?' : '.');
    const details = notes[direction] + '\nAudience: ' + profile.audience + '\nTone: ' +
      (settings.tone === 'brand' ? profile.voice : settings.tone) + '\nFormat: ' + format;
    scheduled.push(drafts.length);
    planDates[drafts.length] = new Date(stamp).toISOString();
    destinations[drafts.length] = targets;
    drafts.push([Number(date.slice(-2)), channel, hook.slice(0,150), hook + '\n\n' + profile.cta,
      details, 'website', format, 'manual', randomUUID()]);
    count++;
  }
  const source = campaign?.source ?? { kind:'business', source:profile.website, links:{ website:profile.ctaUrl } };
  return { campaign: { ...campaign, source, drafts, scheduled, planDates, destinations }, count };
}
