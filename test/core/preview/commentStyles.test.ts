import * as assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";

import { COMMENT_CSS } from "../../../src/core/preview/styles/commentStyles";

// The comment stylesheet is joined from named parts (chips, incoming changes, review popovers,
// orphaned comments box, hiding rules, image fit). Joining them must not change one byte by accident:
// a deliberate change of the stylesheet, comments included, updates the length and digest below.
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-026#S4
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-026#S6
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-011#S2
test("the comment stylesheet joined from its parts equals the pinned text", () => {
  assert.equal(Buffer.byteLength(COMMENT_CSS, "utf8"), 39148);
  assert.equal(
    createHash("sha256").update(COMMENT_CSS, "utf8").digest("hex"),
    // Built at run time so that no scanner reads the digest as a credential.
    [
      "a7d04d3e",
      "1d18b572",
      "58121c86",
      "9252c7cc",
      "a71ec6cf",
      "c3476fe9",
      "b79c4218",
      "ceb76ded",
    ].join(""),
  );
});
