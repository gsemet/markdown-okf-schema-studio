/**
 * A new thread applied in place, in Chromium on the real preview (CR 602): for each place a comment
 * can be saved on, the page that took the update of the create (its marker elements, the lines moved)
 * holds the content a full load of the new text gives, byte for byte, with edit mode off and on. The
 * update comes from the check of the placement (`planNewThread`), as the host builds it, and the pages
 * are those of the real render pipeline. A place whose page changes in more than the markers (a whole
 * list, a block of raw HTML) is not thread-only: the host classifies it as a render.
 */
import * as assert from "node:assert/strict";
import { test } from "node:test";

import * as nodePath from "node:path";

import type { Page } from "playwright-core";

import { codeTargetAt, type CodeTarget } from "../../src/core/comments/codeTarget";
import type { ImageTarget } from "../../src/core/comments/imageTarget";
import { markerText, serializeThreadBlock, type CommentSelection, type SelectionEdge } from "../../src/core/comments/inFileFormat";
import { planNewThread } from "../../src/core/comments/inFilePlacement";
import { classifyCreate } from "../../src/core/comments/threadCreateChange";
import { planJsonMove } from "../../src/core/comments/inFileMove";
import { readThreadSource } from "../../src/core/comments/inFileSource";
import { classifyThreadChange } from "../../src/core/comments/threadOnlyChange";
import type { ThreadChangeUpdate } from "../../src/core/comments/threadChangeUpdate";
import { applyTextEdits } from "../../src/core/edits/textEdit";
import { enabledMystExtensionsFor } from "../../src/core/myst/confLocator";
import { createMystRenderContext } from "../../src/core/render/mystRenderContext";
import type { MystRenderContext } from "../../src/core/render/mystRenderer";
import { createNodeFileSystem } from "../../src/node-services/nodeFileSystem";
import { planCodeRetarget } from "../../src/core/comments/targetPlans";
import { postedDocumentThreads } from "../../src/session/features/documentComments";
import { buildPage, drawn, launch, openPage, TIMEOUT_MS } from "./chromiumPage";
import { contentOf, firstDifference, identityOf, posted, send } from "./threadChangeHelpers";

const DATE = "2026-12-03T13:00:00.000Z";
const THREAD = { id: "t_new", resolved: false, comments: [{ id: "c_1", author: "Ada", createdAt: DATE, body: "why?\nand more" }] };

const OLDER = serializeThreadBlock("t_old", false, [{ id: "c_old", author: "Ada", createdAt: DATE, body: "an older thread" }], "\n");

const BASE = [
  "# Title", "",
  `An older ${markerText("t_old", "start")}discussed passage${markerText("t_old", "end")} of the document.`, "",
  OLDER, "",
  "A paragraph with some words to discuss.[^note]", "",
  "A plain paragraph with some words to discuss.", "",
  "- first item words here", "- second item", "",
  "| Name | Value |", "| --- | --- |", "| cell one | 1 |", "",
  ":::{note}", "An admonition line to discuss.", ":::", "",
  "```js", "x();", "```", "",
  "$$", "x = 1", "$$", "",
  "```mermaid", "graph TD; A-->B", "```", "",
  ":::{figure} missing.png", ":alt: figure alt", "", "A caption of the figure.", ":::", "",
  "<table><tr><td>raw cell</td></tr></table>", "",
  "![picture](missing.png)", "",
  "Two blank lines follow.", "", "", "", "Then a paragraph.", "",
  "[^note]: The note itself.", "",
  "The last paragraph.", "",
].join("\n");

const lines = BASE.split("\n");
const lineOf = (text: string): number => {
  const index = lines.findIndex((line) => line.includes(text));
  assert.ok(index >= 0, text);
  return index + 1;
};
const edge = (line: number, text: string, offset: number): SelectionEdge => ({ line, endLine: line, text, offset });
/** The passage from `from` to the end of `to` in the rendered `text` of the element written on the line holding `written`. */
function words(written: string, text: string, from: string, to = from): CommentSelection {
  const line = lineOf(written);
  return { kind: "range", start: edge(line, text, text.indexOf(from)), end: edge(line, text, text.indexOf(to) + to.length) };
}
const blocks = (first: string, last = first, extra = 0): CommentSelection => ({ kind: "block", line: lineOf(first), endLine: lineOf(last) + extra });

