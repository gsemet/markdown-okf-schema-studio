/**
 * The four paths of the use case "Embed the Studio in a web application" (StRS-MDOKFSTUDIO-EMBED-001)
 * walked in a real Chromium: a test page over `http://127.0.0.1` creates a Studio with `createStudio`
 * from the web host bundle (`out/embed/host/`), over in-memory files that answer after a delay, and the
 * test acts in the sandboxed frame the way a reader does (real key presses and clicks) and reads what
 * the application heard. The application is played by the test, through the public API only. The bench
 * of this use case is Chromium, not VS Code: see "Benches" in `requirements/guidelines/project.guidelines.md`.
 * Each walk is the "Tested by" of its path and, since it runs on the product itself, its "Accepted by" too
 * (with the walks of the packed package, `test/embed/editing.test.ts`). Skipped, with a message, when no
 * Chromium starts or the web host is not built (`STUDIO_REQUIRE_CHROMIUM=1` makes that a failure).
 */
import * as assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import type { Frame, Page } from "playwright-core";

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

/** Types over the text of the text box `selector` as a reader does: a click in it, select all, the keys. */
async function typeOver(frame: Frame, selector: string, typed: string): Promise<void> {
  await frame.click(selector);
  await frame.page().keyboard.press("ControlOrMeta+a");
  await frame.page().keyboard.type(typed);
}

/** Opens the block that shows `text`, in edit mode, and types `typed` over it. */
async function typeInBlock(frame: Frame, text: string, typed: string): Promise<void> {
  await frame.click(`p:has-text("${text}")`);
  await frame.waitForSelector(TEXTBOX);
  await typeOver(frame, TEXTBOX, typed);
}

/** Double-clicks the first word of the paragraph that shows `text`, the way a reader selects a word. */
async function doubleClickFirstWord(frame: Frame, text: string): Promise<void> {
  await frame.dblclick(`p:has-text("${text}")`, { position: { x: 8, y: 8 } });
  assert.equal(await frame.evaluate(() => window.getSelection()!.toString().trim()), text.split(/\W/u)[0], "the word is selected");
}

/** Leaves the open text box with the block editor's "done" key, so that Ctrl+Z reaches the document and not the text box. */
async function leaveTextBox(frame: Frame): Promise<void> {
  await frame.page().keyboard.press("Control+Enter");
  await frame.waitForSelector(TEXTBOX, { state: "detached" });
}

/** Waits until the page runs no worker any more: a terminated worker leaves a moment later. */
async function noRenderWorkerLeft(page: Page): Promise<void> {
  const deadline = Date.now() + TIMEOUT_MS;
  while (page.workers().length > 0 && Date.now() < deadline) await page.waitForTimeout(50);
  assert.equal(page.workers().length, 0, "the page has no render worker left");
}

/** How many times a walk types again when the autosave went before the application's call. */
const TRIES = 5;

/**
 * The reader types over the open block, then the application calls `method` on its instance while that
 * text is not yet written: what it has heard is read and the call is made in one script call. When the
 * autosave went first, no call is made (a disposed Studio could not be tried again) and another text is
 * typed. Returns the typed line, the whole text with it, what the application had heard when it made
 * the call, and what it had heard when the call resolved.
 */
async function callBeforeTheAutosave(
  t: TestContext,
  page: Page,
  frame: Frame,
  call: { method: "setMode"; args: ["limited"] } | { method: "dispose"; args: [] },
): Promise<{ line: string; typed: string; before: string[]; after: string[] }> {
  for (let attempt = 1; attempt <= TRIES; attempt += 1) {
    const line = attempt === 1 ? "Typed, not yet saved." : `Typed again, ${attempt}.`;
    if (attempt > 1) await typeOver(frame, TEXTBOX, line);
    const typed = TEXT.replace("First paragraph.", line);
    const heard = await page.evaluate(async ({ text, method, args }) => {
      const app = (window as unknown as { __app: { changes: string[]; studio: Record<string, (...rest: unknown[]) => Promise<void>> } }).__app;
      const before = [...app.changes];
      if (before.includes(text)) return null;
      await app.studio[method]!(...args);
      return { before, after: [...app.changes] };
    }, { text: typed, ...call });
    if (heard) {
      t.diagnostic(`${call.method} was called before the autosave at try ${attempt}`);
      return { line, typed, ...heard };
    }
  }
  assert.fail(`the autosave went before ${call.method} ${TRIES} times: the state "typed and not yet written" was not reached`);
}

