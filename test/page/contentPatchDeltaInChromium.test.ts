/**
 * A surgical delta of a long, chunked document in Chromium on the real preview: the page it makes is
 * the page a full patch makes (the same content, the same line and block numbers), and a delta the
 * page cannot apply is refused, so that the host sends the whole new content.
 */
import * as assert from "node:assert/strict";
import { type TestContext, test } from "node:test";

import type { Browser, Page } from "playwright-core";

import { planContentPatchDelta } from "../../src/core/preview/contentPatchDelta";
import { planContentPatch } from "../../src/core/preview/contentPatch";
import type { ContentPatchDelta } from "../../src/core/protocol/hostToPage";
import { documentOf, section, sections } from "../core/render/incrementalCorpus";
import { buildPage, drawn, launch, openPage, recordOfPage, TIMEOUT_MS } from "./chromiumPage";
import * as fs from "node:fs";

const MOVING_WORDS = 'Words that look like numbers: data-line="5", myst-tab-20-0, myst-radio-5, studio-math-style-2 and source-block-3.';

/** A long document whose last third holds blocks that move when lines are added above them. */
function baseParts(): string[] {
  const parts = sections(120);
  parts[100] = `${parts[100]}\n${MOVING_WORDS}\n\n\`\`\`html\n<p data-line="5" id="myst-tab-20-0">myst-radio-5</p>\n\`\`\`\n`;
  parts[110] = `${parts[110]}\n::::{tab-set}\n:::{tab-item} One\nFirst\n:::\n:::{tab-item} Two\nSecond\n:::\n::::\n\n- ( ) one\n- (x) two\n`;
  return parts;
}

const EDITS: ReadonlyArray<{ readonly name: string; readonly apply: (parts: string[]) => string[] }> = [
  { name: "an insertion", apply: (parts) => parts.map((part, at) => at === 40 ? `${part}\nA new paragraph.\n\nAnother one.\n` : part) },
  { name: "a deletion", apply: (parts) => parts.filter((_part, at) => at !== 40) },
  { name: "a replacement", apply: (parts) => parts.map((part, at) => at === 40 ? part.replace("Body paragraph", "Rewritten paragraph") : part) },
  { name: "an insertion in the last third", apply: (parts) => parts.map((part, at) => at === 105 ? `${part}\nIntro one.\n\nIntro two.\n` : part) },
  { name: "a section added at the end", apply: (parts) => [...parts, section(999)] },
];

/** The content as the page shows it: every element, its attributes and its text. */
const contentOf = (page: Page): Promise<string> => page.evaluate(() =>
  [...document.querySelectorAll("#sphinx-myst-preview-content *")].map((element) =>
    `${element.tagName.toLowerCase()} ${[...element.attributes].map((attribute) => `${attribute.name}=${attribute.value}`).sort().join(" ")}`
    + `|${[...element.childNodes].filter((node) => node.nodeType === 3).map((node) => node.textContent).join("")}`).join("\n"));

/** Sends a patch to the page, from the render it reported ready last (the first one, or the one a patch before made). */
async function applyPatch(page: Page, patch: Record<string, unknown>): Promise<void> {
  await page.evaluate((fields) => {
    const ready = (window as unknown as { __posted: Array<{ type: string; documentId: string; revision: number; requestId: number }> }).__posted
      .filter((message) => message.type === "previewReady").at(-1)!;
    window.dispatchEvent(new MessageEvent("message", { data: {
      type: "previewContentPatch", documentId: ready.documentId, revision: ready.revision, requestId: ready.requestId,
      next: { revision: ready.revision + 1, requestId: ready.requestId + 1 }, status: "success", label: "ok", diagnostics: [], ...fields,
    } }));
  }, patch);
}

