/**
 * A new comment on one element of a flowchart, and Set target on one, on the host side (CR 698), and
 * of a sequence, class, state or ER diagram (CR 731): what each writes, what it refuses, and how the
 * element is followed while the box is open.
 */

import * as assert from "node:assert/strict";
import { test } from "node:test";

import { codeTargetAt } from "../../src/core/comments/codeTarget";
import { type DiagramTarget, diagramTargetOf } from "../../src/core/comments/diagramTarget";
import type { ImageTarget } from "../../src/core/comments/imageTarget";
import { markerText, serializeThreadBlock } from "../../src/core/comments/inFileFormat";
import { readThreadSource } from "../../src/core/comments/inFileSource";
import { readDiagram } from "../../src/core/comments/readDiagram";
import {
  COMMENT_PASSAGE_CHANGED_ALERT as CHANGED,
  COMMENT_PASSAGE_UNSURE_ALERT as UNSURE,
} from "../../src/core/protocol/commentMessages";
import { answers, type Box, change, conflicts, createMessage, openBox, render, saves, shown } from "./boxHarness";
import { lastThreads, postNow, results } from "./commentHarness";

const AGAIN = "The document changed meanwhile. Try again.";
const FLOW = "flowchart LR\n  A[Request] --> B[Review]\n  B -->|yes| C\n  subgraph g1 [Group one]\n    D\n  end";
const fence = (body = FLOW): string => `\`\`\`mermaid\n${body}\n\`\`\``;
const SOURCE = `# Title\n\n${fence()}\n\nAfter.\n`;

/** The target of the element of `body` whose source text is `text`, as the page sends it. */
function element(text: string, body = FLOW, diagram = 1): DiagramTarget {
  const found = readDiagram(body)!.elements.find((one) => one.text === text);
  assert.ok(found, text);
  return diagramTargetOf(found, diagram);
}

/** The lines of the figure of the diagram written `fenced` in `source`, its last one. */
function figure(source: string, fenced: string) {
  const line = source.slice(0, source.lastIndexOf(fenced)).split("\n").length;
  return { kind: "block", line, endLine: line + fenced.split("\n").length - 1 };
}

const picking = (target: DiagramTarget, fenced = fence()) => (source: string) => ({
  selection: figure(source, fenced) as unknown as Record<string, unknown>,
  target: { ...target } as unknown as Record<string, unknown>,
});

