export function getDaysUntilExam(examDate, fromDate = new Date()) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(examDate || ""))) return null;
  const [year, month, day] = examDate.split("-").map(Number);
  const target = Date.UTC(year, month - 1, day);
  const today = Date.UTC(fromDate.getFullYear(), fromDate.getMonth(), fromDate.getDate());
  return Math.ceil((target - today) / 86400000);
}

export function buildExamStudyPlan({ examDate, topics = [], hoursPerDay = 3, fromDate = new Date() }) {
  const daysRemaining = getDaysUntilExam(examDate, fromDate);
  if (daysRemaining === null || daysRemaining < 0) {
    return { daysRemaining, schedule: [], error: "Choose a valid exam date today or later." };
  }
  const cleanTopics = topics
    .filter((topic) => topic && typeof topic.name === "string" && topic.name.trim())
    .map((topic) => ({
      name: topic.name.trim(),
      subject: String(topic.subject || "General").trim(),
      frequency: Math.max(0, Number(topic.frequency) || 0),
      verifiedQuestions: Math.max(0, Number(topic.verifiedQuestions) || 0),
      weak: Boolean(topic.weak),
    }));
  if (!cleanTopics.length) return { daysRemaining, schedule: [], error: "Add at least one syllabus topic." };

  const studyDays = Math.max(1, daysRemaining);
  const hours = Math.min(12, Math.max(0.5, Number(hoursPerDay) || 3));
  const ranked = cleanTopics.map((topic) => ({
    ...topic,
    priorityScore: 1 + topic.frequency * 2 + (topic.weak ? 4 : 0) + Math.min(3, topic.verifiedQuestions / 10),
  })).sort((a, b) => b.priorityScore - a.priorityScore);

  const schedule = [];
  const start = new Date(fromDate.getFullYear(), fromDate.getMonth(), fromDate.getDate(), 12);
  const totalSlots = Math.max(1, studyDays);
  for (let dayIndex = 0; dayIndex < totalSlots; dayIndex += 1) {
    const date = new Date(start);
    date.setDate(start.getDate() + dayIndex);
    const isFinalDay = dayIndex === totalSlots - 1 && daysRemaining > 0;
    const topic = isFinalDay ? null : ranked[dayIndex % ranked.length];
    schedule.push({
      date: [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")].join("-"),
      type: isFinalDay ? "revision" : dayIndex % 4 === 3 ? "practice" : "study",
      topic: topic?.name || "Full syllabus revision",
      subject: topic?.subject || "All subjects",
      hours,
      questionTarget: isFinalDay ? Math.max(20, Math.round(hours * 12)) : Math.max(10, Math.round(hours * (topic?.weak ? 15 : 10))),
      reason: isFinalDay ? "Final revision and timed mock test" : topic?.weak ? "Weak topic gets extra revision time" : topic?.frequency ? "Prioritized using your PYQ frequency input" : "Balanced syllabus coverage",
    });
  }
  return { daysRemaining, schedule, rankedTopics: ranked, error: null };
}

export function buildCalendarDays(year, month) {
  const first = new Date(year, month, 1);
  const offset = first.getDay();
  const count = new Date(year, month + 1, 0).getDate();
  return [
    ...Array.from({ length: offset }, () => null),
    ...Array.from({ length: count }, (_, index) => index + 1),
  ];
}
