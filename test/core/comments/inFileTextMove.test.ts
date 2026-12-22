import * as assert from "node:assert/strict";
import { test } from "node:test";

import type { CommentSelection } from "../../../src/core/comments/inFileFormat";
import { CANNOT_PLACE_COMMENT, planNewThread, renderedPage, type NewThread } from "../../../src/core/comments/inFilePlacement";
import { readThreadSource } from "../../../src/core/comments/inFileSource";
import { planTextMove } from "../../../src/core/comments/inFileTextMove";
import { classifyMove } from "../../../src/core/comments/threadMoveChange";
import { applyTextEdits } from "../../../src/core/edits/textEdit";

const THREAD: NewThread = {
  id: "t_1",
  resolved: false,
  comments: [{ id: "c_1", author: "Ada", createdAt: "2026-12-03T13:00:00.000Z", body: "why?" }],
};
const STALE = "stale";

/** The selection from the word `from` to the end of the word `to` of the rendered line `text`. */
function words(line: number, text: string, from: string, to = from, endLine = line): Extract<CommentSelection, { kind: "range" }> {
  const edge = (offset: number) => ({ line, endLine, text, offset });
  return { kind: "range", start: edge(text.indexOf(from)), end: edge(text.indexOf(to) + to.length) };
}

/** The document with a thread on the passage `selection` of `source`. */
async function written(source: string, selection: CommentSelection): Promise<string> {
  const placed = await planNewThread(source, selection, THREAD);
  assert.ok("edits" in placed, "refused" in placed ? placed.refused : "");
  return applyTextEdits(source, placed.edits);
}

async function move(text: string, selection: Extract<CommentSelection, { kind: "range" }>, label = "") {
  const thread = (await readThreadSource(text)).threads[0]!;
  assert.equal(thread.retarget, "text", `${label}: ${text}`);
  return { thread, planned: await planTextMove(text, thread, selection, undefined, STALE) };
}

/** @tests_req SwRS-MDOKFSTUDIO-REVIEW-083#S1 */
test("moving the edges inside a paragraph writes the two markers at the new places and leaves the block", async () => {
  const line = "Alpha beta gamma delta epsilon.";
  const text = await written(`${line}\n`, words(1, line, "beta", "gamma"));
  const { planned } = await move(text, words(1, line, "gamma", "epsilon"));
  assert.ok("edits" in planned);
  const after = applyTextEdits(text, planned.edits);
  assert.match(after, /Alpha beta <!-- COMMENT:t_1:start -->gamma delta epsilon<!-- COMMENT:t_1:end -->\./u);
  assert.equal(after.split("COMMENT:t_1:thread").length, text.split("COMMENT:t_1:thread").length);
  assert.ok(planned.rendered);
});

/** @tests_req SwRS-MDOKFSTUDIO-REVIEW-083#S2 */
test("moving to the passage the thread holds writes nothing", async () => {
  const line = "Alpha beta gamma delta epsilon.";
  const text = await written(`${line}\n`, words(1, line, "beta", "gamma"));
  const { planned } = await move(text, words(1, line, "beta", "gamma"));
  assert.deepEqual(planned, { edits: [] });
});

/** @tests_req SwRS-MDOKFSTUDIO-REVIEW-083#S2 */
test("a whole paragraph after a table inside a quote is placed by the catalogue and the source is the new comment's", async () => {
  // The paragraph follows a table inside a quote: its first character has no inline place, the
  // catalogue writes the start marker alone on the line above (it was refused before CR-653).
  const line = "Alpha beta gamma delta.";
  const before = "> | a | b |\n> | - | - |\n> | 1 | 2 |\n>\n";
  const source = `${before}> ${line}\n`;
  const text = await written(source, { kind: "range", start: { line: 5, endLine: 5, text: line, offset: 6 }, end: { line: 5, endLine: 5, text: line, offset: 10 } });
  const thread = (await readThreadSource(text)).threads[0]!;
  const whole = { kind: "range" as const, start: edgeOn(5, line, 0), end: edgeOn(5, line, line.length) };
  const planned = await planTextMove(text, thread, whole, undefined, STALE);
  const fresh = await written(source, whole);
  await assertPlacedByCatalogue(text, fresh, planned);
  assert.equal(thread.retarget, "text");
});

