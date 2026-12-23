/**
 * A comment box on the harness of the comments controller: a document, the preview that shows it,
 * the box the page opened on a passage, and the changes made to the document meanwhile.
 */

import * as assert from "node:assert/strict";

import { codeTargetAt } from "../../src/core/comments/codeTarget";
import type { HostDocument } from "../../src/host-api/documentStore";
import { DOCUMENT_ID, setup, type Setup, w } from "./commentHarness";

/** What the page selected, as a create message carries it. */
export interface Passage {
  selection: Record<string, unknown>;
  target?: Record<string, unknown>;
}

const lineOf = (source: string, text: string): number => source.slice(0, source.indexOf(text)).split("\n").length;

/** The words `words` of the one line of `source` that holds `line`, whose shown text is `shown`. */
export const words = (words: string, line: string, shown = line) => (source: string): Passage => {
  const at = lineOf(source, line);
  const edge = (offset: number) => ({ line: at, endLine: at, text: shown, offset });
  return { selection: { kind: "range", start: edge(shown.indexOf(words)), end: edge(shown.indexOf(words) + words.length) } };
};

/** The whole block of the lines `line..endLine`. */
export const block = (line: number, endLine = line) => (): Passage => ({ selection: { kind: "block", line, endLine } });

/** The characters `from..to` of the content of the one code block at lines `first..last`, as the page sends them. */
export const code = (content: string, from: number, to: number, first: number, last: number) => (): Passage => ({
  selection: { kind: "block", line: first, endLine: last },
  target: { ...codeTargetAt(content, 1, from, to)! },
});

export const shownAs = (written: string): string => `https://page.test/${written}`;

/** The first picture of the element of the lines `line..endLine`, shown under the address of `written`. */
export const picture = (written: string, line: number, endLine = line, image = 1) => (): Passage => ({
  selection: { kind: "block", line, endLine },
  target: {
    kind: "image", image, line, endLine, src: shownAs(written), width: 100, height: 100,
    frames: [{ x: 1, y: 1, width: 10, height: 10 }],
  },
});

export interface Box {
  s: Setup;
  document: HostDocument;
  preview: any;
  passage: Passage;
  /** The revision of the render the box was opened on. */
  revision: number;
}

/** The preview renders the document as it is now. */
export function render({ document, preview }: Pick<Box, "document" | "preview">): void {
  preview.stage = {
    ...preview.stage,
    activeDocumentRevision: document.revision,
    requestId: preview.stage.requestId + 1,
    sourceText: document.getText(),
  };
}

/** A preview of `source`, not yet rendered again since its load. */
export function shown(source: string): { s: Setup; document: HostDocument; preview: any } {
  const s = setup();
  const document = s.openDocument(source);
  const resources = new Map(["a.png", "b.png"].map((name) => [shownAs(name), w(name)]));
  const preview = s.preview({ webview: { resources } });
  render({ document, preview });
  return { s, document, preview };
}

/** A new-comment box opened on `passage` of `source`. */
export async function openBox(source: string, passage: (source: string) => Passage, boxId = "box-1"): Promise<Box> {
  const { s, document, preview } = shown(source);
  const revision = Number(document.revision);
  await s.send("previewCommentBoxOpen", { boxId, documentId: DOCUMENT_ID, revision }, preview);
  return { s, document, preview, passage: passage(source), revision };
}

/** Writes `text` into the document from outside the preview. */
export async function change({ s, document }: Pick<Box, "s" | "document">, text: string): Promise<void> {
  await s.store.applyEdits(document, [{ start: 0, end: document.getText().length, text }]);
}

export const createMessage = ({ passage, revision }: Box, boxId = "box-1"): Record<string, unknown> =>
  ({ boxId, documentId: DOCUMENT_ID, ...passage, body: "My remark", revision });

export const answers = (s: Setup, type = "previewCommentResult"): Array<Record<string, any>> =>
  s.posted.filter((message) => message.type === type);

/** The text the markers of the one thread stand around. */
export function marked(text: string): string | undefined {
  return /<!-- COMMENT:(t_\w+):start -->\n?([\s\S]*?)\n?<!-- COMMENT:\1:end -->/u.exec(text)?.[2];
}

/** Saves the box and checks that one step only added the comment, around `held`. */
export async function saves(box: Box, held: string): Promise<void> {
  const before = box.document.getText();
  const applied = box.s.store.applied.length;
  await box.s.send("previewCommentCreate", createMessage(box), box.preview);
  assert.deepEqual(answers(box.s).map(({ ok, reason }) => [ok, reason]), [[true, undefined]]);
  assert.equal(marked(box.document.getText()), held, box.document.getText());
  assert.equal(box.s.store.applied.length, applied + 1, "one undo removes the comment only");
  const { edits, options } = box.s.store.applied.at(-1)!;
  assert.ok(edits.every((edit) => edit.start === edit.end), "nothing of the changed text is replaced");
  assert.deepEqual(options, { ownUndoStep: true });
  assert.notEqual(box.document.getText(), before);
}

/** Saves the box and checks that it is refused as a conflict with `alert`, nothing written. */
export async function conflicts(box: Box, alert: string): Promise<void> {
  const before = box.document.getText();
  const applied = box.s.store.applied.length;
  await box.s.send("previewCommentCreate", createMessage(box), box.preview);
  const [answer] = answers(box.s);
  assert.deepEqual([answer!.ok, answer!.reason, answer!.conflict, answer!.boxId], [false, alert, true, "box-1"], before);
  assert.deepEqual(box.s.warnings, [`Could not save the comment: ${alert}`]);
  assert.equal(box.document.getText(), before, "the document is the same byte for byte");
  assert.equal(box.s.store.applied.length, applied);
  assert.deepEqual(box.s.writes, []);
}
