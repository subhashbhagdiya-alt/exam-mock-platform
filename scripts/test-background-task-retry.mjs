import assert from "node:assert/strict";
import { classifyWorkerFailure, resetWorkerRetryCount, isStaleRunningTask, MAX_TRANSIENT_PROVIDER_RETRIES } from "../lib/background-task-retry.mjs";

const initialPayload = { exam_id: "exam-123", target_new_questions: 50 };
const first = classifyWorkerFailure({ status: 503, message: "Service unavailable" }, initialPayload);
assert.deepEqual(first, {
  deferred: true, reason: "transient_provider_error", retryCount: 1,
  payload: { ...initialPayload, provider_retry_count: 1 }
});

const second = classifyWorkerFailure({ status: 504 }, first.payload);
assert.equal(second.deferred, true);
assert.equal(second.retryCount, 2);
assert.equal(second.payload.provider_retry_count, 2);

let lastRetry = second;
for (let attempt = 3; attempt <= MAX_TRANSIENT_PROVIDER_RETRIES; attempt += 1) {
  lastRetry = classifyWorkerFailure({ status: 503 }, lastRetry.payload);
  assert.equal(lastRetry.deferred, true);
  assert.equal(lastRetry.retryCount, attempt);
}
const capped = classifyWorkerFailure({ status: 503 }, lastRetry.payload);
assert.equal(capped.deferred, false, "Retries must stop at the configured cap.");
assert.equal(capped.reason, "terminal");
assert.equal(capped.payload.provider_retry_count, MAX_TRANSIENT_PROVIDER_RETRIES);

const quota = classifyWorkerFailure({ code: "FREE_QUOTA_EXHAUSTED", status: 429 }, initialPayload);
assert.equal(quota.deferred, true, "Free quota exhaustion remains queued for a future scheduled run.");
assert.equal(quota.reason, "free_quota");
assert.deepEqual(quota.payload, initialPayload);

const permanent = classifyWorkerFailure({ status: 400 }, initialPayload);
assert.equal(permanent.deferred, false, "Permanent errors should not be retried forever.");

const reset = resetWorkerRetryCount(second.payload);
assert.equal(reset.provider_retry_count, 0);
assert.equal(reset.exam_id, initialPayload.exam_id);
const now = Date.parse("2026-12-13T04:00:00.000Z");
assert.equal(isStaleRunningTask({ status: "running", started_at: "2026-12-13T02:00:00.000Z", payload: { last_run_started_at: "2026-12-13T03:59:00.000Z" } }, now), false, "A recent worker invocation must not be recovered just because the task was originally queued long ago.");
assert.equal(isStaleRunningTask({ status: "running", started_at: "2026-12-13T02:00:00.000Z", payload: { last_run_started_at: "2026-12-13T03:20:00.000Z" } }, now), true, "A worker invocation older than the stale threshold must be recovered.");
assert.equal(isStaleRunningTask({ status: "running", started_at: "2026-12-13T02:00:00.000Z", payload: {} }, now), true, "Legacy tasks without a last-run timestamp fall back to started_at.");
assert.equal(isStaleRunningTask({ status: "queued", started_at: "2026-12-13T02:00:00.000Z", payload: {} }, now), false, "Queued tasks are never treated as stale-running.");
console.log("Background worker retry policy checks passed.");
