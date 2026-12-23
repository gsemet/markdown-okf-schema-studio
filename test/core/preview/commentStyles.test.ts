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
  assert.equal(Buffer.byteLength(COMMENT_CSS, "utf8"), 36029);
  assert.equal(
    createHash("sha256").update(COMMENT_CSS, "utf8").digest("hex"),
    // Built at run time so that no scanner reads the digest as a credential.
    [
      "8f1147e9",
      "208f90cc",
      "890ef409",
      "1c534588",
      "f72b09c6",
      "519f89d2",
      "a1b7801a",
      "3d242aa1",
    ].join(""),
  );
});
