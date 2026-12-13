import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { buildWeeklyEvidence, dedupeGeneratedQuestions, isMathematicsQuestion, normalizeQuestionText, takeWeeklyReviewBatch, validateGeneratedQuestion } from "../../../../lib/weekly-exam-analysis.mjs";
import { classifyWorkerFailure, resetWorkerRetryCount, MAX_TRANSIENT_PROVIDER_RETRIES } from "../../../../lib/background-task-retry.mjs";
import { callAiJson, getAiConfig, missingAiKeyMessage } from "../../../../lib/ai-provider.mjs";
import { buildBlindVerificationPrompt, evaluateQuestionQuality, evaluateOptionExplanationBackfill, getBackfillQuestionId, getBackfillQuestionItems, QUESTION_QUALITY_GATE_VERSION } from "../../../../lib/question-quality-gate.mjs";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

function authorized(request) {
  const secret = process.env.CRON_SECRET;
  return Boolean(secret && request.headers.get("authorization") === `Bearer ${secret}`);
}

function dbClient() {
  const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  return url && key ? createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } }) : null;
}

// Free-first provider selection lives in lib/ai-provider.mjs (Gemini free tier, OpenAI only if chosen).
// The configuration carries this run's time budget so model calls can use what is left of maxDuration.
function aiForThisRun() {
  const ai = getAiConfig();
  return ai ? { ...ai, deadlineAt: Date.now() + (maxDuration - 8) * 1000 } : null;
}

function callModel(ai, prompt, maxOutputTokens = 16000) {
  return callAiJson(ai, prompt, maxOutputTokens);
}

async function generateCandidates(task, db) {
  const ai = aiForThisRun();
  if (!ai) return { blocked: true, reason: missingAiKeyMessage() + " No AI-generated question was created." };
  const { data: exams, error } = await db.from("exams").select("id,name,description").eq("is_active", true).order("name").limit(8);
  if (error) throw error;
  const prompt = `Create 5 high-quality Indian competitive-exam practice MCQs for ExamPrep. Every subject must explain all four options in Hindi and English. Maths also needs step-by-step solution, shortcut and exam tip, with Vedic Maths only if applicable. Return JSON only: {"questions":[{"subject":"...","topic":"...","question_hi":"...","question_en":"...","options":["...","...","...","..."],"answer_index":0,"explanation_hi":"...","explanation_en":"...","option_explanations_hi":["why A","why B","why C","why D"],"option_explanations_en":["why A","why B","why C","why D"],"difficulty":"easy|medium|hard"}]}. Do not label questions PYQ or official. Exams: ${JSON.stringify(exams)}. Task: ${JSON.stringify(task.payload)}.`;
  const parsed = await callModel(ai, prompt, 5000);
  const valid = (Array.isArray(parsed.questions) ? parsed.questions : []).filter(validateGeneratedQuestion);
  return { blocked: false, candidates: valid, generated: valid.length, note: "Legacy small-batch candidates." };
}

async function loadWeeklyContext(db, examId) {
  const [{ data: exam, error: examError }, { data: allQuestions, error: questionsError }, { data: officialSources, error: sourcesError }] = await Promise.all([
    db.from("exams").select("id,name,slug,description,total_questions,duration_minutes,marks_per_question,negative_marks").eq("id", examId).single(),
    db.from("question_bank").select("id,subject,topic,question_hi,question_en,options,answer_index,explanation_hi,explanation_en,difficulty,source_type,source_name,source_url,active,verified").eq("exam_id", examId).order("created_at", { ascending: false }).limit(500),
    db.from("exam_sources").select("board,name,url,active").eq("active", true).limit(50)
  ]);
  const error = examError || questionsError || sourcesError;
  if (error) throw error;
  const existing = allQuestions || [];
  const active = existing.filter((q) => q.active);
  const historicalEvidence = existing.filter((q) => ["pyq", "official"].includes(q.source_type)).slice(0, 80);
  const topicCounts = {};
  const difficultyCounts = { easy: 0, medium: 0, hard: 0 };
  for (const q of active) {
    const topicKey = `${q.subject || "Unclassified"} — ${q.topic || "Unclassified"}`;
    topicCounts[topicKey] = (topicCounts[topicKey] || 0) + 1;
    if (Object.hasOwn(difficultyCounts, q.difficulty)) difficultyCounts[q.difficulty] += 1;
  }
  return {
    exam, existing, active, historicalEvidence, topicCounts, difficultyCounts,
    sources: (officialSources || []).map(({ board, name, url }) => ({ board, name, url })).slice(0, 25)
  };
}