// @accepts_req StRS-MDOKFSTUDIO-EMBED-001#S1
// @tests_req StRS-MDOKFSTUDIO-EMBED-001#S1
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
      await typeOver(frame, TEXTBOX, "First, edited twice.");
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
// @tests_req StRS-MDOKFSTUDIO-EMBED-001#S2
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
      await typeOver(frame, TEXTBOX, "First, typed more.");
      const moved = (await changesHeard(page, 2))[1];
      assert.equal(moved, elsewhere.replace("First, typed.", "First, typed more."), "the edit landed in its block, below the new text");

      // A change in the open block: the typed text stays, a notice offers the new text.
      await typeOver(frame, TEXTBOX, "First, typed once more.");
      const conflicting = moved!.replace("First, typed more.", "First, set by the application.");
      assert.equal(await callStudio(page, "setText", conflicting), "done");
      await frame.waitForSelector("[data-studio-notice]");
      assert.match(await frame.innerText("[data-studio-notice]"), /Reload/u);
      assert.equal(await frame.inputValue(TEXTBOX), "First, typed once more.", "the typed text stays");

      // The text typed last is written under the notice; only then is it known that Reload reports nothing.
      const before = (await changesHeard(page, 3)).length;
      await frame.click("[data-studio-notice] button:has-text('Reload')");
      await frame.waitForSelector('p:has-text("First, set by the application.")');
      await frame.waitForSelector(TEXTBOX, { state: "detached" });
      assert.equal((await appState(page)).changes.length, before, "Reload reports nothing");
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
// @tests_req StRS-MDOKFSTUDIO-EMBED-001#S3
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
      const { line, typed, before, after } = await callBeforeTheAutosave(t, page, frame, { method: "setMode", args: ["limited"] });
      assert.ok(!before.includes(typed), "the typed text was not yet written when the application changed the mode");
      assert.deepEqual(after, [...before, typed], "the text typed in the open block arrives in onChange before setMode resolves");
      await frame.waitForSelector("[data-sphinx-preview-edit-toggle]", { state: "hidden" });
      await frame.waitForSelector(TEXTBOX, { state: "detached" });

      // Limited: a checkbox toggles, and the text is reported.
      await frame.click("input.myst-checkbox");
      const ticked = typed.replace("- [ ] task", "- [x] task");
      assert.deepEqual(await changesHeard(page, after.length + 1), [...after, ticked]);

      // Limited: a comment is added, stored in the Markdown and reported with the author the application named.
      await doubleClickFirstWord(frame, "Second paragraph.");
      await frame.click("[data-okf-comment-create]");
      await typeOver(frame, "[data-okf-comment-compose-input]", "A note for the author.");
      await frame.click("[data-okf-comment-compose-save]");
      const commented = (await changesHeard(page, after.length + 2)).at(-1)!;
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
      await doubleClickFirstWord(frame, line);
      await page.waitForTimeout(600);
      assert.equal(await frame.locator("[data-okf-comment-create]").isDisabled(), true, "the Comment button is shown unavailable");
      assert.equal(await frame.locator("input.myst-checkbox").isDisabled(), true, "so is the checkbox");
      assert.deepEqual((await appState(page)).changes, [...after, ticked, commented], "nothing changes the text");
    } finally {
      await context.close();
    }
  } finally {
    await browser.close();
  }
});

// @accepts_req StRS-MDOKFSTUDIO-EMBED-001#S4
// @tests_req StRS-MDOKFSTUDIO-EMBED-001#S4
test("dispose writes the typed text last, and a new Studio works in the same container", { timeout: 6 * TIMEOUT_MS }, async (t) => {
  const browser = await launchHost(t);
  if (!browser) return;
  try {
    const { context, page } = await openHostPage(browser);
    try {
      const frame = await startStudio(page, { text: TEXT, files: { "doc.md": TEXT }, latency: 40 });
      await enterEditMode(frame);
      await typeInBlock(frame, "First paragraph.", "Typed, not yet saved.");

      assert.equal(page.workers().length, 1, "the render worker runs while the Studio is there");
      const { line, typed, before, after } = await callBeforeTheAutosave(t, page, frame, { method: "dispose", args: [] });
      assert.ok(!before.includes(typed), "the typed text was not yet written when the application disposed the Studio");
      assert.deepEqual(after, [...before, typed], "the last onChange is the text typed and not yet saved, before dispose resolves");
      assert.equal(await page.locator("#studio iframe").count(), 0, "the frame is removed");
      await noRenderWorkerLeft(page);

      // The old instance brings nothing back.
      assert.equal(await callStudio(page, "setText", "# Set on a disposed Studio\n"), "done");
      await page.waitForTimeout(800);
      assert.equal(await page.locator("#studio iframe").count(), 0, "no frame comes back");
      assert.equal(page.workers().length, 0, "no render worker comes back");
      assert.deepEqual((await appState(page)).changes, after, "and nothing more is reported");

      // A new Studio in the same container, over the text the application saved.
      const fresh = await startStudio(page, { text: typed, files: { "doc.md": typed }, latency: 40 });
      assert.ok((await fresh.innerText("body")).includes(line), "the new Studio shows the saved text");
      assert.equal(await page.locator("#studio iframe").count(), 1);
      await enterEditMode(fresh);
      await typeInBlock(fresh, "Second paragraph.", "Second, in the new Studio.");
      const heard = await changesHeard(page, after.length + 1);
      assert.equal(heard.at(-1), typed.replace("Second paragraph.", "Second, in the new Studio."));
      assert.equal((await shownFrame(page)).url(), "about:srcdoc");
    } finally {
      await context.close();
    }
  } finally {
    await browser.close();
  }
});
