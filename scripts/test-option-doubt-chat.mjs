import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const chat = read("app/option-doubt-chat.jsx");
const route = read("app/api/option-explanations/route.js");
const doubtRoute = read("app/api/option-doubt/route.js");
const page = read("app/page.jsx");

assert.ok(page.includes('key={`${testSessionId}:${q.sourceId}`}' ), "The doubt chat must remount for each active question/session to clear stale state.");
assert.ok(chat.includes("option_explanations_hi") && chat.includes("option_explanations_en"), "Both Hindi and English option explanations must load.");
assert.ok(chat.includes("hideExplanations") && page.includes("hideExplanations={Boolean("), "Avoid duplicate explanation panels when the main answer review already has all four explanations.");
assert.ok(chat.includes("explanations[originalIndex]"), "Explanations must follow original option indices after option shuffling.");
assert.ok(chat.includes("submitDoubt(quickExplain, index)"), "Each displayed option must have a one-tap AI explanation action.");
assert.ok(chat.includes("submitDoubt(quickWhy, selected)"), "Learners must be able to ask why an option is correct or incorrect.");
assert.ok(chat.includes("selected_option_index: originalIndex"), "Doubt requests must use the original option index.");
assert.ok(chat.includes("aria-live=\"polite\""), "Chat replies must be announced accessibly.");
assert.ok(route.includes('.eq("session_key",test_session_key)'), "Explanation requests must verify the secret session key.");
assert.ok(route.includes("session.question_ids?.includes(question_id)"), "Explanation requests must be restricted to questions in the active test.");
assert.ok(route.includes(".update({ option_explanations_hi:hi, option_explanations_en:en })"), "Newly generated bilingual explanations must be cached for future learners.");
assert.ok(doubtRoute.includes("selected_option_index") && doubtRoute.includes("learner_doubt"), "The AI doubt endpoint must receive the selected option and learner question.");
assert.ok(doubtRoute.includes("competitive-exam tutor") && !doubtRoute.includes("RRB ALP exam tutor"), "The inline tutor must adapt to the current exam instead of hardcoding RRB ALP.");
assert.ok(page.includes("<OptionDoubtChat"), "The inline doubt chat must remain embedded in the question flow.");


assert.ok(chat.includes("exampre:option-explanations:"), "Verified bilingual explanations must have a per-question local cache key.");
assert.ok(chat.includes("window.localStorage.setItem(cacheKey"), "Online explanations must be saved for offline reuse.");
assert.ok(chat.includes("window.localStorage.getItem(cacheKey"), "Previously saved explanations must load when offline.");
assert.ok(chat.includes("if (!navigator.onLine)"), "The explanation flow must detect offline state instead of claiming live AI is available.");
assert.ok(chat.includes("exampre:ai-doubt-queue:"), "Offline learner doubts must be queued per test session and question.");
assert.ok(chat.includes("optionIndex: originalIndex") && !chat.includes("test_session_key: sessionKey, text"), "Queued doubts must retain their original option mapping without persisting session secrets.");
assert.ok(chat.includes("window.addEventListener(\"online\", retry)"), "Queued doubts must retry automatically when connectivity returns.");
assert.ok(chat.includes("if (navigator.onLine) queueMicrotask(retry)"), "Previously queued doubts must retry when the learner reopens the question online.");
assert.ok(chat.includes("setQueuedCount(remaining.length)"), "The UI must expose the remaining queued-doubt count.");
assert.ok(chat.includes("test_session_key: sessionKey"), "The session key must be supplied only at send time, not persisted in the offline queue.");
assert.ok(page.includes("<OptionDoubtChat") && page.includes("examName"), "The same doubt-chat component must remain in the shared exam test runner, not an RRB-only screen.");

console.log("Per-question option explanations, one-tap option doubt chat, and online/offline cache and queue checks passed.");
