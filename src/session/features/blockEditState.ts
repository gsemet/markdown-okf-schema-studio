/**
 * The state of a page's inline block edits, owned by the block edit controller of `./blockEdits`.
 */

import type { BlockEditMessage, PageMessageOf } from "../../core/protocol/pageToHost";
import type { Revision } from "../../core/protocol/revision";
import { EditLock } from "../../core/state/editLock";
import type { InsertionPlan } from "../../core/mapping/insertion";
import type { UnsavedText } from "./detachedEdits";

/** The block edit the host holds for the page's open inline editor. */
export interface ActiveBlockEdit {
  editId: string;
  documentId: string;
  revision: Revision;
  requestId: number;
  line: number;
  endLine: number;
  sourceStartOffset: number;
  originalText: string;
  lastSavedText: string;
  pendingText?: string;
  /** Set for block insertions: where and how the new block is written. */
  insertion?: InsertionPlan;
  insertAfterLine?: number;
  /**
   * Set for a block written in place of a blank line: the line (`endLine` is `line`) and the text it held. The page
   * never sees it (its `originalText` stays empty). An emptied editor and a cancel put this text back, byte
   * for byte, with any separator an autosave added.
   */
  blankRunRegion?: { line: number; endLine: number; itemLine?: number; containerLine?: number; text: string };
  finalRequested: boolean;
  /** The final save asked to delete the block when its text is only whitespace (a top-level block or list item). */
  deleteWhenEmpty?: boolean;
  cancelRequested: boolean;
  /** The writer cancelled the editor while this final save was in flight: the save outlives the editor (CR 475). */
  detached?: boolean;
  applying: boolean;
  hasAppliedEdit: boolean;
  /** The document's revision after the session's last write: while it holds, the next write joins that undo step. */
  writtenRevision?: Revision;
  lastMessage: BlockEditMessage;
}

/** The edits of one page (owned by the block edit controller). */
export interface EditState {
  /** Release and deferral decisions of the inline block-edit lock (STAB-02, STAB-03). */
  lock: EditLock;
  /** The block edit the host holds, until its final save completed. */
  active?: ActiveBlockEdit;
  /**
   * Images pasted into the open editor and saved next to the document, until a block save wrote the
   * text that refers to them (removed when the file turns out read-only, so none is left orphan).
   */
  pastedImages?: string[];
  /** Frontmatter and checkbox saves whose edit is still being applied (CR 025). */
  pendingSaves: Set<Promise<unknown>>;
  /** Flush requests posted to the page and not answered yet, by flush id (CR 025). */
  flushWaiters: Map<string, () => void>;
  flushSequence: number;
  /**
   * The save command (CR 312) waits for the page's save request: `timer` is the bounded fallback that
   * saves when the page never answers; `fired` marks a fallback that already saved, so the late
   * request does not save again.
   */
  saveFallback?: { timer?: ReturnType<typeof setTimeout>; fired: boolean };
  /**
   * Session flushes waiting for the page's save request (`EditWaits.flushSession`): each is told
   * whether the host's edits had settled when the request was handled.
   */
  saveWaiters: Array<(settled: boolean) => void>;
  /** The text of a final save that failed, until the page says whether it shows it again (CR 475). */
  unsaved?: UnsavedText;
  /** An open that arrived during a detached edit, answered when that edit ends (CR 475). */
  heldOpen?: PageMessageOf<"previewEditOpen">;
  /** The page editor the page was asked to report the close of (`previewEditorWatch`, STAB-03). */
  watchedPageEditorId?: string;
  /** An explicit refresh asked for the next render: it reaches the page even over an open editor. */
  forceNextResult?: boolean;
  /**
   * Test hook only (`holdEditSourcesForTests`): while set, the source of an opened block editor is
   * queued here instead of being posted, so a real-window test can make it arrive late.
   */
  heldSources?: Array<() => void>;
  /** Test hook only (`holdBlockEditAppliesForTests`): while set, a block edit's write waits here, so a final save stays in flight. */
  heldApplies?: Array<() => void>;
}

/** A fresh {@link EditState}. */
export function createEditState(): EditState {
  return { lock: new EditLock(), pendingSaves: new Set(), flushWaiters: new Map(), flushSequence: 0, saveWaiters: [] };
}