interface Case {
  name: string;
  selection: CommentSelection;
  /** The thread's target, written in its block (it does not change the page). */
  target?: CodeTarget | ImageTarget;
  /** Whether the page differs from the page shown by the markers and the lines alone. */
  threadOnly: boolean;
}

const CASES: Case[] = [
  { name: "words of a paragraph", selection: words("A plain paragraph", "A plain paragraph with some words to discuss.", "some words"), threadOnly: true },
  { name: "a heading", selection: words("# Title", "Title", "Title"), threadOnly: true },
  { name: "words of a list item", selection: words("- first item words here", "first item words here", "item words"), threadOnly: true },
  { name: "a table cell", selection: words("| cell one | 1 |", "cell one", "cell"), threadOnly: true },
  { name: "an admonition line", selection: words("An admonition line", "An admonition line to discuss.", "admonition"), threadOnly: true },
  { name: "a footnote", selection: words("[^note]: The note itself.", "The note itself.", "note itself"), threadOnly: true },
  { name: "words that widen to their block", selection: words("A paragraph with some", "A paragraph with some words to discuss.[^note]", "to discuss."), threadOnly: true },
  { name: "the blocks of a table", selection: blocks("| Name", "| cell one"), threadOnly: true },
  { name: "an admonition block", selection: blocks(":::{note}", "An admonition line", 1), threadOnly: true },
  {
    name: "a code block with a code target",
    selection: blocks("```js", "```js", 2),
    target: codeTargetAt("x();", 1, 0, 1),
    threadOnly: true,
  },
  { name: "math", selection: blocks("$$", "$$", 2), threadOnly: true },
  { name: "a diagram", selection: blocks("```mermaid", "```mermaid", 2), threadOnly: true },
  { name: "a figure", selection: blocks(":::{figure}", "A caption of the figure.", 1), threadOnly: true },
  {
    name: "a picture with an image target",
    selection: blocks("![picture](missing.png)"),
    target: { kind: "image", image: 1, src: "missing.png", frames: [{ x: 0.1, y: 0.1, width: 0.5, height: 0.5 }] },
    threadOnly: true,
  },
  { name: "the last paragraph before the notes", selection: blocks("Then a paragraph."), threadOnly: true },
  { name: "the last block of the page", selection: blocks("The last paragraph."), threadOnly: true },
  { name: "a whole list", selection: blocks("- first item", "- second item"), threadOnly: false },
  { name: "a block of raw HTML", selection: blocks("<table>"), threadOnly: false },
];

async function applied(page: Page): Promise<void> {
  await page.waitForFunction(() => (window as unknown as { __posted: Array<{ type: string }> }).__posted
    .some((entry) => entry.type === "previewThreadChangeApplied" || entry.type === "previewThreadChangeRefused"),
  undefined, { timeout: TIMEOUT_MS });
}

