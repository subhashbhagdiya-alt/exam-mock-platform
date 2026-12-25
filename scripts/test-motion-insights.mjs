import assert from "node:assert/strict";
import { parseSubjectLabel, levelFor, buildSubjectInsight, shouldCelebrate } from "../lib/motion-insights.mjs";

assert.deepEqual(parseSubjectLabel("3/5 · 60%"), { correct: 3, total: 5, pct: 60 });
assert.deepEqual(parseSubjectLabel("0 / 4 · 0 %"), { correct: 0, total: 4, pct: 0 });
assert.equal(parseSubjectLabel("no numbers"), null);
assert.equal(parseSubjectLabel("1/0 · 0%"), null);
assert.equal(parseSubjectLabel(undefined), null);

assert.equal(levelFor(100), "strong");
assert.equal(levelFor(75), "strong");
assert.equal(levelFor(74), "mid");
assert.equal(levelFor(40), "mid");
assert.equal(levelFor(39), "weak");

assert.equal(buildSubjectInsight([], false), null);
assert.equal(buildSubjectInsight([{ name: "GK", correct: 1, total: 2, pct: 50 }], false), null);

const mixed = buildSubjectInsight([
  { name: "Maths", correct: 1, total: 5, pct: 20 },
  { name: "GK", correct: 4, total: 5, pct: 80 },
  { name: "Hindi", correct: 3, total: 5, pct: 60 }
], false);
assert.equal(mixed.parts[0].name, "GK");
assert.equal(mixed.parts[1].name, "Maths");
assert.equal(mixed.parts[1].kind, "weak");
assert.match(mixed.tip, /Maths/);

const hindi = buildSubjectInsight([
  { name: "Maths", correct: 1, total: 5, pct: 20 },
  { name: "GK", correct: 4, total: 5, pct: 80 }
], true);
assert.equal(hindi.parts[0].label, "सबसे मजबूत");
assert.match(hindi.tip, /Maths/);
assert.notEqual(hindi.signature, buildSubjectInsight([
  { name: "Maths", correct: 1, total: 5, pct: 20 },
  { name: "GK", correct: 4, total: 5, pct: 80 }
], false).signature);

const strong = buildSubjectInsight([
  { name: "A", correct: 5, total: 5, pct: 100 },
  { name: "B", correct: 4, total: 5, pct: 80 }
], false);
assert.equal(strong.parts[1].kind, "mid");
assert.match(strong.tip, /strong/);

const tied = buildSubjectInsight([
  { name: "A", correct: 2, total: 4, pct: 50 },
  { name: "B", correct: 2, total: 4, pct: 50 }
], false);
assert.equal(tied.parts.length, 1);

assert.equal(shouldCelebrate(80), true);
assert.equal(shouldCelebrate(79), false);
assert.equal(shouldCelebrate(NaN), false);

console.log("motion insights tests passed");
