/**
 * The `DocumentStore` of the web host: documents in memory, with the undo and redo a browser does
 * not give a document of its own. Every `applyEdits` is one undo step; `undo()` and `redo()` change
 * the text and fire the change with its `reason`; a new edit drops the redo steps; `setText` (an
 * outside change, the application's own) and `reload` clear the history. It never writes a file: the
 * application saves from `onChange`. No host API, no Node built-ins.
 */

import { applyTextEdits, sourceLines, type TextEdit } from "../core/edits/textEdit";
import { RevisionCounter, type Revision } from "../core/protocol/revision";
import type {
  DocumentChange,
  DocumentStore,
  EndOfLine,
  HostDocument,
} from "../host-api/documentStore";
import { EventSource } from "../host-api/events";
import { lineAtOffset, replacementEdit } from "./textChanges";

/** The undo steps kept per document: the oldest is forgotten past it. */
export const MAX_UNDO_STEPS = 200;

/** One undo step: the text before and after one applied change. */
interface UndoStep {
  before: string;
  after: string;
}

/** One document of a {@link WebDocumentStore}. */
class WebDocument implements HostDocument {
  public isDirty = false;
  public text: string;
  public undoSteps: UndoStep[] = [];
  public redoSteps: UndoStep[] = [];

  public constructor(
    public readonly id: string,
    public readonly path: string | undefined,
    text: string,
    private readonly revisions: RevisionCounter,
  ) {
    this.text = text;
  }

  public get revision(): Revision {
    return this.revisions.current(this.id);
  }

  public get eol(): EndOfLine {
    return this.text.includes("\r\n") ? "\r\n" : "\n";
  }

  public get lineCount(): number {
    return sourceLines(this.text).count;
  }

  public getText(): string {
    return this.text;
  }

  public lineText(index: number): string {
    return sourceLines(this.text).text(index);
  }
}

/** Options of a {@link WebDocumentStore}. */
export interface WebDocumentStoreOptions {
  /** Reads a document the store does not hold yet; without it, `open` rejects for such a document. */
  load?: (id: string) => Promise<string>;
}

/** The store of the web host. */
export interface WebDocumentStore extends DocumentStore {
  /** Adds (or replaces) a document; `path` makes it a file document. */
  add(id: string, text: string, path?: string): HostDocument;
  /** Undoes the last step of a document; false when there is none. Fires the change with reason `undo`. */
  undo(id: string): boolean;
  /** Redoes the last undone step of a document; false when there is none. Fires the change with reason `redo`. */
  redo(id: string): boolean;
  /**
   * Replaces the whole text with one edit (the common beginning and end are kept), as a change of
   * somebody else: no reason, not applying. Clears the history. False when the text is the same.
   */
  setText(id: string, text: string): boolean;
  /** The undo and redo steps a document holds. */
  history(id: string): { undo: number; redo: number };
}

// @implements_req SwRS-MDOKFSTUDIO-BLOCK-289
/** Creates an empty web document store. Ids of file documents are `file://` URIs. */
export function createWebDocumentStore(options: WebDocumentStoreOptions = {}): WebDocumentStore {
  const revisions = new RevisionCounter();
  const documents = new Map<string, WebDocument>();
  const changes = new EventSource<DocumentChange>();
  /** Edits being applied, per document id: the change event fires while its edit is in flight. */
  const applying = new Map<string, number>();

  const add = (id: string, text: string, path?: string): WebDocument => {
    const document = new WebDocument(id, path, text, revisions);
    documents.set(id, document);
    return document;
  };

  /** Moves a document to `next` with the changes of `edits` (planned on its current text) and fires. */
  const change = (stored: WebDocument, edits: readonly TextEdit[], next: string, reason?: "undo" | "redo", own = true): void => {
    const previous = stored.text;
    stored.text = next;
    stored.isDirty = true;
    revisions.advance(stored.id);
    if (own) applying.set(stored.id, (applying.get(stored.id) ?? 0) + 1);
    try {
      changes.fire({
        document: stored,
        changes: [...edits].sort((left, right) => right.start - left.start).map((edit) => ({
          start: edit.start,
          length: edit.end - edit.start,
          startLine: lineAtOffset(previous, edit.start),
          endLine: lineAtOffset(previous, edit.end),
          text: edit.text,
        })),
        ...(reason ? { reason } : {}),
      });
    } finally {
      if (own) {
        const count = (applying.get(stored.id) ?? 1) - 1;
        if (count > 0) applying.set(stored.id, count);
        else applying.delete(stored.id);
      }
    }
  };

  const step = (id: string, from: "undoSteps" | "redoSteps", to: "undoSteps" | "redoSteps", reason: "undo" | "redo"): boolean => {
    const stored = documents.get(id);
    const top = stored?.[from].pop();
    if (!stored || !top) return false;
    const target = reason === "undo" ? top.before : top.after;
    const edit = replacementEdit(stored.text, target);
    stored[to].push(top);
    if (edit) change(stored, [edit], target, reason, false);
    return true;
  };

  const store: WebDocumentStore = {
    add,
    get: (id) => documents.get(id),
    async open(id) {
      const existing = documents.get(id);
      if (existing) return existing;
      if (!options.load) throw new Error(`The document ${id} is not in the store.`);
      const text = await options.load(id);
      return documents.get(id) ?? add(id, text, id.startsWith("file://") ? store.pathOf(id) : undefined);
    },
    // Each segment is escaped on its own, so `#`, `?` and `%` in a name survive the `open` decode.
    idOf: (path) => `file://${path.split("/").map(encodeURIComponent).join("/")}`,
    pathOf: (id) => decodeURIComponent(id.startsWith("file://") ? id.slice("file://".length) : id.replace(/^[a-z][\w+.-]*:/iu, "")),
    applyEdits(document, edits) {
      const stored = documents.get(document.id);
      if (!stored) return Promise.resolve(false);
      let next: string;
      try {
        next = applyTextEdits(stored.text, edits);
      } catch (error) {
        return Promise.reject(error);
      }
      // An edit that leaves the text as it was is a success that changes nothing: no step, no event.
      if (next === stored.text) return Promise.resolve(true);
      stored.undoSteps.push({ before: stored.text, after: next });
      if (stored.undoSteps.length > MAX_UNDO_STEPS) stored.undoSteps.shift();
      stored.redoSteps = [];
      change(stored, edits, next);
      return Promise.resolve(true);
    },
    isApplying: (id) => applying.has(id),
    // The application saves from `onChange`: there is nothing to write, and the document stays as it is.
    save: () => Promise.resolve(true),
    onDidChange: changes.event,
    undo: (id) => step(id, "undoSteps", "redoSteps", "undo"),
    redo: (id) => step(id, "redoSteps", "undoSteps", "redo"),
    setText(id, text) {
      const stored = documents.get(id);
      if (!stored) return false;
      const edit = replacementEdit(stored.text, text);
      if (!edit) return false;
      stored.undoSteps = [];
      stored.redoSteps = [];
      change(stored, [edit], text, undefined, false);
      return true;
    },
    history(id) {
      const stored = documents.get(id);
      return { undo: stored?.undoSteps.length ?? 0, redo: stored?.redoSteps.length ?? 0 };
    },
  };
  return store;
}
