"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { createClient } from "@supabase/supabase-js";
import { ArrowLeft, BookOpen, BrainCircuit, CalendarDays, CheckCircle2, ChevronLeft, ChevronRight, Clock3, Plus, RefreshCw, Target, Trash2 } from "lucide-react";
import { buildCalendarDays, buildExamStudyPlan } from "../../lib/exam-agent-planner.mjs";
import "./agent.css";

const STORAGE_KEY = "exam-prep-ai-agent-exams-v1";
const supabaseBrowser = typeof window !== "undefined" && process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ? createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) : null;
const today = () => {
  const date = new Date();
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")].join("-");
};
const monthLabel = (year, month) => new Date(year, month, 1).toLocaleDateString("en-IN", { month: "long", year: "numeric" });

export default function ExamAgentPage() {
  const [tracks, setTracks] = useState([]);
  const [loadingTracks, setLoadingTracks] = useState(true);
  const [trackError, setTrackError] = useState("");
  const [events, setEvents] = useState([]);
  const [selectedId, setSelectedId] = useState("");
  const [examName, setExamName] = useState("");
  const [examSlug, setExamSlug] = useState("");
  const [examDate, setExamDate] = useState("");
  const [hours, setHours] = useState("3");
  const [topicText, setTopicText] = useState("");
  const [month, setMonth] = useState(() => new Date().getMonth());
  const [year, setYear] = useState(() => new Date().getFullYear());
  const [saved, setSaved] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState("");
  const [aiResult, setAiResult] = useState(null);
  const [practiceAnswers, setPracticeAnswers] = useState({});
  const [syllabusPreview, setSyllabusPreview] = useState([]);
  const [syllabusSelected, setSyllabusSelected] = useState([]);
  const [syllabusLoading, setSyllabusLoading] = useState(false);
  const [syllabusError, setSyllabusError] = useState("");
  const [performanceDraft, setPerformanceDraft] = useState("");
  const [performanceError, setPerformanceError] = useState("");

  useEffect(() => {
    let active = true;
    const storageFrame = window.requestAnimationFrame(() => {
      try {
        const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
        if (active && Array.isArray(stored)) {
          setEvents(stored);
          if (stored[0]) setSelectedId(stored[0].id);
        }
      } catch { if (active) setEvents([]); }
    });
    fetch("/api/job-tracks")
      .then((response) => { if (!response.ok) throw new Error("Exam catalogue is temporarily unavailable."); return response.json(); })
      .then((payload) => setTracks(Array.isArray(payload.data) ? payload.data : []))
      .catch((error) => setTrackError(error.message))
      .finally(() => { if (active) setLoadingTracks(false); });
    return () => { active = false; window.cancelAnimationFrame(storageFrame); };
  }, []);

  const selected = events.find((item) => item.id === selectedId) || null;
  const plan = useMemo(() => selected ? buildExamStudyPlan({
    examDate: selected.date,
    hoursPerDay: selected.hours,
    topics: selected.topics,
    performance: selected.performance || [],
  }) : null, [selected]);
  const calendarDays = useMemo(() => buildCalendarDays(year, month), [year, month]);
  const eventByDate = useMemo(() => new Map(events.map((item) => [item.date, item])), [events]);

  function persist(next) {
    setEvents(next);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    setSaved(true);
    window.setTimeout(() => setSaved(false), 1800);
  }

  function chooseTrack(value) {
    setExamSlug(value);
    const track = tracks.find((item) => item.exam_slug === value);
    if (!track) return;
    setExamName(track.name_en || track.name_hi || track.exam_board || value);
    const signals = Array.isArray(track.analysis_candidates) ? track.analysis_candidates : [];
    const sourceTopics = signals.length ? signals.map((item) => ({
      subject: item.subject,
      name: item.topic,
      frequency: item.pyq_paper_count || item.pyq_question_count || 0,
      verifiedQuestions: item.question_count || 0,
      weak: false,
      evidence: item.signal_type,
    })) : (track.topics || []).map((topic) => ({
      subject: "General",
      name: topic,
      frequency: 0,
      verifiedQuestions: 0,
      weak: false,
      evidence: "not-ranked",
    }));
    setTopicText(sourceTopics.map((item) => [item.subject, item.name, item.frequency, item.verifiedQuestions, item.weak ? "true" : "false"].join(" | ")).join("\n"));
  }

  function addExam(event) {
    event.preventDefault();
    if (!examName.trim() || !examDate) return;
    const topics = topicText.split("\n").map((line) => {
      const [subject, name, frequency, verifiedQuestions, weak, mastery] = line.split("|").map((part) => part.trim());
      return { subject: subject || "General", name, frequency: Number(frequency) || 0, verifiedQuestions: Number(verifiedQuestions) || 0, weak: weak === "true" || weak === "1", mastery: mastery === undefined || mastery === "" ? (weak === "true" || weak === "1" ? 25 : 50) : Math.min(100, Math.max(0, Number(mastery) || 0)) };
    }).filter((item) => item.name);
    if (!topics.length) return;
    const id = typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : String(Date.now());
    const entry = { id, name: examName.trim(), slug: examSlug, date: examDate, hours: Number(hours) || 3, topics, createdAt: new Date().toISOString() };
    const next = [...events.filter((item) => item.date !== entry.date || item.name !== entry.name), entry].sort((a, b) => a.date.localeCompare(b.date));
    persist(next);
    setSelectedId(id);
    setMonth(Number(examDate.slice(5, 7)) - 1);
    setYear(Number(examDate.slice(0, 4)));
  }

  async function runAiAnalysis() {
    if (!selected) return;
    setAiLoading(true);
    setAiError("");
    setAiResult(null);
    setPracticeAnswers({});
    try {
      if (!supabaseBrowser) throw new Error("Login service is not configured in this build.");
      const { data, error } = await supabaseBrowser.auth.getSession();
      if (error || !data?.session?.access_token) throw new Error("AI analysis ke liye pehle login karein.");
      const response = await fetch("/api/agent/analyze", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: "Bearer " + data.session.access_token },
        body: JSON.stringify({ examName: selected.name, examDate: selected.date, topics: selected.topics })
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "AI analysis failed.");
      setAiResult({ examId: selected.id, result: payload.result });
    } catch (error) {
      setAiError({ examId: selected.id, message: error.message || "AI analysis failed. Please try again." });
    } finally {
      setAiLoading(false);
    }
  }

  async function importSyllabusPdf(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    setSyllabusError("");
    setSyllabusPreview([]);
    setSyllabusSelected([]);
    if (!file) return;
    if (!file.name.toLowerCase().endsWith(".pdf") || (file.type && !["application/pdf", "application/octet-stream", "binary/octet-stream"].includes(file.type))) {
      setSyllabusError("Sirf PDF syllabus file select karein.");
      return;
    }
    if (file.size > 3 * 1024 * 1024) {
      setSyllabusError("PDF 3 MB ya usse chhoti honi chahiye.");
      return;
    }
    setSyllabusLoading(true);
    try {
      const base64 = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || "").split(",")[1] || "");
        reader.onerror = () => reject(new Error("PDF read nahi ho saki."));
        reader.readAsDataURL(file);
      });
      if (!base64) throw new Error("PDF file empty hai.");
      if (!supabaseBrowser) throw new Error("Login service configured nahi hai.");
      const { data, error } = await supabaseBrowser.auth.getSession();
      if (error || !data?.session?.access_token) throw new Error("PDF import ke liye pehle login karein.");
      const response = await fetch("/api/agent/syllabus-import", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: "Bearer " + data.session.access_token },
        body: JSON.stringify({ fileBase64: base64 })
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Syllabus extraction failed.");
      setSyllabusPreview(payload.topics || []);
      setSyllabusSelected((payload.topics || []).map((_, index) => index));
    } catch (error) {
      setSyllabusError(error.message || "PDF syllabus import failed.");
    } finally {
      setSyllabusLoading(false);
    }
  }

  function applySyllabusTopics() {
    const additions = syllabusPreview.filter((_, index) => syllabusSelected.includes(index));
    if (!additions.length) return;
    const existing = topicText.trim();
    const lines = additions.map((item) => [item.subject, item.name, 0, 0, "false", 50].join(" | "));
    setTopicText([existing, ...lines].filter(Boolean).join("\n"));
    setSyllabusPreview([]);
    setSyllabusSelected([]);
  }

  function saveTopicPerformance() {
    if (!selected) return;
    setPerformanceError("");
    const lines = performanceDraft.split("\n").map((line) => line.trim()).filter(Boolean);
    if (!lines.length || lines.length > 100) {
      setPerformanceError("1 se 100 topic-result lines enter karein.");
      return;
    }
    const records = [];
    for (const [index, line] of lines.entries()) {
      const [subject, name, attemptedText, correctText] = line.split("|").map((part) => part.trim());
      const attempted = Number(attemptedText);
      const correct = Number(correctText);
      if (!name || !Number.isInteger(attempted) || !Number.isInteger(correct) || attempted < 1 || attempted > 1000 || correct < 0 || correct > attempted) {
        setPerformanceError("Line " + (index + 1) + " galat hai. Format: Subject | Topic | Attempted | Correct (attempted 1–1000).");
        return;
      }
      const topic = selected.topics.find((item) => item.name.toLowerCase() === name.toLowerCase() && String(item.subject || "General").toLowerCase() === String(subject || "General").toLowerCase());
      if (!topic) {
        setPerformanceError("Line " + (index + 1) + ": topic saved syllabus mein nahi mila. Subject aur topic name exact rakhein.");
        return;
      }
      records.push({ subject: topic.subject || "General", name: topic.name, attempted, correct, recordedAt: new Date().toISOString() });
    }
    const updated = { ...selected, performance: [...(selected.performance || []), ...records].slice(-200) };
    persist(events.map((item) => item.id === selected.id ? updated : item));
    setPerformanceDraft("");
  }

  function removeExam(id) {
    const next = events.filter((item) => item.id !== id);
    persist(next);
    if (selectedId === id) setSelectedId(next[0]?.id || "");
  }

  function moveMonth(delta) {
    const next = new Date(year, month + delta, 1);
    setMonth(next.getMonth());
    setYear(next.getFullYear());
  }

  const todayDate = today();
  return (
    <main className="agent-shell">
      <header className="agent-topbar">
        <Link className="agent-back" href="/"><ArrowLeft size={17}/> ExamPrep</Link>
        <span className="agent-status"><i/> AI EXAM AGENT</span>
      </header>
      <div className="agent-content">
        <section className="agent-hero">
          <div className="agent-kicker"><BrainCircuit size={16}/> PERSONAL EXAM INTELLIGENCE</div>
          <h1>AI Exam Agent <span>Engine</span></h1>
          <p>Exam date se daily preparation tak — syllabus coverage, PYQ evidence aur verified question-bank signals ko ek study plan mein badlein.</p>
        </section>

        <section className="agent-grid">
          <div className="agent-panel agent-form-panel">
            <div className="agent-panel-heading"><div className="agent-icon"><Plus size={19}/></div><div><h2>Add an exam</h2><p>Exam date aur syllabus save karein</p></div></div>
            <form onSubmit={addExam} className="agent-form">
              <label>Exam / recruitment name<input value={examName} onChange={(event) => setExamName(event.target.value)} placeholder="e.g. MPESB Group 4" required maxLength={100}/></label>
              <label>Link existing ExamPrep question bank
                <select value={examSlug} onChange={(event) => chooseTrack(event.target.value)}>
                  <option value="">Manual syllabus / no linked bank</option>
                  {[...new Map(tracks.filter((item) => item.exam_slug).map((item) => [item.exam_slug, item])).values()].map((item) => <option key={item.exam_slug} value={item.exam_slug}>{item.name_en || item.name_hi || item.exam_slug}</option>)}
                </select>
                {loadingTracks && <small>Loading verified exam catalogue…</small>}
                {trackError && <small className="agent-warning">{trackError} You can still add an exam manually.</small>}
              </label>
              <label>Exam date<input type="date" value={examDate} min={todayDate} onChange={(event) => setExamDate(event.target.value)} required/></label>
              <label>Daily study time <select value={hours} onChange={(event) => setHours(event.target.value)}><option value="1">1 hour</option><option value="2">2 hours</option><option value="3">3 hours</option><option value="4">4 hours</option><option value="5">5 hours</option><option value="6">6 hours</option><option value="8">8 hours</option></select></label>
              <label>Syllabus topics <textarea value={topicText} onChange={(event) => setTopicText(event.target.value)} placeholder={"One topic per line. Format: Subject | Topic | PYQ count | Verified questions | Weak? | Mastery 0-100\nGeneral Knowledge | Indian Constitution | 8 | 22 | false | 60\nMaths | Percentage | 5 | 14 | true | 25"} rows={7} required/></label>
              <label className="agent-syllabus-upload">Optional: Import syllabus PDF (max 3 MB)
                <input type="file" accept="application/pdf,.pdf" onChange={importSyllabusPdf} disabled={syllabusLoading}/>
                <small>PDF se topics extract honge. Preview ke baad hi selected topics syllabus mein add honge.</small>
              </label>
              {syllabusLoading && <p className="agent-help">PDF syllabus read ho raha hai…</p>}
              {syllabusError && <p className="agent-ai-error" role="alert">{syllabusError}</p>}
              {syllabusPreview.length > 0 && <div className="agent-syllabus-preview">
                <b>Extracted topics — {syllabusPreview.length}</b>
                <p className="agent-help">PYQ aur verified-question counts zero rahenge; ye PDF se unverified topic suggestions hain.</p>
                {syllabusPreview.map((item, index) => <label key={item.subject + "|" + item.name + index}>
                  <input type="checkbox" checked={syllabusSelected.includes(index)} onChange={(event) => setSyllabusSelected((current) => event.target.checked ? [...current, index] : current.filter((value) => value !== index))}/>
                  <span>{item.subject} · {item.name}</span>
                </label>)}
                <button className="agent-primary" type="button" onClick={applySyllabusTopics} disabled={!syllabusSelected.length}>Add selected topics to planner</button>
              </div>}
              <p className="agent-help">Existing exam select karne par verified question bank ke topic signals prefill honge. Aap syllabus ke remaining topics manually add/edit kar sakte hain.</p>
              <button className="agent-primary" type="submit" disabled={!examName.trim() || !examDate || !topicText.trim()}><CalendarDays size={17}/> Save exam & build plan</button>
            </form>
          </div>

          <div className="agent-panel agent-calendar-panel">
            <div className="agent-panel-heading"><div className="agent-icon"><CalendarDays size={19}/></div><div><h2>Exam calendar</h2><p>Saved exams and countdown</p></div></div>
            <div className="agent-calendar-head"><button onClick={() => moveMonth(-1)} aria-label="Previous month"><ChevronLeft size={18}/></button><b>{monthLabel(year, month)}</b><button onClick={() => moveMonth(1)} aria-label="Next month"><ChevronRight size={18}/></button></div>
            <div className="agent-calendar-grid">
              {["Sun","Mon","Tue","Wed","Thu","Fri","Sat"].map((day) => <span className="agent-weekday" key={day}>{day}</span>)}
              {calendarDays.map((day, index) => {
                const dateKey = day ? [year, String(month + 1).padStart(2, "0"), String(day).padStart(2, "0")].join("-") : "";
                const event = day ? eventByDate.get(dateKey) : null;
                return <button type="button" key={index} disabled={!day} className={"agent-day" + (dateKey === todayDate ? " is-today" : "") + (event ? " has-exam" : "") + (selected?.date === dateKey ? " is-selected" : "")} onClick={() => event && setSelectedId(event.id)} title={event?.name || ""}>{day || ""}{event && <i/>}</button>;
              })}
            </div>
            <div className="agent-calendar-legend"><span><i className="legend-today"/> Today</span><span><i className="legend-exam"/> Exam date</span></div>
            <div className="agent-exam-list">
              {events.length === 0 ? <p className="agent-empty">No exams added yet. Add your first exam to build a calendar.</p> : events.map((item) => {
                const days = buildExamStudyPlan({ examDate: item.date, topics: item.topics, hoursPerDay: item.hours }).daysRemaining;
                return <div className={"agent-exam-row" + (selectedId === item.id ? " active" : "")} key={item.id}>
                  <button className="agent-exam-select" onClick={() => { setSelectedId(item.id); setMonth(Number(item.date.slice(5,7))-1); setYear(Number(item.date.slice(0,4))); }}>
                    <span><b>{item.name}</b><small>{item.date} · {item.topics.length} syllabus topics</small></span><strong>{days === 0 ? "Today" : days > 0 ? days + " days" : "Passed"}</strong>
                  </button>
                  <button className="agent-delete" onClick={() => removeExam(item.id)} aria-label={"Delete " + item.name}><Trash2 size={15}/></button>
                </div>;
              })}
            </div>
          </div>
        </section>

        <section className="agent-panel agent-plan-panel">
          <div className="agent-panel-heading"><div className="agent-icon"><Target size={19}/></div><div><h2>Preparation intelligence</h2><p>Topic priority and daily action plan</p></div></div>
          {!selected || !plan ? <div className="agent-empty large">Add an exam and syllabus to generate your preparation plan.</div> : <>
            <div className="agent-countdown">
              <div><small>SELECTED EXAM</small><h3>{selected.name}</h3><span>{selected.date}</span></div>
              <div className="agent-days"><strong>{Math.max(0, plan.daysRemaining)}</strong><span>days left</span></div>
              <div className="agent-days"><strong>{selected.topics.length}</strong><span>topics tracked</span></div>
              <div className="agent-days"><strong>{selected.hours}h</strong><span>daily target</span></div>
            </div>
            <div className="agent-disclaimer"><CheckCircle2 size={16}/> Priority is based on recorded PYQ counts, verified question-bank coverage and your manually marked weak areas. It is not a guarantee of what will appear in the exam.</div>
            <div className="agent-ai-panel agent-performance-panel">
              <div><b>Update from practice / mock results</b><p>Har line mein topic-wise attempted aur correct questions record karein. Mastery aur weak-topic priority next plan calculation mein update hogi.</p></div>
              <label className="agent-form">Subject | Topic | Attempted | Correct
                <textarea value={performanceDraft} onChange={(event) => setPerformanceDraft(event.target.value)} rows={3} placeholder={"Maths | Percentage | 20 | 11\nGK | Constitution | 15 | 12"}/>
              </label>
              <button className="agent-primary" type="button" onClick={saveTopicPerformance} disabled={!performanceDraft.trim()}>Save performance & update plan</button>
              {performanceError && <p className="agent-ai-error" role="alert">{performanceError}</p>}
              <small className="agent-help">Accuracy ko sample size ke hisaab se existing mastery ke saath blend kiya jayega. 5+ attempts par accuracy 60% se kam ho to topic weak mark hoga. Latest entry per topic active rahegi.</small>
            </div>
            <div className="agent-ai-panel"><div><b>AI syllabus & PYQ analysis</b><p>AI topic explanations, evidence caveats and bilingual practice questions. Requires login and a configured server-side AI key.</p></div><button className="agent-primary" type="button" onClick={runAiAnalysis} disabled={aiLoading}>{aiLoading ? "Analyzing…" : "Analyze with AI"}</button></div>
            {aiError?.examId === selected.id && <p className="agent-ai-error" role="alert">{aiError.message}</p>}
            {aiResult?.examId === selected.id && <div className="agent-ai-results"><h3>AI analysis</h3><p>{aiResult.result.overview}</p>{aiResult.result.important_caveats?.length > 0 && <ul>{aiResult.result.important_caveats.map((item, index) => <li key={index}>{item}</li>)}</ul>}<h4>Topic insights</h4>{aiResult.result.topic_analysis.map((item, index) => <article className="agent-ai-topic" key={item.topic + index}><div><b>{item.topic}</b><span>{item.priority} priority · {item.confidence} confidence</span></div><p>{item.reason_hi}</p><small>{item.next_action_hi}</small></article>)}<h4>Practice questions — AI-generated, unverified</h4>{aiResult.result.practice_questions.map((q, index) => <article className="agent-ai-question" key={index}><b>{index + 1}. {q.question_hi}</b><small>{q.question_en}</small><div className="agent-practice-options">{q.options_hi.map((option, optionIndex) => { const answerKey = aiResult.examId + ":" + index; const chosen = practiceAnswers[answerKey]; const revealed = chosen !== undefined; const correct = optionIndex === q.answer_index; return <button type="button" key={optionIndex} className={"agent-practice-option" + (revealed && correct ? " is-correct" : "") + (revealed && chosen === optionIndex && !correct ? " is-wrong" : "")} disabled={revealed} aria-pressed={chosen === optionIndex} onClick={() => setPracticeAnswers((current) => ({ ...current, [answerKey]: optionIndex }))}><span>{String.fromCharCode(65 + optionIndex)}.</span>{option}</button>; })}</div>{practiceAnswers[aiResult.examId + ":" + index] !== undefined && <div className={"agent-practice-feedback " + (practiceAnswers[aiResult.examId + ":" + index] === q.answer_index ? "is-correct" : "is-wrong")}><b>{practiceAnswers[aiResult.examId + ":" + index] === q.answer_index ? "Correct answer" : "Incorrect answer"}</b><p>Answer: {q.options_hi[q.answer_index]}</p><small>{q.explanation_hi}</small></div>}</article>)}<div className="agent-disclaimer">{aiResult.result.question_notice}</div></div>}
            <div className="agent-countdown agent-metrics">
              <div className="agent-days"><strong>{plan.metrics.totalStudyHours}h</strong><span>planned study time</span></div>
              <div className="agent-days"><strong>{plan.metrics.plannedQuestionAttempts}</strong><span>planned question attempts</span></div>
              <div className="agent-days"><strong>{plan.metrics.verifiedPracticeCoveragePercent}%</strong><span>topics with verified practice</span></div>
              <div className="agent-days"><strong>{plan.metrics.weeklyMockCount}</strong><span>weekly mock tests</span></div>
            </div>
            <div className="agent-disclaimer"><Target size={16}/> {plan.metrics.weakTopicCount} weak / low-mastery topics · {plan.metrics.topicsWithoutVerifiedPractice} topics have no verified practice questions yet. These are coverage gaps, not proof that a topic is unimportant.</div>
            <div className="agent-topic-table">
              <div className="agent-table-head"><span>Priority topic</span><span>PYQ signal</span><span>Verified bank</span><span>Action</span></div>
              {(plan.rankedTopics || []).slice(0, 12).map((topic, index) => <div className="agent-topic-row" key={topic.subject + topic.name}><span><b>{index + 1}. {topic.name}</b><small>{topic.subject} · mastery {topic.mastery}%{topic.lastPerformance ? " · latest accuracy " + topic.lastPerformance.accuracy + "% (" + topic.lastPerformance.correct + "/" + topic.lastPerformance.attempted + ")" : ""}</small></span><span>{topic.frequency || "No PYQ data"}</span><span>{topic.verifiedQuestions}</span><span>{topic.priorityScore}/100 · {topic.priorityReason} · evidence: {topic.evidenceConfidence}</span></div>)}
            </div>
            <div className="agent-schedule-heading"><div><h3>Daily study schedule</h3><p>Study → practice → revise</p></div><button className="agent-refresh" onClick={() => setSelectedId(selected.id)}><RefreshCw size={15}/> Refresh</button></div>
            <div className="agent-schedule">
              {plan.schedule.slice(0, 14).map((day) => <article className="agent-schedule-day" key={day.date}><div className="agent-date"><b>{Number(day.date.slice(8,10))}</b><small>{new Date(day.date + "T12:00:00").toLocaleDateString("en-IN",{month:"short",weekday:"short"})}</small></div><div className="agent-task"><span className={"agent-task-type " + day.type}>{day.type}</span><b>{day.topic}</b><small>{day.subject} · {day.reason}{day.revisionTopics.length ? " · Revise: " + day.revisionTopics.join(", ") : ""}</small><small>{day.blocks.map((block) => block.label + " " + block.hours + "h").join(" · ")}</small><small>{day.checkpoint}</small></div><div className="agent-task-meta"><span><Clock3 size={14}/> {day.hours}h</span><span><BookOpen size={14}/> {day.questionTarget} Qs</span></div></article>)}
            </div>
            {plan.schedule.length > 14 && <p className="agent-more-days">Showing first 14 days of {plan.schedule.length}. Calendar retains your full exam timeline.</p>}
            <div className="agent-footnote">Revision system uses spaced-recall checkpoints (1, 3, 7 and 14 days) for topics actually scheduled. Weekly mock tests include a score, accuracy, time and error-log checkpoint. Question practice is drawn from ExamPrep&apos;s existing verified question bank. <Link href="/#exams">Open Exams</Link> and choose the matching exam to start a timed test. AI-generated or predicted questions are never labelled as official PYQs.</div>
          </>}
        </section>
        <footer className="agent-footer">{saved ? "Exam saved on this device." : "Your exam calendar is currently saved on this device only."} Cloud sync and automated AI paper-pattern analysis are the next integration stage.</footer>
      </div>
    </main>
  );
}
