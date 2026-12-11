import Link from "next/link";
import "./syllabus.css";
import { loadGuideData } from "../../lib/exam-guide-store.mjs";
import { FAMILIES, familyOf, getGuide, summarizeOfficial } from "../../lib/exam-guides.mjs";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Syllabus & exam pattern — ExamPrep",
  description: "Exam pattern, syllabus and what you can skip for every exam on ExamPrep."
};

export default async function SyllabusIndex() {
  const { ok, exams } = await loadGuideData();
  const groups = FAMILIES.map((family) => ({ family, items: [] }));
  for (const exam of exams) {
    const family = familyOf(exam.slug);
    groups.find((group) => group.family.id === family.id).items.push(exam);
  }

  return (
    <main className="syl-page">
      <Link href="/" className="syl-back">← ExamPrep</Link>
      <header className="syl-hero">
        <h1>Syllabus &amp; exam pattern <span>सिलेबस और परीक्षा पैटर्न</span></h1>
        <p>Pick an exam to see its pattern, what to study, and what you can skip. Patterns marked “indicative” are typical ones: always confirm marks, timing and negative marking in the official notification.</p>
      </header>

      {!ok && <p className="syl-note">The exam list could not be loaded right now. Please try again in a moment.</p>}

      {groups.filter((group) => group.items.length).map(({ family, items }) => (
        <section key={family.id} className="syl-group">
          <h2>{family.title}</h2>
          <div className="syl-grid">
            {items.map((exam) => {
              const guide = getGuide(exam.slug);
              const summary = guide ? summarizeOfficial(guide.official) : "";
              return (
                <Link key={exam.slug} href={`/syllabus/${exam.slug}`} className="syl-card">
                  <strong>{exam.name}</strong>
                  <span>{summary || "Syllabus from the practice bank"}</span>
                  <em className={guide ? (guide.confidence === "checked" ? "syl-badge syl-badge-ok" : "syl-badge") : "syl-badge syl-badge-soft"}>
                    {guide ? (guide.confidence === "checked" ? "Pattern checked" : "Indicative pattern") : "Check official notification"}
                  </em>
                </Link>
              );
            })}
          </div>
        </section>
      ))}
    </main>
  );
}
