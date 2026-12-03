import * as assert from "node:assert/strict";
import { test } from "node:test";

import MarkdownIt from "markdown-it";

import type { CommentThread } from "../../../src/core/comments/commentModel";
import type { CommentSelection, SelectionEdge } from "../../../src/core/comments/inFileFormat";
import { planJsonMove } from "../../../src/core/comments/inFileMove";
import { CANNOT_PLACE_COMMENT, planNewThread, type NewThread } from "../../../src/core/comments/inFilePlacement";
import { readThreadSource } from "../../../src/core/comments/inFileSource";
import { applyTextEdits, type TextEdit } from "../../../src/core/edits/textEdit";
import { renderMyst } from "../../../src/core/render/mystRenderer";
import { parseHtml, textContent } from "../render/dom";

const S = "<!-- COMMENT:t_1:start -->";
const E = "<!-- COMMENT:t_1:end -->";
const THREAD: NewThread = {
  id: "t_1",
  resolved: false,
  comments: [{ id: "c_1", author: "Ada", createdAt: "2026-12-03T13:00:00.000Z", body: "why?" }],
};

/** One end of a selection: the element on `line`..`endLine` whose rendered text is `text`. */
const edge = (line: number, text: string, offset: number, endLine = line): SelectionEdge => ({ line, endLine, text, offset });

/** The selection from the word `from` to the end of the word `to` of one rendered element. */
function words(line: number, text: string, from: string, to = from, endLine = line): CommentSelection {
  assert.ok(text.includes(from) && text.includes(to), text);
  return {
    kind: "range",
    start: edge(line, text, text.indexOf(from), endLine),
    end: edge(line, text, text.indexOf(to) + to.length, endLine),
  };
}

async function place(source: string, selection: CommentSelection): Promise<string> {
  const placed = await planNewThread(source, selection, THREAD);
  assert.ok("edits" in placed, `${source}: ${"refused" in placed ? placed.refused : ""}`);
  return applyTextEdits(source, placed.edits);
}

/** The Studio page without the marker elements, the source line numbers and the space between tags. */
async function studio(source: string): Promise<string> {
  const { html } = await renderMyst(source);
  return html
    .replace(/<(span|div)\b[^>]*\bdata-okf-comment-(?:start|end)="[^"]*"[^>]*><\/\1>/gu, "")
    .replace(/\sdata-(?:[a-z]+-)*line="[^"]*"/gu, "")
    .replace(/>\s+</gu, "><")
    .replace(/\n{2,}/gu, "\n")
    .trim();
}

/** What a plain CommonMark renderer with HTML on shows. */
const visible = (source: string): string =>
  textContent(parseHtml(new MarkdownIt("commonmark", { html: true }).render(source))).replace(/\s+/gu, " ").trim();

