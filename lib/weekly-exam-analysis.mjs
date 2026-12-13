export function normalizeQuestionText(value) {
  return String(value || "")
    .normalize("NFKC")
    .toLocaleLowerCase("en")
    .replace(/[\u200B-\u200D\uFEFF]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

const TEXT_LIMITS = {
  subject: 100,
  topic: 140,
  question_hi: 1200,
  question_en: 1200,
  explanation_hi: 1800,
  explanation_en: 1800,
};
const MATH_TEXT_LIMITS = {
  solution_steps_hi: 5000, solution_steps_en: 5000,
  shortcut_hi: 1800, shortcut_en: 1800,
  vedic_trick_hi: 1800, vedic_trick_en: 1800,
  exam_tip_hi: 1000, exam_tip_en: 1000,
};

export function isMathematicsQuestion(question) {
  return /math|गणित|अंकगणित|quantitative aptitude|numerical ability|arithmetic|percentage|profit.?loss|ratio|average|time.?work|simple.?interest|compound.?interest|number system|simplification|mixture|partnership|speed.?distance|mensuration|algebra|geometry|प्रतिशत|लाभ.?हानि|लाभ और हानि|अनुपात|औसत|समय.?कार्य|कार्य.?समय|साधारण ब्याज|चक्रवृद्धि ब्याज|संख्या.?पद्धति|सरलीकरण|मिश्रण|साझेदारी|चाल.?दूरी|दूरी.?समय|क्षेत्रमिति|बीजगणित|ज्यामिति|संख्या.?श्रृंखला|अंक.?गणित|गणितीय|संख्या.?पैटर्न|गणितीय संक्रियाएँ/i.test(
    [question?.subject, question?.topic].filter(Boolean).join(" ")
  );
}

function hasFourExplanations(value) {
  return Array.isArray(value) && value.length === 4
    && value.every((item) => isSafeText(item, 900));
}

function isSafeText(value, maxLength) {
  return typeof value === "string"
    && value.trim().length > 0
    && value.trim().length <= maxLength
    && !/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/u.test(value);
}

export function validateGeneratedQuestion(question) {
  if (!question || typeof question !== "object" || Array.isArray(question)) return false;

  for (const [field, maxLength] of Object.entries(TEXT_LIMITS)) {
    if (!isSafeText(question[field], maxLength)) return false;
  }

  if (!Array.isArray(question.options) || question.options.length !== 4) return false;
  if (question.options.some((value) => !isSafeText(value, 300))) return false;
  const normalizedOptions = question.options.map(normalizeQuestionText);
  if (normalizedOptions.some((value) => !value) || new Set(normalizedOptions).size !== 4) return false;
  if (!Number.isInteger(question.answer_index) || question.answer_index < 0 || question.answer_index > 3) return false;
  if (!["easy", "medium", "hard"].includes(question.difficulty)) return false;

  // All subjects require a reason for every option; Maths has additional solution fields.
  if (!hasFourExplanations(question.option_explanations_hi)
    || !hasFourExplanations(question.option_explanations_en)) return false;

  if (isMathematicsQuestion(question)) {
    for (const field of ["solution_steps_hi", "solution_steps_en", "shortcut_hi", "shortcut_en", "exam_tip_hi", "exam_tip_en"]) {
      if (!isSafeText(question[field], MATH_TEXT_LIMITS[field])) return false;
    }
    // Vedic Maths is optional when no valid sutra-based shortcut applies.
    for (const field of ["vedic_trick_hi", "vedic_trick_en"]) {
      if (question[field] != null && (typeof question[field] !== "string" || question[field].length > MATH_TEXT_LIMITS[field])) return false;
    }
  }

  // This is structural validation only; factual correctness still needs human review.
  if (/<\/?(?:script|iframe|object|embed)\b/i.test([
    question.subject, question.topic, question.question_hi, question.question_en,
    ...question.options, question.explanation_hi, question.explanation_en,
    ...(Array.isArray(question.option_explanations_hi) ? question.option_explanations_hi : []),
    ...(Array.isArray(question.option_explanations_en) ? question.option_explanations_en : []),
    question.solution_steps_hi, question.solution_steps_en, question.shortcut_hi, question.shortcut_en,
    question.vedic_trick_hi, question.vedic_trick_en, question.exam_tip_hi, question.exam_tip_en
  ].join(" "))) return false;

  return true;
}

export function dedupeGeneratedQuestions(candidates, existingEnglish = [], existingHindi = []) {
  const seenEnglish = new Set(existingEnglish.map(normalizeQuestionText).filter(Boolean));
  const seenHindi = new Set(existingHindi.map(normalizeQuestionText).filter(Boolean));
  const result = [];
  for (const question of candidates || []) {
    if (!validateGeneratedQuestion(question)) continue;
    const en = normalizeQuestionText(question.question_en);
    const hi = normalizeQuestionText(question.question_hi);
    if (!en || !hi || seenEnglish.has(en) || seenHindi.has(hi)) continue;
    seenEnglish.add(en);
    seenHindi.add(hi);
    result.push(question);
  }
  return result;
}

export function buildExamAnalysisSummary({ examName, existingQuestions, generatedQuestions, patternAnalysis }) {
  const topics = new Map();
  const difficulties = { easy: 0, medium: 0, hard: 0 };
  for (const question of [...(existingQuestions || []), ...(generatedQuestions || [])]) {
    const subject = question.subject || "Unclassified";
    const topic = question.topic || "Unclassified";
    const key = subject + " — " + topic;
    topics.set(key, (topics.get(key) || 0) + 1);
    if (Object.hasOwn(difficulties, question.difficulty)) difficulties[question.difficulty] += 1;
  }
  return {
    exam_name: examName,
    analyzed_question_count: (existingQuestions || []).length,
    generated_question_count: (generatedQuestions || []).length,
    topic_breakdown: Object.fromEntries([...topics.entries()].sort((a, b) => b[1] - a[1])),
    difficulty_breakdown: difficulties,
    pattern_analysis: String(patternAnalysis || "").slice(0, 12000),
  };
}


/**
 * Bound the amount of stored question/source text sent to the free-tier model.
 * Keep aggregate counts intact while sampling only a small, representative set.
 */
export function buildWeeklyEvidence(context, {
  maxTopics = 25,
  maxHistoricalQuestions = 12,
  maxSources = 12,
  maxTextLength = 260,
} = {}) {
  const trim = (value, limit = maxTextLength) => String(value || "").trim().slice(0, limit);
  const topicCounts = Object.entries(context?.topicCounts || {})
    .sort((a, b) => Number(b[1]) - Number(a[1]))
    .slice(0, maxTopics)
    .map(([topic, count]) => ({ topic: trim(topic, 140), count: Number(count) || 0 }));

  const historical = Array.isArray(context?.historicalEvidence) ? context.historicalEvidence : [];
  const sources = Array.isArray(context?.sources) ? context.sources : [];

  return {
    active_question_count: Array.isArray(context?.active) ? context.active.length : 0,
    topic_counts: topicCounts,
    difficulty_counts: context?.difficultyCounts || {},
    actual_pyq_or_official_question_count: historical.length,
    actual_past_question_sample: historical.slice(0, maxHistoricalQuestions).map((q) => ({
      subject: trim(q.subject, 80),
      topic: trim(q.topic, 100),
      question_hi: trim(q.question_hi),
      question_en: trim(q.question_en),
      options: Array.isArray(q.options) ? q.options.slice(0, 4).map((option) => trim(option, 100)) : [],
      answer_index: Number.isInteger(q.answer_index) ? q.answer_index : null,
      source_type: trim(q.source_type, 30),
      source_name: trim(q.source_name, 100),
      source_url: trim(q.source_url, 220),
    })),
    official_source_references: sources.slice(0, maxSources).map((source) => ({
      board: trim(source.board, 60),
      name: trim(source.name, 100),
      url: trim(source.url, 220),
    })),
  };
}


export const WEEKLY_REVIEW_BATCH_SIZE = 5;

/** Take a bounded batch from a persisted list without losing the remainder. */
export function takeWeeklyReviewBatch(pendingQuestions, batchSize = WEEKLY_REVIEW_BATCH_SIZE) {
  const queue = Array.isArray(pendingQuestions) ? pendingQuestions : [];
  const numericSize = Number(batchSize);
  const size = Number.isInteger(numericSize) && numericSize >= 1 && numericSize <= 10
    ? numericSize
    : WEEKLY_REVIEW_BATCH_SIZE;
  return { batch: queue.slice(0, size), remainder: queue.slice(size) };
}
