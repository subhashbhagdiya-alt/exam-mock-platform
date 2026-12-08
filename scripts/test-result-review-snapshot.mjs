import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const [route, page, migration] = await Promise.all([
  readFile(new URL("../app/api/results/route.js", import.meta.url), "utf8"),
  readFile(new URL("../app/page.jsx", import.meta.url), "utf8"),
  readFile(new URL("../supabase/migrations/20261208090000_add_result_review_snapshot.sql", import.meta.url), "utf8")
]);

assert.match(route, /review_snapshot/);
assert.match(route, /question_hi,question_en,options,explanation_hi,explanation_en,subject,topic/);
assert.match(route, /reviewSnapshotQuestions/);
assert.match(route, /optionOrders/);
assert.match(route, /answer_index: Number\(question\.answer_index\)/);
assert.match(page, /function openHistoricalResult\(item\)/);
assert.match(page, /question\.answer_index === null \|\| question\.answer_index === undefined/);
assert.match(page, /originalReview\.answer !== null && originalReview\.answer !== undefined/);
assert.match(page, /onClick=\{\(\) => openHistoricalResult\(h\)\}/);
assert.match(page, /This result was saved in an older format/);
assert.match(migration, /add column if not exists review_snapshot jsonb/i);

console.log("Historical result review snapshot checks passed.");
