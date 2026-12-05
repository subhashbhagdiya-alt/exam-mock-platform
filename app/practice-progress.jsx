"use client";

import { useEffect } from "react";
import { buildProgressRows, collectMasteredByExam, progressLabels, progressText } from "../lib/practice-progress.mjs";

// Adds a "Your progress" card to the home screen: for each exam you practised, how many of its unique
// verified questions you have answered correctly (for example 50 / 100 - 50%).
// The numbers come from what the app already stores on this device (exam_prep_mastered_questions_*) and
// the existing availability API. The card is built straight in the DOM, so page.jsx stays untouched;
// once page.jsx renders it natively, delete this component.
const CARD_ID = "examprep-progress-card";
const MAX_ROWS = 3;

export default function PracticeProgress() {
  useEffect(() => {
    if (typeof window === "undefined" || typeof MutationObserver === "undefined") return undefined;
    let disposed = false;
    let timer = null;
    const availability = new Map(); // exam -> { name, available } | null
    const inflight = new Set();

    const readMastered = () => {
      const entries = [];
      try {
        for (let i = 0; i < localStorage.length; i += 1) {
          const key = localStorage.key(i);
          if (key && key.startsWith("exam_prep_mastered_questions")) entries.push([key, localStorage.getItem(key)]);
        }
      } catch { /* storage unavailable: no card */ }
      return collectMasteredByExam(entries);
    };

    const readLanguage = () => {
      try { return localStorage.getItem("exam_prep_language") === "hi" ? "hi" : "en"; } catch { return "en"; }
    };

    const loadAvailability = async (exam) => {
      if (availability.has(exam) || inflight.has(exam)) return;
      inflight.add(exam);
      try {
        const response = await fetch(`/api/questions?exam=${encodeURIComponent(exam)}&limit=100&mode=availability`, { cache: "no-store" });
        const body = await response.json();
        const available = Number(body?.meta?.available);
        availability.set(exam, response.ok && available > 0 ? { name: String(body?.exam?.name || exam), available } : null);
      } catch {
        inflight.delete(exam); // network problem: try again on a later render
        return;
      }
      inflight.delete(exam);
      if (!disposed) schedule();
    };

    const element = (tag, className, text) => {
      const node = document.createElement(tag);
      if (className) node.className = className;
      if (text !== undefined) node.textContent = text;
      return node;
    };

    function render() {
      timer = null;
      const host = document.querySelector(".dashboard-content");
      if (!host) return; // not on the home screen
      const existing = document.getElementById(CARD_ID);
      const mastered = readMastered();
      for (const exam of mastered.keys()) loadAvailability(exam);
      const rows = buildProgressRows(mastered, availability);
      if (!rows.length) {
        if (existing) existing.remove();
        return;
      }
      const language = readLanguage();
      const visible = rows.slice(0, MAX_ROWS);
      const signature = JSON.stringify([language, rows.length, visible]);
      if (existing && existing.dataset.signature === signature && existing.parentElement === host) return;

      const labels = progressLabels(language);
      const card = existing || element("section", "ep-progress-card");
      card.id = CARD_ID;
      card.dataset.signature = signature;
      card.setAttribute("aria-label", labels.title);
      card.replaceChildren();

      const head = element("div", "ep-progress-head");
      head.append(element("h3", "", labels.title), element("span", "", labels.subtitle));
      card.append(head);

      for (const row of visible) {
        const item = element("div", "ep-progress-row");
        const meta = element("div", "ep-progress-meta");
        meta.append(element("strong", "", row.name), element("span", "", progressText(row)));
        const track = element("div", "ep-progress-track");
        track.setAttribute("role", "progressbar");
        track.setAttribute("aria-valuemin", "0");
        track.setAttribute("aria-valuemax", "100");
        track.setAttribute("aria-valuenow", String(row.percent));
        const fill = element("div", "ep-progress-fill");
        fill.style.width = `${row.percent}%`;
        track.append(fill);
        item.append(meta, track);
        card.append(item);
      }
      if (rows.length > MAX_ROWS) card.append(element("p", "ep-progress-more", labels.more(rows.length - MAX_ROWS)));
      if (card.parentElement !== host) host.append(card);
    }

    function schedule() {
      if (disposed || timer !== null) return;
      timer = window.setTimeout(render, 250);
    }

    const observer = new MutationObserver(schedule);
    observer.observe(document.body, { childList: true, subtree: true });
    schedule();

    return () => {
      disposed = true;
      observer.disconnect();
      if (timer !== null) window.clearTimeout(timer);
      document.getElementById(CARD_ID)?.remove();
    };
  }, []);

  return null;
}
