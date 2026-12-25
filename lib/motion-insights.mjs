export const STRONG_FROM = 75;
export const MID_FROM = 40;

export function parseSubjectLabel(text) {
  const match = String(text || "").match(/(\d+)\s*\/\s*(\d+)\s*[·•|-]\s*(\d+)\s*%/);
  if (!match) return null;
  const correct = Number(match[1]);
  const total = Number(match[2]);
  const pct = Number(match[3]);
  if (!Number.isFinite(correct) || !Number.isFinite(total) || !Number.isFinite(pct) || total <= 0) return null;
  return { correct, total, pct: Math.min(100, Math.max(0, pct)) };
}

export function levelFor(pct) {
  if (pct >= STRONG_FROM) return "strong";
  if (pct >= MID_FROM) return "mid";
  return "weak";
}

export function buildSubjectInsight(rows, hi = false) {
  const valid = (Array.isArray(rows) ? rows : []).filter(row => row && row.name && row.total > 0);
  if (valid.length < 2) return null;
  const sorted = [...valid].sort((a, b) => b.pct - a.pct || b.total - a.total || a.name.localeCompare(b.name));
  const strong = sorted[0];
  const weak = sorted[sorted.length - 1];
  const allStrong = weak.pct >= STRONG_FROM;
  const sameScore = strong.pct === weak.pct;
  const parts = [{
    kind: "strong",
    label: hi ? "सबसे मजबूत" : "Strongest",
    name: strong.name,
    value: strong.pct + "%"
  }];
  if (!sameScore) parts.push({
    kind: allStrong ? "mid" : "weak",
    label: allStrong ? (hi ? "सबसे कम स्कोर" : "Lowest") : (hi ? "पहले सुधारें" : "Focus first"),
    name: weak.name,
    value: weak.pct + "%"
  });
  const tip = allStrong
    ? (hi ? "सभी विषय मजबूत हैं — speed और accuracy बनाए रखें।" : "All subjects look strong — keep up your speed and accuracy.")
    : (hi ? "अगले टेस्ट से पहले " + weak.name + " के गलत सवाल दोबारा पढ़ें।" : "Re-read your wrong answers in " + weak.name + " before the next test.");
  return { parts, tip, signature: parts.map(p => p.kind + p.name + p.value).join("|") + "|" + (hi ? "hi" : "en") };
}

export function shouldCelebrate(accuracy) {
  return Number.isFinite(accuracy) && accuracy >= 80;
}
