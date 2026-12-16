/**
 * The four paths of the use case "Embed the Studio in a web application" (StRS-MDOKFSTUDIO-EMBED-001)
 * walked in a real Chromium: a test page over `http://127.0.0.1` creates a Studio with `createStudio`
 * from the web host bundle (`out/embed/host/`), over in-memory files that answer after a delay, and the
 * test acts in the sandboxed frame the way a reader does (real key presses and clicks) and reads what
 * the application heard. The bench of this use case is Chromium, not VS Code: see "Benches" in
 * `requirements/guidelines/project.guidelines.md`. Skipped, with a message, when no Chromium starts
 * (`STUDIO_REQUIRE_CHROMIUM=1` makes that a failure).
 */
import * as assert from "node:assert/strict";
import { test } from "node:test";

import type { Frame } from "playwright-core";

import { TIMEOUT_MS } from "../page/chromiumPage";
import { appState, callStudio, changesHeard, launchHost, openHostPage, shownFrame, startStudio } from "./hostPage";

const TEXT = "# Title\n\nFirst paragraph.\n\nSecond paragraph.\n\n- [ ] task\n";
const TEXTBOX = "textarea[aria-label='Raw Markdown block']";

/** Turns edit mode on in the frame, with the key a reader uses. */
async function enterEditMode(frame: Frame): Promise<void> {
  await frame.click("h1");
  await frame.press("body", "e");
  await frame.waitForSelector("[data-sphinx-preview-edit-toggle][data-edit-mode='on']");
}

/** Opens the block that shows `text`, in edit mode, and types `typed` over it. */
async function typeInBlock(frame: Frame, text: string, typed: string): Promise<void> {
  await frame.click(`p:has-text("${text}")`);
  await frame.waitForSelector(TEXTBOX);
  await frame.fill(TEXTBOX, typed);
}

/** Selects the first `word` of the text the page shows. */
const selectWord = (frame: Frame, word: string): Promise<void> => frame.evaluate((wanted) => {
  const walker = document.createTreeWalker(document.querySelector("#sphinx-myst-preview-content")!, NodeFilter.SHOW_TEXT);
  let node = walker.nextNode()!;
  while (!node.textContent!.includes(wanted)) node = walker.nextNode()!;
  const range = document.createRange();
  range.setStart(node, node.textContent!.indexOf(wanted));
  range.setEnd(node, node.textContent!.indexOf(wanted) + wanted.length);
  window.getSelection()!.removeAllRanges();
  window.getSelection()!.addRange(range);
}, word);

/** Leaves the open text box (the block keeps what was typed), so that Ctrl+Z reaches the document and not the text box. */
async function leaveTextBox(frame: Frame): Promise<void> {
  await frame.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await frame.waitForSelector(TEXTBOX, { state: "detached" });
}

// @accepts_req StRS-MDOKFSTUDIO-EMBED-001#S1
test("the application opens a document, the reader edits a block, and undo and redo are reported", { timeout: 6 * TIMEOUT_MS }, async (t) => {
  const browser = await launchHost(t);
  if (!browser) return;
  try {
    const { context, page } = await openHostPage(browser);
    try {
      const frame = await startStudio(page, { text: TEXT, files: { "doc.md": TEXT }, latency: 40 });
      assert.match(await frame.innerText("body"), /First paragraph\./u);
      assert.deepEqual((await appState(page)).changes, [], "showing the text changes nothing");

      await enterEditMode(frame);
      await typeInBlock(frame, "First paragraph.", "First, edited.");
      const first = TEXT.replace("First paragraph.", "First, edited.");
      assert.deepEqual(await changesHeard(page, 1), [first], "the whole text, after the autosave");

      // A second autosave is a second undo step.
      await frame.fill(TEXTBOX, "First, edited twice.");
      const second = TEXT.replace("First paragraph.", "First, edited twice.");
      assert.deepEqual(await changesHeard(page, 2), [first, second]);

      await leaveTextBox(frame);
      await frame.press("body", "Control+z");
      assert.deepEqual(await changesHeard(page, 3), [first, second, first], "one undo goes back one autosave");
      await frame.press("body", "Control+y");
      assert.deepEqual(await changesHeard(page, 4), [first, second, first, second], "redo reports the text again");
    } finally {
      await context.close();
    }
  } finally {
    await browser.close();
  }
});

