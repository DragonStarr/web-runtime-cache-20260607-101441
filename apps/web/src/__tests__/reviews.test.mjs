import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizePositiveReviewTags } from "../lib/reviews.js";
import { POSITIVE_REVIEW_TAGS } from "../lib/theme.js";

test("reviews accept only positive allowlisted tags", () => {
  const first = POSITIVE_REVIEW_TAGS[0];
  const second = POSITIVE_REVIEW_TAGS[1];
  assert.deepEqual(normalizePositiveReviewTags([first, first, second]).tags, [first, second]);
});

test("reviews reject arbitrary negative or unknown tags", () => {
  assert.equal(normalizePositiveReviewTags(["rude"]).ok, false);
  assert.equal(normalizePositiveReviewTags(["bad person"]).ok, false);
  assert.equal(normalizePositiveReviewTags([]).ok, false);
});
