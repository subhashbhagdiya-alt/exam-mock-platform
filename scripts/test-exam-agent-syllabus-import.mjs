import assert from "node:assert/strict";
import { MAX_SYLLABUS_PDF_BYTES, validateExtractedSyllabus, validateSyllabusPdfBase64 } from "../lib/exam-agent-syllabus-import.mjs";

assert.equal(MAX_SYLLABUS_PDF_BYTES, 3 * 1024 * 1024);
const validPdf = Buffer.from("%PDF-1.7\\n").toString("base64");
assert.equal(validateSyllabusPdfBase64(validPdf).subarray(0, 5).toString("ascii"), "%PDF-");
assert.throws(() => validateSyllabusPdfBase64(""), /empty/i);
assert.throws(() => validateSyllabusPdfBase64(Buffer.from("not pdf").toString("base64")), /valid PDF/i);
assert.throws(() => validateSyllabusPdfBase64("%%%"), /encoding/i);
assert.throws(() => validateSyllabusPdfBase64("Zh=="), /encoding/i);
assert.throws(() => validateSyllabusPdfBase64(Buffer.alloc(MAX_SYLLABUS_PDF_BYTES + 1, 65).toString("base64")), /3 MB/i);

const safe = validateExtractedSyllabus({ topics: [
  { subject: "Maths", name: "Percentage" },
  { subject: "Maths", name: "Percentage" },
  { subject: "GK", name: "Indian Constitution" },
  { subject: "Maths", name: "" }
] });
assert.equal(safe.topics.length, 2);
assert.equal(safe.topics[0].frequency, 0);
assert.equal(safe.topics[0].verifiedQuestions, 0);
assert.equal(safe.topics[0].mastery, 50);
assert.equal(safe.topics[0].evidence, "pdf-syllabus-unverified");
assert.throws(() => validateExtractedSyllabus({ topics: [] }), /readable syllabus/i);
assert.equal(validateExtractedSyllabus({ topics: Array.from({ length: 85 }, (_, index) => ({ subject: "S", name: "Topic " + index })) }).topics.length, 80);
console.log("AI syllabus PDF import validation tests passed.");
