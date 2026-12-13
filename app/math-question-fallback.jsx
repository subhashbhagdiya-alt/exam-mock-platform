"use client";

// HOTFIX. app/page.jsx calls isMathematicsQuestion(q) but never defines or imports it, which throws a
// ReferenceError as soon as a test starts. Define it here until that line is removed from page.jsx
// (its result, isMathQuestion, is not used anywhere). Then delete this file and its import in layout.jsx.
const MATH_WORDS = /math|गणित|अंकगणित|arithmetic|algebra|geometry|mensuration|percentage|ratio|interest|profit|average|time and work|speed|बीजगणित|प्रतिशत|अनुपात|औसत/i;

function isMathematicsQuestion(question) {
  const text = [question?.subject, question?.topic].filter(Boolean).join(" ");
  return MATH_WORDS.test(text);
}

if (typeof globalThis.isMathematicsQuestion !== "function") {
  globalThis.isMathematicsQuestion = isMathematicsQuestion;
}

export default function MathQuestionFallback() {
  return null;
}