async function generateWeeklyDraft(ai, task, context, previousDraft = [], includeAnalysis = true) {
  const target = Math.max(50, Math.min(100, Number(task.payload?.target_new_questions) || 50));
  const need = target - previousDraft.length;
  const batchSize = 5;
  const requested = Math.min(batchSize, Math.max(need, 1));
  const questionSchema = { subject: "...", topic: "...", question_hi: "...", question_en: "...", options: ["...", "...", "...", "..."], answer_index: 0, explanation_hi: "...", explanation_en: "...", option_explanations_hi: ["...", "...", "...", "..."], option_explanations_en: ["...", "...", "...", "..."], solution_steps_hi: "...", solution_steps_en: "...", shortcut_hi: "...", shortcut_en: "...", vedic_trick_hi: "... or empty when not applicable", vedic_trick_en: "... or empty when not applicable", exam_tip_hi: "...", exam_tip_en: "...", difficulty: "easy|medium|hard" };
  const responseShape = includeAnalysis
    ? { analysis: { trend_summary: "...", subjects: [{ name: "...", weight_estimate: "...", evidence: "..." }], topic_breakdown: [{ subject: "...", topic: "...", priority: "high|medium|low", reason: "..." }], difficulty_breakdown: { easy: "...", medium: "...", hard: "..." }, confidence_notes: "...", source_evidence: [{ title: "...", url: "...", source_type: "official_syllabus|official_paper|other", what_it_supports: "..." }] }, questions: [questionSchema] }
    : { questions: [questionSchema] };
  const evidenceLine = includeAnalysis
    ? "Analyze the supplied evidence and include a concise pattern analysis. Evidence: " + JSON.stringify(buildWeeklyEvidence(context))
    : "Use the already saved analysis and same exam evidence; do not return another analysis object.";
  const previousLine = JSON.stringify(previousDraft.slice(-15).map((q) => ({
    question_hi: String(q.question_hi || "").slice(0, 140),
    question_en: String(q.question_en || "").slice(0, 140),
    subject: q.subject,
    topic: q.topic
  })));
  const prompt = [
    "You are ExamPrep's exam-pattern analyst and question writer. Create NEW bilingual practice MCQs.",
    "Return valid JSON only with shape " + JSON.stringify(responseShape) + ".",
    "Target exam: " + JSON.stringify(context.exam) + ".",
    "Request only " + requested + " NEW questions in this resumable batch. Do not generate the full " + target + "-question target in one request.",
    evidenceLine,
    "Previously generated questions from this task (do not duplicate): " + previousLine,
    "Do not claim to browse websites. Treat source URLs as metadata, not proof that their contents were inspected. Do not invent citations, paper contents, exact frequencies, official status, or guarantees. When authentic past-paper content is absent, say frequency estimates are weak. All generated questions are curated practice, not PYQs. Check each answer and explanation. Every question in EVERY subject needs four distinct options, a 0-based answer_index, Hindi/English versions, and separate explanations for ALL FOUR options in both languages in original option order: why the correct option is correct and why each of the other three is incorrect. Never leave a choice unexplained or use generic filler. For Mathematics/Maths/गणित/Quantitative Aptitude questions, additionally give a logically ordered step-by-step solution in both languages, one fast exam shortcut in both languages, and an exam tip in both languages. Add a Vedic Maths sutra/trick only when it genuinely applies; otherwise return empty strings. Check arithmetic independently and never invent a shortcut. Avoid questions already present in the bank and vary difficulty."
  ].join("\n");
  const parsed = await callModel(ai, prompt, includeAnalysis ? 7000 : 5000);
  if (includeAnalysis && (!parsed.analysis || typeof parsed.analysis.trend_summary !== "string" || !Array.isArray(parsed.analysis.topic_breakdown))) {
    throw new Error("Weekly exam-pattern analysis failed schema validation.");
  }
  const questions = Array.isArray(parsed.questions) ? parsed.questions.filter(validateGeneratedQuestion) : [];
  return { analysis: parsed.analysis || null, questions };
}

async function stageWeeklyExamQuestions(task, db, context, analysis, pool) {
  const records = pool.map((q) => ({
    exam_id: context.exam.id,
    subject: q.subject.trim(),
    topic: q.topic.trim(),
    question_hi: q.question_hi.trim(),
    question_en: q.question_en.trim(),
    options: q.options.map((option) => option.trim()),
    answer_index: q.answer_index,
    explanation_hi: q.explanation_hi.trim(),
    explanation_en: q.explanation_en.trim(),
    option_explanations_hi: Array.isArray(q.option_explanations_hi) ? q.option_explanations_hi.map((value) => String(value).trim()) : [],
    option_explanations_en: Array.isArray(q.option_explanations_en) ? q.option_explanations_en.map((value) => String(value).trim()) : [],
    solution_steps_hi: q.solution_steps_hi || null,
    solution_steps_en: q.solution_steps_en || null,
    shortcut_hi: q.shortcut_hi || null,
    shortcut_en: q.shortcut_en || null,
    vedic_trick_hi: q.vedic_trick_hi || null,
    vedic_trick_en: q.vedic_trick_en || null,
    exam_tip_hi: q.exam_tip_hi || null,
    exam_tip_en: q.exam_tip_en || null,
    difficulty: q.difficulty,
    source_type: "curated",
    source_year: new Date().getUTCFullYear(),
    frequency_score: 0.5,
    recency_score: 0.5,
    topic_score: 0.7,
    prediction_score: 0.5,
    verified: false,
    active: false,
    source_name: "ExamPrep AI quality gate | awaiting review decision",
    source_url: null,
    fingerprint: createHash("sha256").update(normalizeQuestionText(q.question_en)).digest("hex")
  }));
  const { data: inserted, error: insertError } = await db.from("question_bank")
    .upsert(records, { onConflict: "exam_id,fingerprint", ignoreDuplicates: true })
    .select("id,fingerprint");
  if (insertError) throw insertError;

  const byFingerprint = new Map(pool.map((question) => [
    createHash("sha256").update(normalizeQuestionText(question.question_en)).digest("hex"),
    question
  ]));
  const insertedRows = inserted || [];
  const auditRows = insertedRows.map((row) => {
    const question = byFingerprint.get(row.fingerprint);
    const quality = question?.quality_review || {};
    return {
      question_id: row.id,
      quality_score: Number.isInteger(quality.score) ? quality.score : 0,
      auto_publish_eligible: quality.auto_publish === true,
      reviewer_provider: String(quality.reviewer_provider || "unknown").slice(0, 40),
      reviewer_model: String(quality.reviewer_model || "unknown").slice(0, 120),
      gate_version: QUESTION_QUALITY_GATE_VERSION,
      checks: quality.checks && typeof quality.checks === "object" ? quality.checks : {},
      review_reason: Array.isArray(quality.failed_checks) && quality.failed_checks.length
        ? "Failed checks: " + quality.failed_checks.join(", ")
        : (quality.reasoning || "No blind-verification reasoning supplied.")
    };
  });

  // The audit row is written before activation. If audit storage fails, every question stays hidden.
  if (auditRows.length) {
    const { error: auditError } = await db.from("question_quality_reviews").insert(auditRows);
    if (auditError) throw auditError;
  }

  const autoIds = auditRows.filter((row) => row.auto_publish_eligible).map((row) => row.question_id);
  let publishedCount = 0;
  if (autoIds.length) {
    const { data: published, error: publishError } = await db.from("question_bank")
      .update({
        verified: true,
        active: true,
        source_name: "ExamPrep AI quality gate " + QUESTION_QUALITY_GATE_VERSION + " | blind-verified practice"
      })
      .in("id", autoIds)
      .eq("active", false)
      .eq("verified", false)
      .select("id");
    if (publishError) throw publishError;
    publishedCount = (published || []).length;
  }

  const subjects = [...new Set(insertedRows.map((row) => byFingerprint.get(row.fingerprint)?.subject).filter(Boolean))]
    .map((name) => ({ name }));
  const generatedTopics = {};
  const generatedDifficulties = { easy: 0, medium: 0, hard: 0 };
  for (const row of insertedRows) {
    const q = byFingerprint.get(row.fingerprint);
    if (!q) continue;
    const key = q.subject + " — " + (q.topic || "Unclassified");
    generatedTopics[key] = (generatedTopics[key] || 0) + 1;
    if (Object.hasOwn(generatedDifficulties, q.difficulty)) generatedDifficulties[q.difficulty] += 1;
  }
  const trendSummary = [
    analysis.trend_summary,
    "Confidence/evidence note: " + (analysis.confidence_notes || "No confidence note supplied."),
    "Registered source references (metadata only; not live-verified): " + JSON.stringify(analysis.source_evidence || []),
    "Actual stored PYQ/official evidence count: " + context.historicalEvidence.length + ". New questions are curated practice, not official past questions."
  ].join("\n\n");
  const { error: analysisError } = await db.from("exam_analysis").insert({
    exam_id: context.exam.id,
    source_year: new Date().getUTCFullYear(),
    question_count: context.active.length,
    subjects,
    topic_breakdown: analysis.topic_breakdown,
    difficulty_breakdown: { ...analysis.difficulty_breakdown, generated_batch: generatedDifficulties, generated_topic_counts: generatedTopics },
    trend_summary: trendSummary
  });

  const pendingCount = Math.max(0, insertedRows.length - publishedCount);
  return {
    deferred: false,
    blocked: false,
    exam: context.exam.name,
    exam_slug: context.exam.slug,
    analysis_saved: !analysisError,
    analysis_error: analysisError?.message || null,
    analysis_summary: analysis.trend_summary,
    confidence_notes: analysis.confidence_notes || "Not supplied",
    actual_past_paper_evidence_count: context.historicalEvidence.length,
    auto_published: publishedCount,
    awaiting_human_review: pendingCount,
    quality_gate_version: QUESTION_QUALITY_GATE_VERSION,
    note: "Only questions passing the blind answer check, 95+ confidence, bilingual/ambiguity checks, stable-fact check, and approved subject allowlist were auto-published. All others remain inactive and unverified. Curated practice is not PYQ."
  };
}