/** @tests_req SwRS-MDOKFSTUDIO-REVIEW-083#S1 */
test("a move shows without a render when only the marker elements move", async () => {
  const line = "Alpha beta gamma delta epsilon.";
  const text = await written(`${line}\n`, words(1, line, "beta", "gamma"));
  const { planned } = await move(text, words(1, line, "gamma", "epsilon"));
  assert.ok("edits" in planned && planned.rendered);
  const update = classifyMove({ before: text, edits: planned.edits, rendered: planned.rendered });
  assert.ok(update);
  assert.equal(update.remove.length, 2);
  assert.equal(update.add.length, 2);
});

const edgeOn = (line: number, text: string, offset: number) => ({ line, endLine: line, text, offset });

/** @tests_req SwRS-MDOKFSTUDIO-REVIEW-083#S1 */
test("markers on lines of their own around a paragraph move to inside the paragraph", async () => {
  const line = "Alpha beta gamma delta.";
  const source = await written(`${line}\n`, words(1, line, "Alpha", "delta."));
  assert.match(source, /^<!-- COMMENT:t_1:start -->\nAlpha beta gamma delta\.<!-- COMMENT:t_1:end -->\n/u);
  const found = (await readThreadSource(source)).threads[0]!;
  assert.equal(found.retarget, "text");
  const selection = { kind: "range" as const, start: edgeOn(2, line, 6), end: edgeOn(2, line, 16) };
  const planned = await planTextMove(source, found, selection, undefined, STALE);
  assert.ok("edits" in planned, "refused" in planned ? planned.refused : "");
  const after = applyTextEdits(source, planned.edits);
  assert.match(after, /^Alpha <!-- COMMENT:t_1:start -->beta gamma<!-- COMMENT:t_1:end --> delta\.\n/u);
  assert.equal((await readThreadSource(after)).threads[0]!.retarget, "text");
  assert.ok(planned.rendered);
  const update = classifyMove({ before: source, edits: planned.edits, rendered: planned.rendered });
  assert.ok(update, "the page can show the move without a render");
  assert.deepEqual(update.remove.map((one) => one.side).sort(), ["end", "start"]);
});

/** @tests_req SwRS-MDOKFSTUDIO-REVIEW-083#S2 */
test("a passage in another block of the text is refused and the document is not changed", async () => {
  const first = "Alpha beta gamma.";
  const second = "Delta epsilon zeta.";
  const text = await written(`${first}\n\n${second}\n`, words(1, first, "beta", "gamma"));
  const thread = (await readThreadSource(text)).threads[0]!;
  const line = text.split("\n").indexOf(second) + 1;
  const selection = { kind: "range" as const, start: edgeOn(line, second, 6), end: edgeOn(line, second, 13) };
  const planned = await planTextMove(text, thread, selection, undefined, STALE);
  assert.deepEqual(planned, { refused: CANNOT_PLACE_COMMENT });
});

/** @tests_req SwRS-MDOKFSTUDIO-REVIEW-083#S2 */
test("a thread on a code block or with a target is not a text thread", async () => {
  const text = await written("Alpha beta gamma.\n", words(1, "Alpha beta gamma.", "beta"));
  const thread = (await readThreadSource(text)).threads[0]!;
  assert.equal(thread.retarget, "text");
  const withTarget = await readThreadSource(text.replace("<comment", "<target kind=\"code\" block=\"1\" from=\"0\" to=\"1\"/>\n  <comment"));
  assert.notEqual(withTarget.threads[0]?.retarget, "text");
});

/** The document `before` and the paragraph `line`, with a thread on `word` of it, then its start dragged to the first character. */
async function startOnFirstCharacter(before: string, line: string, word: string, prefix = "") {
  const lines = `${before}${prefix}${line}\n`.split("\n");
  const number = lines.indexOf(`${prefix}${line}`) + 1;
  const text = await written(`${before}${prefix}${line}\n`, {
    kind: "range",
    start: { line: number, endLine: number, text: line, offset: line.indexOf(word) },
    end: { line: number, endLine: number, text: line, offset: line.indexOf(word) + word.length },
  });
  const thread = (await readThreadSource(text)).threads[0]!;
  assert.equal(thread.retarget, "text");
  const selection = {
    kind: "range" as const,
    start: { line: number, endLine: number, text: line, offset: 0 },
    end: { line: number, endLine: number, text: line, offset: line.indexOf(word) + word.length },
  };
  // The same passage written as a new comment: the catalogue's own place for it.
  const fresh = await written(`${before}${prefix}${line}\n`, selection);
  return { text, fresh, planned: await planTextMove(text, thread, selection, undefined, STALE) };
}

