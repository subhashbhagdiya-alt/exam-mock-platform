import assert from "node:assert/strict";
import { buildBlindVerificationPrompt, evaluateQuestionQuality, evaluateOptionExplanationBackfill, getBackfillQuestionId, getBackfillQuestionItems, AUTO_PUBLISH_SCORE } from "../lib/question-quality-gate.mjs";

const question = {
  subject: "Reasoning",
  topic: "Number series",
  question_hi: "श्रृंखला में अगली संख्या क्या है: 2, 4, 8, 16, ?",
  question_en: "What is the next number in the series: 2, 4, 8, 16, ?",
  options: ["24", "30", "32", "34"],
  answer_index: 2,
  explanation_hi: "हर संख्या पिछली संख्या की दोगुनी है, इसलिए अगली संख्या 32 है।",
  explanation_en: "Each number doubles, so the next number is 32.",
  option_explanations_hi: ["24 नियम से मेल नहीं खाता।", "30 नियम से मेल नहीं खाता।", "16 का दोगुना 32 है।", "34 नियम से मेल नहीं खाता।"],
  option_explanations_en: ["24 does not follow the rule.", "30 does not follow the rule.", "16 doubled is 32.", "34 does not follow the rule."],
  difficulty: "easy",
};
const passingReview = {
  solved_answer_index: 2, confidence: 99, translation_agrees: true,
  ambiguous: false, stable_fact: true, option_explanations_verified: true, reasoning: "Each term doubles; all choices checked.",
};

const pass = evaluateQuestionQuality(question, passingReview);
assert.equal(pass.score, 100);
assert.equal(pass.auto_publish, true);
const unverifiedOptions = evaluateQuestionQuality(question, { ...passingReview, option_explanations_verified: false });
assert.equal(unverifiedOptions.auto_publish, false, "Every subject requires independent verification of all four option explanations.");
assert.ok(unverifiedOptions.failed_checks.includes("all_option_explanations_verified"));
assert.equal(pass.review_status, "auto_approved");
assert.equal(AUTO_PUBLISH_SCORE, 95);

const wrongAnswer = evaluateQuestionQuality(question, { ...passingReview, solved_answer_index: 1 });
assert.equal(wrongAnswer.auto_publish, false);
assert.equal(wrongAnswer.checks.blind_answer_agrees, false);

const lowConfidence = evaluateQuestionQuality(question, { ...passingReview, confidence: 94 });
assert.equal(lowConfidence.auto_publish, false);
assert.equal(lowConfidence.score, 80);

const ambiguous = evaluateQuestionQuality(question, { ...passingReview, ambiguous: true });
assert.equal(ambiguous.auto_publish, false);

const englishLanguageQuestion = {
  ...question,
  subject: "English Language",
  question_hi: "'Rapid' का समानार्थी चुनें।",
  question_en: "Choose the synonym of 'Rapid'.",
  options: ["Slow", "Swift", "Weak", "Late"],
  answer_index: 1,
  option_explanations_hi: ["Slow का अर्थ तेज नहीं है।", "Swift का अर्थ तेज है।", "Weak का अर्थ कमजोर है।", "Late का अर्थ देर से है।"],
  option_explanations_en: ["Slow is the opposite of rapid.", "Swift means rapid.", "Weak describes strength, not speed.", "Late describes timing, not speed."],
};
const englishLanguagePass = evaluateQuestionQuality(englishLanguageQuestion, {
  ...passingReview,
  solved_answer_index: 1,
});
assert.equal(englishLanguagePass.auto_publish, true, "English-section items may pass when Hindi/English fields are correctly mapped.");

const currentAffairs = evaluateQuestionQuality({ ...question, subject: "General Awareness" }, passingReview);
assert.equal(currentAffairs.auto_publish, false, "GK stays in human review even when the model is confident.");

const missingHindi = evaluateQuestionQuality({ ...question, question_hi: "What is next?" }, passingReview);
assert.equal(missingHindi.auto_publish, false, "Hindi text must contain Devanagari script.");

const missingReview = evaluateQuestionQuality(question, null);
assert.equal(missingReview.auto_publish, false);
assert.equal(missingReview.score, 25);

