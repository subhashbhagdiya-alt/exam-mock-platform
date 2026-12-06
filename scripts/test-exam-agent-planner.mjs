import assert from "node:assert/strict";
import { buildCalendarDays, buildExamStudyPlan, getDaysUntilExam } from "../lib/exam-agent-planner.mjs";

const today = new Date(2026, 11, 6, 12);
assert.equal(getDaysUntilExam("2026-12-06", today), 0);
assert.equal(getDaysUntilExam("2026-12-07", today), 1);
assert.equal(getDaysUntilExam("2026-12-05", today), -1);

const plan = buildExamStudyPlan({
  examDate: "2026-12-10",
  fromDate: today,
  hoursPerDay: 3,
  topics: [
    { subject: "Maths", name: "Percentage", frequency: 2, verifiedQuestions: 18 },
    { subject: "GK", name: "Constitution", frequency: 8, verifiedQuestions: 24, weak: true },
  ],
});
assert.equal(plan.daysRemaining, 4);
assert.equal(plan.schedule.length, 4);
assert.equal(plan.rankedTopics[0].name, "Constitution");
assert.equal(plan.schedule.at(-1).type, "revision");
assert.equal(plan.schedule[0].questionTarget > 0, true);

const empty = buildExamStudyPlan({ examDate: "2026-12-10", fromDate: today, topics: [] });
assert.match(empty.error, /topic/i);
assert.equal(buildCalendarDays(2026, 11).length, 33);
console.log("Exam agent planner tests passed.");
