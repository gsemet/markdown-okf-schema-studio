/**
 * The reader edits in the sample application's frame and the application hears it: the autosave, undo
 * and redo, the save key, the clipboard, the modes at run time, a text the application sets while a
 * block is open, and dispose. Scenarios 4, 5, 7 and 11 of the proof (`just ci-embed`), on the plain
 * document of the sample, under the desktop application's CSP.
 */
import * as assert from "node:assert/strict";
import { test } from "node:test";

import {
  enterEditMode, fixtureText, launchSample, leaveTextBox, openSample, type Session, SETTLE_MS, TEXTBOX, TIMEOUT_MS, typeInBlock,
} from "./sampleHarness";

const FIRST = "First paragraph of the plain note.";
const SECOND = "Second paragraph of the plain note.";
const PLAIN = fixtureText("plain.md");

/** Opens the sample on the plain document, optionally in a mode, and creates the Studio. */
async function plainStudio(session: Session, mode?: string) {
  await session.page.selectOption("#document", "plain.md");
  if (mode) await session.page.selectOption("#mode", mode);
  return session.create();
}

/**
 * What the application does when its text changes elsewhere: `setText` on the instance, called by the
 * page without moving the focus out of the frame (a click on the application's button would close the
 * open block, as any click out of it does).
 */
async function setText(session: Session, text: string): Promise<void> {
  const answer = await session.page.evaluate(async (wanted) => {
    const sample = (window as unknown as { __sample: { instance(name: string): { setText(text: string): Promise<void> } } }).__sample;
    await sample.instance("a").setText(wanted);
    return "done";
  }, text);
  assert.equal(answer, "done");
}

/** Runs a scenario in a tab of its own, with the reports written whatever happens. */
async function scenario(
  t: Parameters<typeof launchSample>[0],
  name: string,
  body: (session: Session) => Promise<void>,
  options: { permissions?: string[] } = {},
): Promise<void> {
  const browser = await launchSample(t);
  if (!browser) return;
  try {
    const session = await openSample(browser, name, options);
    try {
      await body(session);
    } finally {
      await session.close();
    }
  } finally {
    await browser.close();
  }
}

// @accepts_req StRS-MDOKFSTUDIO-EMBED-001#S1
// @tests_req SwRS-MDOKFSTUDIO-EMBED-007#S1
// @tests_req SwRS-MDOKFSTUDIO-EMBED-015#S2
test("scenario 4: an edit is one autosave and one undo step, the save key writes first, and the clipboard works", { timeout: 8 * TIMEOUT_MS }, async (t) => {
  await scenario(t, "04-edit-readwrite", async (session) => {
    const frame = await plainStudio(session);
    assert.deepEqual(await session.changes(), [], "showing the text changes nothing");
    await enterEditMode(frame);
    await session.shot("edit mode on");
    await typeInBlock(frame, FIRST, "First, edited.");
    const first = PLAIN.replace(FIRST, "First, edited.");
    assert.deepEqual(await session.changesHeard(1), [first], "the whole text, after the autosave");

    await frame.fill(TEXTBOX, "First, edited twice.");
    const second = PLAIN.replace(FIRST, "First, edited twice.");
    assert.deepEqual(await session.changesHeard(2), [first, second], "a second autosave is a second step");

    await leaveTextBox(frame);
    await frame.press("body", "Control+z");
    assert.deepEqual(await session.changesHeard(3), [first, second, first], "one undo goes back one autosave");
    await frame.press("body", "Control+y");
    assert.deepEqual(await session.changesHeard(4), [first, second, first, second], "redo reports the text again");
    await session.shot("undo and redo");

    // The save key: the typed text arrives first, then a new key event, not trusted, on the container.
    await frame.click(`p:has-text("${SECOND}")`);
    await frame.fill(TEXTBOX, "Second, typed, then saved.");
    const keysBefore = (await session.log()).length;
    await frame.press(TEXTBOX, "Control+s");
    await session.page.waitForFunction((start) => (window as unknown as { __sample: { log: Array<{ kind: string; key?: string }> } }).__sample.log.slice(start).some((entry) => entry.kind === "key" && entry.key === "s"), keysBefore, { timeout: TIMEOUT_MS });
    const heard = (await session.log()).slice(keysBefore).filter((entry) => entry.kind === "change" || (entry.kind === "key" && entry.key === "s"));
    assert.deepEqual(heard.map((entry) => entry.kind), ["change", "key"], "the text is written, then the key is heard");
    const key = heard[1]!;
    assert.ok(key.kind === "key" && key.ctrl && !key.trusted, "a synthetic keydown carrying the modifier");
    assert.equal((await session.changes()).at(-1), second.replace(SECOND, "Second, typed, then saved."));
    await session.shot("save key");
  });
});

