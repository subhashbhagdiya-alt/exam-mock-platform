import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const page = read("app/page.jsx");
const reviewRoute = read("app/api/review-question/route.js");
const questionsRoute = read("app/api/questions/route.js");
const validation = read("lib/review-question-validation.mjs");
const resultsRoute = read("app/api/results/route.js");

assert.ok(page.includes('fetch("/api/review-question"'), "The CBT must request answer feedback from the server.");
assert.ok(page.includes("selected_index: originalAnswer"), "Feedback must validate the original answer index after option shuffling.");
assert.ok(page.includes("q.optionOrder.indexOf(Number(payload.answer_index))"), "The correct answer must map back to the displayed option order.");
assert.ok(page.includes("selected_index: originalAnswer") && page.includes(": null"), "Skipped questions must be sent without a selected option.");
assert.ok(page.includes("disabled={Boolean(currentFeedback)}"), "Options must lock after feedback is revealed.");
assert.ok(page.includes("disabled={!allQuestionsReviewed}"), "Finish actions must wait until all questions have feedback.");
assert.ok(page.includes('className="mobile-finish-test"'), "The mobile finish action must remain available.");
assert.ok(page.includes("feedbackPanelRef.current?.scrollIntoView"), "Feedback must scroll into view on mobile.");
assert.ok(page.includes("option_explanations_hi"), "Feedback must render Hindi explanations for all four options.");
assert.ok(page.includes("option_explanations_en"), "Feedback must render English explanations for all four options.");
assert.ok(page.includes("q.optionOrder?.[displayIndex]"), "Per-option explanations must follow the randomized displayed option order.");
assert.ok(page.includes("math-deep-explanation"), "Math feedback must include the deep-solution panel.");
assert.ok(page.includes("review-math-options"), "Historical result review must also show all four maths option explanations.");
assert.ok(resultsRoute.includes("option_explanations_hi") && resultsRoute.includes("option_explanations_en"), "Authenticated result history must return bilingual option explanations.");
assert.ok(page.includes("prefers-reduced-motion"), "Feedback scrolling must respect reduced-motion preferences.");

assert.ok(reviewRoute.includes('.eq("session_key", sessionKey)'), "The review API must verify the secret session key.");
assert.ok(reviewRoute.includes('.is("submitted_at", null)'), "The review API must reject submitted sessions.");
assert.ok(reviewRoute.includes('.gt("expires_at"'), "The review API must reject expired sessions.");
assert.ok(reviewRoute.includes("session.question_ids.includes(questionId)"), "The review API must verify session question membership.");
assert.ok(reviewRoute.includes('.eq("verified", true)'), "Only verified questions may reveal answers.");
assert.ok(reviewRoute.includes('"Cache-Control": "no-store, max-age=0"'), "Answer feedback must not be cached.");
assert.ok(validation.includes("selected === null"), "The review API must accept a skipped answer.");
assert.ok(questionsRoute.includes("selected.map(({ answer_index, explanation_hi, explanation_en, ...question }) =>"), "The question list API must strip answer keys and explanations before returning questions.");

console.log("Instant answer feedback flow and server-security checks passed.");
