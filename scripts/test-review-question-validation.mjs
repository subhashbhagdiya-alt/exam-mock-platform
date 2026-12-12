import assert from "node:assert/strict";
import { isValidQuestionReviewRequest } from "../lib/review-question-validation.mjs";

const valid = {
  test_session_id: "11111111-1111-4111-8111-111111111111",
  test_session_key: "22222222-2222-4222-8222-222222222222",
  question_id: "33333333-3333-4333-8333-333333333333",
  selected_index: 2
};

assert.equal(isValidQuestionReviewRequest(valid), true);
assert.equal(isValidQuestionReviewRequest({ ...valid, selected_index: null }), true);
assert.equal(isValidQuestionReviewRequest({ ...valid, selected_index: 0 }), true);
assert.equal(isValidQuestionReviewRequest({ ...valid, selected_index: 3 }), true);
assert.equal(isValidQuestionReviewRequest({ ...valid, selected_index: 4 }), false);
assert.equal(isValidQuestionReviewRequest({ ...valid, selected_index: -1 }), false);
assert.equal(isValidQuestionReviewRequest({ ...valid, selected_index: "2" }), false);
assert.equal(isValidQuestionReviewRequest({ ...valid, test_session_id: "bad" }), false);
assert.equal(isValidQuestionReviewRequest({ ...valid, test_session_key: "bad" }), false);
assert.equal(isValidQuestionReviewRequest({ ...valid, question_id: "bad" }), false);
assert.equal(isValidQuestionReviewRequest(null), false);
assert.equal(isValidQuestionReviewRequest([]), false);

console.log("Question review request validation tests passed.");