/** The move was accepted, wrote what a new comment on the same words writes, and an undo gives the former source. */
async function assertPlacedByCatalogue(text: string, fresh: string, planned: Awaited<ReturnType<typeof planTextMove>>): Promise<void> {
  assert.ok("edits" in planned, "refused" in planned ? planned.refused : "");
  const after = applyTextEdits(text, planned.edits);
  assert.equal(after, fresh);
  assert.equal((await readThreadSource(after)).threads[0]!.retarget, "text");
  assert.equal(applyTextEdits(after, inverseOf(text, planned.edits)), text);
}

/** The edits that give `before` back after `edits` (one undo step). */
function inverseOf(before: string, edits: ReadonlyArray<{ start: number; end: number; text: string }>) {
  let shift = 0;
  return [...edits].sort((left, right) => left.start - right.start).map((edit) => {
    const start = edit.start + shift;
    shift += edit.text.length - (edit.end - edit.start);
    return { start, end: start + edit.text.length, text: before.slice(edit.start, edit.end) };
  });
}

/** @tests_req SwRS-MDOKFSTUDIO-REVIEW-083#S2 */
test("a start dropped on the first character of a paragraph after a table inside a quote is placed by the catalogue", async () => {
  // Refused before CR-653 (no inline place after the table); the catalogue now writes the marker alone on the line above.
  const { text, fresh, planned } = await startOnFirstCharacter("> | a | b |\n> | - | - |\n> | 1 | 2 |\n>\n", "Alpha beta gamma.", "beta", "> ");
  await assertPlacedByCatalogue(text, fresh, planned);
  assert.match(fresh, /> <!-- COMMENT:t_1:start -->\n> Alpha beta/u);
});

/** @tests_req SwRS-MDOKFSTUDIO-REVIEW-083#S2 */
test("a start dropped on the first character of a paragraph after a raw HTML block inside a quote is placed by the catalogue", async () => {
  const { text, fresh, planned } = await startOnFirstCharacter("> <div>raw</div>\n>\n", "Alpha beta gamma.", "beta", "> ");
  await assertPlacedByCatalogue(text, fresh, planned);
});

/** @tests_req SwRS-MDOKFSTUDIO-REVIEW-083#S2 */
test("a start dropped on the first character of a list item after a rule is placed by the catalogue", async () => {
  const { text, fresh, planned } = await startOnFirstCharacter("- a\n- ***\n", "Alpha beta gamma.", "beta", "- ");
  await assertPlacedByCatalogue(text, fresh, planned);
});

