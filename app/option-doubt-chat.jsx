"use client";
import { useEffect, useState } from "react";

export default function OptionDoubtChat({ questionId, sessionId, sessionKey, options, optionOrder, language = "hi", revealAnswer = false }) {
  const [selected, setSelected] = useState(0), [prompt, setPrompt] = useState(""), [messages, setMessages] = useState([]), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const hi = language === "hi";
  const [optionExplanations, setOptionExplanations] = useState(null);
  const [explanationBusy, setExplanationBusy] = useState(false);
  useEffect(() => {
    let active = true;
    if (!revealAnswer || optionExplanations) return () => { active = false; };
    Promise.resolve().then(() => { if (active) setExplanationBusy(true); });
    fetch("/api/option-explanations", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ test_session_id: sessionId, test_session_key: sessionKey, question_id: questionId }), cache: "no-store" })
      .then(async response => { const payload = await response.json().catch(() => ({})); if (!response.ok) throw new Error(payload.error || "Could not load option explanations"); return payload; })
      .then(payload => { if (active) setOptionExplanations(hi ? payload.option_explanations_hi : payload.option_explanations_en); })
      .catch(e => { if (active) setError(e.message || "Option explanations unavailable"); })
      .finally(() => { if (active) setExplanationBusy(false); });
    return () => { active = false; };
  }, [revealAnswer, questionId, sessionId, sessionKey, hi, optionExplanations]);
  async function ask(event) {
    event.preventDefault();
    if (busy || !prompt.trim()) return;
    const text = prompt.trim(), optionIndex = Number(optionOrder?.[selected] ?? selected);
    setMessages(old => [...old, { role: "user", text, option: selected }]); setPrompt(""); setBusy(true); setError("");
    try {
      const response = await fetch("/api/option-doubt", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ test_session_id: sessionId, test_session_key: sessionKey, question_id: questionId, selected_option_index: optionIndex, message: text, reveal_answer: revealAnswer }), cache: "no-store" });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload.reply) throw new Error(payload.error || (hi ? "जवाब नहीं मिल पाया।" : "Could not get an answer."));
      setMessages(old => [...old, { role: "assistant", text: payload.reply }]);
    } catch (e) { setError(e.message || "Chat unavailable"); } finally { setBusy(false); }
  }
  return <section className="option-doubt-chat" style={{marginTop:16,padding:14,border:"1px solid rgba(145,130,255,.28)",borderRadius:16,background:"rgba(92,74,160,.08)"}}>
    {revealAnswer && <div style={{marginBottom:14}}><b>{hi ? "चारों विकल्पों की व्याख्या" : "Explanation of all four options"}</b>{explanationBusy && <p style={{fontSize:12,opacity:.75}}>{hi ? "चारों विकल्पों का विश्लेषण तैयार हो रहा है…" : "Preparing explanations for all four options…"}</p>}{Array.isArray(optionExplanations) && optionExplanations.length===4 && <div style={{display:"grid",gap:7,marginTop:8}}>{options.map((option,index)=><div key={index} style={{padding:9,borderRadius:10,background:"rgba(120,120,140,.12)",fontSize:13}}><b>{String.fromCharCode(65+index)}. {option}</b><div>{optionExplanations[Number(optionOrder?.[index] ?? index)]}</div></div>)}</div>}</div>}
    <div style={{fontWeight:750,marginBottom:5}}>{hi ? "किसी भी विकल्प पर Doubt पूछें" : "Ask a doubt about any option"}</div>
    <p style={{fontSize:12,opacity:.76,margin:"0 0 10px"}}>{hi ? "A/B/C/D चुनें और अपना सवाल लिखें। टेस्ट छोड़े बिना यहीं जवाब मिलेगा।" : "Choose A/B/C/D and type your question without leaving the test."}</p>
    <div style={{display:"grid",gridTemplateColumns:"repeat(4,minmax(0,1fr))",gap:7,marginBottom:10}}>
      {options.map((option,index)=><button type="button" key={index} onClick={()=>setSelected(index)} aria-pressed={selected===index} style={{padding:"9px 5px",borderRadius:10,border:selected===index?"1px solid #a99aff":"1px solid rgba(150,150,170,.28)",background:selected===index?"rgba(125,105,235,.2)":"transparent",color:"inherit",fontSize:12,fontWeight:650,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{String.fromCharCode(65+index)} · {option}</button>)}
    </div>
    {messages.length>0 && <div aria-live="polite" style={{display:"grid",gap:8,maxHeight:240,overflowY:"auto",marginBottom:10}}>{messages.map((m,i)=><div key={i} style={{justifySelf:m.role==="user"?"end":"stretch",maxWidth:"95%",padding:10,borderRadius:12,background:m.role==="user"?"rgba(125,105,235,.18)":"rgba(120,120,140,.12)",fontSize:13,whiteSpace:"pre-wrap"}}><b>{m.role==="user"?(hi?"आप":"You"):"ExamPre AI"}{m.role==="user"?" · "+String.fromCharCode(65+(m.option??selected)):""}</b><div>{m.text}</div></div>)}</div>}
    <form onSubmit={ask} style={{display:"flex",gap:7}}><input value={prompt} onChange={e=>setPrompt(e.target.value)} maxLength={700} placeholder={hi?"जैसे: विकल्प B गलत क्यों है?":"e.g. Why is option B incorrect?"} aria-label={hi?"विकल्प पर सवाल":"Ask about this option"} style={{flex:1,minWidth:0,padding:"11px 12px",borderRadius:11,border:"1px solid rgba(150,150,170,.35)",background:"rgba(20,20,30,.22)",color:"inherit"}}/><button type="submit" disabled={busy||!prompt.trim()} className="primary-button" style={{padding:"0 14px",minWidth:68}}>{busy?(hi?"सोच रहा…":"Thinking…"):(hi?"पूछें":"Ask")}</button></form>
    {error && <p role="alert" style={{fontSize:12,color:"#ff8b8b",margin:"8px 0 0"}}>{error}</p>}
  </section>;
}
