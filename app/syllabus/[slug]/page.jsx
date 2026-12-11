import Link from "next/link";
import { notFound } from "next/navigation";
import "../syllabus.css";
import { loadGuideData } from "../../../lib/exam-guide-store.mjs";
import { buildGuideView, summarizeOfficial } from "../../../lib/exam-guides.mjs";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const { exams } = await loadGuideData();
  const exam = exams.find((item) => item.slug === slug);
  return exam
    ? { title: `${exam.name} syllabus & exam pattern — ExamPrep`, description: `Exam pattern, syllabus and what to skip for ${exam.name}.` }
    : { title: "Syllabus & exam pattern — ExamPrep" };
}

const value = (v, suffix = "") => (v === null || v === undefined || v === "" ? "—" : `${v}${suffix}`);

export default async function ExamGuide({ params }) {
  const { slug } = await params;
  const { exams, coverageBySlug } = await loadGuideData();
  const exam = exams.find((item) => item.slug === slug);
  if (!exam) notFound();

  const view = buildGuideView({ exam, coverage: coverageBySlug[slug] || [] });
  const { official } = view;
  const maxCoverage = Math.max(1, ...view.coverage.map((entry) => entry.count));
  const hasCounts = official.sections.some((section) => section.questions !== null || section.marks !== null);

  return (
    <main className="syl-page">
      <Link href="/syllabus" className="syl-back">← All exams</Link>
      <header className="syl-hero">
        <h1>{view.name}</h1>
        <div className="syl-chips">
          <span className="syl-chip">{view.family.title}</span>
          {view.level && <span className="syl-chip">{view.level}</span>}
          <span className={view.curated && view.confidence === "checked" ? "syl-badge syl-badge-ok" : "syl-badge"}>
            {view.curated ? (view.confidence === "checked" ? "Pattern checked against published sources" : "Indicative pattern: confirm in the notification") : "Syllabus from the practice bank: confirm in the notification"}
          </span>
        </div>
      </header>

      <section className="syl-card-block">
        <h2>Exam pattern <span>परीक्षा पैटर्न</span></h2>
        <p className="syl-meta">
          <b>{official.stage}</b>
          {official.mode ? ` · ${official.mode}` : ""}
        </p>
        <dl className="syl-facts">
          <div><dt>Questions</dt><dd>{value(official.questions)}</dd></div>
          <div><dt>Marks</dt><dd>{value(official.marks)}</dd></div>
          <div><dt>Time</dt><dd>{value(official.duration, " min")}</dd></div>
          <div className="syl-wide"><dt>Negative marking</dt><dd>{value(official.negative)}</dd></div>
        </dl>
        {official.sections.length > 0 && (
          <div className="syl-table-wrap">
            <table className="syl-table">
              <thead><tr><th>Section</th>{hasCounts && <><th>Questions</th><th>Marks</th></>}</tr></thead>
              <tbody>
                {official.sections.map((section) => (
                  <tr key={section.name}>
                    <td>{section.name}</td>
                    {hasCounts && <><td>{value(section.questions)}</td><td>{value(section.marks)}</td></>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {official.note && <p className="syl-note">{official.note}</p>}
        <p className="syl-small">
          In ExamPrep this exam is practised as a {value(view.appConfig.questions)}-question mock
          {view.appConfig.duration ? ` of ${view.appConfig.duration} minutes` : ""}. The practice mock can be shorter than the real paper.
        </p>
      </section>

      <section className="syl-card-block">
        <h2>What to study <span>क्या पढ़ें</span></h2>
        {view.syllabusSource === "bank" && <p className="syl-small">These are the topics available for this exam in ExamPrep’s practice bank. The official syllabus is in the notification linked below.</p>}
        {view.syllabus.length === 0 && <p className="syl-small">The syllabus for this exam has not been added yet. Please read the official notification below.</p>}
        {view.syllabus.map((entry) => (
          <details key={entry.subject} className="syl-subject" open>
            <summary>{entry.subject}</summary>
            <ul className="syl-topics">
              {entry.topics.map((topic) => <li key={topic}>{topic}</li>)}
            </ul>
          </details>
        ))}
      </section>

      {view.skip.length > 0 && (
        <section className="syl-card-block syl-skip">
          <h2>What you can skip <span>क्या न पढ़ें</span></h2>
          <ul>
            {view.skip.map((line) => <li key={line}>{line}</li>)}
          </ul>
        </section>
      )}

      {view.coverage.length > 0 && (
        <section className="syl-card-block">
          <h2>Practice questions in ExamPrep <span>अभ्यास प्रश्न</span></h2>
          <div className="syl-coverage">
            {view.coverage.map((entry) => (
              <div key={entry.subject} className="syl-bar-row">
                <div className="syl-bar-meta"><span>{entry.subject}</span><b>{entry.count}</b></div>
                <div className="syl-bar-track"><div className="syl-bar-fill" style={{ width: `${Math.max(4, Math.round((entry.count / maxCoverage) * 100))}%` }} /></div>
              </div>
            ))}
          </div>
          <Link href="/" className="syl-cta">Practice this exam</Link>
        </section>
      )}

      <section className="syl-card-block">
        <h2>Official sources <span>आधिकारिक स्रोत</span></h2>
        <ul className="syl-links">
          {view.links.map((link) => (
            <li key={link.url}><a href={link.url} target="_blank" rel="noopener noreferrer">{link.label}</a></li>
          ))}
        </ul>
        <p className="syl-small">Boards change marks, timings and syllabus between notifications. Always read the latest official notification before you plan your preparation.</p>
      </section>
    </main>
  );
}
