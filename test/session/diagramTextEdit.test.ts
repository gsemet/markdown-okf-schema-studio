/**
 * The host side of the edit of a diagram text from the preview (CR 753,
 * `session/features/diagramTextEdits.ts`): every refusal and its message, the lines of the document
 * that are kept, and the one write that keeps the threads on the edited element. The controller runs
 * on the real router with the in-memory document store and a stub preview.
 */

import * as assert from "node:assert/strict";
import { test } from "node:test";

import type { DiagramElement } from "../../src/core/comments/diagramSource";
import { diagramTargetOf } from "../../src/core/comments/diagramTarget";
import { markerText, serializeThreadBlock } from "../../src/core/comments/inFileFormat";
import { readThreadSource } from "../../src/core/comments/inFileSource";
import { readDiagram } from "../../src/core/comments/readDiagram";
import type { PageToHostMessage } from "../../src/core/protocol/pageToHost";
import { createMessageRouter } from "../../src/core/protocol/router";
import { STALE_REQUEST } from "../../src/core/protocol/staleRequest";
import { createMemoryDocumentStore } from "../../src/host-memory/memoryDocumentStore";
import { DiagramTextEditController } from "../../src/session/features/diagramTextEdits";
import type { PageMessageRouter } from "../../src/session/pageMessages";
import type { PreviewManager } from "../../src/session/previewManager";
import type { PreviewSession } from "../../src/session/previewSession";

const ID = "file:///ws/doc.md";
const CHART = "flowchart TD\n  A -->|go| B\n  A -->|no| B\n  B --> C";

/** The element `wanted` of `diagram`: a box by its id, or the `rank`th arrow. */
function element(diagram: string, wanted: string, rank = 1): DiagramElement {
  const found = readDiagram(diagram)!.elements.filter((one) =>
    wanted === "arrow" ? one.element === "arrow" : one.id === wanted)[rank - 1];
  assert.ok(found, wanted);
  return found;
}

const fenced = (diagram: string): string => `# T\n\n\`\`\`mermaid\n${diagram}\n\`\`\`\n`;

interface Options {
  blockEditOpen?: boolean;
  /** The store accepts the edit and changes nothing, as VS Code does with a read-only file. */
  readOnly?: boolean;
  /** The store refuses the edit. */
  refuses?: boolean;
  showComments?: boolean;
}

function setup(source: string, options: Options = {}) {
  const store = createMemoryDocumentStore();
  const document = store.add(ID, source, "/ws/doc.md");
  const revision = document.revision;
  const posted: Array<Record<string, unknown>> = [];
  const pending: unknown[] = [];
  const preview = {
    document,
    documentUri: ID,
    configuration: { showComments: options.showComments ?? true },
    stage: { activeDocumentRevision: revision },
    edits: { active: options.blockEditOpen ? { editId: "e1" } : undefined },
  } as unknown as PreviewSession;
  const manager = {
    host: {
      documents: {
        applyEdits: (...args: Parameters<typeof store.applyEdits>) =>
          options.readOnly ? Promise.resolve(true) : store.applyEdits(...args),
      },
    },
    edits: { trackPendingSave: (_preview: unknown, work: unknown) => { pending.push(work); return work; } },
    requests: {
      postHostResult: (_preview: unknown, message: { type: string; editId: string }, result: object) => {
        posted.push({ type: `${message.type}Result`, editId: message.editId, ...result });
      },
    },
  } as unknown as PreviewManager;
  if (options.refuses) store.refuseEdits(true);
  const router: PageMessageRouter = createMessageRouter();
  new DiagramTextEditController(manager).register(router);
  /** Asks for `text` on `wanted`, of the diagram whose fence opens on `line`. */
  const ask = async (diagram: string, wanted: DiagramElement, text: string, line = 3): Promise<void> => {
    router.dispatch({
      type: "previewDiagramTextEdit", documentId: ID, revision, requestId: 9, editId: "diagram-1",
      line, endLine: line + diagram.split("\n").length + 1, target: diagramTargetOf(wanted, 1), text,
    } as unknown as PageToHostMessage, preview);
    await Promise.all(pending);
  };
  const answers = (): unknown[] => posted.map((message) => [message.type, message.editId, message.ok, message.reason]);
  return { store, document, preview, posted, ask, answers };
}

const ok = [["previewDiagramTextEditResult", "diagram-1", true, undefined]];
const refusal = (reason: string): unknown[] => [["previewDiagramTextEditResult", "diagram-1", false, reason]];

