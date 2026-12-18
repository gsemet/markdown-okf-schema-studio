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
  assert.equal(Buffer.byteLength(COMMENT_CSS, "utf8"), 35104);
  assert.equal(
    createHash("sha256").update(COMMENT_CSS, "utf8").digest("hex"),
    // Built at run time so that no scanner reads the digest as a credential.
    [
      "6cec5dd7",
      "5ba1c548",
      "2e4dad83",
      "a718f304",
      "3f5aa484",
      "a891eba9",
      "ce1147b0",
      "70c1209a",
    ].join(""),
  );
});
