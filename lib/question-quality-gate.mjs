import { isMathematicsQuestion, validateGeneratedQuestion } from "./weekly-exam-analysis.mjs";

export const QUESTION_QUALITY_GATE_VERSION = "1.3.0";
export const AUTO_PUBLISH_SCORE = 95;

const AUTO_PUBLISH_SUBJECTS = new Set([
  "reasoning", "logical reasoning", "general intelligence", "तर्कशक्ति", "रीजनिंग",
  "numerical ability", "quantitative aptitude", "mathematics", "maths", "गणित",
  "संख्यात्मक अभियोग्यता", "मात्रात्मक योग्यता", "english language"
]);

function normalizedSubject(value) {
  return String(value || "").normalize("NFKC").trim().toLocaleLowerCase("en").replace(/\s+/g, " ");
}

/**
 * The verifier receives no answer_index or explanation. A question can auto-publish
 * only when its blind solution agrees with the writer's key and all hard gates pass.
 * Factual/static-GK questions remain in the human queue by policy.
 */
export function evaluateQuestionQuality(question, blindReview) {
  const structureValid = validateGeneratedQuestion(question);
  const review = blindReview && typeof blindReview === "object" ? blindReview : {};
  const confidence = Number(review.confidence);
  const confidenceValid = Number.isFinite(confidence) && confidence >= 95 && confidence <= 100;
  const answerAgrees = Number.isInteger(review.solved_answer_index)
    && review.solved_answer_index >= 0
    && review.solved_answer_index <= 3
    && review.solved_answer_index === question?.answer_index;
  const hindiScriptPresent = /[\u0900-\u097F]/u.test(String(question?.question_hi || ""));
  const englishScriptPresent = /[A-Za-z]/u.test(String(question?.question_en || ""));
  const translationAgrees = review.translation_agrees === true && hindiScriptPresent && englishScriptPresent;
  const unambiguous = review.ambiguous === false;
  const stableFact = review.stable_fact === true;
  const safeSubject = AUTO_PUBLISH_SUBJECTS.has(normalizedSubject(question?.subject));
  const mathQuestion = isMathematicsQuestion(question);
  const optionExplanationsVerified = review.option_explanations_verified === true;
  const mathSolutionVerified = !mathQuestion || review.math_solution_verified === true;
  const checks = {
    structure_valid: structureValid,
    blind_answer_agrees: answerAgrees,
    confidence_at_least_95: confidenceValid,
    bilingual_translation_agrees: translationAgrees,
    hindi_script_present: hindiScriptPresent,
    english_script_present: englishScriptPresent,
    ambiguity_check_passed: unambiguous,
    stable_non_current_fact: stableFact,
    auto_publish_subject_allowed: safeSubject,
    all_option_explanations_verified: optionExplanationsVerified,
    math_solution_and_shortcut_verified: mathSolutionVerified,
  };

  const score = [
    structureValid ? 25 : 0,
    answerAgrees ? 35 : 0,
    confidenceValid ? 20 : 0,
    translationAgrees ? 10 : 0,
    unambiguous ? 10 : 0,
  ].reduce((sum, value) => sum + value, 0);

  const failedChecks = Object.entries(checks).filter(([, passed]) => !passed).map(([name]) => name);
  const autoPublish = score >= AUTO_PUBLISH_SCORE
    && Object.values(checks).every(Boolean);

  return {
    score,
    auto_publish: autoPublish,
    checks,
    failed_checks: failedChecks,
    reviewer_confidence: Number.isFinite(confidence) ? Math.max(0, Math.min(100, confidence)) : 0,
    solved_answer_index: Number.isInteger(review.solved_answer_index) ? review.solved_answer_index : null,
    reasoning: typeof review.reasoning === "string" ? review.reasoning.trim().slice(0, 500) : "",
    review_status: autoPublish ? "auto_approved" : "human_review",
  };
}

/**
 * Explain why an existing question's option-explanation backfill passed or was
 * held. The answer key remains hidden from the blind verifier prompt.
 */
export function getBackfillQuestionItems(response) {
  for (const key of ["items", "questions", "results", "explanations"]) {
    if (Array.isArray(response?.[key])) return { key, items: response[key] };
  }
  return { key: null, items: [] };
}

export function getBackfillQuestionId(item) {
  const candidates = [item?.question_id, item?.questionId, item?.id, item?.question?.id];
  for (const candidate of candidates) {
    if (typeof candidate === "string" && candidate.trim()) return candidate.trim();
  }
  return null;
}

