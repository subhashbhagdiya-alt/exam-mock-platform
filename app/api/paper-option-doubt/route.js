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
  if (!rate.allowed) return json({ error: "बहुत जल्दी-जल्दी सवाल भेजे गए। एक मिनट बाद कोशिश करें।" }, 429);
  const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const auth = request.headers.get("authorization") || "";
  if (!url || !key || !auth.startsWith("Bearer ")) return json({ error: "Please sign in to use paper doubt chat." }, 401);
  try {
    const raw = await request.text();
    if (Buffer.byteLength(raw, "utf8") > 12000) return json({ error: "Request too large." }, 413);
    const body = JSON.parse(raw);
    const token = auth.slice(7).trim();
    const db = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false }, global: { headers: { Authorization: `Bearer ${token}` } } });
    const { data, error } = await db.auth.getUser(token);
    if (error || !data?.user?.id) return json({ error: "Login session expired. Please sign in again." }, 401);
    const { question, options, selected_option_index, message, reveal_answer, answer_index, explanation } = body || {};
    if (typeof question !== "string" || !question.trim() || question.length > 1000 || !Array.isArray(options) || options.length !== 4 || options.some(x => typeof x !== "string" || !x.trim() || x.length > 300) || !Number.isInteger(selected_option_index) || selected_option_index < 0 || selected_option_index > 3 || typeof message !== "string" || !message.trim() || message.length > 700 || (reveal_answer === true && (!Number.isInteger(answer_index) || answer_index < 0 || answer_index > 3))) return json({ error: "Invalid paper doubt request." }, 400);
    const ai = getAiConfig();
    if (!ai) return json({ error: missingAiKeyMessage() }, 503);
    const prompt = [
      "You are ExamPre's concise competitive-exam tutor. Reply in simple Hindi unless the learner writes in English.",
      "Explain only the selected option and the learner's doubt. Use a simple example or calculation where useful.",
      "Do not reveal the correct answer unless reveal_answer is true. Uploaded-paper questions are AI-generated practice material and may contain errors; do not present them as official PYQs.",
      "Never invent facts. If the question or options are ambiguous, clearly say so.",
      JSON.stringify({ question: question.trim(), options, selected_option: options[selected_option_index], selected_option_index, learner_doubt: message.trim(), reveal_answer: reveal_answer === true, correct_option_index: reveal_answer === true ? answer_index : null, explanation: reveal_answer === true ? String(explanation || "").slice(0,1200) : "" }),
      'Return JSON only: {"reply":"..."}'
    ].join("\n\n");
    const result = await callAiJson(ai, prompt, 1800, { deadlineAt: Date.now() + 24000 });
    const reply = typeof result?.reply === "string" ? result.reply.trim() : "";
    if (!reply || reply.length > 5000) return json({ error: "AI could not prepare a reliable explanation. Try again." }, 502);
    return json({ reply });
  } catch (error) {
    console.error("paper option doubt failed", error?.message || error);
    return json({ error: "Paper doubt chat temporarily unavailable." }, Number(error?.status) === 429 ? 429 : 500);
  }
}