// @tests_req SwRS-MDOKFSTUDIO-WORK-015#S11
for (const edit of EDITS) {
  test(`a delta gives the page a full patch gives: ${edit.name}`, { timeout: 180_000 }, async (t) => {
    const before = baseParts();
    const oldPath = await buildPage(documentOf(before));
    const newPath = await buildPage(documentOf(edit.apply(before)), undefined, oldPath);
    const delta = planContentPatchDelta(recordOfPage(oldPath), recordOfPage(newPath));
    assert.ok(delta, "the edit gives a delta");
    assert.ok(delta.suffixElements > 0 || delta.prefixElements > 0, "something stays in place");
    const full = planContentPatch(fs.readFileSync(oldPath, "utf8"), fs.readFileSync(newPath, "utf8"));
    assert.ok(full, "the edit gives a full patch");
    const browser = await launch(t);
    if (!browser) return;
    try {
      const byDelta = await openPage(browser, oldPath);
      await applyPatch(byDelta, { contentHtml: "", delta });
      const byFull = await openPage(browser, oldPath);
      await applyPatch(byFull, { contentHtml: full.contentHtml });
      const loaded = await openPage(browser, newPath);
      for (const page of [byDelta, byFull]) await drawn(page);
      const expected = await contentOf(loaded);
      assert.equal(await contentOf(byFull), expected, "the full patch gives the page a load gives");
      assert.equal(await contentOf(byDelta), expected, "the delta gives the page a load gives");
    } finally {
      await browser.close();
    }
  });
}