// @tests_req SwRS-MDOKFSTUDIO-EMBED-003#S1
// @tests_req SwRS-MDOKFSTUDIO-EMBED-003#S2
test("scenario 4: the copy button fills the clipboard and a paste inserts it; without the permission it says it could not copy", { timeout: 8 * TIMEOUT_MS }, async (t) => {
  await scenario(t, "04-clipboard", async (session) => {
    const frame = await plainStudio(session);
    await frame.hover("pre");
    await frame.waitForSelector("[data-sphinx-preview-code-copy]:not([hidden])");
    await frame.click("[data-sphinx-preview-code-copy]");
    await frame.waitForSelector("[data-sphinx-preview-code-copy][aria-label='Copied']");
    assert.equal((await session.page.evaluate(() => navigator.clipboard.readText())).replace(/\r\n/gu, "\n"), "code here\n");

    await session.page.evaluate(() => navigator.clipboard.writeText("pasted words"));
    await enterEditMode(frame);
    await frame.click(`p:has-text("${FIRST}")`);
    await frame.waitForSelector(TEXTBOX);
    await frame.press(TEXTBOX, "Control+End");
    await frame.press(TEXTBOX, "Control+v");
    await frame.waitForFunction((selector) => (document.querySelector(selector) as HTMLTextAreaElement).value.includes("pasted words"), TEXTBOX, { timeout: TIMEOUT_MS });
    await session.shot("pasted");

    // A block copied from its text box and pasted into another gives the same Markdown.
    await frame.evaluate((selector) => (document.querySelector(selector) as HTMLTextAreaElement).select(), TEXTBOX);
    await frame.press(TEXTBOX, "Control+c");
    await frame.click(`p:has-text("${SECOND}")`);
    await frame.waitForFunction((selector) => (document.querySelector(selector) as HTMLTextAreaElement | null)?.value.startsWith("Second paragraph"), TEXTBOX, { timeout: TIMEOUT_MS });
    await frame.press(TEXTBOX, "Control+End");
    await frame.press(TEXTBOX, "Control+v");
    const copied = `${SECOND}${FIRST}pasted words`;
    await session.page.waitForTimeout(SETTLE_MS);
    assert.equal((await frame.inputValue(TEXTBOX)).trimEnd(), copied);
    await session.shot("block copied and pasted");
  }, { permissions: ["clipboard-read", "clipboard-write"] });

  await scenario(t, "04-clipboard-refused", async (session) => {
    const frame = await plainStudio(session);
    await frame.hover("pre");
    await frame.waitForSelector("[data-sphinx-preview-code-copy]:not([hidden])");
    await frame.click("[data-sphinx-preview-code-copy]");
    await frame.waitForSelector("[data-sphinx-preview-code-copy][aria-label='Could not copy.']");
    await session.shot("could not copy");
  });
});

// @accepts_req StRS-MDOKFSTUDIO-EMBED-001#S3
// @tests_req SwRS-MDOKFSTUDIO-EMBED-011#S3
// @tests_req SwRS-MDOKFSTUDIO-EMBED-005#S6
test("scenario 5: the mode at run time: limited checks a task, read-only changes nothing, and leaving read-write writes first", { timeout: 8 * TIMEOUT_MS }, async (t) => {
  await scenario(t, "05-modes", async (session) => {
    // No mode in the options is read-write: the edit button is there.
    const frame = await plainStudio(session);
    assert.equal(await frame.locator(`[data-sphinx-preview-edit-toggle]`).isVisible(), true, "no mode means read-write");
    await enterEditMode(frame);
    await typeInBlock(frame, FIRST, "Typed, not yet saved.");
    const typed = PLAIN.replace(FIRST, "Typed, not yet saved.");

    // Leaving read-write first writes the typed text, before `setMode` is done.
    await session.page.selectOption("#mode", "limited");
    await session.waitForEntry("done", "setMode");
    const log = await session.log();
    const changeAt = log.findIndex((entry) => entry.kind === "change");
    const doneAt = log.findIndex((entry) => entry.kind === "done" && entry.summary === "setMode");
    assert.ok(changeAt >= 0 && changeAt < doneAt, "onChange is heard before setMode is done");
    assert.deepEqual(await session.changes(), [typed]);
    await frame.waitForSelector("[data-sphinx-preview-edit-toggle]", { state: "hidden" });
    await frame.waitForSelector(TEXTBOX, { state: "detached" });

    // Limited: a checkbox toggles and the text is reported.
    await frame.click("input.myst-checkbox");
    const ticked = typed.replace("- [ ] a task", "- [x] a task");
    assert.deepEqual(await session.changesHeard(2), [typed, ticked]);
    await session.shot("limited");

    // Read-only: no edit button, no text box, a disabled checkbox, and nothing is heard.
    await session.page.selectOption("#mode", "readonly");
    await session.waitForEntry("done", "setMode", log.length);
    await frame.press("body", "e");
    await frame.click(`p:has-text("${SECOND}")`);
    await session.page.waitForTimeout(SETTLE_MS);
    assert.equal(await frame.locator(TEXTBOX).count(), 0, "no text box opens");
    assert.equal(await frame.locator("input.myst-checkbox").isDisabled(), true, "the checkbox is disabled");
    assert.deepEqual(await session.changes(), [typed, ticked], "nothing changes the text");
    await session.shot("read only");
  });

  await scenario(t, "05-mode-at-creation", async (session) => {
    const frame = await plainStudio(session, "readonly");
    await frame.waitForSelector("h1");
    assert.equal(await frame.locator("[data-sphinx-preview-edit-toggle]").isVisible(), false, "created read-only: no edit button");
    await frame.click("input.myst-checkbox", { force: true });
    await session.page.waitForTimeout(SETTLE_MS);
    assert.deepEqual(await session.changes(), [], "a read-only Studio fires nothing");
  });
});