/** @tests_req SwRS-MDOKFSTUDIO-REVIEW-083#S1 */
test("markers on lines of their own around a heading are a text thread and move into its text", async () => {
  const text = "<!-- COMMENT:t_1:start -->\n## Alpha beta gamma\n<!-- COMMENT:t_1:end -->\n\n<!-- COMMENT:t_1:thread\n"
    + "<comment id=\"c_1\" name=\"Ada\" date=\"2026-12-03T13:00:00.000Z\">\nwhy?\n</comment>\n-->\n";
  const heading = "Alpha beta gamma";
  const { planned } = await move(text, words(2, heading, "beta", "gamma"));
  assert.ok("edits" in planned, "refused" in planned ? planned.refused : "");
  assert.match(applyTextEdits(text, planned.edits), /^## Alpha <!-- COMMENT:t_1:start -->beta gamma<!-- COMMENT:t_1:end -->\n/u);
});

/** The page without its marker elements and the source line numbers, as a reader sees it. */
function plain(html: string): string {
  return html
    .replace(/<(span|div)\b[^>]*\bdata-okf-comment-(?:start|end)="[^"]*"[^>]*><\/\1>/gu, "")
    .replace(/\sdata-(?:[a-z]+-)*line="[^"]*"/gu, "")
    .replace(/>\s+</gu, "><")
    .replace(/\n{2,}/gu, "\n")
    .trim();
}

/** The edits that give `before` back from `after` (what one undo step does): one replacement per edit. */
function inverse(before: string, edits: ReadonlyArray<{ start: number; end: number; text: string }>) {
  let shift = 0;
  return [...edits].sort((left, right) => left.start - right.start).map((edit) => {
    const start = edit.start + shift;
    shift += edit.text.length - (edit.end - edit.start);
    return { start, end: start + edit.text.length, text: before.slice(edit.start, edit.end) };
  });
}

interface Place {
  name: string;
  /** The document, without comments. */
  source: string;
  /** The 1-based line of the text block and the text the page shows for it. */
  line: number;
  text: string;
  /** A table: the page posts the lines and the text of the whole table for one of its cells. */
  endLine?: number;
  /** The passages, as [first word, last word] of `text`: the thread starts on the first. */
  first: [string, string];
  moves: Array<[string, string]>;
}

const BLOCK_TEXT = "one two three four five six";
const MOVES: Array<[string, string]> = [["two", "four"], ["four", "four"], ["three", "five"], ["three", "three"]];
const inBlock = (name: string, source: (text: string) => string, line: number, text = BLOCK_TEXT): Place =>
  ({ name, source: source(text), line, text, first: ["three", "four"], moves: MOVES });

const PLACES: Place[] = [
  inBlock("a paragraph", (text) => `Intro.\n\n${text}\n`, 3),
  inBlock("a heading", (text) => `# Title\n\n## ${text}\n`, 3),
  { ...inBlock("a table cell", (text) => `| A | B |\n| - | - |\n| ${text} | z |\n`, 1), endLine: 3 },
  inBlock("a list item", (text) => `- first\n- ${text}\n- last\n`, 2),
  inBlock("a paragraph with inline code", (text) => `Intro.\n\n${text.replace("two three", "`two three`")}\n`, 3),
  inBlock("a paragraph with bold text", (text) => `Intro.\n\n${text.replace("two three", "**two three**")}\n`, 3),
  inBlock("a paragraph with a link", (text) => `Intro.\n\n${text.replace("two three", "[two three](https://example.com/x)")}\n`, 3),
  { name: "a paragraph with an image", source: "Intro.\n\none two ![alt](pic.png) three four five\n", line: 3,
    text: "one two  three four five", first: ["three", "four"], moves: [["two", "four"], ["four", "four"], ["three", "five"], ["three", "three"]] },
];

/** @tests_req SwRS-MDOKFSTUDIO-REVIEW-083#S1 */
test("each edge moves both ways in a paragraph, a heading, a cell and a list item, and in inline code, bold text, a link and around an image", async () => {
  let noChange = 0;
  for (const place of PLACES) {
    const html = await renderedPage(place.source, undefined);
    const plainBefore = plain(html);
    // The text the page shows for a table is that of the whole table.
    const shown = place.endLine === undefined ? place.text
      : /<table\b[\s\S]*?<\/table>/u.exec(html)![0].replace(/<[^>]*>/gu, "");
    const range = (pair: [string, string]) => words(place.line, shown, pair[0], pair[1], place.endLine);
    for (const target of place.moves) {
      // Forward: the thread of the first passage moves to `target`; backward: the other way.
      for (const [from, to] of [[place.first, target], [target, place.first]] as const) {
        const label = `${place.name}: ${from.join("..")} to ${to.join("..")}`;
        const text = await written(place.source, range(from));
        const { thread, planned } = await move(text, range(to), label);
        assert.ok("edits" in planned, `${label}: ${"refused" in planned ? planned.refused : ""}`);
        const after = applyTextEdits(text, planned.edits);
        // The whole source is the one a new thread on that passage writes.
        const expected = await written(place.source, range(to));
        assert.equal(after, expected, label);
        // An edge that lands beside the construct it already stood beside changes nothing.
        if (expected === text) {
          assert.deepEqual(planned.edits, [], label);
          noChange += 1;
          continue;
        }
        // The thread block does not move; both marker elements are on the page and nothing else changed.
        assert.equal(after.split("COMMENT:t_1:thread").length, 2, label);
        assert.equal(after.slice(after.indexOf("<!-- COMMENT:t_1:thread")), text.slice(text.indexOf("<!-- COMMENT:t_1:thread")), label);
        assert.ok(planned.rendered, label);
        for (const side of ["start", "end"]) assert.ok(planned.rendered.after.includes(`data-okf-comment-${side}="t_1"`), `${label}: ${side}`);
        assert.equal(plain(planned.rendered.after), plainBefore, label);
        assert.equal(plain(await renderedPage(after, undefined)), plainBefore, label);
        assert.equal((await readThreadSource(after)).threads[0]!.retarget, "text", label);
        assert.equal(thread.id, "t_1");
        // One undo step gives the former source back exactly.
        assert.equal(applyTextEdits(after, inverse(text, planned.edits)), text, label);
      }
    }
  }
  assert.ok(noChange > 0, "an edge dropped in a construct it stood beside is a move that changes nothing");
});

/** @tests_req SwRS-MDOKFSTUDIO-REVIEW-083#S1 */
test("a start dropped on the first character of the first paragraph moves there and back, the page unchanged", async () => {
  const source = `${BLOCK_TEXT}\n`;
  const plainBefore = plain(await renderedPage(source, undefined));
  const text = await written(source, words(1, BLOCK_TEXT, "three", "four"));
  const { planned } = await move(text, words(1, BLOCK_TEXT, "one", "four"));
  assert.ok("edits" in planned, "refused" in planned ? planned.refused : "");
  const after = applyTextEdits(text, planned.edits);
  assert.equal(after, await written(source, words(1, BLOCK_TEXT, "one", "four")));
  for (const side of ["start", "end"]) assert.ok(planned.rendered!.after.includes(`data-okf-comment-${side}="t_1"`), side);
  assert.equal(plain(planned.rendered!.after), plainBefore);
  assert.equal(applyTextEdits(after, inverse(text, planned.edits)), text);
  const back = await move(after, words(2, BLOCK_TEXT, "three", "four"));
  assert.ok("edits" in back.planned);
  assert.equal(applyTextEdits(after, back.planned.edits), text);
});

/** @tests_req SwRS-MDOKFSTUDIO-REVIEW-083#S1 */
test("another thread in the same block keeps its markers and its block while a thread moves", async () => {
  const second: NewThread = { ...THREAD, id: "t_2", comments: [{ ...THREAD.comments[0]!, id: "c_2", body: "and this?" }] };
  const source = `Intro.\n\n${BLOCK_TEXT}\n`;
  const plainBefore = plain(await renderedPage(source, undefined));
  const first = await written(source, words(3, BLOCK_TEXT, "three", "four"));
  const other = await planNewThread(first, words(3, BLOCK_TEXT, "five", "six"), second);
  assert.ok("edits" in other, "refused" in other ? other.refused : "");
  const text = applyTextEdits(first, other.edits);
  const thread = (await readThreadSource(text)).threads.find((one) => one.id === "t_1")!;
  assert.equal(thread.retarget, "text");
  const planned = await planTextMove(text, thread, words(3, BLOCK_TEXT, "two", "three"), undefined, STALE);
  assert.ok("edits" in planned, "refused" in planned ? planned.refused : "");
  const after = applyTextEdits(text, planned.edits);
  const once = (value: string, id: string, part: string): number => value.split(`COMMENT:${id}:${part}`).length - 1;
  for (const id of ["t_1", "t_2"]) for (const part of ["start", "end", "thread"]) assert.equal(once(after, id, part), 1, `${id} ${part}`);
  // Without the two markers of the moved thread, the document is what it was: the other thread is untouched.
  const bare = (value: string): string => value.replace(/<!-- COMMENT:t_1:(?:start|end) -->\n?/gu, "");
  assert.equal(bare(after), bare(text));
  assert.match(after, /<!-- COMMENT:t_2:start -->five six<!-- COMMENT:t_2:end -->/u);
  assert.equal(after.slice(after.indexOf("<!-- COMMENT:t_1:thread")), text.slice(text.indexOf("<!-- COMMENT:t_1:thread")));
  assert.match(after, /one <!-- COMMENT:t_1:start -->two three<!-- COMMENT:t_1:end --> four/u);
  assert.ok(planned.rendered);
  for (const id of ["t_1", "t_2"]) for (const side of ["start", "end"]) assert.ok(planned.rendered.after.includes(`data-okf-comment-${side}="${id}"`), `${id} ${side}`);
  assert.equal(plain(planned.rendered.after), plainBefore);
  assert.equal(applyTextEdits(after, inverse(text, planned.edits)), text);
});

/** @tests_req SwRS-MDOKFSTUDIO-REVIEW-083#S2 */
test("a paragraph after a raw HTML block or a rule at the top of the document has a valid first character in the real renderer", async () => {
  // The spec's examples are refused only inside a quote or a list item (the tests above); at the top level the
  // renderer holds a start marker before the paragraph, so the move is done and the page does not change.
  for (const before of ["<div>raw</div>\n\n", "***\n\n"]) {
    const { text, planned } = await startOnFirstCharacter(before, "Alpha beta gamma.", "beta");
    assert.ok("edits" in planned, `${JSON.stringify(before)}: ${"refused" in planned ? planned.refused : ""}`);
    const after = applyTextEdits(text, planned.edits);
    assert.equal((await readThreadSource(after)).threads[0]!.retarget, "text", JSON.stringify(before));
    assert.ok(planned.rendered?.after.includes('data-okf-comment-start="t_1"'), JSON.stringify(before));
    assert.equal(plain(planned.rendered!.after), plain(await renderedPage(`${before}Alpha beta gamma.\n`, undefined)));
  }
});
