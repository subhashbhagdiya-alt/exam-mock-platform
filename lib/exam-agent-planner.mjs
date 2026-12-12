export function getDaysUntilExam(examDate, fromDate = new Date()) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(examDate || ""))) return null;
  const [year, month, day] = examDate.split("-").map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  if (parsed.getUTCFullYear() !== year || parsed.getUTCMonth() !== month - 1 || parsed.getUTCDate() !== day) return null;
  const target = parsed.getTime();
  const today = Date.UTC(fromDate.getFullYear(), fromDate.getMonth(), fromDate.getDate());
  return Math.ceil((target - today) / 86400000);
}

export function applyTopicPerformance(topics = [], performance = []) {
  const latestByTopic = new Map();
  for (const result of performance) {
    const name = String(result?.name || "").trim();
    const subject = String(result?.subject || "General").trim();
    const attempted = Math.floor(Number(result?.attempted));
    const correct = Math.floor(Number(result?.correct));
    if (!name || !Number.isFinite(attempted) || !Number.isFinite(correct) || attempted < 1 || correct < 0 || correct > attempted) continue;
    const key = subject.toLowerCase() + "|" + name.toLowerCase();
    const previous = latestByTopic.get(key);
    if (!previous || String(result.recordedAt || "") >= String(previous.recordedAt || "")) {
      latestByTopic.set(key, { attempted, correct, recordedAt: String(result.recordedAt || "") });
    }
  }
  return topics.map((topic) => {
    const key = String(topic.subject || "General").trim().toLowerCase() + "|" + String(topic.name || "").trim().toLowerCase();
    const result = latestByTopic.get(key);
    if (!result) return { ...topic };
    const accuracy = result.correct / result.attempted * 100;
    const prior = Math.min(100, Math.max(0, Number(topic.mastery ?? 50)));
    const confidence = Math.min(0.7, result.attempted / 20 * 0.7);
    const mastery = Math.round(prior * (1 - confidence) + accuracy * confidence);
    return {
      ...topic,
      mastery,
      weak: result.attempted >= 5 ? accuracy < 60 : Boolean(topic.weak),
      lastPerformance: { attempted: result.attempted, correct: result.correct, accuracy: Math.round(accuracy) },
    };
  });
}
function formatDate(date) {
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")].join("-");
}

function cleanTopic(topic) {
  return {
    name: topic.name.trim(),
    subject: String(topic.subject || "General").trim(),
    frequency: Math.max(0, Number(topic.frequency) || 0),
    verifiedQuestions: Math.max(0, Number(topic.verifiedQuestions) || 0),
    weak: Boolean(topic.weak),
    mastery: Math.min(100, Math.max(0, Number(topic.mastery ?? (topic.weak ? 25 : 50)) || 0)),
  };
}

function rankTopics(topics) {
  const maxFrequency = Math.max(1, ...topics.map((topic) => topic.frequency));
  return topics.map((topic) => {
    const evidenceScore = Math.min(30, (topic.frequency / maxFrequency) * 30);
    const weaknessScore = topic.weak ? 25 : 0;
    const masteryGapScore = ((100 - topic.mastery) / 100) * 25;
    const practiceCoverageScore = Math.min(20, topic.verifiedQuestions / 2);
    const priorityScore = Math.round(evidenceScore + weaknessScore + masteryGapScore + practiceCoverageScore);
    const reasons = [];
    if (topic.frequency > 0) reasons.push(`PYQ signal: ${topic.frequency}`);
    if (topic.weak) reasons.push("marked weak");
    if (topic.mastery < 50) reasons.push("low self-reported mastery");
    if (!topic.verifiedQuestions) reasons.push("verified practice bank missing");
    return {
      ...topic,
      priorityScore,
      scoreBreakdown: {
        pyqEvidence: Math.round(evidenceScore),
        weakTopic: weaknessScore,
        masteryGap: Math.round(masteryGapScore),
        practiceCoverage: Math.round(practiceCoverageScore),
      },
      priorityReason: reasons.length ? reasons.join(" · ") : "balanced syllabus coverage",
      evidenceConfidence: topic.frequency > 0 && topic.verifiedQuestions > 0 ? "medium" : topic.frequency > 0 || topic.verifiedQuestions > 0 ? "limited" : "low",
    };
  }).sort((a, b) => b.priorityScore - a.priorityScore || a.name.localeCompare(b.name));
}

function getStudyBlocks(hours, type, topic, revisionTopics) {
  if (type === "mock") {
    return [
      { label: "Timed mock test", hours: Math.round(hours * 0.65 * 10) / 10 },
      { label: "Answer analysis + error log", hours: Math.round(hours * 0.35 * 10) / 10 },
    ];
  }
  if (type === "final-revision") {
    return [
      { label: "Formulae, facts and short notes", hours: Math.round(hours * 0.4 * 10) / 10 },
      { label: "Previous mistakes + weak areas", hours: Math.round(hours * 0.4 * 10) / 10 },
      { label: "Light recall; avoid new heavy topics", hours: Math.round(hours * 0.2 * 10) / 10 },
    ];
  }
  const revisionHours = revisionTopics.length ? 0.2 : 0.1;
  const learnHours = type === "revision" ? 0.2 : 0.5;
  const practiceHours = 1 - learnHours - revisionHours;
  const first = Math.round(hours * learnHours * 10) / 10;
  const second = Math.round(hours * practiceHours * 10) / 10;
  const third = Math.round((hours - first - second) * 10) / 10;
  return [
    { label: type === "revision" ? "Active recall and topic revision" : "Concept learning + short notes", hours: first },
    { label: "Topic-wise question practice", hours: second },
    { label: revisionTopics.length ? "Spaced revision" : "Recall + error-log review", hours: third },
  ];
}

