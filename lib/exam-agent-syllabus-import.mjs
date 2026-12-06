export const MAX_SYLLABUS_PDF_BYTES = 3 * 1024 * 1024;

export function validateSyllabusPdfBase64(value) {
  if (typeof value !== "string" || !value.length) throw new Error("PDF file is empty.");
  if (value.length > Math.ceil(MAX_SYLLABUS_PDF_BYTES / 3) * 4) throw new Error("PDF must be 3 MB or smaller.");
  if (!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(value)) throw new Error("PDF encoding is invalid.");
  const buffer = Buffer.from(value, "base64");
  if (!buffer.length || buffer.length > MAX_SYLLABUS_PDF_BYTES) throw new Error("PDF must be 3 MB or smaller.");
  if (buffer.toString("base64") !== value) throw new Error("PDF encoding is invalid.");
  if (buffer.length < 8 || buffer.subarray(0, 5).toString("ascii") !== "%PDF-") throw new Error("Only a valid PDF syllabus is supported.");
  return buffer;
}

export function validateExtractedSyllabus(data) {
  if (!data || typeof data !== "object" || !Array.isArray(data.topics)) throw new Error("PDF se syllabus topics extract nahi ho sake.");
  const seen = new Set();
  const topics = data.topics.slice(0, 80).flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const subject = String(item.subject || "General").trim().slice(0, 80);
    const name = String(item.name || "").trim().slice(0, 160);
    const key = (subject + "|" + name).toLowerCase();
    if (!name || seen.has(key)) return [];
    seen.add(key);
    return [{ subject, name, frequency: 0, verifiedQuestions: 0, weak: false, mastery: 50, evidence: "pdf-syllabus-unverified" }];
  });
  if (!topics.length) throw new Error("PDF mein readable syllabus topics nahi mile. Manual entry use karein.");
  return { topics, notice: "PDF se extract kiye gaye topics hain; PYQ counts aur verified-question counts zero rakhe gaye hain." };
}
