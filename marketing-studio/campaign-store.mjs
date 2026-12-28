import { createHash, createHmac, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { campaignMediaIndices, campaignPeriods, campaignReel, compatibleChannels, canBundle, creatorScheduleKey, destinationsFor, draftSlot, maxCampaignDrafts, preserveApprovedPosts } from './web/campaign-refresh.js';

import { appendAutoPostingWeek, upcomingAutoWeeks } from './auto-posting.mjs';

const studio = 'https://www.embellishedstudios.com';
const paths = {
  tattoo: '/tattoo-request-form/',
  piercing: '/piercing-request-form/',
  training: '/piercing-trainings/',
  contact: '/contact/'
};
const channels = new Set(['instagram', 'facebook', 'video', 'email', 'social', 'tiktok']);
export const creditCosts = { post: 5, image: 5, reel: 15, appDemo: 30, videoClip: 65, campaign: campaignPeriods.month.credits };
export const creditPlans = { starter: 500, growth: 1250, studio: 3000 };
export const creditPack = 100;
const maxMediaAssets = 200;
const maxMediaBytes = 1024 * 1024 * 1024;
const currentMonth = "date_trunc('month', now() AT TIME ZONE 'America/Denver')::date";
const jobIdPattern = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;
const empty = { version: 0, campaign: null };

function validSource(source) {
  return source && source.source === studio + '/' && source.links &&
    Object.entries(source.links).every(([key, url]) => Object.hasOwn(paths, key) && url === studio + paths[key]) &&
    Object.hasOwn(source.links, 'tattoo') && Object.hasOwn(source.links, 'piercing') &&
    (source.checkedAt === null || (typeof source.checkedAt === 'string' && Number.isFinite(Date.parse(source.checkedAt))));
}

function validBusinessSource(source, profile) {
  if (!source || !profile || source.kind !== 'business' ||
      typeof source.source !== 'string' || typeof source.links?.website !== 'string') return false;
  if (Object.keys(source.links).length !== 1) return false;
  for (const value of [source.source, source.links.website]) {
    try {
      const url = new URL(value);
      if (url.protocol !== 'https:' || url.username || url.password) return false;
    } catch { return false; }
  }
  return true;
}

function validCampaign(campaign, workspace, profile) {
  if (!campaign || !Array.isArray(campaign.scheduled) ||
      (campaign.source !== null && !(workspace !== 'embellished-studios' ? validBusinessSource(campaign.source, profile) : validSource(campaign.source)))) return false;

  const { drafts, scheduled, source, approved = [], edits = {}, planDates = {}, media = {}, bundles = {}, destinations = {}, immediate = {}, instagramStories = {}, draftBriefs = {} } = campaign;
  if (drafts !== undefined && (!source || !Array.isArray(drafts) || drafts.length > maxCampaignDrafts ||
      !drafts.every(row => Array.isArray(row) && (row.length === 6 || ((row.length === 8 || (row.length === 9 && row[7] === 'manual' &&
        typeof row[8] === 'string' && jobIdPattern.test(row[8]))) &&
        ['reel','carousel','graphic','story','email'].includes(row[6]) && typeof row[7] === 'string' && row[7].length <= 40)) &&
        Number.isInteger(row[0]) && row[0] >= 1 && row[0] <= 31 &&
        channels.has(row[1]) && row.slice(2, 5).every(text => typeof text === 'string' && text.length <= 8000) &&
        Object.hasOwn(source.links, row[5])) ||
      new Set(drafts.map(draftSlot)).size !== drafts.length)) return false;

  const length = drafts?.length ?? (workspace !== 'embellished-studios' ? 0 : source ? 9 + (source.links.contact ? 2 : 0) + (source.links.training ? 1 : 0) : 12);
  const validIndex = index => Number.isInteger(index) && index >= 0 && index < length;
  const validList = list => Array.isArray(list) && list.length <= length && new Set(list).size === list.length && list.every(validIndex);
  const validMap = (map, validate) => map && typeof map === 'object' && !Array.isArray(map) &&
    Object.entries(map).every(([index, value]) => String(Number(index)) === index && validIndex(Number(index)) && validate(value));
  const dateValid = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value) &&
    Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value;
  const creatorSchedule = campaign.creatorSchedule ?? {};
  if (typeof creatorSchedule !== 'object' || Array.isArray(creatorSchedule) ||
      Object.entries(creatorSchedule).some(([id, scheduled]) => !dateValid(scheduled?.at) ||
        (scheduled.account !== undefined && !/^\d+$/.test(scheduled.account)) ||
        (scheduled.facebookPage !== undefined && !/^\d+$/.test(scheduled.facebookPage)) ||
        !drafts?.some(draft => creatorScheduleKey(draft) === id && ['graphic', 'reel'].includes(draft[6])))) return false;
  const adOverlays = campaign.adOverlays ?? {};
  if (!adOverlays || typeof adOverlays !== 'object' || Array.isArray(adOverlays) ||
      Object.keys(adOverlays).length > maxCampaignDrafts ||
      Object.entries(adOverlays).some(([id,overlay]) => !jobIdPattern.test(id) || !overlay ||
        typeof overlay.sourceId !== 'string' || !jobIdPattern.test(overlay.sourceId) ||
        typeof overlay.outputId !== 'string' || !jobIdPattern.test(overlay.outputId) ||
        ![['brand',54],['benefit',76],['cta',48],['postLink',500]].every(([key,limit]) =>
          typeof overlay[key] === 'string' && overlay[key].length <= limit) ||
        !['panel','sign','light','plain'].includes(overlay.style) ||
        !['auto','sans','serif','handwritten'].includes(overlay.font) ||
        !['auto','white','ink','green','gold'].includes(overlay.color) ||
        !Number.isInteger(overlay.size) || overlay.size < 40 || overlay.size > 100 ||
        (overlay.lines !== undefined && (!overlay.lines ||
          !['brand','benefit','cta'].every(key => {
            const line = overlay.lines[key];
            return line && Number.isInteger(line.x) && line.x >= 10 && line.x <= 90 &&
              Number.isInteger(line.y) && line.y >= 5 && line.y <= 95 &&
              Number.isInteger(line.size * 2) && line.size >= 2 && line.size <= 10 &&
              (line.angle === undefined || (Number.isInteger(line.angle) && line.angle >= -180 && line.angle <= 180));
          }))) ||
        (overlay.position != null && ![overlay.position.x,overlay.position.y].every(value =>
          Number.isInteger(value) && value >= 0 && value <= 100)))) return false;
  const mediaValid = item => item && ['photo', 'reel', 'carousel'].includes(item.format) && typeof item.approved === 'boolean' &&
    Array.isArray(item.ids) && new Set(item.ids).size === item.ids.length &&
    item.ids.every(id => typeof id === 'string' && /^[a-f0-9-]{36}$/.test(id)) &&
    (item.format === 'carousel' ? item.ids.length >= 2 && item.ids.length <= 10 : item.ids.length === 1);
  const bundlesValid = validMap(bundles, value => value === true) &&
    (!drafts || Object.keys(bundles).every(index => canBundle(drafts[index])));
  const destinationsValid = destinations && typeof destinations === 'object' && !Array.isArray(destinations) && (drafts ? Object.entries(destinations).every(([index, list]) =>
    String(Number(index)) === index && validIndex(Number(index)) && Array.isArray(list) && list.length > 0 &&
    new Set(list).size === list.length && list.includes(drafts[index][1]) &&
    compatibleChannels(list, drafts[index][6]).length === list.length) : !Object.keys(destinations).length);
  return validList(campaign.calendarHidden ?? []) && validList(campaign.dashboardHidden ?? []) && validMap(draftBriefs, brief => typeof brief === 'string' && brief.length <= 1200) &&
    validMap(instagramStories, id => typeof id === 'string' && drafts?.some(draft => draft[6] === 'story' && draft[8] === id)) && validMap(immediate, value => value === true) && destinationsValid && bundlesValid && validList(scheduled) && validList(approved) && validMap(planDates, dateValid) && validMap(media, mediaValid) && edits && !Array.isArray(edits) &&
    typeof edits === 'object' && Object.entries(edits).every(([index, edit]) =>
      String(Number(index)) === index && validIndex(Number(index)) && Array.isArray(edit) && edit.length === 3 &&
      edit.every(value => typeof value === 'string' && value.length <= 8000));
}

export function respond(response, status, data) {
  response.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'private, no-store' });
  response.end(JSON.stringify(data));
}

