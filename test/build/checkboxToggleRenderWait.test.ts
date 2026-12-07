import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import test from "node:test";

const ROOT = path.resolve(__dirname, "../../..");
const STEP = path.join(ROOT, "test", "integration", "checkboxToggle.test.ts");

/**
 * CR-564: the real-window step `checkbox-toggle` waited for the host's render only (build phase
 * `ready`) and then looked for the webview frame. In CI run 43079731969 it hung in that lookup until
 * its step budget; in CI run 47280337900 the host's render was ready while the page had not started
 * its runtime 10 s later. The step's render wait also asks for the page's answer: it shows the
 * current stage and reported ready for it.
 */
test("CR-564: checkbox-toggle waits for the page to show its render, not only the host", () => {
  const source = fs.readFileSync(STEP, "utf8");
  const wait = /async function waitForCheckboxRender\([\s\S]*?\n\}/u.exec(source)?.[0];
  assert.ok(wait, "checkboxToggle.test.ts declares waitForCheckboxRender");
  assert.match(wait, /&& preview\.webviewReady\b/u, "the render wait asks that the page reported ready");
  assert.match(wait, /preview\.shownRequestId === preview\.requestId\b/u,
    "the render wait asks that the stage the page is told about is the current request");
  assert.doesNotMatch(source, /\bwaitForRender\b/u, "no render of the step is waited on the host alone");
});
