/**
 * The target of a thread on an element of a Mermaid flowchart (CR 696): the block the Studio writes
 * reads back as written, the broken forms are not valid, and each read finds the element again.
 */
import * as assert from "node:assert/strict";
import * as os from "node:os";
import * as path from "node:path";
import { test } from "node:test";

import type { DiagramTarget } from "../../../src/core/comments/diagramTarget";
import { readFlowchart, type FlowElement } from "../../../src/core/comments/flowchartSource";
import { markerText, serializeThreadBlock } from "../../../src/core/comments/inFileFormat";
import { planMarkerRepair } from "../../../src/core/comments/inFileRepair";
import { readThreadSource } from "../../../src/core/comments/inFileSource";
import { planDelete, planReply, planResolve, type DocumentThread } from "../../../src/core/comments/inFileThreads";
import { applyTextEdits } from "../../../src/core/edits/textEdit";
import { renderPreviewDocument } from "../../../src/core/render/renderPipeline";
import { createNodeFileSystem } from "../../../src/node-services/nodeFileSystem";
import { findElements, hasClass, parseHtml, textContent } from "../render/dom";

const ID = "t_9c8d7e6f";
const START = markerText(ID, "start");
const END = markerText(ID, "end");
const COMMENT = { id: "c_1f2e3d4c", author: "Ada", createdAt: "2026-12-25T13:00:00.000Z", body: "Who reviews here?" };

const fence = (source: string): string => `\`\`\`mermaid\n${source}\n\`\`\``;
const flow = (...lines: string[]): string => ["flowchart LR", ...lines.map((line) => `  ${line}`)].join("\n");

/** A document whose markers stand around `blocks`, with the thread block of `target`. */
function document(blocks: string, target: DiagramTarget, eol = "\n"): string {
  const passage = `# Title\n\n${START}\n\n${blocks}\n\n${END}\n\n`.replace(/\n/gu, eol);
  return `${passage}${serializeThreadBlock(ID, false, [COMMENT], eol, target)}${eol}`;
}

type Pick = Partial<FlowElement> & { element: FlowElement["element"] };

/** The target that names the first element of `source` that holds every value of `wanted`. */
function targetOf(source: string, wanted: Pick, diagram = 1): DiagramTarget {
  const element = readFlowchart(source)!.elements
    .find((one) => Object.entries(wanted).every(([name, value]) => one[name as keyof FlowElement] === value));
  assert.ok(element, `no element ${JSON.stringify(wanted)} in ${source}`);
  const { element: kind, id, from, to, start, end, text } = element;
  return {
    kind: "diagram", diagram, element: kind,
    ...(id === undefined ? {} : { id }), ...(from === undefined ? {} : { from, to }),
    start, end, text,
  };
}

async function only(source: string): Promise<DocumentThread> {
  const { threads } = await readThreadSource(source);
  assert.equal(threads.length, 1);
  return threads[0]!;
}

const HOSTILE = flow(
  'A["a --> b </target> & c <!-- 🎉"] -->|"x --> y 🎉"| B{"q & a"}',
  "B e1@-- yes --> C",
  "subgraph one [Group <one> & more]",
  "  C --> D",
  "end",
  "subgraph Untitled words",
  "  E",
  "end",
);

const KINDS: ReadonlyArray<[string, Pick]> = [
  ["a box", { element: "box", id: "A" }],
  ["an arrow without an id of its own", { element: "arrow", from: "A", to: "B" }],
  ["an arrow with an id of its own", { element: "arrow", id: "e1" }],
  ["a subgraph with an id", { element: "subgraph", id: "one" }],
  ["a subgraph without id", { element: "subgraph", text: "Untitled words" }],
];

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-087#S1
for (const [name, wanted] of KINDS) {
  for (const [eolName, eol] of [["LF", "\n"], ["CRLF", "\r\n"]] as const) {
    test(`CR 696 C1: ${name} reads back as written and is found (${eolName})`, async () => {
      const target = targetOf(HOSTILE, wanted);
      const source = document(fence(HOSTILE), target, eol);
      const thread = await only(source);
      assert.equal(thread.reason, undefined);
      assert.deepEqual(thread.target, target);
      assert.equal(thread.element?.text, target.text);
      assert.deepEqual(thread.element?.start, target.start);
      assert.equal(thread.retarget, undefined, "a diagram thread takes no code passage");
    });
  }
}

