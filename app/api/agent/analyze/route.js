import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { callAiJson, getAiConfig, missingAiKeyMessage } from "../../../../lib/ai-provider.mjs";
import { buildExamAgentPrompt, validateExamAgentInput, validateExamAgentOutput } from "../../../../lib/exam-agent-analysis.mjs";

export const runtime = "nodejs";
export const maxDuration = 60;
const MAX_BODY_BYTES = 48 * 1024;
const windows = globalThis.__examAgentAnalysisWindows || new Map();
globalThis.__examAgentAnalysisWindows = windows;

function fail(message, status) { return NextResponse.json({ error: message }, { status }); }

export async function POST(request) {
  try {
    const supabaseUrl = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseKey = process.env.SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    if (!supabaseUrl || !supabaseKey) return fail("Login service is not configured.", 503);
    const authorization = request.headers.get("authorization") || "";
    if (!authorization.startsWith("Bearer ")) return fail("Please sign in before using AI analysis.", 401);
    const token = authorization.slice(7).trim();
    if (!token) return fail("Please sign in before using AI analysis.", 401);
    const authClient = createClient(supabaseUrl, supabaseKey, { auth: { autoRefreshToken: false, persistSession: false }, global: { headers: { Authorization: "Bearer " + token } } });
    const { data, error } = await authClient.auth.getUser(token);
    if (error || !data?.user?.id) return fail("Your login session expired. Please sign in again.", 401);

    const length = Number(request.headers.get("content-length") || 0);
    if (length > MAX_BODY_BYTES) return fail("Analysis request is too large. Limit: 48 KB.", 413);
    const raw = await request.text();
    if (Buffer.byteLength(raw, "utf8") > MAX_BODY_BYTES) return fail("Analysis request is too large. Limit: 48 KB.", 413);
    let body;
    try { body = JSON.parse(raw); } catch { return fail("Request must contain valid JSON.", 400); }
    let input;
    try { input = validateExamAgentInput(body); } catch (error) { return fail(error.message, 400); }

    const now = Date.now();
    const state = windows.get(data.user.id) || { startedAt: now, lastAt: 0, count: 0 };
    if (now - state.startedAt >= 60 * 60 * 1000) { state.startedAt = now; state.count = 0; }
    if (now - state.lastAt < 45 * 1000) return fail("Please wait 45 seconds before another AI analysis.", 429);
    if (state.count >= 4) return fail("AI analysis limit reached: up to 4 requests per hour per running instance.", 429);
    state.lastAt = now; state.count += 1; windows.set(data.user.id, state);

    const ai = getAiConfig();
    if (!ai) return fail(missingAiKeyMessage(), 503);
    const generated = await callAiJson(ai, buildExamAgentPrompt(input), 9000, { deadlineAt: Date.now() + 48_000 });
    let result;
    try { result = validateExamAgentOutput(generated, input.topics); } catch (error) { return fail(error.message, 502); }
    return NextResponse.json({ success: true, provider: ai.provider, result, saved: false });
  } catch (error) {
    const status = Number(error?.status) || 500;
    const safeStatus = [429, 500, 502, 503, 504].includes(status) ? status : 500;
    const message = safeStatus === 429 ? "AI provider quota is temporarily exhausted. Try later." : safeStatus === 503 ? "AI analysis is temporarily unavailable." : safeStatus === 504 ? "AI analysis timed out. Retry later." : safeStatus === 502 ? "AI returned an unusable response. No questions were saved." : "AI analysis failed. Please try again later.";
    return fail(message, safeStatus);
  }
}