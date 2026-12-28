import assert from 'node:assert/strict';
import test from 'node:test';
import { runScheduledPublishing, scheduledPublishResult } from '../scheduled-publishing.mjs';

test('provider processing, failure backoff, and success have distinct states', () => {
  assert.deepEqual(scheduledPublishResult('submitted', 2, 1),
    { state: 'waiting-for-platform', retrySeconds: 30, failures: 1 });
  assert.deepEqual(scheduledPublishResult('failed', 2, 1),
    { state: 'retrying', retrySeconds: 1800, failures: 2 });
  assert.equal(scheduledPublishResult('failed', 8, 7).state, 'needs-attention');
  assert.equal(scheduledPublishResult('processing', 120, 0).state, 'needs-attention');
  assert.equal(scheduledPublishResult('published', 2, 1).state, 'published');
});

test('only a worker that claims the job invokes the platform adapter', async () => {
  const job = { workspace: 'tenant', id: 'draft', platform: 'facebook', at: '2026-12-28T16:00:00Z' };
  let claimed;
  let calls = 0;
  const writes = [];
  const store = {
    async dueCreatorPosts(platforms) { assert.deepEqual(platforms, ['facebook']); return [job]; },
    async claimScheduledPublish() {
      if (claimed) return null;
      claimed = true;
      return { lease_id: 'lease', attempts: 1, failures: 0 };
    },
    async finishScheduledPublish(...args) { writes.push(args); }
  };
  const adapters = { facebook: async (workspace, id) => {
    assert.deepEqual([workspace, id], ['tenant', 'draft']);
    calls++;
    return 'published';
  } };
  await Promise.all([runScheduledPublishing(store, adapters), runScheduledPublishing(store, adapters)]);
  assert.equal(calls, 1);
  assert.deepEqual(writes, [[job, 'lease', { state: 'published', retrySeconds: 0, failures: 0 }]]);
});