// @tests_req SwRS-MDOKFSTUDIO-WORK-015#S11
test("a delta rebuilds only the changed blocks of its chunk and keeps the other ones in place", { timeout: 180_000 }, async (t) => {
  const before = baseParts();
  const oldPath = await buildPage(documentOf(before));
  const newPath = await buildPage(documentOf(EDITS[2]!.apply(before)), undefined, oldPath);
  const delta = planContentPatchDelta(recordOfPage(oldPath), recordOfPage(newPath)) as ContentPatchDelta;
  assert.ok(delta, "the edit gives a delta");
  const browser = await launch(t);
  if (!browser) return;
  try {
    const page = await openPage(browser, oldPath);
    const inChunk = await page.evaluate((html) => {
      const template = document.createElement("template");
      template.innerHTML = html;
      return template.content.children.length;
    }, delta.replaceHtml);
    assert.ok(inChunk >= 20, `the changed chunk holds many top-level elements (${inChunk})`);
    // A node of an unchanged block of the chunk, marked to find it again after the patch.
    await page.evaluate(() => {
      const content = document.querySelector("#sphinx-myst-preview-content") as HTMLElement;
      const added: number[] = [];
      (window as unknown as { __added: number[] }).__added = added;
      new MutationObserver((records) => {
        for (const record of records) {
          if (record.target === content) added.push(...[...record.addedNodes].filter((node) => node.nodeType === 1).map(() => 1));
        }
      }).observe(content, { childList: true });
    });
    await applyPatch(page, { contentHtml: "", delta });
    await drawn(page);
    const rebuilt = await page.evaluate(() => (window as unknown as { __added: number[] }).__added.length);
    assert.ok(rebuilt >= 1, "the changed block is rebuilt");
    assert.ok(rebuilt <= 5, `${rebuilt} of the ${inChunk} top-level elements of the chunk are rebuilt, the other ones stay`);
  } finally {
    await browser.close();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-015#S12
test("a delta the page cannot apply is refused: the page reports a failure and keeps its content", { timeout: 120_000 }, async (t) => {
  const before = baseParts();
  const oldPath = await buildPage(documentOf(before));
  const newPath = await buildPage(documentOf(EDITS[0]!.apply(before)), undefined, oldPath);
  const delta = planContentPatchDelta(recordOfPage(oldPath), recordOfPage(newPath)) as ContentPatchDelta;
  assert.ok(delta);
  const browser = await launch(t);
  if (!browser) return;
  try {
    const page = await openPage(browser, oldPath);
    const shown = await contentOf(page);
    // The page holds another number of elements than the host thinks.
    await applyPatch(page, { contentHtml: "", delta: { ...delta, previousElements: delta.previousElements + 1 } });
    await page.waitForFunction(() => (window as unknown as { __posted: Array<{ type: string }> }).__posted
      .some((message) => message.type === "previewContentPatchFailed"), undefined, { timeout: TIMEOUT_MS });
    assert.equal(await contentOf(page), shown, "the page keeps what it showed");
  } finally {
    await browser.close();
  }
});

/** A long document with a list that mixes a checkbox item and radio options, in its last third. */
function listParts(): string[] {
  const parts = sections(120);
  parts[100] = `${parts[100]}\nPick one of the options.\n\n- [ ] a task\n- ( ) first option\n- (x) second option\n`;
  return parts;
}

/** A line is added above the list, and the other way round. */
const ADDED_LINE = (parts: string[]): string[] => parts.map((part, at) => at === 40 ? `${part}\nA new paragraph.\n` : part);
/** A block of the list's own chunk changes. */
const CHANGED_NEAR_LIST = (parts: string[]): string[] => parts.map((part, at) =>
  at === 100 ? part.replace("Pick one of the options.", "Pick exactly one of the options.") : part);

/** The ids of the radio options of the page, and the `aria-owns` of its radio groups. */
const radiosOf = (page: Page): Promise<{ groups: Array<string | null>; ids: string[] }> => page.evaluate(() => ({
  groups: [...document.querySelectorAll("#sphinx-myst-preview-content [role=radiogroup]")].map((group) => group.getAttribute("aria-owns")),
  ids: [...document.querySelectorAll("#sphinx-myst-preview-content [role=radio]")].map((radio) => radio.id),
}));

/** The built page of `markdown` (beside the first one), what the host records of it, and a fresh load of it. */
async function loadedStep(browser: Browser, markdown: string, beside?: string) {
  const pagePath = await buildPage(markdown, undefined, beside);
  return { pagePath, record: recordOfPage(pagePath), loaded: await openPage(browser, pagePath) };
}

/**
 * Patches one page with the delta of each text after the first, one after the other. After each patch the group names
 * the ids of its options and the page is the one a load of that text gives. `carried` says, for each patch,
 * where the group is: in the part of the document the delta keeps (false), or in its `replaceHtml` (true).
 */
async function patchesOneAfterTheOther(t: TestContext, texts: readonly string[], carried: readonly boolean[]): Promise<void> {
  const browser = await launch(t);
  if (!browser) return;
  try {
    const first = await loadedStep(browser, texts[0]!);
    const page = await openPage(browser, first.pagePath);
    const start = await radiosOf(page);
    assert.deepEqual(start.groups, [start.ids.join(" ")], "the group owns its options before any patch");
    assert.equal(start.ids.length, 2, "the list holds two radio options");
    let held = first.record;
    for (let at = 1; at < texts.length; at += 1) {
      const step = await loadedStep(browser, texts[at]!, first.pagePath);
      const delta = planContentPatchDelta(held, step.record);
      assert.ok(delta, `edit ${at} gives a delta`);
      assert.equal(delta.replaceHtml.includes('role="radiogroup"'), carried[at - 1],
        `the group is ${carried[at - 1] ? "in the delta" : "in the part the delta keeps"} at edit ${at}`);
      if (!carried[at - 1]) assert.ok(delta.suffixElements > 0 && delta.suffixLineDelta !== 0, `the group moves in place at edit ${at}`);
      await applyPatch(page, { contentHtml: "", delta });
      await drawn(page);
      const shown = await radiosOf(page);
      assert.deepEqual(shown.groups, [shown.ids.join(" ")], `after patch ${at}, aria-owns names the ids of the options`);
      assert.deepEqual(shown, await radiosOf(step.loaded), `after patch ${at}, the radios are those of a load`);
      assert.equal(await contentOf(page), await contentOf(step.loaded), `after patch ${at}, the page is the one a load gives`);
      held = step.record;
    }
  } finally {
    await browser.close();
  }
}

// @tests_req SwRS-MDOKFSTUDIO-MDEXT-005#S4
test("a radio group keeps naming its options when a line is added above it and then removed", { timeout: 240_000 }, async (t) => {
  const base = listParts();
  await patchesOneAfterTheOther(t, [documentOf(base), documentOf(ADDED_LINE(base)), documentOf(base)], [false, false]);
});

// @tests_req SwRS-MDOKFSTUDIO-MDEXT-005#S4
test("a radio group a patch carries again after a line was added above it names the ids of its new lines", { timeout: 240_000 }, async (t) => {
  const base = listParts();
  await patchesOneAfterTheOther(t, [documentOf(base), documentOf(ADDED_LINE(base)), documentOf(CHANGED_NEAR_LIST(base))], [false, true]);
});
