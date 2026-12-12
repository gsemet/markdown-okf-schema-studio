import * as assert from "node:assert/strict";
import { test } from "node:test";

import { planNewThread, type PlacedRender } from "../../../src/core/comments/inFilePlacement";
import type { CommentSelection, SelectionEdge } from "../../../src/core/comments/inFileFormat";
import { classifyCreate } from "../../../src/core/comments/threadCreateChange";
import { isThreadChangeUpdate, type MarkerAddition } from "../../../src/core/comments/threadChangeUpdate";
import { applyTextEdits } from "../../../src/core/edits/textEdit";
import * as renderer from "../../../src/core/render/mystRenderer";
import { placePoints } from "../../../src/core/comments/threadHtmlScan";

const THREAD = {
  id: "t_x",
  resolved: false,
  comments: [{ id: "c_1", author: "Ada", createdAt: "2026-12-03T13:00:00.000Z", body: "why?" }],
};

const edge = (line: number, text: string, offset: number): SelectionEdge => ({ line, endLine: line, text, offset });

/** The selection from the word `from` to the end of the word `to` of the element on `line`. */
function words(line: number, text: string, from: string, to = from): CommentSelection {
  return {
    kind: "range",
    start: edge(line, text, text.indexOf(from)),
    end: edge(line, text, text.indexOf(to) + to.length),
  };
}

const block = (line: number, endLine = line): CommentSelection => ({ kind: "block", line, endLine });

async function create(source: string, selection: CommentSelection) {
  const placed = await planNewThread(source, selection, THREAD);
  assert.ok("edits" in placed && placed.rendered, `${source}: ${"refused" in placed ? placed.refused : "no render"}`);
  return { edits: placed.edits, rendered: placed.rendered, update: classifyCreate({ before: source, edits: placed.edits, rendered: placed.rendered }) };
}

