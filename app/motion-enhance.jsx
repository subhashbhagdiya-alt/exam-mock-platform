"use client";

import { useEffect } from "react";
import { buildSubjectInsight, levelFor, parseSubjectLabel, shouldCelebrate } from "../lib/motion-insights.mjs";

const CONFETTI_COLORS = ["#8f80ff", "#63e6e2", "#48e6a2", "#ffd166", "#ff7a90", "#72b8ff"];

function prefersReducedMotion() {
  return typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function enhanceSubjects() {
  const box = document.querySelector(".subject-analysis");
  if (!box) return;
  const rows = [];
  box.querySelectorAll(".subject-row").forEach(row => {
    const name = row.querySelector(".subject-row-head b")?.textContent?.trim() || "";
    const parsed = parseSubjectLabel(row.querySelector(".subject-row-head span")?.textContent);
    if (!name || !parsed) return;
    const level = levelFor(parsed.pct);
    if (row.dataset.level !== level) row.dataset.level = level;
    rows.push({ name, ...parsed });
  });

  const heading = box.querySelector("h2")?.textContent || "";
  const hi = /[\u0900-\u097F]/.test(heading);
  const insight = buildSubjectInsight(rows, hi);
  let node = box.querySelector(":scope > .ep-subject-insight");
  if (!insight) {
    if (node) node.remove();
    return;
  }
  if (node && node.dataset.sig === insight.signature) return;
  if (!node) {
    node = document.createElement("div");
    node.className = "ep-subject-insight";
    node.setAttribute("role", "note");
    const list = box.querySelector(".subject-list");
    if (list) box.insertBefore(node, list);
    else box.appendChild(node);
  }
  node.dataset.sig = insight.signature;
  node.textContent = "";
  const chips = document.createElement("div");
  chips.className = "ep-insight-chips";
  insight.parts.forEach(part => {
    const chip = document.createElement("span");
    chip.className = "ep-insight-chip";
    chip.dataset.kind = part.kind;
    const label = document.createElement("small");
    label.textContent = part.label;
    chip.appendChild(label);
    chip.appendChild(document.createTextNode(part.name + " · " + part.value));
    chips.appendChild(chip);
  });
  const tip = document.createElement("p");
  tip.className = "ep-insight-tip";
  tip.textContent = insight.tip;
  node.appendChild(chips);
  node.appendChild(tip);
}

function burstConfetti() {
  const layer = document.createElement("div");
  layer.className = "ep-confetti";
  layer.setAttribute("aria-hidden", "true");
  for (let i = 0; i < 36; i += 1) {
    const piece = document.createElement("span");
    piece.style.setProperty("--x", Math.round(Math.random() * 100) + "%");
    piece.style.setProperty("--c", CONFETTI_COLORS[i % CONFETTI_COLORS.length]);
    piece.style.setProperty("--d", (1.9 + Math.random() * 1.2).toFixed(2) + "s");
    piece.style.setProperty("--delay", (Math.random() * 0.5).toFixed(2) + "s");
    piece.style.setProperty("--drift", Math.round(Math.random() * 160 - 80) + "px");
    piece.style.setProperty("--spin", Math.round(360 + Math.random() * 540) + "deg");
    layer.appendChild(piece);
  }
  document.body.appendChild(layer);
  window.setTimeout(() => layer.remove(), 3600);
}

function celebrateOnce() {
  const hero = document.querySelector(".result-hero");
  if (!hero || hero.dataset.epCelebrated) return;
  hero.dataset.epCelebrated = "1";
  if (prefersReducedMotion()) return;
  const accuracy = parseInt(document.querySelector(".performance-meter strong")?.textContent || "", 10);
  if (shouldCelebrate(accuracy)) burstConfetti();
}

export default function MotionEnhance() {
  useEffect(() => {
    if (typeof window === "undefined" || typeof MutationObserver === "undefined") return undefined;
    let frame = 0;
    const run = () => {
      frame = 0;
      if (!document.querySelector(".result-content")) return;
      enhanceSubjects();
      celebrateOnce();
    };
    const observer = new MutationObserver(() => {
      if (!frame) frame = window.requestAnimationFrame(run);
    });
    observer.observe(document.body, { childList: true, subtree: true, characterData: true });
    run();
    return () => {
      observer.disconnect();
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, []);

  return null;
}