const threadOf = async (box: Pick<Box, "document">) => (await readThreadSource(box.document.getText())).threads[0]!;

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-091#S3
test("a comment on an element writes the markers around its diagram and a target, in one undo step", async () => {
  for (const [text, kind] of [["[Review]", "box"], ["-->|yes|", "arrow"], ["[Group one]", "subgraph"], ["D", "box"]] as const) {
    const box = await openBox(SOURCE, picking(element(text)));
    await saves(box, fence());
    const thread = await threadOf(box);
    assert.deepEqual([thread.target, thread.element?.element], [element(text), kind], text);
    assert.ok(box.document.getText().includes(fence()), "the diagram is unchanged");
    render(box);
    await postNow(box.s, box.preview);
    assert.equal(lastThreads(box.s)[0]!.targetNotFound, undefined, text);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-091#S6
test("a diagram of a directive, a list item or a note takes a comment, its rank counted in its own block", async () => {
  const other = fence("flowchart TB\n  X --> Y");
  const directive = "```{mermaid}\n:caption: One\n\n" + FLOW + "\n```";
  const note = `::::{note}\n${other}\n\n${fence()}\n::::`;
  const item = `- one\n\n${fence().replace(/^/gmu, "  ")}`;
  const html = `<div>\n\n${other}\n\n${fence()}\n\n</div>`;
  const cases: Array<[name: string, block: string, aimed: string, sent: number, written: number]> = [
    ["directive", directive, directive, 1, 1],
    ["note", note, fence(), 2, 2],
    ["list item", item, fence().replace(/^/gmu, "  "), 1, 1],
    ["raw HTML", html, fence(), 2, 1],
  ];
  for (const [name, block, aimed, sent, written] of cases) {
    const source = `# Title\n\n${block}\n\nAfter.\n`;
    const box = await openBox(source, picking(element("[Review]", FLOW, sent), aimed));
    await box.s.send("previewCommentCreate", createMessage(box), box.preview);
    assert.deepEqual(answers(box.s).map(({ ok, reason }) => [ok, reason]), [[true, undefined]], name);
    const thread = await threadOf(box);
    assert.deepEqual([thread.target?.kind === "diagram" && thread.target.diagram, thread.element?.id], [written, "B"], name);
    assert.ok(box.document.getText().includes(aimed), "the diagram is unchanged");
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-091#S7
test("an element that is not at its positions, or that cannot be written, changes nothing", async () => {
  const box = element("[Review]");
  const cases: Array<[name: string, target: DiagramTarget, extra?: Record<string, unknown>]> = [
    ["another id", { ...box, id: "Z" }],
    ["another text", { ...box, text: "[Reviews]" }],
    ["other positions", { ...box, start: { line: 2, column: 1 } }],
    ["no diagram of that rank", { ...box, diagram: 2 }],
  ];
  for (const [name, target] of cases) {
    const refused = await openBox(SOURCE, picking(target));
    await conflicts(refused, UNSURE);
    assert.equal(refused.document.getText(), SOURCE, name);
  }
  // Another diagram type holds no element.
  const mindmap = fence("mindmap\n  B[Review]");
  await conflicts(await openBox(`# Title\n\n${mindmap}\n`, picking(box, mindmap)), UNSURE);
  const editing = await openBox(SOURCE, picking(box));
  editing.preview.edits.active = true;
  await editing.s.send("previewCommentCreate", createMessage(editing), editing.preview);
  assert.deepEqual(results(editing.s), [[false, "Save or cancel the open Markdown edit before changing a thread."]]);
  assert.equal(editing.document.getText(), SOURCE);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-084#S5
test("an element picked before the document changed is followed to where it stands now", async () => {
  for (const [name, text, changed] of [
    ["lines added above", "[Review]", SOURCE.replace("# Title", "# Title\n\nNew words.")],
    ["another line of the diagram", "[Review]", SOURCE.replace("B -->|yes| C", "B -->|no| C")],
    ["a line added in the diagram", "[Group one]", SOURCE.replace("  B -->|yes| C", "  X --> Y\n  B -->|yes| C")],
    ["a diagram added above", "-->|yes|", SOURCE.replace("# Title", `# Title\n\n${fence("flowchart TB\n  X --> Y")}`)],
  ] as const) {
    const box = await openBox(SOURCE, picking(element(text)));
    await change(box, changed);
    render(box);
    await box.s.send("previewCommentCreate", createMessage(box), box.preview);
    assert.deepEqual(answers(box.s).map(({ ok, reason }) => [ok, reason]), [[true, undefined]], name);
    const thread = await threadOf(box);
    assert.equal(thread.element?.text, text, name);
    assert.equal(thread.target?.kind === "diagram" && thread.target.diagram, 1, name);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-084#S5
test("an element that changed, or whose id or end was renamed, is a conflict that writes nothing", async () => {
  for (const [name, text, changed, alert] of [
    ["its text", "[Review]", SOURCE.replace("[Review]", "[Check]"), CHANGED],
    ["only its id", "[Review]", SOURCE.replace("B[Review]", "E[Review]"), CHANGED],
    ["an end of an arrow with a label", "-->|yes|", SOURCE.replace("|yes| C", "|yes| E"), CHANGED],
    ["an end of an arrow", "-->", SOURCE.replace("A[Request] -->", "E[Request] -->"), CHANGED],
    ["the diagram removed", "[Review]", "# Title\n\nAfter.\n", CHANGED],
  ] as const) {
    const box = await openBox(SOURCE, picking(element(text)));
    await change(box, changed);
    render(box);
    await conflicts(box, alert);
    assert.equal(box.document.getText(), changed, name);
  }
});

const MESSAGES = [{ id: "c_1", author: "Ada", createdAt: "2026-12-25T13:00:00Z", body: "Who reviews here?" }];
/** A document whose markers of thread t_1 wrap `inside`, its target `target` if any. */
const wrapped = (inside: string, target?: DiagramTarget | ImageTarget | ReturnType<typeof codeTargetAt>): string => [
  "# Title", "", markerText("t_1", "start"), "", inside, "", markerText("t_1", "end"), "",
  serializeThreadBlock("t_1", false, MESSAGES, "\n", target), "", `${fence("flowchart TB\n  X[Out] --> Y")}`, "",
].join("\n");

async function move(source: string, target: DiagramTarget) {
  const { s, document, preview } = shown(source);
  await s.send("previewCommentRetarget", { threadId: "t_1", revision: document.revision, target }, preview);
  return { s, document, preview };
}

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-092#S2
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-064#S10
test("Set target writes the target alone: it moves a found one, replaces a lost one, narrows a thread on a whole diagram", async () => {
  const lost: DiagramTarget = { ...element("[Review]"), id: "Z", text: "[Gone]" };
  for (const [name, source] of [
    ["found", wrapped(fence(), element("[Review]"))],
    ["lost", wrapped(fence(), lost)],
    ["whole diagram", wrapped(fence())],
    ["a note with code around it, already on an element", wrapped(`::::{note}\n${fence()}\n\n\`\`\`py\nx = 1\n\`\`\`\n::::`, lost)],
  ] as const) {
    const aim = element("[Group one]");
    const { s, document, preview } = await move(source, aim);
    assert.deepEqual(results(s), [[true, undefined]], name);
    const [thread] = (await readThreadSource(document.getText())).threads;
    assert.deepEqual(thread!.target, aim, name);
    const without = (text: string) => text.replace(/<target [\s\S]*?<\/target>\n/u, "");
    assert.equal(without(document.getText()), without(source), "only the target changed");
    assert.equal(s.store.applied.length, 1);
    s.controller.clear(preview);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-092#S3
test("the page is told when a thread without a target wraps one diagram and nothing else", async () => {
  for (const [name, inside, expected] of [
    ["one diagram", fence(), true],
    ["a diagram and a paragraph", `Words.\n\n${fence()}`, undefined],
    ["two diagrams", `${fence()}\n\n${fence()}`, undefined],
  ] as const) {
    const { s, preview } = shown(wrapped(inside));
    await postNow(s, preview);
    assert.equal(lastThreads(s)[0]!.wrapsOneDiagram, expected, name);
    s.controller.clear(preview);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-092#S4
test("Set target on an element is refused, and writes nothing, for a thread or an element that cannot take it", async () => {
  const aim = element("[Review]");
  const picture: ImageTarget = { kind: "image", image: 1, src: "a.png", frames: [{ x: 1, y: 1, width: 9, height: 9 }] };
  const onPicture = wrapped(`![A](a.png)\n\n${fence()}`, picture);
  assert.equal((await readThreadSource(onPicture)).threads[0]!.target?.kind, "image", "the thread is read as a picture one");
  for (const [name, source, target] of [
    ["a code target", wrapped(`\`\`\`py\nx = 1\n\`\`\`\n\n${fence()}`, codeTargetAt("x = 1", 1, 0, 1)), aim],
    ["a picture target", onPicture, aim],
    ["a thread on text", wrapped(`Words.\n\n${fence()}`), aim],
    ["a diagram outside the markers", wrapped(fence(), aim), element("[Out]", "flowchart TB\n  X[Out] --> Y", 2)],
    ["an element that is not there", wrapped(fence(), aim), { ...aim, id: "Z" }],
  ] as const) {
    const { s, document } = await move(source, target);
    assert.deepEqual(results(s), [[false, AGAIN]], name);
    assert.equal(document.getText(), source, name);
  }
});

/**
 * For each type: a diagram, the source texts of a box, an arrow and a group of it, a statement that
 * moves them down, and a change of the text and of the id or an end of one of them.
 */
const TYPES = [
  { type: "sequence", body: "sequenceDiagram\n  box Team\n    participant A as Alice\n    participant B\n  end\n  A->>B: Hello",
    texts: ["as Alice", ": Hello", "Team"], above: "  participant Z",
    changes: [[": Hello", ": Hello", ": Howdy"], ["as Alice", "participant A as", "participant Y as"], [": Hello", "A->>B", "A->>C"]] },
  { type: "class", body: "classDiagram\n  namespace Shapes {\n    class Square[\"A square\"]\n    class Circle\n  }\n  Square --> Circle : turns into",
    texts: ["[\"A square\"]", ": turns into", "Shapes"], above: "  class Zed",
    changes: [[": turns into", ": turns into", ": becomes"], ["[\"A square\"]", "class Square[", "class Cube["], [": turns into", "> Circle", "> Disc"]] },
  { type: "state", body: "stateDiagram-v2\n  W : Waiting\n  state Comp {\n    a --> b : go\n  }",
    texts: [": Waiting", ": go", "Comp"], above: "  y --> z",
    changes: [[": go", ": go", ": stop"], [": Waiting", "W :", "V :"], [": go", "--> b", "--> c"]] },
  { type: "ER", body: "erDiagram\n  subgraph g1 [Sales]\n    p[Person]\n  end\n  p ||--o{ ORDER : places",
    texts: ["[Person]", ": places", "[Sales]"], above: "  X ||--|| Y : owns",
    changes: [[": places", ": places", ": sends"], ["[Person]", "p[", "q["], [": places", "o{ ORDER", "o{ INVOICE"]] },
] as const;

const typed = (body: string): string => `# Title\n\n${fence(body)}\n\nAfter.\n`;
/** `source` with `statement` written right under the first line of its diagram. */
const lower = (source: string, statement: string): string =>
  source.replace(/(```mermaid\n[^\n]*\n)/u, `$1${statement}\n`);

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-091#S3
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-091#S7
test("CR 731 C6: a comment on a box, an arrow and a group of each type writes only markers and a thread, or nothing", async () => {
  for (const { type, body, texts } of TYPES) {
    const source = typed(body);
    for (const [index, kind] of (["box", "arrow", "subgraph"] as const).entries()) {
      const aim = element(texts[index]!, body);
      const box = await openBox(source, picking(aim, fence(body)));
      await saves(box, fence(body));
      const thread = await threadOf(box);
      assert.deepEqual([thread.target, thread.element?.element], [aim, kind], `${type} ${kind}`);
      assert.ok(box.document.getText().includes(fence(body)), `${type}: the diagram is unchanged`);
      render(box);
      await postNow(box.s, box.preview);
      assert.equal(lastThreads(box.s)[0]!.targetNotFound, undefined, `${type} ${kind}`);

      const refused = await openBox(source, picking({ ...aim, text: `${aim.text}x` }, fence(body)));
      await conflicts(refused, UNSURE);
      assert.equal(refused.document.getText(), source, `${type} ${kind}`);
    }
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-092#S2
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-092#S4
test("CR 731 C6: Set target on an element of each type writes the target alone, or nothing", async () => {
  for (const { type, body, texts } of TYPES) {
    for (const [index, kind] of (["box", "arrow", "subgraph"] as const).entries()) {
      const aim = element(texts[index]!, body);
      const source = wrapped(fence(body), { ...aim, text: "[Gone]", id: "Gone" });
      const { s, document, preview } = await move(source, aim);
      assert.deepEqual(results(s), [[true, undefined]], `${type} ${kind}`);
      assert.deepEqual((await readThreadSource(document.getText())).threads[0]!.target, aim, `${type} ${kind}`);
      const without = (text: string) => text.replace(/<target [\s\S]*?<\/target>\n/u, "");
      assert.equal(without(document.getText()), without(source), "only the target changed");
      assert.equal(s.store.applied.length, 1);
      s.controller.clear(preview);

      const refused = await move(source, { ...aim, text: `${aim.text}x` });
      assert.deepEqual(results(refused.s), [[false, AGAIN]], `${type} ${kind}`);
      assert.equal(refused.document.getText(), source, `${type} ${kind}`);
    }
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-084#S5
test("CR 731 C18: the diagram of each type changed while the box is open: a moved element is followed, a changed one refused", async () => {
  for (const { type, body, texts, above, changes } of TYPES) {
    const source = typed(body);
    for (const text of texts) {
      const box = await openBox(source, picking(element(text, body), fence(body)));
      const changed = lower(source, above);
      await change(box, changed);
      render(box);
      await box.s.send("previewCommentCreate", createMessage(box), box.preview);
      assert.deepEqual(answers(box.s).map(({ ok, reason }) => [ok, reason]), [[true, undefined]], `${type} ${text}`);
      const thread = await threadOf(box);
      const now = element(text, changed.split("```mermaid\n")[1]!.split("\n```")[0]!);
      assert.deepEqual(thread.target, now, `${type} ${text}: saved at its new place`);
    }
    for (const [text, from, to] of changes) {
      const box = await openBox(source, picking(element(text, body), fence(body)));
      const edited = source.replace(from, to);
      assert.notEqual(edited, source, `${type} ${text}`);
      await change(box, edited);
      render(box);
      await conflicts(box, CHANGED);
      assert.equal(box.document.getText(), edited, `${type} ${text}`);
    }
  }
});