const VALID = `<target kind="diagram" diagram="1" element="box" id="B" start="2:19" end="2:26">
[Review]
</target>`;
const ARROW = `<target kind="diagram" diagram="1" element="arrow" from="B" to="C" start="3:5" end="3:12">
--&gt;|yes|
</target>`;
const DIAGRAM = flow("A[Request] --> B[Review]", "B -->|yes| C[Merge]");

const prepared = (target: string): string =>
  `${START}\n\n${fence(DIAGRAM)}\n\n${END}\n\n<!-- COMMENT:${ID}:thread\n${target}\n`
  + `<comment id="c_1f2e3d4c" name="Ada" date="2026-12-25T13:00:00.000Z">\nWho?\n</comment>\n-->\n`;

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-087#S1
test("CR 696 C1: the box and the arrow of the written format are found", async () => {
  for (const [target, text] of [[VALID, "[Review]"], [ARROW, "-->|yes|"]] as const) {
    const thread = await only(prepared(target));
    assert.equal(thread.reason, undefined);
    assert.equal(thread.element?.text, text);
    assert.deepEqual(thread.target, { ...thread.target, text, start: thread.element?.start, end: thread.element?.end });
  }
});

const BROKEN: ReadonlyArray<[string, string]> = [
  ["an unknown attribute", VALID.replace('id="B"', 'id="B" colour="red"')],
  ["a repeated attribute", VALID.replace('id="B"', 'id="B" id="B"')],
  ["no rank", VALID.replace(' diagram="1"', "")],
  ["a rank of zero", VALID.replace('diagram="1"', 'diagram="0"')],
  ["no element", VALID.replace(' element="box"', "")],
  ["an unknown element", VALID.replace('element="box"', 'element="node"')],
  ["a box without id", VALID.replace(' id="B"', "")],
  ["an empty id", VALID.replace('id="B"', 'id=""')],
  ["a box with ends", VALID.replace('id="B"', 'id="B" from="A" to="B"')],
  ["an arrow without from", ARROW.replace(' from="B"', "")],
  ["an arrow without to", ARROW.replace(' to="C"', "")],
  ["an arrow with an empty end", ARROW.replace('to="C"', 'to=""')],
  ["no start", VALID.replace(' start="2:19"', "")],
  ["no end", VALID.replace(' end="2:26"', "")],
  ["a line of zero", VALID.replace('start="2:19"', 'start="0:19"')],
  ["a column of zero", VALID.replace('start="2:19"', 'start="2:0"')],
  ["an end before the start", VALID.replace('end="2:26"', 'end="2:18"')],
  ["an empty text", VALID.replace("\n[Review]\n", "\n")],
  ["a text too long", VALID.replace("[Review]", `[${"x".repeat(10_000)}]`)],
];

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-087#S2
test("CR 696 C1: each broken form of a diagram target makes the block not valid", async () => {
  for (const [name, target] of BROKEN) {
    assert.ok(target !== VALID && target !== ARROW, `${name}: the text was changed`);
    const thread = await only(prepared(target));
    assert.equal(thread.reason, "the thread block is not valid", name);
    assert.equal(thread.element, undefined, name);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-087#S3
test("CR 696 C11: Reply, Resolve and Reopen keep the target byte for byte, Delete removes it", async () => {
  for (const eol of ["\n", "\r\n"]) {
    const target = targetOf(DIAGRAM, { element: "box", id: "B" });
    let source = document(fence(DIAGRAM), target, eol);
    const written = source.slice(source.indexOf("<target"), source.indexOf("</target>"));
    const reply = planReply(source, await only(source), { ...COMMENT, id: "c_00000001", body: "me" });
    assert.ok(Array.isArray(reply));
    source = applyTextEdits(source, reply);
    for (const resolved of [true, false]) {
      source = applyTextEdits(source, planResolve(source, await only(source), resolved));
      assert.ok(source.includes(written));
      assert.deepEqual((await only(source)).target, target);
    }
    assert.ok(!applyTextEdits(source, planDelete(source, await only(source))).includes("<target"));
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-087#S3
test("CR 696 C11: the marker repair keeps the target byte for byte", async () => {
  const target = targetOf(DIAGRAM, { element: "box", id: "B" });
  const block = serializeThreadBlock(ID, false, [COMMENT], "\n", target);
  // A start marker at the end of the text line before a heading: an old form, which the next save moves.
  const misplaced = `Text.${START}\n\n## Title here${END}\n\n${fence(DIAGRAM)}\n\n${block}\n`;
  const edits = await planMarkerRepair(misplaced);
  assert.notDeepEqual(edits, []);
  const repaired = applyTextEdits(misplaced, edits);
  assert.ok(repaired.includes(block));
  assert.deepEqual((await only(repaired)).target, target);
});

/** The element a target made on `before` is found as, once the diagram reads `after`. */
async function after(before: string, wanted: Pick, now: string): Promise<FlowElement | undefined> {
  const thread = await only(document(fence(now), targetOf(before, wanted)));
  assert.equal(thread.reason, undefined, "a lost element never orphans its thread");
  return thread.element;
}

const at = (element: FlowElement | undefined): string | undefined =>
  element && `${element.start.line}:${element.start.column} ${element.text}`;

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-088#S1
test("CR 696 C4: a box is found by its id: moved line, changed label", async () => {
  const before = flow("A[Request] --> B[Review]");
  assert.equal(at(await after(before, { element: "box", id: "B" }, flow("X --> Y", "A --> B[Review]"))), "3:10 [Review]");
  assert.equal(at(await after(before, { element: "box", id: "B" }, flow("A --> B[Second look]"))), "2:10 [Second look]");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-088#S2
test("CR 696 C4: a renamed box is found by its label; of two same labels the nearest, then the one after", async () => {
  const before = flow("B[Review]");
  assert.equal((await after(before, { element: "box", id: "B" }, flow("R[Review]")))?.id, "R");
  assert.equal((await after(before, { element: "box", id: "B" }, flow("X[Review]", "Y[Other]", "Z[Review]")))?.id, "X");
  // Both labels stand the same distance from where the target stood: the one after is taken.
  const stored = targetOf("flowchart LR\n%%.\n%%.\nB[Go]", { element: "box", id: "B" });
  const tie = ["flowchart LR", "P[Go]", "%%.", "%%.", "Q[Go]"];
  const chart = readFlowchart(tie.join("\n"))!;
  const [first, second] = chart.elements.map((element) => element.offset);
  const half = (first! + second!) / 2;
  assert.ok(Number.isInteger(half), `${first} and ${second} have a middle`);
  const column = half - chart.offsetOf({ line: 3, column: 1 }) + 1;
  const target = { ...stored, id: "gone", start: { line: 3, column }, end: { line: 3, column: column + 3 } };
  assert.equal((await only(document(fence(tie.join("\n")), target))).element?.id, "Q");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-088#S2
test("CR 696 C4: a subgraph without id is found by its title when its line moved", async () => {
  const before = flow("subgraph Two words", "  A", "end");
  const found = await after(before, { element: "subgraph" }, flow("X", "Y", "subgraph Two words", "  A", "end"));
  assert.equal(at(found), "4:12 Two words");
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-088#S3
test("CR 696 C4: of parallel arrows the one with the text, then the nearest; a changed text names none", async () => {
  const before = flow("A -->|yes| B", "A -->|no| B");
  const no: Pick = { element: "arrow", text: "-->|no|" };
  assert.equal(at(await after(before, no, flow("A -->|no| B", "A -->|yes| B"))), "2:5 -->|no|");
  assert.equal(at(await after(before, no, flow("A -->|no| B", "A -->|yes| B", "A -->|no| B"))), "2:5 -->|no|");
  assert.equal(await after(before, no, flow("A -->|yes| B", "A -->|never| B")), undefined);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-088#S4
test("CR 696 C4: a renamed arrow end is found by a link text with a label, not by a bare link", async () => {
  for (const link of ["-->|yes|", "-- yes -->", "==>|yes|", "== yes ==>", "-.->|yes|", "-. yes .->"]) {
    const found = await after(flow(`A ${link} B`), { element: "arrow" }, flow(`A ${link} Other`));
    assert.equal(found?.to, "Other", link);
  }
  const two = flow("A -->|yes| C", "C", "A -->|yes| D");
  assert.equal((await after(flow("A -->|yes| B"), { element: "arrow" }, two))?.to, "C");
  assert.equal(await after(flow("A --> B"), { element: "arrow" }, flow("A --> Other")), undefined);
  assert.equal(await after(flow("A -->|yes| B"), { element: "arrow" }, flow("A -->|no| Other")), undefined);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-088#S5
test("CR 696 C4: a deleted element, a diagram of another kind and another diagram give no element", async () => {
  const before = flow("A[Request] --> B[Review]");
  const box: Pick = { element: "box", id: "B" };
  assert.equal(await after(before, box, flow("A[Request]")), undefined);
  assert.equal(await after(before, box, "mindmap\n  B[Review]"), undefined);
  // The same element stands in the second diagram: the first one is the only one looked at.
  const blocks = `${fence(flow("A[Request]"))}\n\n${fence(before)}`;
  assert.equal((await only(document(blocks, targetOf(before, box)))).element, undefined);
  // A rank that names no diagram.
  assert.equal((await only(document(fence(before), targetOf(before, box, 2)))).element, undefined);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-087#S4
test("CR 696 C4: the rank counts the diagrams written between the markers, of every kind and of a file, and no code block", async () => {
  const chart = flow("B[Review]");
  const target = targetOf(chart, { element: "box", id: "B" }, 3);
  const code = "```js\nconst a = 1;\n```";
  const file = "![a](flow.mmd)";
  const empty = "```{mermaid}\n```";
  const other = "```plantuml\nA -> B\n```";
  for (const second of [fence(chart), `\`\`\`{mermaid}\n:width: 50%\n\n${chart}\n\`\`\``, `\`\`\`{code-block} mermaid\n${chart}\n\`\`\``]) {
    const blocks = [code, file, empty, other, second].join("\n\n");
    assert.equal((await only(document(blocks, target))).element?.id, "B", second);
    // The second diagram is the PlantUML one, whose participant B is listed since CR 733.
    assert.equal((await only(document(blocks, { ...target, diagram: 2 }))).element?.name, "box:B", second);
    assert.equal((await only(document(blocks, { ...target, diagram: 4 }))).element, undefined, second);
  }
});

/** The lines of the source panel of the first diagram the preview renders from `source`. */
async function panelLines(source: string): Promise<string[]> {
  const rendered = await renderPreviewDocument({
    files: createNodeFileSystem(),
    document: { uri: { scheme: "file", fsPath: path.join(os.tmpdir(), "panel.md") }, languageId: "markdown", version: 1, getText: () => source },
    workspaceRoot: os.tmpdir(),
    requestId: 1,
    isWorkspaceTrusted: () => true,
    plantUmlEngine: "builtin",
  });
  const panel = findElements(parseHtml(rendered.html), (element) => hasClass(element, "myst-diagram-source"))[0];
  assert.ok(panel, rendered.html);
  return textContent(findElements(panel, (element) => element.tagName === "code")[0]!).split("\n");
}

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-087#S5
test("CR 696: positions count the source the panel shows, blank lines at its start included in a fence only", async () => {
  const chart = "flowchart LR\n  a[Same]\n  b[Same]\n  c[Same]";
  const forms: ReadonlyArray<[string, string, number]> = [
    ["a fence with blank lines at its start", `\`\`\`mermaid\n\n\n${chart}\n\`\`\``, 5],
    ["a directive with blank lines at its start", `\`\`\`{mermaid}\n\n\n${chart}\n\`\`\``, 3],
    ["a directive with blank lines after its options", `\`\`\`{mermaid}\n:width: 50%\n\n\n${chart}\n\`\`\``, 3],
    ["a colon directive", `:::{mermaid}\n\n${chart}\n:::`, 3],
    ["a code-block directive", `\`\`\`{code-block} mermaid\n\n\n${chart}\n\`\`\``, 3],
  ];
  for (const [name, block, line] of forms) {
    const lines = await panelLines(`# Title\n\n${block}\n`);
    assert.equal(lines.indexOf("  b[Same]") + 1, line, `${name}: the panel`);
    // The id is gone and three boxes have the text: the position alone picks the second.
    const target: DiagramTarget = {
      kind: "diagram", diagram: 1, element: "box", id: "gone", start: { line, column: 4 }, end: { line, column: 9 }, text: "[Same]",
    };
    const found = (await only(document(block, target))).element;
    assert.equal(found?.id, "b", name);
    assert.deepEqual(found?.start, target.start, name);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-088#S4
test("CR 696 C4: a link text that reads as an id after a space is a label, as Mermaid draws it", async () => {
  for (const link of ["--e@f-->", "--e@f---", "==e@f==>", "-.e@f.->"]) {
    const [arrow] = readFlowchart(flow(`A ${link} B`))!.elements.filter((element) => element.element === "arrow");
    assert.equal(arrow?.text, link);
    assert.equal(arrow?.id, undefined, link);
    assert.equal((await after(flow(`A ${link} B`), { element: "arrow" }, flow(`A ${link} Other`)))?.to, "Other", link);
  }
});
