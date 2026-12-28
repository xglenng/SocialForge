const maxFailures = 8;
const maxAttempts = 120;

export function scheduledPublishResult(outcome, attempts, failures) {
  if (outcome === 'published' || outcome === 'skipped') {
    return { state: outcome, retrySeconds: 0, failures: 0 };
  }
  if (outcome === 'processing' || outcome === 'submitted') {
    return attempts >= maxAttempts ? { state: 'needs-attention', retrySeconds: 0, failures }
      : { state: 'waiting-for-platform', retrySeconds: 30, failures };
  }
  failures++;
  if (failures >= maxFailures || attempts >= maxAttempts) {
    return { state: 'needs-attention', retrySeconds: 0, failures };
  }
  return { state: 'retrying', retrySeconds: Math.min(3600, 900 * 2 ** (failures - 1)), failures };
}

export async function runScheduledPublishing(store, adapters) {
  const due = await store.dueCreatorPosts(Object.keys(adapters));
  await Promise.allSettled(due.map(async job => {
    const attempt = await store.claimScheduledPublish(job);
    if (!attempt) return;
    let outcome;
    try {
      outcome = await adapters[job.platform](job.workspace, job.id);
    } catch (error) {
      console.warn('Scheduled publish attempt failed:', error.code ?? error.name);
    }
    await store.finishScheduledPublish(job, attempt.lease_id,
      scheduledPublishResult(outcome, attempt.attempts, attempt.failures));
  }));
}
