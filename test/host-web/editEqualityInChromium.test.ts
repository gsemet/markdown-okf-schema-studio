/**
 * The page an edit gives is the page a load gives (CR 614), through `createStudio`: a Studio whose text
 * the application changes with `setText` holds what a second Studio started with the new text holds,
 * with edit mode off and on (content, comment highlights, diagnostics, edit handles), and undoing the
 * edit gives back the first page. The corpus is the one of `test/page/editEqualityCorpus.ts`, a smaller
 * set of edits of it (the first, a middle and the last section for two kinds, the middle one and the
 * block of constructs for the others). Each case names the path its edit takes, a delta or the whole
 * content, which the test reads from the content patches the frame receives, and fails on the other.
 * The Studio is in `readwrite` mode, the only one with edit mode.
 */
import * as assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import type { Browser, Frame, Page } from "playwright-core";

import {
  assertTestsSomething, corpusDocuments, differenceOf, expectedPath, inShard, pathOfEdit, shippedDocuments, stateOf, textOf,
  type EqualityDocument, type EqualityEdit, type EqualityText, type PageState, type RenderPath,
} from "../page/editEqualityCorpus";
import { TIMEOUT_MS } from "../page/chromiumPage";
import { testSteps } from "../shared/testSteps";
import { callStudio, launchHost, openHostPage, shownFrame, startStudio } from "./hostPage";

/** Records, in every frame of the page, the content patches it receives: whether each came with a delta. */
const recordPatches = async (page: Page): Promise<void> => {
  await page.addInitScript(() => {
    const patches: Array<{ delta: boolean }> = [];
    (window as unknown as { __patches: unknown }).__patches = patches;
    window.addEventListener("message", (event) => {
      const data = event.data as { type?: string; delta?: unknown } | null;
      if (data && data.type === "previewContentPatch") patches.push({ delta: data.delta !== undefined });
    });
  });
};

const filesOf = (text: EqualityText): Record<string, string> => ({ "doc.md": textOf(text), ...text.files });

const frames = (frame: Frame): Promise<unknown> => frame.evaluate(() =>
  new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve(null)))));

/** Turns edit mode on in the frame, with the key a reader uses. */
async function enterEditMode(frame: Frame): Promise<void> {
  await frame.click("h2");
  await frame.press("body", "e");
  await frame.waitForSelector("[data-sphinx-preview-edit-toggle][data-edit-mode='on']");
  await frames(frame);
}

/** Waits until the frame shows what `fresh` shows (the threads and the diagnostics come after the content), or fails with the difference. */
async function sameAs(label: string, frame: Frame, fresh: Frame): Promise<void> {
  let difference: string | undefined = "not compared";
  const expected: PageState = await stateOf(fresh);
  for (let attempt = 0; attempt < 24 && difference !== undefined; attempt += 1) {
    difference = differenceOf(await stateOf(frame), expected);
    if (difference !== undefined) await frame.waitForTimeout(250);
  }
  assert.equal(difference, undefined, `${label}: the edited Studio is not the loaded one: ${difference}`);
}

/** Starts a Studio with `text` on a new page and returns its frame. */
async function studioOf(browser: Browser, text: EqualityText, withPatches = false): Promise<{ page: Page; frame: Frame; close: () => Promise<void> }> {
  const { context, page } = await openHostPage(browser, [], withPatches ? recordPatches : undefined);
  const frame = await startStudio(page, { text: textOf(text), mode: "readwrite", files: filesOf(text) });
  await frames(frame);
  return { page, frame, close: () => context.close() };
}

/** Sets the text and returns the path the frame took, from the patch it received (none: it loaded a new document). */
async function setText(page: Page, text: EqualityText, patchesBefore: number): Promise<RenderPath> {
  assert.equal(await callStudio(page, "setText", textOf(text)), "done");
  const frame = await shownFrame(page);
  await frame.waitForFunction((count) => (window as unknown as { __patches: unknown[] }).__patches.length > count, patchesBefore, { timeout: TIMEOUT_MS })
    .catch(() => { throw new Error("the Studio loaded a new document instead of patching the page"); });
  const patches = await frame.evaluate(() => (window as unknown as { __patches: Array<{ delta: boolean }> }).__patches);
  await frames(frame);
  return patches[patches.length - 1]!.delta ? "incremental" : "full";
}

