import * as assert from "node:assert/strict";
import { test } from "node:test";

import { codeTargetAt, findCodeTarget, type CodeTarget } from "../../../src/core/comments/codeTarget";
import { markerText, serializeThreadBlock, type ThreadComment } from "../../../src/core/comments/inFileFormat";
import { planNewThread } from "../../../src/core/comments/inFilePlacement";
import { planMarkerRepair } from "../../../src/core/comments/inFileRepair";
import { readThreadSource } from "../../../src/core/comments/inFileSource";
import { planDelete, planReply, planResolve, type DocumentThread } from "../../../src/core/comments/inFileThreads";
import { applyTextEdits, type TextEdit } from "../../../src/core/edits/textEdit";
import { renderMyst } from "../../../src/core/render/mystRenderer";

const DATE = "2026-12-10T10:00:00.000Z";
const START = markerText("t_1", "start");
const END = markerText("t_1", "end");
const message = (id: string, body = "why?"): ThreadComment => ({ id, author: "Ada", createdAt: DATE, body });
const target = (text: string, block = 1, line = 1, column = 1): CodeTarget =>
  ({ kind: "code", block, start: { line, column }, end: { line, column: column + [...text].length - 1 }, text });
const threadBlock = (aim?: CodeTarget, eol = "\n"): string =>
  serializeThreadBlock("t_1", false, [message("c_1")], eol, aim);
const around = (inner: string, block: string): string => `${START}\n\n${inner}\n\n${END}\n\n${block}\n`;

