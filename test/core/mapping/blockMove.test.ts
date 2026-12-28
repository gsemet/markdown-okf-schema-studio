import * as assert from "node:assert/strict";
import { test } from "node:test";

import { opensIncludeDirective, planBlockMove, type BlockMovePlan } from "../../../src/core/mapping/blockMove";

const OUT_OF_DATE = { refused: "The preview is out of date. Refresh it and try again." };

function move(text: string, first: [number, number], second: [number, number]): string | { refused: string } {
  const plan = planBlockMove(
    text,
    { line: first[0], endLine: first[1] },
    { line: second[0], endLine: second[1] },
  );
  if ("refused" in plan) return plan;
  return text.slice(0, plan.start) + plan.text + text.slice(plan.end);
}

function plan(text: string, first: [number, number], second: [number, number]): BlockMovePlan {
  const result = planBlockMove(text, { line: first[0], endLine: first[1] }, { line: second[0], endLine: second[1] });
  assert.ok(!("refused" in result), "refused" in result ? result.refused : "");
  return result;
}

// @tests_req SwRS-MDOKFSTUDIO-EDIT-021#S3
// @tests_req SwRS-MDOKFSTUDIO-EDIT-021#S1
// @tests_req SwRS-MDOKFSTUDIO-EDIT-021#S2
test("swaps two blocks and keeps the separator and the final line break", () => {
  assert.equal(move("A\n\nB\n", [1, 1], [3, 3]), "B\n\nA\n");
  assert.equal(move("A\n\nB", [1, 1], [3, 3]), "B\n\nA", "no final newline stays absent");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-021#S3
test("keeps CRLF line breaks, inside the blocks and between them", () => {
  assert.equal(move("a1\r\na2\r\n\r\nB\r\n", [1, 2], [4, 4]), "B\r\n\r\na1\r\na2\r\n");
  assert.equal(move("A\r\n\r\nB1\r\nB2", [1, 1], [3, 4]), "B1\r\nB2\r\n\r\nA");
  assert.equal(move("- a\n- b\n\nP1\nP2\n", [1, 2], [4, 5]), "P1\nP2\n\n- a\n- b\n", "a list and a paragraph");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-021#S2
test("several blank lines between the blocks are kept as they are", () => {
  assert.equal(move("A\n\n\nB\n", [1, 1], [4, 4]), "B\n\n\nA\n", "two blank lines");
  assert.equal(move("A\n\n\n\nB\n", [1, 1], [5, 5]), "B\n\n\n\nA\n");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-021#S1
test("only the lines from the first block to the second block change", () => {
  const text = "# T\n\nA\n\nB\n\nC\n";
  const result = plan(text, [3, 3], [5, 5]);
  assert.equal(text.slice(0, result.start), "# T\n\n");
  assert.equal(text.slice(result.end), "\nC\n");
  assert.equal(move(text, [3, 3], [5, 5]), "# T\n\nB\n\nA\n\nC\n");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-021#S1
test("reports the new first line of each block", () => {
  const result = plan("A1\nA2\n\nB\n", [1, 2], [4, 4]);
  assert.equal(result.newSecondStartLine, 1);
  assert.equal(result.newStartLine, 3);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-021#S4
test("glued blocks get a blank line instead of merging into one paragraph", () => {
  assert.equal(move("para\n- item\n", [1, 1], [2, 2]), "- item\n\npara\n");
  assert.equal(move("# Head\nbody\n", [1, 1], [2, 2]), "body\n\n# Head\n");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-021#S4
test("a block glued to its neighbours stays apart after the move", () => {
  assert.equal(move("x\n```\ncode\n```\n\nB\ny\n", [2, 4], [6, 6]), "x\n\nB\n\n```\ncode\n```\n\ny\n");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-021#S5
test("move down then up restores the document", () => {
  const text = "# T\n\nA1\nA2\n\nB\n\n- c\n- d\n";
  const down = move(text, [3, 4], [6, 6]) as string;
  assert.equal(down, "# T\n\nB\n\nA1\nA2\n\n- c\n- d\n");
  assert.equal(move(down, [3, 3], [5, 6]), text);
  const crlf = text.replace(/\n/gu, "\r\n");
  const crlfDown = move(crlf, [3, 4], [6, 6]) as string;
  assert.equal(move(crlfDown, [3, 3], [5, 6]), crlf);
  const noFinal = "A\n\nB";
  assert.equal(move(move(noFinal, [1, 1], [3, 3]) as string, [1, 1], [3, 3]), noFinal);
  const gluedDown = move("# A\n# B\n", [1, 1], [2, 2]) as string;
  assert.equal(gluedDown, "# B\n\n# A\n");
  assert.equal(move(gluedDown, [1, 1], [3, 3]), "# A\n\n# B\n", "moved back, the added blank line stays");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-022#S3
// @tests_req SwRS-MDOKFSTUDIO-EDIT-022#S6
test("refuses blocks in the frontmatter and a move across it", () => {
  const text = "---\ntitle: x\n---\n\nA\n\nB\n";
  assert.ok("refused" in (move(text, [1, 3], [5, 5]) as object));
  assert.ok("refused" in (move(text, [2, 2], [5, 5]) as object));
  const inFrontmatter = { refused: "A block cannot be moved into or out of the frontmatter." };
  assert.deepEqual(move(text, [2, 2], [5, 5]), inFrontmatter, "a first range inside the frontmatter");
  assert.deepEqual(move(text, [1, 3], [5, 5]), inFrontmatter, "across the frontmatter");
  assert.deepEqual(move(text, [1, 3], [5, 7]), inFrontmatter, "a span next to it");
  assert.equal(move(text, [5, 5], [7, 7]), "---\ntitle: x\n---\n\nB\n\nA\n");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-022#S5
test("refuses non-blank text between the blocks", () => {
  const refusal = move("A\n\n<!-- note -->\n\nB\n", [1, 1], [5, 5]);
  assert.ok(typeof refusal === "object" && "refused" in refusal);
  assert.deepEqual(refusal,
    { refused: "Text between the two blocks (a comment or a link definition) prevents the move." });
  assert.ok("refused" in (move("A\n\n[ref]: http://x\n\nB\n", [1, 1], [5, 5]) as object));
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-022#S1
test("refuses overlapping, unordered, out-of-range and blank-edged ranges", () => {
  const text = "A\n\nB\n\nC\n";
  for (const [first, second] of [
    [[1, 3], [3, 3]], [[3, 3], [1, 1]], [[1, 1], [1, 1]], [[1, 1], [5, 9]], [[1, 1], [9, 9]],
    [[0, 1], [3, 3]], [[1, 2], [3, 3]], [[3, 2], [5, 5]], [[2, 3], [5, 5]], [[2, 2], [5, 5]],
  ] as Array<[[number, number], [number, number]]>) {
    assert.ok("refused" in (move(text, first, second) as object), JSON.stringify([first, second]));
    assert.deepEqual(move(text, first, second), OUT_OF_DATE, JSON.stringify([first, second]));
  }
  assert.ok("refused" in planBlockMove(text, { line: 1.5, endLine: 1 }, { line: 3, endLine: 3 }));
  assert.ok("refused" in planBlockMove(text, { line: Number.NaN, endLine: 1 }, { line: 3, endLine: 3 }));
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-023#S2
test("detects the line that opens an include directive", () => {
  for (const line of ["```{include} other.md", ":::{include} other.md", "  ~~~{include} x.md"]) {
    assert.equal(opensIncludeDirective(line), true, line);
  }
  for (const line of ["```python", "{include} x", "Text ```{include}", "```{note}"]) {
    assert.equal(opensIncludeDirective(line), false, line);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-027#S7
// A selection of blocks moves as one range: its inner separators travel with it, untouched.
test("a span of blocks moves past one block, inner separators untouched", () => {
  const text = "# T\n\nA\n\n\nB\n\nC\n\nD\n";
  // Span A..B (lines 3-6, two blank lines inside) moves down past C.
  assert.equal(move(text, [3, 6], [8, 8]), "# T\n\nC\n\nA\n\n\nB\n\nD\n");
  // Span moves up past the block above it: C goes below the span A..B.
  assert.equal(move("# T\n\nC\n\nA\n\n\nB\n\nD\n", [3, 3], [5, 8]), text);
  const down = plan(text, [3, 6], [8, 8]);
  assert.equal(down.newStartLine, 5, "the span starts after C and one separator");
  assert.equal(down.newSecondStartLine, 3);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-027#S7
test("a span keeps CRLF line breaks inside and around it", () => {
  const text = "A1\r\n\r\nA2\r\n\r\nB\r\n\r\nC\r\n";
  assert.equal(move(text, [1, 3], [5, 5]), "B\r\n\r\nA1\r\n\r\nA2\r\n\r\nC\r\n");
  assert.equal(move(text, [3, 3], [5, 7]), "A1\r\n\r\nB\r\n\r\nC\r\n\r\nA2\r\n");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-027#S8
test("a span at the end of the document, or past it, is refused", () => {
  const text = "A\n\nB\n\nC\n";
  assert.ok("refused" in (move(text, [3, 5], [7, 7]) as object), "nothing below the span");
  assert.ok("refused" in (move(text, [3, 5], [5, 5]) as object), "overlapping the neighbour");
  assert.ok("refused" in (move(text, [1, 5], [1, 1]) as object), "span first, neighbour inside it");
  assert.ok("refused" in (move(text, [1, 4], [5, 5]) as object), "a span that ends on a blank line");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-022#S3
// @tests_req SwRS-MDOKFSTUDIO-EDIT-027#S8
test("a span next to the frontmatter cannot cross it", () => {
  const text = "---\ntitle: x\n---\n\nA\n\nB\n\nC\n";
  assert.ok("refused" in (move(text, [1, 7], [9, 9]) as object));
  assert.deepEqual(move(text, [1, 7], [9, 9]), { refused: "A block cannot be moved into or out of the frontmatter." });
  assert.equal(move(text, [5, 7], [9, 9]), "---\ntitle: x\n---\n\nC\n\nA\n\nB\n");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-021#S7
test("two blocks of an alert body swap and keep the quote's empty line between them", () => {
  assert.equal(move("> [!NOTE]\n> A\n>\n> B\n\nC\n", [2, 2], [4, 4]), "> [!NOTE]\n>\n> B\n>\n> A\n\nC\n");
  assert.equal(move("> [!NOTE]\r\n>\r\n> A\r\n>\r\n> B\r\n", [3, 3], [5, 5]),
    "> [!NOTE]\r\n>\r\n> B\r\n>\r\n> A\r\n");
  assert.equal(move("- item\n\n   > [!TIP]\n   >\n   > A\n   >\n   > B\n", [5, 5], [7, 7]),
    "- item\n\n   > [!TIP]\n   >\n   > B\n   >\n   > A\n", "an alert indented in a list item");
  assert.equal(move("> [!NOTE]\n>\n> A\n>\n> > quoted\n", [3, 3], [5, 5]),
    "> [!NOTE]\n>\n> > quoted\n>\n> A\n", "a nested quote moves whole");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-021#S7
test("a separator added inside a quote carries the quote prefix", () => {
  assert.equal(move("> [!NOTE]\n>\n> A\n> - x\n", [3, 3], [4, 4]), "> [!NOTE]\n>\n> - x\n>\n> A\n");
  assert.equal(move("   > [!NOTE]\n   > A\n   > - x\n   > ```\n   > c\n   > ```\n", [2, 2], [3, 3]),
    "   > [!NOTE]\n   >\n   > - x\n   >\n   > A\n   >\n   > ```\n   > c\n   > ```\n");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-021#S7
test("blocks that are not in the same quote are refused", () => {
  const OUT_OF_DATE = { refused: "The preview is out of date. Refresh it and try again." };
  const twoQuotes = "> [!NOTE]\n> A\n\n> [!TIP]\n> B\n";
  assert.deepEqual(move(twoQuotes, [2, 2], [5, 5]), OUT_OF_DATE, "two alerts");
  assert.deepEqual(move("A\n\n> [!NOTE]\n>\n> B\n", [1, 1], [5, 5]), OUT_OF_DATE, "a quoted block and a top-level one");
  assert.deepEqual(move("> [!NOTE]\n>\n> A\n\nB\n", [3, 3], [5, 5]), OUT_OF_DATE);
  assert.equal(move("A\n\n> [!NOTE]\n> B\n", [1, 1], [3, 4]), "> [!NOTE]\n> B\n\nA\n", "a whole alert is a top-level block");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-021#S4
// @tests_req SwRS-MDOKFSTUDIO-EDIT-021#S7
test("two blocks of an admonition body swap, with a blank line where one would touch a fence", () => {
  for (const [open, close] of [[":::{note}", ":::"], ["```{note}", "```"]] as const) {
    assert.equal(move(`${open}\nA\n\n- x\n${close}\n`, [2, 2], [4, 4]), `${open}\n\n- x\n\nA\n\n${close}\n`, open);
  }
});
