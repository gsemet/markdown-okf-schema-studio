/**
 * A thread-only change applied in place, in Chromium on the real preview (CR 602): the page that took
 * the update of a reply, a resolve or a delete holds the content a full load of the new text gives,
 * byte for byte (every line number, every identifier made from a line, the blank-line list, the
 * markers), with edit mode off and on. A page that cannot take the update (an open editor, a marker it
 * does not find) refuses and changes nothing. The document holds each construct whose elements carry a
 * line number, after the thread, so the lines the update moves are all there.
 */
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import { test } from "node:test";

import type { Browser, Page } from "playwright-core";

import { markerText, serializeThreadBlock, type ThreadComment } from "../../src/core/comments/inFileFormat";
import { readThreadSource } from "../../src/core/comments/inFileSource";
import { planTextMove } from "../../src/core/comments/inFileTextMove";
import { planDelete, planReply, planResolve } from "../../src/core/comments/inFileThreads";
import { classifyMove } from "../../src/core/comments/threadMoveChange";
import { classifyThreadChange, type ThreadActionKind } from "../../src/core/comments/threadOnlyChange";
import { writtenLines } from "../../src/core/comments/threadChangeDiagnostics";
import type { ThreadChangeUpdate } from "../../src/core/comments/threadChangeUpdate";
import { setPreviewStatus } from "../../src/core/preview/previewStatus";
import type { PreviewDiagnostic } from "../../src/core/render/renderPipeline";
import { applyTextEdits } from "../../src/core/edits/textEdit";
import { postedDocumentThreads } from "../../src/session/features/documentComments";
import { movedStatusLines, shiftedDiagnostics } from "../../src/session/features/threadChanges";
import { buildPage, drawn, launch, openPage, TIMEOUT_MS } from "./chromiumPage";
import { contentOf, firstDifference, identityOf, posted, send } from "./threadChangeHelpers";

const DATE = "2026-12-03T13:00:00.000Z";
const message = (id: string, body: string): ThreadComment => ({ id, author: "Ada", createdAt: DATE, body });
const THREAD = serializeThreadBlock("t_1", false, [message("c_1", "first")], "\n");

const START = markerText("t_1", "start");
const END = markerText("t_1", "end");

/** How the markers of the thread are written: inside the words of a paragraph, on lines of their own around a block, or around words of a list item. */
type MarkerStyle = "none" | "inline" | "blocks" | "list";

const BODY = (thread: string, style: MarkerStyle | boolean): string => [
  "# Title", "",
  style === true || style === "inline"
    ? `A paragraph with ${START}a discussed passage${END} and a footnote.[^note]`
    : style === "blocks" ? [START, "A paragraph with a discussed passage and a footnote.[^note]", END].join("\n")
      : "A paragraph with a footnote.[^note]",
  "",
  ...(style === "list"
    ? ["- an item of a list", "", "  its second paragraph", "", `  ${START}`, "", "  the discussed paragraph", "", `  ${END}`, "",
      ...thread.split("\n").map((line) => `  ${line}`), "", "  its last paragraph", ""]
    : [thread, ""]),
  "A paragraph after the thread.", "",
  "- [ ] open task", "- [x] done task", "  - nested item", "",
  "- ( ) first choice", "- (x) second choice", "",
  "::::{tab-set}", ":::{tab-item} One", "content one", ":::", ":::{tab-item} Two", "content two", ":::", "::::", "",
  "| Name | Value |", "| --- | --- |", "| a | 1 |", "| b | 2 |", "",
  "Term", ": Its definition.", "",
  "> A quote.", ">", "> - an item in a quote", "",
  ":::{note}", "A note with a table.", "", "| x |", "| - |", "| 1 |", ":::", "",
  "```{code-block} js", ":caption: Code", ":linenos:", "x();", "```", "",
  "(label)=", "## Labelled section", "",
  "![picture](missing.png)", "",
  "$$", "x = 1", "$$", "",
  "<!-- a comment -->", "",
  "Two blank lines follow.", "", "", "", "Then a paragraph.", "",
  "[^note]: The note itself.", "",
  "The last paragraph.", "",
].join("\n");

