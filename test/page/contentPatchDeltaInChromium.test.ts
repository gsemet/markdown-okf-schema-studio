/**
 * A surgical delta of a long, chunked document in Chromium on the real preview: the page it makes is
 * the page a full patch makes (the same content, the same line and block numbers), and a delta the
 * page cannot apply is refused, so that the host sends the whole new content.
 */
import * as assert from "node:assert/strict";
import { test } from "node:test";

import type { Page } from "playwright-core";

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

async function applyPatch(page: Page, patch: Record<string, unknown>): Promise<void> {
  await page.evaluate((fields) => {
    const ready = (window as unknown as { __posted: Array<Record<string, unknown>> }).__posted
      .find((message) => message.type === "previewReady")!;
    window.dispatchEvent(new MessageEvent("message", { data: {
      type: "previewContentPatch", documentId: ready.documentId, revision: ready.revision, requestId: ready.requestId,
      next: { revision: 2, requestId: 2 }, status: "success", label: "ok", diagnostics: [], ...fields,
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
