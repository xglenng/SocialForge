import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { createCampaignStore } from '../campaign-store.mjs';

const connectionString = process.env.SOCIALFORGE_TEST_DATABASE_URL;
if (!connectionString) throw new Error('Set SOCIALFORGE_TEST_DATABASE_URL to a disposable PostgreSQL database.');
const store = await createCampaignStore(connectionString);
const db = new Pool({ connectionString });
const workspace = 'growth-fixture-' + randomUUID();
const other = workspace + '-other';
try {
  const at = new Date(Date.now() - 60_000).toISOString();
  const id = randomUUID();
  const strategy = { objective: 'customers', audience: 'Studio owners', mix: [40, 30, 20, 10] };
  await store.saveGrowthSettings(workspace, strategy);
  assert.deepEqual(await store.readGrowthSettings(workspace), strategy);
  assert.equal(await store.readGrowthSettings(other), undefined);

  await db.query('INSERT INTO socialforge_facebook_connections (workspace, page_id, name, credential) VALUES ($1, $2, $3, $4)',
    [workspace, '123', 'Fixture', Buffer.from('fixture')]);
  await db.query('INSERT INTO socialforge_campaign_state (workspace, campaign, version) VALUES ($1, $2, 1)',
    [workspace, { drafts: [[1, 'facebook', 'Title', 'Copy', 'Notes', 'website', 'graphic', 'education', id]],
      scheduled: [0], planDates: { 0: at }, creatorSchedule: { [id]: { at, facebookPage: '123' } } }]);
  const job = (await store.dueCreatorPosts(['facebook'])).find(item => item.workspace === workspace);
  assert.deepEqual(job, { workspace, id, platform: 'facebook', at });
  const claims = await Promise.all([store.claimScheduledPublish(job), store.claimScheduledPublish(job)]);
  assert.equal(claims.filter(Boolean).length, 1);
  const attempt = claims.find(Boolean);
  await store.finishScheduledPublish(job, attempt.lease_id, { state: 'retrying', retrySeconds: 900, failures: 1 });
  assert.equal((await store.growthPublishingAttention(workspace))[0]?.state, 'retrying');
  assert.deepEqual(await store.growthPublishingAttention(other), []);
  assert(!(await store.dueCreatorPosts(['facebook'])).some(item => item.workspace === workspace));
  assert.equal(await store.claimScheduledPublish(job), undefined);

  assert(await store.claimFacebookPublication(workspace, id, '123'));
  await store.finishFacebookPublication(workspace, id, 'fixture-post', true);
  assert.deepEqual((await store.growthPublicationActivity(workspace)).find(row => row.platform === 'facebook'),
    { platform: 'facebook', total: 1, recent: 1, undated: 0 });
  assert.equal((await store.growthPublicationActivity(other)).find(row => row.platform === 'facebook').total, 0);
  console.log('Verified PostgreSQL migrations, scoped data, exclusive leases, durable retries, and publication totals.');
} finally {
  for (const table of ['socialforge_scheduled_publish_attempts', 'socialforge_facebook_publications',
    'socialforge_facebook_connections', 'socialforge_campaign_state', 'socialforge_growth_settings']) {
    await db.query('DELETE FROM ' + table + ' WHERE workspace = $1', [workspace]);
  }
  await db.end();
}
// The production store maintains a connection pool for the lifetime of the server.
process.exit(0);
