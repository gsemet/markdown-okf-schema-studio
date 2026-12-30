/**
 * The mode table of the page-message gate: what each page message type does to the document, and
 * which Studio modes (see `core/protocol/studioMode.ts`) allow it. The session enforces the mode, the
 * page is not trusted for it: a message the mode does not allow is answered with a refusal
 * (`PageMessageDispatcher`) and nothing is applied. The table is typed by the protocol union, so a
 * new page message type does not compile until it is classified here.
 */

import type { PageToHostMessage, PageToHostType } from "../core/protocol/pageToHost";
import {
  MODE_EDIT_REFUSED,
  MODE_WRITE_REFUSED,
  modeAllowsEditing,
  modeAllowsReadingWrites,
  type StudioMode,
} from "../core/protocol/studioMode";

/**
 * What a page message type does:
 * - `read`: nothing to the document (scrolling, links, preferences, answers to the host): allowed in
 *   every mode.
 * - `reading-write`: a write that reading mode offers today (a task list checkbox, a radio button, a
 *   comment): allowed in `limited` and `readwrite`.
 * - `edit`: a message only edit mode sends: allowed in `readwrite` only.
 * - `edit-entry`: the report of the Edit button: leaving edit mode is a `read`, entering it an `edit`.
 */
export type ModeClass = "read" | "reading-write" | "edit" | "edit-entry";

// @implements_req SwRS-MDOKFSTUDIO-EMBED-021
/** The mode class of every page message type. */
export const PAGE_MESSAGE_MODE_CLASSES: { readonly [T in PageToHostType]: ModeClass } = {
  previewReady: "read",
  previewContentPatchReceived: "read",
  previewContentPatchFailed: "read",
  previewScroll: "read",
  previewReveal: "read",
  previewState: "read",
  previewLink: "read",
  previewLinkDiscover: "read",
  previewThemeModeChanged: "read",
  previewRefresh: "read",
  previewAnchorModeChanged: "read",
  previewEditModeChanged: "edit-entry",
  previewEditOpen: "edit",
  previewEditSave: "edit",
  previewEditCancel: "edit",
  previewFrontmatterSave: "edit",
  previewCheckboxToggle: "reading-write",
  previewCopyText: "read",
  previewExportHtml: "read",
  previewHistoryGo: "read",
  previewViewPreferenceChanged: "read",
  previewSideBySideChanged: "read",
  previewBaselineRequested: "read",
  previewPaletteModeChanged: "read",
  previewLabelRename: "edit",
  previewDiagramTextEdit: "reading-write",
  previewThreadReply: "reading-write",
  previewThreadDelete: "reading-write",
  previewFindReplace: "edit",
  previewBlockMove: "edit",
  previewBlocksCopy: "edit",
  previewBlocksCut: "edit",
  previewBlocksDelete: "edit",
  previewBlankRunDelete: "edit",
  previewBlocksPaste: "edit",
  previewDropFiles: "edit",
  previewListTargets: "edit",
  previewListCitations: "edit",
  previewPickDocument: "edit",
  previewPickImage: "edit",
  previewPasteImage: "edit",
  previewPasteHtml: "edit",
  previewCommentCreate: "reading-write",
  previewCommentReply: "reading-write",
  previewCommentResolve: "reading-write",
  previewCommentDelete: "reading-write",
  previewCommentRetarget: "reading-write",
  previewCommentBoxOpen: "read",
  previewCommentBoxClose: "read",
  previewCommentBoxLocate: "read",
  previewPlantUmlInclude: "read",
  previewShowProblems: "read",
  previewSaveRequest: "read",
  previewWarningBannerClosed: "read",
  previewEditClosed: "read",
  previewEditReopen: "read",
  previewEditFlushed: "read",
  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-076
  previewThreadChangeApplied: "read",
  previewThreadChangeRefused: "read",
  previewNoticeAnswer: "read",
  previewConfirmAnswer: "read",
  previewPickerBrowse: "read",
  previewPickerChoice: "read",
  previewKeyDown: "read",
  previewAssetFailed: "read",
};

/** The class a message falls in: an Edit button report is an edit only when it turns edit mode on. */
function classOf(message: PageToHostMessage): Exclude<ModeClass, "edit-entry"> {
  const modeClass = PAGE_MESSAGE_MODE_CLASSES[message.type];
  if (modeClass !== "edit-entry") return modeClass;
  return (message as { editMode?: unknown }).editMode === true ? "edit" : "read";
}

/** Whether a session in `mode` handles `message`. */
export function modeAllows(mode: StudioMode, message: PageToHostMessage): boolean {
  switch (classOf(message)) {
    case "read":
      return true;
    case "reading-write":
      return modeAllowsReadingWrites(mode);
    case "edit":
      return modeAllowsEditing(mode);
  }
}

/** The reason the refusal of `message` gives: an edit and a reading-mode write say different things. */
export function modeRefusalReason(message: PageToHostMessage): string {
  return classOf(message) === "edit" ? MODE_EDIT_REFUSED : MODE_WRITE_REFUSED;
}
