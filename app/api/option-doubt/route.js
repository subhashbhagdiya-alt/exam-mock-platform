import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { callAiJson, getAiConfig, missingAiKeyMessage } from "../../../lib/ai-provider.mjs";
import { createRateLimiter, getClientIp } from "../../../lib/rate-limit.mjs";

export const runtime = "nodejs";
export const maxDuration = 30;
const limiter = createRateLimiter({ limit: 12, windowMs: 60 * 1000 });
const json = (data, status = 200) => NextResponse.json(data, { status, headers: { "Cache-Control": "no-store" } });

export async function POST(request) {
  const rate = limiter(getClientIp(request.headers));
  if (!rate.allowed) return json({ error: "बहुत जल्दी-जल्दी सवाल भेजे गए। एक मिनट बाद फिर कोशिश करें।" }, 429);
  const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  const authKey = process.env.SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key || !authKey) return json({ error: "Doubt chat service is not configured." }, 503);
  try {
    const raw = await request.text();
    if (Buffer.byteLength(raw, "utf8") > 12000) return json({ error: "Request too large." }, 413);
    const body = JSON.parse(raw);
    const { test_session_id, test_session_key, question_id, selected_option_index, message } = body || {};
    if (!/^[0-9a-f-]{36}$/i.test(String(test_session_id||"")) || !/^[0-9a-f-]{36}$/i.test(String(question_id||"")) || typeof test_session_key !== "string" || test_session_key.length < 20 || !Number.isInteger(selected_option_index) || selected_option_index < 0 || selected_option_index > 3 || typeof message !== "string" || !message.trim() || message.length > 700) return json({ error: "Invalid doubt request." }, 400);
    const auth = request.headers.get("authorization") || "";
    if (!auth.startsWith("Bearer ")) return json({ error: "Doubt chat के लिए login करें।" }, 401);
    const token = auth.slice(7).trim();
    const authClient = createClient(url, authKey, { auth: { autoRefreshToken: false, persistSession: false }, global: { headers: { Authorization: "Bearer " + token } } });
    const { data: userData, error: authError } = await authClient.auth.getUser(token);
    if (authError || !userData?.user?.id) return json({ error: "Login session expired. दोबारा login करें।" }, 401);
    const db = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
    const [sessionResult, questionResult] = await Promise.all([
      db.from("mock_test_sessions").select("id,exam_id,question_ids,expires_at,submitted_at").eq("id",test_session_id).eq("session_key",test_session_key).is("submitted_at",null).gt("expires_at",new Date().toISOString()).maybeSingle(),
      db.from("question_bank").select("exam_id,subject,topic,question_hi,question_en,options,answer_index,explanation_hi,explanation_en,option_explanations_hi,option_explanations_en").eq("id",question_id).eq("active",true).eq("verified",true).maybeSingle()
    ]);
    const session = sessionResult.data, q = questionResult.data;
    if (sessionResult.error || questionResult.error) return json({ error: "Question data could not be loaded." }, 500);
    if (!session || !q || q.exam_id !== session.exam_id || !session.question_ids?.includes(question_id)) return json({ error: "This question is not part of the active test." }, 403);
    const options = Array.isArray(q.options) ? q.options : [];
    if (options.length !== 4) return json({ error: "Four verified options are required." }, 422);
    const reveal = body.reveal_answer === true;
    const ai = getAiConfig();
    if (!ai) return json({ error: missingAiKeyMessage() }, 503);
    const prompt = [
      "You are ExamPre's concise, accurate RRB ALP exam tutor. Reply in simple Hindi unless the learner writes in English.",
      "Explain only the selected option and the learner's doubt. Use a simple analogy or calculation where useful.",
      "Do not reveal the correct answer or compare against it unless reveal_answer is true.",
      "Never invent facts. If a question is ambiguous, say so and explain the ambiguity.",
      JSON.stringify({ question: q.question_hi || q.question_en, subject: q.subject, topic: q.topic, options, selected_option: options[selected_option_index], selected_option_index, learner_doubt: message.trim(), reveal_answer: reveal, correct_option_index: reveal ? q.answer_index : null, general_explanation: q.explanation_hi || q.explanation_en || "", selected_option_explanation: (q.option_explanations_hi || [])[selected_option_index] || (q.option_explanations_en || [])[selected_option_index] || "" }),
      'Return JSON only: {"reply":"..."}'
    ].join("\n\n");
    const result = await callAiJson(ai, prompt, 1800, { deadlineAt: Date.now() + 24000 });
    const reply = typeof result?.reply === "string" ? result.reply.trim() : "";
    if (!reply || reply.length > 5000) return json({ error: "AI could not prepare a reliable explanation. Try again." }, 502);
    return json({ reply });
  } catch (error) {
    console.error("option doubt chat failed", error?.message || error);
    return json({ error: "Doubt chat temporarily unavailable. Please try again." }, Number(error?.status)===429?429:500);
  }
}