// @accepts_req StRS-MDOKFSTUDIO-EMBED-001#S2
// @tests_req SwRS-MDOKFSTUDIO-EMBED-010#S3
// @tests_req SwRS-MDOKFSTUDIO-EMBED-010#S4
// @tests_req SwRS-MDOKFSTUDIO-EMBED-007#S5
test("scenario 7: a text the application sets while a block is open never overwrites what is typed", { timeout: 8 * TIMEOUT_MS }, async (t) => {
  await scenario(t, "07-set-text-while-editing", async (session) => {
    const frame = await plainStudio(session);
    await enterEditMode(frame);
    await typeInBlock(frame, FIRST, "First, typed.");
    const [typed] = await session.changesHeard(1);

    // The same text: nothing happens.
    await setText(session, typed!);
    await session.page.waitForTimeout(SETTLE_MS);
    assert.equal((await session.changes()).length, 1);
    assert.equal(await frame.inputValue(TEXTBOX), "First, typed.");

    // A change in the open block: the typed text stays, a notice offers the new text.
    const conflicting = typed!.replace("First, typed.", "First, set by the application.");
    await setText(session, conflicting);
    await frame.waitForSelector("[data-studio-notice]");
    assert.match(await frame.innerText("[data-studio-notice]"), /Reload/u);
    assert.equal(await frame.inputValue(TEXTBOX), "First, typed.", "the typed text stays");
    await session.shot("notice");

    await frame.click("[data-studio-notice] button:has-text('Reload')");
    await frame.waitForSelector('p:has-text("First, set by the application.")');
    await frame.waitForSelector(TEXTBOX, { state: "detached" });
    const before = (await session.changes()).length;
    await frame.press("body", "Control+z");
    await session.page.waitForTimeout(SETTLE_MS);
    assert.equal((await session.changes()).length, before, "after Reload, undo changes nothing");
    assert.equal((await session.changes()).length, 1, "setText is never reported back");
    await session.shot("reloaded");
  });
});

// @accepts_req StRS-MDOKFSTUDIO-EMBED-001#S4
// @tests_req SwRS-MDOKFSTUDIO-EMBED-012#S1
// @tests_req SwRS-MDOKFSTUDIO-EMBED-012#S4
test("scenario 11: dispose writes the typed text last, removes the frame, and a new Studio works in the same container", { timeout: 8 * TIMEOUT_MS }, async (t) => {
  await scenario(t, "11-dispose", async (session) => {
    const frame = await plainStudio(session);
    await enterEditMode(frame);
    await typeInBlock(frame, FIRST, "Typed at the end.");
    const typed = PLAIN.replace(FIRST, "Typed at the end.");

    await session.page.click("#dispose");
    await session.waitForEntry("done", "dispose");
    const log = await session.log();
    const last = log.filter((entry) => entry.kind === "change").at(-1);
    assert.ok(last?.kind === "change" && last.text === typed, "the last onChange is the text typed and not yet saved");
    assert.ok(log.findIndex((entry) => entry.kind === "change") < log.findIndex((entry) => entry.kind === "done" && entry.summary === "dispose"), "heard before dispose is done");
    assert.equal(await session.page.locator("#studio-a iframe").count(), 0, "the frame is removed");
    await session.shot("disposed");

    // Create again from the page: the application keeps the saved text.
    const fresh = await session.create();
    assert.match(await fresh.innerText("body"), /Typed at the end\./u);
    assert.equal(await session.page.locator("#studio-a iframe").count(), 1);
    await enterEditMode(fresh);
    await typeInBlock(fresh, SECOND, "Second, in the new Studio.");
    const heard = await session.changesHeard(log.filter((entry) => entry.kind === "change").length + 1);
    assert.equal(heard.at(-1), typed.replace(SECOND, "Second, in the new Studio."));
    await session.shot("new studio");
  });
});