function pair(update: ReturnType<typeof classifyCreate>): readonly MarkerAddition[] {
  assert.ok(update && isThreadChangeUpdate(update), JSON.stringify(update));
  assert.equal(update.add.length, 2);
  assert.equal(update.remove.length, 0);
  return update.add;
}

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-257#S2
test("words of a paragraph: two inline markers, named by the element and the offsets in its text", async () => {
  const source = "# Title\n\nSome words to comment on here.\n\nTail.\n";
  const { update } = await create(source, words(3, "Some words to comment on here.", "words to"));
  const [one, two] = pair(update);
  assert.deepEqual([one!.id, one!.side, one!.tag, one!.gap], ["t_x", "start", "span", false]);
  assert.deepEqual([two!.id, two!.side, two!.tag, two!.gap], ["t_x", "end", "span", false]);
  assert.deepEqual(one, { ...one, place: "text", line: 3, ordinal: 0, offset: 5, parent: "p", near: { before: "Some ", after: "words to com" } });
  assert.equal((two as { offset: number }).offset, 13);
  assert.ok(update!.lineMap.length > 0, "the lines after the thread block moved");
  assert.equal(update!.lineMap[0]!.from, 4);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-257#S2
test("words of a heading are named by the heading", async () => {
  const { update } = await create("# A heading here\n\nTail.\n", words(1, "A heading here", "heading"));
  const [one] = pair(update);
  assert.equal((one as { parent: string }).parent, "h1");
  assert.equal(one!.line, 1);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-257#S2
test("whole blocks: two block markers beside the blocks, each with the line break the renderer writes", async () => {
  const { update } = await create("# Title\n\nFirst.\n\nSecond.\n\nTail.\n", block(3));
  const [one, two] = pair(update);
  assert.deepEqual([one!.tag, one!.gap, one!.place], ["div", true, "before"]);
  assert.deepEqual([two!.tag, two!.gap, two!.place], ["div", true, "before"]);
  assert.equal(one!.line, 4, "the first block, at its line once the start marker line moved it");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-257#S2
test("the last block of the page: the end marker follows it, with the line break before it", async () => {
  const { update } = await create("# Title\n\nFirst.\n\nLast.\n", block(5));
  const [, two] = pair(update);
  assert.deepEqual([two!.tag, two!.gap, two!.place], ["div", false, "last"]);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-257#S2
test("a thread on a whole list or on a raw HTML table is not thread-only: its page changes in more than the markers", async () => {
  const list = await create("# Title\n\n- one\n- two\n\nTail.\n", block(3, 4));
  assert.equal(list.update, undefined);
  const table = await create("# Title\n\n<table><tr><td>x</td></tr></table>\n\nTail.\n", block(3));
  assert.equal(table.update, undefined);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-257#S2
test("a page that differs from the one shown by anything but the markers and the lines is not thread-only", async () => {
  const source = "# Title\n\nSome words to comment on here.\n\nTail.\n";
  const { edits, rendered } = await create(source, words(3, "Some words to comment on here.", "words to"));
  const input = (change: (page: PlacedRender) => PlacedRender) => classifyCreate({ before: source, edits, rendered: change(rendered) });
  assert.ok(input((page) => page), "the page as rendered is thread-only");
  // Whitespace between tags.
  assert.equal(input((page) => ({ ...page, before: page.before.replace("</h1>\n<p", "</h1>\n\n<p") })), undefined);
  assert.equal(input((page) => ({ ...page, after: page.after.replace("</h1>\n<p", "</h1> <p") })), undefined);
  // Text.
  assert.equal(input((page) => ({ ...page, after: page.after.replace("Tail.", "Tail!") })), undefined);
  // A line attribute the renumbering does not know.
  const odd = (html: string): string => html.replace("<p ", '<p data-first-line="3" ');
  assert.equal(input((page) => ({ ...page, before: odd(page.before), after: odd(page.after) })), undefined);
  // A marker that is not both of the thread, or of another thread.
  assert.equal(input((page) => ({ ...page, id: "t_y" })), undefined);
  assert.equal(input((page) => ({ ...page, after: page.after.replace(/<span hidden data-okf-comment-end="t_x"><\/span>/u, "") })), undefined);
  // An edit that is not an insertion.
  assert.equal(classifyCreate({ before: source, edits: [{ start: 0, end: 1, text: "x" }], rendered }), undefined);
  assert.equal(classifyCreate({ before: source, edits: [], rendered }), undefined);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-257#S2
test("the scan names a place only in markup it reads with certainty", () => {
  const page = '<p data-line="1" data-end-line="1">ab<b>cd</b></p>\n<p data-line="3" data-end-line="3">ef</p>';
  assert.deepEqual(placePoints(page, [{ at: page.indexOf("ab") + 1, block: false }]), [
    { place: "text", line: 1, ordinal: 0, offset: 1, lean: "next", parent: "p", near: { before: "a", after: "bcd" } },
  ]);
  // Between the two blocks: before the second.
  assert.deepEqual(placePoints(page, [{ at: page.indexOf("\n") + 1, block: true }]), [{ place: "before", line: 3, ordinal: 0 }]);
  // An unbalanced tag, a lone `<`, a closing tag of nothing, a point between inline tags that touches no text.
  assert.equal(placePoints('<p data-line="1">ab', [{ at: 3, block: false }]), undefined);
  assert.equal(placePoints('<p data-line="1">a < b</p>', [{ at: 4, block: false }]), undefined);
  assert.equal(placePoints('</p><p data-line="1">ab</p>', [{ at: 8, block: false }]), undefined);
  assert.equal(placePoints('<p data-line="1"><b></b><i></i></p>', [{ at: 21, block: false }]), undefined);
  // An inline point outside every element with a line.
  assert.equal(placePoints("<p>ab</p>", [{ at: 4, block: false }]), undefined);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-257#S2
test("an update with a marker addition of a shape the host does not build is not valid", async () => {
  const { update } = await create("# Title\n\nSome words to comment on here.\n\nTail.\n", words(3, "Some words to comment on here.", "words to"));
  assert.ok(update && isThreadChangeUpdate(update));
  const [one] = update.add;
  for (const bad of [
    { ...one, place: "sideways" }, { ...one, line: 0 }, { ...one, ordinal: -1 }, { ...one, tag: "p" }, { ...one, gap: "yes" },
    { ...one, offset: -1 }, { ...one, lean: "both" }, { ...one, parent: "P>" }, { ...one, near: { before: "x".repeat(13), after: "" } },
    { ...one, id: "bad id" },
  ]) {
    assert.equal(isThreadChangeUpdate({ ...update, add: [bad] }), false, JSON.stringify(bad));
  }
  assert.equal(isThreadChangeUpdate({ ...update, lineMap: [{ from: 4, delta: 1, sticky: "yes" }] }), false);
  assert.equal(isThreadChangeUpdate({ ...update, lineMap: [{ from: 4, delta: 1, sticky: true }] }), true);
  assert.equal(isThreadChangeUpdate({ ...update, add: [{ ...one, place: "last", line: 3, ordinal: 0 }] }), true);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-257#S2
test("the check of a second thread on the text a first one wrote renders the document once, and keeps every check", async (t) => {
  // A text no other test renders, so that no page of it is held yet.
  const source = "# Held pages\n\nOne paragraph of words.\n\nAnother paragraph of words.\n";
  const render = t.mock.method(renderer, "renderMyst");
  const first = await planNewThread(source, block(3), THREAD);
  assert.ok("edits" in first && first.rendered);
  assert.equal(render.mock.callCount(), 2, "a text nobody rendered: the page before and the page after");
  const written = applyTextEdits(source, first.edits);
  const second = await planNewThread(written, block(11 + 2), { ...THREAD, id: "t_two" });
  assert.ok("edits" in second && second.rendered, "refused" in second ? second.refused : "");
  assert.equal(render.mock.callCount(), 3, "the page of the written text is the page before: only the page after is rendered");
  assert.equal(second.rendered.before, first.rendered.after);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-257#S2
test("a code block with line numbers above the thread does not make the new thread a full render: its numbers are not source lines", async () => {
  const source = "```{code-block} python\n:linenos:\n\nx = 1\ny = 2\n```\n\nSome words to comment on here.\n\nTail.\n";
  const { update } = await create(source, words(8, "Some words to comment on here.", "words to"));
  pair(update);
});
