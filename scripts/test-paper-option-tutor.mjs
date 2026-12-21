import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const analysis = read("app/api/paper-analysis/route.js");
const doubt = read("app/api/paper-option-doubt/route.js");
const tutor = read("app/paper-option-tutor.jsx");
const page = read("app/page.jsx");

assert.ok(analysis.includes("option_explanations_hi") && analysis.includes("option_explanations_en"), "Paper MCQs must validate and return Hindi and English explanations for all options.");
assert.ok(analysis.includes("q.option_explanations_hi.length === 4") && analysis.includes("q.option_explanations_en.length === 4"), "Each generated question must contain exactly four explanations in both languages.");
assert.ok(analysis.includes("For EVERY MCQ") && analysis.includes("ALL FOUR options"), "The generation prompt must request explanations for every option.");
assert.ok(page.includes("<PaperOptionTutor") && page.includes("All four options explained"), "Paper quiz must render option explanations and inline tutor.");
assert.ok(tutor.includes("/api/paper-option-doubt") && tutor.includes("selected_option_index"), "Paper tutor must submit the selected option and doubt.");
assert.ok(doubt.includes("auth.auth.getUser(token)"), "Paper doubt endpoint must verify the signed-in user.");
assert.ok(doubt.includes("createRateLimiter"), "Paper doubt endpoint must be rate limited.");
assert.ok(doubt.includes("reveal_answer: reveal") && doubt.includes("correct_option_index: reveal ? answerIndex : null"), "Correct answer must be withheld until the quiz is submitted.");
assert.ok(doubt.includes("options.length !== 4") && doubt.includes("message.length > 700"), "Endpoint must validate four options and bound user input.");

console.log("Paper MCQ four-option explanations and authenticated inline AI tutor checks passed.");
