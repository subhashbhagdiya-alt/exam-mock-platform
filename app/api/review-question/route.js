import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { createRateLimiter, getClientIp } from "../../../lib/rate-limit.mjs";

export const dynamic = "force-dynamic";

const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
const serverKey = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
const limiter = createRateLimiter({ limit: 300, windowMs: 10 * 60 * 1000 });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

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
  if (Number(request.headers.get("content-length") || 0) > 4096) {
    return json({ error: "Invalid answer review request." }, 413);
  }

  try {
    const body = await request.json();
    const sessionId = String(body?.test_session_id || "");
    const sessionKey = String(body?.test_session_key || "");
    const questionId = String(body?.question_id || "");
    const selectedIndex = body?.selected_index;

    if (!UUID.test(sessionId) || !UUID.test(sessionKey) || !UUID.test(questionId) ||
        (selectedIndex !== null && (!Number.isInteger(selectedIndex) || selectedIndex < 0 || selectedIndex > 3))) {
      return json({ error: "Invalid answer review request." }, 400);
    }

    const client = createClient(url, serverKey, {
      auth: { autoRefreshToken: false, persistSession: false }
    });
    const { data: session, error: sessionError } = await client
      .from("mock_test_sessions")
      .select("id,exam_id,question_ids,expires_at,submitted_at")
      .eq("id", sessionId)
      .eq("session_key", sessionKey)
      .is("submitted_at", null)
      .gt("expires_at", new Date().toISOString())
      .maybeSingle();

    if (sessionError) {
      console.error("answer review: session lookup failed", sessionError.message);
      return json({ error: "Could not verify this test session." }, 500);
    }
    if (!session || !Array.isArray(session.question_ids) || !session.question_ids.includes(questionId)) {
      return json({ error: "This question does not belong to the active test session." }, 403);
    }

    const { data: question, error: questionError } = await client
      .from("question_bank")
      .select("answer_index,explanation_hi,explanation_en")
      .eq("id", questionId)
      .eq("exam_id", session.exam_id)
      .eq("active", true)
      .eq("verified", true)
      .maybeSingle();

    if (questionError) {
      console.error("answer review: question lookup failed", questionError.message);
      return json({ error: "Could not load the answer explanation." }, 500);
    }
    if (!question || !Number.isInteger(question.answer_index) || question.answer_index < 0 || question.answer_index > 3) {
      return json({ error: "Verified answer is unavailable for this question." }, 404);
    }

    return json({
      answer_index: question.answer_index,
      is_correct: selectedIndex === question.answer_index,
      explanation_hi: question.explanation_hi || "",
      explanation_en: question.explanation_en || ""
    });
  } catch {
    return json({ error: "Invalid answer review request." }, 400);
  }
}
