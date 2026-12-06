import assert from "node:assert/strict";
import { buildCalendarDays, buildExamStudyPlan, getDaysUntilExam } from "../lib/exam-agent-planner.mjs";

const today = new Date(2026, 11, 6, 12);
assert.equal(getDaysUntilExam("2026-12-06", today), 0);
assert.equal(getDaysUntilExam("2026-12-07", today), 1);
assert.equal(getDaysUntilExam("2026-12-05", today), -1);

const plan = buildExamStudyPlan({
  examDate: "2026-12-20",
  fromDate: today,
  hoursPerDay: 3,
  topics: [
    { subject: "Maths", name: "Percentage", frequency: 2, verifiedQuestions: 18, mastery: 60 },
    { subject: "GK", name: "Constitution", frequency: 8, verifiedQuestions: 24, weak: true, mastery: 20 },
    { subject: "Science", name: "Physics", frequency: 0, verifiedQuestions: 0, mastery: 35 },
  ],
});
assert.equal(plan.daysRemaining, 14);
assert.equal(plan.schedule.length, 15);
assert.equal(plan.rankedTopics[0].name, "Constitution");
assert.equal(plan.rankedTopics[0].scoreBreakdown.weakTopic, 25);
assert.equal(plan.rankedTopics[0].evidenceConfidence, "medium");
assert.equal(plan.schedule[0].type, "study");
assert.equal(plan.schedule[0].blocks.reduce((sum, block) => sum + block.hours, 0), 3);
assert.equal(plan.schedule.some((day) => day.type === "mock"), true);
assert.equal(plan.schedule.at(-1).type, "final-revision");
assert.equal(plan.schedule.at(-1).checkpoint.includes("Sleep"), true);
assert.equal(plan.metrics.totalStudyHours, 45);
assert.equal(plan.metrics.topicsWithoutVerifiedPractice, 1);
assert.equal(plan.metrics.verifiedPracticeCoveragePercent, 67);
assert.equal(plan.metrics.weeklyMockCount, 1);
assert.equal(plan.guidance.some((item) => item.includes("not a prediction")), true);

const examToday = buildExamStudyPlan({
  examDate: "2026-12-06",
  fromDate: today,
  topics: [{ name: "Reasoning" }],
});
assert.equal(examToday.schedule.length, 1);
assert.equal(examToday.schedule[0].type, "final-revision");

const shortSession = buildExamStudyPlan({
  examDate: "2026-12-07",
  fromDate: today,
  hoursPerDay: 0.5,
  topics: [{ name: "Reasoning", mastery: 40 }],
});
assert.equal(shortSession.schedule[0].blocks.reduce((sum, block) => sum + block.hours, 0), 0.5);

const empty = buildExamStudyPlan({ examDate: "2026-12-10", fromDate: today, topics: [] });
assert.match(empty.error, /topic/i);
assert.equal(buildCalendarDays(2026, 11).length, 33);
console.log("Exam agent planner tests passed.");