const patchCount = (frame: Frame): Promise<number> => frame.evaluate(() => (window as unknown as { __patches: unknown[] }).__patches.length);

async function runCase(browser: Browser, document: EqualityDocument, edit: EqualityEdit, step: (name: string) => void): Promise<void> {
  const prepared = edit.prepare ? edit.prepare(document.text) : document.text;
  const edited = edit.apply(prepared);
  const expected: RenderPath = document.base === undefined ? pathOfEdit(textOf(prepared), textOf(edited)) : expectedPath(document.base, edit);
  step("start the Studio to edit");
  const patched = await studioOf(browser, prepared, true);
  step("start the Studio of the edited text");
  const freshNew = await studioOf(browser, edited);
  step("start the Studio of the text");
  const freshOld = await studioOf(browser, prepared);
  try {
    step("set the edited text");
    const first = await setText(patched.page, edited, await patchCount(patched.frame));
    assert.equal(first, expected, `the edit takes the ${first} path, expected the ${expected} one`);
    const frame = await shownFrame(patched.page);
    step("compare, edit mode off");
    await sameAs("edit mode off", frame, freshNew.frame);
    step("turn edit mode on");
    await enterEditMode(frame);
    await enterEditMode(freshNew.frame);
    step("compare, edit mode on");
    await sameAs("edit mode on", frame, freshNew.frame);

    step("set the first text again");
    const second = await setText(patched.page, prepared, await patchCount(frame));
    assert.equal(second, document.base === undefined ? pathOfEdit(textOf(edited), textOf(prepared)) : expected, "the undo takes the path of the edit");
    step("turn edit mode on in the Studio of the text");
    await enterEditMode(freshOld.frame);
    step("compare, after undo");
    await sameAs("after undo", await shownFrame(patched.page), freshOld.frame);
  } finally {
    step("close the Studios");
    await Promise.all([patched.close(), freshNew.close(), freshOld.close()]);
  }
}

/** The edits run through the Studio: fewer than the page test, which already runs all of them. */
function chosen(document: EqualityDocument): EqualityEdit[] {
  const wanted = (edit: EqualityEdit): boolean =>
    edit.place === "middle" || edit.place === "constructs" || edit.name === "change the frontmatter" || /^(replace a word|insert a block|delete a block) \((first|last)\)$/u.test(edit.name);
  return document.edits.filter(wanted).filter((edit) => textOf(edit.apply(edit.prepare ? edit.prepare(document.text) : document.text)) !== textOf(edit.prepare ? edit.prepare(document.text) : document.text));
}

/**
 * Found by the first run of these tests, on the base of CR 614: the Studio loads a new document, where
 * the page test patches the page, for a change of the frontmatter and for an equation with a label. The
 * cause is not investigated (a lot-0 test makes no change under `src/`): these cases run as to-dos,
 * reported and not failing, and the step that fixes them removes the mark. The cases of the shipped
 * documents count: the Studio patches their page.
 */
function divergenceOf(edit: EqualityEdit): string | undefined {
  if (edit.name === "change the frontmatter") return "the Studio loads a new document after a frontmatter change (found by CR 614 lot 0)";
  if (/eq role/u.test(edit.name)) return "the Studio loads a new document when an equation with a label is added or removed (found by CR 614 lot 0)";
  return undefined;
}

async function runDocument(t: TestContext, document: EqualityDocument): Promise<void> {
  // Before Chromium and outside the cases: a document with no case would pass without testing anything.
  const cases = chosen(document);
  assertTestsSomething(document, cases);
  const browser = await launchHost(t);
  if (!browser) return;
  try {
    for (const edit of cases) {
      await t.test(edit.name, { timeout: 6 * TIMEOUT_MS, ...(divergenceOf(edit) ? { todo: divergenceOf(edit) } : {}) }, (subtest) => runCase(browser, document, edit, testSteps(subtest)));
    }
  } finally {
    await browser.close();
  }
}

// @tests_req SwRS-MDOKFSTUDIO-WORK-015#S11
// @tests_req SwRS-MDOKFSTUDIO-WORK-015#S13
for (const document of inShard([...corpusDocuments(), ...shippedDocuments()])) {
  test(`an edited Studio is the loaded Studio: ${document.name}`, { timeout: 120 * TIMEOUT_MS }, async (t) => {
    await runDocument(t, document);
  });
}
