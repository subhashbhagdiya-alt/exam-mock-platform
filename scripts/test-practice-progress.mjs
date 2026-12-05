import assert from "node:assert/strict";
import { buildProgressRows, collectMasteredByExam, parseMasteryKey, progressLabels, progressText } from "../lib/practice-progress.mjs";

const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

// --- key parsing ---
assert.deepEqual(parseMasteryKey("exam_prep_mastered_questions_v2_guest_mpesb-police_all_all"), { userId: "guest", exam: "mpesb-police" });
assert.deepEqual(parseMasteryKey("exam_prep_mastered_questions_v2_0b9c-user_ssc-cgl-2026_गणित_प्रतिशत"), { userId: "0b9c-user", exam: "ssc-cgl-2026" });
assert.deepEqual(parseMasteryKey("exam_prep_mastered_questions_guest_rrb-group-d_all_all"), { userId: "guest", exam: "rrb-group-d" }, "legacy v1 keys still count");
assert.equal(parseMasteryKey("exam_prep_mastered_questions_v2_guest_all_all_all"), null, "no exam, no card");
assert.equal(parseMasteryKey("exam_prep_seen_questions_guest_x_all_all"), null);
assert.equal(parseMasteryKey("exam_prep_language"), null);
assert.equal(parseMasteryKey(undefined), null);

// --- collecting: union across subject/topic keys, duplicates and junk ignored ---
const entries = [
  ["exam_prep_mastered_questions_v2_guest_exam-a_all_all", JSON.stringify([id(1), id(2), id(3)])],
  ["exam_prep_mastered_questions_v2_guest_exam-a_math_percent", JSON.stringify([id(3), id(4), "not-a-uuid", 7])],
  ["exam_prep_mastered_questions_v2_guest_exam-b_all_all", JSON.stringify([id(10)])],
  ["exam_prep_mastered_questions_v2_guest_exam-c_all_all", "{broken json"],
  ["exam_prep_mastered_questions_v2_guest_exam-d_all_all", JSON.stringify({ not: "an array" })],
  ["exam_prep_theme", "dark"]
];
const mastered = collectMasteredByExam(entries);
assert.deepEqual([...mastered.keys()].sort(), ["exam-a", "exam-b"]);
assert.equal(mastered.get("exam-a").size, 4, "union of both exam-a keys, one valid uuid per id");

// --- rows: percentage, clamping, sorting, missing availability ---
const availability = new Map([
  ["exam-a", { name: "Exam A", available: 8 }],
  ["exam-b", { name: "Exam B", available: 1 }]
]);
let rows = buildProgressRows(mastered, availability);
assert.deepEqual(rows.map((r) => [r.exam, r.cleared, r.available, r.percent]), [["exam-a", 4, 8, 50], ["exam-b", 1, 1, 100]]);
assert.equal(progressText(rows[0]), "4 / 8 · 50%");

// mastered ids that no longer exist in the bank can never push past 100 %
rows = buildProgressRows(new Map([["exam-a", new Set([id(1), id(2), id(3)])]]), new Map([["exam-a", { name: "A", available: 2 }]]));
assert.deepEqual([rows[0].cleared, rows[0].percent], [2, 100]);

// unknown availability, zero available and null entries produce no row
assert.deepEqual(buildProgressRows(mastered, new Map()), []);
assert.deepEqual(buildProgressRows(mastered, new Map([["exam-a", null], ["exam-b", { name: "B", available: 0 }]])), []);
assert.deepEqual(buildProgressRows(undefined, undefined), []);

// rounding: 1 of 3 is 33 %, 2 of 3 is 67 %
rows = buildProgressRows(new Map([["x", new Set([id(1)])], ["y", new Set([id(1), id(2)])]]), new Map([["x", { name: "X", available: 3 }], ["y", { name: "Y", available: 3 }]]));
assert.deepEqual(rows.map((r) => r.percent), [67, 33]);

// --- labels ---
assert.equal(progressLabels("hi").title, "आपकी प्रगति");
assert.equal(progressLabels("en").title, "Your progress");
assert.match(progressLabels("en").more(2), /2 more/);
console.log("Practice progress tests passed.");
