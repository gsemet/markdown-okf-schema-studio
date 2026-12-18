/**
 * Host-to-page messages: every message a host sends to a preview page, as one discriminated union,
 * and the page's filter {@link createHostMessageFilter}, which says per type how a message is
 * matched to the page and what payload it must have. Pure module: no host API, no DOM, no Node
 * built-ins.
 *
 * Adding a message type takes three steps:
 *   1. Add its interface to {@link HostToPageMessage}.
 *   2. Add its rule to the table in {@link createHostMessageFilter}: the addressing (see
 *      {@link HostMessageAddressing}) and, when the page must refuse some payloads, a validator.
 *   3. Register the page handler on the page's router (`router.on(type, handler)`, see
 *      `src/page/hostMessages.ts`) in the page feature that owns it (`src/page/`), and send it from
 *      the host through its typed `postToPage`.
 *
 * The page imports {@link createHostMessageFilter} through its bundle (`src/page/main.ts`).
 */

import type { CommentThread } from "../comments/commentModel";
import type { ImageTarget } from "../comments/imageTarget";
import { isMovedStatusDiagnostics, isThreadChangeUpdate, type MovedStatusDiagnostic, type ThreadChangeUpdate } from "../comments/threadChangeUpdate";
import { isBoundedString, type PageIdentity, type RenderIdentity } from "./envelope";
import { isStudioMode, type StudioMode } from "./studioMode";

/** A message addressed to the exact render a page shows. */
export interface RenderMessage<T extends string> extends PageIdentity {
  /** The message type, the discriminant of {@link HostToPageMessage}. */
  readonly type: T;
}

/** A 1-based, inclusive range of source lines. */
export interface SourceLineRange {
  start: number;
  end: number;
}

/** One line of a status region: a render diagnostic. */
export interface StatusDiagnostic {
  severity: string;
  text: string;
  code?: string;
}

/** The floating "Preview pending" overlay is shown or hidden. */
export interface PreviewPendingOverlayMessage extends RenderMessage<"previewPendingOverlay"> {
  visible: boolean;
  label: string;
  message: string;
}

/** A new properties table (frontmatter) for the page; `seq` orders the tables of one render. */
export interface PreviewPropertiesTableMessage extends RenderMessage<"previewPropertiesTable"> {
  seq: number;
  markup: string;
}

/** The render a content patch moves the page to, with the reading position to restore. */
export interface ContentPatchNext extends RenderIdentity {
  /** Fractional source line to show at the reading line. */
  initialAnchor?: number;
  /** The edited element's source line and viewport top (anchoring rule R7). */
  initialPin?: { line: number; viewportTop: number };
}

/**
 * Surgical block-range replacement for chunked documents: keeps the first `prefixElements` and
 * last `suffixElements` host top-level content elements untouched, replaces only the middle range
 * with `replaceHtml`, and shifts source-position attributes on kept suffix elements when
 * `suffixLineDelta` or `suffixBlockDelta` is non-zero.
 */
export interface ContentPatchDelta {
  /** Expected total host top-level content elements (excluding blank-runs marker) before the patch. */
  readonly previousElements: number;
  /** Leading host top-level content elements kept unchanged. */
  readonly prefixElements: number;
  /** Trailing host top-level content elements (excluding blank-runs marker) kept unchanged. */
  readonly suffixElements: number;
  /** Sanitized HTML replacing the middle element range. */
  readonly replaceHtml: string;
  /** Vertical line shift applied to source-line attributes and tab/radio IDs in kept suffix elements. */
  readonly suffixLineDelta: number;
  /** Block-index shift applied to `data-sphinx-preview-block="source-block-N"` in kept suffix elements. */
  readonly suffixBlockDelta: number;
  /** New `data-okf-blank-runs` value when changed. */
  readonly blankRuns?: string;
  /** Whether the new content contains an aligned float (`data-okf-aligned-float`). */
  readonly hasAlignedFloat?: boolean;
}

/**
 * The page's new content, replaced in place (T34). The message is addressed to the render the page
 * shows; `next` names the render it moves to.
 */
export interface PreviewContentPatchMessage extends RenderMessage<"previewContentPatch"> {
  next: ContentPatchNext;
  /** The sanitized inner HTML of the content container (empty when `delta` carries the update). */
  contentHtml: string;
  /** Optional surgical delta replacing only changed chunks while keeping untouched blocks in place. */
  delta?: ContentPatchDelta;
  status: "pending" | "success" | "stale" | "error" | "missing-source" | "recovery";
  label: string;
  message?: string;
  diagnostics: readonly StatusDiagnostic[];
  /** The blocks that glow after a change made outside the preview (CR 046). */
  updatedRanges?: readonly SourceLineRange[];
}