// @tests_req SwRS-MDOKFSTUDIO-EDIT-142#S8
// @tests_req SwRS-MDOKFSTUDIO-EDIT-009#S1
test("CR 753 C6: each refusal answers its reason and leaves the document as it is", async () => {
  const source = fenced(CHART);
  const box = element(CHART, "B");
  const cases: Array<[Options, DiagramElement, string, string]> = [
    [{ blockEditOpen: true }, box, "New", "Save or cancel the open Markdown edit before editing a diagram text."],
    [{}, box, "  ", "The text cannot be empty."],
    [{}, element(CHART, "arrow", 3), "New", "This text cannot be written without changing the diagram. Nothing was changed."],
    [{}, box, "two\nlines", "This text cannot be written without changing the diagram. Nothing was changed."],
    [{ refuses: true }, box, "New", "VS Code could not apply the diagram edit."],
    [{ readOnly: true }, box, "New", "This file is read-only in VS Code."],
  ];
  for (const [options, wanted, text, reason] of cases) {
    const t = setup(source, options);
    await t.ask(CHART, wanted, text);
    assert.deepEqual(t.answers(), refusal(reason), reason);
    assert.equal(t.document.getText(), source, reason);
    assert.deepEqual(t.store.applied, [], reason);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-142#S8
test("CR 753 C6: a document that changed since the render, or while the edit was planned, is refused as out of date", async () => {
  const source = fenced(CHART);
  const changed = `${source}more\n`;
  const rewrite = (t: ReturnType<typeof setup>) =>
    t.store.applyEdits(t.document, [{ start: 0, end: source.length, text: changed }]);
  for (const when of ["before the request", "while planning"]) {
    const t = setup(source);
    if (when === "before the request") await rewrite(t);
    const asked = t.ask(CHART, element(CHART, "B"), "New");
    if (when === "while planning") await rewrite(t);
    await asked;
    assert.deepEqual(t.answers(), refusal(STALE_REQUEST), when);
    assert.equal(t.document.getText(), changed, when);
    assert.equal(t.store.applied.length, 1, `${when}: only the change from outside`);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-142#S8
// @tests_req SwRS-MDOKFSTUDIO-EDIT-009#S1
test("CR 753 C6: a Markdown edit opened while the edit was planned refuses it", async () => {
  const source = fenced(CHART);
  const t = setup(source);
  const asked = t.ask(CHART, element(CHART, "B"), "New");
  (t.preview.edits as { active: unknown }).active = { editId: "e1" };
  await asked;
  assert.deepEqual(t.answers(), refusal("Save or cancel the open Markdown edit before editing a diagram text."));
  assert.deepEqual(t.store.applied, []);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-142#S2
test("CR 753 C6: an unchanged text writes nothing", async () => {
  const chart = "flowchart TD\n  A[Old] --> B";
  const t = setup(fenced(chart));
  await t.ask(chart, element(chart, "A"), "Old");
  assert.deepEqual(t.answers(), ok);
  assert.equal(t.posted[0]!.unchanged, true, "the page is told that no render follows");
  assert.deepEqual(t.store.applied, []);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-142#S7
test("CR 753 C6: the list item or the quote, the indentation and the CRLF lines of the diagram are kept", async () => {
  const chart = "flowchart TD\n  A[Old] --> B";
  for (const [open, prefix] of [[["1. item", ""], "   "], [[], "> "]] as const) {
    const written = (label: string): string =>
      [...open, `${prefix}\`\`\`mermaid`, `${prefix}flowchart TD`, `${prefix}  A[${label}] --> B`, `${prefix}\`\`\``, ""].join("\r\n");
    const t = setup(written("Old"));
    await t.ask(chart, element(chart, "A"), "New text", open.length + 1);
    assert.deepEqual(t.answers(), ok, prefix);
    assert.equal(t.document.getText(), written("New text"));
  }
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-142#S7
test("CR 753 C14: the text and its threads are one write, its own undo step, with comments shown or off", async () => {
  const wanted = [element(CHART, "arrow"), element(CHART, "arrow", 2), element(CHART, "B")];
  const ids = wanted.map((_, index) => `t_9c8d7e6${index}`);
  const comment = { id: "c_1f2e3d4c", author: "Ada", createdAt: "2026-12-30T10:00:00.000Z", body: "Why?" };
  const source = [
    "# T", "", ...ids.map((id) => markerText(id, "start")), "", "```mermaid", CHART, "```", "",
    ...ids.map((id) => markerText(id, "end")), "",
    ...wanted.flatMap((one, index) =>
      [serializeThreadBlock(ids[index]!, false, [comment], "\n", diagramTargetOf(one, 1)), ""]),
  ].join("\n");
  const line = source.split("\n").indexOf("```mermaid") + 1;
  for (const showComments of [true, false]) {
    const t = setup(source, { showComments });
    await t.ask(CHART, element(CHART, "arrow", 2), "a far longer label", line);
    assert.deepEqual(t.answers(), ok);
    assert.equal(t.store.applied.length, 1, "one write holds the label and the threads: one undo restores both");
    assert.deepEqual(t.store.applied[0]!.options, { ownUndoStep: true });
    const threads = (await readThreadSource(t.document.getText())).threads;
    assert.deepEqual(threads.map((thread) => [thread.reason, thread.element?.text]),
      [[undefined, "-->|go|"], [undefined, "-->|a far longer label|"], [undefined, "B"]]);
  }
});