// @accepts_req StRS-MDOKFSTUDIO-EMBED-001#S2
test("a text the application sets while a block is open never overwrites what is typed", { timeout: 6 * TIMEOUT_MS }, async (t) => {
  const browser = await launchHost(t);
  if (!browser) return;
  try {
    const { context, page } = await openHostPage(browser);
    try {
      const frame = await startStudio(page, { text: TEXT, files: { "doc.md": TEXT }, latency: 40 });
      await enterEditMode(frame);
      await typeInBlock(frame, "First paragraph.", "First, typed.");
      const [typed] = await changesHeard(page, 1);

      // The same text: nothing happens, the application hears nothing.
      assert.equal(await callStudio(page, "setText", typed), "done");
      await page.waitForTimeout(800);
      assert.equal((await appState(page)).changes.length, 1);
      assert.equal(await frame.inputValue(TEXTBOX), "First, typed.");

      // A change elsewhere, above the open block: no notice, the text box stays open, and the block it
      // edits moved with the change, as the next text it reports shows.
      const elsewhere = typed!.replace("# Title", "# Title, set by the application\n\nAdded above the open block.");
      assert.equal(await callStudio(page, "setText", elsewhere), "done");
      await page.waitForTimeout(800);
      assert.equal(await frame.locator("[data-studio-notice]").count(), 0, "a change elsewhere needs no notice");
      assert.equal(await frame.inputValue(TEXTBOX), "First, typed.", "the open block is still being edited");
      assert.equal((await appState(page)).changes.length, 1, "setText is never reported back");
      await frame.fill(TEXTBOX, "First, typed more.");
      const moved = (await changesHeard(page, 2))[1];
      assert.equal(moved, elsewhere.replace("First, typed.", "First, typed more."), "the edit landed in its block, below the new text");

      // A change in the open block: the typed text stays, a notice offers the new text.
      await frame.fill(TEXTBOX, "First, typed once more.");
      const conflicting = moved!.replace("First, typed more.", "First, set by the application.");
      assert.equal(await callStudio(page, "setText", conflicting), "done");
      await frame.waitForSelector("[data-studio-notice]");
      assert.match(await frame.innerText("[data-studio-notice]"), /Reload/u);
      assert.equal(await frame.inputValue(TEXTBOX), "First, typed once more.", "the typed text stays");

      await frame.click("[data-studio-notice] button:has-text('Reload')");
      await frame.waitForSelector('p:has-text("First, set by the application.")');
      await frame.waitForSelector(TEXTBOX, { state: "detached" });
      const before = (await appState(page)).changes.length;
      await frame.press("body", "Control+z");
      await page.waitForTimeout(1200);
      assert.equal((await appState(page)).changes.length, before, "after Reload, undo changes nothing");
      assert.match(await frame.innerText("body"), /First, set by the application\./u);
    } finally {
      await context.close();
    }
  } finally {
    await browser.close();
  }
});