const mathQuestion = { ...question, subject: "Mathematics", topic: "Percentage", option_explanations_hi: ["A गलत", "B गलत", "C सही", "D गलत"], option_explanations_en: ["A wrong", "B wrong", "C right", "D wrong"], solution_steps_hi: "चरण 1", solution_steps_en: "Step 1", shortcut_hi: "शॉर्टकट", shortcut_en: "Shortcut", vedic_trick_hi: "", vedic_trick_en: "", exam_tip_hi: "टिप", exam_tip_en: "Tip" };
const mathPass = evaluateQuestionQuality(mathQuestion, { ...passingReview, option_explanations_verified: true, math_solution_verified: true });
assert.equal(mathPass.auto_publish, true);
const mathUnverified = evaluateQuestionQuality(mathQuestion, { ...passingReview, option_explanations_verified: false });
assert.equal(mathUnverified.auto_publish, false);
assert.equal(mathUnverified.checks.all_option_explanations_verified, false);

const prompt = buildBlindVerificationPrompt("SSC CHSL", [question, mathQuestion]);
assert.match(prompt, /NO answer_index/);
assert.match(prompt, /NO generic explanation/);
assert.doesNotMatch(prompt, /"answer_index"/);
assert.doesNotMatch(prompt, /"explanation_hi"/);
assert.match(prompt, /option_explanations_hi/);
assert.match(prompt, /option_explanations_verified/);


assert.equal(getBackfillQuestionId({ question_id: "q-123" }), "q-123");
assert.equal(getBackfillQuestionId({ id: "q-456" }), "q-456", "Accept the legacy id field returned by some model responses.");
assert.equal(getBackfillQuestionId({ questionId: "q-789" }), "q-789");
assert.equal(getBackfillQuestionId({}), null);
assert.equal(getBackfillQuestionItems({ items: [{ id: "q-1" }] }).key, "items");
assert.equal(getBackfillQuestionItems({ questions: [{ id: "q-2" }] }).key, "questions", "Accept the common questions array shape from JSON model responses.");
assert.equal(getBackfillQuestionItems({ unexpected: [] }).items.length, 0);

const backfillPass = evaluateOptionExplanationBackfill(question, question, {
  solved_answer_index: 2, confidence: 99, translation_agrees: true, ambiguous: false,
  stable_fact: true, option_explanations_verified: true,
});
assert.equal(backfillPass.passed, true, "Backfill must pass every independent verification gate.");
const backfillMath = evaluateOptionExplanationBackfill(mathQuestion, mathQuestion, {
  solved_answer_index: 2, confidence: 99, translation_agrees: true, ambiguous: false,
  stable_fact: true, option_explanations_verified: true, math_solution_verified: true,
});
assert.equal(backfillMath.passed, true, "Math backfill must also verify its solution when solution fields exist.");
const mathWithoutWork = evaluateOptionExplanationBackfill({ ...mathQuestion, solution_steps_hi: "", solution_steps_en: "", shortcut_hi: "", shortcut_en: "", exam_tip_hi: "", exam_tip_en: "" }, { ...mathQuestion, solution_steps_hi: "", solution_steps_en: "", shortcut_hi: "", shortcut_en: "", exam_tip_hi: "", exam_tip_en: "" }, { solved_answer_index: 2, confidence: 99, translation_agrees: true, ambiguous: false, stable_fact: true, option_explanations_verified: true, math_solution_verified: true });
assert.equal(mathWithoutWork.passed, false, "Math backfill must not pass without worked steps, shortcut, and exam tip.");
assert.ok(mathWithoutWork.failed_checks.includes("math_solution_fields_present"));
const mismatchedVedic = evaluateOptionExplanationBackfill(mathQuestion, { ...mathQuestion, vedic_trick_hi: "वैदिक तरीका", vedic_trick_en: "" }, { solved_answer_index: 2, confidence: 99, translation_agrees: true, ambiguous: false, stable_fact: true, option_explanations_verified: true, math_solution_verified: true });
assert.ok(mismatchedVedic.failed_checks.includes("vedic_trick_pair_consistent"));
const backfillMissing = evaluateOptionExplanationBackfill(question, question, {
  solved_answer_index: 2, confidence: 99, translation_agrees: true, ambiguous: false,
  stable_fact: false, option_explanations_verified: false,
});
assert.equal(backfillMissing.passed, false);
assert.ok(backfillMissing.failed_checks.includes("all_option_explanations_verified"));
assert.ok(backfillMissing.failed_checks.includes("stable_fact"));

console.log("AI question quality gate tests passed.");
