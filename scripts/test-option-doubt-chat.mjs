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

console.log("Per-question option explanations, one-tap option doubt chat, and cache checks passed.");
