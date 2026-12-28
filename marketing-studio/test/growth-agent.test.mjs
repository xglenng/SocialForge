import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import test from 'node:test';
import { handleGrowthAgent } from '../growth-agent.mjs';
import { allocateGrowthPillars, defaultMix, growthPillars } from '../growth-config.mjs';

const origin = 'https://socialforge.example';
const strategy = { objective: 'trials', audience: 'Studio owners', mix: [30, 20, 20, 30] };

async function call(store, workspace, method = 'GET', payload, requestOrigin = origin) {
  const req = Readable.from(payload ? [Buffer.from(JSON.stringify(payload))] : []);
  req.method = method;
  req.headers = { origin: requestOrigin };
  let status;
  let body;
  const res = { writeHead(code) { status = code; }, end(content) { body = JSON.parse(content); } };
  await handleGrowthAgent(req, res, origin, workspace, { audience: 'Default audience' }, store);
  return { status, body };
}

test('campaign allocation uses the configured mix without dropping or adding slots', () => {
  const pillars = allocateGrowthPillars(defaultMix, 20);
  assert.deepEqual(growthPillars.map(name => pillars.filter(value => value === name).length), [8, 6, 4, 2]);
  assert.equal(allocateGrowthPillars(defaultMix, 5).length, 5);
  assert.deepEqual(allocateGrowthPillars([0, 0, 0, 100], 5), Array(5).fill('promotion'));
});

test('workspace strategy and recorded activity are scoped to the signed-in workspace', async () => {
  const settings = new Map();
  const store = {
    readGrowthSettings: async workspace => settings.get(workspace),
    saveGrowthSettings: async (workspace, value) => settings.set(workspace, value),
    growthPublishingAttention: async () => [],
    growthPublicationActivity: async workspace => [{ platform: 'instagram', total: workspace === 'maia' ? 12 : 0, recent: 0, undated: 0 }]
  };
  const seed = await call(store, 'maia');
  assert.match(seed.body.settings.audience, /piercers.*hairstylists.*estheticians/);
  assert.equal(seed.body.settings.objective, 'customers');
  assert.deepEqual(await call(store, 'maia', 'PUT', { ...strategy, workspace: 'other' }),
    { status: 200, body: { settings: strategy } });
  assert.deepEqual((await call(store, 'maia')).body.settings, strategy);
  const other = await call(store, 'other');
  assert.equal(other.body.settings.audience, 'Default audience');
  assert.equal(other.body.activity[0].total, 0);
  assert.equal((await call(store, 'maia')).body.activity[0].total, 12);
});

test('invalid strategy, cross-origin writes, and unavailable storage fail closed', async () => {
  const store = { saveGrowthSettings() { assert.fail('should not write'); } };
  assert.equal((await call(store, null)).status, 401);
  assert.equal((await call(null, 'maia')).status, 503);
  assert.equal((await call(store, 'maia', 'PUT', strategy, 'https://other.example')).status, 403);
  assert.equal((await call(store, 'maia', 'PUT', { ...strategy, mix: [30, 20, 20, 40] })).status, 400);
});
