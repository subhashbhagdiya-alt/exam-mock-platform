export const MAX_TRANSIENT_PROVIDER_RETRIES = 4;

const TRANSIENT_PROVIDER_STATUSES = new Set([500, 502, 503, 504]);

function normalizePayload(payload) {
  return payload && typeof payload === "object" && !Array.isArray(payload) ? payload : {};
}

function retryCount(payload) {
  const value = Number(normalizePayload(payload).provider_retry_count);
  return Number.isSafeInteger(value) && value > 0 ? value : 0;
}

/**
 * Queue transient free-provider failures for a bounded number of later worker runs.
 * Free-quota exhaustion stays queued, as before; no paid-provider fallback is used.
 */
export function classifyWorkerFailure(error, taskPayload = {}) {
  const payload = normalizePayload(taskPayload);
  const currentRetries = retryCount(payload);

  if (error?.code === "FREE_QUOTA_EXHAUSTED") {
    return { deferred: true, reason: "free_quota", retryCount: currentRetries, payload };
  }

  if (TRANSIENT_PROVIDER_STATUSES.has(Number(error?.status)) && currentRetries < MAX_TRANSIENT_PROVIDER_RETRIES) {
    const nextRetryCount = currentRetries + 1;
    return {
      deferred: true,
      reason: "transient_provider_error",
      retryCount: nextRetryCount,
      payload: { ...payload, provider_retry_count: nextRetryCount }
    };
  }

  return { deferred: false, reason: "terminal", retryCount: currentRetries, payload };
}

/**
 * Use the current invocation timestamp for stale detection. started_at remains
 * the original queue start time so resume-first task ordering is preserved.
 */
export function isStaleRunningTask(task, now = Date.now(), staleAfterMs = 30 * 60 * 1000) {
  if (task?.status !== "running") return false;
  const lastRun = Date.parse(task?.payload?.last_run_started_at || "");
  const originalStart = Date.parse(task?.started_at || "");
  const activityAt = Number.isFinite(lastRun) ? lastRun : originalStart;
  const nowMs = now instanceof Date ? now.getTime() : Number(now);
  return Number.isFinite(activityAt) && Number.isFinite(nowMs)
    && nowMs - activityAt >= staleAfterMs;
}

export function resetWorkerRetryCount(taskPayload = {}) {
  return { ...normalizePayload(taskPayload), provider_retry_count: 0 };
}