async function only(source: string): Promise<DocumentThread> {
  const { threads } = await readThreadSource(source);
  assert.equal(threads.length, 1, source);
  return threads[0]!;
}

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-237#S1
test("a written target reads back, whatever its text holds, with one column per code point", async () => {
  const code = "a\t😀 --> </comment> </target> &amp; <!-- COMMENT:t_9:start -->  \n\nlast";
  for (const eol of ["\n", "\r\n"]) {
    const aim = codeTargetAt(code, 1, 2, code.length);
    assert.deepEqual([aim.start, aim.end], [{ line: 1, column: 3 }, { line: 3, column: 4 }]);
    const written = threadBlock(aim, eol);
    assert.equal(written.indexOf("-->"), written.length - 3, "nothing closes the HTML comment early");
    assert.equal(written.split("</target>").length, 2, "the text ends its element once");
    const source = around(`\`\`\`text\n${code}\n\`\`\``, written).split("\n").join(eol).replace(/\r\r/gu, "\r");
    const thread = await only(source);
    assert.equal(thread.reason, undefined);
    assert.deepEqual(thread.target, aim);
    assert.deepEqual(thread.found, { from: 2, to: code.length, exact: true });
    assert.equal(thread.comments[0]!.body, "why?");
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-237#S2
test("a thread block whose target cannot be read for certain is not valid", async () => {
  const good = "<target kind=\"code\" block=\"1\" start=\"1:1\" end=\"1:1\">\nx\n</target>";
  const comment = "<comment id=\"c_1\" name=\"Ada\" date=\"2026-12-10T10:00:00Z\">\nm\n</comment>";
  const thread = (inner: string) => only(around("```\nx\n```", `<!-- COMMENT:t_1:thread\n${inner}\n-->`));
  assert.equal((await thread(`${good}\n${comment}`)).reason, undefined);
  const long = "y".repeat(10001);
  const cases: Record<string, string> = {
    "unknown kind": good.replace("code", "table"),
    "no kind": good.replace(" kind=\"code\"", ""),
    "unknown attribute": good.replace(">", " lang=\"py\">"),
    "repeated attribute": good.replace("block=\"1\"", "block=\"1\" block=\"1\""),
    "block 0": good.replace("block=\"1\"", "block=\"0\""),
    "position without column": good.replace("start=\"1:1\"", "start=\"1\""),
    "line 0": good.replace("start=\"1:1\"", "start=\"0:1\""),
    "end before start": good.replace("start=\"1:1\"", "start=\"1:2\""),
    "empty text": good.replace("\nx\n", "\n"),
    "over-long text": good.replace("\nx\n", `\n${long}\n`),
    "no closing line": good.replace("\n</target>", ""),
    "second target": `${good}\n${good}`,
    "target after a message": `${comment}\n${good}`,
  };
  for (const [name, inner] of Object.entries(cases)) {
    const read = await thread(name === "target after a message" ? inner : `${inner}\n${comment}`);
    assert.equal(read.reason, "the thread block is not valid", name);
    assert.equal(read.found, undefined, name);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-237#S3
test("reply, resolve, delete and the marker repair keep the target element byte for byte", async () => {
  const aim = target("b  c");
  const element = threadBlock(aim).split("\n").slice(1, 4).join("\n");
  const source = around("```\nb  c\n```", threadBlock(aim));
  const thread = await only(source);
  const answered = applyTextEdits(source, planReply(source, thread, message("c_2")) as TextEdit[]);
  const resolved = applyTextEdits(answered, planResolve(answered, await only(answered), true));
  assert.ok(resolved.includes(element));
  assert.deepEqual((await only(resolved)).target, aim);
  assert.ok(!applyTextEdits(source, planDelete(source, thread)).includes("<target"));
  // A misplaced start marker moves; the thread block, target included, does not change.
  const misplaced = `Text.${START}\n\n## Title${END}\n\n${threadBlock(aim)}\n`;
  const repaired = applyTextEdits(misplaced, await planMarkerRepair(misplaced));
  assert.notEqual(repaired, misplaced);
  assert.ok(repaired.endsWith(`${threadBlock(aim)}\n`));
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-237#S4
test("a thread without a target reads as before", async () => {
  const thread = await only(around("```\nx\n```", threadBlock()));
  assert.deepEqual([thread.target, thread.found, thread.reason], [undefined, undefined, undefined]);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-238#S1
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-238#S2
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-238#S3
test("a target is found at its stored start, else at the nearest occurrence, else nowhere", () => {
  const find = (code: string, aim: CodeTarget) => findCodeTarget(code, aim);
  assert.deepEqual(find("x ab\nab", target("ab", 1, 2, 1)), { from: 5, to: 7, exact: true });
  // Moved: the nearest occurrence in code points, an emoji counting once.
  assert.deepEqual(find("ab 😀😀😀 | ab", target("ab", 1, 1, 8)), { from: 12, to: 14, exact: false });
  assert.deepEqual(find("ab......ab", target("ab", 1, 1, 4)), { from: 0, to: 2, exact: false });
  // Two occurrences at the same distance: the one after.
  assert.deepEqual(find("ab..ab", target("ab", 1, 1, 3)), { from: 4, to: 6, exact: false });
  // A stored position beyond its line or the block.
  assert.deepEqual(find("ab\ncd", target("ab", 1, 9, 9)), { from: 0, to: 2, exact: false });
  assert.deepEqual(find("one\ntwo", target("e\nt", 1, 1, 3)), { from: 2, to: 5, exact: false });
  assert.equal(find("a b", target("ab")), undefined);
  assert.equal(find("", target("ab")), undefined);
});

/** Documents whose code blocks hold `k1`, `k2`, … in the order the page shows them. */
const SHAPES: Record<string, string> = {
  fence: "```py\nk1\n```\n\n~~~\nk2\n~~~",
  indented: "Text.\n\n    k1",
  directives: "```{code-block} python\n:linenos:\n\nk1\n```\n\n```{code} python\nk2\n```\n\n```{sourcecode} python\nk3\n```\n\n```{code-cell} python\nk4\n```",
  list: "- a\n\n  ```\n  k1\n  ```\n\n- b\n\n  ```\n  k2\n  ```",
  admonition: ":::{note}\n```\nk1\n```\n\n```\nk2\n```\n:::",
  diagrams: "```mermaid\ngraph TD\n```\n\n```{mermaid}\ngraph TD\n```\n\n```{code-block} mermaid\ngraph TD\n```\n\n$$\nx\n$$\n\n```{math}\ny\n```\n\n```{literalinclude} a.py\n```\n\n```\nk1\n```",
  mathFence: "```math\nk1\n```",
  svg: "```svg\n<svg xmlns=\"http://www.w3.org/2000/svg\"><title>t</title></svg>\n```\n\n```svg\nk1\n```",
  grid: "::::{grid} 2\n:::{grid-item-card} T\n```\nk1\n```\n^^^\n```\nk2\n```\n:::\n:::{grid-item}\n```\nk3\n```\n:::\n::::",
  card: ":::{card} Title\n```\nk1\n```\n:::",
  tabs: "::::{tab-set}\n:::{tab-item} A\n```\nk1\n```\n:::\n:::{tab-item} B\n```\nk2\n```\n:::\n::::",
  version: "```{versionadded} 1.0\n~~~\nk1\n~~~\n```\n\n```{deprecated} 2.0\n~~~\nk2\n~~~\n```",
  unknown: "````{no-such-directive}\n```\nhidden\n```\n````\n\n```\nk1\n```",
  table: ":::{list-table}\n* - ```\n    k1\n    ```\n:::",
  footnote: "A note.[^n]\n\n[^n]: Text.\n\n    ```\n    footnote code\n    ```\n\n```\nk1\n```",
  details: "<details>\n<summary>s</summary>\n```\nk1\n```\n</details>",
  detailsBlocks: "<details>\n<summary>s</summary>\n\n```\nk1\n```\n\n</details>",
  rawHtml: "<div><pre><code>raw</code></pre></div>\n\n```\nk1\n```",
  github: "> [!NOTE]\n> ```\n> k1\n> ```",
  dollars: "```sh\nk1\n```",
};

/** The content of the code blocks of the rendered page the page script offers a comment in. */
function pageCodes(html: string): string[] {
  const shown = html
    .replace(/<figure[^>]*class="[^"]*myst-diagram-figure[\s\S]*?<\/figure>/gu, "")
    .replace(/<section[^>]*data-footnotes[\s\S]*?<\/section>/gu, "");
  return [...shown.matchAll(/<pre[^>]*>(?:<span class="myst-code-filename">[^<]*<\/span>)?<code[^>]*>([\s\S]*?)<\/code><\/pre>/gu)]
    .map((match) => match[1]!.replace(/<[^>]*>/gu, "").trim());
}

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-238#S4
test("a block rank names the same code block in the file and on the page", async () => {
  for (const [name, inner] of Object.entries(SHAPES)) {
    const shown = pageCodes((await renderMyst(around(inner, threadBlock()))).html);
    const wanted = [...new Set(inner.match(/\bk\d\b/gu))];
    assert.deepEqual(shown.filter((code) => wanted.includes(code)), wanted, `${name}: ${shown.join(" | ")}`);
    for (const [index, code] of shown.entries()) {
      if (!wanted.includes(code)) continue;
      const thread = await only(around(inner, threadBlock(target(code, index + 1))));
      assert.deepEqual([thread.reason, thread.found], [undefined, { from: 0, to: 2, exact: true }], `${name} ${code}`);
    }
    const past = await only(around(inner, threadBlock(target(wanted[0]!, shown.length + 1))));
    assert.equal(past.found, undefined, `${name}: no code block past the last one`);
  }
});

/** The rendered document without its marker elements and the source line numbers the markers shift. */
const shownHtml = async (source: string): Promise<string> => (await renderMyst(source)).html
  .replace(/<div hidden data-okf-comment-(?:start|end)="t_1"><\/div>/gu, "")
  .replace(/ data-(?:end-|okf-marker-)?line="\d+"/gu, "")
  .trim();

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-226#S8
test("a thread on a code block leaves the rendered code as it was", async () => {
  for (const name of ["fence", "indented", "directives", "list", "admonition"]) {
    const inner = SHAPES[name]!;
    assert.equal(await shownHtml(around(inner, threadBlock(target("k1")))), await shownHtml(`${inner}\n`), name);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-238#S4
test("only the code blocks between the markers of the thread count", async () => {
  // The blocks before and after the markers both hold `k1`; the one between them holds `k2`.
  const outside = "```\nk1\n```\n";
  const between = (aim: CodeTarget): string => `${outside}\n${around("```\nk2\n```", threadBlock(aim))}\n${outside}`;
  assert.deepEqual((await only(between(target("k2")))).found, { from: 0, to: 2, exact: true });
  assert.equal((await only(between(target("k1")))).found, undefined, "the same text outside the markers");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-237#S5
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-226#S8
test("a new thread on a code passage puts the markers around the top-level block and changes no code", async () => {
  for (const [source, line, endLine, block] of [
    ["Before.\n\n```py\nanswer = 42\n```\n\nAfter.\n", 3, 5, 1],
    ["Before.\r\n\r\n:::{note}\r\n```\r\nfirst\r\n```\r\n\r\n```py\r\nanswer = 42\r\n```\r\n:::\r\n", 8, 10, 2],
    ["- item\n\n  ```py\n  answer = 42\n  ```\n", 3, 5, 1],
  ] as const) {
    const aim = codeTargetAt("answer = 42", block, 0, 6);
    const placed = await planNewThread(source, { kind: "block", line, endLine }, {
      id: "t_1", resolved: false, comments: [message("c_1")], target: aim,
    });
    assert.ok("edits" in placed, source);
    const after = applyTextEdits(source, placed.edits);
    const eol = source.includes("\r") ? "\r\n" : "\n";
    assert.ok(after.includes(`${START}${eol}`) && after.includes(END), after);
    assert.equal(after.split(eol).join("").search(/[\r\n]/u), -1);
    for (const original of source.split(eol)) assert.ok(after.split(eol).includes(original), original);
    const thread = await only(after);
    assert.deepEqual([thread.reason, thread.found], [undefined, { from: 0, to: 6, exact: true }], after);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-238#S5
test("the target of an orphaned thread is not resolved", async () => {
  const thread = await only(`\`\`\`\nk1\n\`\`\`\n\n${END}\n\n${threadBlock(target("k1"))}\n`);
  assert.equal(thread.reason, "the start marker is missing");
  assert.equal(thread.found, undefined);
});
