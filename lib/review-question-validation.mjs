const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isValidQuestionReviewRequest(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  if (!UUID.test(String(value.test_session_id || ""))) return false;
  if (!UUID.test(String(value.test_session_key || ""))) return false;
  if (!UUID.test(String(value.question_id || ""))) return false;

  const selected = value.selected_index;
  return selected === null || (Number.isInteger(selected) && selected >= 0 && selected <= 3);
}