async function runExistingDraftQualityReview(task, db) {
  const ai = aiForThisRun();
  if (!ai) return { blocked: true, reason: missingAiKeyMessage() + " Existing draft questions were not changed." };

  const sourceName = typeof task.payload?.source_name === "string" ? task.payload.source_name.trim() : "";
  if (!sourceName || sourceName.length > 300) {
    return { blocked: true, reason: "A precise source_name is required to select the draft batch safely." };
  }

  let query = db.from("question_bank")
    .select("id,exam_id,subject,topic,question_hi,question_en,options,answer_index,explanation_hi,explanation_en,difficulty,source_type,source_name")
    .eq("source_name", sourceName)
    .eq("active", false)
    .eq("verified", false)
    .order("created_at", { ascending: true })
    .limit(500);
  const examIds = Array.isArray(task.payload?.exam_ids)
    ? task.payload.exam_ids.filter((id) => typeof id === "string" && /^[0-9a-f-]{36}$/i.test(id)).slice(0, 20)
    : [];
  if (examIds.length) query = query.in("exam_id", examIds);
  const { data: candidates, error: candidateError } = await query;
  if (candidateError) throw candidateError;
  if (!candidates?.length) {
    return {
      deferred: false,
      reviewed_total: Number(task.result?.reviewed_total || 0),
      auto_published_total: Number(task.result?.auto_published_total || 0),
      awaiting_human_review_total: Number(task.result?.awaiting_human_review_total || 0),
      remaining: 0,
      note: "No matching inactive draft questions remain."
    };
  }

  const candidateIds = candidates.map((question) => question.id);
  const { data: existingAudits, error: auditLookupError } = await db.from("question_quality_reviews")
    .select("question_id,auto_publish_eligible")
    .in("question_id", candidateIds);
  if (auditLookupError) throw auditLookupError;

  // Retry activation if an earlier worker run saved the audit but failed during the publish update.
  const eligibleIds = (existingAudits || []).filter((row) => row.auto_publish_eligible).map((row) => row.question_id);
  if (eligibleIds.length) {
    const { error: retryPublishError } = await db.from("question_bank")
      .update({
        active: true,
        verified: true,
        source_name: "ExamPrep AI quality gate " + QUESTION_QUALITY_GATE_VERSION + " | blind-verified practice"
      })
      .in("id", eligibleIds)
      .eq("active", false)
      .eq("verified", false);
    if (retryPublishError) throw retryPublishError;
  }

  const auditedIds = new Set((existingAudits || []).map((row) => row.question_id));
  const pending = candidates.filter((question) => !auditedIds.has(question.id));
  if (!pending.length) {
    return {
      deferred: false,
      reviewed_total: Number(task.result?.reviewed_total || 0),
      auto_published_total: Number(task.result?.auto_published_total || 0),
      awaiting_human_review_total: Number(task.result?.awaiting_human_review_total || 0),
      remaining: 0,
      note: "All matching drafts already have a quality decision; eligible rows were re-checked for activation."
    };
  }

  const batch = pending.slice(0, 5);
  const blindPrompt = buildBlindVerificationPrompt(
    task.payload?.exam_name || "ExamPrep practice",
    batch
  );
  const blindResult = await callModel(ai, blindPrompt, 5000);
  const blindReviews = Array.isArray(blindResult.reviews) ? blindResult.reviews : [];
  const evaluated = batch.map((question, index) => ({
    question,
    quality: {
      ...evaluateQuestionQuality(
        question,
        blindReviews.find((item) => Number(item?.question_index) === index) || null
      ),
      reviewer_provider: ai.provider,
      reviewer_model: ai.model
    }
  }));

  const auditRows = evaluated.map(({ question, quality }) => ({
    question_id: question.id,
    quality_score: quality.score,
    auto_publish_eligible: quality.auto_publish,
    reviewer_provider: String(quality.reviewer_provider || "unknown").slice(0, 40),
    reviewer_model: String(quality.reviewer_model || "unknown").slice(0, 120),
    gate_version: QUESTION_QUALITY_GATE_VERSION,
    checks: quality.checks,
    review_reason: quality.failed_checks.length
      ? "Failed checks: " + quality.failed_checks.join(", ")
      : quality.reasoning || "Blind second-pass answer matched."
  }));
  const { error: auditInsertError } = await db.from("question_quality_reviews").insert(auditRows);
  if (auditInsertError) throw auditInsertError;

  const publishIds = auditRows.filter((row) => row.auto_publish_eligible).map((row) => row.question_id);
  if (publishIds.length) {
    const { error: publishError } = await db.from("question_bank")
      .update({
        active: true,
        verified: true,
        source_name: "ExamPrep AI quality gate " + QUESTION_QUALITY_GATE_VERSION + " | blind-verified practice"
      })
      .in("id", publishIds)
      .eq("active", false)
      .eq("verified", false);
    if (publishError) throw publishError;
  }

  const autoCount = publishIds.length;
  const humanCount = batch.length - autoCount;
  const remaining = Math.max(0, pending.length - batch.length);
  return {
    deferred: remaining > 0,
    reviewed_total: Number(task.result?.reviewed_total || 0) + batch.length,
    auto_published_total: Number(task.result?.auto_published_total || 0) + autoCount,
    awaiting_human_review_total: Number(task.result?.awaiting_human_review_total || 0) + humanCount,
    batch_reviewed: batch.length,
    batch_auto_published: autoCount,
    batch_awaiting_human_review: humanCount,
    remaining,
    quality_gate_version: QUESTION_QUALITY_GATE_VERSION,
    note: "Existing draft batch checked with blind second-pass solving. High-confidence reasoning/math items may publish; all other items remain inactive for human review. Curated practice is not PYQ."
  };
}