export function evaluateOptionExplanationBackfill(question, draft, review) {
  const item = review && typeof review === "object" ? review : {};
  const hi = draft?.option_explanations_hi;
  const en = draft?.option_explanations_en;
  const fourHindi = Array.isArray(hi) && hi.length === 4
    && hi.every((value) => typeof value === "string" && value.trim().length > 0 && value.trim().length <= 900);
  const fourEnglish = Array.isArray(en) && en.length === 4
    && en.every((value) => typeof value === "string" && value.trim().length > 0 && value.trim().length <= 900);
  const mathQuestion = isMathematicsQuestion(question);
  const hasText = (field) => typeof draft?.[field] === "string" && draft[field].trim().length > 0;
  const vedicHindi = typeof draft?.vedic_trick_hi === "string" ? draft.vedic_trick_hi.trim() : "";
  const vedicEnglish = typeof draft?.vedic_trick_en === "string" ? draft.vedic_trick_en.trim() : "";
  const checks = {
    four_hindi_explanations: fourHindi,
    four_english_explanations: fourEnglish,
    blind_answer_matches_key: Number.isInteger(item.solved_answer_index)
      && item.solved_answer_index === question?.answer_index,
    confidence_at_least_95: Number.isFinite(Number(item.confidence))
      && Number(item.confidence) >= 95 && Number(item.confidence) <= 100,
    translation_agrees: item.translation_agrees === true,
    ambiguity_check_passed: item.ambiguous === false,
    stable_fact: item.stable_fact === true,
    all_option_explanations_verified: item.option_explanations_verified === true,
    math_solution_fields_present: !mathQuestion || (
      hasText("solution_steps_hi") && hasText("solution_steps_en")
      && hasText("shortcut_hi") && hasText("shortcut_en")
      && hasText("exam_tip_hi") && hasText("exam_tip_en")
    ),
    vedic_trick_pair_consistent: !mathQuestion || Boolean(vedicHindi) === Boolean(vedicEnglish),
    math_solution_verified: !mathQuestion || item.math_solution_verified === true,
  };
  const failedChecks = Object.entries(checks)
    .filter(([, passed]) => !passed)
    .map(([name]) => name);
  return {
    passed: failedChecks.length === 0,
    checks,
    failed_checks: failedChecks,
    reviewer_confidence: Number.isFinite(Number(item.confidence))
      ? Math.max(0, Math.min(100, Number(item.confidence))) : 0,
    solved_answer_index: Number.isInteger(item.solved_answer_index) ? item.solved_answer_index : null,
    reasoning: typeof item.reasoning === "string" ? item.reasoning.trim().slice(0, 500) : "",
  };
}

export function buildBlindVerificationPrompt(examName, questions) {
  const sanitized = (Array.isArray(questions) ? questions : []).map((question, question_index) => ({
    question_index,
    subject: question.subject,
    topic: question.topic,
    question_hi: question.question_hi,
    question_en: question.question_en,
    options: question.options,
    difficulty: question.difficulty,
    option_explanations_hi: question.option_explanations_hi,
    option_explanations_en: question.option_explanations_en,
    solution_steps_hi: question.solution_steps_hi,
    solution_steps_en: question.solution_steps_en,
    shortcut_hi: question.shortcut_hi,
    shortcut_en: question.shortcut_en,
    vedic_trick_hi: question.vedic_trick_hi,
    vedic_trick_en: question.vedic_trick_en,
    exam_tip_hi: question.exam_tip_hi,
    exam_tip_en: question.exam_tip_en,
  }));
  return [
    "You are the blind second-pass answer verifier for a competitive-exam question bank.",
    "Solve each question yourself. The input intentionally contains NO answer_index and NO generic explanation. For EVERY subject, independently verify all four Hindi and English option explanations, including why the correct choice is right and why every distractor is wrong. For maths, additionally verify every worked solution, shortcut, Vedic Maths claim (if present), and exam tip.",
    "Return JSON only: {\"reviews\":[{\"question_index\":0,\"solved_answer_index\":0,\"confidence\":0,\"translation_agrees\":true,\"ambiguous\":false,\"stable_fact\":true,\"option_explanations_verified\":true,\"math_solution_verified\":true,\"reasoning\":\"short reason\"}]}",
    "Use a zero-based option index. Confidence must be an integer from 0 to 100.",
    "translation_agrees means Hindi and English ask the same thing and all options correspond.",
    "ambiguous must be true if more than one option could reasonably be correct or wording is underspecified.",
    "stable_fact must be false for current affairs, changing office holders, live statistics, prices, dates, or claims requiring a current source. option_explanations_verified must be true only after independently checking all four options in both languages; otherwise false.",
    "Do not guess. If uncertain, use confidence below 95. Return exactly one review per input question, preserving question_index.",
    "Exam: " + String(examName || "Indian competitive examination"),
    "Questions: " + JSON.stringify(sanitized),
  ].join("\n");
}
