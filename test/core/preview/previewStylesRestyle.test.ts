import * as assert from "node:assert/strict";
import { test } from "node:test";

import { PREVIEW_THEME_CSS } from "../../../src/core/preview/previewStyles";

const selectors = (css: string): string => css.replace(/\/\*[\s\S]*?\*\//gu, "").replace(/\{[^{}]*\}/gu, "{}");

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-223#S1
test("no style rule of the page is keyed on a line number or on the place of a block among all blocks", () => {
  const written = selectors(PREVIEW_THEME_CSS);
  // A content patch writes the new line numbers on the blocks it keeps: a rule that names such an
  // attribute restyles each of them.
  assert.doesNotMatch(written, /\[data-(?:line|end-line|sphinx-source-line|sphinx-source-end-line|sphinx-preview-block)(?=[\]=~|^$*])/u);
  // A rule that counts the top-level blocks restyles those after each insertion.
  assert.doesNotMatch(written, /#sphinx-myst-preview-content\s*>\s*[^,{]*:nth-(?:last-)?child\([^)]*\bof\b/u);
});