// @accepts_req StRS-MDOKFSTUDIO-EMBED-001#S3
test("the application changes the mode at run time and the page follows it", { timeout: 6 * TIMEOUT_MS }, async (t) => {
  const browser = await launchHost(t);
  if (!browser) return;
  try {
    const { context, page } = await openHostPage(browser);
    try {
      const frame = await startStudio(page, { text: TEXT, files: { "doc.md": TEXT }, mode: "readwrite", userName: "Reviewer", latency: 40 });
      await enterEditMode(frame);
      await typeInBlock(frame, "First paragraph.", "Typed, not yet saved.");

      // Leaving read-write first writes the typed text: it is heard before the promise resolves.
      const typed = TEXT.replace("First paragraph.", "Typed, not yet saved.");
      const answer = await page.evaluate(async () => {
        const app = (window as unknown as { __app: { changes: string[]; studio: { setMode(mode: string): Promise<void> } } }).__app;
        await app.studio.setMode("limited");
        return [...app.changes];
      });
      assert.deepEqual(answer, [typed], "the text typed in the open block arrives in onChange before setMode resolves");
      await frame.waitForSelector("[data-sphinx-preview-edit-toggle]", { state: "hidden" });
      await frame.waitForSelector(TEXTBOX, { state: "detached" });

      // Limited: a checkbox toggles, and the text is reported.
      await frame.click("input.myst-checkbox");
      const ticked = typed.replace("- [ ] task", "- [x] task");
      assert.deepEqual(await changesHeard(page, 2), [typed, ticked]);

      // Limited: a comment is added, stored in the Markdown and reported with the author the application named.
      await selectWord(frame, "Second");
      await frame.click("[data-okf-comment-create]");
      await frame.fill("[data-okf-comment-compose-input]", "A note for the author.");
      await frame.click("[data-okf-comment-compose-save]");
      const commented = (await changesHeard(page, 3))[2]!;
      assert.match(commented, /A note for the author\./u);
      assert.match(commented, /<!-- COMMENT:\w+:start -->/u, "the comment is stored in the Markdown");
      assert.match(commented, /name="Reviewer"/u, "the author is the name the application gave");

      // Read-only: the Edit button stays absent and nothing changes the text.
      assert.equal(await callStudio(page, "setMode", "readonly"), "done");
      await frame.waitForSelector("[data-sphinx-preview-edit-toggle]", { state: "hidden" });
      await frame.press("body", "e");
      await frame.click("input.myst-checkbox", { force: true });
      await frame.click('p:has-text("Second paragraph.")');
      await page.waitForTimeout(1200);
      assert.equal(await frame.locator(TEXTBOX).count(), 0, "no text box opens");
      await selectWord(frame, "Second");
      await page.waitForTimeout(600);
      assert.equal(await frame.locator("[data-okf-comment-create]").isDisabled(), true, "the Comment button is shown unavailable");
      assert.equal(await frame.locator("input.myst-checkbox").isDisabled(), true, "so is the checkbox");
      assert.deepEqual((await appState(page)).changes, [typed, ticked, commented], "nothing changes the text");
    } finally {
      await context.close();
    }
  } finally {
    await browser.close();
  }
});

// @accepts_req StRS-MDOKFSTUDIO-EMBED-001#S4
test("dispose writes the typed text last, and a new Studio works in the same container", { timeout: 6 * TIMEOUT_MS }, async (t) => {
  const browser = await launchHost(t);
  if (!browser) return;
  try {
    const { context, page } = await openHostPage(browser);
    try {
      const frame = await startStudio(page, { text: TEXT, files: { "doc.md": TEXT }, latency: 40 });
      await enterEditMode(frame);
      await typeInBlock(frame, "First paragraph.", "Typed at the end.");

      const typed = TEXT.replace("First paragraph.", "Typed at the end.");
      const answer = await page.evaluate(async () => {
        const app = (window as unknown as { __app: { changes: string[]; studio: { dispose(): Promise<void> } } }).__app;
        await app.studio.dispose();
        return [...app.changes];
      });
      assert.equal(answer.at(-1), typed, "the last onChange is the text typed and not yet saved");
      assert.equal(await page.locator("#studio iframe").count(), 0, "the frame is removed");

      // A new Studio in the same container, over the text the application saved.
      const fresh = await startStudio(page, { text: typed, files: { "doc.md": typed }, latency: 40 });
      assert.match(await fresh.innerText("body"), /Typed at the end\./u);
      assert.equal(await page.locator("#studio iframe").count(), 1);
      await enterEditMode(fresh);
      await typeInBlock(fresh, "Second paragraph.", "Second, in the new Studio.");
      const heard = await changesHeard(page, answer.length + 1);
      assert.equal(heard.at(-1), typed.replace("Second paragraph.", "Second, in the new Studio."));
      assert.equal((await shownFrame(page)).url(), "about:srcdoc");
    } finally {
      await context.close();
    }
  } finally {
    await browser.close();
  }
});
