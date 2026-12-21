import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { callAiJson, getAiConfig } from "../../../lib/ai-provider.mjs";
import { createRateLimiter, getClientIp } from "../../../lib/rate-limit.mjs";

export const runtime = "nodejs";
export const maxDuration = 30;
const limiter = createRateLimiter({ limit: 20, windowMs: 60 * 1000 });
const json = (data, status = 200) => NextResponse.json(data, { status, headers: { "Cache-Control": "no-store" } });

export async function POST(request) {
  const rate = limiter(getClientIp(request.headers));
  if (!rate.allowed) return json({ error: "Too many requests. Try again shortly." }, 429);
  const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return json({ error: "Option explanation service is not configured." }, 503);
  try {
    const body = await request.json();
    const { test_session_id, test_session_key, question_id } = body || {};
    if (!/^[0-9a-f-]{36}$/i.test(String(test_session_id||"")) || !/^[0-9a-f-]{36}$/i.test(String(question_id||"")) || typeof test_session_key !== "string" || test_session_key.length < 20) return json({ error: "Invalid request." }, 400);
    const db = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
    const [sr, qr] = await Promise.all([
      db.from("mock_test_sessions").select("id,exam_id,question_ids,expires_at,submitted_at").eq("id",test_session_id).eq("session_key",test_session_key).is("submitted_at",null).gt("expires_at",new Date().toISOString()).maybeSingle(),
      db.from("question_bank").select("exam_id,subject,topic,question_hi,question_en,options,answer_index,option_explanations_hi,option_explanations_en,explanation_hi,explanation_en").eq("id",question_id).eq("active",true).eq("verified",true).maybeSingle()
    ]);
    const session=sr.data, q=qr.data;
    if (sr.error || qr.error) return json({ error: "Could not load question data." }, 500);
    if (!session || !q || q.exam_id!==session.exam_id || !session.question_ids?.includes(question_id)) return json({ error: "Question is not part of this active test." }, 403);
    const opts=Array.isArray(q.options)?q.options:[];
    if (opts.length!==4 || !Number.isInteger(q.answer_index)) return json({ error: "Verified four-option answer is unavailable." }, 422);
    let hi=Array.isArray(q.option_explanations_hi)&&q.option_explanations_hi.length===4?q.option_explanations_hi:null;
    let en=Array.isArray(q.option_explanations_en)&&q.option_explanations_en.length===4?q.option_explanations_en:null;
    if (hi && en) return json({ option_explanations_hi:hi, option_explanations_en:en, generated:false });
    const ai=getAiConfig();
    if (!ai) return json({ error:"AI explanation service is not configured." },503);
    const prompt=[
      "Create accurate option-by-option explanations for a competitive-exam multiple-choice question.",
      "Return both Hindi and simple English. Exactly four short explanations in original option order A,B,C,D.",
      "For each option explain why it is correct or incorrect. Never change the verified answer index. Do not invent facts; if an option is ambiguous, say so.",
      JSON.stringify({ question:q.question_hi||q.question_en, subject:q.subject, topic:q.topic, options:opts, correct_option_index:q.answer_index, existing_general_explanation:q.explanation_hi||q.explanation_en||"", existing_option_explanations_hi:hi, existing_option_explanations_en:en }),
      'Return JSON only: {"option_explanations_hi":["...","...","...","..."],"option_explanations_en":["...","...","...","..."]}'
    ].join("\n\n");
    const generated=await callAiJson(ai,prompt,2600,{deadlineAt:Date.now()+24000});
    const generatedHi=Array.isArray(generated?.option_explanations_hi)&&generated.option_explanations_hi.length===4?generated.option_explanations_hi:null;
    const generatedEn=Array.isArray(generated?.option_explanations_en)&&generated.option_explanations_en.length===4?generated.option_explanations_en:null;
    hi=hi||generatedHi;
    en=en||generatedEn;
    if (!hi || !en || [...hi,...en].some(x=>typeof x!=="string"||!x.trim())) return json({ error:"AI could not prepare complete four-option explanations. Please use the doubt chat." },502);

    // Cache verified explanations so the next learner gets instant feedback
    // instead of paying the generation latency again for this same question.
    const { error: cacheError } = await db.from("question_bank")
      .update({ option_explanations_hi:hi, option_explanations_en:en })
      .eq("id",question_id)
      .eq("active",true)
      .eq("verified",true);
    if (cacheError) console.warn("option explanation cache write failed",cacheError.message);
    return json({ option_explanations_hi:hi, option_explanations_en:en, generated:true, cached:!cacheError });
  } catch (error) {
    console.error("option explanations failed",error?.message||error);
    return json({ error:"Could not prepare option explanations. Try again." },500);
  }
}
