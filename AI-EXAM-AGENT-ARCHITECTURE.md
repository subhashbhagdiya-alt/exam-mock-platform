# AI Exam Agent — Product and Engineering Blueprint

## Product goal

Turn ExamPrep from a question-practice catalogue into an evidence-led preparation assistant. It should help a learner decide what to study today, why that topic matters, how to practise it, when to revise it, and what to change after a mock test.

The system must support MPESB, SSC, RRB and other exam tracks without assuming every exam has the same syllabus, pattern, language, duration or marking scheme.

## Agent responsibilities

1. **Exam Calendar Agent** — stores exam events, application/form deadlines, admit-card reminders and date changes. Exam date and official notice URL must be separate fields; an estimated date must never be shown as confirmed.
2. **Syllabus Mapping Agent** — maps official syllabus units to ExamPrep subjects/topics, tracks unmapped syllabus sections and shows the source/version/date of the syllabus.
3. **PYQ Evidence Agent** — aggregates actual previous-year questions by topic, subject, year, exam shift and source. It reports sample size and recency; it does not claim that past frequency predicts the next paper.
4. **Priority Agent** — ranks topics using PYQ evidence, learner mastery, weak-topic flags, syllabus weight (when officially published), verified practice availability and time remaining. Every score must be explainable.
5. **Practice Agent** — selects questions from the correct exam/track and topic, balances difficulty, avoids duplicates, and preserves the distinction between official PYQ, verified curated question and AI-generated practice.
6. **Revision Agent** — schedules active recall and spaced revision (initial checkpoints: 1, 3, 7 and 14 days), then adapts intervals based on recall accuracy.
7. **Mock Analysis Agent** — analyses accuracy, time per question, unattempted questions, negative marks (only when the exam has them), subject/topic errors and repeated mistake types.
8. **Daily Mentor Agent** — turns the plan into manageable daily blocks, tracks completion, recommends recovery when a day is missed and protects final revision time.

## Core learner workflow

1. Choose an exam track and add the exam date.
2. Import or enter the syllabus; confirm every unit and topic.
3. Run a diagnostic test to estimate current mastery rather than relying only on self-rating.
4. Review the topic-priority list and the evidence behind each recommendation.
5. Follow daily learning, question-practice and revision blocks.
6. Take scheduled sectional/full mocks.
7. Review the error log and update mastery automatically only when supported by attempt data.
8. Recalculate the plan after a missed day, exam-date change or new mock result.

## Important data model

- **ExamEvent:** exam/track ID, exam name, confirmed or tentative date, official notice URL, timezone, application/admit-card milestones.
- **SyllabusNode:** exam ID, subject, topic, parent unit, official syllabus reference, syllabus version, mapped/unmapped status.
- **QuestionEvidence:** question ID, source type, source name/URL, exam year/shift, verification state, subject/topic, language, difficulty.
- **LearnerTopicState:** mastery estimate, confidence, attempts, correct/incorrect/unanswered counts, last practiced, next revision due, weak flag.
- **StudyTask:** date, topic, task type, planned minutes, actual minutes, question target, completion state and reschedule reason.
- **MockAttempt:** score, accuracy, time, negative marks where applicable, topic-level errors and answer review.
- **ErrorLog:** concept gap, careless error, misread question, time pressure, guessed answer or knowledge gap.

## Scoring and recommendation rules

- Keep raw evidence counts visible beside any score.
- A topic with zero recorded PYQs is **unknown**, not automatically low priority.
- A large verified question bank indicates practice availability, not syllabus weight or guaranteed importance.
- Self-reported mastery is provisional; diagnostic and mock performance should gradually replace it.
- If official syllabus weightage is unavailable, do not invent percentages.
- Show a confidence label and reason for every priority recommendation.
- Let the learner override a recommendation and record why.
- Reserve time for revision, mock analysis and rest; do not fill every available hour with new chapters.

## Question integrity and AI safety

- Official PYQs must retain source, year/shift and verification metadata.
- Verified curated questions must never be relabelled as official PYQs.
- AI-generated questions must be visibly labelled **AI practice — unverified** until a reviewer verifies factual correctness, answer key and explanation.
- Never invent a source URL, exam year, shift, official syllabus weight or paper trend.
- Deduplicate bilingual/near-duplicate questions and flag uncertain answer keys for review.
- Treat uploaded PDFs and extracted text as untrusted input; validate file type/size and sanitize rendered text.
- Never expose server-side AI keys in the browser. Apply request limits, bounded output, timeout handling and provider fallback.
- If AI is unavailable, the deterministic planner and verified question bank must continue working.

## Scheduling rules

- Use the learner's local date/timezone consistently.
- Schedule learning, retrieval practice, spaced revision and mock analysis as separate task types.
- If a day is missed, rebalance remaining work instead of silently dropping the topic.
- Keep the last 1–2 days for consolidation and error-log review; avoid introducing large new topics on the final day.
- Respect daily study-hour limits and make block durations add up exactly to the chosen total.
- Avoid scheduling the same topic repeatedly while other syllabus topics remain untouched unless evidence or learner weakness justifies it.

## Progress and analytics

Track syllabus coverage, topics mastered, revision due/overdue, question attempts, accuracy, average time, mock score trend and repeated error categories. Show progress separately for syllabus coverage and question-bank coverage; they are not the same metric.

## Privacy, reliability and accessibility

- Current preview stores the calendar in browser localStorage only. This is device/browser-specific and is not cloud backup.
- Before cloud sync, add authenticated user ownership, row-level security, export/delete controls and conflict-safe sync.
- Make Hindi and English labels/questions first-class, not machine-translated afterthoughts.
- Keep the UI mobile-first, keyboard accessible and usable on low-bandwidth connections.
- Preserve a deterministic fallback if AI quotas are exhausted or the network is unavailable.

## Delivery phases

- **Phase 1 — deterministic foundation:** calendar, syllabus inputs, explainable priority, study blocks, revision checkpoints, mock milestones and local persistence.
- **Phase 2 — evidence intelligence:** complete syllabus mapping, PYQ year/shift analytics, provenance-aware topic frequency and confidence scoring.
- **Phase 3 — adaptive learner model:** diagnostic mastery, attempt history, error log, completion tracking and plan recalculation.
- **Phase 4 — AI agents:** bounded syllabus/PYQ analysis, bilingual practice generation and mentor explanations using existing provider abstraction.
- **Phase 5 — secure sync and release:** authenticated cloud persistence, RLS, rate limits, observability, accessibility checks and production rollout.

## Current implementation boundary

The current AI Exam Agent branch implements the Phase 1 planner foundation and a portion of the evidence integration using existing ExamPrep question-bank signals. It does not yet provide full AI agent orchestration, authenticated cloud calendar sync, automatic mock-result ingestion or complete official syllabus mapping. These must be built and tested before calling the feature a complete AI exam-preparation system.
