/**
 * Comments on one element of a diagram kept in a file (CR 732), on the host side: what a new comment
 * and Set target write, how the element is found when the file changes, how it is followed while the
 * box is open, and how a diagram file counts in the rank of a diagram.
 */

import * as assert from "node:assert/strict";
import { test } from "node:test";

import { type DiagramTarget, diagramTargetOf } from "../../src/core/comments/diagramTarget";
import { markerText, serializeThreadBlock } from "../../src/core/comments/inFileFormat";
import { readThreadSource } from "../../src/core/comments/inFileSource";
import { readDiagram } from "../../src/core/comments/readDiagram";
import {
  COMMENT_PASSAGE_CHANGED_ALERT as CHANGED,
  COMMENT_PASSAGE_UNSURE_ALERT as UNSURE,
} from "../../src/core/protocol/commentMessages";
import { INCLUDE_BUDGET_MAX_CHARS } from "../../src/core/render/includeBudget";
import { renderPreviewSource } from "../../src/core/render/renderPipeline";
import { MAX_INCLUDED_FILE_BYTES } from "../../src/core/security/resource-policy";
import { answers, type Box, change, conflicts, createMessage, saves } from "./boxHarness";
import { DOCUMENT, DOCUMENT_ID, lastThreads, postNow, results, setup, type Setup, w } from "./commentHarness";

const AGAIN = "The document changed meanwhile. Try again.";
const FLOW = "flowchart LR\n  A[Request] --> B[Review]\n  B -->|yes| C\n  subgraph g1 [Group one]\n    D\n  end\n";
const OTHER = "flowchart TB\n  X --> Y\n";

/** The three ways a document shows the diagram of a file. */
const directive = (file = "flow.mmd"): string => `\`\`\`{mermaid} ${file}\n\`\`\``;
const link = (file = "flow.mmd"): string => `![Flow](${file})`;
const figure = (file = "flow.mmd"): string => `\`\`\`{figure} ${file}\nThe flow.\n\`\`\``;
const fence = (body = OTHER): string => `\`\`\`mermaid\n${body.trimEnd()}\n\`\`\``;
const around = (block: string): string => `# Title\n\n${block}\n\nAfter.\n`;

/** The target of the element of `body` whose source text is `text`, as the page sends it. */
function element(text: string, body = FLOW, diagram = 1): DiagramTarget {
  const found = readDiagram(body)!.elements.find((one) => one.text === text);
  assert.ok(found, text);
  return diagramTargetOf(found, diagram);
}

/** The element `target` picked in the block written `picked` in `source`. */
const picking = (target: DiagramTarget, picked = directive()) => (source: string) => {
  const line = source.slice(0, source.indexOf(picked)).split("\n").length;
  return {
    selection: { kind: "block", line, endLine: line + picked.split("\n").length - 1 } as Record<string, unknown>,
    target: { ...target } as unknown as Record<string, unknown>,
  };
};

/** The preview renders the document and the files as they are now, as the render of a preview does. */
async function draw({ s, document, preview }: Pick<Box, "s" | "document" | "preview">): Promise<void> {
  const files = (s.controller as unknown as { manager: { host: { files: Parameters<typeof renderPreviewSource>[1] } } }).manager.host.files;
  const drawn = await renderPreviewSource(
    { text: document.getText(), documentPath: DOCUMENT, workspaceRoot: w("."), restrictedReads: false }, files,
  );
  preview.stage = {
    ...preview.stage,
    activeDocumentRevision: document.revision,
    requestId: preview.stage.requestId + 1,
    sourceText: document.getText(),
    diagramFiles: drawn.diagramFiles,
  };
}

/** A preview of `source` beside the files `files` of its folder, rendered. */
async function shown(source: string, files: Record<string, string> = { "flow.mmd": FLOW }) {
  const s = setup();
  for (const [name, text] of Object.entries(files)) s.files.set(w(name), text);
  const document = s.openDocument(source);
  const preview = s.preview();
  await draw({ s, document, preview });
  return { s, document, preview };
}

/** A new-comment box opened on the passage `passage` of the rendered `source`. */
async function opened(source: string, passage: ReturnType<typeof picking>, files?: Record<string, string>): Promise<Box> {
  const { s, document, preview } = await shown(source, files);
  const revision = Number(document.revision);
  const { requestId } = preview.stage;
  await s.send("previewCommentBoxOpen", { boxId: "box-1", documentId: DOCUMENT_ID, revision, requestId }, preview);
  return { s, document, preview, passage: passage(source), revision };
}

