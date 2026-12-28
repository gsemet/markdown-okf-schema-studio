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
import { withPropertiesTable } from "../../src/core/preview/pageParts";
import { fieldsFromYaml } from "../../src/core/frontmatter/frontmatterValidate";
import type { FrontmatterResult } from "../../src/core/frontmatter/okfFrontmatter";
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

const propertiesOf = (owner: string): FrontmatterResult => ({
  present: true, fields: fieldsFromYaml({ owner }, undefined, false), orderMode: "yaml", schemaFound: false,
  missingRequiredFields: [], info: [], summary: { errors: 0, warnings: 0, infos: 0 },
});
const frontmatterOf = (owner: string): string => `---\nowner: ${owner}\n---\n\n`;

// The host patches the table as soon as the frontmatter is analysed, then renders the document.
// @tests_req SwRS-MDOKFSTUDIO-WORK-015#S11
test("a delta applies after the properties table was replaced in place", { timeout: 180_000 }, async (t) => {
  const before = baseParts();
  const oldPath = await buildPage(frontmatterOf("Ada") + documentOf(before), propertiesOf("Ada"));
  const newPath = await buildPage(
    frontmatterOf("Grace") + documentOf(EDITS[2]!.apply(before)), propertiesOf("Grace"), oldPath);
  const next = recordOfPage(newPath);
  const table = next.propertiesTableHtml;
  assert.ok(table, "the page has a table");
  // The host's record of the page once it patched the table.
  const kept = withPropertiesTable(recordOfPage(oldPath), table);
  assert.ok(kept, "the page keeps its parts");
  const patched = { ...kept, propertiesTableHtml: table };
  const delta = planContentPatchDelta(patched, next);
  assert.ok(delta, "the edit gives a delta");
  const browser = await launch(t);
  if (!browser) return;
  try {
    const page = await openPage(browser, oldPath);
    await page.evaluate((markup) => {
      const ready = (window as unknown as { __posted: Array<{ type: string; documentId: string; revision: number; requestId: number }> }).__posted
        .filter((message) => message.type === "previewReady").at(-1)!;
      window.dispatchEvent(new MessageEvent("message", { data: {
        type: "previewPropertiesTable", documentId: ready.documentId, revision: ready.revision, requestId: ready.requestId,
        seq: 1, markup,
      } }));
    }, table);
    await page.waitForFunction(() => document.documentElement.getAttribute("data-okf-properties-seq") === "1",
      undefined, { timeout: TIMEOUT_MS });
    await applyPatch(page, { contentHtml: "", delta });
    await drawn(page);
    assert.deepEqual(await page.evaluate(() => (window as unknown as { __posted: Array<{ type: string }> }).__posted
      .filter((message) => message.type === "previewContentPatchFailed")), []);
    const loaded = await openPage(browser, newPath);
    await drawn(loaded);
    assert.equal(await contentOf(page), await contentOf(loaded), "the delta gives the page a load gives");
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

/** The dropdown a document holds after the part `at`. */
const dropdown = (at: number): string => `\n<details>\n<summary>Dropdown ${at}</summary>\n\nHidden text ${at}.\n\n</details>\n`;

/** A long document with a dropdown after each of the parts `places`. */
const dropdownParts = (places: readonly number[]): string[] => sections(120).map((part, at) => places.includes(at) ? `${part}${dropdown(at)}` : part);

/** What a reader sees of the dropdowns: for each one, in the page's order, whether it is open. */
const openOf = (page: Page): Promise<boolean[]> => page.evaluate(() =>
  [...document.querySelectorAll("details")].map((element) => element.open));

const DROPDOWN_EDITS: ReadonlyArray<{ readonly name: string; readonly from: readonly number[]; readonly to: readonly number[]; readonly paragraph?: number; readonly open: readonly boolean[] }> = [
  { name: "a paragraph added above the dropdowns", from: [30, 60, 100], to: [30, 60, 100], paragraph: 20, open: [true, false, true] },
  { name: "a paragraph added between the dropdowns", from: [30, 60, 100], to: [30, 60, 100], paragraph: 45, open: [true, false, true] },
  { name: "a dropdown added above the others", from: [30, 60, 100], to: [20, 30, 60, 100], open: [true, true, true, true] },
  { name: "the first dropdown taken out", from: [30, 60, 100], to: [60, 100], open: [true, true] },
  { name: "a dropdown added at the end", from: [30, 60, 100], to: [30, 60, 100, 110], open: [true, false, true, false] },
];

// The open dropdowns are kept by their place in the page (the n-th dropdown of the old page is open again in the new
// one), and a patch of a delta gives what a patch of the whole content gives.
// @tests_req SwRS-MDOKFSTUDIO-WORK-015#S11
for (const edit of DROPDOWN_EDITS) {
  test(`the open dropdowns of the page are the same by a delta and by the whole content: ${edit.name}`, { timeout: 180_000 }, async (t) => {
    const before = dropdownParts(edit.from);
    const after = dropdownParts(edit.to).map((part, at) => at === edit.paragraph ? `${part}\nA new paragraph.\n` : part);
    const oldPath = await buildPage(documentOf(before));
    const newPath = await buildPage(documentOf(after), undefined, oldPath);
    const delta = planContentPatchDelta(recordOfPage(oldPath), recordOfPage(newPath));
    assert.ok(delta, "the edit gives a delta");
    const full = planContentPatch(fs.readFileSync(oldPath, "utf8"), fs.readFileSync(newPath, "utf8"));
    assert.ok(full, "the edit gives a full patch");
    const browser = await launch(t);
    if (!browser) return;
    try {
      const opened = async (): Promise<Page> => {
        const page = await openPage(browser, oldPath);
        // The reader opened the first and the third dropdown.
        await page.evaluate(() => [...document.querySelectorAll("details")].forEach((element, index) => { element.open = index !== 1; }));
        return page;
      };
      const byDelta = await opened();
      await applyPatch(byDelta, { contentHtml: "", delta });
      const byFull = await opened();
      await applyPatch(byFull, { contentHtml: full.contentHtml });
      for (const page of [byDelta, byFull]) await drawn(page);
      const expected = await openOf(byFull);
      assert.equal(expected.length, edit.to.length, "the page holds the dropdowns of the new document");
      assert.deepEqual(expected, edit.open, "the n-th dropdown of the old page is open again in the new one");
      assert.deepEqual(await openOf(byDelta), expected, "the delta leaves the dropdowns open as the whole content does");
    } finally {
      await browser.close();
    }
  });
}

const LINKED = "[the other note](other.md)";

/** A long document with a link to one note in two places: a paragraph the edit rewrites and a later one. */
function linkedParts(rewritten: boolean): string[] {
  return sections(120).map((part, at) => {
    if (at === 40) return `${part}\n${rewritten ? "Again" : "Also"} see ${LINKED}.\n`;
    return at === 90 ? `${part}\nLater, see ${LINKED}.\n` : part;
  });
}

/** What the page shows of its links to the note: the state and the title of each. */
const linksOf = (page: Page, request: string): Promise<Array<{ state: string | null; title: string | null }>> => page.evaluate((target) =>
  [...document.querySelectorAll("#sphinx-myst-preview-content a[data-sphinx-preview-navigation]")]
    .filter((link) => link.getAttribute("data-sphinx-preview-navigation") === target).map((link) => ({
      state: link.getAttribute("data-sphinx-preview-link-state"),
      title: link.getAttribute("title"),
    })), request);

/**
 * The host told the page what a target is (`previewLinkTargets`); the page then takes a patch that rewrites a paragraph with a
 * link to it. `whole` makes the delta one the page cannot apply, so that it falls back to the whole content.
 */
async function linksAfterPatch(t: TestContext, whole: boolean): Promise<void> {
  const before = linkedParts(false);
  const oldPath = await buildPage(documentOf(before));
  const newPath = await buildPage(documentOf(linkedParts(true)), undefined, oldPath);
  const delta = planContentPatchDelta(recordOfPage(oldPath), recordOfPage(newPath));
  assert.ok(delta, "the edit gives a delta");
  const full = planContentPatch(fs.readFileSync(oldPath, "utf8"), fs.readFileSync(newPath, "utf8"));
  assert.ok(full, "the edit gives a full patch");
  const browser = await launch(t);
  if (!browser) return;
  try {
    const page = await openPage(browser, oldPath);
    const request = await page.evaluate(() => [...document.querySelectorAll("#sphinx-myst-preview-content a[data-sphinx-preview-navigation]")]
      .map((link) => link.getAttribute("data-sphinx-preview-navigation")).find((target) => target?.includes("other")));
    assert.ok(request, "the page has a link to the note");
    await page.evaluate((target) => {
      const ready = (window as unknown as { __posted: Array<{ type: string; documentId: string; revision: number; requestId: number }> }).__posted
        .filter((message) => message.type === "previewReady").at(-1)!;
      window.dispatchEvent(new MessageEvent("message", { data: {
        type: "previewLinkTargets", documentId: ready.documentId, revision: ready.revision, requestId: ready.requestId,
        targets: [{ request: target, kind: "local", path: "/workspace/other.md" }],
      } }));
    }, request);
    const known = await linksOf(page, request);
    assert.equal(known.length, 2, "the page shows both links");
    assert.ok(known.every((link) => link.state === "local" && link.title?.includes("/workspace/other.md")), "the host's answer reached the links");
    await applyPatch(page, whole
      ? { contentHtml: full.contentHtml, delta: { ...delta, previousElements: delta.previousElements + 1 } }
      : { contentHtml: "", delta });
    await drawn(page);
    const shown = await linksOf(page, request);
    assert.equal(shown.length, known.length, "the page keeps both links");
    assert.deepEqual(shown, known, "the new link of the rewritten paragraph has the hint the host gave its target");
  } finally {
    await browser.close();
  }
}

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-055#S4
test("a link a delta patch makes has the hint the host gave its target", { timeout: 180_000 }, async (t) => {
  await linksAfterPatch(t, false);
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-055#S4
test("a link of the whole content a refused delta falls back to has the hint the host gave its target", { timeout: 180_000 }, async (t) => {
  await linksAfterPatch(t, true);
});

/** A document whose first sections hold a list and a table: what bars (insert points) and handles act on. */
function handledParts(): string[] {
  const parts = sections(120);
  parts[3] = `${parts[3]}\n- first item\n- second item\n\n| name | value |\n| --- | --- |\n| one | 1 |\n| two | 2 |\n`;
  parts[5] = `${parts[5]}\n- later item\n- another later item\n`;
  return parts;
}

const HANDLED_EDITS: ReadonlyArray<{ readonly name: string; readonly apply: (parts: string[]) => string[]; readonly lines: number }> = [
  { name: "a block added above the list and the table", apply: (parts) => parts.map((part, at) => at === 2 ? `${part}\nAn added paragraph.\n` : part), lines: 2 },
  { name: "a block removed above the list and the table", apply: (parts) => parts.map((part, at) => at === 2 ? part.replace(/\nBody paragraph[^\n]*\n/u, "\n") : part), lines: -1 },
  { name: "a block added between the list and the table", apply: (parts) => parts.map((part, at) => at === 3 ? part.replace("\n| name", "\nA paragraph between.\n\n| name") : part), lines: 2 },
  { name: "two sections moved", apply: (parts) => [...parts.slice(0, 1), parts[2]!, parts[1]!, ...parts.slice(3)], lines: 0 },
];

/** What the edit bars and handles show: each element that acts on a block, with its line attributes and the start of its text. */
const handlesOf = (page: Page): Promise<string[]> => page.evaluate(() => {
  const acting = [
    "[data-sphinx-preview-block]", "[data-sphinx-insert-after-line]", "[data-okf-list-item-line]", "[data-okf-row-table]", "[data-okf-col-table]",
  ].join(", ");
  return [...document.querySelectorAll(`#sphinx-myst-preview-content ${acting.split(", ").join(", #sphinx-myst-preview-content ")}`)].map((element) =>
    `${element.tagName.toLowerCase()} ${[...element.attributes].filter((attribute) => /line|block|table|row|col|insert/u.test(attribute.name))
      .map((attribute) => `${attribute.name}=${attribute.value}`).sort().join(" ")}|${(element.textContent ?? "").trim().slice(0, 24)}`);
});

/** The line of the first block of the page that starts with `text`, as the page numbers it. */
const lineOfBlock = (page: Page, text: string): Promise<string | null> => page.evaluate((start) =>
  [...document.querySelectorAll("#sphinx-myst-preview-content [data-sphinx-source-line]")]
    .find((element) => (element.textContent ?? "").trim().startsWith(start))?.getAttribute("data-sphinx-source-line") ?? null, text);

// @tests_req SwRS-MDOKFSTUDIO-WORK-015#S11
// @tests_req SwRS-MDOKFSTUDIO-EDIT-017#S2
for (const edit of HANDLED_EDITS) {
  test(`the bars and the handles act on the right blocks and lines after a delta: ${edit.name}`, { timeout: 240_000 }, async (t) => {
    const before = handledParts();
    const oldPath = await buildPage(documentOf(before));
    const newPath = await buildPage(documentOf(edit.apply(before)), undefined, oldPath);
    const delta = planContentPatchDelta(recordOfPage(oldPath), recordOfPage(newPath));
    assert.ok(delta, "the edit gives a delta");
    const browser = await launch(t);
    if (!browser) return;
    try {
      const patched = await openPage(browser, oldPath);
      const loaded = await openPage(browser, newPath);
      for (const page of [patched, loaded]) {
        await page.click("[data-sphinx-preview-edit-toggle]", { timeout: TIMEOUT_MS });
        await drawn(page);
      }
      const started = await handlesOf(patched);
      assert.ok(started.some((entry) => entry.startsWith("li ")) && started.some((entry) => entry.includes("data-okf-row-handles")),
        "the list items and the table rows have handles");
      const below = "Body paragraph 7 ";
      const lineBefore = await lineOfBlock(patched, below);
      // The bar after a block that neither changed nor has a changed neighbour: marked, to find it again.
      await patched.evaluate((start) => {
        const block = [...document.querySelectorAll("#sphinx-myst-preview-content p")]
          .find((element) => (element.textContent ?? "").startsWith(start))!;
        (block.nextElementSibling as Element & { kept?: boolean }).kept = true;
      }, below);
      await applyPatch(patched, { contentHtml: "", delta });
      await drawn(patched);
      await drawn(loaded);
      const lineAfter = await lineOfBlock(patched, below);
      assert.equal(Number(lineAfter) - Number(lineBefore), edit.lines, "the block below moved by the lines the edit added");
      assert.equal(lineAfter, await lineOfBlock(loaded, below), "and has the line a load gives it");
      const shown = await handlesOf(patched);
      assert.ok(shown.length >= started.length - 4, "the page still has its bars and handles");
      assert.deepEqual(shown, await handlesOf(loaded), "the bars and the handles are those of a loaded page, on the same blocks and lines");
      const bar = await patched.evaluate((start) => {
        const block = [...document.querySelectorAll("#sphinx-myst-preview-content p")]
          .find((element) => (element.textContent ?? "").startsWith(start))!;
        const point = block.nextElementSibling as Element & { kept?: boolean };
        return [point.kept === true, point.getAttribute("data-sphinx-insert-after-line")];
      }, below);
      assert.deepEqual(bar, [true, lineAfter], "the bar of an untouched block is the same element, on its new line");
    } finally {
      await browser.close();
    }
  });
}

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-034#S5
test("a change of content size places the change bars again", { timeout: 120_000 }, async (t) => {
  const pagePath = await buildPage("First paragraph.\n\nChanged paragraph.\n");
  const browser = await launch(t);
  if (!browser) return;
  try {
    const page = await openPage(browser, pagePath);
    await page.evaluate(() => {
      const ready = (window as unknown as { __posted: Array<{ type: string; documentId: string; revision: number; requestId: number }> }).__posted
        .filter((message) => message.type === "previewReady").at(-1)!;
      window.dispatchEvent(new MessageEvent("message", { data: {
        type: "previewIncomingChanges", documentId: ready.documentId, revision: ready.revision, requestId: ready.requestId,
        enabled: true, ranges: [{ start: 3, end: 3 }],
      } }));
    });
    /** The distance between the top of the one bar and the top of the block it marks. */
    const offset = (): Promise<number> => page.evaluate(() => {
      const bar = [...document.querySelectorAll("[data-sphinx-preview-change-layer] > span")].find((element) => !(element as HTMLElement).hidden)!;
      const block = document.querySelector("#sphinx-myst-preview-content [data-sphinx-preview-changed]")!;
      return Math.abs(Math.round(bar.getBoundingClientRect().top - block.getBoundingClientRect().top));
    });
    await drawn(page);
    assert.equal(await offset(), 0, "the bar is level with its block");
    // The content above the block grows: no window resize and no patch, only the size of the content.
    await page.evaluate(() => { (document.querySelector("#sphinx-myst-preview-content p") as HTMLElement).style.height = "200px"; });
    await page.waitForFunction(() => {
      const bar = [...document.querySelectorAll("[data-sphinx-preview-change-layer] > span")].find((element) => !(element as HTMLElement).hidden)!;
      const block = document.querySelector("#sphinx-myst-preview-content [data-sphinx-preview-changed]")!;
      return Math.round(bar.getBoundingClientRect().top - block.getBoundingClientRect().top) === 0;
    }, undefined, { timeout: TIMEOUT_MS });
    assert.equal(await offset(), 0);
  } finally {
    await browser.close();
  }
});
