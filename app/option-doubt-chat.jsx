"use client";

import { useCallback, useEffect, useState } from "react";

export default function OptionDoubtChat({ questionId, sessionId, sessionKey, options, optionOrder, language = "hi", revealAnswer = false, hideExplanations = false }) {
  const hi = language === "hi";
  const [selected, setSelected] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const [prompt, setPrompt] = useState("");
  const [messages, setMessages] = useState([]);
  const [busy, setBusy] = useState(false);
  const [chatError, setChatError] = useState("");
  const [explanationError, setExplanationError] = useState("");
  const [optionExplanations, setOptionExplanations] = useState(null);
  const [explanationBusy, setExplanationBusy] = useState(false);
  const [queuedCount, setQueuedCount] = useState(0);
  const [isOnline, setIsOnline] = useState(true);
  // Verified explanations are cached locally so they remain readable offline.
  useEffect(() => {
    if (!revealAnswer || hideExplanations || !questionId || !sessionId || !sessionKey) return undefined;
    let active = true;
    const cacheKey = `exampre:option-explanations:${questionId}`;
    try {
      const cached = JSON.parse(window.localStorage.getItem(cacheKey) || "null");
      if (Array.isArray(cached?.hi) && cached.hi.length === 4 && Array.isArray(cached?.en) && cached.en.length === 4) {
        queueMicrotask(() => { if (active) setOptionExplanations({ hi: cached.hi, en: cached.en }); });
      }
    } catch { /* Ignore unavailable or malformed local cache. */ }

    if (!navigator.onLine) {
      queueMicrotask(() => {
        if (active) setExplanationError(hi ? "Offline: पहले से सेव व्याख्या उपलब्ध है; नई व्याख्या के लिए इंटरनेट चाहिए।" : "Offline: saved explanations remain available; internet is required to generate new ones.");
      });
      return () => { active = false; };
    }

    queueMicrotask(() => { if (active) setExplanationBusy(true); });
    fetch("/api/option-explanations", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ test_session_id: sessionId, test_session_key: sessionKey, question_id: questionId }),
      cache: "no-store"
    })
      .then(async response => {
        const payload = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(payload.error || "Could not load option explanations");
        return payload;
      })
      .then(payload => {
        if (!active) return;
        const hiOptions = payload.option_explanations_hi;
        const enOptions = payload.option_explanations_en;
        if (!Array.isArray(hiOptions) || hiOptions.length !== 4 || !Array.isArray(enOptions) || enOptions.length !== 4) {
          throw new Error(hi ? "चारों विकल्पों की पूरी व्याख्या नहीं मिली। Doubt chat में पूछें।" : "Complete explanations for all four options were not returned. Ask in the doubt chat.");
        }
        setOptionExplanations({ hi: hiOptions, en: enOptions });
        try { window.localStorage.setItem(cacheKey, JSON.stringify({ hi: hiOptions, en: enOptions, savedAt: Date.now() })); } catch { /* Local storage may be full or disabled. */ }
        setExplanationError("");
      })
      .catch(error => {
        if (active) setExplanationError(error.message || "Option explanations are unavailable.");
      })
      .finally(() => {
        if (active) setExplanationBusy(false);
      });
    return () => { active = false; };
  }, [revealAnswer, hideExplanations, questionId, sessionId, sessionKey, hi]);

  useEffect(() => {
    const queueKey = `exampre:ai-doubt-queue:${sessionId}:${questionId}`;
    const updateConnection = () => setIsOnline(navigator.onLine);
    const readQueue = () => {
      try {
        const items = JSON.parse(window.localStorage.getItem(queueKey) || "[]");
        setQueuedCount(Array.isArray(items) ? items.length : 0);
      } catch { setQueuedCount(0); }
    };
    updateConnection();
    readQueue();
    window.addEventListener("online", updateConnection);
    window.addEventListener("offline", updateConnection);
    return () => {
      window.removeEventListener("online", updateConnection);
      window.removeEventListener("offline", updateConnection);
    };
  }, [sessionId, questionId]);

  const flushQueuedDoubts = useCallback(async function flushQueuedDoubts() {
    if (!sessionId || !sessionKey || !questionId || !navigator.onLine) return;
    const queueKey = `exampre:ai-doubt-queue:${sessionId}:${questionId}`;
    let pending = [];
    try {
      const stored = JSON.parse(window.localStorage.getItem(queueKey) || "[]");
      pending = Array.isArray(stored) ? stored : [];
    } catch { pending = []; }
    if (!pending.length) { setQueuedCount(0); return; }
    setBusy(true);
    setChatError("");
    const remaining = [];
    for (const item of pending) {
      try {
        const response = await fetch("/api/option-doubt", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            test_session_id: sessionId,
            test_session_key: sessionKey,
            question_id: questionId,
            selected_option_index: item.optionIndex,
            message: item.text,
            reveal_answer: revealAnswer
          }),
          cache: "no-store"
        });
        const payload = await response.json().catch(() => ({}));
        if (!response.ok || !payload.reply) throw new Error(payload.error || "Queued doubt could not be answered.");
        setMessages(old => [...old, { role: "assistant", text: payload.reply }]);
      } catch (error) {
        remaining.push(item, ...pending.slice(pending.indexOf(item) + 1));
        setChatError(error.message || (hi ? "कुछ Doubts अभी pending हैं।" : "Some doubts are still pending."));
        break;
      }
    }
    try {
      if (remaining.length) window.localStorage.setItem(queueKey, JSON.stringify(remaining));
      else window.localStorage.removeItem(queueKey);
    } catch { /* Keep the in-memory status even if storage is unavailable. */ }
    setQueuedCount(remaining.length);
    setBusy(false);
  }, [sessionId, sessionKey, questionId, revealAnswer, hi]);

  useEffect(() => {
    const retry = () => { if (navigator.onLine) void flushQueuedDoubts(); };
    if (navigator.onLine) queueMicrotask(retry);
    window.addEventListener("online", retry);
    return () => window.removeEventListener("online", retry);
  }, [flushQueuedDoubts]);

  async function submitDoubt(message, displayedIndex = selected) {
    const text = String(message || "").trim();
    if (busy || !text || !Number.isInteger(displayedIndex) || displayedIndex < 0 || displayedIndex > 3) return;
    const originalIndex = Number(optionOrder?.[displayedIndex] ?? displayedIndex);
    setSelected(displayedIndex);
    setMessages(old => [...old, { role: "user", text, option: displayedIndex }]);
    setPrompt("");
    setChatError("");

    if (!navigator.onLine) {
      const queueKey = `exampre:ai-doubt-queue:${sessionId}:${questionId}`;
      const item = { text, optionIndex: originalIndex };
      try {
        const stored = JSON.parse(window.localStorage.getItem(queueKey) || "[]");
        const queue = Array.isArray(stored) ? stored : [];
        queue.push(item);
        window.localStorage.setItem(queueKey, JSON.stringify(queue.slice(-20)));
        setQueuedCount(Math.min(queue.length, 20));
        setChatError(hi ? "इंटरनेट नहीं है। आपका Doubt सेव है; इंटरनेट लौटने पर AI जवाब देगा।" : "You are offline. Your doubt is saved and will be sent to AI when you reconnect.");
      } catch {
        setChatError(hi ? "Offline Doubt सेव नहीं हो पाया।" : "Could not save the offline doubt.");
      }
      return;
    }

    setBusy(true);
    try {
      const response = await fetch("/api/option-doubt", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          test_session_id: sessionId,
          test_session_key: sessionKey,
          question_id: questionId,
          selected_option_index: originalIndex,
          message: text,
          reveal_answer: revealAnswer
        }),
        cache: "no-store"
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload.reply) throw new Error(payload.error || (hi ? "जवाब नहीं मिल पाया।" : "Could not get an answer."));
      setMessages(old => [...old, { role: "assistant", text: payload.reply }]);
    } catch (error) {
      if (!navigator.onLine) {
        const queueKey = `exampre:ai-doubt-queue:${sessionId}:${questionId}`;
        const item = { text, optionIndex: originalIndex };
        try {
          const stored = JSON.parse(window.localStorage.getItem(queueKey) || "[]");
          const queue = Array.isArray(stored) ? stored : [];
          queue.push(item);
          window.localStorage.setItem(queueKey, JSON.stringify(queue.slice(-20)));
          setQueuedCount(Math.min(queue.length, 20));
          setChatError(hi ? "Connection टूट गया। Doubt सेव है; वापस online होने पर भेजा जाएगा।" : "Connection dropped. Your doubt is queued for the next connection.");
        } catch {
          setChatError(error.message || (hi ? "Chat अभी उपलब्ध नहीं है।" : "Chat is temporarily unavailable."));
        }
      } else {
        setChatError(error.message || (hi ? "Chat अभी उपलब्ध नहीं है।" : "Chat is temporarily unavailable."));
      }
    } finally {
      setBusy(false);
    }
  }

  function askFromInput(event) {
    event.preventDefault();
    submitDoubt(prompt, selected);
  }

  const explanations = optionExplanations?.[hi ? "hi" : "en"];
  const quickExplain = hi ? "इस विकल्प को आसान भाषा और उदाहरण से समझाओ।" : "Explain this option in simple language with an example.";
  const quickWhy = hi ? "यह विकल्प सही या गलत क्यों है? कारण बताओ।" : "Why is this option correct or incorrect? Explain why.";

  return (
    <section className="option-doubt-chat" aria-label={hi ? "विकल्प व्याख्या और Doubt Chat" : "Option explanations and doubt chat"} style={{ marginTop: 8, padding: 8, border: "1px solid rgba(145,130,255,.28)", borderRadius: 13, background: "rgba(92,74,160,.08)" }}>
      <button type="button" onClick={() => setExpanded(value => !value)} aria-expanded={expanded} style={{ width: "100%", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, padding: "5px 4px", border: 0, background: "transparent", color: "inherit", textAlign: "left" }}>
        <span style={{ minWidth: 0 }}>
          <span style={{ display: "block", fontWeight: 750, fontSize: 13 }}>AI Option Doubt</span>
          <span style={{ display: "block", fontSize: 11, opacity: .68, marginTop: 2 }}>{expanded ? (hi ? "Doubt panel बंद करें" : "Hide doubt panel") : (hi ? "A/B/C/D पर सवाल पूछें" : "Ask about options A/B/C/D")}{messages.length ? ` · ${messages.length} messages` : ""}</span>
        </span>
        <span aria-hidden="true" style={{ flexShrink: 0, fontSize: 17, lineHeight: 1, color: "#b7aaff" }}>{expanded ? "−" : "+"}</span>
      </button>
      {expanded && <div style={{ paddingTop: 9 }}>
      {revealAnswer && !hideExplanations && (
        <div style={{ marginBottom: 14 }}>
          <b>{hi ? "चारों विकल्पों की व्याख्या" : "Explanation of all four options"}</b>
          {explanationBusy && <p role="status" style={{ fontSize: 12, opacity: .75 }}>{hi ? "चारों विकल्पों का विश्लेषण तैयार हो रहा है…" : "Preparing explanations for all four options…"}</p>}
          {Array.isArray(explanations) && explanations.length === 4 && (
            <div style={{ display: "grid", gap: 7, marginTop: 8 }}>
              {options.map((option, index) => {
                const originalIndex = Number(optionOrder?.[index] ?? index);
                return (
                  <div key={index} style={{ padding: 9, borderRadius: 10, background: "rgba(120,120,140,.12)", fontSize: 13 }}>
                    <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 8 }}>
                      <b>{String.fromCharCode(65 + index)}. {option}</b>
                      <button type="button" onClick={() => submitDoubt(quickExplain, index)} disabled={busy} aria-label={hi ? `विकल्प ${String.fromCharCode(65 + index)} समझाएँ` : `Explain option ${String.fromCharCode(65 + index)}`} style={{ flexShrink: 0, border: "1px solid rgba(145,130,255,.4)", borderRadius: 8, padding: "4px 8px", color: "inherit", background: "rgba(125,105,235,.12)", fontSize: 11 }}>
                        {hi ? "AI से पूछें" : "Ask AI"}
                      </button>
                    </div>
                    <div style={{ marginTop: 4 }}>{explanations[originalIndex]}</div>
                  </div>
                );
              })}
            </div>
          )}
          {explanationError && (
            <p role="alert" style={{ fontSize: 12, color: "#ffb0a8", margin: "8px 0 0" }}>
              {explanationError} {hi ? "नीचे chat से इसी विकल्प पर सवाल पूछ सकते हैं।" : "You can ask about the same option in the chat below."}
            </p>
          )}
        </div>
      )}

      <div style={{ fontWeight: 750, marginBottom: 5 }}>{hi ? "किसी भी विकल्प पर तुरंत Doubt पूछें" : "Ask an instant doubt about any option"}</div>
      <p style={{ fontSize: 12, opacity: .76, margin: "0 0 10px" }}>
        {hi ? "A/B/C/D चुनें। नीचे AI से समझाने का बटन दबाएँ या अपना सवाल लिखें—टेस्ट छोड़े बिना जवाब मिलेगा।" : "Choose A/B/C/D, use Ask AI for a quick explanation, or type your own doubt without leaving the test."}
      </p>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(4,minmax(0,1fr))", gap: 7, marginBottom: 10 }}>
        {options.map((option, index) => (
          <button type="button" key={index} onClick={() => setSelected(index)} aria-pressed={selected === index} style={{ padding: "9px 5px", borderRadius: 10, border: selected === index ? "1px solid #a99aff" : "1px solid rgba(150,150,170,.28)", background: selected === index ? "rgba(125,105,235,.2)" : "transparent", color: "inherit", fontSize: 12, fontWeight: 650, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            {String.fromCharCode(65 + index)} · {option}
          </button>
        ))}
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 7, marginBottom: 10 }}>
        <button type="button" disabled={busy} onClick={() => submitDoubt(quickExplain, selected)} style={{ border: "1px solid rgba(145,130,255,.4)", borderRadius: 9, padding: "7px 10px", color: "inherit", background: "rgba(125,105,235,.12)", fontSize: 12 }}>
          {hi ? "इस विकल्प को समझाओ" : "Explain this option"}
        </button>
        <button type="button" disabled={busy} onClick={() => submitDoubt(quickWhy, selected)} style={{ border: "1px solid rgba(145,130,255,.4)", borderRadius: 9, padding: "7px 10px", color: "inherit", background: "rgba(125,105,235,.12)", fontSize: 12 }}>
          {hi ? "सही/गलत क्यों?" : "Why correct/wrong?"}
        </button>
      </div>

      {messages.length > 0 && (
        <div aria-live="polite" style={{ display: "grid", gap: 8, maxHeight: 240, overflowY: "auto", marginBottom: 10 }}>
          {messages.map((message, index) => (
            <div key={index} style={{ justifySelf: message.role === "user" ? "end" : "stretch", maxWidth: "95%", padding: 10, borderRadius: 12, background: message.role === "user" ? "rgba(125,105,235,.18)" : "rgba(120,120,140,.12)", fontSize: 13, whiteSpace: "pre-wrap" }}>
              <b>{message.role === "user" ? (hi ? "आप" : "You") : "ExamPre AI"}{message.role === "user" ? " · " + String.fromCharCode(65 + (message.option ?? selected)) : ""}</b>
              <div>{message.text}</div>
            </div>
          ))}
        </div>
      )}

      <form onSubmit={askFromInput} style={{ display: "flex", gap: 7 }}>
        <input value={prompt} onChange={event => setPrompt(event.target.value)} maxLength={700} placeholder={hi ? "जैसे: विकल्प B गलत क्यों है?" : "e.g. Why is option B incorrect?"} aria-label={hi ? "विकल्प पर सवाल" : "Ask about this option"} style={{ flex: 1, minWidth: 0, padding: "11px 12px", borderRadius: 11, border: "1px solid rgba(150,150,170,.35)", background: "rgba(20,20,30,.22)", color: "inherit" }} />
        <button type="submit" disabled={busy || !prompt.trim()} className="primary-button" style={{ padding: "0 14px", minWidth: 68 }}>
          {busy ? (hi ? "सोच रहा…" : "Thinking…") : (hi ? "पूछें" : "Ask")}
        </button>
      </form>
      {!isOnline && <p role="status" style={{ fontSize: 12, margin: "7px 0 0", opacity: .8 }}>{hi ? "Offline मोड: सेव व्याख्या पढ़ सकते हैं; नए AI जवाब इंटरनेट लौटने पर मिलेंगे।" : "Offline mode: saved explanations are available; new AI replies require a connection."}</p>}
      {queuedCount > 0 && <p role="status" style={{ fontSize: 12, margin: "7px 0 0", opacity: .8 }}>{hi ? `${queuedCount} Doubt AI जवाब के लिए queue में हैं।` : `${queuedCount} doubt(s) queued for AI reply.`}</p>}
      {busy && <p role="status" style={{ fontSize: 12, margin: "7px 0 0", opacity: .75 }}>{hi ? "ExamPre AI जवाब तैयार कर रहा है…" : "ExamPre AI is preparing a reply…"}</p>}
      {chatError && <p role="alert" style={{ fontSize: 12, color: "#ff8b8b", margin: "8px 0 0" }}>{chatError}</p>}
      </div>}
    </section>
  );
}
