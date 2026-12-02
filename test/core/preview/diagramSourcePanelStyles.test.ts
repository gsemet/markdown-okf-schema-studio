/**
 * Requirement test of the source panel of a diagram that cannot be drawn, in the theme sheet
 * (`PREVIEW_THEME_CSS`): the panel is hidden while the diagram is drawn and shown when its render
 * state is `error` or `unavailable`, in the two shapes a figure has: a diagram followed by its
 * panel (a fence, a body) and a diagram inside the link to its file, the panel after the link.
 */
import * as assert from "node:assert/strict";
import { test } from "node:test";

import { PREVIEW_THEME_CSS } from "../../../src/core/preview/previewStyles";

const CONTENT = "#sphinx-myst-preview-content";
const FAILED = ':is([data-render-state="error"], [data-render-state="unavailable"])';

/** The selectors and the declarations of every rule whose selector list holds `selector`. */
function rulesWith(selector: string): Array<{ selectors: string[]; body: string }> {
  const rules: Array<{ selectors: string[]; body: string }> = [];
  for (const match of PREVIEW_THEME_CSS.matchAll(/([^{}]+)\{([^{}]*)\}/gu)) {
    const selectors = match[1]!.replace(/\/\*[\s\S]*?\*\//gu, "").split(/,\s*(?=#)/u).map((item) => item.trim());
    if (selectors.includes(selector)) rules.push({ selectors, body: match[2]! });
  }
  return rules;
}

// @tests_req SwRS-MDOKFSTUDIO-DIAG-136#S1
// @tests_req SwRS-MDOKFSTUDIO-DIAG-134#S1
test("the source panel of a diagram is hidden while it is drawn", () => {
  const rules = rulesWith(`${CONTENT} details.myst-diagram-source`);
  assert.ok(rules.some((rule) => /display: none;/u.test(rule.body)), "the panel starts hidden");
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-136#S1
// @tests_req SwRS-MDOKFSTUDIO-DIAG-134#S1
test("one rule shows the source panel of a diagram that cannot be drawn, in both shapes", () => {
  const direct = `${CONTENT} .myst-diagram${FAILED} ~ details.myst-diagram-source`;
  const file = `${CONTENT} a.myst-diagram-file:has(> .myst-diagram${FAILED}) ~ details.myst-diagram-source`;
  const shown = rulesWith(direct);
  assert.equal(shown.length, 1, "a rule for the diagram written in the document");
  assert.ok(shown[0]!.selectors.includes(file), "the same rule covers the diagram read from a file");
  assert.match(shown[0]!.body, /display: block;/u);
  // The rule comes after the hiding one, with the same weight for the panel: the later one wins.
  const hidden = PREVIEW_THEME_CSS.indexOf(`${CONTENT} details.myst-diagram-source {`);
  assert.ok(hidden >= 0 && hidden < PREVIEW_THEME_CSS.indexOf(direct), "the showing rule is after the hiding one");
});
