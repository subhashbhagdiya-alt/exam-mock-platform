import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { createRateLimiter, getClientIp } from "../../../lib/rate-limit.mjs";
import { isValidQuestionReviewRequest } from "../../../lib/review-question-validation.mjs";

export const dynamic = "force-dynamic";

const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
const serverKey = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
const limiter = createRateLimiter({ limit: 300, windowMs: 10 * 60 * 1000 });
const MAX_BODY_BYTES = 4096;

function json(data, status = 200) {
  return NextResponse.json(data, {
    status,
    headers: { "Cache-Control": "no-store, max-age=0", Pragma: "no-cache" }
  });
}

export async function POST(request) {
  const rate = limiter(getClientIp(request.headers));
  if (!rate.allowed) {
    return json({ error: "Too many requests. Please try again shortly." }, 429);
  }
  if (!url || !serverKey) return json({ error: "Answer review service is not configured." }, 503);

  try {
    const rawBody = await request.text();
    if (new TextEncoder().encode(rawBody).byteLength > MAX_BODY_BYTES) {
      return json({ error: "Invalid answer review request." }, 413);
    }

    const body = JSON.parse(rawBody);
    if (!isValidQuestionReviewRequest(body)) {
      return json({ error: "Invalid answer review request." }, 400);
    }

    const { test_session_id: sessionId, test_session_key: sessionKey, question_id: questionId, selected_index: selectedIndex } = body;
    const client = createClient(url, serverKey, {
      auth: { autoRefreshToken: false, persistSession: false }
    });
    // Session validation and question lookup are independent reads. Run them in
    // parallel so answer feedback does not pay two sequential database round trips.
    const [sessionResult, questionResult] = await Promise.all([
      client
        .from("mock_test_sessions")
        .select("id,exam_id,question_ids,expires_at,submitted_at")
        .eq("id", sessionId)
        .eq("session_key", sessionKey)
        .is("submitted_at", null)
        .gt("expires_at", new Date().toISOString())
        .maybeSingle(),
      client
        .from("question_bank")
        .select("exam_id,subject,topic,answer_index,explanation_hi,explanation_en,option_explanations_hi,option_explanations_en,solution_steps_hi,solution_steps_en,shortcut_hi,shortcut_en,vedic_trick_hi,vedic_trick_en,exam_tip_hi,exam_tip_en")
        .eq("id", questionId)
        .eq("active", true)
        .eq("verified", true)
        .maybeSingle()
    ]);
    const { data: session, error: sessionError } = sessionResult;
    const { data: question, error: questionError } = questionResult;

    if (sessionError) {
      console.error("answer review: session lookup failed", sessionError.message);
      return json({ error: "Could not verify this test session." }, 500);
    }
    if (!session || !Array.isArray(session.question_ids) || !session.question_ids.includes(questionId)) {
      return json({ error: "This question does not belong to the active test session." }, 403);
    }
    if (questionError) {
      console.error("answer review: question lookup failed", questionError.message);
      return json({ error: "Could not load the answer explanation." }, 500);
    }
    if (question && question.exam_id !== session.exam_id) {
      return json({ error: "This question does not belong to the active test session." }, 403);
    }
    if (!question || !Number.isInteger(question.answer_index) || question.answer_index < 0 || question.answer_index > 3) {
      return json({ error: "Verified answer is unavailable for this question." }, 404);
    }

    return json({
      answer_index: question.answer_index,
      is_correct: selectedIndex === question.answer_index,
      explanation_hi: question.explanation_hi || "",
      explanation_en: question.explanation_en || "",
      option_explanations_hi: Array.isArray(question.option_explanations_hi) ? question.option_explanations_hi : [],
      option_explanations_en: Array.isArray(question.option_explanations_en) ? question.option_explanations_en : [],
      solution_steps_hi: question.solution_steps_hi || "",
      solution_steps_en: question.solution_steps_en || "",
      shortcut_hi: question.shortcut_hi || "",
      shortcut_en: question.shortcut_en || "",
      vedic_trick_hi: question.vedic_trick_hi || "",
      vedic_trick_en: question.vedic_trick_en || "",
      exam_tip_hi: question.exam_tip_hi || "",
      exam_tip_en: question.exam_tip_en || ""
    });
  } catch (error) {
    if (error instanceof SyntaxError) return json({ error: "Invalid answer review request." }, 400);
    console.error("answer review: unexpected failure", error?.message || error);
    return json({ error: "Could not load the answer explanation." }, 500);
  }
}
