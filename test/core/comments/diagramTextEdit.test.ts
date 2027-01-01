/**
 * The edits that write a new label on a box or an arrow of a Mermaid diagram (CR 753): each written
 * form of each diagram type, what is refused with the document left as it was, and the threads that
 * keep their element.
 */
import * as assert from "node:assert/strict";
import { test } from "node:test";

import type { DiagramElement } from "../../../src/core/comments/diagramSource";
import { diagramTargetOf } from "../../../src/core/comments/diagramTarget";
import { EMPTY_DIAGRAM_TEXT, planDiagramText, UNWRITABLE_DIAGRAM_TEXT } from "../../../src/core/comments/diagramTextEdit";
import { markerText, serializeThreadBlock } from "../../../src/core/comments/inFileFormat";
import { readThreadSource } from "../../../src/core/comments/inFileSource";
import { readDiagram } from "../../../src/core/comments/readDiagram";
import { applyTextEdits } from "../../../src/core/edits/textEdit";
import { STALE_REQUEST } from "../../../src/core/protocol/staleRequest";

const lines = (...all: string[]): string => all.join("\n");

/** `box A`, `arrow A>B`, `arrow A>B#2` for the second arrow between the same ends. */
function element(diagram: string, wanted: string): DiagramElement {
  const [kind, written] = [wanted.slice(0, wanted.indexOf(" ")), wanted.slice(wanted.indexOf(" ") + 1)];
  const [name, rank] = written.split("#");
  const found = readDiagram(diagram)!.elements.filter((one) =>
    one.element === kind && (one.from === undefined ? one.id : `${one.from}>${one.to}`) === name)[Number(rank ?? 1) - 1];
  assert.ok(found, wanted);
  return found;
}

/** The diagram once `wanted` is labelled `text`, or the refusal. */
async function labelled(diagram: string, wanted: string, text: string): Promise<string> {
  const source = `# T\n\n\`\`\`mermaid\n${diagram}\n\`\`\`\n`;
  const plan = await planDiagramText(source, {
    line: 3, endLine: source.split("\n").length - 1, target: diagramTargetOf(element(diagram, wanted), 1), text,
  });
  if ("refused" in plan) return plan.refused;
  const written = applyTextEdits(source, plan.edits);
  return written.slice("# T\n\n```mermaid\n".length, -"\n```\n".length);
}

/** Each case: the element, and the one line of the diagram its new label changes, before and after. */
async function each(header: string, cases: ReadonlyArray<readonly [wanted: string, before: string, after: string, text?: string]>): Promise<void> {
  for (const [wanted, before, after, text = "New text"] of cases) {
    assert.equal(await labelled(`${header}\n${before}`, wanted, text), `${header}\n${after}`, `${header}: ${wanted} in ${before}`);
  }
}