/** The answer to `previewFrontmatterSave`: saved, or the error the field shows. */
export interface PreviewFrontmatterResultMessage extends RenderMessage<"previewFrontmatterResult"> {
  editId: string;
  saved?: true;
  /** With `saved`: the plan changed no text, so nothing was written and no render follows. */
  unchanged?: true;
  error?: string;
}

/**
 * The answer to a block-edit message: the source text to edit, the error the editor shows, or
 * `done` (the final save ended with nothing to render: the editor closes).
 */
export interface PreviewEditSourceMessage extends RenderMessage<"previewEditSource"> {
  editId: string;
  error?: string;
  /**
   * With `error` of a final save: the text the writer typed, which the host could not write. The
   * page puts it back in a reopened editor (CR 475).
   */
  unsavedText?: string;
  done?: true;
  /** With `done` of a detached save: the render of the save follows, the save is not over until then. */
  renderFollows?: true;
  line?: number;
  endLine?: number;
  originalText?: string;
  insertAfterLine?: number;
}

/** The answer to `previewCheckboxToggle`. */
export interface PreviewCheckboxResultMessage extends RenderMessage<"previewCheckboxResult"> {
  editId: string;
  saved?: true;
  error?: string;
}

/** The answer to `previewLabelRename`, matched by `editId`. */
export interface PreviewLabelRenameResultMessage extends RenderMessage<"previewLabelRenameResult"> {
  editId?: string;
  ok: boolean;
  /** Uses of the old name left in the document. */
  remainingRefs?: number;
  reason?: string;
}

/** The answer to a move of a block. */
export interface PreviewBlockMoveResultMessage extends RenderMessage<"previewBlockMoveResult"> {
  ok: boolean;
  /** The moved block's new first line. */
  line?: number;
  reason?: string;
}

/** The answer to a copy, cut or paste of blocks. */
export interface PreviewBlocksResultMessage extends RenderMessage<"previewBlocksResult"> {
  op: "copy" | "cut" | "delete" | "paste" | "delete-blank-lines";
  ok: boolean;
  reason?: string;
}

/** The page message types that are host round trips answered by `<type>Result`. */
export type HostRequestType =
  | "previewCopyText"
  | "previewExportHtml"
  | "previewThreadReply"
  | "previewThreadDelete"
  | "previewFindReplace"
  | "previewListTargets"
  | "previewListCitations"
  | "previewPickDocument"
  | "previewPickImage"
  | "previewPasteImage"
  | "previewPasteHtml"
  | "previewPlantUmlInclude";

/**
 * The answer to a host round trip, matched by `editId` (an edit can move the revision before the
 * answer arrives). The payload depends on the request.
 */
export interface HostRequestResultMessage extends RenderMessage<`${HostRequestType}Result`> {
  editId: string;
  ok: boolean;
  reason?: string;
  /** List requests: the choices and whether the list was cut. */
  items?: ReadonlyArray<{ value: string; label: string; detail?: string }>;
  truncated?: boolean;
  /** Pickers: the chosen path, or `cancelled`. */
  path?: string;
  cancelled?: boolean;
  /** Pasted image, HTML export: the name the file was written under. */
  fileName?: string;
  /** HTML export: the images the file could not embed. */
  missingImages?: number;
  /** Pasted HTML: the Markdown it became. */
  markdown?: string;
  /**
   * Find and replace: the matches replaced (a dry run: that would be replaced), and the ones the
   * host could not map to the source.
   */
  replaced?: number;
  skipped?: number;
  /** PlantUML include: the id of the file read and its text. */
  id?: string;
  text?: string;
}

/** The text editor scrolled or its selection moved: the page follows. */
export interface SourceScrollMessage extends RenderMessage<"sourceScroll"> {
  line?: number;
  selectionLine?: number;
  /** Scroll to `line` even when the preview does not follow the editor (a Back or Next move). */
  reveal?: boolean;
}

/**
 * Reveal a source line and mark it with the line marker (an arrow and a band), as a search result
 * or a jump asked. `line` is 1-based; the router refuses anything else.
 */
export interface PreviewRevealLineMessage extends RenderMessage<"previewRevealLine"> {
  line: number;
  /**
   * Whether the page scrolls: `"reading-line"` (absent too) always scrolls the line to the reading
   * line; `"if-off-screen"` scrolls only when the line is not on screen below the sticky headings.
   */
  scroll?: RevealScroll;
}

/** How the page scrolls for a revealed line. */
export type RevealScroll = "reading-line" | "if-off-screen";