async function assertUnchanged(before: string, after: string): Promise<void> {
  assert.equal(await studio(after), await studio(before), `Studio page of ${JSON.stringify(after)}`);
  assert.equal(visible(after), visible(before), `CommonMark text of ${JSON.stringify(after)}`);
  assert.doesNotMatch(visible(after), /COMMENT:/u);
  const { threads } = await readThreadSource(after);
  const made = threads.filter((thread) => thread.comments.length > 0);
  assert.ok(made.length > 0, after);
  assert.deepEqual(made.map((thread) => thread.reason), made.map(() => undefined), after);
}

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-226#S1
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-226#S4
test("inline markers surround a passage and the rendered page does not change", async () => {
  const rows: Array<[string, CommentSelection, string]> = [
    ["Alpha beta gamma delta.\n", words(1, "Alpha beta gamma delta.", "beta", "gamma"), `Alpha ${S}beta gamma${E} delta.`],
    ["First line\nsecond line here.\n", words(1, "First line\nsecond line here.", "second", "line here", 2),
      `First line${S}\nsecond line here${E}.`],
    ["Alpha *beta gamma* delta.\n", words(1, "Alpha beta gamma delta.", "gamma", "delta"), `*beta ${S}gamma* delta${E}.`],
    ["Say **beta gamma** here.\n", words(1, "Say beta gamma here.", "ay", "beta"), `S${S}ay **beta${E} gamma**`],
    ["See [the guide](https://example.com/x) now.\n", words(1, "See the guide now.", "guide"), `[the ${S}guide${E}](`],
    ["[TOC]\n\n## The release plan\n\nText.\n", words(3, "The release plan", "release"), `## The ${S}release${E} plan`],
    ["- one item\n- two item here\n", words(2, "two item here", "item here"), `- two ${S}item here${E}`],
    ["> quoted words stay\n", words(1, "quoted words stay", "words"), `> quoted ${S}words${E} stay`],
    [":::{note}\nA noted sentence here.\n:::\n", words(2, "A noted sentence here.", "noted"), `A ${S}noted${E} sentence`],
  ];
  for (const [source, selection, expected] of rows) {
    const after = await place(source, selection);
    assert.ok(after.includes(expected), `${JSON.stringify(after)} holds ${JSON.stringify(expected)}`);
    await assertUnchanged(source, after);
  }
  // The start of a paragraph takes no inline marker: the paragraph still renders as one.
  const first = await place("Alpha beta gamma.\n", words(1, "Alpha beta gamma.", "Alpha"));
  assert.ok(first.includes(S) && first.includes(E), first);
  assert.match(await studio(first), /<p\b[^>]*>Alpha beta gamma\.<\/p>/u);
  await assertUnchanged("Alpha beta gamma.\n", first);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-226#S2
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-226#S4
test("an end that takes no inline marker widens to its whole block", async () => {
  const table = "| a | b |\n| - | - |\n| cell | other |\n";
  const rows: Array<[string, CommentSelection, string]> = [
    [`Intro.\n\n${table}\nOutro.\n`, words(5, "cell", "cell"), table],
    ["Intro.\n\n```js\nconst x = 1;\n```\n", words(4, "const x = 1;", "x"), "```js\nconst x = 1;\n```"],
    ["Intro.\n\n$$\nx = 1\n$$\n", { kind: "block", line: 3, endLine: 5 }, "$$\nx = 1\n$$"],
    ["Run `make all` now please.\n", words(1, "Run make all now please.", "all"), "Run `make all` now please."],
    ["Role {abbr}`HTML (markup)` end.\n", words(1, "Role HTML end.", "HTML"), "{abbr}`HTML (markup)`"],
  ];
  for (const [source, selection, whole] of rows) {
    const after = await place(source, selection);
    assert.ok(after.includes(whole), `${JSON.stringify(after)} keeps ${JSON.stringify(whole)} whole`);
    assert.ok(after.includes(S) && after.includes(E), after);
    await assertUnchanged(source, after);
  }
  const withFrontmatter = "---\ntitle: A plan\n---\n\nBody text here.\n";
  const after = await place(withFrontmatter, words(5, "Body text here.", "text"));
  assert.ok(after.startsWith("---\ntitle: A plan\n---\n\nBody "), after);
  await assertUnchanged(withFrontmatter, after);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-226#S3
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-226#S4
test("a passage over several blocks puts its thread block below the last one and the thread blocks there", async () => {
  const older = "<!-- COMMENT:t_0:thread\n-->";
  const source = `First paragraph here.\n\n- item one\n- item two\n\n${older}\n\nAfter.\n`;
  const after = await place(source, {
    kind: "range",
    start: edge(1, "First paragraph here.", 6),
    end: edge(4, "item two", "item two".length),
  });
  assert.ok(after.includes(`First ${S}paragraph here.`), after);
  assert.ok(after.includes(`- item two${E}\n`), after);
  assert.ok(after.includes(`${older}\n\n<!-- COMMENT:t_1:thread\n`), "after the thread block already there");
  assert.match(after, /\n-->\n\nAfter\.\n$/u);
  await assertUnchanged(source, after);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-226#S3
test("a new thread block stays outside the passage of an earlier thread of the same block", async () => {
  const older = "<!-- COMMENT:t_0:thread\n-->";
  const source = `<!-- COMMENT:t_0:start -->\nOnly paragraph.\n<!-- COMMENT:t_0:end -->\n\n${older}\n\nAfter.\n`;
  const after = await place(source, { kind: "block", line: 2, endLine: 2 });
  assert.ok(after.includes(`${S}\nOnly paragraph.\n${E}\n<!-- COMMENT:t_0:end -->\n\n${older}\n\n<!-- COMMENT:t_1:thread\n`), after);
  assert.match(after, /\n-->\n\nAfter\.\n$/u);
  await assertUnchanged(source, after);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-226#S5
test("a passage with no placement is refused and a block selection ignores its blank lines", async () => {
  const refused = { refused: CANNOT_PLACE_COMMENT };
  const outcome = async (source: string, line: number, endLine: number) => {
    const placed = await planNewThread(source, { kind: "block", line, endLine }, THREAD);
    return "refused" in placed ? { refused: placed.refused } : placed;
  };
  assert.deepEqual(await outcome("Text.\n\n\n\nMore.\n", 2, 3), refused);
  assert.deepEqual(await outcome("Text.\n\n```\nunclosed\n", 3, 4), refused);

  const after = await place("Para.\n\n\nNext.\n", { kind: "block", line: 1, endLine: 3 });
  assert.ok(after.indexOf(E) < after.indexOf("<!-- COMMENT:t_1:thread"), after);
  assert.ok(after.indexOf("<!-- COMMENT:t_1:thread") < after.indexOf("Next."), after);
  await assertUnchanged("Para.\n\n\nNext.\n", after);
});

const jsonThread = (quote: string, line = 3, extra: Partial<CommentThread> = {}): CommentThread => ({
  id: "t_old",
  anchor: { line, endLine: line, quote, prefix: "", suffix: "" },
  resolved: false,
  createdAt: "2026-11-01T10:00:00+02:00",
  comments: [{ id: "c_old", author: "Ada", createdAt: "2026-11-01T10:00:00+02:00", body: "from the file" }],
  ...extra,
});

async function move(source: string, thread: CommentThread): Promise<string> {
  const plan = await planJsonMove(source, thread);
  assert.ok("edits" in plan, "refused" in plan ? plan.refused : "");
  return applyTextEdits(source, (plan as { edits: TextEdit[] }).edits);
}

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-229#S4
test("a moved thread goes around its quote, to the end when not found, with usable IDs and UTC dates", async () => {
  const source = "# Title\n\nThe *quick* brown fox.\n";
  const placed = await move(source, jsonThread("quick brown"));
  assert.ok(placed.includes("<!-- COMMENT:t_old:start -->quick* brown<!-- COMMENT:t_old:end -->"), placed);
  const [thread] = (await readThreadSource(placed)).threads;
  assert.deepEqual(
    [thread!.id, thread!.reason, thread!.comments[0]!.createdAt],
    ["t_old", undefined, "2026-11-01T08:00:00.000Z"],
  );
  await assertUnchanged(source, placed);

  // A quote found twice in a way that cannot be told apart: the markers surround the whole block.
  const twice = await move("# Title\n\nSame words, same words.\n", jsonThread("words"));
  assert.ok(twice.includes("Same words, same words."), twice);
  await assertUnchanged("# Title\n\nSame words, same words.\n", twice);

  const orphan = await move(source, jsonThread("not in the document"));
  assert.ok(orphan.startsWith(source), orphan);
  assert.equal((await readThreadSource(orphan)).threads[0]!.reason, "both markers are missing");

  // The document already uses the ID, and an ID outside the form: both take a new one.
  const used = await move(placed, jsonThread("fox"));
  const ids = (await readThreadSource(used)).threads.map((found) => found.id);
  assert.equal(ids.length, 2);
  assert.equal(new Set(ids).size, 2, ids.join());
  const odd = await move(source, jsonThread("fox", 3, { id: "bad id." }));
  assert.match((await readThreadSource(odd)).threads[0]!.id, /^t_[A-Za-z0-9]+$/u);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-229#S6
test("a move into a document that would swallow the thread is refused", async () => {
  assert.deepEqual(await planJsonMove("Text.\n\n```\nunclosed\n", jsonThread("not found anywhere", 1)), {
    refused: CANNOT_PLACE_COMMENT,
  });
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-226#S4
test("a tab set or a radio group below the passage does not refuse the comment", async () => {
  // Their ids hold their source line, which the thread moves down.
  for (const below of ["::::{tab-set}\n:::{tab-item} One\nBody.\n:::\n::::\n", "- ( ) a\n- (x) b\n"]) {
    const source = `Alpha beta gamma.\n\n${below}`;
    const written = await place(source, words(1, "Alpha beta gamma.", "beta"));
    assert.ok(written.startsWith(`Alpha ${S}beta${E} gamma.\n`), written);
    assert.equal((await readThreadSource(written)).threads[0]!.reason, undefined);
  }
});
