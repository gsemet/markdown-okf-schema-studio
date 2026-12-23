import * as assert from "node:assert/strict";
import { test } from "node:test";

import { threadTag } from "../../../src/core/comments/inFileFormat";
import { findThreadComments } from "../../../src/core/comments/inFileThreads";
import { type BlankRun, blankRunAround, blankRuns, quoteBlankRuns, shownBlankLines } from "../../../src/core/mapping/blankRuns";
import { isCommonMarkBlank } from "../../../src/core/mapping/blockRange";
import { seededTexts, within } from "../../shared/hostileInputs";

// @tests_req SwRS-MDOKFSTUDIO-EDIT-049#S2
test("a CommonMark blank line holds only spaces and tabs", () => {
  assert.equal(isCommonMarkBlank(""), true);
  assert.equal(isCommonMarkBlank("  \t "), true);
  assert.equal(isCommonMarkBlank(" "), false, "a no-break space renders as a paragraph");
  assert.equal(isCommonMarkBlank(" x "), false);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-049#S2
test("one blank line between two blocks is the separator, two or more are a run", () => {
  assert.deepEqual(blankRuns("a\n\nb\n"), []);
  assert.deepEqual(blankRuns("a\n\n\nb\n"), [{ line: 2, endLine: 3 }]);
  assert.deepEqual(blankRuns("a\n\n\n\n\nb\n\n\nc"), [{ line: 2, endLine: 5 }, { line: 7, endLine: 8 }]);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-049#S2
// @tests_req SwRS-MDOKFSTUDIO-EDIT-049#S5
test("runs at the start and at the end of the body count, the empty line after the final break does not", () => {
  assert.deepEqual(blankRuns("\n\na\n"), [{ line: 1, endLine: 2 }]);
  assert.deepEqual(blankRuns("a\n\n\n"), [{ line: 2, endLine: 3 }]);
  // A single blank line at the end of the body is shown (it has no block below to separate): a run of one line.
  assert.deepEqual(blankRuns("a\n\n"), [{ line: 2, endLine: 2 }]);
  assert.deepEqual(blankRuns("\n"), [{ line: 1, endLine: 1 }]);
  assert.deepEqual(blankRuns("a\n\n  "), [{ line: 2, endLine: 3 }]);
  assert.deepEqual(blankRuns("\n\n\n"), [{ line: 1, endLine: 3 }]);
  assert.deepEqual(blankRuns(""), []);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-049#S1
// @tests_req SwRS-MDOKFSTUDIO-EDIT-049#S2
test("spaces and tabs are blank, a no-break space is not", () => {
  assert.deepEqual(blankRuns("a\n \n\t\nb"), [{ line: 2, endLine: 3 }]);
  assert.deepEqual(blankRuns("a\n \n\nb"), []);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-049#S2
// @tests_req SwRS-MDOKFSTUDIO-EDIT-049#S5
test("CR LF and lone CR line endings give the same runs", () => {
  assert.deepEqual(blankRuns("a\r\n\r\n\r\nb\r\n"), [{ line: 2, endLine: 3 }]);
  assert.deepEqual(blankRuns("a\r\r\rb\r"), [{ line: 2, endLine: 3 }]);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-049#S3
test("the frontmatter is not part of a run, and the lines after it can be", () => {
  assert.deepEqual(blankRuns("---\ntitle: x\n\n\nkind: y\n---\nbody\n"), []);
  assert.deepEqual(blankRuns("---\ntitle: x\n---\n\n\nbody\n"), [{ line: 4, endLine: 5 }]);
  assert.deepEqual(blankRuns("---\ntitle: x\n---\nbody\n\n\nend\n"), [{ line: 5, endLine: 6 }]);
});

const shown = (text: string): string[] => shownBlankLines(text).map((run) => `${run.line}-${run.endLine}`);

// @tests_req SwRS-MDOKFSTUDIO-EDIT-049#S1
// @tests_req SwRS-MDOKFSTUDIO-EDIT-049#S2
test("N blank lines between two paragraphs show N minus one blocks, starting at the second blank line", () => {
  assert.deepEqual(shown("a\n\nb\n"), []);
  assert.deepEqual(shown("a\n\n\nb\n"), ["3-3"]);
  assert.deepEqual(shown("a\n\n\n\nb\n"), ["3-4"]);
  assert.deepEqual(shown("a\n\n\n\n\n\n\nb\n"), ["3-7"]);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-049#S1
// @tests_req SwRS-MDOKFSTUDIO-EDIT-049#S2
test("a line of text then 6 blank lines shows 6 blocks, with and without a final line break", () => {
  assert.deepEqual(shown("Text\n\n\n\n\n\n\n"), ["2-7"], "with a final line break");
  assert.deepEqual(shown("Text\n\n\n\n\n\n "), ["2-7"], "without one, the last line holds spaces");
  assert.deepEqual(shown("Text\n\n\n\n\n\n"), ["2-6"], "the empty line after a final break is not a line");
  assert.deepEqual(shown("a\n\n"), ["2-2"], "one blank line at the end of the body is a block");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-049#S2
// @tests_req SwRS-MDOKFSTUDIO-EDIT-049#S3
test("at the top of a file without frontmatter every blank line shows, after the frontmatter the first is the separator", () => {
  assert.deepEqual(shown("\n\n\na\n"), ["1-3"]);
  assert.deepEqual(shown("\na\n"), ["1-1"], "a single blank line at line 1");
  assert.deepEqual(shown("---\ntitle: x\n---\n\n\n\nbody\n"), ["5-6"]);
  assert.deepEqual(shown("---\ntitle: x\n---\n\nbody\n"), []);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-049#S2
// @tests_req SwRS-MDOKFSTUDIO-EDIT-049#S3
test("a body of only blank lines shows every line, after the frontmatter and in a file without one", () => {
  assert.deepEqual(shown("---\ntitle: x\n---\n\n\n\n"), ["4-6"]);
  assert.deepEqual(shown("---\ntitle: x\n---\n\n"), ["4-4"]);
  assert.deepEqual(shown("\n\n\n"), ["1-3"]);
  assert.deepEqual(shown(""), []);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-049#S2
// @tests_req SwRS-MDOKFSTUDIO-EDIT-049#S4
test("a quote run never shows its first line, wherever it stands", () => {
  assert.deepEqual(quoteBlankRuns("> a\n>\n>\n>\n\nb\n"), [{ line: 2, endLine: 4 }]);
  assert.deepEqual(shown("> a\n>\n>\n>\n\nb\n"), ["3-4"]);
  assert.deepEqual(shown("> a\n>\n>\n"), ["3-3"], "at the end of the body");
  assert.deepEqual(shown(">\n>\n>\nText\n"), ["2-3"], "at line 1");
  assert.deepEqual(shown("> a\n>\nb\n"), [], "a single empty quote line is the separator");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-049#S2
test("a no-break space line breaks a run, and CR LF and lone CR give the same ranges", () => {
  assert.deepEqual(shown("a\n\n\n \n\n\nb"), ["3-3", "6-6"], "split at the U+00A0 line");
  assert.deepEqual(shown("a\r\n\r\n\r\n\r\nb\r\n"), ["3-4"]);
  assert.deepEqual(shown("a\r\r\r\rb\r"), ["3-4"]);
  assert.deepEqual(shown("Text\r\n\r\n\r\n"), ["2-3"]);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-049#S2
// @tests_req SwRS-MDOKFSTUDIO-EDIT-049#S4
test("blankRunAround gives the maximal run that holds a line, plain or quote, and nothing elsewhere", () => {
  const text = "a\n\n\n\nb\n> q\n>\n>\nc\n";
  assert.deepEqual(blankRunAround(text, 3), { line: 2, endLine: 4 });
  assert.deepEqual(blankRunAround(text, 2), { line: 2, endLine: 4 });
  assert.deepEqual(blankRunAround(text, 8), { line: 7, endLine: 8 });
  assert.equal(blankRunAround(text, 1), undefined);
  assert.equal(blankRunAround(text, 99), undefined);
  assert.equal(blankRunAround("---\ntitle: x\n---\n\n", 2), undefined, "a line of the frontmatter");
  assert.deepEqual(blankRunAround("a\n\n", 2), { line: 2, endLine: 2 }, "a single line at the end");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-049#S6
test("blank lines inside a thread block are part of a message and offer no block", () => {
  const thread = '<!-- COMMENT:t_1:thread\n<comment id="c_1" name="Bo" date="2026-12-01T10:00:00Z">\none\n\n\n\ntwo\n>\n>\n</comment>\n-->';
  for (const source of [`text\n\n${thread}\n\n\nend\n`, `text\r\n\r\n${thread.replace(/\n/gu, "\r\n")}\r\n\r\n\r\nend\r\n`]) {
    // Only the run below the block counts.
    assert.deepEqual(shown(source), ["15-15"]);
    assert.deepEqual(blankRuns(source), [{ line: 14, endLine: 15 }]);
    assert.deepEqual(quoteBlankRuns(source), []);
    assert.equal(blankRunAround(source, 6), undefined);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-049#S7
test("blank lines around thread blocks that hold one another show as before", () => {
  const one = "<!-- COMMENT:t_1:thread\n";
  const below = "\n\n\n-->\n\n\n\nend\n\n\nmore\n";
  assert.deepEqual(shown(`${one}\n${below}`), ["8-9", "12-12"]);
  // The second block is counted as ending further down than it does, which hides the run above "end".
  assert.deepEqual(shown(`${one}<!-- COMMENT:t_2:thread\n${below}`), ["12-12"]);
});

/** The runs outside the thread blocks as they were found before: the text read again for every block, every block for every run. */
function formerOutside(text: string, runs: BlankRun[]): BlankRun[] {
  const blocks = findThreadComments(text).filter((comment) => threadTag(comment.body)?.kind === "thread");
  let line = 1;
  let counted = 0;
  const lineOf = (offset: number): number => {
    line += text.slice(counted, offset).match(/\r\n|\n|\r/gu)?.length ?? 0;
    counted = offset;
    return line;
  };
  const spans = blocks.map((block) => [lineOf(block.start), lineOf(block.end)] as const);
  return runs.filter((run) => !spans.some(([first, last]) => run.line > first && run.endLine < last));
}

// @tests_req SwRS-MDOKFSTUDIO-EDIT-049#S7
test("the runs outside thread blocks are those the former loop kept", () => {
  const pieces = [
    "<!-- COMMENT:t_1:thread\n", "<!-- COMMENT:t_2:thread\r\n", "<!-- COMMENT:t_3:start -->\n",
    "-->\n", "-->", "\n", "\n\n", "  \t\r\n", "\r", "text\n", ">\n", ">\r\n", "> quote\n",
  ];
  let dropped = 0;
  let overlapping = 0;
  for (const source of seededTexts(pieces, 3_000, 14)) {
    // The same text without any thread comment, line for line, gives every run.
    const disabled = source.replace(/COMMENT:/gu, "CIMMENT:");
    for (const read of [blankRuns, quoteBlankRuns]) {
      const all = read(disabled);
      const expected = formerOutside(source, all);
      assert.deepEqual(read(source), expected, JSON.stringify(source));
      if (expected.length < all.length) dropped += 1;
    }
    const blocks = findThreadComments(source).filter((comment) => threadTag(comment.body)?.kind === "thread");
    if (new Set(blocks.map(({ end }) => end)).size < blocks.length) overlapping += 1;
  }
  assert.ok(dropped > 200 && overlapping > 200, `${dropped} with a run dropped, ${overlapping} with overlapping blocks`);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-049#S7
test("blank lines around 30,000 openings closed by one --> are found without waiting", () => {
  const source = `${"<!-- COMMENT:t_1:thread\n".repeat(30_000)}\n\n-->\n\n\n\nend\n`;
  // The numbers of the overlapping blocks go past the run below the block, which stays hidden.
  assert.deepEqual(within(2_000, () => shown(source)), []);
});
