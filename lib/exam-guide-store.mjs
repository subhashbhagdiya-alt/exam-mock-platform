// Server-side loader for the syllabus pages: active exams plus how many verified questions each subject
// and topic has in the practice bank. Cached briefly so the pages do not hit the database on every visit.
import { createClient } from "@supabase/supabase-js";
import { createTtlCache } from "./ttl-cache.mjs";
import { summarizeCoverage } from "./exam-guides.mjs";

const cache = createTtlCache({ ttlMs: 5 * 60 * 1000, maxEntries: 2 });
const PAGE_SIZE = 1000;
const MAX_ROWS = 10000;

function serverClient() {
  const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = [process.env.SUPABASE_SECRET_KEY, process.env.SUPABASE_SERVICE_ROLE_KEY].map((v) => String(v || "").trim()).find(Boolean);
  return url && key ? createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } }) : null;
}

export async function loadGuideData() {
  const cached = cache.get("all");
  if (cached) return cached;
  const db = serverClient();
  if (!db) return { ok: false, exams: [], coverageBySlug: {} };

  const { data: exams, error: examError } = await db
    .from("exams")
    .select("id,slug,name,total_questions,duration_minutes,marks_per_question,negative_marks")
    .eq("is_active", true)
    .order("name");
  if (examError) {
    console.error("syllabus: exam lookup failed", examError.message);
    return { ok: false, exams: [], coverageBySlug: {} };
  }

  const rows = [];
  for (let from = 0; from < MAX_ROWS; from += PAGE_SIZE) {
    const { data, error } = await db
      .from("question_bank")
      .select("exam_id,subject,topic")
      .eq("active", true)
      .eq("verified", true)
      .order("id", { ascending: true })
      .range(from, from + PAGE_SIZE - 1);
    if (error) {
      console.error("syllabus: question coverage lookup failed", error.message);
      break; // the guides still render, only the coverage bars are missing
    }
    rows.push(...(data || []));
    if (!data || data.length < PAGE_SIZE) break;
  }

  const byExamId = new Map();
  for (const row of rows) {
    if (!byExamId.has(row.exam_id)) byExamId.set(row.exam_id, []);
    byExamId.get(row.exam_id).push(row);
  }
  const coverageBySlug = {};
  for (const exam of exams || []) coverageBySlug[exam.slug] = summarizeCoverage(byExamId.get(exam.id));

  const result = { ok: true, exams: exams || [], coverageBySlug };
  cache.set("all", result);
  return result;
}