/** The one thread as the page is told it, now. */
async function told({ s, preview }: { s: Setup; preview: unknown }): Promise<Record<string, any>> {
  await postNow(s, preview);
  return lastThreads(s)[0]!;
}

/** Saves the box, which must be accepted, and returns the target written. */
async function accepted(box: Box, name: string): Promise<unknown> {
  await box.s.send("previewCommentCreate", createMessage(box), box.preview);
  assert.deepEqual(answers(box.s).map(({ ok, reason }) => [ok, reason]), [[true, undefined]], name);
  return (await readThreadSource(box.document.getText())).threads[0]!.target;
}

/** Each type of diagram: its source, and the source texts of a box and an arrow of it. */
const TYPES = [
  { type: "flowchart", body: FLOW, texts: ["[Review]", "-->|yes|"], written: directive },
  { type: "sequence", body: "sequenceDiagram\n  participant A as Alice\n  participant B\n  A->>B: Hello\n", texts: ["as Alice", ": Hello"], written: link },
  { type: "class", body: "classDiagram\n  class Square[\"A square\"]\n  Square --> Circle : turns into\n", texts: ["[\"A square\"]", ": turns into"], written: figure },
  { type: "state", body: "stateDiagram-v2\n  W : Waiting\n  a --> b : go\n", texts: [": Waiting", ": go"], written: directive },
  { type: "ER", body: "erDiagram\n  p[Person]\n  p ||--o{ ORDER : places\n", texts: ["[Person]", ": places"], written: link },
  // The positions count from the first line of the file, its blank lines included.
  { type: "flowchart after two blank lines", body: `\n\n${FLOW}`, texts: ["[Review]"], written: directive },
] as const;

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-091#S3
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-091#S6
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-087#S5
test("a comment on an element of a diagram file writes the markers around the block that names it and a target, in one undo step", async () => {
  for (const { type, body, texts, written } of TYPES) {
    for (const text of texts) {
      const block = written();
      const aim = element(text, body);
      const box = await opened(around(block), picking(aim, block), { "flow.mmd": body });
      await saves(box, block);
      assert.equal(box.s.files.get(w("flow.mmd")), body, `${type}: the file is unchanged`);
      assert.deepEqual(box.s.writes, [], `${type}: no file is written`);
      assert.deepEqual((await readThreadSource(box.document.getText())).threads[0]!.target, aim, `${type} ${text}`);
      await draw(box);
      const thread = await told(box);
      assert.deepEqual([thread.targetNotFound, thread.orphaned, thread.target.diagram], [undefined, false, 1], `${type} ${text}`);
      assert.ok(thread.target.name, `${type} ${text}: the drawing element is named`);
    }
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-091#S7
test("an element that is not in the file, or a file that is not read, writes nothing", async () => {
  const review = element("[Review]");
  for (const [name, target, block, files] of [
    ["another text", { ...review, text: "[Reviews]" }, directive(), undefined],
    ["another id", { ...review, id: "Z" }, directive(), undefined],
    ["a missing file", review, directive("gone.mmd"), undefined],
    ["a file outside the folders", review, directive("../flow.mmd"), undefined],
  ] as const) {
    const box = await opened(around(block), picking(target, block), files);
    await conflicts(box, UNSURE);
    assert.equal(box.document.getText(), around(block), name);
  }
});

const MESSAGES = [{ id: "c_1", author: "Ada", createdAt: "2026-12-25T13:00:00Z", body: "Who reviews here?" }];
/** A document whose markers of thread t_1 wrap `inside`, its target `target` if any. */
const wrapped = (inside: string, target?: DiagramTarget): string => [
  "# Title", "", markerText("t_1", "start"), "", inside, "", markerText("t_1", "end"), "",
  serializeThreadBlock("t_1", false, MESSAGES, "\n", target), "",
].join("\n");

async function retarget(source: string, target: DiagramTarget) {
  const { s, document, preview } = await shown(source);
  await s.send("previewCommentRetarget", { threadId: "t_1", revision: document.revision, target }, preview);
  return { s, document, preview };
}

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-092#S2
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-092#S3
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-092#S4
test("Set target on an element of a diagram file writes the target alone, or nothing", async () => {
  const aim = element("[Group one]");
  const lost: DiagramTarget = { ...element("[Review]"), id: "Z", text: "[Gone]" };
  for (const block of [directive(), link(), figure()]) {
    for (const [name, source] of [["found", wrapped(block, element("[Review]"))], ["lost", wrapped(block, lost)], ["whole diagram", wrapped(block)]] as const) {
      if (name === "whole diagram") {
        const whole = await shown(source);
        assert.equal((await told(whole)).wrapsOneDiagram, true, block);
      }
      const { s, document } = await retarget(source, aim);
      assert.deepEqual(results(s), [[true, undefined]], `${name} ${block}`);
      assert.deepEqual((await readThreadSource(document.getText())).threads[0]!.target, aim, `${name} ${block}`);
      const without = (text: string) => text.replace(/<target [\s\S]*?<\/target>\n/u, "");
      assert.equal(without(document.getText()), without(source), "only the target changed");
      assert.equal(s.store.applied.length, 1);
    }
    const refused = await retarget(wrapped(block, element("[Review]")), { ...aim, text: "[Other]" });
    assert.deepEqual(results(refused.s), [[false, AGAIN]], block);
    assert.equal(refused.document.getText(), wrapped(block, element("[Review]")), block);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-088#S8
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-047#S8
test("the element of a thread is found again in the file as it is now, and its absence orphans nothing", async () => {
  const aim = element("[Review]");
  const view = await shown(wrapped(directive(), aim));
  const file = w("flow.mmd");
  const states = async (): Promise<unknown[]> => {
    await draw(view);
    const thread = await told(view);
    assert.equal(thread.orphaned, false);
    return [thread.targetNotFound, thread.target.name];
  };
  const [, name] = await states();
  assert.ok(name);
  view.s.files.set(file, FLOW.replace("\n", "\n  Z --> A\n"));
  assert.deepEqual(await states(), [undefined, name], "moved down");
  view.s.files.set(file, FLOW.replace(/\bB\b/gu, "E"));
  const [notFound, renamed] = await states();
  assert.equal(notFound, undefined, "another id, the same text");
  assert.ok(renamed && renamed !== name, "told with its new name");
  view.s.files.set(file, OTHER);
  assert.deepEqual(await states(), [true, undefined], "deleted from the file");
  view.s.files.set(file, FLOW);
  assert.deepEqual(await states(), [undefined, name], "restored");
  view.s.files.delete(file);
  assert.deepEqual(await states(), [true, undefined], "the file is gone");
  view.s.files.set(file, FLOW);
  assert.deepEqual(await states(), [undefined, name], "the file is back");
  view.s.sizes.set(file, 64 * 1024 * 1024);
  assert.deepEqual(await states(), [true, undefined], "the file is refused");
  assert.deepEqual([view.s.logged, view.s.warnings, view.s.store.applied], [[], [], []]);
});

/** `FLOW` with a statement written above its elements. */
const LOWER = FLOW.replace("\n", "\n  Z --> A\n");

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-084#S5
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-085#S2
test("the file changed while the box is open: a moved element is saved at its new place, also in a moved block", async () => {
  for (const text of ["[Review]", "-->|yes|", "[Group one]"]) {
    for (const moved of [false, true]) {
      const name = `${text}${moved ? ", block moved" : ""}`;
      const box = await opened(around(directive()), picking(element(text)));
      box.s.files.set(w("flow.mmd"), LOWER);
      if (moved) await change(box, around(`New words.\n\n${directive()}`));
      await draw(box);
      await box.s.send("previewCommentBoxLocate", { boxId: "box-1", documentId: DOCUMENT_ID, ...box.passage }, box.preview);
      const [located] = answers(box.s, "previewCommentBoxLocateResult");
      assert.equal(located!.conflict, undefined, name);
      assert.equal(located!.place.line, moved ? 5 : 3, name);
      assert.deepEqual(await accepted(box, name), element(text, LOWER), name);
    }
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-084#S5
test("the file changed while the box is open: a changed text, id or end, or a lost file, writes nothing", async () => {
  for (const [name, text, changed] of [
    ["its text", "[Review]", FLOW.replace("[Review]", "[Check]")],
    ["only its id", "[Review]", FLOW.replace("B[Review]", "E[Review]")],
    ["an end of the arrow", "-->|yes|", FLOW.replace("|yes| C", "|yes| E")],
    ["the file removed", "[Review]", undefined],
  ] as const) {
    for (const redrawn of [true, false]) {
      const box = await opened(around(directive()), picking(element(text)));
      if (changed === undefined) box.s.files.delete(w("flow.mmd"));
      else box.s.files.set(w("flow.mmd"), changed);
      if (redrawn) await draw(box);
      await conflicts(box, CHANGED);
      assert.equal(box.document.getText(), around(directive()), name);
    }
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-087#S4
test("a diagram file counts in the rank, read or refused; an empty directive and included content do not", async () => {
  const review = "[Review]";
  const fenced = fence(FLOW);
  const note = (...inside: string[]): string => `::::{note}\n${inside.join("\n\n")}\n::::`;
  const files = { "flow.mmd": FLOW, "other.mmd": OTHER, "a.puml": "@startuml\nA -> B\n@enduml\n", "part.md": `${fence()}\n` };
  const cases: Array<[name: string, before: string, counted: boolean]> = [
    ["a file", directive("other.mmd"), true],
    ["a file of another kind", "```{plantuml} a.puml\n```", true],
    ["a missing file by a directive", directive("gone.mmd"), true],
    ["a missing file by an image link", link("gone.mmd"), true],
    ["a missing file by a figure", figure("gone.mmd"), true],
    ["an empty directive", "```{mermaid}\n```", false],
    ["an included diagram", "```{include} part.md\n```", false],
  ];
  for (const [name, before, counted] of cases) {
    const rank = counted ? 2 : 1;
    // Between the markers: they stand around the note. The page selects the lines of the diagram.
    const between = note(before, fenced);
    const box = await opened(around(between), picking(element(review, FLOW, rank), fenced), files);
    assert.deepEqual(await accepted(box, name), element(review, FLOW, rank), `${name}: between the markers`);
    await draw(box);
    const thread = await told(box);
    assert.deepEqual([thread.targetNotFound, thread.target.diagram], [undefined, rank], name);

    // Before the start marker: in raw HTML the markers stand inside the element the page counts in.
    const html = `<div>\n\n${before}\n\n${fenced}\n\n</div>`;
    const inHtml = await opened(around(html), picking(element(review, FLOW, rank), fenced), files);
    assert.deepEqual(await accepted(inHtml, name), element(review, FLOW, 1), `${name}: before the start marker`);
  }
  // A file behind the diagram does not move its rank.
  const behind = note(fenced, directive("other.mmd"));
  const box = await opened(around(behind), picking(element(review), fenced), files);
  assert.deepEqual(await accepted(box, "behind"), element(review));
  // The diagram of a file behind another diagram.
  const after = note(fenced, directive());
  const ofFile = await opened(around(after), picking(element(review, FLOW, 2), directive()), files);
  assert.deepEqual(await accepted(ofFile, "a file behind"), element(review, FLOW, 2));
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-087#S4
test("CR 733 C11: a diagram file counts in the rank of a PlantUML diagram behind it, read or lost, and the other way", async () => {
  const puml = "@startuml\nA -> B : Hello\n@enduml";
  const fenced = `\`\`\`plantuml\n${puml}\n\`\`\``;
  const found = readDiagram(puml, "plantuml")!.elements.find((one) => one.text === ": Hello")!;
  const aim = diagramTargetOf(found, 2);
  const block = (...inside: string[]): string => `::::{note}\n${inside.join("\n\n")}\n::::`;
  for (const [name, files] of [["read", { "flow.mmd": FLOW }], ["lost", {}]] as const) {
    const box = await opened(around(block(directive(), fenced)), picking(aim, fenced), files);
    assert.deepEqual(await accepted(box, name), aim, name);
    await draw(box);
    const thread = await told(box);
    assert.deepEqual([thread.targetNotFound, thread.target.diagram], [undefined, 2], name);
  }
  // A PlantUML diagram counts before the diagram of a file.
  const review = element("[Review]", FLOW, 2);
  const box = await opened(around(block(fenced, directive())), picking(review, directive()), { "flow.mmd": FLOW });
  assert.deepEqual(await accepted(box, "behind PlantUML"), review);
});

/**
 * What holds a diagram file inside another element of the content, what the page selects in it, the
 * rank the page counts and the one written, from the start marker.
 */
const CONTAINERS: ReadonlyArray<[name: string, block: string, picked: string, rank: number, written?: number]> = [
  ["a note", `::::{note}\nText.\n\n${directive()}\n::::`, directive(), 1],
  ["a figure in a note", `::::{note}\nText.\n\n${figure()}\n::::`, figure(), 1],
  ["behind a diagram in a note", `::::{note}\n${directive("other.mmd")}\n\n${directive()}\n::::`, directive(), 2],
  ["a dropdown", `\`\`\`\`{dropdown} More\n${directive()}\n\`\`\`\``, directive(), 1],
  ["a card", `::::{card}\n${directive()}\n::::`, directive(), 1],
  ["a grid", `::::{grid}\n:::{grid-item-card}\n${directive()}\n:::\n::::`, directive(), 1],
  ["a quote", "> ```{mermaid} flow.mmd\n> ```", "> ```{mermaid} flow.mmd\n> ```", 1],
  ["a list", "- item\n\n  ```{mermaid} flow.mmd\n  ```", "  ```{mermaid} flow.mmd\n  ```", 1],
  ["a tab", `:::::{tab-set}\n::::{tab-item} One\n${directive()}\n::::\n:::::`, directive(), 1],
  // The markers stand inside the HTML element, behind the other diagram.
  ["raw HTML", `<div>\n\n${fence()}\n\n${directive()}\n\n</div>`, directive(), 2, 1],
];

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-084#S5
test("a diagram file inside a note, a card, a tab or raw HTML is followed while the box is open", async () => {
  const files = { "flow.mmd": FLOW, "other.mmd": OTHER };
  for (const [name, block, picked, rank, written = rank] of CONTAINERS) {
    for (const edited of [false, true]) {
      const label = `${name}${edited ? ", document edited" : ""}`;
      const box = await opened(around(block), picking(element("[Review]", FLOW, rank), picked), files);
      box.s.files.set(w("flow.mmd"), LOWER);
      if (edited) await change(box, around(`New words.\n\n${block}`));
      await draw(box);
      assert.deepEqual(await accepted(box, label), element("[Review]", LOWER, written), label);
    }
  }
});

const crlf = (text: string): string => text.replace(/\n/gu, "\r\n");
/** A flowchart with a box whose label is on two lines. */
const TWO_LINES = 'flowchart LR\n  A["Request\n  of review"] --> B\n';

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-084#S5
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-088#S8
test("on CRLF files an element with a label on two lines is followed, listed and set as a target", async () => {
  const moved = TWO_LINES.replace("\n", "\n  Z --> B\n");
  const found = readDiagram(TWO_LINES)!.elements.find((one) => one.text.includes("\n"))!;
  const source = crlf(around(directive()));
  const files = { "flow.mmd": crlf(TWO_LINES) };
  const box = await opened(source, picking(element(found.text, TWO_LINES), crlf(directive())), files);
  box.s.files.set(w("flow.mmd"), crlf(moved));
  await draw(box);
  assert.deepEqual(await accepted(box, "moved"), element(found.text, moved));
  await draw(box);
  const thread = await told(box);
  assert.deepEqual([thread.targetNotFound, thread.orphaned], [undefined, false]);
  assert.ok(thread.target.name);

  const view = await shown(crlf(wrapped(directive())), files);
  const aim = element(found.text, TWO_LINES);
  await view.s.send("previewCommentRetarget", { threadId: "t_1", revision: view.document.revision, target: aim }, view.preview);
  assert.deepEqual(results(view.s), [[true, undefined]]);
  assert.deepEqual((await readThreadSource(view.document.getText())).threads[0]!.target, aim);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-084#S5
test("a diagram file the render no longer reads, past its include budget, is not followed", async () => {
  const source = around(`${directive("a.mmd")}\n\n${directive("b.mmd")}\n\n${directive()}`);
  const box = await opened(source, picking(element("[Review]")), { "a.mmd": OTHER, "b.mmd": OTHER, "flow.mmd": FLOW });
  // Two files of the largest size a diagram file has use up the budget of a render.
  const largest = `${OTHER}%% `.padEnd(MAX_INCLUDED_FILE_BYTES, "x");
  assert.equal(2 * largest.length, INCLUDE_BUDGET_MAX_CHARS);
  box.s.files.set(w("a.mmd"), largest);
  box.s.files.set(w("b.mmd"), largest);
  box.s.files.set(w("flow.mmd"), LOWER);
  await conflicts(box, CHANGED);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-084#S5
test("a box takes the diagram files of the render it was drawn from, not of a later one of the same text", async () => {
  const source = around(directive());
  const view = await shown(source);
  const { s, document, preview } = view;
  const { requestId } = preview.stage;
  const revision = Number(document.revision);
  s.controller.noteTold(preview, []);
  // The file changes and the preview renders it before the box of the old drawing opens.
  s.files.set(w("flow.mmd"), LOWER);
  await draw(view);
  await s.send("previewCommentBoxOpen", { boxId: "box-1", documentId: DOCUMENT_ID, revision, requestId }, preview);
  const box: Box = { ...view, passage: picking(element("[Review]"))(source), revision };
  assert.deepEqual(await accepted(box, "followed from the drawing"), element("[Review]", LOWER));
});
