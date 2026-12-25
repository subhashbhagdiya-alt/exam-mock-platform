export const metadata = { title: "Access unavailable | ExamPre" };

export default function AccessRequiredPage({ searchParams }) {
  return (
    <main style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 24, background: "#100d20", color: "#fff", fontFamily: "system-ui, sans-serif" }}>
      <section style={{ width: "min(100%, 440px)", padding: 28, border: "1px solid #514775", borderRadius: 20, background: "#1b1730", textAlign: "center" }}>
        <h1 style={{ margin: "0 0 12px", fontSize: 24 }}>ExamPre access unavailable</h1>
        <p style={{ color: "#c9c2df", lineHeight: 1.6 }}>This website requires a valid single-use access link. The link may already have been opened, may have expired, or may be invalid.</p>
        <p style={{ color: "#aaa0ca", fontSize: 14 }}>Ask the website administrator for a new link.</p>
      </section>
    </main>
  );
}