/** The host asks the page to remove its line marker (the marked document was edited from the text editor). */
export interface PreviewLineMarkerClearMessage extends RenderMessage<"previewLineMarkerClear"> {}

/** The targets of the links the page discovered (answer to `previewLinkDiscover`). */
export interface PreviewLinkTargetsMessage extends RenderMessage<"previewLinkTargets"> {
  targets: ReadonlyArray<{ request: string; kind?: string; path?: string; reason?: string }>;
}

/** What the navigation history of the panel allows. */
export interface PreviewHistoryStateMessage extends RenderMessage<"previewHistoryState"> {
  canBack: boolean;
  canForward: boolean;
}

/** Whether the gray comment chips show. */
export interface PreviewShowCommentsMessage extends RenderMessage<"previewShowComments"> {
  showComments: boolean;
}

/**
 * The full text of the document of the render the page shows (frontmatter included): the page cuts
 * the raw Markdown of a copied selection from it.
 */
export interface PreviewSourceTextMessage extends RenderMessage<"previewSourceText"> {
  text: string;
}

/** The source lines that differ from HEAD, and whether the marks are enabled (T16). */
export interface PreviewIncomingChangesMessage extends RenderMessage<"previewIncomingChanges"> {
  enabled: boolean;
  ranges: readonly SourceLineRange[];
  /**
   * The runs of lines removed since HEAD (CR 463), each a hunk with an empty current side: the page
   * marks where they were and the tooltip names the base lines `baseStart..baseEnd`.
   */
  removed?: readonly BaselineHunk[];
}

/** One difference with HEAD: base lines `baseStart..baseEnd` became lines `start..end` (empty: end = start - 1). */
export interface BaselineHunk {
  baseStart: number;
  baseEnd: number;
  start: number;
  end: number;
}

/**
 * The text at HEAD rendered like the page (`html`: the sanitized inner HTML of the content container,
 * its blocks numbered with the lines of the HEAD text) and the hunks that tell which HEAD lines became
 * which current lines. The side-by-side diff of changed blocks is made from it.
 */
export interface PreviewBaselineDiffMessage extends RenderMessage<"previewBaselineDiff"> {
  html: string;
  hunks: readonly BaselineHunk[];
  /**
   * False when no comparison with the last commit can be made for the shown document (not known to Git,
   * HEAD text not renderable, untrusted workspace, not a `file:` document): `html` is empty, `hunks` empty,
   * and the page says so while the side-by-side mode is on. True otherwise (a document identical to its
   * last commit is available, with no hunk).
   */
  available: boolean;
}

/**
 * A review thread as the page gets it: kept in the Markdown file (`document`) or read from its
 * `.comments.json` file (`json`). An orphaned thread of the document says why.
 */
export type PostedCommentThread = CommentThread & {
  source: "document" | "json";
  orphaned?: boolean;
  reason?: string;
  /**
   * The target of an anchored thread of the document. A code block passage: the rank of the code
   * block between its markers, and where the passage is in the content of that block (absent: not
   * found). Frames on a picture: the target as the file holds it.
   */
  target?: { kind: "code"; block: number; from?: number; to?: number } | ImageTarget;
  targetNotFound?: boolean;
  /**
   * The thread's code target can be set: its markers stand on lines of their own around a code
   * block that no other block holds, around a code block inside such a block, or around other
   * content. Sent for a thread with a target or on a code block.
   */
  retarget?: "codeBlock" | "innerCodeBlock" | "content" | "text";
  /** The thread has no target and its markers wrap one picture and nothing else. */
  wrapsOnePicture?: true;
};

