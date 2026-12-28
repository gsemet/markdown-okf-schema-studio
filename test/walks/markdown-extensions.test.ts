/**
 * Walks of the markdown-extensions use cases on the walk bench (`bench.ts`): one test per use-case
 * path, each from its starting state to its final result, as the reader goes through it. The path of
 * the legacy alert markers and coloured spans (StRS-MDOKFSTUDIO-MDEXT-001) has its acceptance in the
 * gfm group; that of the radio choice (StRS-MDOKFSTUDIO-MDEXT-002) is `test/integration/radioChoice.test.ts`.
 */
import * as assert from "node:assert/strict";
import { test } from "node:test";

import { assertReadsBoldAlertsAndColours } from "../shared/markdownExtensionsReading";
import { fixtures, openWalk, until } from "./bench";

const CONTENT = "#sphinx-myst-preview-content";
/** An address of the host the fixture's unsafe declaration names; it never resolves. */
const PROBE = "https://example.invalid/probe";

// @tests_req StRS-MDOKFSTUDIO-MDEXT-001#S1
test("legacy bold alerts read as panels, and a coloured span keeps its safe colours only", async (t) => {
  const file = "bold-alerts-and-colours.md";
  const walk = await openWalk(t, { files: fixtures("gfm", file), open: file });
  if (!walk) return;
  await assertReadsBoldAlertsAndColours(walk.page);
  const asked = (): string[] => walk.requests.filter((address) => new URL(address).hostname === "example.invalid");
  assert.deepEqual(asked(), [], "the page asked for the address the document names");

  // The recorder is proved by a request made on purpose, stopped before it leaves the browser.
  await walk.page.route(PROBE, (route) => route.abort());
  await assert.rejects(walk.page.goto(PROBE));
  assert.deepEqual(asked(), [PROBE]);
});

// @tests_req StRS-MDOKFSTUDIO-MDEXT-002#S1
test("a click on a radio choice moves the x in the document, and the page shows the new choice", async (t) => {
  const walk = await openWalk(t, { files: fixtures("gfm", "radio-plan.md"), open: "radio-plan.md" });
  if (!walk) return;
  const radios = walk.page.locator(`${CONTENT} [role="radio"]`);
  /** What each option shows: whether its control is filled, and whether it says so. */
  const shown = () => radios.evaluateAll((controls) => controls.map((control) => {
    const look = getComputedStyle(control);
    return {
      checked: control.getAttribute("aria-checked"),
      filled: look.backgroundImage !== "none",
      round: look.borderTopLeftRadius === "50%" && parseFloat(look.width) > 0 && look.width === look.height,
    };
  }));
  const selected = { checked: "true", filled: true, round: true };
  const other = { checked: "false", filled: false, round: true };

  assert.equal(await walk.page.locator(`${CONTENT} [role="radiogroup"]`).count(), 1, "the options are not one group");
  assert.deepEqual(await shown(), [selected, other, other]);
  assert.deepEqual(await walk.page.locator(`${CONTENT} li`).allInnerTexts().then((texts) => texts.map((text) => text.trim())), [
    "A click in the margin around the block opens its editor",
    "Alt+click on the link opens the editor",
    "Leave as is: edit link-only blocks in the source",
  ]);

  const before = walk.documentText();
  const version = (): Promise<string | null> => walk.page.locator("html").getAttribute("data-sphinx-preview-document-version");
  const opened = await version();
  await radios.nth(2).click();

  const chosen = before
    .replace("- (x) A click in the margin", "- ( ) A click in the margin")
    .replace("- ( ) Leave as is", "- (x) Leave as is");
  await until("the document to hold the new choice", () => walk.documentText() !== before);
  assert.equal(walk.documentText(), chosen);
  await until("the page to show the render of the new text", async () =>
    await version() !== opened && await walk.page.locator(`${CONTENT} [aria-busy="true"]`).count() === 0);
  const changes = walk.appliedEdits();
  assert.equal(changes.length, 1, "the host did not change the document exactly once");
  assert.equal(changes[0]?.options?.ownUndoStep, true, "the change was not asked as its own undo step");

  assert.deepEqual(await shown(), [other, other, selected]);
  assert.equal(await radios.nth(2).evaluate((control) => control === document.activeElement), true,
    "the chosen option has not the focus");
  assert.equal(await walk.page.locator("[data-sphinx-preview-block-editor]").count(), 0, "a block editor opened");
});
