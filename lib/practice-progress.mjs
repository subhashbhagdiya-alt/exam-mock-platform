// Pure helpers for the home "question progress" card (see app/practice-progress.jsx).
//
// The app remembers, on this device, which questions were answered correctly ("mastered") for every
// exam / subject / topic selection, under keys such as
//   exam_prep_mastered_questions_v2_<userId|guest>_<exam|all>_<subject|all>_<topic|all>
// This turns those lists into "50 / 100 questions (50%)" per exam.
import { UUID_RE } from "./uuid.mjs";

const PREFIX_V2 = "exam_prep_mastered_questions_v2_";
const PREFIX_V1 = "exam_prep_mastered_questions_";

export function parseMasteryKey(key) {
  if (typeof key !== "string") return null;
  const prefix = key.startsWith(PREFIX_V2) ? PREFIX_V2 : key.startsWith(PREFIX_V1) ? PREFIX_V1 : null;
  if (!prefix) return null;
  const parts = key.slice(prefix.length).split("_");
  if (parts.length < 4) return null;
  const exam = parts[1];
  if (!exam || exam === "all") return null;
  return { userId: parts[0], exam };
}

// entries: [[storageKey, storedJsonString], ...]  ->  Map(exam -> Set(question ids))
export function collectMasteredByExam(entries) {
  const byExam = new Map();
  for (const [key, raw] of entries || []) {
    const parsed = parseMasteryKey(key);
    if (!parsed) continue;
    let ids;
    try { ids = JSON.parse(raw); } catch { continue; }
    if (!Array.isArray(ids)) continue;
    const set = byExam.get(parsed.exam) || new Set();
    for (const id of ids) {
      if (typeof id === "string" && UUID_RE.test(id)) set.add(id.toLowerCase());
    }
    if (set.size) byExam.set(parsed.exam, set);
  }
  return byExam;
}

// availability: Map(exam -> { name, available } | null)
export function buildProgressRows(masteredByExam, availability) {
  const rows = [];
  for (const [exam, ids] of masteredByExam || []) {
    const info = availability?.get(exam);
    const available = Number(info?.available);
    if (!info || !Number.isFinite(available) || available < 1) continue;
    const cleared = Math.min(ids.size, available);
    rows.push({
      exam,
      name: String(info.name || exam),
      cleared,
      available,
      percent: Math.min(100, Math.round((cleared / available) * 100))
    });
  }
  return rows.sort((a, b) => b.cleared - a.cleared || a.name.localeCompare(b.name));
}

export function progressText(row) {
  return `${row.cleared} / ${row.available} · ${row.percent}%`;
}

export function progressLabels(language) {
  return language === "hi"
    ? { title: "आपकी प्रगति", subtitle: "सही हल किए गए प्रश्न", more: (n) => `+${n} और परीक्षाएं` }
    : { title: "Your progress", subtitle: "Questions answered correctly", more: (n) => `+${n} more exams` };
}
