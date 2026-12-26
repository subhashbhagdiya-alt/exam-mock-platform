"use client";

import { useState } from "react";

export default function PaperOptionDoubtChat({ question, options, answerIndex, explanation, accessToken, revealAnswer = false, language = "hi" }) {
  const hi = language === "hi";
  const [selected, setSelected] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const [prompt, setPrompt] = useState("");
  const [reply, setReply] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function ask(message, index = selected) {
    const text = String(message || "").trim();
    if (!text || busy || !accessToken) return;
    setSelected(index);
    setBusy(true); setError(""); setReply("");
    try {
      const response = await fetch("/api/paper-option-doubt", {
        method: "POST",
        headers: { "content-type": "application/json", Authorization: `Bearer ${accessToken}` },
        body: JSON.stringify({
          question: question.question,
          options,
          selected_option_index: index,
          message: text,
          reveal_answer: revealAnswer,
          answer_index: revealAnswer ? answerIndex : null,
          explanation: revealAnswer ? explanation : ""
        }),
        cache: "no-store"
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload.reply) throw new Error(payload.error || (hi ? "जवाब नहीं मिल पाया।" : "Could not get an answer."));
      setReply(payload.reply); setPrompt("");
    } catch (e) { setError(e.message || (hi ? "Chat उपलब्ध नहीं है।" : "Chat is unavailable.")); }
    finally { setBusy(false); }
  }

  return <section className="paper-option-doubt" aria-label={hi ? "विकल्प पर AI सवाल" : "Ask AI about an option"} style={{ marginTop: 9, padding: 9, border: "1px solid rgba(145,130,255,.24)", borderRadius: 11, background: "rgba(92,74,160,.06)" }}>
    <button type="button" onClick={() => setExpanded(value => !value)} aria-expanded={expanded} style={{ width: "100%", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, padding: "4px 3px", border: 0, background: "transparent", color: "inherit", textAlign: "left" }}>
      <span><strong style={{ display: "block", fontSize: 12 }}>{hi ? "AI Option Doubt" : "AI Option Doubt"}</strong><small style={{ display: "block", marginTop: 2, opacity: .7, fontSize: 11 }}>{expanded ? (hi ? "Doubt panel बंद करें" : "Hide doubt panel") : (hi ? "A/B/C/D पर सवाल पूछें" : "Ask about options A/B/C/D")}</small></span>
      <span aria-hidden="true" style={{ flexShrink: 0, fontSize: 17, color: "#b7aaff" }}>{expanded ? "−" : "+"}</span>
    </button>
    {expanded && <div style={{ paddingTop: 8 }}>
    <b style={{ fontSize: 12 }}>{hi ? "किसी भी विकल्प पर AI से पूछें" : "Ask AI about any option"}</b>
    <div style={{ display: "grid", gridTemplateColumns: "repeat(2,minmax(0,1fr))", gap: 7, margin: "9px 0" }}>
      {options.map((option, i) => <button key={i} type="button" disabled={busy} onClick={() => ask(hi ? "इस विकल्प को आसान भाषा और उदाहरण से समझाओ। यह सही या गलत क्यों है?" : "Explain this option simply with an example. Why is it correct or incorrect?", i)} style={{ padding: 8, borderRadius: 8, border: selected === i ? "1px solid #a99aff" : "1px solid rgba(145,130,255,.3)", background: selected === i ? "rgba(125,105,235,.16)" : "transparent", color: "inherit", textAlign: "left" }}>
        <b>{String.fromCharCode(65+i)}.</b> {option}
      </button>)}
    </div>
    <form onSubmit={e => { e.preventDefault(); ask(prompt); }} style={{ display: "flex", gap: 7 }}>
      <input value={prompt} onChange={e => setPrompt(e.target.value)} maxLength={700} placeholder={hi ? "अपना सवाल लिखें…" : "Type your doubt…"} aria-label={hi ? "विकल्प पर सवाल" : "Question about this option"} style={{ minWidth: 0, flex: 1, padding: 9, borderRadius: 8 }} />
      <button type="submit" disabled={busy || !prompt.trim() || !accessToken}>{busy ? (hi ? "रुकें…" : "Wait…") : (hi ? "पूछें" : "Ask")}</button>
    </form>
    {busy && <p role="status">{hi ? "AI जवाब तैयार कर रहा है…" : "AI is preparing a reply…"}</p>}
    {error && <p role="alert">{error}</p>}
    {reply && <div aria-live="polite" style={{ marginTop: 9, whiteSpace: "pre-wrap" }}><b>ExamPre AI</b><p>{reply}</p></div>}
    {!accessToken && <p role="note">{hi ? "AI chat के लिए दोबारा लॉगिन करें।" : "Sign in again to use AI chat."}</p>}
    </div>}
  </section>;
}
