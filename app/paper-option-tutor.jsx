"use client";

import { useState } from "react";
import { createClient } from "@supabase/supabase-js";

const supabase = process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
  ? createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
      auth: { autoRefreshToken: false, persistSession: false }
    })
  : null;

export default function PaperOptionTutor({ question, options, language = "hi", revealAnswer = false }) {
  const hi = language === "hi";
  const [selected, setSelected] = useState(0);
  const [draft, setDraft] = useState("");
  const [messages, setMessages] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function ask(message, index = selected) {
    const text = String(message || "").trim();
    if (!text || busy || !Number.isInteger(index) || index < 0 || index > 3) return;
    setSelected(index);
    setMessages((old) => [...old, { role: "user", text, option: index }]);
    setDraft("");
    setBusy(true);
    setError("");
    try {
      if (!supabase) throw new Error(hi ? "Login सेवा उपलब्ध नहीं है।" : "Login service is unavailable.");
      const { data, error: sessionError } = await supabase.auth.getSession();
      const token = data?.session?.access_token;
      if (sessionError || !token) throw new Error(hi ? "दोबारा लॉगिन करें।" : "Please sign in again.");
      const response = await fetch("/api/paper-option-doubt", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
        body: JSON.stringify({
          question: question.question_hi || question.question_en,
          subject: question.subject || question.topic || "General",
          topic: question.topic || "",
          options,
          selected_option_index: index,
          message: text,
          reveal_answer: revealAnswer,
          answer_index: revealAnswer ? question.answer_index : null,
          explanation: revealAnswer ? (hi ? question.explanation_hi : question.explanation_en) : ""
        }),
        cache: "no-store"
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload.reply) throw new Error(payload.error || (hi ? "जवाब नहीं मिला।" : "Could not get a reply."));
      setMessages((old) => [...old, { role: "assistant", text: payload.reply }]);
    } catch (err) {
      setError(err?.message || (hi ? "AI chat अभी उपलब्ध नहीं है।" : "AI chat is unavailable."));
    } finally {
      setBusy(false);
    }
  }

  function submit(event) {
    event.preventDefault();
    ask(draft);
  }

  const quick = hi ? "इस विकल्प को आसान भाषा और उदाहरण से समझाओ।" : "Explain this option in simple language with an example.";
  const why = hi ? "यह विकल्प सही या गलत क्यों है?" : "Why is this option correct or incorrect?";

  return (
    <section className="paper-option-tutor" aria-label={hi ? "विकल्प पर AI सवाल" : "Ask AI about an option"} style={{ marginTop: 12, padding: 12, border: "1px solid rgba(145,130,255,.28)", borderRadius: 13 }}>
      <b>{hi ? "किसी भी विकल्प पर AI से पूछें" : "Ask AI about any option"}</b>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(4,minmax(0,1fr))", gap: 6, margin: "9px 0" }}>
        {options.map((option, index) => <button key={index} type="button" aria-pressed={selected === index} onClick={() => setSelected(index)} style={{ minWidth: 0, padding: "8px 4px", borderRadius: 8, border: selected === index ? "1px solid #a99aff" : "1px solid rgba(150,150,170,.3)", background: selected === index ? "rgba(125,105,235,.2)" : "transparent", color: "inherit", overflow: "hidden", textOverflow: "ellipsis" }}>{String.fromCharCode(65 + index)} · {option}</button>)}
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 7, marginBottom: 9 }}>
        <button type="button" disabled={busy} onClick={() => ask(quick)} className="secondary-button">{hi ? "विकल्प समझाओ" : "Explain option"}</button>
        <button type="button" disabled={busy} onClick={() => ask(why)} className="secondary-button">{hi ? "सही/गलत क्यों?" : "Why correct/wrong?"}</button>
      </div>
      {messages.length > 0 && <div aria-live="polite" style={{ display: "grid", gap: 7, maxHeight: 220, overflowY: "auto", marginBottom: 9 }}>
        {messages.map((item, index) => <div key={index} style={{ padding: 9, borderRadius: 9, background: item.role === "user" ? "rgba(125,105,235,.16)" : "rgba(120,120,140,.12)", fontSize: 13, whiteSpace: "pre-wrap" }}>
          <b>{item.role === "user" ? (hi ? "आप" : "You") + " · " + String.fromCharCode(65 + item.option) : "ExamPre AI"}</b><div>{item.text}</div>
        </div>)}
      </div>}
      <form onSubmit={submit} style={{ display: "flex", gap: 7 }}>
        <input value={draft} onChange={(event) => setDraft(event.target.value)} maxLength={700} placeholder={hi ? "इस विकल्प पर अपना सवाल लिखें…" : "Ask your question about this option…"} aria-label={hi ? "विकल्प पर सवाल" : "Question about option"} style={{ flex: 1, minWidth: 0, padding: "10px 11px", borderRadius: 9, background: "transparent", color: "inherit", border: "1px solid rgba(150,150,170,.35)" }} />
        <button type="submit" disabled={busy || !draft.trim()} className="primary-button">{busy ? (hi ? "…" : "…") : (hi ? "पूछें" : "Ask")}</button>
      </form>
      {busy && <p role="status">{hi ? "AI जवाब तैयार कर रहा है…" : "AI is preparing a reply…"}</p>}
      {error && <p role="alert" className="answer-feedback-error">{error}</p>}
    </section>
  );
}
