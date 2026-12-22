/**
 * CR 653: where the passage of a thread starts. One function reads it from the source, and the rows
 * below are the table of the specification's "Reading: where a passage starts", written with the
 * markers the planner writes now and with the ones it wrote before.
 */

import * as assert from "node:assert/strict";
import { test } from "node:test";

import { readThreadSource } from "../../../src/core/comments/inFileSource";
import { resolveStart } from "../../../src/core/comments/inFileStart";

const BLOCK = (id: string): string =>
  `<!-- COMMENT:${id}:thread\n<comment id="c_${id}" name="Ada" date="2026-12-03T13:00:00.000Z">\nwhy?\n</comment>\n-->`;
const S = (id = "t_1"): string => `<!-- COMMENT:${id}:start -->`;
const E = (id = "t_1"): string => `<!-- COMMENT:${id}:end -->`;

/** The text the passage of thread `t_1` of `source` starts with, 8 characters of it, or undefined for no start. */
async function startOf(source: string, id = "t_1"): Promise<string | undefined> {
  const thread = (await readThreadSource(source)).threads.find((one) => one.id === id);
  assert.ok(thread, `no thread ${id} in ${JSON.stringify(source)}`);
  const at = resolveStart(source, thread);
  return at === undefined ? undefined : source.slice(at, at + 8);
}

const EOLS: Array<[string, (text: string) => string]> = [["LF", (text) => text], ["CRLF", (text) => text.replace(/\n/gu, "\r\n")]];

const ROWS: Array<[string, string, string]> = [
  ["R2: the marker alone above the word", `${S()}\nInner${E()} text.\n\n${BLOCK("t_1")}\n`, "Inner"],
  [
    "R2 in a card: under the opening and the option line",
    `::::{grid} 2\n:::{grid-item-card}\n:class: tip\n${S()}\nInner${E()} text.\n:::\n::::\n\n${BLOCK("t_1")}\n`,
    "Inner",
  ],
  ["R2 in an alert: after the alert mark and its quote prefix", `> [!NOTE]\n> ${S()}\n> Alert${E()} body.\n\n${BLOCK("t_1")}\n`, "Alert"],
  ["R3: the marker alone after the list mark", `1. a\n2. ${S()}\n   Inner${E()} text\n3. b\n\n${BLOCK("t_1")}\n`, "Inner"],
  ["R3 in a footnote", `Text[^1].\n\n[^1]: ${S()}\n    The${E()} note.\n\n${BLOCK("t_1")}\n`, "The"],
  ["R1: after the sign of a heading", `## ${S()}Install${E()} it\n\n${BLOCK("t_1")}\n`, "Install"],
  ["R1: after the first pipe of a table row", `| ${S()}Name${E()} | Role |\n| --- | --- |\n| web | front |\n\n${BLOCK("t_1")}\n`, "Name"],
  ["R1: after the box of a task item", `- [x] ${S()}Install${E()} it\n\n${BLOCK("t_1")}\n`, "Install"],
  ["R0: inline before the word", `Do ${S()}install${E()} it.\n\n${BLOCK("t_1")}\n`, "install"],
  ["old: glued at the end of the paragraph before", `Intro.${S()}\n\nInner${E()} text.\n\n${BLOCK("t_1")}\n`, "Inner"],
  [
    "old: glued before an untitled admonition and a nested one",
    `Intro.${S()}\n\n::::{note}\n:::{tip}\nInner${E()} text.\n:::\n::::\n\n${BLOCK("t_1")}\n`,
    "Inner",
  ],
  [
    "old: glued before a titled admonition: the title is visible content",
    `Intro.${S()}\n\n:::{admonition} Title two\nInner${E()} text.\n:::\n\n${BLOCK("t_1")}\n`,
    "Title tw",
  ],
  [
    "old: the marker alone on the line before a titled admonition",
    `${S()}\n:::{admonition} Title two\nInner${E()} text.\n:::\n\n${BLOCK("t_1")}\n`,
    "Title tw",
  ],
  ["a marker with text after it on its line starts there", `${S()}Inner${E()} text.\n\n${BLOCK("t_1")}\n`, "Inner"],
  [
    "a whole-block comment (end marker on a line of its own) starts at the first character after the marker",
    `${S()}\n\`\`\`js\nlet a;\n\`\`\`\n${E()}\n\n${BLOCK("t_1")}\n`,
    "```js\nle",
  ],
  [
    "the delimiter row of a table is skipped",
    `${S()}\n| a | b |\n| --- | --- |\n| ${E()}1 | 2 |\n\n${BLOCK("t_1")}\n`,
    "a | b |\n",
  ],
  [
    "a target line is not visible: the passage starts on the text under it",
    `Intro.\n\n${S()}\n(tgt)=\nFirst${E()} words.\n\n${BLOCK("t_1")}\n`,
    "First",
  ],
];

for (const [eol, convert] of EOLS) {
  for (const [name, source, expected] of ROWS) {
    /** @tests_req SwRS-MDOKFSTUDIO-REVIEW-045#S8 */
    test(`${name} (${eol})`, async () => {
      const got = await startOf(convert(source));
      assert.ok(got !== undefined && convert(expected).startsWith(got.slice(0, convert(expected).length)) && got.startsWith(convert(expected).slice(0, 8)), `${JSON.stringify(got)} starts ${JSON.stringify(convert(expected))}`);
    });
  }
}

/** @tests_req SwRS-MDOKFSTUDIO-REVIEW-045#S8 */
test("the markers and the block of another thread between the start marker and the word are skipped", async () => {
  const other = `${S("t_2")}\n${E("t_2")}`;
  const source = `Intro.\n\n${S()}\n${other}\n\n${BLOCK("t_2")}\nInner${E()} text.\n\n${BLOCK("t_1")}\n`;
  assert.ok((await startOf(source))?.startsWith("Inner"));
  // A thread whose passage is the first word of a nested block, with a second thread's marker on the same line.
  const same = `:::{note}\n${S()}\n${S("t_2")}Inner${E("t_2")}${E()} text.\n:::\n\n${BLOCK("t_1")}\n\n${BLOCK("t_2")}\n`;
  assert.ok((await startOf(same, "t_1"))?.startsWith("Inner"));
  assert.ok((await startOf(same, "t_2"))?.startsWith("Inner"));
});

/** @tests_req SwRS-MDOKFSTUDIO-REVIEW-045#S8 */
test("a thread with no text between its markers has no start", async () => {
  assert.equal(await startOf(`Do ${S()}${E()} it.\n\n${BLOCK("t_1")}\n`), undefined);
});