async function runOptionExplanationBackfill(task, db) {
  const ai = aiForThisRun();
  if (!ai) return { blocked: true, reason: missingAiKeyMessage() + " Existing questions were not changed." };

  const previous = task.result || {};
  const retryIds = Array.isArray(task.payload?.retry_ids)
    ? task.payload.retry_ids.filter(id => typeof id === "string" && /^[0-9a-f-]{36}$/i.test(id)).slice(0, 5000)
    : [];
  const retryMode = retryIds.length > 0;
  const retryBatchIds = retryMode ? retryIds.slice(0, 5) : [];
  const retryIdsRemaining = retryMode ? retryIds.slice(retryBatchIds.length) : [];
  const lastId = typeof task.payload?.last_id === "string" && /^[0-9a-f-]{36}$/i.test(task.payload.last_id)
    ? task.payload.last_id : null;

  const selectIncompleteFields = "id,subject,topic,question_hi,question_en,options,answer_index,explanation_hi,explanation_en,difficulty,option_explanations_hi,option_explanations_en,solution_steps_hi,solution_steps_en,shortcut_hi,shortcut_en,vedic_trick_hi,vedic_trick_en,exam_tip_hi,exam_tip_en";
  const isIncomplete = (value) => !Array.isArray(value) || value.length < 4
    || value.slice(0, 4).some((entry) => typeof entry !== "string" || !entry.trim());
  const isIncompleteQuestion = (question) => {
    const optionExplanationsMissing = isIncomplete(question.option_explanations_hi)
      || isIncomplete(question.option_explanations_en);
    if (optionExplanationsMissing) return true;
    if (!isMathematicsQuestion(question)) return false;
    // Math questions already given option explanations by earlier batches still
    // need their worked solution, shortcut, exam tip, and bilingual Vedic fields.
    return ["solution_steps_hi", "solution_steps_en", "shortcut_hi", "shortcut_en",
      "vedic_trick_hi", "vedic_trick_en", "exam_tip_hi", "exam_tip_en"]
      .some(field => typeof question[field] !== "string"
        || (field !== "vedic_trick_hi" && field !== "vedic_trick_en" && !question[field].trim()));
  };

  let batch = [];
  let hasMore = false;
  let nextCursor = lastId;
  let resolvedRetryIds = [];

  if (retryMode) {
    const { data: retryRows, error } = await db.from("question_bank")
      .select(selectIncompleteFields)
      .in("id", retryBatchIds)
      .eq("active", true)
      .eq("verified", true);
    if (error) throw error;
    const byId = new Map((retryRows || []).map(question => [question.id, question]));
    const incompleteById = new Map((retryRows || []).filter(isIncompleteQuestion)
      .map(question => [question.id, question]));
    batch = retryBatchIds.map(id => incompleteById.get(id)).filter(Boolean);
    resolvedRetryIds = retryBatchIds.filter(id => !byId.has(id) || !incompleteById.has(id));
    hasMore = retryIdsRemaining.length > 0;
  } else {
    let query = db.from("question_bank")
      .select(selectIncompleteFields)
      .eq("active", true)
      .eq("verified", true)
      .order("id", { ascending: true })
      .limit(100);
    if (lastId) query = query.gt("id", lastId);
    const { data: scannedRows, error } = await query;
    if (error) throw error;
    const scanned = scannedRows || [];
    const incompleteRows = scanned.filter(isIncompleteQuestion);
    batch = incompleteRows.slice(0, 5);
    hasMore = batch.length === 5 || scanned.length === 100;
    nextCursor = batch.length === 5
      ? batch[4].id
      : (scanned.length ? scanned[scanned.length - 1].id : lastId);
  }

  if (!batch.length) {
    const previousIds = Array.isArray(previous.awaiting_manual_review_ids)
      ? previous.awaiting_manual_review_ids : [];
    const shouldStartRetry = !retryMode && !hasMore && previousIds.length > 0;
    const nextRetryIds = retryMode ? retryIdsRemaining : (shouldStartRetry ? previousIds : []);
    const resolvedIds = new Set(resolvedRetryIds);
    const remainingHeldIds = previousIds.filter(id => !resolvedIds.has(id));
    const previousDetails = Array.isArray(previous.awaiting_manual_review_details)
      ? previous.awaiting_manual_review_details.filter(item => !resolvedIds.has(item.question_id)) : [];
    return {
      deferred: retryMode ? retryIdsRemaining.length > 0 : (hasMore || shouldStartRetry),
      ...(hasMore && !retryMode ? { last_id: nextCursor } : {}),
      ...(retryMode || shouldStartRetry ? { retry_ids: nextRetryIds } : {}),
      scan_complete: retryMode || !hasMore,
      reviewed_total: Number(previous.reviewed_total || 0),
      updated_total: Number(previous.updated_total || 0),
      awaiting_manual_review_total: remainingHeldIds.length,
      awaiting_manual_review_ids: remainingHeldIds,
      awaiting_manual_review_details: previousDetails,
      remaining: retryMode
        ? retryIdsRemaining.length
        : hasMore ? "scanning remaining active verified rows" : 0,
      note: retryMode
        ? "Retry batch contained no incomplete rows; already-complete or unavailable IDs were removed from the retry queue."
        : shouldStartRetry
          ? "Initial scan is complete. Starting one controlled retry pass for previously held questions."
          : hasMore
            ? "This scan contained no incomplete rows; the worker will continue from the last scanned ID."
            : "No more active verified questions with missing or incomplete option explanations were found."
    };
  }

  const draftPrompt = [
    "You are writing answer explanations for an existing verified Indian competitive-exam question.",
    "Return JSON only as {\"items\":[{\"question_id\":\"exact input UUID\",\"option_explanations_hi\":[\"A\",\"B\",\"C\",\"D\"],\"option_explanations_en\":[\"A\",\"B\",\"C\",\"D\"],\"solution_steps_hi\":\"Math only\",\"solution_steps_en\":\"Math only\",\"shortcut_hi\":\"Math only\",\"shortcut_en\":\"Math only\",\"vedic_trick_hi\":\"Math only or empty\",\"vedic_trick_en\":\"Math only or empty\",\"exam_tip_hi\":\"Math only\",\"exam_tip_en\":\"Math only\"}]}. For non-math questions, omit the math fields. Do not use a different top-level array name.",
    "For each input, set question_id to the exact supplied question_id value. Never omit, alter, or substitute this ID. Return exactly one item for each input.",
    "For Mathematics questions only, also return solution_steps_hi and solution_steps_en with clear worked steps, shortcut_hi and shortcut_en with a valid fast method, and exam_tip_hi and exam_tip_en. Include vedic_trick_hi and vedic_trick_en only when a mathematically valid Vedic Maths technique genuinely applies; otherwise return both as empty strings. Never invent or force a Vedic technique.",
    "Explain every option in original option order. For the correct option, explain why it is correct; for each of the other three, explain specifically why it is incorrect. Do not use generic filler. Use only the question, choices, supplied answer key and existing explanation. If the answer key or question is ambiguous, still provide a careful draft but do not claim certainty; a separate blind reviewer will decide whether it can be saved.",
    "Do not change the answer key, question text, options, score, or active/verified status.",
    "Questions: " + JSON.stringify(batch.map(question => ({ question_id: question.id, subject: question.subject, topic: question.topic, question_hi: question.question_hi, question_en: question.question_en, options: question.options, answer_index: question.answer_index, explanation_hi: question.explanation_hi, explanation_en: question.explanation_en, solution_steps_hi: question.solution_steps_hi, solution_steps_en: question.solution_steps_en, shortcut_hi: question.shortcut_hi, shortcut_en: question.shortcut_en, vedic_trick_hi: question.vedic_trick_hi, vedic_trick_en: question.vedic_trick_en, exam_tip_hi: question.exam_tip_hi, exam_tip_en: question.exam_tip_en })))
  ].join("\n");
  const generated = await callModel(ai, draftPrompt, 6500);
  const generatedShape = getBackfillQuestionItems(generated);
  const generatedItems = generatedShape.items;
  const generatedById = new Map(generatedItems
    .map(item => [getBackfillQuestionId(item), item])
    .filter(([id]) => Boolean(id)));
  const drafts = batch.map(question => {
    const item = generatedById.get(question.id);
    const mathQuestion = isMathematicsQuestion(question);
    const mathFieldsValid = !mathQuestion || (
      ["solution_steps_hi", "solution_steps_en", "shortcut_hi", "shortcut_en", "exam_tip_hi", "exam_tip_en"]
        .every(field => typeof item?.[field] === "string" && item[field].trim() && item[field].length <= 2400)
      && (Boolean(typeof item?.vedic_trick_hi === "string" && item.vedic_trick_hi.trim())
        === Boolean(typeof item?.vedic_trick_en === "string" && item.vedic_trick_en.trim()))
      && (typeof item?.vedic_trick_hi === "string")
      && (typeof item?.vedic_trick_en === "string")
    );
    if (!Array.isArray(question.options) || question.options.length !== 4
      || !Number.isInteger(question.answer_index) || question.answer_index < 0 || question.answer_index > 3
      || !item || !Array.isArray(item.option_explanations_hi) || item.option_explanations_hi.length !== 4
      || !Array.isArray(item.option_explanations_en) || item.option_explanations_en.length !== 4
      || ![...item.option_explanations_hi, ...item.option_explanations_en].every(value =>
        typeof value === "string" && value.trim() && value.length <= 900
      )
      || !mathFieldsValid) return null;
    const draft = { ...question, option_explanations_hi: item.option_explanations_hi, option_explanations_en: item.option_explanations_en };
    if (mathQuestion) {
      for (const field of ["solution_steps_hi", "solution_steps_en", "shortcut_hi", "shortcut_en", "vedic_trick_hi", "vedic_trick_en", "exam_tip_hi", "exam_tip_en"]) {
        draft[field] = item[field].trim();
      }
    }
    return draft;
  });
  const validDrafts = drafts.filter(Boolean);
  let reviews = [];
  if (validDrafts.length) {
    const blind = await callModel(ai, buildBlindVerificationPrompt("ExamPre existing question bank", validDrafts), 5000);
    reviews = Array.isArray(blind.reviews) ? blind.reviews : [];
  }

  const evaluations = validDrafts.map((question, index) => {
    const review = reviews.find(item => Number(item?.question_index) === index) || null;
    return {
      question,
      quality: evaluateOptionExplanationBackfill(question, question, review)
    };
  });
  const verified = evaluations.filter(item => item.quality.passed).map(item => item.question);
  const verifiedIds = new Set(verified.map(question => question.id));
  const resolvedIds = new Set([...resolvedRetryIds, ...verifiedIds]);

  for (const question of verified) {
    const updateValues = {
      option_explanations_hi: question.option_explanations_hi.map(value => value.trim()),
      option_explanations_en: question.option_explanations_en.map(value => value.trim())
    };
    if (isMathematicsQuestion(question)) {
      for (const field of ["solution_steps_hi", "solution_steps_en", "shortcut_hi", "shortcut_en", "vedic_trick_hi", "vedic_trick_en", "exam_tip_hi", "exam_tip_en"]) {
        updateValues[field] = question[field].trim();
      }
    }
    const { error: updateError } = await db.from("question_bank")
      .update(updateValues)
      .eq("id", question.id).eq("active", true).eq("verified", true);
    if (updateError) throw updateError;
  }

  const failedIds = batch.filter(question => !verifiedIds.has(question.id)).map(question => question.id);
  const previousIds = Array.isArray(previous.awaiting_manual_review_ids)
    ? previous.awaiting_manual_review_ids : [];
  const allFailed = [...new Set([...previousIds.filter(id => !resolvedIds.has(id)), ...failedIds])];
  const batchDiagnostics = batch.map(question => {
    const evaluation = evaluations.find(item => item.question.id === question.id);
    const hasDraft = validDrafts.some(item => item.id === question.id);
    const failedChecks = evaluation?.quality.failed_checks
      || [hasDraft ? "blind_review_missing_or_invalid" : "draft_missing_or_question_id_mismatch"];
    return {
      question_id: question.id,
      passed: Boolean(evaluation?.quality.passed),
      failed_checks: failedChecks,
      reviewer_confidence: evaluation?.quality.reviewer_confidence || 0,
      reviewer_reasoning: evaluation?.quality.reasoning || "",
      generation_array_key: generatedShape.key,
      generated_item_count: generatedItems.length,
      generated_item_keys: Object.keys(generatedItems[0] || {}).slice(0, 12),
      matched_question_id_count: generatedById.size
    };
  });
  const previousDetails = Array.isArray(previous.awaiting_manual_review_details)
    ? previous.awaiting_manual_review_details.filter(item => !resolvedIds.has(item.question_id)) : [];
  const heldDetails = [...previousDetails, ...batchDiagnostics.filter(item => !item.passed)];
  const uniqueHeldDetails = [...new Map(heldDetails.map(item => [item.question_id, item])).values()].slice(-5000);

  const shouldStartRetry = !retryMode && !hasMore && allFailed.length > 0;
  const nextRetryIds = retryMode ? retryIdsRemaining : (shouldStartRetry ? allFailed : undefined);
  const deferred = retryMode ? retryIdsRemaining.length > 0 : (hasMore || shouldStartRetry);
  return {
    deferred,
    ...(!retryMode && hasMore ? { last_id: nextCursor } : {}),
    ...(retryMode || shouldStartRetry ? { retry_ids: nextRetryIds } : {}),
    scan_complete: retryMode || !hasMore,
    reviewed_total: Number(previous.reviewed_total || 0) + batch.length,
    updated_total: Number(previous.updated_total || 0) + verified.length,
    awaiting_manual_review_total: allFailed.length,
    awaiting_manual_review_ids: allFailed.slice(0, 5000),
    awaiting_manual_review_details: uniqueHeldDetails,
    batch_reviewed: batch.length,
    batch_updated: verified.length,
    batch_held_for_manual_review: failedIds.length,
    batch_diagnostics: batchDiagnostics,
    remaining: retryMode ? retryIdsRemaining.length : (hasMore ? "more rows may remain" : 0),
    quality_gate_version: QUESTION_QUALITY_GATE_VERSION + "-backfill",
    note: retryMode
      ? "Previously held questions received one controlled retry. Questions passing independent checks were updated; unresolved items remain in the manual-review list."
      : "Only rows whose explanations passed independent answer, translation, ambiguity, stability, and option-level verification were updated. The task result preserves per-question failed checks for manual follow-up. Existing answer keys, question content, scoring, and active/verified flags were not changed."
  };
}