export async function readJson(request) {
  const chunks = [];
  let bytes = 0;
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    bytes += chunk.length;
    if (bytes > 512 * 1024) {
      request.resume();
      throw new RangeError('Campaign payload too large');
    }
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

export async function createCampaignStore(connectionString) {
  const { Pool } = await import('pg');
  const pool = new Pool({ connectionString, max: 4, connectionTimeoutMillis: 5000, statement_timeout: 8000 });
  pool.on('error', error => console.error('Campaign storage connection error:', error.code ?? error.name));
  const client = await pool.connect();
  let sessionKey;
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock($1)', [165670206]);
    await client.query(`
      CREATE TABLE IF NOT EXISTS socialforge_campaign_state (
        workspace text PRIMARY KEY,
        version integer NOT NULL CHECK (version > 0),
        campaign jsonb NOT NULL
      )
    `);
    await client.query(`CREATE TABLE IF NOT EXISTS socialforge_meta_ad_connection (
      id boolean PRIMARY KEY CHECK (id), credential bytea NOT NULL,
      expires_at timestamptz, verified_ads integer NOT NULL
    )`);
    await client.query('ALTER TABLE socialforge_meta_ad_connection ALTER COLUMN expires_at DROP NOT NULL');
    await client.query(`CREATE TABLE IF NOT EXISTS socialforge_meta_ad_state (
      id boolean PRIMARY KEY CHECK (id), state_hash text NOT NULL,
      expires_at timestamptz NOT NULL, claimed boolean NOT NULL DEFAULT false
    )`);
    await client.query(`CREATE TABLE IF NOT EXISTS socialforge_meta_marketing_accounts (
      workspace text PRIMARY KEY, account_id text NOT NULL, account_name text NOT NULL, credential bytea NOT NULL
    )`);
    await client.query(`CREATE TABLE IF NOT EXISTS socialforge_meta_marketing_states (
      workspace text PRIMARY KEY, state_hash text NOT NULL, expires_at timestamptz NOT NULL,
      claimed boolean NOT NULL DEFAULT false, credential bytea, accounts jsonb
    )`);
    await client.query(`CREATE TABLE IF NOT EXISTS socialforge_meta_paused_tests (
      workspace text PRIMARY KEY, account_id text NOT NULL, test jsonb NOT NULL
    )`);
    await client.query(`CREATE TABLE IF NOT EXISTS socialforge_meta_creative_revisions (
      workspace text NOT NULL, account_id text NOT NULL, ad_id text NOT NULL,
      creative_id text NOT NULL, previous_creative_id text NOT NULL,
      PRIMARY KEY (workspace, account_id, ad_id, creative_id)
    )`);
    await client.query(`CREATE TABLE IF NOT EXISTS socialforge_meta_video_copies (
      workspace text NOT NULL, account_id text NOT NULL, source_ad_id text NOT NULL,
      ad_set_name text NOT NULL, record jsonb NOT NULL,
      PRIMARY KEY (workspace, account_id, source_ad_id, ad_set_name)
    )`);
    await client.query(`CREATE TABLE IF NOT EXISTS socialforge_paid_ad_drafts (
      workspace text PRIMARY KEY, draft jsonb NOT NULL
    )`);
    await client.query(`CREATE TABLE IF NOT EXISTS socialforge_competitor_ads (
      workspace text NOT NULL, domain text NOT NULL, ads jsonb NOT NULL,
      PRIMARY KEY (workspace, domain)
    )`);
    await client.query(`CREATE TABLE IF NOT EXISTS socialforge_competitor_research (
      workspace text PRIMARY KEY, version integer NOT NULL, data jsonb NOT NULL
    )`);
    await client.query(`
      CREATE TABLE IF NOT EXISTS socialforge_maia_account (
        workspace text PRIMARY KEY CHECK (workspace = 'maia'),
        profile jsonb NOT NULL,
        username text NOT NULL DEFAULT 'maia',
        salt text NOT NULL,
        password_hash bytea NOT NULL
      )
    `);
    await client.query("ALTER TABLE socialforge_maia_account ADD COLUMN IF NOT EXISTS username text NOT NULL DEFAULT 'maia'");
    await client.query(`
      CREATE TABLE IF NOT EXISTS socialforge_session_key (
        id boolean PRIMARY KEY CHECK (id),
        secret bytea NOT NULL
      )
    `);
    await client.query('INSERT INTO socialforge_session_key (id, secret) VALUES (true, $1) ON CONFLICT DO NOTHING', [randomBytes(32)]);
    const key = await client.query('SELECT secret FROM socialforge_session_key WHERE id');
    sessionKey = key.rows[0].secret;
    await client.query(`
      CREATE TABLE IF NOT EXISTS socialforge_business_accounts (
        workspace text PRIMARY KEY,
        email text NOT NULL UNIQUE,
        profile jsonb NOT NULL,
        salt text NOT NULL,
        password_hash bytea NOT NULL
      )
    `);
    await client.query(`ALTER TABLE socialforge_business_accounts
      ADD COLUMN IF NOT EXISTS billing_pending boolean NOT NULL DEFAULT false,
      ADD COLUMN IF NOT EXISTS billing_checkout_id text,
      ADD COLUMN IF NOT EXISTS billing_subscription_id text`);
    await client.query(`
      CREATE TABLE IF NOT EXISTS socialforge_business_invites (
        token_hash text PRIMARY KEY,
        email text NOT NULL,
        expires_at timestamptz NOT NULL,
        redeemed_at timestamptz
      )
    `);
    await client.query("ALTER TABLE socialforge_business_invites ADD COLUMN IF NOT EXISTS target text NOT NULL DEFAULT 'new'");
    await client.query(`
      CREATE TABLE IF NOT EXISTS socialforge_password_resets (
        email text PRIMARY KEY,
        token_hash text NOT NULL UNIQUE,
        expires_at timestamptz NOT NULL
      )
    `);
    await client.query(`
      CREATE TABLE IF NOT EXISTS socialforge_revoked_sessions (
        workspace text PRIMARY KEY,
        revoked_at_ms bigint NOT NULL
      )
    `);
    await client.query(`
      CREATE TABLE IF NOT EXISTS socialforge_maia_logins (
        email text PRIMARY KEY,
        salt text NOT NULL,
        password_hash bytea NOT NULL
      )
    `);
    await client.query(`
      CREATE TABLE IF NOT EXISTS socialforge_instagram_states (
        workspace text PRIMARY KEY,
        state_hash text NOT NULL,
        expires_at timestamptz NOT NULL,
        claimed boolean NOT NULL DEFAULT false
      )
    `);
    await client.query(`ALTER TABLE socialforge_instagram_states ADD COLUMN IF NOT EXISTS candidates jsonb`);
    await client.query(`
      CREATE TABLE IF NOT EXISTS socialforge_instagram_connections (
        workspace text PRIMARY KEY,
        user_id text NOT NULL,
        username text NOT NULL,
        credential bytea NOT NULL,
        expires_at timestamptz NOT NULL
      )
    `);
    await client.query(`
      CREATE TABLE IF NOT EXISTS socialforge_facebook_connections (
        workspace text PRIMARY KEY, page_id text NOT NULL, name text NOT NULL, credential bytea NOT NULL
      )
    `);
    await client.query(`
      CREATE TABLE IF NOT EXISTS socialforge_facebook_states (
        workspace text PRIMARY KEY, state_hash text NOT NULL, expires_at timestamptz NOT NULL,
        claimed boolean NOT NULL DEFAULT false
      )
    `);
    await client.query(`
      CREATE TABLE IF NOT EXISTS socialforge_tiktok_connections (
        workspace text PRIMARY KEY, open_id text NOT NULL, name text NOT NULL, credential bytea NOT NULL
      )
    `);
    await client.query(`
      CREATE TABLE IF NOT EXISTS socialforge_tiktok_states (
        workspace text PRIMARY KEY, state_hash text NOT NULL, expires_at timestamptz NOT NULL,
        claimed boolean NOT NULL DEFAULT false
      )
    `);
    await client.query(`
      CREATE TABLE IF NOT EXISTS socialforge_tiktok_private_tests (
        workspace text NOT NULL, draft_id text NOT NULL, account_id text NOT NULL, publish_id text,
        PRIMARY KEY (workspace, draft_id)
      )
    `);
    await client.query(`ALTER TABLE socialforge_tiktok_states
      ADD COLUMN IF NOT EXISTS candidate_open_id text,
      ADD COLUMN IF NOT EXISTS candidate_name text,
      ADD COLUMN IF NOT EXISTS candidate_credential bytea`);
    await client.query(`ALTER TABLE socialforge_instagram_connections
      ALTER COLUMN expires_at DROP NOT NULL, ADD COLUMN IF NOT EXISTS business_id text`);
    await client.query(`
      CREATE TABLE IF NOT EXISTS socialforge_media (
        id uuid PRIMARY KEY,
        workspace text NOT NULL,
        name text NOT NULL,
        type text NOT NULL,
        bytes bytea NOT NULL,
        size integer NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now()
      )
    `);
    await client.query('CREATE INDEX IF NOT EXISTS socialforge_media_workspace_idx ON socialforge_media (workspace)');
    await client.query(`
      CREATE TABLE IF NOT EXISTS socialforge_image_jobs (
        workspace text NOT NULL,
        id uuid NOT NULL,
        total integer NOT NULL CHECK (total BETWEEN 1 AND 4),
        output_ids uuid[] NOT NULL DEFAULT '{}',
        status text NOT NULL DEFAULT 'running' CHECK (status IN ('running', 'completed', 'failed')),
        error text,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        PRIMARY KEY (workspace, id)
      )
    `);
    await client.query('ALTER TABLE socialforge_image_jobs ADD COLUMN IF NOT EXISTS draft_key text');
    await client.query('CREATE INDEX IF NOT EXISTS socialforge_image_jobs_draft_idx ON socialforge_image_jobs (workspace, draft_key, created_at DESC)');
    await client.query(`
      CREATE TABLE IF NOT EXISTS socialforge_monthly_usage (
        workspace text NOT NULL, month date NOT NULL,
        campaign_used boolean NOT NULL DEFAULT false,
        campaign_token uuid, expires_at timestamptz,
        images integer NOT NULL DEFAULT 0,
        PRIMARY KEY (workspace, month)
      )
    `);
    await client.query('ALTER TABLE socialforge_monthly_usage ADD COLUMN IF NOT EXISTS post_drafts integer NOT NULL DEFAULT 0');
    await client.query(`
      CREATE TABLE IF NOT EXISTS socialforge_auto_posting (
        workspace text PRIMARY KEY, settings jsonb NOT NULL, first_week date NOT NULL
      )
    `);
    await client.query(`
      CREATE TABLE IF NOT EXISTS socialforge_auto_posting_weeks (
        workspace text NOT NULL, week date NOT NULL, draft_count integer NOT NULL,
        PRIMARY KEY (workspace, week)
      )
    `);
    await client.query('ALTER TABLE socialforge_monthly_usage ADD COLUMN IF NOT EXISTS credits_used integer NOT NULL DEFAULT 0');
    await client.query(`CREATE TABLE IF NOT EXISTS socialforge_reel_clips (
      workspace text NOT NULL, draft_key text NOT NULL, slot integer NOT NULL,
      attempt uuid, task text, started_at timestamptz, error text, revision uuid, bytes bytea,
      PRIMARY KEY (workspace, draft_key, slot)
    )`);
    await client.query(`CREATE TABLE IF NOT EXISTS socialforge_instagram_publications (
      workspace text NOT NULL, draft_key text NOT NULL, account_id text NOT NULL,
      container_id text, publish_requested boolean NOT NULL DEFAULT false, published boolean NOT NULL DEFAULT false,
      media_id text, lease_until timestamptz, PRIMARY KEY (workspace, draft_key)
    )`);
    await client.query(`CREATE TABLE IF NOT EXISTS socialforge_facebook_publications (
      workspace text NOT NULL, draft_key text NOT NULL, page_id text NOT NULL,
      post_id text, published boolean NOT NULL DEFAULT false, PRIMARY KEY (workspace, draft_key)
    )`);
    await client.query(`ALTER TABLE socialforge_facebook_publications
      ADD COLUMN IF NOT EXISTS published boolean NOT NULL DEFAULT false`);
    await client.query(`CREATE TABLE IF NOT EXISTS socialforge_growth_settings (
      workspace text PRIMARY KEY, settings jsonb NOT NULL
    )`);
    await client.query(`CREATE TABLE IF NOT EXISTS socialforge_growth_drafts (
      workspace text PRIMARY KEY, preview jsonb NOT NULL
    )`);
    await client.query(`CREATE TABLE IF NOT EXISTS socialforge_scheduled_publish_attempts (
      workspace text NOT NULL, draft_id text NOT NULL, platform text NOT NULL, scheduled_at timestamptz NOT NULL,
      lease_id uuid, next_attempt timestamptz NOT NULL DEFAULT now(), attempts integer NOT NULL DEFAULT 0,
      failures integer NOT NULL DEFAULT 0, state text NOT NULL,
      PRIMARY KEY (workspace, draft_id, platform, scheduled_at)
    )`);
    await client.query(`ALTER TABLE socialforge_instagram_publications ADD COLUMN IF NOT EXISTS published_at timestamptz`);
    await client.query(`ALTER TABLE socialforge_facebook_publications ADD COLUMN IF NOT EXISTS published_at timestamptz`);
    await client.query(`CREATE TABLE IF NOT EXISTS socialforge_recipe_jobs (
      id uuid PRIMARY KEY, workspace text NOT NULL, recipe text NOT NULL, cost integer NOT NULL,
      task text, status text NOT NULL DEFAULT 'running', error text, outputs jsonb NOT NULL DEFAULT '[]',
      created_at timestamptz NOT NULL DEFAULT now()
    )`);
    await client.query('ALTER TABLE socialforge_recipe_jobs ADD COLUMN IF NOT EXISTS overlay jsonb');
    await client.query(`CREATE INDEX IF NOT EXISTS socialforge_recipe_jobs_workspace_idx
      ON socialforge_recipe_jobs (workspace, recipe, created_at DESC)`);
    await client.query(`CREATE TABLE IF NOT EXISTS socialforge_monthly_credit_overrides (
      workspace text PRIMARY KEY,
      allowance integer NOT NULL CHECK (allowance >= 0)
    )`);
    await client.query(`CREATE TABLE IF NOT EXISTS socialforge_credit_wallets (
      workspace text PRIMARY KEY, balance integer NOT NULL DEFAULT 0 CHECK (balance >= 0)
    )`);
    await client.query(`CREATE TABLE IF NOT EXISTS socialforge_credit_reservations (
      workspace text NOT NULL, id uuid NOT NULL, month date NOT NULL,
      monthly integer NOT NULL, purchased integer NOT NULL, expires_at timestamptz,
      PRIMARY KEY (workspace, id)
    )`);
    await client.query(`CREATE TABLE IF NOT EXISTS socialforge_credit_purchases (
      checkout_id text PRIMARY KEY, workspace text NOT NULL, credits integer NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now()
    )`);
    await client.query(`CREATE TABLE IF NOT EXISTS socialforge_test_credit_grants (
      id uuid PRIMARY KEY, workspace text NOT NULL, credits integer NOT NULL CHECK (credits BETWEEN 1 AND 10000),
      granted_by text NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
    )`);
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }

  async function read(rowKey) {
    const result = await pool.query('SELECT version, campaign FROM socialforge_campaign_state WHERE workspace = $1', [rowKey]);
    const saved = result.rows[0] ?? empty;
    const preparation = saved.campaign?.mediaPreparation;
    if (preparation?.status === 'running' && Date.now() - preparation.updatedAt > 360000) {
      preparation.status = 'interrupted';
    }
    return saved;
  }

  async function connectedChannels(workspace, client = pool) {
    const { rows } = await client.query(`
      SELECT 'instagram' AS channel FROM socialforge_instagram_connections WHERE workspace = $1 AND (expires_at IS NULL OR expires_at > now())
      UNION ALL SELECT 'facebook' FROM socialforge_facebook_connections WHERE workspace = $1
      UNION ALL SELECT 'tiktok' FROM socialforge_tiktok_connections WHERE workspace = $1`, [workspace]);
    return rows.map(row => row.channel);
  }

  async function lockedMedia(workspace, action) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query("SELECT pg_advisory_xact_lock(hashtext('socialforge-media:' || $1))", [workspace]);
      const result = await action(client);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  let resolveCreditPlan = async () => 'starter';
  async function monthlyAllowance(client, workspace) {
    const { rows: [override] } = await client.query(
      'SELECT allowance FROM socialforge_monthly_credit_overrides WHERE workspace = $1', [workspace]);
    if (override) return override.allowance;
    if (!workspace.startsWith('biz-')) return creditPlans.starter;
    const { rows: [account] } = await client.query(
      'SELECT billing_subscription_id FROM socialforge_business_accounts WHERE workspace = $1', [workspace]);
    if (!account?.billing_subscription_id) return creditPlans.starter;
    return creditPlans[await resolveCreditPlan(account.billing_subscription_id)] ?? 0;
  }

  async function settleCredits(client, workspace, id, spent, total) {
    const { rows: [hold] } = await client.query(`DELETE FROM socialforge_credit_reservations
      WHERE workspace = $1 AND id = $2 RETURNING month, monthly, purchased`, [workspace, id]);
    if (!hold) return false;
    if (total) spent = spent * (hold.monthly + hold.purchased) / total;
    const usedMonthly = Math.min(hold.monthly, spent);
    const monthlyRefund = hold.monthly - usedMonthly;
    const purchasedRefund = hold.purchased - Math.min(hold.purchased, spent - usedMonthly);
    if (monthlyRefund) await client.query(`UPDATE socialforge_monthly_usage SET credits_used = credits_used - $3
      WHERE workspace = $1 AND month = $2`, [workspace, hold.month, monthlyRefund]);
    if (purchasedRefund) await client.query('UPDATE socialforge_credit_wallets SET balance = balance + $2 WHERE workspace = $1', [workspace, purchasedRefund]);
    return true;
  }

  async function expireCreditHolds(client, workspace) {
    const { rows } = await client.query(`SELECT id FROM socialforge_credit_reservations
      WHERE workspace = $1 AND expires_at <= now()`, [workspace]);
    for (const {id} of rows) await settleCredits(client, workspace, id, 0);
  }

  async function reserveCredits(client, workspace, id, amount, lifetime = '10 minutes') {
    await expireCreditHolds(client, workspace);
    const allowance = await monthlyAllowance(client, workspace);
    await ensureUsage(client, workspace);
    const { rows: [balance] } = await client.query(`SELECT u.credits_used, COALESCE(w.balance, 0) AS purchased, u.month
      FROM socialforge_monthly_usage u LEFT JOIN socialforge_credit_wallets w USING (workspace)
      WHERE u.workspace = $1 AND u.month = ${currentMonth}`, [workspace]);
    const monthly = Math.min(amount, Math.max(0, allowance - balance.credits_used));
    const purchased = amount - monthly;
    if (purchased > balance.purchased) return false;
    await client.query(`INSERT INTO socialforge_credit_reservations (workspace,id,month,monthly,purchased,expires_at)
      VALUES ($1,$2,$3,$4,$5,now() + $6::interval)`, [workspace,id,balance.month,monthly,purchased,lifetime]);
    if (monthly) await client.query('UPDATE socialforge_monthly_usage SET credits_used = credits_used + $3 WHERE workspace = $1 AND month = $2',
      [workspace, balance.month, monthly]);
    if (purchased) await client.query('UPDATE socialforge_credit_wallets SET balance = balance - $2 WHERE workspace = $1', [workspace,purchased]);
    return true;
  }

  const imageJobFields = 'id, total, output_ids AS "outputIds", status, error';
  async function expireImageJobs(client, workspace) {
    const { rows } = await client.query(`UPDATE socialforge_image_jobs SET status = 'failed', error = 'Generation was interrupted. Saved images are still in the library.'
      WHERE workspace = $1 AND status = 'running' AND updated_at < now() - interval '3 minutes'
      RETURNING id, total, cardinality(output_ids) AS produced`, [workspace]);
    for (const job of rows) await settleCredits(client, workspace, job.id, job.produced, job.total);
  }

  async function mediaUsage(client, workspace) {
    const { rows } = await client.query('SELECT count(*)::integer AS count, coalesce(sum(size), 0)::integer AS size FROM socialforge_media WHERE workspace = $1', [workspace]);
    return rows[0];
  }

  async function duplicateMedia(client, workspace, bytes) {
    const result = await client.query('SELECT 1 FROM socialforge_media WHERE workspace = $1 AND size = $2 AND bytes = $3 LIMIT 1',
      [workspace, bytes.length, bytes]);
    return result.rowCount > 0;
  }

  async function insertMedia(client, workspace, id, item) {
    const usage = await mediaUsage(client, workspace);
    if (usage.count >= maxMediaAssets || usage.size + item.bytes.length > maxMediaBytes) return null;
    const { rows } = await client.query(`INSERT INTO socialforge_media (workspace, id, name, type, bytes, size)
      VALUES ($1, $2, $3, $4, $5, $6) RETURNING id, name, type, size, created_at`, [workspace, id, item.name, item.type, item.bytes, item.bytes.length]);
    return rows[0];
  }

  async function currentUsage(workspace) {
    return lockedMedia(workspace, async client => {
      await expireImageJobs(client, workspace);
      await expireCreditHolds(client, workspace);
      const allowance = await monthlyAllowance(client, workspace);
      const { rows: [usage] } = await client.query(`
        SELECT COALESCE(u.credits_used, 0) AS used, COALESCE(w.balance, 0) AS purchased,
          COALESCE(u.expires_at > now(), false) AS pending,
          ((${currentMonth} + interval '1 month') AT TIME ZONE 'America/Denver') AS "resetAt"
        FROM (SELECT $1::text AS workspace) scope
        LEFT JOIN socialforge_monthly_usage u ON u.workspace = scope.workspace AND u.month = ${currentMonth}
        LEFT JOIN socialforge_credit_wallets w ON w.workspace = scope.workspace`, [workspace]);
      const monthly = Math.max(0, allowance - usage.used);
      return { monthly, allowance, purchased:usage.purchased, creditsRemaining:monthly + usage.purchased,
        campaignPending:usage.pending, resetAt:usage.resetAt, costs:creditCosts };
    });
  }

  async function ensureUsage(client, workspace) {
    await client.query(`INSERT INTO socialforge_monthly_usage (workspace, month)
      VALUES ($1, ${currentMonth}) ON CONFLICT DO NOTHING`, [workspace]);
  }

  function signCampaignReels(workspace, token, count, images) {
    const signature = createHmac('sha256',sessionKey)
      .update(JSON.stringify(['campaign-reels',workspace,token,count,images]))
      .digest('hex');
    return {count,images,signature};
  }

  async function campaignState(request, response, origin, rowKey, profile, prepareMedia) {
    if (request.method === 'GET') {
      const saved = await read(rowKey);
      const { rows } = await pool.query(`
        SELECT draft_key, 'instagram' AS platform
          FROM socialforge_instagram_publications WHERE workspace = $1 AND published
        UNION ALL
        SELECT draft_key, 'facebook' AS platform
          FROM socialforge_facebook_publications WHERE workspace = $1 AND published`, [rowKey]);
      const byKey = new Map();
      for (const { draft_key, platform } of rows) {
        const platforms = byKey.get(draft_key) ?? [];
        platforms.push(platform);
        byKey.set(draft_key, platforms);
      }
      const posted = (saved.campaign?.drafts ?? []).flatMap((draft, index) => {
        const key = createHash('sha256')
          .update(draft[8] ?? JSON.stringify([draft, saved.campaign.planDates?.[index]])).digest('hex');
        const platforms = byKey.get(key);
        return platforms ? [[draft[8] ?? index, platforms]] : [];
      });
      respond(response, 200, { ...saved, postedByDraft: posted });
      return;
    }
    if (request.method !== 'PUT') {
      response.setHeader('Allow', 'GET, PUT');
      respond(response, 405, { error: 'Method not allowed.' });
      return;
    }
    if (request.headers.origin !== origin) {
      respond(response, 403, { error: 'Open SocialForge to edit the shared campaign.' });
      return;
    }

    let payload;
    try {
      payload = await readJson(request);
    } catch (error) {
      respond(response, error instanceof RangeError ? 413 : 400, { error: 'Invalid campaign payload.' });
      return;
    }
    const { version } = payload ?? {};
    let campaign = payload?.campaign;
    if (!Number.isInteger(version) || version < 0 || version >= 2147483647 || !validCampaign(campaign, rowKey, profile)) {
      respond(response, 400, { error: 'Invalid campaign state.' });
      return;
    }

    const prepareImages = payload.prepareMedia === true;
    const reelRequest = payload.reelRequest;
    const prepareReels = reelRequest != null;
    const shouldPrepare = (prepareImages || prepareReels) && campaign.drafts?.length;
    const token = payload.generationToken;
    const generated = Boolean(token) || shouldPrepare;
    if (generated && (typeof token !== 'string' || !jobIdPattern.test(token))) {
      return respond(response, 400, { error: 'Refresh SocialForge before generating a campaign.' });
    }
    if (prepareReels) {
      const {count,images,signature} = reelRequest;
      if (!Number.isInteger(count) || count < 1 || count > campaignPeriods.month.drafts ||
          images !== prepareImages || typeof signature !== 'string' || !/^[a-f0-9]{64}$/.test(signature) ||
          !timingSafeEqual(Buffer.from(signature,'hex'),Buffer.from(signCampaignReels(rowKey,token,count,images).signature,'hex'))) {
        return respond(response,409,{error:'The campaign media quote is invalid. Reopen the options and review the price.'});
      }
    }
    const result = await lockedMedia(rowKey, async client => {
      const { rows: [current] } = await client.query('SELECT version, campaign FROM socialforge_campaign_state WHERE workspace = $1', [rowKey]);
      if ((current?.version ?? 0) !== version) {
        if (generated) {
          await client.query('UPDATE socialforge_monthly_usage SET campaign_token = NULL, expires_at = NULL WHERE workspace = $1 AND campaign_token = $2', [rowKey, token]);
          await settleCredits(client, rowKey, token, 0);
        }
        return { rowCount: 0 };
      }
      let reserved;
      if (generated) {
        const result = await client.query(`SELECT r.monthly + r.purchased AS credits FROM socialforge_monthly_usage u
          JOIN socialforge_credit_reservations r ON r.workspace = u.workspace AND r.id = u.campaign_token
          WHERE u.workspace = $1 AND u.campaign_token = $2 AND u.expires_at > now()`, [rowKey, token]);
        reserved = result.rows[0]?.credits;
        if (!reserved) return { expired: true };
      }
      const previous = current?.campaign.mediaPreparation;
      delete campaign.mediaPreparation;
      if (generated) {
        campaign = preserveApprovedPosts(current?.campaign, current?.campaign.drafts, campaign);
        if (!validCampaign(campaign, rowKey, profile)) return null;
        if (prepareReels && reserved !== campaignPeriods.month.credits) return null;
        if (shouldPrepare) {
          const limit = reserved === campaignPeriods.week.credits ? campaignPeriods.week.drafts : campaignPeriods.month.drafts;
          let reelsLeft = reelRequest?.count ?? 0;
          let imagesLeft = prepareImages ? limit-reelsLeft : 0;
          const indices = campaign.drafts.flatMap((draft,index) => {
            if (campaign.approved?.includes(index) || campaign.media?.[index] || draft[6] === 'story' ||
                ['testimonial','manual'].includes(draft[7])) return [];
            return (prepareReels && draft[6] === 'reel' ? reelsLeft-- : imagesLeft--) > 0 ? [index] : [];
          });
          if (indices.length) campaign.mediaPreparation = {
            id: randomUUID(), total: indices.length, indices, processed: 0, attached: 0, fulfilled: [], retries: 0, reels:prepareReels,
            status: prepareMedia ? 'running' : 'unavailable', updatedAt: Date.now()
          };
        }
      } else if (previous && campaignMediaIndices(current.campaign).every(index =>
        JSON.stringify(current.campaign.drafts?.[index]) === JSON.stringify(campaign.drafts?.[index]))) {
        campaign.mediaPreparation = previous;
      }
      if (campaign.creatorSchedule) {
        const schedule = {};
        for (const [id, entry] of Object.entries(campaign.creatorSchedule)) {
          const index = campaign.drafts.findIndex(draft => creatorScheduleKey(draft) === id);
          const draft = campaign.drafts[index];
          if (!draft || !campaign.scheduled.includes(index) || campaign.immediate?.[index] ||
              campaign.planDates?.[index] !== entry.at) continue;
          const destinations = destinationsFor(campaign, draft, index);
          const existing = current?.campaign.creatorSchedule?.[id];
          const publicationKey = createHash('sha256').update(draft[8] ?? JSON.stringify([draft, entry.at])).digest('hex');
          const updated = { at: entry.at, publicationKey };
          if (existing?.at === entry.at && existing.account === entry.account && existing.facebookPage === entry.facebookPage) {
            if (destinations.includes('instagram') && existing.account) updated.account = existing.account;
            if (destinations.includes('facebook') && existing.facebookPage) updated.facebookPage = existing.facebookPage;
          } else {
            if (Date.parse(entry.at) <= Date.now()) return { invalidSchedule: 'Choose a future publishing time.' };
            const media = campaign.media?.[index];
            if (!media?.approved || media.format !== (draft[6] === 'reel' ? 'reel' : 'photo')) {
              return { invalidSchedule: 'Attach and approve the photo or video before scheduling automatic publishing.' };
            }
            if (destinations.includes('instagram')) {
              const { rows: [account] } = await client.query(`SELECT user_id FROM socialforge_instagram_connections
                WHERE workspace = $1 AND (expires_at IS NULL OR expires_at > now())`, [rowKey]);
              if (!account) return { invalidSchedule: 'Connect Instagram before scheduling automatic publishing.' };
              updated.account = account.user_id;
            }
            if (destinations.includes('facebook')) {
              const { rows: [page] } = await client.query(`SELECT page_id FROM socialforge_facebook_connections
                WHERE workspace = $1`, [rowKey]);
              if (!page) return { invalidSchedule: 'Connect a Facebook Page before scheduling automatic publishing.' };
              updated.facebookPage = page.page_id;
            }
          }
          if (updated.account || updated.facebookPage) schedule[id] = updated;
        }
        campaign.creatorSchedule = schedule;
      }
      const groups = Object.values(campaign.media ?? {});
      const ids = [...new Set(groups.flatMap(item => item.ids))];
      if (ids.length) {
        const { rows } = await client.query('SELECT id, type FROM socialforge_media WHERE workspace = $1 AND id::text = ANY($2::text[])', [rowKey, ids]);
        const files = new Map(rows.map(file => [file.id, file.type]));
        if (groups.some(item => item.ids.some(id => files.get(id) !== (item.format === 'reel' ? 'video/mp4' : 'image/jpeg')))) return null;
      }
      const saved = version === 0
      ? await client.query(`
          INSERT INTO socialforge_campaign_state (workspace, version, campaign)
          VALUES ($1, 1, $2::jsonb) ON CONFLICT DO NOTHING RETURNING version, campaign
        `, [rowKey, JSON.stringify(campaign)])
      : await client.query(`
          UPDATE socialforge_campaign_state SET version = version + 1, campaign = $2::jsonb
          WHERE workspace = $1 AND version = $3 RETURNING version, campaign
        `, [rowKey, JSON.stringify(campaign), version]);
      if (generated && saved.rowCount) {
        await settleCredits(client, rowKey, token, reserved);
        await client.query(`UPDATE socialforge_monthly_usage
          SET campaign_used = true, campaign_token = NULL, expires_at = NULL
          WHERE workspace = $1 AND campaign_token = $2`, [rowKey, token]);
      }
      return saved;
    });
    if (result?.expired) return respond(response, 429, { error: 'The campaign generation reservation expired. Try again.' });
    if (result?.invalidSchedule) return respond(response, 422, { error: result.invalidSchedule });
    if (!result) {
      respond(response, 400, { error: 'One or more media files are unavailable or do not match the selected format.' });
      return;
    }
    if (result.rowCount === 0) {
      respond(response, 409, await read(rowKey));
      return;
    }
    const saved = result.rows[0];
    respond(response, 200, saved);
    if (shouldPrepare && saved.campaign.mediaPreparation && prepareMedia) {
      void prepareMedia(saved.campaign).catch(error => console.error('Campaign media preparation interrupted:', error.code ?? error.name));
    }
  }

  async function commitSuggestedMedia(workspace, batchId, index, item, stop = false, reservation) {
    return lockedMedia(workspace, async client => {
      const { rows: [row] } = await client.query('SELECT campaign FROM socialforge_campaign_state WHERE workspace = $1', [workspace]);
      const campaign = row?.campaign;
      const progress = campaign?.mediaPreparation;
      if (progress?.id !== batchId || progress.status !== 'running' || campaignMediaIndices(campaign)[progress.processed] !== index) return 'stopped';
      let result = 'skipped';
      if (item && !campaign.media?.[index]) {
        if (await duplicateMedia(client, workspace, item.bytes)) return 'duplicate';
        const id = randomUUID();
        if (await insertMedia(client, workspace, id, item)) {
          campaign.media ??= {};
          const video = item.type === 'video/mp4';
          campaign.media[index] = { format:video ? 'reel' : 'photo', ids:[id], approved:false };
          progress.attached++;
          if (reservation) await settleCredits(client, workspace, reservation, video ? campaignReel.credits : creditCosts.image);
          result = 'saved';
        } else {
          stop = true;
        }
      }

      if (result === 'saved' || campaign.media?.[index] || campaign.approved?.includes(index) ||
          campaign.drafts[index][6] === 'story' || ['testimonial','manual'].includes(campaign.drafts[index][7])) {
        progress.fulfilled ??= [];
        if (!progress.fulfilled.includes(index)) progress.fulfilled.push(index);
      }
      progress.processed++;
      progress.updatedAt = Date.now();
      if (stop || progress.processed === progress.total) {
        const missing = campaignMediaIndices(campaign).some(draftIndex => !progress.fulfilled?.includes(draftIndex) && !campaign.media?.[draftIndex] && !campaign.approved?.includes(draftIndex) && campaign.drafts[draftIndex][6] !== 'story' && !['testimonial','manual'].includes(campaign.drafts[draftIndex][7]));
        progress.status = missing ? 'partial' : 'completed';
      }
      await client.query('UPDATE socialforge_campaign_state SET version = version + 1, campaign = $2::jsonb WHERE workspace = $1',
        [workspace, JSON.stringify(campaign)]);
      return stop ? 'stopped' : result;
    });
  }

  return {
    signCampaignReels,
    setCreditPlanResolver(resolve) { resolveCreditPlan = resolve; },
    async recipeTrends() {
      const {rows} = await pool.query(`SELECT recipe,count(*)::integer AS uses FROM socialforge_recipe_jobs
        WHERE status='completed' AND created_at > now() - interval '30 days' GROUP BY recipe`);
      return Object.fromEntries(rows.map(({recipe,uses}) => [recipe,uses]));
    },
    async recipeJob(workspace,id,recipe) {
      const {rows:[row]} = await pool.query(`SELECT id,recipe,task,status,error,outputs,created_at,overlay FROM socialforge_recipe_jobs
        WHERE workspace=$1 AND ($2::uuid IS NULL OR id=$2) AND ($3::text IS NULL OR recipe=$3)
        ORDER BY created_at DESC LIMIT 1`, [workspace,id,recipe]);
      if (row?.outputs.length) {
        const {rows} = await pool.query('SELECT id FROM socialforge_media WHERE workspace=$1 AND id=ANY($2::uuid[])',
          [workspace,row.outputs.map(file=>file.id)]);
        const ids = new Set(rows.map(file=>file.id));
        row.outputs = row.outputs.filter(file=>ids.has(file.id));
      }
      return row;
    },
    async startRecipe(workspace,id,recipe,cost,outputCount,overlay = null) {
      return lockedMedia(workspace, async client => {
        const {rows:[existing]} = await client.query('SELECT id FROM socialforge_recipe_jobs WHERE workspace=$1 AND id=$2',[workspace,id]);
        if (existing) return {};
        const {rows:stale} = await client.query(`UPDATE socialforge_recipe_jobs SET status='failed',error='The generation request expired. Try again.'
          WHERE workspace=$1 AND status='running' AND created_at < now() - CASE WHEN task IS NULL THEN interval '2 minutes' ELSE interval '23 hours' END
          RETURNING id`,[workspace]);
        for (const row of stale) await settleCredits(client,workspace,row.id,0);
        const active = await client.query("SELECT 1 FROM socialforge_recipe_jobs WHERE workspace=$1 AND status='running' LIMIT 1",[workspace]);
        if (active.rowCount) return {error:'A recipe is already generating. Reopen it to check progress.'};
        const usage = await mediaUsage(client,workspace);
        if (usage.count + outputCount > maxMediaAssets || usage.size >= maxMediaBytes) return {error:'Make room in the Media Library for the recipe’s outputs.'};
        if (!await reserveCredits(client,workspace,id,cost,'24 hours')) return {error:'You need ' + cost + ' credits to generate this recipe.'};
        await client.query('INSERT INTO socialforge_recipe_jobs (id,workspace,recipe,cost,overlay) VALUES ($1,$2,$3,$4,$5)',[id,workspace,recipe,cost,overlay]);
        return {started:true};
      });
    },
    async recordRecipeTask(workspace,id,task) {
      await pool.query("UPDATE socialforge_recipe_jobs SET task=$3 WHERE workspace=$1 AND id=$2 AND status='running'",[workspace,id,task]);
    },
    async finishRecipe(workspace,id,items,error) {
      return lockedMedia(workspace,async client => {
        const {rows:[job]} = await client.query("SELECT cost FROM socialforge_recipe_jobs WHERE workspace=$1 AND id=$2 AND status='running' FOR UPDATE",[workspace,id]);
        if (!job) return;
        const outputs = [];
        if (!error) {
          const usage = await mediaUsage(client,workspace);
          if (usage.count + items.length > maxMediaAssets || usage.size + items.reduce((n,item)=>n+item.bytes.length,0) > maxMediaBytes) {
            return false;
          } else {
            for (const item of items) outputs.push(await insertMedia(client,workspace,randomUUID(),item));
          }
        }
        await client.query('UPDATE socialforge_recipe_jobs SET status=$3,error=$4,outputs=$5::jsonb WHERE workspace=$1 AND id=$2',
          [workspace,id,error?'failed':'completed',error,JSON.stringify(outputs)]);
        await settleCredits(client,workspace,id,error?0:job.cost);
        return true;
      });
    },
    async reelClips(workspace, key, withBytes = false) {
      const { rows } = await pool.query(`SELECT slot, attempt, task, started_at, error, revision${withBytes ? ', bytes' : ''}
        FROM socialforge_reel_clips WHERE workspace = $1 AND draft_key = $2 ORDER BY slot`, [workspace,key]);
      return rows;
    },
    async readReelClip(workspace, key, slot, revision) {
      const { rows: [row] } = await pool.query(`SELECT bytes FROM socialforge_reel_clips
        WHERE workspace = $1 AND draft_key = $2 AND slot = $3 AND revision = $4`, [workspace,key,slot,revision]);
      return row?.bytes;
    },
    async beginReelClips(workspace, key, slots, clipCosts) {
      return lockedMedia(workspace, async client => {
        const { rows: stale } = await client.query(`SELECT slot, attempt FROM socialforge_reel_clips
          WHERE workspace = $1 AND draft_key = $2 AND attempt IS NOT NULL AND task IS NULL
          AND started_at < now() - interval '1 minute'`, [workspace,key]);
        for (const clip of stale) {
          await client.query(`UPDATE socialforge_reel_clips SET attempt = NULL, error = 'Generation did not confirm the request. Try again.'
            WHERE workspace = $1 AND draft_key = $2 AND slot = $3`, [workspace,key,clip.slot]);
          await settleCredits(client,workspace,clip.attempt,0);
        }
        const { rows } = await client.query(`SELECT slot, attempt FROM socialforge_reel_clips
          WHERE workspace = $1 AND draft_key = $2`, [workspace,key]);
        if (rows.some(row => row.attempt)) return { error: 'Wait for the current clips to finish.' };
        const attempts = [];
        for (const slot of slots) {
          const id = randomUUID();
          if (!await reserveCredits(client, workspace, id, clipCosts[slot], '24 hours')) {
            for (const attempt of attempts) await settleCredits(client, workspace, attempt.id, 0);
            return { error: 'You need ' + slots.reduce((total,slot) => total + clipCosts[slot],0) + ' credits for this generation.' };
          }
          attempts.push({ slot, id });
        }
        for (const { slot, id } of attempts) {
          await client.query(`INSERT INTO socialforge_reel_clips (workspace,draft_key,slot,attempt,started_at)
            VALUES ($1,$2,$3,$4,now()) ON CONFLICT (workspace,draft_key,slot)
            DO UPDATE SET attempt = EXCLUDED.attempt, started_at = now(), task = NULL, error = NULL`, [workspace,key,slot,id]);
        }
        return { attempts };
      });
    },
    async recordReelTask(workspace, key, slot, attempt, task, error) {
      await lockedMedia(workspace, async client => {
        const result = await client.query(`UPDATE socialforge_reel_clips SET task = $5, error = $6,
          attempt = CASE WHEN $5::text IS NULL THEN NULL ELSE attempt END
          WHERE workspace = $1 AND draft_key = $2 AND slot = $3 AND attempt = $4`, [workspace,key,slot,attempt,task,error]);
        if (result.rowCount && !task) await settleCredits(client, workspace, attempt, 0);
      });
    },
    async finishReelClip(workspace, key, clip, bytes, error, clipCost) {
      await lockedMedia(workspace, async client => {
        const result = await client.query(`UPDATE socialforge_reel_clips SET attempt = NULL, task = NULL, error = $5,
          revision = CASE WHEN $6::bytea IS NULL THEN revision ELSE attempt END, bytes = COALESCE($6,bytes)
          WHERE workspace = $1 AND draft_key = $2 AND slot = $3 AND attempt = $4`,
        [workspace,key,clip.slot,clip.attempt,error,bytes]);
        if (result.rowCount) await settleCredits(client, workspace, clip.attempt, bytes ? clipCost : 0);
      });
    },
    async reserveGeneration(workspace, amount, lifetime) {
      const id = randomUUID();
      return lockedMedia(workspace, async client => await reserveCredits(client, workspace, id, amount, lifetime) ? id : null);
    },
    async settleGeneration(workspace, id, spent) {
      return lockedMedia(workspace, client => settleCredits(client, workspace, id, spent));
    },
    async grantPurchasedCredits(workspace, checkoutId) {
      return lockedMedia(workspace, async client => {
        const result = await client.query(`INSERT INTO socialforge_credit_purchases VALUES ($1,$2,$3,now())
          ON CONFLICT (checkout_id) DO NOTHING`, [checkoutId, workspace, creditPack]);
        if (result.rowCount) await client.query(`INSERT INTO socialforge_credit_wallets VALUES ($1,$2)
          ON CONFLICT (workspace) DO UPDATE SET balance = socialforge_credit_wallets.balance + EXCLUDED.balance`, [workspace, creditPack]);
        return Boolean(result.rowCount);
      });
    },
    async grantTestCredits(workspace, id, credits, actor) {
      return lockedMedia(workspace, async client => {
        const inserted = await client.query(`INSERT INTO socialforge_test_credit_grants (id, workspace, credits, granted_by)
          VALUES ($1,$2,$3,$4) ON CONFLICT (id) DO NOTHING`, [id, workspace, credits, actor]);
        if (!inserted.rowCount) {
          const { rows: [existing] } = await client.query(
            'SELECT workspace, credits, granted_by FROM socialforge_test_credit_grants WHERE id = $1', [id]);
          return existing?.workspace === workspace && existing.credits === credits && existing.granted_by === actor
            ? 'duplicate' : 'conflict';
        }
        await client.query(`INSERT INTO socialforge_credit_wallets (workspace, balance) VALUES ($1,$2)
          ON CONFLICT (workspace) DO UPDATE SET balance = socialforge_credit_wallets.balance + EXCLUDED.balance`, [workspace, credits]);
        return 'granted';
      });
    },
    currentUsage,
    async reserveCampaign(workspace, cost = creditCosts.campaign) {
      return lockedMedia(workspace, async client => {
        const pending = await client.query(`SELECT 1 FROM socialforge_monthly_usage
          WHERE workspace = $1 AND month = ${currentMonth} AND expires_at > now()`, [workspace]);
        if (pending.rowCount) return null;
        const token = randomUUID();
        if (!await reserveCredits(client, workspace, token, cost, '3 minutes')) return null;
        await client.query(`UPDATE socialforge_monthly_usage SET campaign_token = $2, expires_at = now() + interval '3 minutes'
          WHERE workspace = $1 AND month = ${currentMonth}`, [workspace, token]);
        return token;
      });
    },
    async releaseCampaign(workspace, token) {
      await lockedMedia(workspace, async client => {
        await client.query(`UPDATE socialforge_monthly_usage SET campaign_token = NULL, expires_at = NULL
          WHERE workspace = $1 AND campaign_token = $2`, [workspace, token]);
        await settleCredits(client, workspace, token, 0);
      });
    },
    async retryCampaignMedia(workspace) {
      return lockedMedia(workspace, async client => {
        const { rows: [row] } = await client.query('SELECT campaign FROM socialforge_campaign_state WHERE workspace = $1', [workspace]);
        const campaign = row?.campaign;
        const progress = campaign?.mediaPreparation;
        const retryable = progress && (progress.status === 'partial' ||
          (progress.status === 'running' && Date.now() - progress.updatedAt > 360000));
        if (!retryable || (progress.retries ?? 0) >= 1) return null;
        Object.assign(progress, { id: randomUUID(), processed: 0, status: 'running', updatedAt: Date.now(), retries: 1 });
        const { rows: [saved] } = await client.query(`UPDATE socialforge_campaign_state SET campaign = $2::jsonb, version = version + 1
          WHERE workspace = $1 RETURNING campaign, version`, [workspace, JSON.stringify(campaign)]);
        return saved;
      });
    },
    connectedChannels,
    async readGrowthDraft(workspace) {
      const { rows: [row] } = await pool.query('SELECT preview FROM socialforge_growth_drafts WHERE workspace = $1', [workspace]);
      return row?.preview ?? null;
    },
    async saveGrowthDraft(workspace, reservation, cost, preview) {
      await lockedMedia(workspace, async client => {
        await settleCredits(client, workspace, reservation, cost);
        await client.query(`INSERT INTO socialforge_growth_drafts (workspace, preview) VALUES ($1, $2)
          ON CONFLICT (workspace) DO UPDATE SET preview = EXCLUDED.preview`, [workspace, preview]);
      });
    },
    async importGrowthDrafts(workspace, profile, draftedAt) {
      return lockedMedia(workspace, async client => {
        const { rows: [saved] } = await client.query('SELECT preview FROM socialforge_growth_drafts WHERE workspace = $1', [workspace]);
        const preview = saved?.preview;
        if (!preview || preview.draftedAt !== draftedAt || !Array.isArray(preview.drafts) || !preview.drafts.length) {
          return { error: 'Refresh Growth strategy to load the latest draft week.' };
        }
        if (preview.libraryIds) return { count: preview.libraryIds.length, alreadySaved: true };
        const { rows: [current] } = await client.query(
          'SELECT campaign FROM socialforge_campaign_state WHERE workspace = $1 FOR UPDATE', [workspace]);
        const campaign = current?.campaign ?? { scheduled: [] };
        const drafts = [...(campaign.drafts ?? [])];
        if (drafts.length + preview.drafts.length > maxCampaignDrafts) {
          return { error: 'The Content Library is full. Free up space before saving this draft week.' };
        }
        const libraryIds = preview.drafts.map(() => randomUUID());
        const destinations = { ...campaign.destinations };
        for (const [index, draft] of preview.drafts.entries()) {
          const requested = preview.destinations?.[index];
          if (Array.isArray(requested)) destinations[drafts.length] = requested;
          drafts.push([...draft.slice(0, 7), 'manual', libraryIds[index]]);
        }
        const source = campaign.source ?? { kind: 'business', source: profile.website, links: { website: profile.ctaUrl } };
        const next = { ...campaign, source, drafts, destinations };
        if (!validCampaign(next, workspace, profile)) return { error: 'These drafts could not be saved to this Content Library.' };
        await client.query(`INSERT INTO socialforge_campaign_state (workspace, version, campaign) VALUES ($1, 1, $2)
          ON CONFLICT (workspace) DO UPDATE SET version = socialforge_campaign_state.version + 1, campaign = EXCLUDED.campaign`,
        [workspace, next]);
        await client.query('UPDATE socialforge_growth_drafts SET preview = $2 WHERE workspace = $1',
          [workspace, { ...preview, libraryIds }]);
        return { count: libraryIds.length, alreadySaved: false };
      });
    },
    async readGrowthSettings(workspace) {
      const { rows: [row] } = await pool.query('SELECT settings FROM socialforge_growth_settings WHERE workspace = $1', [workspace]);
      return row?.settings;
    },
    async saveGrowthSettings(workspace, settings) {
      await pool.query(`INSERT INTO socialforge_growth_settings (workspace, settings) VALUES ($1, $2)
        ON CONFLICT (workspace) DO UPDATE SET settings = EXCLUDED.settings`, [workspace, settings]);
    },
    async growthPublicationActivity(workspace) {
      const { rows } = await pool.query(`
        SELECT 'instagram' AS platform, count(*)::int AS total,
          count(*) FILTER (WHERE published_at IS NULL)::int AS undated,
          count(*) FILTER (WHERE published_at >= now() - interval '30 days')::int AS recent
        FROM socialforge_instagram_publications WHERE workspace = $1 AND published
        UNION ALL
        SELECT 'facebook', count(*)::int,
          count(*) FILTER (WHERE published_at IS NULL)::int,
          count(*) FILTER (WHERE published_at >= now() - interval '30 days')::int
        FROM socialforge_facebook_publications WHERE workspace = $1 AND published
      `, [workspace]);
      return rows;
    },
    async readAutoPosting(workspace) {
      const { rows: [setup] } = await pool.query('SELECT settings FROM socialforge_auto_posting WHERE workspace = $1', [workspace]);
      const { rows: weeks } = await pool.query(`SELECT week::text AS start, draft_count AS count
        FROM socialforge_auto_posting_weeks WHERE workspace = $1 ORDER BY week DESC LIMIT 4`, [workspace]);
      return { settings: setup?.settings ?? null, weeks };
    },
    async saveAutoPosting(workspace, settings) {
      await lockedMedia(workspace, client => client.query(`
        INSERT INTO socialforge_auto_posting (workspace, settings, first_week) VALUES ($1, $2, $3)
        ON CONFLICT (workspace) DO UPDATE SET settings = EXCLUDED.settings,
          first_week = CASE WHEN socialforge_auto_posting.settings->>'enabled' = 'true'
            THEN socialforge_auto_posting.first_week ELSE EXCLUDED.first_week END
      `, [workspace, settings, upcomingAutoWeeks(settings)[0].start]));
    },
    async autoPostingWorkspaces() {
      const { rows } = await pool.query(`SELECT a.workspace FROM socialforge_auto_posting a
        LEFT JOIN socialforge_business_accounts b ON b.workspace = a.workspace
        WHERE a.settings->>'enabled' = 'true' AND (a.workspace = 'maia' OR b.billing_pending = false)`);
      return rows.map(row => row.workspace);
    },
    async draftAutoPostingWeek(workspace, profile, now = Date.now()) {
      return lockedMedia(workspace, async client => {
        const { rows: [setup] } = await client.query(`SELECT settings, first_week::text FROM socialforge_auto_posting
          WHERE workspace = $1`, [workspace]);
        if (!setup?.settings.enabled) return;
        const channels = (await connectedChannels(workspace, client)).filter(channel => setup.settings.channels.includes(channel));
        if (!channels.length) return;
        const weeks = upcomingAutoWeeks(setup.settings, now, true)
          .filter(week => week.opens <= now && week.start >= setup.first_week);
        const { rows: [saved] } = await client.query('SELECT campaign FROM socialforge_campaign_state WHERE workspace = $1', [workspace]);
        let campaign = saved?.campaign;
        for (const week of weeks) {
          const exists = await client.query('SELECT 1 FROM socialforge_auto_posting_weeks WHERE workspace = $1 AND week = $2', [workspace, week.start]);
          if (exists.rowCount) continue;
          const result = appendAutoPostingWeek(campaign, profile, { ...setup.settings, channels }, week.start, now);
          if (!result.count || !validCampaign(result.campaign, workspace, profile)) return;
          await client.query(`INSERT INTO socialforge_campaign_state (workspace, version, campaign) VALUES ($1, 1, $2)
            ON CONFLICT (workspace) DO UPDATE SET version = socialforge_campaign_state.version + 1, campaign = EXCLUDED.campaign`,
          [workspace, result.campaign]);
          await client.query('INSERT INTO socialforge_auto_posting_weeks VALUES ($1, $2, $3)', [workspace, week.start, result.count]);
          campaign = result.campaign;
        }
      });
    },
    readCampaign: read,
    commitSuggestedMedia,
    campaignState,
    sessionKey,
    async hasMediaRoom(workspace) {
      const usage = await mediaUsage(pool,workspace);
      return usage.count < maxMediaAssets && usage.size < maxMediaBytes;
    },
    async listMedia(workspace) {
      const result = await pool.query('SELECT id, name, type, size, created_at FROM socialforge_media WHERE workspace = $1 ORDER BY created_at DESC, id', [workspace]);
      return result.rows;
    },
    async readMedia(workspace, id) {
      const result = await pool.query('SELECT type, bytes FROM socialforge_media WHERE workspace = $1 AND id::text = $2', [workspace, id]);
      return result.rows[0];
    },
    async addMedia(workspace, id, item) {
      return await lockedMedia(workspace, client => insertMedia(client, workspace, id, item));
    },
    async saveAppDemo(workspace, reservation, id, item, cost = creditCosts.appDemo) {
      return lockedMedia(workspace, async client => {
        await expireCreditHolds(client, workspace);
        const { rowCount } = await client.query(
          'SELECT 1 FROM socialforge_credit_reservations WHERE workspace = $1 AND id = $2', [workspace, reservation]);
        if (!rowCount) return null;
        const saved = await insertMedia(client, workspace, id, item);
        await settleCredits(client, workspace, reservation, saved ? cost : 0);
        return saved;
      });
    },
    async readImageJob(workspace, draftKey, id) {
      return await lockedMedia(workspace, async client => {
        await expireImageJobs(client, workspace);
        const fields = imageJobFields + `, EXISTS(SELECT 1 FROM socialforge_image_jobs history
          WHERE history.workspace = $1 AND history.draft_key = $2 AND cardinality(history.output_ids) > 0) AS "hasPrevious"`;
        const result = id
          ? await client.query(`SELECT ${fields} FROM socialforge_image_jobs WHERE workspace = $1 AND draft_key = $2 AND id = $3`, [workspace, draftKey, id])
          : await client.query(`SELECT ${fields} FROM socialforge_image_jobs WHERE workspace = $1 AND draft_key = $2 ORDER BY created_at DESC LIMIT 1`, [workspace, draftKey]);
        return result.rows[0] ?? null;
      });
    },
    async imageGenerationHistory(workspace, draftKey) {
      const { rows } = await pool.query(`SELECT output_ids, count(*) OVER ()::integer AS total
        FROM socialforge_image_jobs
        WHERE workspace = $1 AND draft_key = $2 AND status <> 'running' AND cardinality(output_ids) > 0
        ORDER BY created_at DESC LIMIT 4`, [workspace, draftKey]);
      return { count: rows[0]?.total ?? 0, ids: rows.flatMap(row => row.output_ids).slice(0, 8) };
    },
    async startImageJob(workspace, draftKey, id, count) {
      return await lockedMedia(workspace, async client => {
        await expireImageJobs(client, workspace);
        const existing = await client.query(`SELECT ${imageJobFields}, draft_key FROM socialforge_image_jobs
          WHERE workspace = $1 AND (id = $2 OR status = 'running')
          ORDER BY (id = $2) DESC, created_at DESC LIMIT 1`, [workspace, id]);
        if (existing.rowCount) {
          const { draft_key: existingDraft, ...job } = existing.rows[0];
          return existingDraft === draftKey ? { job, started: false } : { blocked: true };
        }
        const usage = await mediaUsage(client, workspace);
        if (usage.count + count > maxMediaAssets || usage.size >= maxMediaBytes) return { job: null };
        if (!await reserveCredits(client, workspace, id, count * creditCosts.image, null)) return { quotaReached: true };
        const created = await client.query(`INSERT INTO socialforge_image_jobs (workspace, draft_key, id, total)
          VALUES ($1, $2, $3, $4) RETURNING ${imageJobFields}`, [workspace, draftKey, id, count]);
        return { job: created.rows[0], started: true };
      });
    },
    async touchImageJob(workspace, id) {
      const { rowCount } = await pool.query(`UPDATE socialforge_image_jobs SET updated_at = now()
        WHERE workspace = $1 AND id = $2 AND status = 'running'`, [workspace, id]);
      return rowCount === 1;
    },
    async saveGeneratedImage(workspace, jobId, id, item) {
      return await lockedMedia(workspace, async client => {
        const job = await client.query(`SELECT 1 FROM socialforge_image_jobs
          WHERE workspace = $1 AND id = $2 AND status = 'running' AND cardinality(output_ids) < total FOR UPDATE`, [workspace, jobId]);
        if (!job.rowCount) return 'unavailable';
        if (await duplicateMedia(client, workspace, item.bytes)) return 'duplicate';
        if (!await insertMedia(client, workspace, id, item)) return 'unavailable';
        await client.query(`UPDATE socialforge_image_jobs SET output_ids = array_append(output_ids, $3::uuid),
          updated_at = now() WHERE workspace = $1 AND id = $2`, [workspace, jobId, id]);
        return 'saved';
      });
    },
    async finishImageJob(workspace, jobId, error) {
      await lockedMedia(workspace, async client => {
        const { rows: [job] } = await client.query(`UPDATE socialforge_image_jobs SET status = $3, error = $4, updated_at = now()
          WHERE workspace = $1 AND id = $2 AND status = 'running' RETURNING total, cardinality(output_ids) AS produced`,
        [workspace, jobId, error ? 'failed' : 'completed', error]);
        if (job) await settleCredits(client, workspace, jobId, job.produced, job.total);
      });
    },
    async deleteMedia(workspace, id) {
      return await lockedMedia(workspace, async client => {
        const result = await client.query(`DELETE FROM socialforge_media WHERE workspace = $1 AND id::text = $2
          AND NOT EXISTS (
            SELECT 1 FROM socialforge_campaign_state c, jsonb_each(coalesce(c.campaign->'media', '{}'::jsonb)) attachment
            WHERE c.workspace = $1 AND attachment.value->'ids' ? $2
          )`, [workspace, id]);
        return result.rowCount === 1;
      });
    },
    async claimFacebookPublication(workspace, draftKey, pageId) {
      const result = await pool.query(`INSERT INTO socialforge_facebook_publications (workspace, draft_key, page_id)
        VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`, [workspace, draftKey, pageId]);
      return result.rowCount === 1;
    },
    async readFacebookPublication(workspace, draftKey) {
      const { rows: [post] } = await pool.query(`SELECT page_id, post_id, published FROM socialforge_facebook_publications
        WHERE workspace = $1 AND draft_key = $2`, [workspace, draftKey]);
      return post;
    },
    async finishFacebookPublication(workspace, draftKey, postId, published) {
      await pool.query(`UPDATE socialforge_facebook_publications SET post_id = $3, published = $4,
          published_at = CASE WHEN $4 THEN COALESCE(published_at, now()) ELSE published_at END
        WHERE workspace = $1 AND draft_key = $2`, [workspace, draftKey, postId, published]);
    },
    async clearRejectedFacebookPublication(workspace, draftKey) {
      await pool.query(`DELETE FROM socialforge_facebook_publications
        WHERE workspace = $1 AND draft_key = $2 AND post_id IS NULL`, [workspace, draftKey]);
    },
    async readMetaAdConnection() {
      const { rows: [record] } = await pool.query('SELECT credential, expires_at, verified_ads FROM socialforge_meta_ad_connection WHERE id');
      return record;
    },
    async startMetaAdState(hash) {
      await pool.query(`INSERT INTO socialforge_meta_ad_state (id, state_hash, expires_at)
        VALUES (true, $1, now() + interval '10 minutes') ON CONFLICT (id) DO UPDATE
        SET state_hash = EXCLUDED.state_hash, expires_at = EXCLUDED.expires_at, claimed = false`, [hash]);
    },
    async claimMetaAdState(hash) {
      const result = await pool.query(`UPDATE socialforge_meta_ad_state SET claimed = true
        WHERE id AND state_hash = $1 AND expires_at > now() AND NOT claimed`, [hash]);
      return result.rowCount === 1;
    },
    async saveMetaAdConnection(hash, credential, expiresAt, verifiedAds) {
      const result = await pool.query(`WITH pending AS (
        DELETE FROM socialforge_meta_ad_state WHERE id AND state_hash = $1 AND claimed AND expires_at > now() RETURNING id
      )
      INSERT INTO socialforge_meta_ad_connection (id, credential, expires_at, verified_ads)
        SELECT id, $2, $3, $4 FROM pending ON CONFLICT (id) DO UPDATE SET
        credential = EXCLUDED.credential, expires_at = EXCLUDED.expires_at, verified_ads = EXCLUDED.verified_ads`,
      [hash, credential, expiresAt, verifiedAds]);
      return result.rowCount === 1;
    },
    async readCompetitorAds(workspace) {
      const { rows } = await pool.query('SELECT domain, ads FROM socialforge_competitor_ads WHERE workspace = $1', [workspace]);
      return new Map(rows.map(({ domain, ads }) => [domain, ads]));
    },
    async saveCompetitorAds(workspace, domain, ads) {
      await pool.query(`INSERT INTO socialforge_competitor_ads (workspace, domain, ads) VALUES ($1, $2, $3)
        ON CONFLICT (workspace, domain) DO UPDATE SET ads = EXCLUDED.ads`, [workspace, domain, JSON.stringify(ads)]);
    },
    async readMetaMarketingAccount(workspace) {
      const { rows: [account] } = await pool.query(
        'SELECT account_id, account_name, credential FROM socialforge_meta_marketing_accounts WHERE workspace = $1', [workspace]);
      return account;
    },
    async startMetaMarketingState(workspace, hash) {
      await pool.query(`INSERT INTO socialforge_meta_marketing_states (workspace, state_hash, expires_at)
        VALUES ($1, $2, now() + interval '10 minutes') ON CONFLICT (workspace) DO UPDATE
        SET state_hash = EXCLUDED.state_hash, expires_at = EXCLUDED.expires_at, claimed = false, credential = NULL, accounts = NULL`,
      [workspace, hash]);
    },
    async claimMetaMarketingState(workspace, hash) {
      const result = await pool.query(`UPDATE socialforge_meta_marketing_states SET claimed = true
        WHERE workspace = $1 AND state_hash = $2 AND expires_at > now() AND NOT claimed`, [workspace, hash]);
      return result.rowCount === 1;
    },
    async stageMetaMarketingAccounts(workspace, hash, credential, accounts) {
      const result = await pool.query(`UPDATE socialforge_meta_marketing_states SET credential = $3, accounts = $4,
        expires_at = now() + interval '10 minutes' WHERE workspace = $1 AND state_hash = $2 AND claimed AND expires_at > now()`,
      [workspace, hash, credential, JSON.stringify(accounts)]);
      return result.rowCount === 1;
    },
    async readMetaMarketingCandidates(workspace) {
      const { rows: [row] } = await pool.query(`SELECT accounts FROM socialforge_meta_marketing_states
        WHERE workspace = $1 AND expires_at > now() AND accounts IS NOT NULL`, [workspace]);
      return row;
    },
    async chooseMetaMarketingAccount(workspace, accountId) {
      const result = await pool.query(`WITH selection AS (
        DELETE FROM socialforge_meta_marketing_states WHERE workspace = $1 AND expires_at > now()
          AND EXISTS (SELECT 1 FROM jsonb_array_elements(accounts) item WHERE item->>'id' = $2)
        RETURNING credential, accounts
      ) INSERT INTO socialforge_meta_marketing_accounts (workspace, account_id, account_name, credential)
        SELECT $1, $2, item->>'name', credential FROM selection, jsonb_array_elements(accounts) item WHERE item->>'id' = $2
        ON CONFLICT (workspace) DO UPDATE SET account_id = EXCLUDED.account_id,
          account_name = EXCLUDED.account_name, credential = EXCLUDED.credential`, [workspace, accountId]);
      return result.rowCount === 1;
    },
    async recordMetaCreativeRevision(workspace, accountId, adId, creativeId, previousId) {
      await pool.query(`INSERT INTO socialforge_meta_creative_revisions
        (workspace, account_id, ad_id, creative_id, previous_creative_id)
        VALUES ($1, $2, $3, $4, $5) ON CONFLICT DO NOTHING`,
      [workspace, accountId, adId, creativeId, previousId]);
    },
    async readMetaCreativeRevision(workspace, accountId, adId, creativeId) {
      const { rows: [row] } = await pool.query(`SELECT previous_creative_id
        FROM socialforge_meta_creative_revisions
        WHERE workspace = $1 AND account_id = $2 AND ad_id = $3 AND creative_id = $4`,
      [workspace, accountId, adId, creativeId]);
      return row?.previous_creative_id;
    },
    async readMetaAdCopy(workspace, accountId, sourceAdId, name) {
      const { rows: [row] } = await pool.query(`SELECT record FROM socialforge_meta_video_copies
        WHERE workspace = $1 AND account_id = $2 AND source_ad_id = $3 AND ad_set_name = $4`,
      [workspace, accountId, sourceAdId, name]);
      return row?.record;
    },
    async saveMetaAdCopy(workspace, accountId, sourceAdId, name, record) {
      await pool.query(`INSERT INTO socialforge_meta_video_copies (workspace, account_id, source_ad_id, ad_set_name, record)
        VALUES ($1, $2, $3, $4, $5)
        ON CONFLICT (workspace, account_id, source_ad_id, ad_set_name) DO UPDATE SET record = EXCLUDED.record`,
      [workspace, accountId, sourceAdId, name, JSON.stringify(record)]);
    },
    async withMetaDeliveryLock(accountId, action) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const { rows: [row] } = await client.query(
          "SELECT pg_try_advisory_xact_lock(hashtext('socialforge-meta-delivery:' || $1)) AS locked", [accountId]);
        return row.locked ? await action() : null;
      } finally {
        try { await client.query('ROLLBACK'); }
        finally { client.release(); }
      }
    },
    async readMetaPausedTest(workspace) {
      const { rows: [row] } = await pool.query('SELECT test FROM socialforge_meta_paused_tests WHERE workspace = $1', [workspace]);
      return row?.test;
    },
    async claimMetaPausedTest(workspace, accountId) {
      const result = await pool.query(`INSERT INTO socialforge_meta_paused_tests (workspace, account_id, test)
        VALUES ($1, $2, '{"status":"checking"}') ON CONFLICT DO NOTHING`, [workspace, accountId]);
      return result.rowCount === 1;
    },
    async claimMetaPausedAdSetRetry(workspace, accountId, campaignId) {
      const result = await pool.query(`UPDATE socialforge_meta_paused_tests
        SET test = jsonb_set(test, '{status}', '"checking"')
        WHERE workspace = $1 AND account_id = $2 AND test->>'campaignId' = $3
          AND test->>'status' = 'check-ads-manager' AND test->>'adSetId' IS NULL`,
      [workspace, accountId, campaignId]);
      return result.rowCount === 1;
    },
    async updateMetaPausedTest(workspace, test) {
      await pool.query('UPDATE socialforge_meta_paused_tests SET test = $2 WHERE workspace = $1', [workspace, JSON.stringify(test)]);
    },
    async clearRejectedMetaPausedTest(workspace) {
      await pool.query('DELETE FROM socialforge_meta_paused_tests WHERE workspace = $1', [workspace]);
    },
    async claimMetaPausedAd(workspace, accountId, adSetId, key) {
      const result = await pool.query(`UPDATE socialforge_meta_paused_tests
        SET test = jsonb_set(test, '{ads}', COALESCE(test->'ads', '{}'::jsonb)
          || jsonb_build_object($4::text, COALESCE(test->'ads'->$4::text, '{}'::jsonb)
          || '{"state":"submitting"}'::jsonb))
        WHERE workspace = $1 AND account_id = $2 AND test->>'adSetId' = $3
          AND COALESCE(test->'ads'->$4::text->>'state', 'retry') = 'retry'`,
      [workspace, accountId, adSetId, key]);
      return result.rowCount === 1;
    },
    async updateMetaPausedAd(workspace, key, ad) {
      await pool.query(`UPDATE socialforge_meta_paused_tests
        SET test = jsonb_set(test, ARRAY['ads', $2::text], $3::jsonb)
        WHERE workspace = $1`, [workspace, key, JSON.stringify(ad)]);
    },
    async readPaidAdDraft(workspace) {
      const { rows: [row] } = await pool.query('SELECT draft FROM socialforge_paid_ad_drafts WHERE workspace = $1', [workspace]);
      return row?.draft;
    },
    async savePaidAdDraft(workspace, draft) {
      await pool.query(`INSERT INTO socialforge_paid_ad_drafts (workspace, draft) VALUES ($1, $2)
        ON CONFLICT (workspace) DO UPDATE SET draft = EXCLUDED.draft`, [workspace, JSON.stringify(draft)]);
    },
    async readCompetitors(workspace) {
      const { rows: [result] } = await pool.query('SELECT version, data FROM socialforge_competitor_research WHERE workspace = $1', [workspace]);
      return result;
    },
    async importCompetitorPreview(workspace, ad, bytes) {
      return lockedMedia(workspace, async client => {
        const { rows: [current] } = await client.query(
          'SELECT version, data FROM socialforge_competitor_research WHERE workspace = $1 FOR UPDATE', [workspace]);
        const reference = current?.data?.references.find(item => item.url === ad.url && item.thumbnailUrl === ad.thumbnailUrl);
        if (!reference) return { missing: true };
        if (reference.previewMediaId) {
          const { rowCount } = await client.query(
            'SELECT 1 FROM socialforge_media WHERE workspace = $1 AND id::text = $2', [workspace, reference.previewMediaId]);
          if (rowCount) return { saved: current };
        }
        const id = randomUUID();
        if (!await insertMedia(client, workspace, id, { name: 'Meta reference · ' + reference.title, type: 'image/jpeg', bytes })) {
          return { full: true };
        }
        reference.previewMediaId = id;
        const { rows: [saved] } = await client.query(`UPDATE socialforge_competitor_research
          SET data = $2, version = version + 1 WHERE workspace = $1 RETURNING version, data`,
        [workspace, JSON.stringify(current.data)]);
        return { saved };
      });
    },
    async saveCompetitors(workspace, version, data) {
      const payload = JSON.stringify(data);
      const { rows: [result] } = version === 0
        ? await pool.query(`INSERT INTO socialforge_competitor_research (workspace, version, data)
          VALUES ($1, 1, $2) ON CONFLICT DO NOTHING RETURNING version, data`, [workspace, payload])
        : await pool.query(`UPDATE socialforge_competitor_research SET data = $2, version = version + 1
          WHERE workspace = $1 AND version = $3 RETURNING version, data`, [workspace, payload, version]);
      return result;
    },
    async readFacebook(workspace) {
      const { rows } = await pool.query('SELECT page_id, name, credential FROM socialforge_facebook_connections WHERE workspace = $1', [workspace]);
      return rows[0];
    },
    async startFacebookState(workspace, hash) {
      await lockedMedia(workspace, client => client.query(`
        INSERT INTO socialforge_facebook_states (workspace, state_hash, expires_at)
        VALUES ($1, $2, now() + interval '10 minutes')
        ON CONFLICT (workspace) DO UPDATE SET state_hash = EXCLUDED.state_hash, expires_at = EXCLUDED.expires_at, claimed = false
      `, [workspace, hash]));
    },
    async claimFacebookState(workspace, hash) {
      const result = await pool.query(`
        UPDATE socialforge_facebook_states SET claimed = true
        WHERE workspace = $1 AND state_hash = $2 AND expires_at > now() AND NOT claimed
      `, [workspace, hash]);
      return result.rowCount === 1;
    },
    async connectFacebook(workspace, hash, page) {
      return lockedMedia(workspace, async client => {
        const result = await client.query(`
          WITH pending AS (
            DELETE FROM socialforge_facebook_states WHERE workspace = $1 AND state_hash = $2
              AND claimed AND expires_at > now() RETURNING workspace
          )
          INSERT INTO socialforge_facebook_connections (workspace, page_id, name, credential)
            SELECT workspace, $3, $4, $5 FROM pending
          ON CONFLICT (workspace) DO UPDATE SET page_id = EXCLUDED.page_id, name = EXCLUDED.name, credential = EXCLUDED.credential
        `, [workspace, hash, page.id, page.name, page.credential]);
        return result.rowCount === 1;
      });
    },
    async disconnectFacebook(workspace) {
      await lockedMedia(workspace, async client => {
        await client.query('DELETE FROM socialforge_facebook_states WHERE workspace = $1', [workspace]);
        await client.query('DELETE FROM socialforge_facebook_connections WHERE workspace = $1', [workspace]);
      });
    },
    async readTikTok(workspace) {
      const { rows } = await pool.query('SELECT open_id, name, credential FROM socialforge_tiktok_connections WHERE workspace = $1', [workspace]);
      return rows[0];
    },
    async refreshTikTok(workspace, expected, refresh) {
      return lockedMedia(workspace, async client => {
        const { rows: [account] } = await client.query(
          'SELECT open_id, name, credential FROM socialforge_tiktok_connections WHERE workspace = $1', [workspace]);
        if (!account) return null;
        if (!account.credential.equals(expected)) return { name: account.name };
        const { credential, ...status } = await refresh(account);
        if (credential) await client.query(
          'UPDATE socialforge_tiktok_connections SET credential = $2 WHERE workspace = $1', [workspace, credential]);
        return { name: account.name, ...status };
      });
    },
    async readTikTokPrivateTest(workspace, draftId) {
      const { rows } = await pool.query(
        'SELECT account_id, publish_id FROM socialforge_tiktok_private_tests WHERE workspace = $1 AND draft_id = $2',
        [workspace, draftId]);
      return rows[0];
    },
    async claimTikTokPrivateTest(workspace, draftId, accountId) {
      const result = await pool.query(`INSERT INTO socialforge_tiktok_private_tests (workspace, draft_id, account_id)
        VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`, [workspace, draftId, accountId]);
      return result.rowCount === 1;
    },
    async saveTikTokPrivateTest(workspace, draftId, publishId) {
      await pool.query('UPDATE socialforge_tiktok_private_tests SET publish_id = $3 WHERE workspace = $1 AND draft_id = $2',
        [workspace, draftId, publishId]);
    },
    async releaseRejectedTikTokPrivateTest(workspace, draftId) {
      await pool.query('DELETE FROM socialforge_tiktok_private_tests WHERE workspace = $1 AND draft_id = $2 AND publish_id IS NULL',
        [workspace, draftId]);
    },
    async startTikTokState(workspace, hash) {
      await lockedMedia(workspace, client => client.query(`
        INSERT INTO socialforge_tiktok_states (workspace, state_hash, expires_at)
        VALUES ($1, $2, now() + interval '10 minutes')
        ON CONFLICT (workspace) DO UPDATE SET state_hash = EXCLUDED.state_hash, expires_at = EXCLUDED.expires_at, claimed = false,
          candidate_open_id = NULL, candidate_name = NULL, candidate_credential = NULL
      `, [workspace, hash]));
    },
    async claimTikTokState(workspace, hash) {
      const result = await pool.query(`
        UPDATE socialforge_tiktok_states SET claimed = true
        WHERE workspace = $1 AND state_hash = $2 AND expires_at > now() AND NOT claimed
      `, [workspace, hash]);
      return result.rowCount === 1;
    },
    async stageTikTok(workspace, hash, account) {
      const result = await pool.query(`UPDATE socialforge_tiktok_states SET
        candidate_open_id = $3, candidate_name = $4, candidate_credential = $5, expires_at = now() + interval '10 minutes'
        WHERE workspace = $1 AND state_hash = $2 AND claimed AND expires_at > now()`,
      [workspace, hash, account.id, account.name, account.credential]);
      return result.rowCount === 1;
    },
    async pendingTikTok(workspace) {
      const { rows: [candidate] } = await pool.query(`SELECT state_hash AS id, candidate_name AS name
        FROM socialforge_tiktok_states WHERE workspace = $1 AND candidate_open_id IS NOT NULL AND expires_at > now()`, [workspace]);
      return candidate ?? null;
    },
    async resolveTikTok(workspace, hash, confirm) {
      return lockedMedia(workspace, async client => {
        const { rows: [candidate] } = await client.query(`DELETE FROM socialforge_tiktok_states
          WHERE workspace = $1 AND state_hash = $2 AND candidate_open_id IS NOT NULL AND expires_at > now()
          RETURNING candidate_open_id, candidate_name, candidate_credential`, [workspace, hash]);
        if (!candidate) return false;
        if (confirm) await client.query(`INSERT INTO socialforge_tiktok_connections (workspace, open_id, name, credential)
          VALUES ($1, $2, $3, $4) ON CONFLICT (workspace) DO UPDATE SET
          open_id = EXCLUDED.open_id, name = EXCLUDED.name, credential = EXCLUDED.credential`,
        [workspace, candidate.candidate_open_id, candidate.candidate_name, candidate.candidate_credential]);
        return true;
      });
    },
    async disconnectTikTok(workspace) {
      await lockedMedia(workspace, async client => {
        await client.query('DELETE FROM socialforge_tiktok_states WHERE workspace = $1', [workspace]);
        await client.query('DELETE FROM socialforge_tiktok_connections WHERE workspace = $1', [workspace]);
      });
    },
    async instagramPublishingAccount(workspace) {
      const { rows: [account] } = await pool.query(`SELECT user_id, credential, business_id FROM socialforge_instagram_connections
        WHERE workspace = $1 AND (expires_at IS NULL OR expires_at > now())`, [workspace]);
      return account;
    },
    async dueCreatorPosts(platforms) {
      const { rows } = await pool.query(`
        SELECT state.workspace, identity.id, channel.platform, schedule.entry->>'at' AS at
        FROM socialforge_campaign_state state
        CROSS JOIN LATERAL jsonb_array_elements(coalesce(state.campaign->'drafts', '[]')) WITH ORDINALITY draft(entry, position)
        CROSS JOIN LATERAL (SELECT coalesce(draft.entry->>8, concat_ws(':', draft.entry->>0, draft.entry->>1,
          coalesce(draft.entry->>6, CASE WHEN draft.entry->>1 = 'instagram' THEN 'reel' ELSE '' END))) AS id) identity
        CROSS JOIN LATERAL (SELECT state.campaign->'creatorSchedule'->identity.id AS entry) schedule
        CROSS JOIN LATERAL (SELECT coalesce(schedule.entry->>'publicationKey',
          encode(sha256(convert_to(draft.entry->>8, 'UTF8')), 'hex')) AS key) publication
        CROSS JOIN LATERAL (VALUES ('instagram'), ('facebook')) channel(platform)
        LEFT JOIN socialforge_instagram_connections instagram ON instagram.workspace = state.workspace
        LEFT JOIN socialforge_facebook_connections facebook ON facebook.workspace = state.workspace
        LEFT JOIN socialforge_instagram_publications ip ON ip.workspace = state.workspace AND ip.draft_key = publication.key
        LEFT JOIN socialforge_facebook_publications fp ON fp.workspace = state.workspace AND fp.draft_key = publication.key
        LEFT JOIN socialforge_business_accounts business ON business.workspace = state.workspace
        LEFT JOIN socialforge_scheduled_publish_attempts retry ON retry.workspace = state.workspace
          AND retry.draft_id = identity.id AND retry.platform = channel.platform
          AND retry.scheduled_at = (schedule.entry->>'at')::timestamptz
        WHERE channel.platform = ANY($1::text[])
          AND (business.billing_pending IS NULL OR business.billing_pending = false)
          AND (retry.state IS NULL OR (retry.state IN ('running', 'retrying', 'waiting-for-platform') AND retry.next_attempt <= now()))
          AND state.campaign->'scheduled' @> jsonb_build_array(draft.position - 1)
          AND state.campaign->'immediate'->((draft.position - 1)::text) IS DISTINCT FROM 'true'::jsonb
          AND schedule.entry->>'at' = state.campaign->'planDates'->>((draft.position - 1)::text)
          AND (schedule.entry->>'at')::timestamptz <= now()
          AND ((channel.platform = 'instagram' AND schedule.entry->>'account' = instagram.user_id
            AND (instagram.expires_at IS NULL OR instagram.expires_at > now()) AND ip.published IS DISTINCT FROM true)
            OR (channel.platform = 'facebook' AND schedule.entry->>'facebookPage' = facebook.page_id
            AND fp.published IS DISTINCT FROM true))
        ORDER BY schedule.entry->>'at', state.workspace, identity.id, channel.platform LIMIT 8`, [platforms]);
      return rows;
    },
    async claimScheduledPublish({ workspace, id, platform, at }) {
      const { rows: [row] } = await pool.query(`
        INSERT INTO socialforge_scheduled_publish_attempts
          (workspace, draft_id, platform, scheduled_at, lease_id, next_attempt, attempts, state)
        VALUES ($1, $2, $3, $4, $5, now() + interval '5 minutes', 1, 'running')
        ON CONFLICT (workspace, draft_id, platform, scheduled_at) DO UPDATE SET
          lease_id = EXCLUDED.lease_id, next_attempt = EXCLUDED.next_attempt,
          attempts = socialforge_scheduled_publish_attempts.attempts + 1, state = 'running'
        WHERE socialforge_scheduled_publish_attempts.state IN ('running', 'retrying', 'waiting-for-platform')
          AND socialforge_scheduled_publish_attempts.next_attempt <= now()
        RETURNING lease_id, attempts, failures`, [workspace, id, platform, at, randomUUID()]);
      return row;
    },
    async finishScheduledPublish({ workspace, id, platform, at }, leaseId, result) {
      await pool.query(`
        UPDATE socialforge_scheduled_publish_attempts
        SET lease_id = NULL, next_attempt = now() + $7::integer * interval '1 second', state = $6, failures = $8
        WHERE workspace = $1 AND draft_id = $2 AND platform = $3 AND scheduled_at = $4 AND lease_id = $5
      `, [workspace, id, platform, at, leaseId, result.state, result.retrySeconds, result.failures]);
    },
    async growthPublishingAttention(workspace) {
      const { rows } = await pool.query(`
        SELECT draft_id AS id, platform, scheduled_at AS at, state
        FROM socialforge_scheduled_publish_attempts job
        WHERE workspace = $1 AND state IN ('retrying', 'waiting-for-platform', 'needs-attention')
          AND EXISTS (SELECT 1 FROM socialforge_campaign_state campaign WHERE campaign.workspace = job.workspace
            AND (campaign.campaign->'creatorSchedule'->job.draft_id->>'at')::timestamptz = job.scheduled_at)
        ORDER BY scheduled_at DESC LIMIT 20`, [workspace]);
      return rows;
    },
    async readInstagramPublication(workspace, draftKey) {
      const { rows: [publication] } = await pool.query('SELECT * FROM socialforge_instagram_publications WHERE workspace = $1 AND draft_key = $2',
        [workspace, draftKey]);
      return publication;
    },
    async claimInstagramPublication(workspace, draftKey, accountId) {
      const { rows: [publication] } = await pool.query(`INSERT INTO socialforge_instagram_publications (workspace, draft_key, account_id, lease_until)
        VALUES ($1, $2, $3, now() + interval '3 minutes')
        ON CONFLICT (workspace, draft_key) DO UPDATE SET lease_until = EXCLUDED.lease_until
        WHERE (socialforge_instagram_publications.lease_until IS NULL OR socialforge_instagram_publications.lease_until < now())
          AND NOT socialforge_instagram_publications.published AND socialforge_instagram_publications.account_id = $3
        RETURNING *`, [workspace, draftKey, accountId]);
      return publication;
    },
    async saveInstagramPublication(workspace, draftKey, { container_id, publish_requested, published, media_id }) {
      await pool.query(`UPDATE socialforge_instagram_publications
        SET container_id = $3, publish_requested = $4, published = $5, media_id = $6,
          published_at = CASE WHEN $5 THEN COALESCE(published_at, now()) ELSE published_at END
        WHERE workspace = $1 AND draft_key = $2`, [workspace, draftKey, container_id, publish_requested, published, media_id]);
    },
    async releaseInstagramPublication(workspace, draftKey) {
      await pool.query('UPDATE socialforge_instagram_publications SET lease_until = NULL WHERE workspace = $1 AND draft_key = $2',
        [workspace, draftKey]);
    },
    async readInstagram(workspace) {
      const result = await pool.query('SELECT username, expires_at FROM socialforge_instagram_connections WHERE workspace = $1', [workspace]);
      return result.rows[0];
    },
    async startInstagramState(workspace, hash) {
      await pool.query(`
        INSERT INTO socialforge_instagram_states (workspace, state_hash, expires_at)
        VALUES ($1, $2, now() + interval '10 minutes')
        ON CONFLICT (workspace) DO UPDATE SET state_hash = EXCLUDED.state_hash, expires_at = EXCLUDED.expires_at, claimed = false, candidates = NULL
      `, [workspace, hash]);
    },
    async claimInstagramState(workspace, hash) {
      const result = await pool.query(`
        UPDATE socialforge_instagram_states SET claimed = true
        WHERE workspace = $1 AND state_hash = $2 AND expires_at > now() AND NOT claimed
      `, [workspace, hash]);
      return result.rowCount === 1;
    },
    async stageInstagramSelection(workspace, hash, candidates) {
      const result = await pool.query(`UPDATE socialforge_instagram_states SET candidates = $3,
        expires_at = now() + interval '10 minutes'
        WHERE workspace = $1 AND state_hash = $2 AND claimed AND expires_at > now()`,
        [workspace, hash, JSON.stringify(candidates)]);
      return result.rowCount === 1;
    },
    async readInstagramSelection(workspace) {
      const { rows: [pending] } = await pool.query(`SELECT state_hash, candidates FROM socialforge_instagram_states
        WHERE workspace = $1 AND candidates IS NOT NULL AND claimed AND expires_at > now()`, [workspace]);
      return pending;
    },
    async clearInstagramState(workspace, hash) {
      await pool.query('DELETE FROM socialforge_instagram_states WHERE workspace = $1 AND state_hash = $2', [workspace, hash]);
    },
    async connectInstagram(workspace, hash, account) {
      const result = await pool.query(`
        WITH pending AS (
          DELETE FROM socialforge_instagram_states WHERE workspace = $1 AND state_hash = $2 AND claimed AND expires_at > now()
          RETURNING workspace
        )
        INSERT INTO socialforge_instagram_connections (workspace, user_id, username, credential, expires_at, business_id)
        SELECT workspace, $3, $4, $5, $6, $7 FROM pending
        ON CONFLICT (workspace) DO UPDATE SET user_id = EXCLUDED.user_id, username = EXCLUDED.username,
          credential = EXCLUDED.credential, expires_at = EXCLUDED.expires_at, business_id = EXCLUDED.business_id
        RETURNING workspace
      `, [workspace, hash, account.userId, account.username, account.encrypted, account.expiresAt, account.businessId]);
      return result.rowCount === 1;
    },
    async disconnectInstagram(workspace) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await client.query('DELETE FROM socialforge_instagram_states WHERE workspace = $1', [workspace]);
        await client.query('DELETE FROM socialforge_instagram_connections WHERE workspace = $1', [workspace]);
        await client.query('COMMIT');
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      } finally {
        client.release();
      }
    },
    async readBusiness(workspace) {
      const result = await pool.query('SELECT profile, billing_pending FROM socialforge_business_accounts WHERE workspace = $1', [workspace]);
      return result.rows[0];
    },
    async billingSubscription(workspace) {
      const { rows: [account] } = await pool.query(
        'SELECT billing_subscription_id FROM socialforge_business_accounts WHERE workspace = $1', [workspace]);
      return account?.billing_subscription_id;
    },
    async updateSignupBilling(workspace, action) {
      return lockedMedia(workspace, async client => {
        const { rows: [account] } = await client.query(
          'SELECT email, billing_pending, billing_checkout_id FROM socialforge_business_accounts WHERE workspace = $1', [workspace]);
        if (!account) return null;
        const result = await action(account);
        if (result.subscription) {
          await client.query(`UPDATE socialforge_business_accounts SET billing_pending = false,
            billing_subscription_id = $2 WHERE workspace = $1`, [workspace, result.subscription]);
          if (result.credits) {
            await client.query(`INSERT INTO socialforge_credit_wallets (workspace,balance) VALUES ($1,$2)
              ON CONFLICT (workspace) DO UPDATE SET balance = socialforge_credit_wallets.balance + EXCLUDED.balance`,
            [workspace,result.credits]);
          }
        } else if (result.id) {
          await client.query('UPDATE socialforge_business_accounts SET billing_checkout_id = $2 WHERE workspace = $1', [workspace, result.id]);
        }
        return result;
      });
    },
    async listActiveAccountUsage(ownerLogin, includeWorkspace = false) {
      const { rows } = await pool.query(`
        WITH accounts AS (
          SELECT workspace, email AS login, profile->>'name' AS name, billing_subscription_id AS subscription
          FROM socialforge_business_accounts WHERE NOT billing_pending
          UNION ALL
          SELECT 'maia', m.username, COALESCE(m.profile->>'name', 'Maia Front Desk'), NULL
          FROM socialforge_maia_account m
          WHERE NOT EXISTS (SELECT 1 FROM socialforge_maia_logins l WHERE l.email = m.username)
          UNION ALL
          SELECT 'maia', l.email, COALESCE(m.profile->>'name', 'Maia Front Desk'), NULL
          FROM socialforge_maia_logins l CROSS JOIN socialforge_maia_account m
          UNION ALL
          SELECT 'embellished-studios', $1, 'SocialForge owner', NULL WHERE $1::text IS NOT NULL
        ), holds AS (
          SELECT workspace, SUM(monthly)::integer AS monthly
          FROM socialforge_credit_reservations WHERE month = ${currentMonth} GROUP BY workspace
        )
        SELECT a.*, COALESCE(u.credits_used, 0) AS used, COALESCE(h.monthly, 0) AS reserved,
          COALESCE(w.balance, 0) AS purchased, o.allowance AS custom_allowance
        FROM accounts a
        LEFT JOIN socialforge_monthly_usage u ON u.workspace = a.workspace AND u.month = ${currentMonth}
        LEFT JOIN holds h ON h.workspace = a.workspace
        LEFT JOIN socialforge_credit_wallets w ON w.workspace = a.workspace
        LEFT JOIN socialforge_monthly_credit_overrides o ON o.workspace = a.workspace
        ORDER BY lower(a.name) NULLS LAST, a.login`, [ownerLogin]);
      const active = [];
      for (let index = 0; index < rows.length; index += 8) {
        const batch = await Promise.all(rows.slice(index, index + 8).map(async account => {
          const plan = account.subscription ? await resolveCreditPlan(account.subscription).catch(() => 'unavailable') : 'starter';
          if (!plan) return null;
          const allowance = account.custom_allowance ?? creditPlans[plan] ?? null;
          return {
            ...(includeWorkspace ? { workspace: account.workspace } : {}),
            login: account.login, name: account.name, plan, customAllowance: account.custom_allowance !== null,
            monthlyUsed: Math.max(0, account.used - account.reserved), allowance,
            monthlyRemaining: allowance === null ? null : Math.max(0, allowance - account.used),
            purchasedRemaining: account.purchased
          };
        }));
        active.push(...batch.filter(Boolean));
      }
      return active;
    },
    async businessEmailMatches(workspace, email) {
      const result = await pool.query('SELECT 1 FROM socialforge_business_accounts WHERE workspace = $1 AND email = $2', [workspace, email]);
      return result.rowCount === 1;
    },
    async readBusinessLogin(email) {
      const result = await pool.query("SELECT workspace, salt, password_hash FROM socialforge_business_accounts WHERE email = $1 UNION ALL SELECT 'maia', salt, password_hash FROM socialforge_maia_logins WHERE email = $1", [email]);
      return result.rows[0];
    },
    async updateBusiness(workspace, profile) {
      await pool.query('UPDATE socialforge_business_accounts SET profile = $2 WHERE workspace = $1', [workspace, profile]);
    },
    async sessionRevoked(workspace, issuedAt) {
      const result = await pool.query('SELECT 1 FROM socialforge_revoked_sessions WHERE workspace = $1 AND revoked_at_ms >= $2', [workspace, issuedAt]);
      return result.rowCount > 0;
    },
    async issueSignup(tokenHash, email) {
      return lockedMedia('signup:' + email, async client => {
        const recent = await client.query(`SELECT 1 FROM socialforge_business_invites WHERE email = $1 AND target = 'signup'
          AND expires_at > now() + interval '58 minutes'`, [email]);
        if (recent.rowCount) return false;
        await client.query("DELETE FROM socialforge_business_invites WHERE email = $1 AND target = 'signup'", [email]);
        await client.query(`INSERT INTO socialforge_business_invites (token_hash, email, expires_at, target)
          VALUES ($1, $2, now() + interval '1 hour', 'signup')`, [tokenHash, email]);
        return true;
      });
    },
    async issuePasswordReset(tokenHash, email) {
      const result = await pool.query(`INSERT INTO socialforge_password_resets (email, token_hash, expires_at)
        VALUES ($1, $2, now() + interval '30 minutes')
        ON CONFLICT (email) DO UPDATE SET token_hash = EXCLUDED.token_hash, expires_at = EXCLUDED.expires_at
        WHERE socialforge_password_resets.expires_at <= now() + interval '28 minutes'`, [email, tokenHash]);
      return result.rowCount > 0;
    },
    async redeemPasswordReset(tokenHash, salt, hash) {
      return lockedMedia('reset:' + tokenHash, async client => {
        const claim = await client.query(`DELETE FROM socialforge_password_resets WHERE token_hash = $1 AND expires_at > now() RETURNING email`, [tokenHash]);
        if (!claim.rowCount) return false;
        const args = [claim.rows[0].email, salt, hash];
        const updated = await client.query(`
          WITH business AS (UPDATE socialforge_business_accounts SET salt = $2, password_hash = $3 WHERE email = $1 RETURNING workspace),
          invited AS (UPDATE socialforge_maia_logins SET salt = $2, password_hash = $3 WHERE email = $1 RETURNING 'maia' AS workspace),
          maia AS (UPDATE socialforge_maia_account SET salt = $2, password_hash = $3 WHERE username = $1 RETURNING workspace)
          SELECT workspace FROM business UNION SELECT workspace FROM invited UNION SELECT workspace FROM maia`, args);
        for (const { workspace } of updated.rows) {
          await client.query(`INSERT INTO socialforge_revoked_sessions (workspace, revoked_at_ms) VALUES ($1, $2)
            ON CONFLICT (workspace) DO UPDATE SET revoked_at_ms = greatest(socialforge_revoked_sessions.revoked_at_ms, EXCLUDED.revoked_at_ms)`,
          [workspace, Date.now()]);
        }
        return updated.rowCount > 0;
      });
    },
    async issueInvite(tokenHash, email, target) {
      await pool.query(`INSERT INTO socialforge_business_invites (token_hash, email, expires_at, target)
        VALUES ($1, $2, now() + interval '7 days', $3)`, [tokenHash, email, target]);
    },
    async signupEmailForToken(tokenHash) {
      const { rows: [signup] } = await pool.query(`SELECT email FROM socialforge_business_invites
        WHERE token_hash = $1 AND target = 'signup' AND redeemed_at IS NULL AND expires_at > now()`, [tokenHash]);
      return signup?.email;
    },
    async inviteTarget(tokenHash, email) {
      const result = await pool.query(`SELECT target FROM socialforge_business_invites
        WHERE token_hash = $1 AND email = $2 AND redeemed_at IS NULL AND expires_at > now()`, [tokenHash, email]);
      return result.rows[0]?.target;
    },
    async redeemInvite(tokenHash, email, workspace, profile, salt, hash, billingPending = false) {
      const client = await pool.connect();
      const maia = workspace === 'maia';
      try {
        await client.query('BEGIN');
        await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [email]);
        const existing = await client.query('SELECT 1 FROM socialforge_business_accounts WHERE email = $1 UNION ALL SELECT 1 FROM socialforge_maia_logins WHERE email = $1', [email]);
        if (existing.rowCount) {
          await client.query('ROLLBACK');
          return false;
        }
        const claim = await client.query(`UPDATE socialforge_business_invites SET redeemed_at = now()
          WHERE token_hash = $1 AND email = $2 AND redeemed_at IS NULL AND expires_at > now() AND (target = $3 OR ($3 = 'new' AND target = 'signup'))
          RETURNING email`, [tokenHash, email, maia ? 'maia' : 'new']);
        if (claim.rowCount) {
          if (maia) {
            await client.query('INSERT INTO socialforge_maia_logins (email, salt, password_hash) VALUES ($1, $2, $3)', [email, salt, hash]);
          } else {
            await client.query('INSERT INTO socialforge_business_accounts (workspace, email, profile, salt, password_hash, billing_pending) VALUES ($1, $2, $3, $4, $5, $6)', [workspace, email, profile, salt, hash, billingPending]);
          }
        }
        await client.query('COMMIT');
        return claim.rowCount === 1;
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      } finally {
        client.release();
      }
    },
    async readMaia() {
      const result = await pool.query("SELECT profile, username, salt, password_hash FROM socialforge_maia_account WHERE workspace = 'maia'");
      return result.rows[0];
    },
    async createMaia(profile, username, salt, hash) {
      const result = await pool.query(`INSERT INTO socialforge_maia_account (workspace, profile, username, salt, password_hash)
        VALUES ('maia', $1, $2, $3, $4) ON CONFLICT DO NOTHING`, [profile, username, salt, hash]);
      return result.rowCount === 1;
    },
    async updateMaia(profile) {
      await pool.query("UPDATE socialforge_maia_account SET profile = $1 WHERE workspace = 'maia'", [profile]);
    }
  };
}
