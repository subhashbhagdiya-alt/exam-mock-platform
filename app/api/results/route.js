import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { validateResultQuestionMapping } from "../../../lib/result-validation.mjs";
import { checkMfaAssurance } from "../../../lib/mfa-assurance.mjs";
import { createRateLimiter, getClientIp } from "../../../lib/rate-limit.mjs";

const supabaseUrl = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
const publishableKey = process.env.SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const serverKeys = [...new Set([process.env.SUPABASE_SECRET_KEY, process.env.SUPABASE_SERVICE_ROLE_KEY]
  .filter(value => typeof value === "string" && value.trim())
  .map(value => value.trim()))];

// Every submission reads the answer key and writes a row, so unthrottled floods would cost database
// time and storage. High enough for a classroom behind one NAT (one shared IP); it only stops scripts.
const resultsLimiter = createRateLimiter({ limit: 300, windowMs: 10 * 60 * 1000 });

function rateLimitResponse(request) {
  const rate = resultsLimiter(getClientIp(request.headers));
  if (rate.allowed) return null;
  return NextResponse.json(
    { error: "Too many requests. Please try again shortly." },
    { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } }
  );
}

function getPrivilegedReadClient() {
  if (!supabaseUrl || !serverKeys.length) return null;
  return createClient(supabaseUrl, serverKeys[0], { auth: { autoRefreshToken: false, persistSession: false } });
}

function getClient(sessionKey, accessToken = "") {
  if (!supabaseUrl || !publishableKey) return null;
  return createClient(supabaseUrl, publishableKey, {
    auth: { autoRefreshToken: false, persistSession: false },
    global: { headers: { "x-session-key": sessionKey, ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}) } }
  });
}

function mfaBlockedResponse(check) {
  return NextResponse.json({ error: check.error, code: check.code }, { status: check.status });
}

const fields = "id, exam_id, test_name, score, gross_score, negative_score, marks_per_question, negative_marks_per_question, passing_percentage, total_questions, correct, wrong, unanswered, accuracy, answers, review_ids, question_ids, option_order, language, created_at";

function validSessionKey(value) {
  return typeof value === "string" && /^[0-9a-f-]{36}$/i.test(value);
}

function validDeviceKey(value) {
  return typeof value === "string" && /^[0-9a-f-]{36}$/i.test(value);
}

async function cleanResult(body, dataClient, authUserId = null) {
  const required = ["test_name","total_questions","answers","review_ids","language","exam_id","question_ids"];
  if (!body || required.some(k => body[k] === undefined)) throw new Error("Invalid result payload");
  if (!/^[0-9a-f-]{36}$/i.test(String(body.exam_id))) throw new Error("Invalid exam id");
  if (!body.question_ids || typeof body.question_ids !== "object" || Array.isArray(body.question_ids)) throw new Error("Invalid question mapping");
  if (!body.answers || typeof body.answers !== "object" || Array.isArray(body.answers)) throw new Error("Invalid answers");

  const { data: exam, error: examError } = await dataClient.from("exams")
    .select("id,name,total_questions,marks_per_question,negative_marks,passing_percentage")
    .eq("id", body.exam_id).eq("is_active", true).maybeSingle();
  if (examError) {
    // Keep database details in server logs; do not echo them to the browser.
    console.error("results API: exam lookup failed", examError.message);
    throw new Error("Could not validate this result");
  }
  if (!exam) throw new Error("Exam not found");

  const sourceIds = validateResultQuestionMapping(body.question_ids, body.total_questions);

  const { data: questions, error: qError } = await dataClient.from("question_bank")
    .select("id,answer_index,exam_id,active,verified")
    .in("id", sourceIds).eq("exam_id", body.exam_id).eq("active", true).eq("verified", true);
  if (qError) {
    console.error("results API: question lookup failed", qError.message);
    throw new Error("Could not validate this result");
  }

  const byId = new Map((questions || []).map(q => [q.id, q]));
  const localIds = Object.keys(body.question_ids);
  let correct = 0, wrong = 0, unanswered = 0;
  for (const localId of localIds) {
    const question = byId.get(String(body.question_ids[localId]).toLowerCase());
    if (!question) throw new Error("Question set is no longer valid");
    const answer = body.answers[localId];
    if (answer === undefined || answer === null || answer === "") { unanswered += 1; continue; }
    if (!Number.isInteger(Number(answer)) || Number(answer) < 0 || Number(answer) > 3) throw new Error("Invalid answer");
    if (Number(answer) === Number(question.answer_index)) correct += 1; else wrong += 1;
  }

  const optionOrder = {};
  for (const localId of localIds) {
    const order = body.option_order?.[localId] ?? [0, 1, 2, 3];
    if (!Array.isArray(order) || order.length !== 4 ||
        order.some(value => !Number.isInteger(value) || value < 0 || value > 3) ||
        new Set(order).size !== 4) {
      throw new Error("Invalid option order");
    }
    optionOrder[localId] = order;
  }

  const total = localIds.length;
  if (total < 1 || correct + wrong + unanswered !== total) throw new Error("Invalid question counts");

  const practiceMode = body.practice_mode === true;
  const fullExamMode = body.full_exam_mode === true;
  if (!practiceMode && Number(exam.total_questions) !== total) throw new Error("Question count does not match exam rules");
  if (practiceMode && total > 50 && !(fullExamMode && total === Number(exam.total_questions))) {
    throw new Error("Practice tests are limited to 50 questions unless this is the full configured exam.");
  }

  const marks = Number(exam.marks_per_question || 1);
  const negativePer = Number(exam.negative_marks || 0);
  const gross = correct * marks;
  const negative = wrong * negativePer;
  const score = Math.max(0, gross - negative);
  const accuracy = Math.round(correct / total * 100);

  return {
    session_key: body.session_key,
    exam_id: body.exam_id,
    user_id: authUserId,
    test_name: String(exam.name || body.test_name).slice(0, 100),
    score, total_questions: total, correct, wrong, unanswered, accuracy,
    answers: body.answers,
    review_ids: Array.isArray(body.review_ids) ? body.review_ids : [],
    question_ids: body.question_ids,
    option_order: optionOrder,
    language: body.language === "en" ? "en" : "hi",
    gross_score: gross, negative_score: negative,
    marks_per_question: marks, negative_marks_per_question: negativePer,
    passing_percentage: Number(exam.passing_percentage || 0)
  };
}