/** The review comment threads of the document (T42), orphaned ones flagged. */
export interface PreviewCommentsMessage extends RenderMessage<"previewComments"> {
  threads: readonly PostedCommentThread[];
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-076
/**
 * A comment action changed nothing of the page but its comments: the page moves to `newRevision`
 * in place (its source lines renumbered, markers removed and added) and places `threads`. The
 * message is addressed to the render the page shows; the page answers `previewThreadChangeApplied`
 * or `previewThreadChangeRefused` with the same new revision.
 */
export interface PreviewThreadChangeMessage extends RenderMessage<"previewThreadChange"> {
  newRevision: number;
  update: ThreadChangeUpdate;
  threads: readonly PostedCommentThread[];
  /** The lines of the status region whose line number the action moved; absent when none did. */
  movedDiagnostics?: readonly MovedStatusDiagnostic[];
}

/** How a comment create, reply, resolve, delete or retarget ended. */
export interface PreviewCommentResultMessage extends RenderMessage<"previewCommentResult"> {
  ok: boolean;
  reason?: string;
  /** A retarget of a text thread that left both markers where they were: nothing was written. */
  unchanged?: true;
  kind: string;
  threadId?: string;
}

/** The host is about to replace the page: post the final saves, then `previewEditFlushed`. */
export interface PreviewFlushEditMessage extends RenderMessage<"previewFlushEdit"> {
  flushId: string;
}

/** Scroll to an anchor of the page (a same-page link). */
export interface NavigateAnchorMessage extends RenderMessage<"navigateAnchor"> {
  /** The link's fragment (`#name`). */
  value: string;
  /** The source lines the fragment resolved to, when the host knows them. */
  sourceLine?: number;
  sourceEndLine?: number;
}

/** Report the close of this inline editor with `previewEditClosed` (STAB-03). */
export interface PreviewEditorWatchMessage {
  readonly type: "previewEditorWatch";
  /** The document the host follows (it may already be the next one): not matched. */
  readonly documentId: string;
  editId: string;
}

/** A file read by a PlantUML `!include` changed: the page draws its diagrams again. */
export interface PreviewPlantUmlIncludesChangedMessage {
  readonly type: "previewPlantUmlIncludesChanged";
  readonly documentId: string;
}

/** Whether a visible text editor shows the page's document (the anchor button can be used). */
export interface PreviewPairingMessage extends RenderMessage<"previewPairing"> {
  pairedTextEditor: boolean;
  /** True when the page is the Studio pane's of a source/Studio pair: the anchor button is the pair's link and stays usable. */
  sourceStudioPair?: boolean;
}

/** The color theme kind of the host changed. */
export interface ThemeChangedMessage extends RenderMessage<"themeChanged"> {
  themeKind: number;
}

/** The editing commands VS Code's own key bindings run on the text box that has the caret. */
export const PREVIEW_EDIT_COMMANDS = ["undo", "redo", "selectAll", "deleteLine"] as const;

/** One of {@link PREVIEW_EDIT_COMMANDS}. */
export type PreviewEditCommandName = (typeof PREVIEW_EDIT_COMMANDS)[number];

/** A key binding of the host ran an editing command: the page applies it to the focused text box. */
export interface PreviewEditCommandMessage extends RenderMessage<"previewEditCommand"> {
  command: PreviewEditCommandName;
}

/** The folding commands of the command palette, run on the focused preview. */
export const PREVIEW_FOLD_COMMANDS = ["foldAll", "unfoldAll"] as const;

/** One of {@link PREVIEW_FOLD_COMMANDS}. */
export type PreviewFoldCommandName = (typeof PREVIEW_FOLD_COMMANDS)[number];

/** A command of the host folds or unfolds every section of the page. */
export interface PreviewFoldCommandMessage extends RenderMessage<"previewFoldCommand"> {
  command: PreviewFoldCommandName;
}

/** A command of the host opens the find bar of the page (the key binding of Cmd/Ctrl+F). */
export interface PreviewFindCommandMessage extends RenderMessage<"previewFindCommand"> {
  command: "open";
}

// @implements_req SwRS-MDOKFSTUDIO-WORK-030
/** A command of the host (the key binding of Cmd/Ctrl+S) asks the page to flush its typed text, then request the save. */
export interface PreviewSaveCommandMessage extends RenderMessage<"previewSaveCommand"> {}

/** A command of the host (the palette) asks the page to send a snapshot of itself to export as HTML. */
export interface PreviewExportCommandMessage extends RenderMessage<"previewExportCommand"> {}

// @implements_req SwRS-MDOKFSTUDIO-EMBED-005
/** The mode of the Studio changed: the page shows or hides what the mode allows, without a reload. */
export interface PreviewModeMessage extends RenderMessage<"previewMode"> {
  mode: StudioMode;
}

// @implements_req SwRS-MDOKFSTUDIO-EMBED-022
/**
 * A notice of the host, shown inside the page (the browser answer of the host's information, warning
 * and error messages). With `actions` the page shows one button per label and answers with the
 * chosen label (`previewNoticeAnswer`); the answer is also sent when the notice is closed.
 */
export interface PreviewNoticeMessage extends RenderMessage<"previewNotice"> {
  noticeId: string;
  severity: "information" | "warning" | "error";
  message: string;
  actions?: readonly string[];
}

/** A modal question of the host, shown inside the page; the answer is `previewConfirmAnswer`. */
export interface PreviewConfirmMessage extends RenderMessage<"previewConfirm"> {
  confirmId: string;
  message: string;
  confirmLabel: string;
}

/** One entry of a folder listing of the file picker. */
export interface PickerEntry {
  name: string;
  /** The path the choice names, relative to the picker's root. */
  path: string;
  kind: "file" | "folder";
}

/**
 * The listing a file picker inside the page shows: the folder, its entries and, when the host can
 * search, `canSearch`. The first listing of a `pickerId` opens the picker; the page browses with
 * `previewPickerBrowse` and ends with `previewPickerChoice`.
 */
export interface PreviewPickerListingMessage extends RenderMessage<"previewPickerListing"> {
  pickerId: string;
  folder: string;
  entries: readonly PickerEntry[];
  truncated?: boolean;
  canSearch?: boolean;
  query?: string;
  error?: string;
}

/**
 * A new address for an image or media element that failed to load (`previewAssetFailed`): the
 * elements whose address is `src` take `url`. The host sends it when the new address needs no new
 * page policy; otherwise it loads the page again.
 */
export interface PreviewAssetUrlMessage extends RenderMessage<"previewAssetUrl"> {
  src: string;
  url: string;
}

/** Every message a host sends to a preview page. */
export type HostToPageMessage =
  | PreviewAssetUrlMessage
  | PreviewModeMessage
  | PreviewNoticeMessage
  | PreviewConfirmMessage
  | PreviewPickerListingMessage
  | PreviewPendingOverlayMessage
  | PreviewPropertiesTableMessage
  | PreviewContentPatchMessage
  | PreviewFrontmatterResultMessage
  | PreviewEditSourceMessage
  | PreviewCheckboxResultMessage
  | PreviewLabelRenameResultMessage
  | PreviewBlockMoveResultMessage
  | PreviewBlocksResultMessage
  | HostRequestResultMessage
  | SourceScrollMessage
  | PreviewRevealLineMessage
  | PreviewLineMarkerClearMessage
  | PreviewLinkTargetsMessage
  | PreviewHistoryStateMessage
  | PreviewShowCommentsMessage
  | PreviewSourceTextMessage
  | PreviewIncomingChangesMessage
  | PreviewBaselineDiffMessage
  | PreviewCommentsMessage
  | PreviewThreadChangeMessage
  | PreviewCommentResultMessage
  | PreviewFlushEditMessage
  | NavigateAnchorMessage
  | PreviewEditorWatchMessage
  | PreviewPlantUmlIncludesChangedMessage
  | PreviewPairingMessage
  | PreviewEditCommandMessage
  | PreviewFoldCommandMessage
  | PreviewFindCommandMessage
  | PreviewSaveCommandMessage
  | PreviewExportCommandMessage
  | ThemeChangedMessage;

/** The type names of {@link HostToPageMessage}. */
export type HostToPageType = HostToPageMessage["type"];

/** The host message of one type (or of a union of types). */
export type HostMessageOf<T extends HostToPageType> = Extract<HostToPageMessage, { type: T }>;

/**
 * How a page matches a host message to itself:
 * - `render`: document id, revision and request id must all equal the page's own;
 * - `document`: the document id must equal the page's; the render may differ;
 * - `own-id`: no identity; the message is matched by an id of its own (`editId`, `flushId`),
 *   because the host may already follow the next document or render.
 */
export type HostMessageAddressing = "render" | "document" | "own-id";

/** The page's rule for one host message type. */
export interface HostMessageRule {
  readonly addressing: HostMessageAddressing;
  /** The payload check; absent when the handler takes any payload of an addressed message. */
  readonly isValid?: (message: Readonly<Record<string, unknown>>) => boolean;
}

/** The page side of the protocol: whether a received value is a host message for this page. */
export interface HostMessageFilter {
  /** The rule of every host message type. */
  readonly rules: { readonly [T in HostToPageType]: HostMessageRule };
  /**
   * True when `value` is a host message of a known type, addressed to `page` by its rule, with a
   * payload its validator accepts.
   */
  accepts(value: unknown, page: PageIdentity): value is HostToPageMessage;
}

// @implements_req SwRS-MDOKFSTUDIO-PREVIEW-051
// @implements_req SwRS-MDOKFSTUDIO-PREVIEW-061
// @implements_req SwRS-MDOKFSTUDIO-TRUST-012
/**
 * The most characters of text a message carries either way: a content patch, a text saved from an
 * editor, and the text a refused save gives back.
 */
export const MAX_PAGE_TEXT_LENGTH = 20 * 1024 * 1024;

/** The bounds of the notice, confirmation and picker messages of the host. */
const MAX_STUDIO_ID_LENGTH = 100;
const MAX_NOTICE_LENGTH = 4000;
const MAX_NOTICE_ACTIONS = 8;
const MAX_NOTICE_ACTION_LENGTH = 100;
const MAX_PICKER_ENTRIES = 5000;
const MAX_PICKER_PATH_LENGTH = 4096;

/** The page's filter of host messages. */
export function createHostMessageFilter(): HostMessageFilter {
  // In-place content patch (T34): the limits the host's patch stays within.
  const PATCH_STATUSES = ["pending", "success", "stale", "error", "missing-source", "recovery"];
  const MAX_PATCH_DIAGNOSTICS = 500;
  // @implements_req SwRS-MDOKFSTUDIO-TRUST-012
  const isValidContentPatch = (message: Readonly<Record<string, unknown>>): boolean => {
    const next = message.next as Record<string, unknown> | undefined;
    if (!next || typeof next !== "object"
      || !Number.isSafeInteger(next.revision) || !Number.isSafeInteger(next.requestId)) return false;
    if (next.initialAnchor !== undefined && !Number.isFinite(next.initialAnchor)) return false;
    const pin = next.initialPin as Record<string, unknown> | undefined;
    if (pin !== undefined && (!pin || typeof pin !== "object"
      || !Number.isFinite(pin.line) || !Number.isFinite(pin.viewportTop))) return false;
    if (typeof message.contentHtml !== "string" || message.contentHtml.length > MAX_PAGE_TEXT_LENGTH) return false;
    const delta = message.delta as Record<string, unknown> | undefined;
    if (delta !== undefined) {
      if (
        !delta || typeof delta !== "object"
        || !Number.isSafeInteger(delta.previousElements) || (delta.previousElements as number) < 0
        || !Number.isSafeInteger(delta.prefixElements) || (delta.prefixElements as number) < 0
        || !Number.isSafeInteger(delta.suffixElements) || (delta.suffixElements as number) < 0
        || (delta.prefixElements as number) + (delta.suffixElements as number) > (delta.previousElements as number)
        || typeof delta.replaceHtml !== "string" || delta.replaceHtml.length > MAX_PAGE_TEXT_LENGTH
        || !Number.isSafeInteger(delta.suffixLineDelta)
        || !Number.isSafeInteger(delta.suffixBlockDelta)
        || (delta.blankRuns !== undefined
          && (typeof delta.blankRuns !== "string" || delta.blankRuns.length > MAX_PAGE_TEXT_LENGTH))
        || (delta.hasAlignedFloat !== undefined && typeof delta.hasAlignedFloat !== "boolean")
      ) return false;
    }
    if (!PATCH_STATUSES.includes(message.status as string)) return false;
    if (typeof message.label !== "string" || message.label.length > 500) return false;
    if (message.message !== undefined && (typeof message.message !== "string" || message.message.length > 20000)) return false;
    const diagnostics = message.diagnostics;
    return Array.isArray(diagnostics)
      && diagnostics.length <= MAX_PATCH_DIAGNOSTICS
      && diagnostics.every((entry) => entry && typeof entry.severity === "string"
        && entry.severity.length <= 50 && typeof entry.text === "string" && entry.text.length <= 20000
        && (entry.code === undefined || (typeof entry.code === "string" && entry.code.length <= 100)));
  };
  // @implements_req SwRS-MDOKFSTUDIO-TRUST-012
  const isValidEditSource = (message: Readonly<Record<string, unknown>>): boolean =>
    typeof message.editId === "string"
    && (message.error === undefined || typeof message.error === "string")
    && (message.unsavedText === undefined
      || (typeof message.unsavedText === "string" && message.unsavedText.length <= MAX_PAGE_TEXT_LENGTH))
    && (message.done === undefined || message.done === true)
    && (message.renderFollows === undefined || message.renderFollows === true)
    && (message.originalText === undefined
      || (typeof message.originalText === "string" && message.originalText.length <= MAX_PAGE_TEXT_LENGTH))
    && [message.line, message.endLine, message.insertAfterLine]
      .every((value) => value === undefined || (Number.isSafeInteger(value) && (value as number) >= 0));
  // @implements_req SwRS-MDOKFSTUDIO-TRUST-012
  const isValidFrontmatterResult = (message: Readonly<Record<string, unknown>>): boolean =>
    typeof message.editId === "string"
    && (message.saved === undefined || typeof message.saved === "boolean")
    && (message.unchanged === undefined || message.unchanged === true)
    && (message.error === undefined || typeof message.error === "string");
  const MAX_BASELINE_LENGTH = 20 * 1024 * 1024;
  const MAX_BASELINE_HUNKS = 100_000;
  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-007
  const isValidBaselineDiff = (message: Readonly<Record<string, unknown>>): boolean => {
    if (typeof message.html !== "string" || message.html.length > MAX_BASELINE_LENGTH) return false;
    if (typeof message.available !== "boolean") return false;
    const hunks = message.hunks;
    return Array.isArray(hunks) && hunks.length <= MAX_BASELINE_HUNKS && hunks.every((hunk) => {
      if (!hunk || typeof hunk !== "object") return false;
      const { baseStart, baseEnd, start, end } = hunk as Record<string, unknown>;
      return [baseStart, baseEnd, start, end].every((value) => Number.isSafeInteger(value) && (value as number) >= 0)
        && (baseEnd as number) >= (baseStart as number) - 1 && (end as number) >= (start as number) - 1;
    });
  };
  const render: HostMessageRule = { addressing: "render" };
  const ownId: HostMessageRule = { addressing: "own-id" };
  const isStudioId = (value: unknown): boolean => isBoundedString(value, MAX_STUDIO_ID_LENGTH) && value !== "";
  // @implements_req SwRS-MDOKFSTUDIO-EMBED-022
  const isValidNotice = (message: Readonly<Record<string, unknown>>): boolean =>
    isStudioId(message.noticeId)
    && (message.severity === "information" || message.severity === "warning" || message.severity === "error")
    && isBoundedString(message.message, MAX_NOTICE_LENGTH)
    && (message.actions === undefined || (Array.isArray(message.actions) && message.actions.length <= MAX_NOTICE_ACTIONS
      && message.actions.every((label) => isBoundedString(label, MAX_NOTICE_ACTION_LENGTH) && label !== "")));
  // @implements_req SwRS-MDOKFSTUDIO-EMBED-022
  const isValidPickerListing = (message: Readonly<Record<string, unknown>>): boolean =>
    isStudioId(message.pickerId)
    && isBoundedString(message.folder, MAX_PICKER_PATH_LENGTH)
    && Array.isArray(message.entries) && message.entries.length <= MAX_PICKER_ENTRIES
    && message.entries.every((entry: unknown) => {
      const { name, path, kind } = (entry ?? {}) as Record<string, unknown>;
      return isBoundedString(name, MAX_PICKER_PATH_LENGTH) && isBoundedString(path, MAX_PICKER_PATH_LENGTH)
        && (kind === "file" || kind === "folder");
    })
    && (message.truncated === undefined || typeof message.truncated === "boolean")
    && (message.canSearch === undefined || typeof message.canSearch === "boolean")
    && (message.query === undefined || isBoundedString(message.query, MAX_PICKER_PATH_LENGTH))
    && (message.error === undefined || isBoundedString(message.error, MAX_NOTICE_LENGTH));
  const rules: { readonly [T in HostToPageType]: HostMessageRule } = {
    // @implements_req SwRS-MDOKFSTUDIO-EMBED-005
    // The mode belongs to the document, not to one render: a patch in flight must not lose it.
    previewMode: { addressing: "document", isValid: (message) => isStudioMode(message.mode) },
    // @implements_req SwRS-MDOKFSTUDIO-EMBED-022
    previewNotice: { addressing: "document", isValid: isValidNotice },
    previewConfirm: {
      addressing: "document",
      isValid: (message) => isStudioId(message.confirmId) && isBoundedString(message.message, MAX_NOTICE_LENGTH)
        && isBoundedString(message.confirmLabel, MAX_NOTICE_ACTION_LENGTH) && message.confirmLabel !== "",
    },
    previewPickerListing: { addressing: "document", isValid: isValidPickerListing },
    // @implements_req SwRS-MDOKFSTUDIO-EMBED-022
    previewAssetUrl: {
      addressing: "document",
      isValid: (message) => isBoundedString(message.src, MAX_PICKER_PATH_LENGTH) && message.src !== ""
        && isBoundedString(message.url, MAX_PICKER_PATH_LENGTH) && /^(https?:|data:)/iu.test(message.url as string),
    },
    previewPendingOverlay: render,
    // @implements_req SwRS-MDOKFSTUDIO-TRUST-012
    previewPropertiesTable: { addressing: "render", isValid: (message) => typeof message.markup === "string" },
    previewContentPatch: { addressing: "render", isValid: isValidContentPatch },
    previewFrontmatterResult: { addressing: "render", isValid: isValidFrontmatterResult },
    // The answer to a detached save arrives after the editor closed, when a render may have moved
    // the page identity: the edit id names the save, the document names the page (CR 475).
    previewEditSource: { addressing: "document", isValid: isValidEditSource },
    previewCheckboxResult: render,
    // Matched by edit id: the rename itself moves the revision before the answer arrives.
    previewLabelRenameResult: ownId,
    // @implements_req SwRS-MDOKFSTUDIO-EDIT-020
    previewBlockMoveResult: render,
    previewBlocksResult: render,
    // Host round trips, matched by edit id by the page's pending requests.
    previewCopyTextResult: ownId,
    // @implements_req SwRS-MDOKFSTUDIO-PREVIEW-065
    previewExportHtmlResult: ownId,
    previewThreadReplyResult: ownId,
    previewThreadDeleteResult: ownId,
    previewFindReplaceResult: ownId,
    previewListTargetsResult: ownId,
    previewListCitationsResult: ownId,
    previewPickDocumentResult: ownId,
    previewPickImageResult: ownId,
    previewPasteImageResult: ownId,
    previewPasteHtmlResult: ownId,
    previewPlantUmlIncludeResult: ownId,
    sourceScroll: render,
    // @implements_req SwRS-MDOKFSTUDIO-WORK-036
    previewRevealLine: {
      addressing: "render",
      isValid: (message) => typeof message.line === "number" && Number.isSafeInteger(message.line) && message.line >= 1
        && (message.scroll === undefined || message.scroll === "reading-line" || message.scroll === "if-off-screen"),
    },
    // @implements_req SwRS-MDOKFSTUDIO-WORK-040
    previewLineMarkerClear: render,
    // @implements_req SwRS-MDOKFSTUDIO-TRUST-012
    previewLinkTargets: { addressing: "render", isValid: (message) => Array.isArray(message.targets) },
    previewHistoryState: render,
    previewShowComments: render,
    // @implements_req SwRS-MDOKFSTUDIO-EDIT-054
    previewSourceText: {
      addressing: "render",
      isValid: (message) => typeof message.text === "string" && message.text.length <= MAX_PAGE_TEXT_LENGTH,
    },
    previewIncomingChanges: render,
    previewBaselineDiff: { addressing: "render", isValid: isValidBaselineDiff },
    previewComments: render,
    // @implements_req SwRS-MDOKFSTUDIO-REVIEW-076
    previewThreadChange: {
      addressing: "render",
      isValid: (message) => Number.isSafeInteger(message.newRevision) && (message.newRevision as number) >= 0
        && isThreadChangeUpdate(message.update) && Array.isArray(message.threads)
        && (message.movedDiagnostics === undefined || isMovedStatusDiagnostics(message.movedDiagnostics)),
    },
    previewCommentResult: render,
    // @implements_req SwRS-MDOKFSTUDIO-TRUST-012
    // The host is about to switch document: the flush id is the match.
    previewFlushEdit: { addressing: "own-id", isValid: (message) => typeof message.flushId === "string" },
    navigateAnchor: render,
    // The editor id is the match; the document id may already be the next document.
    previewEditorWatch: { addressing: "own-id", isValid: (message) => typeof message.editId === "string" },
    previewPlantUmlIncludesChanged: { addressing: "document" },
    previewPairing: render,
    // @implements_req SwRS-MDOKFSTUDIO-EDIT-003
    previewEditCommand: {
      addressing: "render",
      isValid: (message) => (PREVIEW_EDIT_COMMANDS as readonly unknown[]).includes(message.command),
    },
    // @implements_req SwRS-MDOKFSTUDIO-PREVIEW-074
    previewFoldCommand: {
      addressing: "render",
      isValid: (message) => (PREVIEW_FOLD_COMMANDS as readonly unknown[]).includes(message.command),
    },
    // @implements_req SwRS-MDOKFSTUDIO-PREVIEW-041
    previewFindCommand: { addressing: "render", isValid: (message) => message.command === "open" },
    // @implements_req SwRS-MDOKFSTUDIO-WORK-030
    previewSaveCommand: render,
    // @implements_req SwRS-MDOKFSTUDIO-PREVIEW-065
    previewExportCommand: render,
    themeChanged: render,
  };
  return {
    rules,
    accepts(value: unknown, page: PageIdentity): value is HostToPageMessage {
      if (!value || typeof value !== "object") return false;
      const message = value as Readonly<Record<string, unknown>>;
      const type = message.type;
      if (typeof type !== "string" || !Object.prototype.hasOwnProperty.call(rules, type)) return false;
      const rule = rules[type as HostToPageType];
      const addressed = rule.addressing === "own-id"
        || (message.documentId === page.documentId
          && (rule.addressing === "document"
            || (message.revision === page.revision && message.requestId === page.requestId)));
      return addressed && (rule.isValid === undefined || rule.isValid(message));
    },
  };
}
