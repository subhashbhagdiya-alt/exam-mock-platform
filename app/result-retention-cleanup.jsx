"use client";

import { useEffect } from "react";

const RETENTION_MS = 7 * 24 * 60 * 60 * 1000;
const RESULT_KEYS = ["exam_prep_local_history", "exam_prep_offline_results"];

export default function ResultRetentionCleanup() {
  useEffect(() => {
    const cutoff = Date.now() - RETENTION_MS;
    for (const key of RESULT_KEYS) {
      try {
        const parsed = JSON.parse(window.localStorage.getItem(key) || "[]");
        if (!Array.isArray(parsed)) continue;
        const retained = parsed.filter(item => {
          const createdAt = Date.parse(item?.created_at || "");
          return Number.isFinite(createdAt) && createdAt >= cutoff;
        });
        window.localStorage.setItem(key, JSON.stringify(retained));
      } catch {
        // Leave unreadable local data untouched rather than deleting it blindly.
      }
    }
  }, []);

  return null;
}
