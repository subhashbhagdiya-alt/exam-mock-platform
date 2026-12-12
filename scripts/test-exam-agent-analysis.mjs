import assert from "node:assert/strict";
import { buildExamAgentPrompt, validateExamAgentInput, validateExamAgentOutput } from "../lib/exam-agent-analysis.mjs";

const input = validateExamAgentInput({ examName: "MPESB Group 4", examDate: "2026-12-20", topics: [{ subject: "Maths", name: "Percentage", frequency: 8, verifiedQuestions: 20, mastery: 30, weak: true }, { subject: "GK", name: "Constitution", frequency: 0, verifiedQuestions: 0 }] });
assert.equal(input.topics.length, 2);
assert.equal(input.topics[0].mastery, 30);
assert.equal(input.examDate, "2026-12-20");
assert.match(buildExamAgentPrompt(input), /NOT official PYQs/);
assert.match(buildExamAgentPrompt(input), /historical signals only/);
assert.throws(() => validateExamAgentInput({ examName: "Test", topics: [] }), /between 1 and 80/);
assert.throws(() => validateExamAgentInput({ examName: "Test", topics: Array.from({ length: 81 }, (_, i) => ({ name: "Topic " + i })) }), /between 1 and 80/);
assert.throws(() => validateExamAgentInput({ examName: "Test", topics: [{ name: "" }] }), /needs a name/);
assert.equal(validateExamAgentInput({ examName: "Test", examDate: "tomorrow", topics: [{ name: "Algebra" }] }).examDate, null);

const output = validateExamAgentOutput({
  overview: "Evidence-led review",
  important_caveats: ["No official weightage supplied"],
  topic_analysis: [
    { subject: "Maths", topic: "Percentage", priority: "high", reason_hi: "कमजोर विषय", reason_en: "Weak topic", evidence_basis: "weakness", confidence: "medium", next_action_hi: "अभ्यास करें", next_action_en: "Practise questions" },
    { subject: "Unknown", topic: "Invented topic", priority: "high", confidence: "high" }
  ],
  study_strategy_hi: ["पहले अवधारणा पढ़ें"],
  study_strategy_en: ["Review concepts first"],
  practice_questions: [
    { question_hi: "25 का 20% कितना है?", question_en: "What is 20% of 25?", options_hi: ["2","5","10","20"], options_en: ["2","5","10","20"], answer_index: 1, explanation_hi: "25 × 0.2 = 5", explanation_en: "25 × 0.2 = 5", topic: "Percentage", difficulty: "easy" },
    { question_hi: "Bad question", question_en: "Bad question", options_hi: ["A"], options_en: ["A"], answer_index: 0, explanation_hi: "", explanation_en: "", topic: "Percentage" },
    { question_hi: "Out of syllabus", question_en: "Out of syllabus", options_hi: ["A","B","C","D"], options_en: ["A","B","C","D"], answer_index: 0, explanation_hi: "x", explanation_en: "x", topic: "Invented topic" }
  ]
}, input.topics);
assert.equal(output.topic_analysis.length, 1, "out-of-syllabus topic is removed");
assert.equal(output.practice_questions.length, 1, "malformed and out-of-syllabus questions are removed");
assert.equal(output.practice_questions[0].source_type, "ai_generated_unverified");
assert.match(output.question_notice, /not official PYQs/);
assert.throws(() => validateExamAgentOutput({ topic_analysis: [] }, input.topics), /usable topic analysis/);
console.log("Exam agent AI analysis validation tests passed.");