/** The update of the action on a text, and the text it writes. */
async function act(before: string, kind: ThreadActionKind): Promise<{ after: string; update: ThreadChangeUpdate | undefined; written: ReturnType<typeof writtenLines> }> {
  const { threads } = await readThreadSource(before);
  const thread = threads[0]!;
  const planned = kind === "reply" ? planReply(before, thread, message("c_2", "second\nwith two lines"))
    : kind === "resolve" ? planResolve(before, thread, true) : planDelete(before, thread);
  assert.ok(Array.isArray(planned), "the action has edits");
  return {
    after: applyTextEdits(before, planned), update: classifyThreadChange({ before, edits: planned, thread, kind }),
    written: writtenLines(before, planned),
  };
}

/** Applies the update of the action to the page of `before` and compares it with a full load of the new text. */
async function assertEquivalent(browser: Browser, before: string, kind: ThreadActionKind, editMode: boolean, frontmatter: string,
  files: Readonly<Record<string, string>> = {}): Promise<void> {
  const properties = frontmatter
    ? { data: { title: "Sample", status: "draft" }, raw: "title: Sample\nstatus: draft\n", startLine: 1, endLine: 4 }
    : undefined;
  const text = frontmatter + before;
  const { after, update } = await act(text, kind);
  assert.ok(update, `a ${kind} of this document is thread-only`);
  const threads = await postedDocumentThreads(after);
  const oldPath = await buildPage(text, properties as never, undefined, files);
  const newPath = await buildPage(after, properties as never, oldPath);

  const show = async (pagePath: string): Promise<Page> => {
    const page = await openPage(browser, pagePath);
    if (editMode) await page.click("[data-sphinx-preview-edit-toggle]", { timeout: TIMEOUT_MS });
    await drawn(page);
    return page;
  };
  const page = await show(oldPath);
  await send(page, { type: "previewComments", ...await identityOf(page), threads: await postedDocumentThreads(text) });
  await drawn(page);
  const identity = await identityOf(page);
  await send(page, { type: "previewThreadChange", ...identity, newRevision: 2, update, threads });
  await page.waitForFunction(() => (window as unknown as { __posted: Array<{ type: string }> }).__posted
    .some((entry) => entry.type === "previewThreadChangeApplied" || entry.type === "previewThreadChangeRefused"),
  undefined, { timeout: TIMEOUT_MS });
  assert.equal((await posted(page, "previewThreadChangeRefused")).length, 0, "the page took the update");
  const [answer] = await posted(page, "previewThreadChangeApplied");
  assert.equal(answer!.newRevision, 2);
  assert.equal(answer!.documentId, identity.documentId);
  assert.equal(answer!.requestId, identity.requestId);
  await drawn(page);

  const full = await show(newPath);
  await send(full, { type: "previewComments", ...await identityOf(full), threads });
  await drawn(full);
  const [changed, loaded] = [await contentOf(page), await contentOf(full)];
  assert.equal(changed, loaded, `the content is the one of a full load: ${firstDifference(changed, loaded)}`);
  assert.equal(await page.evaluate(() => document.documentElement.getAttribute("data-sphinx-preview-document-version")), "2");
  await page.close();
  await full.close();
}

for (const kind of ["reply", "resolve", "delete"] as const) {
  for (const editMode of [false, true]) {
    // @tests_req SwRS-MDOKFSTUDIO-REVIEW-076#S1
    // @tests_req SwRS-MDOKFSTUDIO-REVIEW-076#S3
    // @tests_req SwRS-MDOKFSTUDIO-REVIEW-076#S4
    test(`a ${kind} applied in place gives the page a full load of the new text gives (edit mode ${editMode})`,
      { timeout: 120_000 }, async (t) => {
        const browser = await launch(t);
        if (!browser) return;
        try {
          for (const frontmatter of ["", "---\ntitle: Sample\nstatus: draft\n---\n\n"]) {
            await assertEquivalent(browser, BODY(THREAD, true), kind, editMode, frontmatter);
          }
        } finally {
          await browser.close();
        }
      });
  }
}

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-076#S1
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-076#S3
test("a thread change of a document with included files gives the page a full load gives", { timeout: 120_000 }, async (t) => {
  const browser = await launch(t);
  if (!browser) return;
  const files = { "part.md": "An included paragraph.\n\n- an included item\n- another one\n\n| a | b |\n| - | - |\n| 1 | 2 |\n\n::::{tab-set}\n:::{tab-item} Inc\ninside a tab\n:::\n::::\n\n- [ ] an included task\n\n```js\nx();\n```\n" };
  const include = ["```{include} part.md", "```", ""].join("\n");
  // One inclusion above the thread and one below it: the lines of both sides of the update move.
  const document = BODY(THREAD, true).replace("A paragraph with ", `${include}\nA paragraph with `)
    .replace("A paragraph after the thread.", `A paragraph after the thread.\n\n${include}`);
  try {
    for (const kind of ["reply", "delete"] as const) {
      await assertEquivalent(browser, document, kind, false, "", files);
    }
  } finally {
    await browser.close();
  }
});