export async function GET(request) {
  const limited = rateLimitResponse(request);
  if (limited) return limited;

  const { searchParams } = new URL(request.url);
  const retentionCutoff = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
  const sessionKey = searchParams.get("session_key") || "";
  if (!validSessionKey(sessionKey)) return NextResponse.json({ error: "Invalid session key" }, { status: 400 });

  const authHeader = request.headers.get("authorization") || "";
  const accessToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
  const client = getClient(sessionKey, accessToken);
  if (!client) return NextResponse.json({ error: "Database is not configured" }, { status: 503 });

  let authUserId = null;
  if (accessToken) {
    const { data, error } = await client.auth.getUser(accessToken);
    if (error) return NextResponse.json({ error: "Invalid login session" }, { status: 401 });
    authUserId = data?.user?.id || null;
  }
  if (!authUserId) return NextResponse.json({ error: "Login required" }, { status: 401 });

  const mfaCheck = await checkMfaAssurance(client, accessToken);
  if (!mfaCheck.allowed) return mfaBlockedResponse(mfaCheck);

  const deviceKey = request.headers.get("x-device-key") || "";
  if (!validDeviceKey(deviceKey)) return NextResponse.json({ error: "Trusted device required" }, { status: 403 });
  const { data: isTrusted, error: deviceError } = await client.rpc("verify_trusted_device", { p_device_key: deviceKey });
  if (deviceError) {
    console.error("results API: device check failed", deviceError.message);
    return NextResponse.json({ error: "Could not verify this device" }, { status: 500 });
  }
  if (isTrusted !== true) return NextResponse.json({ error: "This account is bound to another device" }, { status: 403 });

  const resultId = searchParams.get("result_id") || "";
  if (resultId) {
    if (!/^[0-9a-f-]{36}$/i.test(resultId)) return NextResponse.json({ error: "Invalid result id" }, { status: 400 });
    const { data: saved, error: savedError } = await client.from("test_results")
      .select(fields).eq("id", resultId).eq("user_id", authUserId).gte("created_at", retentionCutoff).maybeSingle();
    if (savedError) {
      console.error("results API: loading one result failed", savedError.message);
      return NextResponse.json({ error: "Could not load this result" }, { status: 500 });
    }
    if (!saved) return NextResponse.json({ error: "Result not found" }, { status: 404 });
    if (!saved.question_ids || typeof saved.question_ids !== "object" || Array.isArray(saved.question_ids)) {
      return NextResponse.json({ data: saved, review_questions: [], review_available: false });
    }
    const sourceIds = Object.values(saved.question_ids).filter(id => typeof id === "string");
    const privileged = getPrivilegedReadClient();
    if (!privileged) return NextResponse.json({ error: "Result review service is not configured" }, { status: 503 });
    const { data: questions, error: questionError } = await privileged.from("question_bank")
      .select("id,subject,topic,question_hi,question_en,options,answer_index,explanation_hi,explanation_en,option_explanations_hi,option_explanations_en,solution_steps_hi,solution_steps_en,shortcut_hi,shortcut_en,vedic_trick_hi,vedic_trick_en,exam_tip_hi,exam_tip_en")
      .in("id", sourceIds).eq("exam_id", saved.exam_id);
    if (questionError) {
      console.error("results API: loading review questions failed", questionError.message);
      return NextResponse.json({ error: "Could not load answer review" }, { status: 500 });
    }
    const byId = new Map((questions || []).map(question => [String(question.id).toLowerCase(), question]));
    const reviewQuestions = Object.entries(saved.question_ids).map(([localId, sourceId]) => {
      const question = byId.get(String(sourceId).toLowerCase());
      if (!question) return null;
      return { local_id: localId, question_id: question.id, subject: question.subject, topic: question.topic,
        question_hi: question.question_hi, question_en: question.question_en, options: question.options,
        answer_index: question.answer_index, explanation_hi: question.explanation_hi, explanation_en: question.explanation_en,
        option_explanations_hi: Array.isArray(question.option_explanations_hi) ? question.option_explanations_hi : [],
        option_explanations_en: Array.isArray(question.option_explanations_en) ? question.option_explanations_en : [],
        solution_steps_hi: question.solution_steps_hi || "", solution_steps_en: question.solution_steps_en || "",
        shortcut_hi: question.shortcut_hi || "", shortcut_en: question.shortcut_en || "",
        vedic_trick_hi: question.vedic_trick_hi || "", vedic_trick_en: question.vedic_trick_en || "",
        exam_tip_hi: question.exam_tip_hi || "", exam_tip_en: question.exam_tip_en || "" };
    }).filter(Boolean);
    return NextResponse.json({ data: saved, review_questions: reviewQuestions, review_available: reviewQuestions.length === Number(saved.total_questions) });
  }

  const query = client.from("test_results").select(fields).eq("user_id", authUserId).gte("created_at", retentionCutoff).order("created_at", { ascending: false }).limit(50);
  const { data, error } = await query;
  if (error) {
    console.error("results API: loading results failed", error.message);
    return NextResponse.json({ error: "Could not load results" }, { status: 500 });
  }
  return NextResponse.json({ data: data || [] });
}

