"use client";

import { useEffect } from "react";

// Adds a "Syllabus & exam pattern" link card to the home and Exams screens so every exam's guide
// (/syllabus) is one tap away. It is built straight in the DOM, so page.jsx stays untouched; once
// page.jsx renders the link itself, delete this component.
const LINK_CLASS = "ep-syllabus-link";
const HOSTS = [
  { selector: ".dashboard-content", where: "append" },
  { selector: ".boards-content", where: "prepend" }
];

export default function SyllabusLink() {
  useEffect(() => {
    if (typeof window === "undefined" || typeof MutationObserver === "undefined") return undefined;
    let timer = null;
    let disposed = false;

    const language = () => {
      try { return localStorage.getItem("exam_prep_language") === "hi" ? "hi" : "en"; } catch { return "en"; }
    };

    function ensure() {
      timer = null;
      const hi = language() === "hi";
      const title = hi ? "सिलेबस और परीक्षा पैटर्न" : "Syllabus & exam pattern";
      const subtitle = hi ? "हर परीक्षा में क्या पढ़ना है और क्या नहीं" : "What to study, and what to skip, for every exam";
      for (const { selector, where } of HOSTS) {
        const host = document.querySelector(selector);
        if (!host) continue;
        let link = host.querySelector(`:scope > .${LINK_CLASS}`);
        if (!link) {
          link = document.createElement("a");
          link.className = LINK_CLASS;
          link.href = "/syllabus";
          link.append(document.createElement("strong"), document.createElement("span"));
          if (where === "prepend") host.prepend(link); else host.append(link);
        }
        const [strong, span] = link.children;
        if (strong.textContent !== title) strong.textContent = title;
        if (span.textContent !== subtitle) span.textContent = subtitle;
      }
    }

    function schedule() {
      // The exam screen ticks its timer every second; leave it alone while a test is running.
      if (disposed || timer !== null || document.querySelector(".shell.exam-active")) return;
      timer = window.setTimeout(ensure, 250);
    }

    const observer = new MutationObserver(schedule);
    observer.observe(document.body, { childList: true, subtree: true });
    schedule();

    return () => {
      disposed = true;
      observer.disconnect();
      if (timer !== null) window.clearTimeout(timer);
      document.querySelectorAll(`.${LINK_CLASS}`).forEach((node) => node.remove());
    };
  }, []);

  return null;
}