/** The documents whose markers stand on lines of their own, each with the thread at the place the tool puts it. */
const LINE_MARKER_DOCUMENTS: Record<string, string> = {
  "markers around a whole block": BODY(THREAD, "blocks"),
  "markers on lines of their own in a list item": BODY(THREAD, "list"),
  "markers around the last block of the page": ["# Title", "", "First paragraph.", "", START, "The last paragraph.", END, "", THREAD, ""].join("\n"),
  "markers set apart from a heading by blank lines": ["# Title", "", START, "", "## A heading", "", END, "", THREAD, "", "After.", ""].join("\n"),
};

for (const [name, document] of Object.entries(LINE_MARKER_DOCUMENTS)) {
  for (const editMode of [false, true]) {
    // @tests_req SwRS-MDOKFSTUDIO-REVIEW-076#S3
    // @tests_req SwRS-MDOKFSTUDIO-REVIEW-076#S4
    test(`a delete of ${name} applied in place gives the page a full load of the new text gives (edit mode ${editMode})`,
      { timeout: 120_000 }, async (t) => {
        const browser = await launch(t);
        if (!browser) return;
        try {
          await assertEquivalent(browser, document, "delete", editMode, "");
        } finally {
          await browser.close();
        }
      });
  }
}

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-076#S6
test("a page with an open editor refuses the update and changes nothing", { timeout: 120_000 }, async (t) => {
  const browser = await launch(t);
  if (!browser) return;
  try {
    const before = BODY(THREAD, true);
    const { after, update } = await act(before, "reply");
    const page = await openPage(browser, await buildPage(before));
    await page.click("[data-sphinx-preview-edit-toggle]", { timeout: TIMEOUT_MS });
    await drawn(page);
    await page.click("#sphinx-myst-preview-content > p", { timeout: TIMEOUT_MS });
    await page.waitForSelector("[data-sphinx-preview-block-editor]", { timeout: TIMEOUT_MS });
    const content = await contentOf(page);
    await send(page, { type: "previewThreadChange", ...await identityOf(page), newRevision: 2, update, threads: await postedDocumentThreads(after) });
    await page.waitForFunction(() => (window as unknown as { __posted: Array<{ type: string }> }).__posted
      .some((entry) => entry.type === "previewThreadChangeRefused"), undefined, { timeout: TIMEOUT_MS });
    assert.equal((await posted(page, "previewThreadChangeApplied")).length, 0);
    assert.equal(await contentOf(page), content, "a refused update changes nothing");
    assert.notEqual(await page.evaluate(() => document.documentElement.getAttribute("data-sphinx-preview-document-version")), "2");
  } finally {
    await browser.close();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-076#S6
test("a page that does not find a marker to remove refuses the update and changes nothing", { timeout: 120_000 }, async (t) => {
  const browser = await launch(t);
  if (!browser) return;
  try {
    const before = BODY(THREAD, true);
    const { after, update } = await act(before, "delete");
    assert.ok(update);
    const page = await openPage(browser, await buildPage(before));
    await page.evaluate(() => document.querySelector("[data-okf-comment-end]")!.remove());
    const content = await contentOf(page);
    await send(page, { type: "previewThreadChange", ...await identityOf(page), newRevision: 2, update, threads: await postedDocumentThreads(after) });
    await page.waitForFunction(() => (window as unknown as { __posted: Array<{ type: string }> }).__posted
      .some((entry) => entry.type === "previewThreadChangeRefused"), undefined, { timeout: TIMEOUT_MS });
    assert.equal(await contentOf(page), content, "a refused update changes nothing");
  } finally {
    await browser.close();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-076#S6
test("a page whose block marker lacks the line break the update names refuses it and changes nothing", { timeout: 120_000 }, async (t) => {
  const browser = await launch(t);
  if (!browser) return;
  try {
    const before = BODY(THREAD, "blocks");
    const { after, update } = await act(before, "delete");
    assert.ok(update && update.remove.every((one) => one.lineBreak === "after"));
    const page = await openPage(browser, await buildPage(before));
    await page.evaluate(() => document.querySelector("div[data-okf-comment-start]")!.nextSibling!.remove());
    const content = await contentOf(page);
    await send(page, { type: "previewThreadChange", ...await identityOf(page), newRevision: 2, update, threads: await postedDocumentThreads(after) });
    await page.waitForFunction(() => (window as unknown as { __posted: Array<{ type: string }> }).__posted
      .some((entry) => entry.type === "previewThreadChangeRefused"), undefined, { timeout: TIMEOUT_MS });
    assert.equal(await contentOf(page), content, "a refused update changes nothing");
  } finally {
    await browser.close();
  }
});

const lineOf = (text: string, line: string): number => text.split("\n").indexOf(line) + 1;

/** A diagnostic of the shown render, as the status region lists it. */
const warning = (line: number): PreviewDiagnostic => ({ message: "a warning", file: "doc.md", line, severity: "warning", code: "myst-diagnostic" });

/** `pagePath` with the status region the host writes after a render that reports `diagnostics`. */
function withStatus(pagePath: string, diagnostics: readonly PreviewDiagnostic[]): string {
  fs.writeFileSync(pagePath, setPreviewStatus(fs.readFileSync(pagePath, "utf8"), "success", undefined, diagnostics));
  return pagePath;
}

const statusOf = (page: Page): Promise<string> => page.evaluate(() => document.querySelector("[data-sphinx-preview-status]")?.outerHTML ?? "");

/**
 * A diagnostic below the action moves with the text (CR 617). The expected path is stated: the host
 * keeps the update in place (`shiftedDiagnostics` has the diagnostics) and the page equals a full load
 * of the new text, its status region included; the line a full load reports is read from the new
 * text, not from the line map. A diagnostic on a line the action writes takes the render path.
 */
for (const kind of ["reply", "resolve", "delete"] as const) {
  for (const editMode of [false, true]) {
    // @tests_req SwRS-MDOKFSTUDIO-REVIEW-076#S9
    test(`a ${kind} with a diagnostic above and below is applied in place and the status region equals a full load (edit mode ${editMode})`,
      { timeout: 120_000 }, async (t) => {
        const browser = await launch(t);
        if (!browser) return;
        try {
          const before = BODY(THREAD, true);
          const { after, update, written } = await act(before, kind);
          assert.ok(update);
          const lastLine = "The last paragraph.";
          const shown = [warning(1), warning(lineOf(before, lastLine))];
          const expected = [warning(1), warning(lineOf(after, lastLine))];
          // A resolve rewrites its header line in place: no line moves, and the host tells the page nothing.
          assert.equal(expected[1]!.line !== shown[1]!.line, kind !== "resolve", "the lines below a reply or a delete move");
          // The expected path: in place. A host that takes the render path here fails this test.
          const shifted = shiftedDiagnostics({ diagnostics: shown as never }, { update, written });
          assert.deepEqual(shifted?.map((one) => one.line), expected.map((one) => one.line), "the path is in place, at the lines of a full render");
          const moved = movedStatusLines(shown, shifted!);
          assert.equal(moved.length, kind === "resolve" ? 0 : 1);

          const threads = await postedDocumentThreads(after);
          const oldPath = withStatus(await buildPage(before), shown);
          const newPath = withStatus(await buildPage(after, undefined, oldPath), expected);
          const show = async (pagePath: string): Promise<Page> => {
            const page = await openPage(browser, pagePath);
            if (editMode) await page.click("[data-sphinx-preview-edit-toggle]", { timeout: TIMEOUT_MS });
            await drawn(page);
            return page;
          };
          const page = await show(oldPath);
          await send(page, { type: "previewComments", ...await identityOf(page), threads: await postedDocumentThreads(before) });
          await drawn(page);
          await send(page, { type: "previewThreadChange", ...await identityOf(page), newRevision: 2, update, threads, ...(moved.length > 0 ? { movedDiagnostics: moved } : {}) });
          await page.waitForFunction(() => (window as unknown as { __posted: Array<{ type: string }> }).__posted
            .some((entry) => entry.type === "previewThreadChangeApplied" || entry.type === "previewThreadChangeRefused"),
          undefined, { timeout: TIMEOUT_MS });
          assert.equal((await posted(page, "previewThreadChangeRefused")).length, 0, "the page took the update");
          await drawn(page);
          const full = await show(newPath);
          await send(full, { type: "previewComments", ...await identityOf(full), threads });
          await drawn(full);
          assert.equal(await statusOf(page), await statusOf(full), "the status region is the one of a full load");
          assert.match(await statusOf(page), new RegExp(`doc\\.md:${expected[1]!.line}: a warning`, "u"));
          assert.equal(await contentOf(page), await contentOf(full), "and so is the content");
          await page.close();
          await full.close();
        } finally {
          await browser.close();
        }
      });
  }
}

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-076#S9
test("a diagnostic on a line the action writes takes the render path, not the update", async () => {
  const before = BODY(THREAD, true);
  const { update, written } = await act(before, "resolve");
  assert.ok(update);
  const header = warning(lineOf(before, THREAD.split("\n")[0]!));
  assert.equal(shiftedDiagnostics({ diagnostics: [header] as never }, { update, written }), undefined, "the render path: no update is sent");
  assert.ok(shiftedDiagnostics({ diagnostics: [warning(lineOf(before, "The last paragraph."))] as never }, { update, written }), "one below it stays in place");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-076#S9
test("a page whose status region lacks the line the host moves refuses the update and changes nothing", { timeout: 120_000 }, async (t) => {
  const browser = await launch(t);
  if (!browser) return;
  try {
    const before = BODY(THREAD, true);
    const { after, update } = await act(before, "reply");
    const page = await openPage(browser, withStatus(await buildPage(before), [warning(1)]));
    const [content, status] = [await contentOf(page), await statusOf(page)];
    await send(page, {
      type: "previewThreadChange", ...await identityOf(page), newRevision: 2, update, threads: await postedDocumentThreads(after),
      movedDiagnostics: [{ from: "doc.md:99: a warning", text: "doc.md:100: a warning" }],
    });
    await page.waitForFunction(() => (window as unknown as { __posted: Array<{ type: string }> }).__posted
      .some((entry) => entry.type === "previewThreadChangeRefused"), undefined, { timeout: TIMEOUT_MS });
    assert.equal(await contentOf(page), content, "a refused update changes nothing");
    assert.equal(await statusOf(page), status);
  } finally {
    await browser.close();
  }
});

/** The places a thread on text stands in, each with the passage its edges move to and the path the host takes. */
interface MoveCase {
  name: string;
  /** The document before the move, the thread at its end. */
  source: string;
  /** The mapped element the page reads the passage from: its lines and rendered text. */
  frame: { line: number; endLine: number; text: string };
  from: string;
  to: string;
  /** In place: the host sends the update; render: it renders the document, the page is not told. */
  path: "in place" | "render";
}

const MOVED_TAIL = `\n\n${THREAD}\n\nAfter the thread.\n\n- [ ] open task\n\n| x | y |\n| - | - |\n| 1 | 2 |\n\nThe last paragraph.\n`;
const MOVE_CASES: MoveCase[] = [
  { name: "a paragraph", source: `# Title\n\nAlpha ${START}beta gamma${END} delta epsilon.${MOVED_TAIL}`,
    frame: { line: 3, endLine: 3, text: "Alpha beta gamma delta epsilon." }, from: "gamma", to: "epsilon", path: "in place" },
  { name: "a heading", source: `# Alpha ${START}beta gamma${END} delta epsilon${MOVED_TAIL}`,
    frame: { line: 1, endLine: 1, text: "Alpha beta gamma delta epsilon" }, from: "gamma", to: "epsilon", path: "in place" },
  { name: "a table cell", source: `# Title\n\n| one | two |\n| --- | --- |\n| Alpha ${START}beta gamma${END} delta | other |${MOVED_TAIL}`,
    frame: { line: 3, endLine: 5, text: "\n\n\none\ntwo\n\n\n\n\nAlpha beta gamma delta\nother\n\n\n" }, from: "gamma", to: "delta", path: "in place" },
  { name: "markers on lines of their own", source: `# Title\n\n${START}\nAlpha beta gamma delta epsilon.\n${END}${MOVED_TAIL}`,
    frame: { line: 4, endLine: 4, text: "Alpha beta gamma delta epsilon." }, from: "gamma", to: "epsilon", path: "in place" },
  { name: "a list item", source: `# Title\n\n- one\n- Alpha ${START}beta gamma${END} delta epsilon\n- three${MOVED_TAIL}`,
    frame: { line: 4, endLine: 4, text: "Alpha beta gamma delta epsilon" }, from: "gamma", to: "epsilon", path: "in place" },
];

for (const move of MOVE_CASES) {
  for (const editMode of [false, true]) {
    // @tests_req SwRS-MDOKFSTUDIO-REVIEW-083#S3
    // @tests_req SwRS-MDOKFSTUDIO-REVIEW-076#S1
    test(`moving the start and the end of a thread in ${move.name} takes the path "${move.path}" and gives the page a full load gives (edit mode ${editMode})`,
      { timeout: 120_000 }, async (t) => {
        const browser = await launch(t);
        if (!browser) return;
        try {
          const { threads } = await readThreadSource(move.source);
          const edge = (word: string, side: "start" | "end") => ({
            ...move.frame, offset: move.frame.text.indexOf(word) + (side === "end" ? word.length : 0),
          });
          const planned = await planTextMove(move.source, threads[0]!,
            { kind: "range", start: edge(move.from, "start"), end: edge(move.to, "end") }, undefined, "stale");
          assert.ok("edits" in planned && planned.edits.length > 0, JSON.stringify(planned));
          const update = planned.rendered
            ? classifyMove({ before: move.source, edits: planned.edits, rendered: planned.rendered }) : undefined;
          assert.equal(update === undefined ? "render" : "in place", move.path, "the path of the host");
          if (!update) return;
          const after = applyTextEdits(move.source, planned.edits);
          const newThreads = await postedDocumentThreads(after);
          const oldPath = await buildPage(move.source);
          const newPath = await buildPage(after, undefined, oldPath);
          const show = async (pagePath: string): Promise<Page> => {
            const page = await openPage(browser, pagePath);
            if (editMode) await page.click("[data-sphinx-preview-edit-toggle]", { timeout: TIMEOUT_MS });
            await drawn(page);
            return page;
          };
          const page = await show(oldPath);
          await send(page, { type: "previewComments", ...await identityOf(page), threads: await postedDocumentThreads(move.source) });
          await drawn(page);
          await send(page, { type: "previewThreadChange", ...await identityOf(page), newRevision: 2, update, threads: newThreads });
          await page.waitForFunction(() => (window as unknown as { __posted: Array<{ type: string }> }).__posted
            .some((entry) => entry.type === "previewThreadChangeApplied" || entry.type === "previewThreadChangeRefused"),
          undefined, { timeout: TIMEOUT_MS });
          assert.equal((await posted(page, "previewThreadChangeRefused")).length, 0, "the page took the update");
          await drawn(page);
          const full = await show(newPath);
          await send(full, { type: "previewComments", ...await identityOf(full), threads: newThreads });
          await drawn(full);
          const [changed, loaded] = [await contentOf(page), await contentOf(full)];
          assert.equal(changed, loaded, `the content is the one of a full load: ${firstDifference(changed, loaded)}`);
          await page.close();
          await full.close();
        } finally {
          await browser.close();
        }
      });
  }
}

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-083#S3
test("a page that refuses the move of the edges of a thread keeps the highlight it had and changes nothing", { timeout: 120_000 }, async (t) => {
  const browser = await launch(t);
  if (!browser) return;
  try {
    const move = MOVE_CASES[0]!;
    const { threads } = await readThreadSource(move.source);
    const edge = (word: string, end: number) => ({ ...move.frame, offset: move.frame.text.indexOf(word) + end });
    const planned = await planTextMove(move.source, threads[0]!,
      { kind: "range", start: edge(move.from, 0), end: edge(move.to, move.to.length) }, undefined, "stale");
    assert.ok("edits" in planned && planned.rendered);
    const update = classifyMove({ before: move.source, edits: planned.edits, rendered: planned.rendered });
    assert.ok(update);
    const page = await openPage(browser, await buildPage(move.source));
    await send(page, { type: "previewComments", ...await identityOf(page), threads: await postedDocumentThreads(move.source) });
    await drawn(page);
    // An open editor: the page cannot take the update.
    await page.click("[data-sphinx-preview-edit-toggle]", { timeout: TIMEOUT_MS });
    await drawn(page);
    await page.click("#sphinx-myst-preview-content > p", { timeout: TIMEOUT_MS });
    await page.waitForSelector("[data-sphinx-preview-block-editor]", { timeout: TIMEOUT_MS });
    const content = await contentOf(page);
    await send(page, {
      type: "previewThreadChange", ...await identityOf(page), newRevision: 2, update,
      threads: await postedDocumentThreads(applyTextEdits(move.source, planned.edits)),
    });
    await page.waitForFunction(() => (window as unknown as { __posted: Array<{ type: string }> }).__posted
      .some((entry) => entry.type === "previewThreadChangeRefused"), undefined, { timeout: TIMEOUT_MS });
    assert.equal(await contentOf(page), content, "a refused update changes nothing, the highlight included");
  } finally {
    await browser.close();
  }
});