export function buildExamStudyPlan({ examDate, topics = [], performance = [], hoursPerDay = 3, fromDate = new Date() }) {
  const daysRemaining = getDaysUntilExam(examDate, fromDate);
  if (daysRemaining === null || daysRemaining < 0) {
    return { daysRemaining, schedule: [], error: "Choose a valid exam date today or later." };
  }
  const topicsWithPerformance = applyTopicPerformance(topics, performance);
  const cleanTopics = topicsWithPerformance
    .filter((topic) => topic && typeof topic.name === "string" && topic.name.trim())
    .map(cleanTopic);
  if (!cleanTopics.length) return { daysRemaining, schedule: [], error: "Add at least one syllabus topic." };

  const hours = Math.min(12, Math.max(0.5, Number(hoursPerDay) || 3));
  const ranked = rankTopics(cleanTopics);
  const studyDays = Math.max(1, daysRemaining + 1);
  const start = new Date(fromDate.getFullYear(), fromDate.getMonth(), fromDate.getDate(), 12);
  const studiedAt = new Map();
  const schedule = [];

  for (let dayIndex = 0; dayIndex < studyDays; dayIndex += 1) {
    const date = new Date(start);
    date.setDate(start.getDate() + dayIndex);
    const dateKey = formatDate(date);
    const daysToExam = daysRemaining - dayIndex;
    const isFinalDay = daysToExam === 0;
    const isFinalRevisionWindow = daysToExam > 0 && daysToExam <= 2;
    const isWeeklyMock = !isFinalDay && !isFinalRevisionWindow && dayIndex > 0 && dayIndex % 7 === 6;
    const type = isFinalDay ? "final-revision" : isFinalRevisionWindow ? "revision" : isWeeklyMock ? "mock" : "study";
    const dueRevisions = [];
    for (const [topicName, lastStudied] of studiedAt.entries()) {
      const gap = dayIndex - lastStudied;
      if ([1, 3, 7, 14].includes(gap)) dueRevisions.push(topicName);
    }

    const topic = type === "study" || type === "revision"
      ? ranked[dayIndex % ranked.length]
      : null;
    if (topic && type === "study") studiedAt.set(topic.name, dayIndex);
    const questionTarget = type === "mock"
      ? Math.max(30, Math.round(hours * 15))
      : type === "final-revision"
        ? Math.max(15, Math.round(hours * 8))
        : Math.max(10, Math.round(hours * (topic?.weak ? 15 : 10)));
    const reason = type === "final-revision"
      ? "Exam-eve consolidation: short notes, formulas and error log"
      : type === "revision"
        ? "Consolidate high-priority topics; do not overload with new chapters"
        : type === "mock"
          ? "Weekly timed mock followed by analysis of every mistake"
          : topic?.priorityReason || "Balanced syllabus coverage";

    schedule.push({
      date: dateKey,
      type,
      topic: topic?.name || (type === "mock" ? "Full-length timed mock" : "Full syllabus revision"),
      subject: topic?.subject || "All subjects",
      hours,
      questionTarget,
      reason,
      revisionTopics: dueRevisions,
      blocks: getStudyBlocks(hours, type, topic, dueRevisions),
      checkpoint: type === "mock" ? "Record score, accuracy, time spent and 3 weakest topics" : type === "final-revision" ? "Sleep on time; no new chapter" : "Mark topic mastery after practice",
    });
  }

  const totalQuestions = schedule.reduce((sum, day) => sum + day.questionTarget, 0);
  const totalStudyHours = Math.round(schedule.reduce((sum, day) => sum + day.hours, 0) * 10) / 10;
  const weakTopicCount = ranked.filter((topic) => topic.weak || topic.mastery < 40).length;
  const topicsWithoutVerifiedPractice = ranked.filter((topic) => topic.verifiedQuestions === 0).length;
  const coverageScore = Math.round(ranked.filter((topic) => topic.verifiedQuestions > 0).length / ranked.length * 100);

  return {
    daysRemaining,
    schedule,
    rankedTopics: ranked,
    metrics: {
      totalStudyHours,
      plannedQuestionAttempts: totalQuestions,
      weakTopicCount,
      topicsWithoutVerifiedPractice,
      verifiedPracticeCoveragePercent: coverageScore,
      weeklyMockCount: schedule.filter((day) => day.type === "mock").length,
      revisionDays: schedule.filter((day) => day.type === "revision" || day.type === "final-revision").length,
    },
    guidance: [
      "PYQ frequency is historical evidence, not a prediction of the next paper.",
      "Verified question count measures available practice coverage, not topic importance or mastery.",
      "Update weak/mastery status after each practice session so the next plan can be recalculated.",
      "Use mock-test errors to update weak topics; do not only track the final score.",
    ],
    error: null,
  };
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