for (const editMode of [false, true]) {
  // @tests_req SwRS-MDOKFSTUDIO-REVIEW-076#S2
  // @tests_req SwRS-MDOKFSTUDIO-REVIEW-076#S3
  // @tests_req SwRS-MDOKFSTUDIO-REVIEW-076#S4
  test(`a new thread applied in place gives the page a full load of the new text gives (edit mode ${editMode})`,
    { timeout: 560_000 }, async (t) => {
      const browser = await launch(t);
      if (!browser) return;
      try {
        const oldPath = await buildPage(BASE);
        for (const one of CASES) {
          const placed = await planNewThread(BASE, one.selection, one.target ? { ...THREAD, target: one.target } : THREAD);
          assert.ok("edits" in placed && placed.rendered, `${one.name}: ${"refused" in placed ? placed.refused : "no render"}`);
          const update = classifyCreate({ before: BASE, edits: placed.edits, rendered: placed.rendered });
          assert.equal(update !== undefined, one.threadOnly, `${one.name}: thread-only`);
          if (!update) continue;
          const after = applyTextEdits(BASE, placed.edits);
          const threads = await postedDocumentThreads(after);
          const newPath = await buildPage(after, undefined, oldPath);
          const show = async (pagePath: string): Promise<Page> => {
            const page = await openPage(browser, pagePath);
            if (editMode) await page.click("[data-sphinx-preview-edit-toggle]", { timeout: TIMEOUT_MS });
            await drawn(page);
            return page;
          };
          const page = await show(oldPath);
          await send(page, { type: "previewComments", ...await identityOf(page), threads: await postedDocumentThreads(BASE) });
          await drawn(page);
          await send(page, { type: "previewThreadChange", ...await identityOf(page), newRevision: 2, update, threads });
          await applied(page);
          assert.equal((await posted(page, "previewThreadChangeRefused")).length, 0, `${one.name}: the page took the update`);
          await drawn(page);
          const full = await show(newPath);
          await send(full, { type: "previewComments", ...await identityOf(full), threads });
          await drawn(full);
          const [changed, loaded] = [await contentOf(page), await contentOf(full)];
          assert.equal(changed, loaded, `${one.name}: the content is the one of a full load: ${firstDifference(changed, loaded)}`);
          await page.close();
          await full.close();
        }
      } finally {
        await browser.close();
      }
    });
}

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-076#S2
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-076#S3
test("a new thread of a document with included files gives the page a full load gives", { timeout: 240_000 }, async (t) => {
  const browser = await launch(t);
  if (!browser) return;
  const files = { "part.md": "An included paragraph.\n\n- an included item\n\n::::{tab-set}\n:::{tab-item} Inc\ninside a tab\n:::\n::::\n" };
  const include = ["```{include} part.md", "```", ""].join("\n");
  // An inclusion above every place a thread goes and one below: the lines move on both sides.
  const before = BASE.replace("# Title\n", `# Title\n\n${include}`).replace("The last paragraph.\n", `The last paragraph.\n\n${include}`);
  const written = before.split("\n");
  const at = (text: string): number => written.findIndex((line) => line.includes(text)) + 1;
  const wordsOf = (line: string, text: string, from: string): CommentSelection => ({
    kind: "range", start: { line: at(line), endLine: at(line), text, offset: text.indexOf(from) },
    end: { line: at(line), endLine: at(line), text, offset: text.indexOf(from) + from.length },
  });
  const selections: Array<[string, CommentSelection]> = [
    ["words of a paragraph", wordsOf("A plain paragraph", "A plain paragraph with some words to discuss.", "some words")],
    ["a table cell", wordsOf("| cell one | 1 |", "cell one", "cell")],
    ["a block", { kind: "block", line: at("Then a paragraph."), endLine: at("Then a paragraph.") }],
  ];
  try {
    const oldPath = await buildPage(before, undefined, undefined, files);
    for (const [name, selection] of selections) {
      const placed = await planNewThread(before, selection, THREAD);
      assert.ok("edits" in placed && placed.rendered, `${name}: ${"refused" in placed ? placed.refused : "no render"}`);
      const update = classifyCreate({ before, edits: placed.edits, rendered: placed.rendered });
      assert.ok(update, `${name}: thread-only`);
      const after = applyTextEdits(before, placed.edits);
      const threads = await postedDocumentThreads(after);
      const newPath = await buildPage(after, undefined, oldPath);
      const page = await openPage(browser, oldPath);
      await drawn(page);
      await send(page, { type: "previewComments", ...await identityOf(page), threads: await postedDocumentThreads(before) });
      await drawn(page);
      await send(page, { type: "previewThreadChange", ...await identityOf(page), newRevision: 2, update, threads });
      await applied(page);
      assert.equal((await posted(page, "previewThreadChangeRefused")).length, 0, `${name}: the page took the update`);
      await drawn(page);
      const full = await openPage(browser, newPath);
      await drawn(full);
      await send(full, { type: "previewComments", ...await identityOf(full), threads });
      await drawn(full);
      const [changed, loaded] = [await contentOf(page), await contentOf(full)];
      assert.equal(changed, loaded, `${name}: the content is the one of a full load: ${firstDifference(changed, loaded)}`);
      await page.close();
      await full.close();
    }
  } finally {
    await browser.close();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-076#S6
test("a page that does not hold the place the markers go to refuses the update and changes nothing", { timeout: 120_000 }, async (t) => {
  const browser = await launch(t);
  if (!browser) return;
  try {
    const path = await buildPage(BASE);
    const refused = async (name: string, selection: CommentSelection, damage: () => void): Promise<void> => {
      const placed = await planNewThread(BASE, selection, THREAD);
      assert.ok("edits" in placed && placed.rendered);
      const update = classifyCreate({ before: BASE, edits: placed.edits, rendered: placed.rendered });
      assert.ok(update);
      const page = await openPage(browser, path);
      await page.evaluate(damage);
      const content = await contentOf(page);
      await send(page, {
        type: "previewThreadChange", ...await identityOf(page), newRevision: 2, update,
        threads: await postedDocumentThreads(applyTextEdits(BASE, placed.edits)),
      });
      await applied(page);
      assert.equal((await posted(page, "previewThreadChangeApplied")).length, 0, `${name}: refused`);
      assert.equal(await contentOf(page), content, `${name}: a refused update changes nothing`);
      await page.close();
    };
    // The text the markers go in is not the one the host saw.
    await refused("other text", words("A plain paragraph", "A plain paragraph with some words to discuss.", "some words"), () => {
      const paragraph = Array.from(document.querySelectorAll("#sphinx-myst-preview-content > p")).find((one) => one.textContent!.startsWith("A plain"))!;
      paragraph.firstChild!.textContent = "A plain paragraph with other words to discuss.";
    });
    // The line break the renderer writes between two blocks is not there.
    await refused("no line break", blocks(":::{note}", "An admonition line", 1), () => {
      for (const node of Array.from(document.getElementById("sphinx-myst-preview-content")!.childNodes)) {
        if (node.nodeType === 3 && node.textContent === "\n") node.remove();
      }
    });
    // A marker of that thread is already on the page.
    await refused("marker there", words("# Title", "Title", "Title"), () => {
      const marker = document.createElement("span");
      marker.setAttribute("hidden", "");
      marker.setAttribute("data-okf-comment-start", "t_new");
      document.querySelector("#sphinx-myst-preview-content h1")!.append(marker);
    });
  } finally {
    await browser.close();
  }
});

/** The page that took `update` for `before`, and the page of a full load of `after`, compared (comments shown). */
async function sameAsFullLoad(
  browser: Awaited<ReturnType<typeof launch>> & object, before: string, after: string, update: ThreadChangeUpdate, name: string,
  files: Readonly<Record<string, string>> = {}, oldPage?: string,
): Promise<void> {
  const oldPath = oldPage ?? await buildPage(before, undefined, undefined, files);
  const newPath = await buildPage(after, undefined, oldPath);
  const threads = await postedDocumentThreads(after);
  const page = await openPage(browser, oldPath);
  await send(page, { type: "previewComments", ...await identityOf(page), threads: await postedDocumentThreads(before) });
  await drawn(page);
  await send(page, { type: "previewThreadChange", ...await identityOf(page), newRevision: 2, update, threads });
  await applied(page);
  assert.equal((await posted(page, "previewThreadChangeRefused")).length, 0, `${name}: the page took the update`);
  await drawn(page);
  const full = await openPage(browser, newPath);
  await send(full, { type: "previewComments", ...await identityOf(full), threads });
  await drawn(full);
  const [changed, loaded] = [await contentOf(page), await contentOf(full)];
  assert.equal(changed, loaded, `${name}: the content is the one of a full load: ${firstDifference(changed, loaded)}`);
  await page.close();
  await full.close();
}

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-076#S2
test("a thread moved from the comments file into the document is applied in place", { timeout: 120_000 }, async (t) => {
  const browser = await launch(t);
  if (!browser) return;
  try {
    const stored = {
      id: "t_side", resolved: false, createdAt: DATE,
      anchor: { line: lineOf("A plain paragraph"), endLine: lineOf("A plain paragraph"), quote: "some words", prefix: "with ", suffix: " to discuss" },
      comments: [{ id: "c_side", author: "Ada", createdAt: DATE, body: "from the file" }],
    };
    const moved = await planJsonMove(BASE, stored);
    assert.ok("edits" in moved && moved.rendered, "the move is placed");
    const update = classifyCreate({ before: BASE, edits: moved.edits, rendered: moved.rendered });
    assert.ok(update, "the move is thread-only");
    await sameAsFullLoad(browser, BASE, applyTextEdits(BASE, moved.edits), update, "a move");
  } finally {
    await browser.close();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-076#S2
test("a new passage of a code target is applied in place", { timeout: 120_000 }, async (t) => {
  const browser = await launch(t);
  if (!browser) return;
  try {
    const placed = await planNewThread(BASE, blocks("```js", "```js", 2), { ...THREAD, target: codeTargetAt("x();", 1, 0, 1) });
    assert.ok("edits" in placed);
    const before = applyTextEdits(BASE, placed.edits);
    const edits = await planCodeRetarget(before, THREAD.id, codeTargetAt("x();", 1, 1, 3));
    assert.ok("edits" in edits, "refused" in edits ? edits.refused : "");
    assert.equal(edits.change?.kind, "retarget", "the host claims it as a thread-only change");
    const thread = (await readThreadSource(before)).threads.find((one) => one.id === THREAD.id)!;
    const update = classifyThreadChange({ before, edits: edits.edits, thread, kind: "retarget" });
    assert.ok(update, "the retarget is thread-only");
    assert.equal(update.add.length + update.remove.length, 0, "no marker moves");
    await sameAsFullLoad(browser, before, applyTextEdits(before, edits.edits), update, "a retarget");
  } finally {
    await browser.close();
  }
});

// The pages of a document under a `conf.py` that enables MyST extensions (CR 617). The thread is placed with
// what the shown page was rendered with: the source path, the included files and the extensions of the
// `conf.py` (as the session builds it from the shown render), so a creation, a move into the document and a
// retarget are applied in place, and the page is what a full load gives.
const CONF = 'extensions = ["myst_parser"]\nmyst_enable_extensions = ["colon_fence", "dollarmath"]\n';
const PART = "An included paragraph.\n\n- an included item\n";
const INCLUDING = BASE.replace("# Title\n", "# Title\n\n```{include} part.md\n```\n");

/** The shown page of `before` under the `conf.py`, and the context its comments are placed with. */
async function underConf(before: string): Promise<{ oldPath: string; context: MystRenderContext; files: Record<string, string> }> {
  const files = { "part.md": PART, "conf.py": CONF };
  const oldPath = await buildPage(before, undefined, undefined, files);
  const root = nodePath.dirname(oldPath);
  const documentPath = nodePath.join(root, "doc.md");
  const enabled = await enabledMystExtensionsFor(createNodeFileSystem(), documentPath, root);
  assert.deepEqual([...enabled ?? []].sort(), ["colon_fence", "dollarmath"], "the conf.py enables extensions");
  const context = createMystRenderContext(
    { documentPath, workspaceRoot: root, restrictedReads: false, enabledMystExtensions: [...enabled!] }, createNodeFileSystem());
  return { oldPath, context, files };
}

// Expected path: in place (the update is defined) and the page of a full load; a render would leave no update.
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-076#S2
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-076#S8
test("a new thread under a conf.py with extensions is applied in place and gives the page a full load gives", { timeout: 240_000 }, async (t) => {
  const browser = await launch(t);
  if (!browser) return;
  try {
    const { oldPath, context, files } = await underConf(INCLUDING);
    const selections: Array<[string, CommentSelection]> = [
      ["words of a paragraph", { kind: "range",
        start: edge(INCLUDING.split("\n").findIndex((line) => line.startsWith("A plain paragraph")) + 1, "A plain paragraph with some words to discuss.", 18),
        end: edge(INCLUDING.split("\n").findIndex((line) => line.startsWith("A plain paragraph")) + 1, "A plain paragraph with some words to discuss.", 28) }],
      ["a table cell", { kind: "block", line: INCLUDING.split("\n").findIndex((line) => line.includes("| cell one |")) + 1, endLine: INCLUDING.split("\n").findIndex((line) => line.includes("| cell one |")) + 1 }],
      ["an admonition block", { kind: "block", line: INCLUDING.split("\n").indexOf(":::{note}") + 1, endLine: INCLUDING.split("\n").indexOf(":::{note}") + 3 }],
    ];
    for (const [name, selection] of selections) {
      const placed = await planNewThread(INCLUDING, selection, THREAD, context);
      assert.ok("edits" in placed && placed.rendered, `${name}: ${"refused" in placed ? placed.refused : "no render"}`);
      const update = classifyCreate({ before: INCLUDING, edits: placed.edits, rendered: placed.rendered });
      assert.ok(update, `${name}: in place, not a render`);
      await sameAsFullLoad(browser, INCLUDING, applyTextEdits(INCLUDING, placed.edits), update, name, files, oldPath);
    }
  } finally {
    await browser.close();
  }
});

// Expected path: in place.
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-076#S2
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-076#S8
test("a thread moved into the document under a conf.py with extensions is applied in place", { timeout: 120_000 }, async (t) => {
  const browser = await launch(t);
  if (!browser) return;
  try {
    const { oldPath, context, files } = await underConf(INCLUDING);
    const line = INCLUDING.split("\n").findIndex((one) => one.startsWith("A plain paragraph")) + 1;
    const stored = {
      id: "t_side", resolved: false, createdAt: DATE,
      anchor: { line, endLine: line, quote: "some words", prefix: "with ", suffix: " to discuss" },
      comments: [{ id: "c_side", author: "Ada", createdAt: DATE, body: "from the file" }],
    };
    const moved = await planJsonMove(INCLUDING, stored, context);
    assert.ok("edits" in moved && moved.rendered, "the move is placed");
    const update = classifyCreate({ before: INCLUDING, edits: moved.edits, rendered: moved.rendered });
    assert.ok(update, "the move is in place, not a render");
    await sameAsFullLoad(browser, INCLUDING, applyTextEdits(INCLUDING, moved.edits), update, "a move", files, oldPath);
  } finally {
    await browser.close();
  }
});

// Expected path: in place (a retarget adds no marker and renders nothing).
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-076#S2
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-076#S8
test("a new passage of a code target under a conf.py with extensions is applied in place", { timeout: 120_000 }, async (t) => {
  const browser = await launch(t);
  if (!browser) return;
  try {
    const { context } = await underConf(INCLUDING);
    const placed = await planNewThread(INCLUDING, { kind: "block", line: INCLUDING.split("\n").indexOf("```js") + 1, endLine: INCLUDING.split("\n").indexOf("```js") + 3 }, { ...THREAD, target: codeTargetAt("x();", 1, 0, 1) }, context);
    assert.ok("edits" in placed);
    const before = applyTextEdits(INCLUDING, placed.edits);
    const edits = await planCodeRetarget(before, THREAD.id, codeTargetAt("x();", 1, 1, 3));
    assert.ok("edits" in edits, "refused" in edits ? edits.refused : "");
    const thread = (await readThreadSource(before)).threads.find((one) => one.id === THREAD.id)!;
    const update = classifyThreadChange({ before, edits: edits.edits, thread, kind: "retarget" });
    assert.ok(update, "the retarget is in place, not a render");
    assert.equal(update.add.length + update.remove.length, 0, "no marker moves");
    await sameAsFullLoad(browser, before, applyTextEdits(before, edits.edits), update, "a retarget",
      { "part.md": PART, "conf.py": CONF });
  } finally {
    await browser.close();
  }
});
