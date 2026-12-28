import * as assert from "node:assert/strict";
import { test } from "node:test";

import { insertionText, planBlankRunInsertion, planInsertion } from "../../../src/core/mapping/insertion";
import { extractFrontmatter } from "../../../src/core/frontmatter/okfFrontmatter";

function insert(text: string, afterLine: number, raw: string): string | undefined {
  const plan = planInsertion(text, afterLine);
  if (!plan) return undefined;
  return text.slice(0, plan.offset) + insertionText(plan, raw) + text.slice(plan.offset);
}

// @tests_req SwRS-MDOKFSTUDIO-EDIT-018#S1
// @tests_req SwRS-MDOKFSTUDIO-EDIT-018#S7
// @tests_req SwRS-MDOKFSTUDIO-EDIT-018#S4
test("inserts between blocks separated by a blank line", () => {
  assert.equal(insert("A\n\nB\n", 1, "NEW"), "A\n\nNEW\n\nB\n");
});

test("inserts after the last line; a final line break is not a following line", () => {
  assert.equal(insert("A\n", 1, "NEW"), "A\n\nNEW\n");
  assert.equal(insert("A", 1, "NEW"), "A\n\nNEW");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-018#S2
test("separates a block from a directly following non-blank line", () => {
  assert.equal(insert("- a\n- b\n", 1, "NEW"), "- a\n\nNEW\n\n- b\n");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-018#S3
test("start of an empty document and of a body without frontmatter", () => {
  assert.equal(insert("", 0, "NEW"), "NEW\n");
  assert.equal(insert("Body\n", 0, "NEW"), "NEW\n\nBody\n");
  assert.equal(insert("\nBody\n", 0, "NEW"), "NEW\n\nBody\n");
  assert.equal(insert("# Title\n\nText\n", 0, "NEW"), "NEW\n\n# Title\n\nText\n", "before the first heading");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-018#S3
test("start with frontmatter inserts after the closing fence and keeps the frontmatter", () => {
  const text = "---\na: 1\n---\nBody\n";
  const result = insert(text, 0, "NEW");
  assert.equal(result, "---\na: 1\n---\n\nNEW\n\nBody\n");
  assert.deepEqual(extractFrontmatter(result as string).frontmatter, { a: 1 });
  assert.equal(insert("---\na: 1\n---\n", 0, "NEW"), "---\na: 1\n---\n\nNEW\n");
  assert.equal(insert("---\na: 1\n---", 0, "NEW"), "---\na: 1\n---\n\nNEW");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-018#S4
test("CRLF documents keep CRLF", () => {
  assert.equal(insert("A\r\n\r\nB\r\n", 1, "N1\nN2"), "A\r\n\r\nN1\r\nN2\r\n\r\nB\r\n");
  assert.equal(insert("- a\r\n- b\r\n", 1, "NEW"), "- a\r\n\r\nNEW\r\n\r\n- b\r\n");
  assert.equal(insert("---\r\na: 1\r\n---\r\nBody\r\n", 0, "NEW"), "---\r\na: 1\r\n---\r\n\r\nNEW\r\n\r\nBody\r\n");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-018#S5
test("whitespace-only raw text inserts nothing", () => {
  const plan = planInsertion("A\n", 1);
  assert.ok(plan);
  assert.equal(insertionText(plan, "  \n\t\n"), "");
  assert.equal(insertionText(plan, ""), "");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-018#S6
test("trailing line breaks of the raw text are dropped", () => {
  assert.equal(insert("A\n", 1, "NEW\n\n"), "A\n\nNEW\n");
  assert.equal(insert("A\n", 1, "a\n\nb"), "A\n\na\n\nb\n", "an inner blank line is kept");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-018#S8
test("out of range lines have no plan", () => {
  assert.equal(planInsertion("A\n", 2), undefined);
  assert.equal(planInsertion("A\n\nB\n", 4), undefined);
  assert.equal(planInsertion("A", 2), undefined);
  assert.equal(planInsertion("A", -1), undefined);
});

const FIGURE_SHAPES: Array<[string, string, number]> = [
  ["colon-fence figure", ":::{figure} a.svg\n:alt: x\n\nCaption\n:::", 5],
  ["backtick-fence figure", "```{figure} a.svg\n\nCaption\n```", 4],
  ["plain image", "![alt](a.png)", 1],
];

for (const [name, figure, closingLine] of FIGURE_SHAPES) {
  // @tests_req SwRS-MDOKFSTUDIO-EDIT-018#S2
  test(`inserting after a ${name}: middle, last block, with and without a final line break`, () => {
    const lead = "Intro\n\n";
    const leadLines = 2;
    const after = leadLines + closingLine;
    assert.equal(
      insert(`${lead}${figure}\n\nOutro\n`, after, "NEW"),
      `${lead}${figure}\n\nNEW\n\nOutro\n`,
    );
    assert.equal(insert(`${lead}${figure}\n`, after, "NEW"), `${lead}${figure}\n\nNEW\n`);
    assert.equal(insert(`${lead}${figure}`, after, "NEW"), `${lead}${figure}\n\nNEW`);
    const crlf = (text: string): string => text.replace(/\n/gu, "\r\n");
    assert.equal(
      insert(crlf(`${lead}${figure}\n`), after, "NEW"),
      crlf(`${lead}${figure}\n\nNEW\n`),
    );
    // Directly followed by text (no blank line): the new block is separated from both sides.
    assert.equal(
      insert(`${lead}${figure}\nOutro\n`, after, "NEW"),
      `${lead}${figure}\n\nNEW\n\nOutro\n`,
    );
  });
}

// @tests_req SwRS-MDOKFSTUDIO-EDIT-018#S4
test("lone-CR documents keep CR and count lines by CR", () => {
  assert.equal(insert("A\r\rB\r", 1, "N1\nN2"), "A\r\rN1\rN2\r\rB\r");
  assert.equal(insert("A\r\rB\r", 3, "NEW"), "A\r\rB\r\rNEW\r");
  assert.equal(insert("- a\r- b\r- c\r", 2, "NEW"), "- a\r- b\r\rNEW\r\r- c\r");
  assert.equal(insert("Body\r", 0, "NEW"), "NEW\r\rBody\r");
  assert.equal(planInsertion("A\r", 2), undefined);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-018#S4
// @tests_req SwRS-MDOKFSTUDIO-EDIT-018#S8
test("CRLF documents are counted line by line for later lines", () => {
  assert.equal(insert("A\r\n\r\nB\r\n", 3, "NEW"), "A\r\n\r\nB\r\n\r\nNEW\r\n");
});

for (const [name, eol] of [["LF", "\n"], ["CRLF", "\r\n"], ["lone CR", "\r"]] as const) {
  // @tests_req SwRS-MDOKFSTUDIO-EDIT-018#S6
  test(`${name}: leading blank lines of the new block are dropped, its indentation is kept`, () => {
    const doc = `A${eol}${eol}B${eol}`;
    assert.equal(insert(doc, 1, `${eol}${eol}NEW`), `A${eol}${eol}NEW${eol}${eol}B${eol}`);
    assert.equal(insert(doc, 1, ` ${eol}\t${eol}NEW`), `A${eol}${eol}NEW${eol}${eol}B${eol}`);
    assert.equal(insert(doc, 1, `${eol}  NEW`), `A${eol}${eol}  NEW${eol}${eol}B${eol}`);
  });

  // @tests_req SwRS-MDOKFSTUDIO-EDIT-018#S7
  test(`${name}: an insertion anchored on a blank line writes one separator before the block`, () => {
    const doc = `- a${eol}${eol}Para${eol}`;
    assert.equal(insert(doc, 2, "New"), `- a${eol}${eol}New${eol}${eol}Para${eol}`);
    assert.equal(insert(`- a${eol}${eol}`, 2, "New"), `- a${eol}${eol}New${eol}`);
  });
}

// @tests_req SwRS-MDOKFSTUDIO-EDIT-018#S4
// @tests_req SwRS-MDOKFSTUDIO-EDIT-018#S7
test("an anchor on a non-blank line keeps two line endings before the block", () => {
  assert.equal(planInsertion("A\n\nB\n", 1)?.prefix, "\n\n");
  assert.equal(planInsertion("A\n\nB\n", 2)?.prefix, "\n");
});

function writeInLine(text: string, line: number, raw: string): string {
  const plan = planBlankRunInsertion(text, line);
  return text.slice(0, plan.replace!.start) + insertionText(plan, raw) + text.slice(plan.replace!.end);
}

// @tests_req SwRS-MDOKFSTUDIO-EDIT-051#S1
// @tests_req SwRS-MDOKFSTUDIO-EDIT-051#S2
test("a block written in a blank line of a run between blocks takes that line, a separator only after the last one", () => {
  const text = "a\n\n\n\nb\n";
  assert.equal(writeInLine(text, 3, "X"), "a\n\nX\n\nb\n", "the first shown line: no separator, the line above and below are blank");
  assert.equal(writeInLine(text, 4, "X"), "a\n\n\nX\n\nb\n", "the last shown line: a separator after");
  assert.equal(planBlankRunInsertion(text, 3).prefix, "");
  assert.equal(planBlankRunInsertion(text, 3).suffix, "");
  assert.equal(planBlankRunInsertion(text, 4).suffix, "\n");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-051#S2
test("a block written in the first line of a run at the end of the body gets a separator before, the last line none", () => {
  assert.equal(writeInLine("a\n\n\n", 2, "X"), "a\n\nX\n\n");
  assert.equal(writeInLine("a\n\n\n", 3, "X"), "a\n\nX\n");
  assert.equal(writeInLine("a\n\n  ", 3, "X"), "a\n\nX", "no final line break: kept absent");
  assert.equal(writeInLine("a\n\n  ", 2, "X"), "a\n\nX\n  ");
  assert.equal(writeInLine("a\n\n", 2, "X"), "a\n\nX\n", "one blank line at the end");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-051#S1
// @tests_req SwRS-MDOKFSTUDIO-EDIT-051#S2
test("a block written at the top of a file gets a separator after it only when the line below is not blank", () => {
  assert.equal(writeInLine("\na\n", 1, "X"), "X\n\na\n");
  assert.equal(writeInLine("\n\na\n", 1, "X"), "X\n\na\n");
  assert.equal(writeInLine("\n\na\n", 2, "X"), "\nX\n\na\n");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-051#S1
// @tests_req SwRS-MDOKFSTUDIO-EDIT-051#S2
test("the first line of a blank-only body after the frontmatter gets a separator before, after the closing fence", () => {
  assert.equal(writeInLine("---\nt: x\n---\n\n\n", 4, "X"), "---\nt: x\n---\n\nX\n\n");
  assert.equal(writeInLine("---\nt: x\n---\n\n\n", 5, "X"), "---\nt: x\n---\n\nX\n");
  assert.equal(writeInLine("---\nt: x\n---\n\n", 4, "X"), "---\nt: x\n---\n\nX\n");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-051#S2
// @tests_req SwRS-MDOKFSTUDIO-EDIT-051#S7
test("in a quote run a separator is a copy of the run's first line, and a blank line after it counts as blank", () => {
  assert.equal(writeInLine("> a\n>\n>\n>\nText\n", 3, "X"), "> a\n>\n> X\n>\nText\n", "a separator after");
  assert.equal(writeInLine("> a\n>\n>\n>\nText\n", 4, "X"), "> a\n>\n>\n> X\n>\nText\n");
  assert.equal(writeInLine("> a\n>\n>\n\nText\n", 3, "X"), "> a\n>\n> X\n\nText\n", "no extra > line before a blank line");
  assert.equal(writeInLine("> a\n>\n>\n", 3, "X"), "> a\n>\n> X\n", "the final line break is kept");
  assert.equal(writeInLine(">  \n>  \n>  \nText\n", 2, "X"), ">  \n> X\n>  \nText\n", "a copy, byte for byte");
});

for (const [name, eol] of [["LF", "\n"], ["CRLF", "\r\n"], ["lone CR", "\r"]] as const) {
  // @tests_req SwRS-MDOKFSTUDIO-EDIT-051#S1
  test(`${name}: a block written in a blank line keeps the line ending of the document`, () => {
    const doc = ["a", "", "", "", "b", ""].join(eol);
    assert.equal(writeInLine(doc, 3, "X\nY"), ["a", "", "X", "Y", "", "b", ""].join(eol));
    assert.equal(writeInLine(doc, 4, "X"), ["a", "", "", "X", "", "b", ""].join(eol));
    const end = ["Text", "", "", ""].join(eol);
    assert.equal(writeInLine(end, 2, "More"), ["Text", "", "More", "", ""].join(eol));
  });
}

// @tests_req SwRS-MDOKFSTUDIO-EDIT-051#S1
test("the plan of a blank line names the region it replaces: that line without its line break", () => {
  assert.deepEqual(planBlankRunInsertion("a\n\n\n\nb\n", 3).replace, { start: 3, end: 3 });
  assert.equal(planBlankRunInsertion("a\n\n\n\nb\n", 3).offset, 3);
  assert.deepEqual(planBlankRunInsertion("a\n\n  ", 3).replace, { start: 3, end: 5 });
});
