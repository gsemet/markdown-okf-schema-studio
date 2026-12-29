/**
 * A comment on an element of a PlantUML diagram on the host side (CR 733): a new comment and Set
 * target on a box, an arrow and a group of each type, and the diagram changed while the box is open.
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
import { answers, type Box, change, conflicts, createMessage, openBox, render, saves, shown } from "./boxHarness";
import { lastThreads, postNow, results } from "./commentHarness";

const AGAIN = "The document changed meanwhile. Try again.";

/**
 * For each type: a diagram, the source texts of a box, an arrow and a group of it (a sequence group
 * is its `box` frame), a statement that moves them down, and a change of the text and of the id or an
 * end of one of them.
 */
const TYPES = [
  { type: "sequence", body: "@startuml\nbox \"Team\"\n  participant \"Alice\" as A\n  participant B\nend box\nA -> B : Hello\n@enduml",
    texts: ["\"Alice\"", ": Hello", "\"Team\""], above: "participant Z",
    changes: [[": Hello", ": Hello", ": Howdy"], ["\"Alice\"", "as A", "as Y"], [": Hello", "A -> B", "A -> C"]] },
  { type: "class", body: "@startuml\npackage \"Shapes\" {\n  class \"A square\" as Square\n  class Circle\n}\nSquare --> Circle : turns into\n@enduml",
    texts: ["\"A square\"", ": turns into", "\"Shapes\""], above: "class Zed",
    changes: [[": turns into", ": turns into", ": becomes"], ["\"A square\"", "as Square", "as Cube"], [": turns into", "> Circle :", "> Disc :"]] },
  { type: "state", body: "@startuml\nstate \"Waiting\" as W\nstate Comp {\n  a --> b : go\n}\n@enduml",
    texts: ["\"Waiting\"", ": go", "Comp"], above: "y --> z",
    changes: [[": go", ": go", ": stop"], ["\"Waiting\"", "as W", "as V"], [": go", "--> b", "--> c"]] },
  { type: "component", body: "@startuml\ncomponent Sales {\n  [Price list] as p\n}\np --> [Orders] : feeds\n@enduml",
    texts: ["[Price list]", ": feeds", "Sales"], above: "[Other]",
    changes: [[": feeds", ": feeds", ": sends"], ["[Price list]", "as p", "as q"], [": feeds", "[Orders]", "[Invoices]"]] },
  { type: "use case", body: "@startuml\nrectangle Shop {\n  usecase \"Pay\" as P\n}\nactor Client\nClient --> P : does\n@enduml",
    texts: ["\"Pay\"", ": does", "Shop"], above: "actor Zed",
    changes: [[": does", ": does", ": asks"], ["\"Pay\"", "as P", "as Q"], [": does", "Client -->", "Buyer -->"]] },
  { type: "deployment", body: "@startuml\nnode \"Rack\" {\n  database \"Store\" as s\n}\ncloud Web\nWeb --> s : reads\n@enduml",
    texts: ["\"Store\"", ": reads", "\"Rack\""], above: "node Zed",
    changes: [[": reads", ": reads", ": writes"], ["\"Store\"", "as s", "as t"], [": reads", "Web -->", "Net -->"]] },
] as const;
const KINDS = ["box", "arrow", "subgraph"] as const;

const fence = (body: string): string => `\`\`\`plantuml\n${body}\n\`\`\``;
const typed = (body: string): string => `# Title\n\n${fence(body)}\n\nAfter.\n`;

/** The target of the element of `body` whose source text is `text`, as the page sends it. */
function element(text: string, body: string): DiagramTarget {
  const found = readDiagram(body, "plantuml")!.elements.find((one) => one.text === text);
  assert.ok(found, text);
  return diagramTargetOf(found, 1);
}

/** The element `target` picked in the block written `fenced`. */
const picking = (target: DiagramTarget, fenced: string) => (source: string) => {
  const line = source.slice(0, source.indexOf(fenced)).split("\n").length;
  return {
    selection: { kind: "block", line, endLine: line + fenced.split("\n").length - 1 } as Record<string, unknown>,
    target: { ...target } as unknown as Record<string, unknown>,
  };
};

const threadOf = async (box: Pick<Box, "document">) => (await readThreadSource(box.document.getText())).threads[0]!;

const MESSAGES = [{ id: "c_1", author: "Ada", createdAt: "2026-12-29T13:00:00Z", body: "Who reviews here?" }];
/** A document whose markers of thread t_1 wrap `inside`, its target `target`. */
const wrapped = (inside: string, target: DiagramTarget): string => [
  "# Title", "", markerText("t_1", "start"), "", inside, "", markerText("t_1", "end"), "",
  serializeThreadBlock("t_1", false, MESSAGES, "\n", target), "",
].join("\n");

async function move(source: string, target: DiagramTarget) {
  const { s, document, preview } = shown(source);
  await s.send("previewCommentRetarget", { threadId: "t_1", revision: document.revision, target }, preview);
  return { s, document, preview };
}

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-091#S3
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-091#S7
test("CR 733 C9: a comment on a box, an arrow and a group of each type writes only markers and a thread, or nothing", async () => {
  for (const { type, body, texts } of TYPES) {
    const source = typed(body);
    for (const [index, kind] of KINDS.entries()) {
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
test("CR 733 C9: Set target on an element of each type writes the target alone, or nothing", async () => {
  for (const { type, body, texts } of TYPES) {
    for (const [index, kind] of KINDS.entries()) {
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
test("CR 733 C26: the diagram of each type changed while the box is open: a moved element is followed, a changed one refused", async () => {
  for (const { type, body, texts, above, changes } of TYPES) {
    const source = typed(body);
    const lowered = source.replace("@startuml\n", `@startuml\n${above}\n`);
    for (const text of texts) {
      const box = await openBox(source, picking(element(text, body), fence(body)));
      await change(box, lowered);
      render(box);
      await box.s.send("previewCommentCreate", createMessage(box), box.preview);
      assert.deepEqual(answers(box.s).map(({ ok, reason }) => [ok, reason]), [[true, undefined]], `${type} ${text}`);
      const now = element(text, body.replace("@startuml\n", `@startuml\n${above}\n`));
      assert.deepEqual((await threadOf(box)).target, now, `${type} ${text}: saved at its new place`);
    }
    for (const [text, from, to] of changes) {
      const box = await openBox(source, picking(element(text, body), fence(body)));
      const edited = source.replace(from, to);
      assert.notEqual(edited, source, `${type} ${text} ${from}`);
      await change(box, edited);
      render(box);
      await conflicts(box, CHANGED);
      assert.equal(box.document.getText(), edited, `${type} ${text}`);
    }
  }
});