async function runWeeklyExamAnalysis(task, db) {
  const ai = aiForThisRun();
  if (!ai) return { blocked: true, reason: missingAiKeyMessage() + " Weekly analysis and question generation did not run." };
  const examId = task.payload?.exam_id;
  if (!examId) throw new Error("Weekly task is missing exam_id.");
  const target = Math.max(50, Math.min(100, Number(task.payload?.target_new_questions) || 50));
  const context = await loadWeeklyContext(db, examId);
  const previousResult = task.result && typeof task.result === "object" ? task.result : {};
  const phase = previousResult.phase || "start";
  const existingEnglish = context.existing.map((q) => q.question_en);
  const existingHindi = context.existing.map((q) => q.question_hi);
  const reviewedDraft = Array.isArray(previousResult.draft_questions) ? previousResult.draft_questions : [];
  const savedAnalysis = previousResult.analysis || null;

  if (phase === "start") {
    const draft = await generateWeeklyDraft(ai, task, context, [], true);
    const unique = dedupeGeneratedQuestions(draft.questions, existingEnglish, existingHindi);
    if (!unique.length) {
      return {
        deferred: true, phase: "needs_more", exam_id: examId, exam_name: context.exam.name,
        target_new_questions: target, analysis: draft.analysis, draft_questions: [],
        empty_generation_batches: 1,
        actual_past_paper_evidence_count: context.historicalEvidence.length,
        note: "The model returned no valid unique questions in this batch. The next worker run will try a fresh batch."
      };
    }
    return {
      deferred: true, phase: "review_batch", exam_id: examId, exam_name: context.exam.name,
      target_new_questions: target, analysis: draft.analysis, draft_questions: [],
      pending_review_questions: unique,
      empty_generation_batches: 0,
      actual_past_paper_evidence_count: context.historicalEvidence.length,
      note: "Saved " + unique.length + " candidate questions. The next worker run will independently review only this small batch. Nothing is published automatically."
    };
  }

  if (phase === "generated") {
    const legacyPending = Array.isArray(previousResult.pending_review_questions)
      ? previousResult.pending_review_questions
      : (Array.isArray(previousResult.draft_questions) ? previousResult.draft_questions : []);
    if (!legacyPending.length) {
      return {
        deferred: true, phase: "needs_more", exam_id: examId, exam_name: context.exam.name,
        target_new_questions: target, analysis: savedAnalysis, draft_questions: reviewedDraft,
        empty_generation_batches: 0,
        actual_past_paper_evidence_count: context.historicalEvidence.length,
        note: "The legacy draft had no remaining review candidates. Continuing with a fresh gap-filling batch."
      };
    }
    return {
      deferred: true, phase: "review_batch", exam_id: examId, exam_name: context.exam.name,
      target_new_questions: target, analysis: savedAnalysis,
      draft_questions: reviewedDraft,
      pending_review_questions: legacyPending,
      empty_generation_batches: 0,
      actual_past_paper_evidence_count: context.historicalEvidence.length,
      note: "Migrated a legacy draft of " + legacyPending.length + " candidates into the resumable review queue."
    };
  }

  if (phase === "review_batch") {
    const pending = Array.isArray(previousResult.pending_review_questions) ? previousResult.pending_review_questions : [];
    const { batch, remainder } = takeWeeklyReviewBatch(pending);
    if (!batch.length) {
      const pool = reviewedDraft.slice(0, target);
      if (pool.length >= target) return stageWeeklyExamQuestions(task, db, context, savedAnalysis, pool);
      return {
        deferred: true, phase: "needs_more", exam_id: examId, exam_name: context.exam.name,
        target_new_questions: target, analysis: savedAnalysis, draft_questions: pool,
        empty_generation_batches: 0,
        actual_past_paper_evidence_count: context.historicalEvidence.length,
        note: "Reviewed " + pool.length + "/" + target + " unique questions. The next worker run will generate a small gap-filling batch."
      };
    }

    const reviewPrompt = [
      "Independently review this batch of " + batch.length + " bilingual competitive-exam practice questions for factual correctness, correct answer index, ambiguity, translation agreement, and explanation accuracy. For maths, verify all four option explanations, each calculation step, the shortcut, and any Vedic Maths sutra; correct any mismatch.",
      "Fix errors without adding or removing questions. Preserve all four option explanations and deep-solution fields. Return JSON only: {\"questions\":[same question schema]}.",
      "Do not label any question official or PYQ. If a fact is uncertain, replace that question with a reliable syllabus-level question.",
      "Exam: " + context.exam.name + ". Candidates: " + JSON.stringify(batch)
    ].join("\n");
    const reviewed = await callModel(ai, reviewPrompt, 6000);
    const reviewedQuestions = Array.isArray(reviewed.questions) ? reviewed.questions.filter(validateGeneratedQuestion) : [];
    const uniqueBatch = dedupeGeneratedQuestions(
      reviewedQuestions,
      existingEnglish.concat(reviewedDraft.map((q) => q.question_en)),
      existingHindi.concat(reviewedDraft.map((q) => q.question_hi))
    );

    // Second pass is blind: the verifier receives no answer_index or explanation.
    // Missing/malformed review records are retained as human-review candidates, never auto-published.
    const blindPrompt = buildBlindVerificationPrompt(context.exam.name, uniqueBatch);
    const blindResult = await callModel(ai, blindPrompt, 5000);
    const blindReviews = Array.isArray(blindResult.reviews) ? blindResult.reviews : [];
    const qualityTaggedBatch = uniqueBatch.map((question, index) => {
      const blind = blindReviews.find((item) => Number(item?.question_index) === index) || null;
      return {
        ...question,
        quality_review: {
          ...evaluateQuestionQuality(question, blind),
          reviewer_provider: ai.provider,
          reviewer_model: ai.model
        }
      };
    });
    const pool = dedupeGeneratedQuestions(reviewedDraft.concat(qualityTaggedBatch), existingEnglish, existingHindi).slice(0, target);

    if (pool.length >= target) return stageWeeklyExamQuestions(task, db, context, savedAnalysis, pool);
    if (remainder.length) {
      return {
        deferred: true, phase: "review_batch", exam_id: examId, exam_name: context.exam.name,
        target_new_questions: target, analysis: savedAnalysis,
        draft_questions: pool,
        pending_review_questions: remainder,
        empty_generation_batches: 0,
        actual_past_paper_evidence_count: context.historicalEvidence.length,
        note: "Reviewed " + uniqueBatch.length + " candidates; " + remainder.length + " candidates remain in the review queue."
      };
    }
    return {
      deferred: true, phase: "needs_more", exam_id: examId, exam_name: context.exam.name,
      target_new_questions: target, analysis: savedAnalysis, draft_questions: pool,
      empty_generation_batches: 0,
      actual_past_paper_evidence_count: context.historicalEvidence.length,
      note: "Independently reviewed " + pool.length + "/" + target + " unique questions. The next worker run will generate a small gap-filling batch."
    };
  }

  if (phase === "needs_more") {
    const emptyCount = Number(previousResult.empty_generation_batches || 0);
    const draft = await generateWeeklyDraft(ai, task, context, reviewedDraft, !savedAnalysis);
    const uniqueNew = dedupeGeneratedQuestions(
      draft.questions,
      existingEnglish.concat(reviewedDraft.map((q) => q.question_en)),
      existingHindi.concat(reviewedDraft.map((q) => q.question_hi))
    );
    if (!uniqueNew.length) {
      const nextEmptyCount = emptyCount + 1;
      if (nextEmptyCount >= 3) {
        return {
          blocked: true,
          reason: "AI produced no valid unique questions in " + nextEmptyCount + " consecutive gap-filling batches. The task was stopped for manual review.",
          phase: phase, exam_id: examId, exam_name: context.exam.name,
          reviewed_question_count: reviewedDraft.length
        };
      }
      return {
        deferred: true, phase: "needs_more", exam_id: examId, exam_name: context.exam.name,
        target_new_questions: target, analysis: savedAnalysis || draft.analysis,
        draft_questions: reviewedDraft, empty_generation_batches: nextEmptyCount,
        actual_past_paper_evidence_count: context.historicalEvidence.length,
        note: "No new valid unique questions in this batch (" + nextEmptyCount + "/3); one later retry remains before stopping."
      };
    }
    return {
      deferred: true, phase: "review_batch", exam_id: examId, exam_name: context.exam.name,
      target_new_questions: target, analysis: savedAnalysis || draft.analysis,
      draft_questions: reviewedDraft,
      pending_review_questions: uniqueNew,
      empty_generation_batches: 0,
      actual_past_paper_evidence_count: context.historicalEvidence.length,
      note: "Saved " + uniqueNew.length + " new candidates. The next worker run will review only this batch, then continue toward " + target + "."
    };
  }

  return { blocked: true, reason: "Unknown weekly analysis phase " + String(phase) + "; manual review is required." };
}

