/**
 * Walks of the gfm use cases on the walk bench (`bench.ts`): one test per use-case path, each from
 * its starting state to its final result, as the reader sees it. The walks of the two code paths
 * (StRS-MDOKFSTUDIO-GFM-001) have their acceptance in the code-blocks group, those of the two GFM
 * paths (StRS-MDOKFSTUDIO-GFM-003) in the gfm group.
 */
import * as assert from "node:assert/strict";
import { test } from "node:test";

import {
  assertReadsAlertAndRawTable,
  assertReadsDiff,
  assertReadsHighlightedCode,
  assertReadsPastedProse,
} from "../shared/gfmReading";
import { fixtures, openWalk, until } from "./bench";

// @tests_req StRS-MDOKFSTUDIO-GFM-001#S1
test("a python block reads in colour, its lines numbered", async (t) => {
  const files = fixtures("code-blocks", "read-code.md");
  const walk = await openWalk(t, { files, open: "read-code.md" });
  if (!walk) return;
  await assertReadsHighlightedCode(walk.page, files["read-code.md"]);
});

// @tests_req StRS-MDOKFSTUDIO-GFM-001#S2
test("a diff block marks its added and deleted lines in a full-width panel", async (t) => {
  const files = fixtures("code-blocks", "review-diff.md");
  const walk = await openWalk(t, { files, open: "review-diff.md" });
  if (!walk) return;
  await assertReadsDiff(walk.page, files["review-diff.md"]);
});

// @tests_req StRS-MDOKFSTUDIO-GFM-003#S1
test("a pasted address is a link, beside struck text, a footnote and an aligned table", async (t) => {
  const walk = await openWalk(t, { files: fixtures("gfm", "paste-link-table.md"), open: "paste-link-table.md" });
  if (!walk) return;
  await assertReadsPastedProse(walk.page);
  await walk.page.locator("#sphinx-myst-preview-content a", { hasText: "https://example.com/plan" }).click();
  await until("the host to open the pasted address", () => walk.host.openedLinks.length > 0);
  assert.deepEqual(walk.host.openedLinks, ["https://example.com/plan"]);
});

// @tests_req StRS-MDOKFSTUDIO-GFM-003#S2
test("an alert reads as a note, beside a raw table with its spans and colours", async (t) => {
  const walk = await openWalk(t, { files: fixtures("gfm", "alerts-raw-table.md"), open: "alerts-raw-table.md" });
  if (!walk) return;
  await assertReadsAlertAndRawTable(walk.page);
});
