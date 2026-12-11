import * as assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";

import { COMMENT_CSS } from "../../../src/core/preview/styles/commentStyles";

// The comment stylesheet is joined from named parts (chips, incoming changes, review popovers,
// orphaned comments box, hiding rules, image fit). Joining them must not change one byte by accident:
// a deliberate change of the stylesheet, comments included, updates the length and digest below.
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-143#S4
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-143#S6
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-028#S2
test("the comment stylesheet joined from its parts equals the pinned text", () => {
  assert.equal(Buffer.byteLength(COMMENT_CSS, "utf8"), 30924);
  assert.equal(
    createHash("sha256").update(COMMENT_CSS, "utf8").digest("hex"),
    "6e98096c27b25d316790e901fcff23afb9cafa7e8baf65ac12800208c6b7dc96",
  );
});