export async function GET(request) {
  if (!authorized(request)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const db = dbClient();
  if (!db) return NextResponse.json({ error: "Server database credentials are not configured" }, { status: 503 });

  // Explicit high-priority review jobs may preempt a long-running resumable analysis.
  // Ordinary tasks retain the existing resume-first order and are not otherwise reordered.
  const { data: urgentTask, error: urgentError } = await db.from("background_manager_tasks").select("*")
    .eq("status", "queued")
    .gte("priority", 120)
    .order("priority", { ascending: false })
    .order("created_at", { ascending: true })
    .limit(1).maybeSingle();
  if (urgentError) return NextResponse.json({ error: urgentError.message }, { status: 500 });

  // Resume-first scheduling for normal tasks: finish multi-phase tasks before starting another one.
  // Deferred analysis tasks preserve their original started_at and resume on the next invocation.
  const { data: resumedTask, error: claimError } = urgentTask
    ? { data: null, error: null }
    : await db.from("background_manager_tasks").select("*").eq("status", "queued")
      .order("started_at", { ascending: true, nullsFirst: false })
      .order("priority", { ascending: false })
      .order("created_at", { ascending: true }).limit(1).maybeSingle();
  if (claimError) return NextResponse.json({ error: claimError.message }, { status: 500 });
  const task = urgentTask || resumedTask;
  if (!task) return NextResponse.json({ ok: true, processed: false, message: "No queued task." });

  const runStartedAt = new Date().toISOString();
  const claimedPayload = { ...(task.payload || {}), last_run_started_at: runStartedAt };
  const { data: claimedRows, error: markError } = await db.from("background_manager_tasks").update({
    status: "running",
    started_at: task.started_at ?? runStartedAt,
    payload: claimedPayload,
    error_message: null
  }).eq("id", task.id).eq("status", "queued").select("id");
  if (markError) return NextResponse.json({ error: markError.message }, { status: 500 });
  if (!claimedRows?.length) return NextResponse.json({ ok: true, processed: false, message: "Task was claimed by another worker." });
  // Keep the current invocation timestamp in the in-memory task so deferred and
  // failure checkpoints preserve it for the manager's stale-run detection.
  task.payload = claimedPayload;

  try {
    let result;
    if (task.task_type === "question_bank_expansion") result = await generateCandidates(task, db);
    else if (task.task_type === "weekly_exam_analysis") result = await runWeeklyExamAnalysis(task, db);
    else if (task.task_type === "question_quality_review") result = await runExistingDraftQualityReview(task, db);
    else if (task.task_type === "question_option_explanation_backfill") result = await runOptionExplanationBackfill(task, db);
    else if (task.task_type === "source_review") result = { note: "Source review task staged. Official source changes require verification before publication.", payload: task.payload };
    else if (task.task_type === "source_health") result = { note: "Source health alert recorded for follow-up.", payload: task.payload };
    else if (task.task_type === "security_review") {
      const snapshot = task.payload || {};
      const deterministic = {
        review_type: "operational_task_health",
        checked_at: snapshot.checked_at || new Date().toISOString(),
        failed_task_count: Number(snapshot.failed_task_count || 0),
        stale_running_task_count: Number(snapshot.stale_running_task_count || 0),
        failed_tasks: Array.isArray(snapshot.failed_tasks) ? snapshot.failed_tasks.slice(0, 10) : [],
        stale_tasks: Array.isArray(snapshot.stale_tasks) ? snapshot.stale_tasks.slice(0, 10) : [],
        automated_changes_made: false,
        note: "This review monitors background task health only. It does not inspect Supabase Auth sign-in logs, prove that an account was hacked, rotate secrets, disable accounts, or change production data."
      };
      const ai = aiForThisRun();
      if (ai) {
        try {
          const assessment = await callModel(ai,
            `Summarize this operational task-health snapshot as JSON only: {"severity":"low|medium|high","summary":"...","recommended_checks":["..."]}. Do not claim an account compromise; do not recommend automatic destructive actions. No changes are authorized. Snapshot: ${JSON.stringify(deterministic)}`,
            1200
          );
          deterministic.ai_assessment = {
            severity: ["low", "medium", "high"].includes(assessment.severity) ? assessment.severity : "medium",
            summary: typeof assessment.summary === "string" ? assessment.summary.slice(0, 800) : "AI assessment was not in the expected format.",
            recommended_checks: Array.isArray(assessment.recommended_checks) ? assessment.recommended_checks.filter(x => typeof x === "string").slice(0, 5).map(x => x.slice(0, 240)) : []
          };
        } catch {
          deterministic.ai_assessment = null;
          deterministic.ai_note = "AI triage unavailable; deterministic task-health findings were retained.";
        }
      } else {
        deterministic.ai_assessment = null;
        deterministic.ai_note = missingAiKeyMessage() + " Deterministic task-health findings were retained.";
      }
      result = deterministic;
    }
    else result = { note: "Unknown task type; no mutation performed." };

    const deferred = Boolean(result?.deferred);
    const blocked = Boolean(result?.blocked);
    await db.from("background_manager_tasks").update({
      status: deferred ? "queued" : blocked ? "blocked" : "done",
      ...(deferred ? { payload: { ...resetWorkerRetryCount(task.payload), ...(result?.last_id ? { last_id: result.last_id } : {}), ...(Array.isArray(result?.retry_ids) ? { retry_ids: result.retry_ids } : {}) } } : {}),
      result,
      error_message: blocked ? result.reason : null,
      completed_at: deferred ? null : new Date().toISOString()
    }).eq("id", task.id);
    return NextResponse.json({ ok: true, processed: true, task_id: task.id, task_type: task.task_type, status: deferred ? "queued" : blocked ? "blocked" : "done", result });
  } catch (err) {
    const retryDecision = classifyWorkerFailure(err, task.payload);
    await db.from("background_manager_tasks").update({
      status: retryDecision.deferred ? "queued" : "failed",
      ...(retryDecision.payload !== task.payload ? { payload: retryDecision.payload } : {}),
      // An API 429 is deferred to a later worker run. Clear the resume-first
      // timestamp so this task yields to other queued work while preserving result
      // checkpoints; preserve the saved draft for a later retry.
      ...(retryDecision.reason === "free_quota" ? {
        started_at: null,
        // Yield behind normal queued work too; otherwise a high-priority quota-
        // limited task could remain first even after its resume marker is cleared.
        priority: Math.min(Number(task.priority ?? 0), 0)
      } : {}),
      error_message: err?.message || "Task failed",
      completed_at: retryDecision.deferred ? null : new Date().toISOString()
    }).eq("id", task.id);
    const retryMessage = retryDecision.reason === "free_quota"
      ? "The AI provider's quota or rate limit was reached; the next scheduled worker run will retry."
      : retryDecision.deferred
        ? `Transient provider error; the next scheduled worker run will retry (${retryDecision.retryCount}/${MAX_TRANSIENT_PROVIDER_RETRIES}). No provider fallback is configured.`
        : undefined;
    return NextResponse.json({
      ok: retryDecision.deferred,
      processed: true,
      task_id: task.id,
      status: retryDecision.deferred ? "queued" : "failed",
      error: err?.message || "Task failed",
      retry: retryMessage
    }, { status: retryDecision.deferred ? 202 : 500 });
  }
}
