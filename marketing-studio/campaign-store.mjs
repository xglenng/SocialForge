const studio = 'https://www.embellishedstudios.com';
const paths = {
  tattoo: '/tattoo-request-form/',
  piercing: '/piercing-request-form/',
  training: '/piercing-trainings/',
  contact: '/contact/'
};
const channels = new Set(['instagram', 'facebook', 'video', 'email', 'social']);
const rowKey = 'embellished-studios';
const empty = { version: 0, campaign: null };

function validSource(source) {
  return source && source.source === studio + '/' && source.links &&
    Object.entries(source.links).every(([key, url]) => Object.hasOwn(paths, key) && url === studio + paths[key]) &&
    Object.hasOwn(source.links, 'tattoo') && Object.hasOwn(source.links, 'piercing') &&
    (source.checkedAt === null || (typeof source.checkedAt === 'string' && Number.isFinite(Date.parse(source.checkedAt))));
}

function validCampaign(campaign) {
  if (!campaign || !Array.isArray(campaign.scheduled) ||
      (campaign.source !== null && !validSource(campaign.source))) return false;

  const { drafts, scheduled, source } = campaign;
  if (drafts !== undefined && (!source || !Array.isArray(drafts) || !drafts.length || drafts.length > 12 ||
      !drafts.every(row => Array.isArray(row) && row.length === 6 &&
        Number.isInteger(row[0]) && row[0] >= 1 && row[0] <= 31 &&
        channels.has(row[1]) && row.slice(2, 5).every(text => typeof text === 'string' && text.length <= 8000) &&
        Object.hasOwn(source.links, row[5])) ||
      new Set(drafts.map(row => row[0])).size !== drafts.length)) return false;

  const length = drafts?.length ?? (source ? 9 + (source.links.contact ? 2 : 0) + (source.links.training ? 1 : 0) : 12);
  return scheduled.length <= length && new Set(scheduled).size === scheduled.length &&
    scheduled.every(index => Number.isInteger(index) && index >= 0 && index < length);
}

function respond(response, status, data) {
  response.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'private, no-store' });
  response.end(JSON.stringify(data));
}

async function readJson(request) {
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
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }

  async function read() {
    const result = await pool.query('SELECT version, campaign FROM socialforge_campaign_state WHERE workspace = $1', [rowKey]);
    return result.rows[0] ?? empty;
  }

  return async function campaignState(request, response, origin) {
    if (request.method === 'GET') {
      respond(response, 200, await read());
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
    const { version, campaign } = payload ?? {};
    if (!Number.isInteger(version) || version < 0 || version >= 2147483647 || !validCampaign(campaign)) {
      respond(response, 400, { error: 'Invalid campaign state.' });
      return;
    }

    const result = version === 0
      ? await pool.query(`
          INSERT INTO socialforge_campaign_state (workspace, version, campaign)
          VALUES ($1, 1, $2::jsonb) ON CONFLICT DO NOTHING RETURNING version, campaign
        `, [rowKey, JSON.stringify(campaign)])
      : await pool.query(`
          UPDATE socialforge_campaign_state SET version = version + 1, campaign = $2::jsonb
          WHERE workspace = $1 AND version = $3 RETURNING version, campaign
        `, [rowKey, JSON.stringify(campaign), version]);
    if (result.rowCount === 0) {
      respond(response, 409, await read());
      return;
    }
    respond(response, 200, result.rows[0]);
  };
}