// @tests_req SwRS-MDOKFSTUDIO-EDIT-142#S5
// @tests_req SwRS-MDOKFSTUDIO-EDIT-142#S6
test("CR 753 C1 C13: every written form of a flowchart label", async () => {
  await each("flowchart TD", [
    ["box A", "  A[Old] --> B", "  A[New text] --> B"],
    ["box A", "  A([ Old ])", "  A([ New text ])"],
    ["box A", "  A[\"Old (1)\"] --> B", "  A[\"New text\"] --> B"],
    ["box A", "  A[\"`**Old**`\"]", "  A[\"`New text`\"]"],
    ["box A", "  A@{ shape: rect, label: \"Old\" }", "  A@{ shape: rect, label: \"New text\" }"],
    ["box A", "  A@{ label: 'Old', shape: rect }", "  A@{ label: \"New text\", shape: rect }"],
    ["box A", "  A@{ label: \"\" }", "  A@{ label: \"New text\" }"],
    ["box A", "  A --> B", "  A[\"New text\"] --> B"],
    ["box B", "  A --> B", "  A --> B[\"New text\"]"],
    ["box A", "  A@{ shape: rect }", "  A@{ shape: rect, label: \"New text\" }"],
    ["box A", "  A:::loud --> B", "  A[\"New text\"]:::loud --> B"],
    ["box A", "  A[Old]\n  A --> B\n  A[Later]", "  A[Old]\n  A --> B\n  A[New text]"],
    ["arrow A>B", "  A -->|go| B", "  A -->|New text| B"],
    ["arrow A>B", "  A -->|\"go (now)\"| B", "  A -->|\"New text\"| B"],
    ["arrow A>B", "  A -- go --> B", "  A -- New text --> B"],
    ["arrow A>B", "  A == go ==> B", "  A == New text ==> B"],
    ["arrow A>B", "  A -. \"go\" .-> B", "  A -. \"New text\" .-> B"],
    ["arrow A>B#2", "  A -->|go| B\n  A -->|no| B", "  A -->|go| B\n  A -->|New text| B"],
    ["arrow A>B", "  A -- go --> B", "  A -- \"f(x) -> y\" --> B", "f(x) -> y"],
  ]);
  const multiline = lines("flowchart TD", "  A@{", "    shape: rect", "  }");
  assert.equal(await labelled(multiline, "box A", "New text"), lines("flowchart TD", "  A@{", "    label: \"New text\"", "    shape: rect", "  }"));
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-142#S5
// @tests_req SwRS-MDOKFSTUDIO-EDIT-142#S6
test("CR 753 C1 C13: every written form of a sequence label", async () => {
  await each("sequenceDiagram", [
    ["box A", "  participant A as Old\n  A->>B: hi", "  participant A as New text\n  A->>B: hi"],
    ["box A", "  participant A as wrap: Old\n  A->>A: hi", "  participant A as wrap: New text\n  A->>A: hi"],
    ["box A", "  participant A\n  A->>A: hi", "  participant A as New text\n  A->>A: hi"],
    ["box A", "  actor A\n  A->>A: hi", "  actor A as New text\n  A->>A: hi"],
    ["box A", "  participant A@{ \"type\": \"database\", \"alias\": \"Old\" }\n  A->>A: hi",
      "  participant A@{ \"type\": \"database\", \"alias\": \"New text\" }\n  A->>A: hi"],
    ["box A", "  participant A@{ \"type\": \"database\" }\n  A->>A: hi", "  participant A@{ \"type\": \"database\" } as New text\n  A->>A: hi"],
    ["box B", "  A->>B: hi\n  B-->>A: ho", "  A->>B: hi\n  participant B as New text\n  B-->>A: ho"],
    // `activate` creates no participant: the label is written after the statement that does.
    ["box B", "  activate B\n  A->>B: hi\n  deactivate B", "  activate B\n  A->>B: hi\n  participant B as New text\n  deactivate B"],
    ["box B", "  rect red\n    activate B\n  end\n  A->>B: hi", "  rect red\n    activate B\n  end\n  A->>B: hi\n  participant B as New text"],
    ["box B", "  link B: Docs @ url\n  A->>B: hi", "  link B: Docs @ url\n  participant B as New text\n  A->>B: hi"],
    ["arrow A>B", "  A->>B: Old words", "  A->>B: New text"],
    ["arrow A>B", "  A->>+B:wrap:Old", "  A->>+B:wrap:New text"],
    ["arrow A>B#2", "  A->>B: one\n  A->>B: two", "  A->>B: one\n  A->>B: New text"],
  ]);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-142#S5
// @tests_req SwRS-MDOKFSTUDIO-EDIT-142#S6
test("CR 753 C1 C13: every written form of a class, state and ER label", async () => {
  await each("classDiagram", [
    ["box A", "  class A[\"Old\"]\n  A --> B", "  class A[\"New text\"]\n  A --> B"],
    ["box A", "  class A\n  A --> B", "  class A[\"New text\"]\n  A --> B"],
    ["box A", "  class A {\n    +int x\n  }", "  class A[\"New text\"] {\n    +int x\n  }"],
    ["box A", "  class A[\"\"]", "  class A[\"New text\"]"],
    ["box B", "  A --> B\n  A --> C", "  A --> B\n  class B[\"New text\"]\n  A --> C"],
    ["box A", "  A : +int x", "  A : +int x\n  class A[\"New text\"]"],
    ["arrow A>B", "  A --> B : uses", "  A --> B : New text"],
  ]);
  await each("stateDiagram-v2", [
    ["box s", "  s : Old\n  s --> t", "  s : New text\n  s --> t"],
    ["box s", "  state \"Old\" as s\n  s --> t", "  state \"New text\" as s\n  s --> t"],
    ["box s", "  s --> t", "  s --> t\n  state \"New text\" as s"],
    ["box t", "  state P {\n    s --> t\n  }", "  state P {\n    s --> t\n    state \"New text\" as t\n  }"],
    ["box s", "  note right of s\n    text\n  end note", "  note right of s\n    text\n  end note\n  state \"New text\" as s"],
    ["arrow s>t", "  s --> t : go", "  s --> t : New text"],
  ]);
  await each("erDiagram", [
    ["box p", "  p[\"Old\"]", "  p[\"New text\"]"],
    ["box p", "  p[Old]", "  p[\"New text\"]"],
    ["box p", "  p[Old]", "  p[New]", "New"],
    ["box A", "  A {\n    int x\n  }", "  A[\"New text\"] {\n    int x\n  }"],
    ["box B", "  A ||--o{ B : has\n  A ||--o{ C : has", "  A ||--o{ B : has\n  B[\"New text\"]\n  A ||--o{ C : has"],
    ["arrow A>B", "  A ||--o{ B : has", "  A ||--o{ B : \"New text\""],
    ["arrow A>B", "  A ||--o{ B : has", "  A ||--o{ B : owns", "owns"],
    ["arrow A>B", "  A ||--o{ B : \"has many\"", "  A ||--o{ B : \"New text\""],
  ]);
});

/** What the grammars give a meaning to. */
const HARD = ["a \"b\"", "a ] b [", "a | b", "a; b", "a # b", "a #x; b", "a: b :: c:", "end", "x --> y", "<b>&amp;</b>", "a\\nb",
  "100%% {yes}", "wrap: it", "`tick`", "\"`md`\"", "a~T~", "o'clock (1)", "one<br/>two", "é 🎉"];

// @tests_req SwRS-MDOKFSTUDIO-EDIT-142#S5
test("CR 753 C2: a grammar character is written so that the diagram reads it back, or is refused", async () => {
  const positions = [
    ["flowchart TD\n  A[Old] --> B", "box A"],
    ["flowchart TD\n  A -->|go| B", "arrow A>B"],
    ["flowchart TD\n  A -- go --> B", "arrow A>B"],
    ["flowchart TD\n  A@{ label: \"Old\" }", "box A"],
    ["sequenceDiagram\n  participant A as Old\n  A->>A: hi", "box A"],
    ["sequenceDiagram\n  A->>B: hi", "arrow A>B"],
    ["classDiagram\n  class A[\"Old\"]", "box A"],
    ["classDiagram\n  A --> B : uses", "arrow A>B"],
    ["stateDiagram-v2\n  s : Old", "box s"],
    ["stateDiagram-v2\n  state \"Old\" as s", "box s"],
    ["erDiagram\n  p[\"Old\"]", "box p"],
    ["erDiagram\n  A ||--o{ B : has", "arrow A>B"],
  ] as const;
  const refused: string[] = [];
  for (const [diagram, wanted] of positions) {
    for (const text of HARD) {
      const written = await labelled(diagram, wanted, text);
      if (written === UNWRITABLE_DIAGRAM_TEXT) refused.push(`${diagram.split("\n")[1]!.trim()}: ${text}`);
      else {
        const found = readDiagram(written)!.elements.find((one) => one.label?.shown === text);
        assert.ok(found, `${written}: ${text}`);
      }
    }
  }
  assert.deepEqual(refused, []);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-142#S5
test("CR 753 C2: what a state or an ER diagram reads as Markdown, and a formula anywhere, are written as entities", async () => {
  await each("stateDiagram-v2", [
    ["box s", "  s : Old", "  s : #42;#42;bold#42;#42; snake_case", "**bold** snake_case"],
    ["box s", "  state \"Old\" as s", "  state \"#45; #95;it#95;\" as s", "- _it_"],
    ["arrow s>t", "  s --> t : go", "  s --> t : #91;link](url)<br/>#45;--", "[link](url)<br/>---"],
  ]);
  await each("erDiagram", [
    ["arrow A>B", "  A ||--o{ B : has", "  A ||--o{ B : \"#95;it#95;\"", "_it_"],
    ["arrow A>B", "  A ||--o{ B : has", "  A ||--o{ B : has_one", "has_one"],
  ]);
  await each("flowchart TD", [
    ["box A", "  A[Old]", "  A[#36;#36;x#36;#36; **y** - z]", "$$x$$ **y** - z"],
    ["box A", "  A[Old]", "  A[\"~~~\"]", "~~~"],
  ]);
  await each("sequenceDiagram", [
    ["arrow A>B", "  A->>B: go", "  A->>B: #36;#36;x#36;#36;", "$$x$$"],
    ["arrow A>B", "  A->>B: go", "  A->>B: #quot;`md`\"", "\"`md`\""],
    ["box A", "  participant A as Old\n  A->>A: hi", "  participant A as #quot;`md`\"\n  A->>A: hi", "\"`md`\""],
  ]);
  await each("classDiagram", [["arrow A>B", "  A --> B : uses", "  A --> B : #quot;`md`\"", "\"`md`\""]]);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-142#S8
test("CR 753 C3: what cannot be written leaves the document as it is", async () => {
  assert.equal(await labelled("flowchart TD\n  A[Old]", "box A", "  "), EMPTY_DIAGRAM_TEXT);
  assert.equal(await labelled("flowchart TD\n  A[Old]", "box A", "two\nlines"), UNWRITABLE_DIAGRAM_TEXT);
  assert.equal(await labelled("flowchart TD\n  a & b -->|x| c", "arrow a>c", "y"), UNWRITABLE_DIAGRAM_TEXT, "one label of two arrows");
  assert.equal(await labelled("flowchart TD\n  A[Old]", "box A", " Old "), "flowchart TD\n  A[Old]", "unchanged");
  const source = "```mermaid\nflowchart TD\n  subgraph G [Group]\n  A[Old] --> B\n  end\n```\n\ntext\n";
  const chart = readDiagram("flowchart TD\n  subgraph G [Group]\n  A[Old] --> B\n  end")!;
  const group = chart.elements.find((one) => one.element === "subgraph")!;
  const arrow = chart.elements.find((one) => one.element === "arrow")!;
  const box = chart.elements.find((one) => one.id === "A")!;
  assert.deepEqual([group.label, arrow.label], [undefined, undefined], "a group and an arrow without a label");
  for (const [target, line, endLine, refusal] of [
    [diagramTargetOf(group, 1), 1, 6, UNWRITABLE_DIAGRAM_TEXT],
    [diagramTargetOf(arrow, 1), 1, 6, UNWRITABLE_DIAGRAM_TEXT],
    [{ ...diagramTargetOf(box, 1), text: "[Other]" }, 1, 6, STALE_REQUEST],
    [diagramTargetOf(box, 2), 1, 6, undefined],
    [diagramTargetOf(box, 1), 8, 8, STALE_REQUEST],
  ] as const) {
    const plan = await planDiagramText(source, { line, endLine, target, text: "New" });
    assert.equal("refused" in plan ? plan.refused : undefined, refusal);
  }
  // The elements of a PlantUML diagram are commented, and not edited.
  const uml = "@startuml\nclass Square\nclass Circle\nSquare --> Circle : turns\n@enduml";
  for (const one of readDiagram(uml, "plantuml")!.elements) {
    assert.deepEqual(await planDiagramText(`\`\`\`plantuml\n${uml}\n\`\`\`\n`,
      { line: 1, endLine: 7, target: diagramTargetOf(one, 1), text: "New" }), { refused: STALE_REQUEST }, one.name);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-142#S6
// @tests_req SwRS-MDOKFSTUDIO-EDIT-142#S7
test("CR 753 C6: the second diagram of an element of a list or a quote, with CRLF lines", async () => {
    for (const prefix of ["> ", "   "]) {
    for (const [header, arrow, wanted, added] of [
      ["sequenceDiagram", "  A->>B: hi", "box B", "  participant B as New"],
      ["flowchart TD", "  A --> B", "box B", undefined],
    ] as const) {
      const fence = ["```mermaid", header, arrow, "```"].map((line) => `${prefix}${line}`);
      const open = prefix === "   " ? ["1. item", ""] : [];
      const source = [...open, ...fence, prefix.trimEnd(), ...fence, ""].join("\r\n");
      const second = open.length + fence.length + 2;
      const diagram = `${header}\n${arrow}`;
      const plan = await planDiagramText(source, {
        line: second, endLine: second + 3, target: diagramTargetOf(element(diagram, wanted), 1), text: "New",
      });
      assert.ok("edits" in plan, `${prefix}${header}: ${"refused" in plan ? plan.refused : ""}`);
      const written = applyTextEdits(source, plan.edits).split("\r\n");
      const kept = open.length + fence.length + 1;
      assert.deepEqual(written.slice(0, kept), source.split("\r\n").slice(0, kept), "the first diagram is as it was");
      assert.deepEqual(written.slice(kept), added === undefined
        ? [fence[0], fence[1], `${prefix}  A --> B["New"]`, fence[3], ""]
        : [fence[0], fence[1], fence[2], `${prefix}${added}`, fence[3], ""]);
    }
  }
});

const COMMENT = { id: "c_1f2e3d4c", author: "Ada", createdAt: "2026-12-30T10:00:00.000Z", body: "Why?" };

/** A document with a thread on each of the elements `wanted` of `diagram`, and the lines of its diagram. */
function commented(diagram: string, wanted: readonly string[]): { source: string; line: number; endLine: number } {
  const ids = wanted.map((_, index) => `t_9c8d7e6${index}`);
  const blocks = wanted.map((one, index) =>
    serializeThreadBlock(ids[index]!, false, [COMMENT], "\n", diagramTargetOf(element(diagram, one), 1)));
  const starts = ids.map((id) => markerText(id, "start")).join("\n");
  const ends = ids.map((id) => markerText(id, "end")).join("\n");
  const source = `# T\n\n${starts}\n\n\`\`\`mermaid\n${diagram}\n\`\`\`\n\n${ends}\n\n${blocks.join("\n\n")}\n`;
  const line = source.split("\n").indexOf("```mermaid") + 1;
  return { source, line, endLine: line + diagram.split("\n").length + 1 };
}

const found = async (source: string): Promise<string[]> => (await readThreadSource(source)).threads.map((thread) => {
  assert.equal(thread.reason, undefined);
  return `${thread.element?.text} ${JSON.stringify(thread.target?.kind === "diagram" ? thread.target.text : undefined)}`;
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-142#S7
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-088#S3
test("CR 753 C14: every thread on the edited element is still on it", async () => {
  const diagram = "flowchart TD\n  A -->|go| B\n  A -->|no| B\n  B --> C";
  const { source, line, endLine } = commented(diagram, ["arrow A>B", "arrow A>B#2", "arrow A>B#2", "box B"]);
  assert.deepEqual(await found(source), ["-->|go| \"-->|go|\"", "-->|no| \"-->|no|\"", "-->|no| \"-->|no|\"", "B \"B\""]);
  const edited = await planDiagramText(source, {
    line, endLine, target: diagramTargetOf(element(diagram, "arrow A>B#2"), 1), text: "a far longer label",
  });
  assert.ok("edits" in edited);
  assert.deepEqual(await found(applyTextEdits(source, edited.edits)), [
    "-->|go| \"-->|go|\"", "-->|a far longer label| \"-->|a far longer label|\"", "-->|a far longer label| \"-->|a far longer label|\"", "B \"B\"",
  ]);
  const boxed = await planDiagramText(source, { line, endLine, target: diagramTargetOf(element(diagram, "box B"), 1), text: "Bee" });
  assert.ok("edits" in boxed);
  assert.deepEqual((await found(applyTextEdits(source, boxed.edits)))[3], "[\"Bee\"] \"[\\\"Bee\\\"]\"");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-142#S6
// @tests_req SwRS-MDOKFSTUDIO-EDIT-142#S7
test("CR 753 C14: a thread on a box that gets a label on a new line follows it", async () => {
  const diagram = "sequenceDiagram\n  A->>B: hi\n  B->>A: ho";
  const { source, line, endLine } = commented(diagram, ["box B", "arrow B>A"]);
  const plan = await planDiagramText(source, { line, endLine, target: diagramTargetOf(element(diagram, "box B"), 1), text: "Bee" });
  assert.ok("edits" in plan);
  assert.deepEqual(await found(applyTextEdits(source, plan.edits)), ["as Bee \"as Bee\"", ": ho \": ho\""]);
});

/** The plan of `text` on the box `A` of the diagram file `flow.mmd`, drawn as `drawn` and held as `held`. */
async function inFile(drawn: string, held: string, text = "New", source = "```{mermaid} flow.mmd\n```\n",
  sameAs: string[] = []) {
  const chart = drawn.replace(/^\uFEFF/u, "").replace(/\r\n/gu, "\n");
  const first = source.split("\n").indexOf("```{mermaid} flow.mmd") + 1;
  return planDiagramText(source, {
    line: first, endLine: first + 1, target: diagramTargetOf(element(chart, "box A"), 1), text,
  }, () => Promise.resolve({ text: held, drawn, sameAs }));
}

// @tests_req SwRS-MDOKFSTUDIO-EDIT-143#S2
test("CR 765 C2: a diagram file changes by its label alone, its line endings and its byte order mark kept", async () => {
  const chart = "flowchart LR\n  A[Old] --> B\n";
  const cases: Array<[drawn: string, held: string]> = [
    [chart, chart],
    [chart.replace(/\n/gu, "\r\n"), chart.replace(/\n/gu, "\r\n")],
    // A host that holds no byte order mark, and one that keeps it.
    [`\uFEFF${chart}`, chart],
    [`\uFEFF${chart}`, `\uFEFF${chart}`],
    // A byte order mark above a frontmatter.
    [`\uFEFF---\ntitle: Flow\n---\n${chart}`, `---\ntitle: Flow\n---\n${chart}`],
    [`\uFEFF---\ntitle: Flow\n---\n${chart}`, `\uFEFF---\ntitle: Flow\n---\n${chart}`],
  ];
  for (const [drawn, held] of cases) {
    const plan = await inFile(drawn, held);
    assert.ok("edits" in plan && plan.file, JSON.stringify([drawn, held]));
    assert.equal(plan.file.path, "flow.mmd");
    assert.equal(applyTextEdits(held, plan.file.edits), held.replace("A[Old]", "A[New]"), JSON.stringify([drawn, held]));
    assert.deepEqual(plan.edits, [], "the document names the file and changes in nothing");
  }
  const unchanged = await inFile(chart, chart, "Old");
  assert.deepEqual(unchanged, { edits: [], file: { path: "flow.mmd", edits: [] } });
  assert.deepEqual(await inFile(chart, `${chart}%% more\n`), { refused: STALE_REQUEST }, "the file holds another text");
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-143#S3
test("CR 765: the threads on a diagram file, however its path is written, follow the element", async () => {
  const chart = "flowchart LR\n  A[Old] --> B\n";
  const target = diagramTargetOf(element(chart, "box A"), 1);
  const id = "t_9c8d7e60";
  const source = [
    markerText(id, "start"), "", "```{mermaid} ./flow.mmd", "```", "", markerText(id, "end"), "",
    "```{mermaid} flow.mmd", "```", "", serializeThreadBlock(id, false, [COMMENT], "\n", target), "",
  ].join("\n");
  const plan = await inFile(chart, chart, "New", source, ["./flow.mmd"]);
  assert.ok("edits" in plan, "refused" in plan ? plan.refused : "");
  const threads = (await readThreadSource(applyTextEdits(source, plan.edits))).threads;
  assert.deepEqual(threads.map((thread) => thread.target?.kind === "diagram" && thread.target.text), ["[New]"]);
});