export async function POST(request) {
  const limited = rateLimitResponse(request);
  if (limited) return limited;

  try {
    const body = await request.json();
    const sessionKey = body?.session_key;
    if (!validSessionKey(sessionKey)) return NextResponse.json({ error: "Invalid session key" }, { status: 400 });

    const authHeader = request.headers.get("authorization") || "";
    const accessToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
    const client = getClient(sessionKey, accessToken);
    if (!client) return NextResponse.json({ error: "Database is not configured" }, { status: 503 });

    let authUserId = null;
    if (accessToken) {
      const { data, error } = await client.auth.getUser(accessToken);
      if (error) return NextResponse.json({ error: "Invalid login session" }, { status: 401 });
      authUserId = data?.user?.id || null;
    }

    if (!authUserId) return NextResponse.json({ error: "Login required to save results" }, { status: 401 });

    const mfaCheck = await checkMfaAssurance(client, accessToken);
    if (!mfaCheck.allowed) return mfaBlockedResponse(mfaCheck);

    // Check the signed-in user's trusted device before looking up any answer-key data.
    const deviceKey = body.device_key;
    if (!validDeviceKey(deviceKey)) return NextResponse.json({ error: "Trusted device required" }, { status: 403 });
    const { data: isTrusted, error: deviceError } = await client.rpc("verify_trusted_device", { p_device_key: deviceKey });
    if (deviceError) {
      console.error("results API: device check failed", deviceError.message);
      return NextResponse.json({ error: "Could not verify this device" }, { status: 500 });
    }
    if (isTrusted !== true) return NextResponse.json({ error: "This account is bound to another device" }, { status: 403 });

    const dataClient = getPrivilegedReadClient();
    if (!dataClient) return NextResponse.json({ error: "Result validation service is not configured" }, { status: 503 });
    const cleaned = await cleanResult(body, dataClient, authUserId);
    const { data, error } = await client.from("test_results").insert(cleaned).select(fields).single();
    if (error) {
      console.error("results API: saving result failed", error.message);
      return NextResponse.json({ error: "Could not save result" }, { status: 400 });
    }
    return NextResponse.json({ data }, { status: 201 });
  } catch (error) {
    return NextResponse.json({ error: error?.message || "Could not save result" }, { status: 400 });
  }
}
