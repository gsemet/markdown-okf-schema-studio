/**
 * The page-to-host message types: one interface per message a preview page sends, the
 * {@link PageToHostMessage} union, and the page-state family. The validators of these messages
 * are in `pageToHost.ts`, which re-exports every type of this module.
 */

import type { CodeTarget } from "../comments/codeTarget";
import type { DiagramTarget } from "../comments/diagramTarget";
import type { ImageRetarget, ImageTargetRequest } from "../comments/imageTarget";
import type { TextRetarget } from "../comments/textRetarget";
import type { ExportSnapshot } from "../export/exportSnapshot";
import type { CommentSelection } from "../comments/inFileFormat";
import type { PreviewThemeMode } from "../state/previewTheme";
import type { ViewPreferenceKey } from "../state/previewViewPreferences";
import type { PageIdentity } from "./envelope";

/** The envelope of every page message: its type and the identity of the render the page shows. */
export interface PageMessageBase<T extends string> extends PageIdentity {
  /** The message type, the discriminant of {@link PageToHostMessage}. */
  readonly type: T;
}

// ---------------------------------------------------------------------------------------------
// Page-state messages

/**
 * Optional fields any page-state message may carry. The validator checks the first group whenever
 * it is present; the second group is reported state that the host normalizes before use.
 */
export interface PageStateFields {
  /** A 1-based source line (the block the message is about, or the line to reveal). */
  line?: number;
  /** The last source line of that block. */
  endLine?: number;
  /** The source line at the reading line of the page. */
  sourceLine?: number;
  /** The fractional source line the page's scroll anchor holds (see `docs/scroll-anchoring.md`). */
  anchorLine?: number;
  /** The source line of the selection the page marks. */
  selectionLine?: number;
  /** The page's scroll offset in CSS pixels. */
  scrollTop?: number;
  /** The theme mode the toolbar shows. */
  previewThemeMode?: PreviewThemeMode;
  /** The state of the toolbar's anchor button. */
  anchorToEditor?: boolean;
  /** The state of the toolbar's edit button. */
  editMode?: boolean;
  /** The navigation request of a link (`data-sphinx-preview-navigation`). */
  request?: string;
  /** Not checked by the validator: the file of the revealed block. */
  sourceFile?: string;
  /** Not checked by the validator: reported page state, normalized by the host. */
  focusedBlockId?: string;
  /** Not checked by the validator: reported page state, normalized by the host. */
  selectedText?: string;
  /** Not checked by the validator: reported page state, normalized by the host. */
  openDisclosures?: number[];
  /** Not checked by the validator: reported page state, normalized by the host. */
  descriptionsCollapsed?: boolean;
  // @implements_req SwRS-MDOKFSTUDIO-FM-021
  /** Not checked by the validator: whether the frontmatter properties are folded; the host keeps it per panel only. */
  frontmatterCollapsed?: boolean;
  /** Not checked by the validator: set when the reader pressed that toggle (the only press the workspace choice follows). */
  viewToggle?: "descriptions" | "frontmatter";
  /** Not checked by the validator: how a reveal was started. */
  activation?: "click" | "keyboard";
}

/** A page-state message: the envelope plus the optional {@link PageStateFields}. */
export interface PageStateMessage<T extends string> extends PageMessageBase<T>, PageStateFields {}

/** The page listens and shows its render (after a load or a content patch). */
export interface PreviewReadyMessage extends PageStateMessage<"previewReady"> {
  /** True while the page has an inline block editor open. */
  blockEditOpen?: boolean;
}

/** The page accepted a content patch and starts applying it (sent before any other work). */
export type PreviewContentPatchReceivedMessage = PageStateMessage<"previewContentPatchReceived">;
/** Applying an accepted content patch threw: the page is in an unknown state. */
export type PreviewContentPatchFailedMessage = PageStateMessage<"previewContentPatchFailed">;

/** The reader scrolled the page: the host may move the text editor. */
export type PreviewScrollMessage = PageStateMessage<"previewScroll">;
/** The reader asked to reveal a block in the text editor (click or keyboard). */
export type PreviewRevealMessage = PageStateMessage<"previewReveal">;
/** The page's scroll and disclosure state, kept by the host for the next render. */
export type PreviewStateMessage = PageStateMessage<"previewState">;
/** The toolbar's Refresh button. */
export type PreviewRefreshMessage = PageStateMessage<"previewRefresh">;
/** The reader followed a link; `request` names it. */
export type PreviewLinkMessage = PageStateMessage<"previewLink">;

/** The links that came into view: the host answers with their targets (`previewLinkTargets`). */
export interface PreviewLinkDiscoverMessage extends PageStateMessage<"previewLinkDiscover"> {
  /** At most 64 navigation requests of at most 4096 characters. */
  requests: string[];
}

/** The theme mode chosen with the toolbar. */
export interface PreviewThemeModeChangedMessage extends PageStateMessage<"previewThemeModeChanged"> {
  previewThemeMode: PreviewThemeMode;
}

/** The anchor button was toggled: the preview follows the text editor or not. */
export interface PreviewAnchorModeChangedMessage extends PageStateMessage<"previewAnchorModeChanged"> {
  anchorToEditor: boolean;
}

/** The edit button was toggled (remembered for the workspace). */
export interface PreviewEditModeChangedMessage extends PageStateMessage<"previewEditModeChanged"> {
  editMode: boolean;
}

/** Fields shared by the three block-edit messages: which editor and which source lines. */
export interface BlockEditFields {
  /** The editor's id, repeated in the host's answer. */
  editId: string;
  line: number;
  endLine: number;
  /** Block insertion: the source line after which the new block goes (0 = start of the body). */
  insertAfterLine?: number;
  /**
   * Block insertion in place of a blank run: the lines of the run (`line` to `endLine`, two or more blank
   * lines) the new block replaces. Its `insertAfterLine` is the line above the run.
   */
  replaceBlankRun?: BlankRunFields;
}

/** The lines of a blank run: 1-based, inclusive. */
export interface BlankRunFields {
  line: number;
  endLine: number;
  /** A run inside a list: the first line of the list item that holds it (the host indents to it). */
  itemLine?: number;
  /**
   * A run inside a directive, a context-tag panel, a definition or a footnote: the line the host
   * reads the container's indent from (the opening fence or tag, the marker line, the label line).
   * Never together with `itemLine`.
   */
  containerLine?: number;
}

/** The fields of a save that the validator refuses on an open or a cancel. */
export interface NoSaveFields {
  final?: undefined;
  flush?: undefined;
  pinLine?: undefined;
  pinViewportTop?: undefined;
}

/** The page opens an inline block editor: the host answers with the block's source text. */
export interface PreviewEditOpenMessage extends PageStateMessage<"previewEditOpen">, BlockEditFields, NoSaveFields {
  line: number;
  endLine: number;
  /** True when the editor is a table cell editor: its table is `line` to `endLine`. */
  cellEditor?: true;
}

/** The text of an open block editor: an autosave (`final: false`) or the final save. */
export interface PreviewEditSaveMessage extends PageStateMessage<"previewEditSave">, BlockEditFields {
  line: number;
  endLine: number;
  originalText: string;
  editedText: string;
  /** False for an autosave; true or absent for the final save. */
  final?: boolean;
  /** A save sent by the flush before a navigation. */
  flush?: true;
  /** Final saves: source line and viewport top of the edited element (anchoring rule R7). */
  pinLine?: number;
  pinViewportTop?: number;
  /**
   * Final saves of a top-level body block or a list item: an editor text that is only whitespace
   * deletes the block with its separator instead of writing a placeholder line.
   */
  deleteWhenEmpty?: true;
}

/** The block editor was cancelled. */
export interface PreviewEditCancelMessage extends PageStateMessage<"previewEditCancel">, BlockEditFields, NoSaveFields {
  line: number;
  endLine: number;
}

/** The three block-edit messages. */
export type BlockEditMessage = PreviewEditOpenMessage | PreviewEditSaveMessage | PreviewEditCancelMessage;

/** A change of one frontmatter field from the properties table. */
export interface PreviewFrontmatterSaveMessage extends PageStateMessage<"previewFrontmatterSave"> {
  editId: string;
  fieldName: string;
  /** Absent for a value edit. */
  frontmatterAction?: "add" | "remove";
  /** For an add: the existing top-level field after which the new field is inserted. */
  afterField?: string;
  newFieldName?: string;
  /** The new value (absent only for a remove). */
  fieldValue?: unknown;
  fieldValueFormat?: "yaml";
  /** For a value edit: "plain" writes a safe string as a plain YAML scalar (a new custom key). */
  fieldValueStyle?: "plain";
  /** A value edit sent by the flush before a navigation: text that is not valid YAML is kept as typed. */
  flush?: true;
  pinLine?: number;
  pinViewportTop?: number;
}

/** A task-list checkbox or a radio option was clicked. */
export interface PreviewCheckboxToggleMessage extends PageStateMessage<"previewCheckboxToggle"> {
  editId: string;
  line: number;
  endLine: number;
  /** Zero-based column of the marker's opening bracket. */
  column: number;
  /** The requested state. */
  checked: boolean;
  /**
   * For a radio option (`( )` at the start of a list item): every option of its group, the clicked
   * one included, by the line and column of its opening parenthesis. `checked` is then true.
   */
  radioGroup?: Array<{ line: number; column: number }>;
}

/** Every page-state message. */
export type PageStateMessageUnion =
  | PreviewReadyMessage
  | PreviewContentPatchReceivedMessage
  | PreviewContentPatchFailedMessage
  | PreviewScrollMessage
  | PreviewRevealMessage
  | PreviewStateMessage
  | PreviewLinkMessage
  | PreviewLinkDiscoverMessage
  | PreviewThemeModeChangedMessage
  | PreviewRefreshMessage
  | PreviewAnchorModeChangedMessage
  | PreviewEditOpenMessage
  | PreviewEditSaveMessage
  | PreviewEditCancelMessage
  | PreviewFrontmatterSaveMessage
  | PreviewCheckboxToggleMessage
  | PreviewEditModeChangedMessage;

/** The type names of the page-state family, which accept a document id of any length. */
export const PAGE_STATE_MESSAGE_TYPES: ReadonlySet<PageStateMessageUnion["type"]> = new Set([
  "previewReady", "previewContentPatchReceived", "previewContentPatchFailed", "previewScroll", "previewReveal", "previewState", "previewLink", "previewLinkDiscover",
  "previewThemeModeChanged", "previewRefresh", "previewAnchorModeChanged", "previewEditOpen",
  "previewEditSave", "previewEditCancel", "previewFrontmatterSave", "previewCheckboxToggle",
  "previewEditModeChanged",
] as const);

/** Whether a page message belongs to the page-state family. */
export function isPageStateMessage(message: { readonly type: string }): message is PageStateMessageUnion {
  return (PAGE_STATE_MESSAGE_TYPES as ReadonlySet<string>).has(message.type);
}

// ---------------------------------------------------------------------------------------------
// Registered messages

/** A host round trip of the page: the answer (`<type>Result`) repeats `editId`. */
export interface HostRequestFields {
  editId: string;
}

/** A new text for a box or an arrow of a diagram, from the field over it (CR 753). */
export interface PreviewDiagramTextEditMessage extends PageMessageBase<"previewDiagramTextEdit">, HostRequestFields {
  /** The 1-based lines of the block that holds the diagram. */
  line: number;
  endLine: number;
  /** The element picked, as a thread names one. */
  target: DiagramTarget;
  text: string;
}

/** Raw code of a code block, copied to the clipboard by the host. */
export interface PreviewCopyTextMessage extends PageMessageBase<"previewCopyText">, HostRequestFields {
  text: string;
  /** True when the request follows a click the user made on the copy button (the host refuses without it). */
  userGesture: boolean;
}

/** The page as it shows now, to be written as one HTML file by the host (the Export button or the command). */
export interface PreviewExportHtmlMessage extends PageMessageBase<"previewExportHtml">, HostRequestFields {
  snapshot: ExportSnapshot;
  /** True when the request follows a click on the Export button; the command's snapshot has no click. */
  userGesture: boolean;
}

/** Back / Next of toolbar row 2: the host walks the panel's navigation history. */
export interface PreviewHistoryGoMessage extends PageMessageBase<"previewHistoryGo"> {
  direction: "back" | "forward";
}

/** A view preference of the toolbar, with a value valid for that preference. */
export interface PreviewViewPreferenceChangedMessage extends PageMessageBase<"previewViewPreferenceChanged"> {
  preference: ViewPreferenceKey;
  value: unknown;
}

/** The side-by-side diff of changed blocks was switched on or off (a view of the page, not a preference kept). */
export interface PreviewSideBySideChangedMessage extends PageMessageBase<"previewSideBySideChanged"> {
  on: boolean;
}

/** A click on a change bar or removed-lines marker asks for the HEAD rendering, once (CR 463). */
export interface PreviewBaselineRequestedMessage extends PageMessageBase<"previewBaselineRequested"> {}

/** The palette mode select of the edition palette (workspace state). */
export interface PreviewPaletteModeChangedMessage extends PageMessageBase<"previewPaletteModeChanged"> {
  mode: "strict" | "gfm" | "myst" | "full";
}

/** Rename of a MyST label from its anchor icon. */
export interface PreviewLabelRenameMessage extends PageMessageBase<"previewLabelRename"> {
  /** Not checked by the validator: repeated in the answer, which the page matches by it. */
  editId?: string;
  /** The source line of `(oldName)=`. */
  line: number;
  oldName: string;
  newName: string;
}

/** Reply to the inline comment thread (`<!-- THREAD`) at these source lines. */
export interface PreviewThreadReplyMessage extends PageMessageBase<"previewThreadReply">, HostRequestFields {
  line: number;
  endLine: number;
  text: string;
}

/** Delete the inline comment thread at these source lines. */
export interface PreviewThreadDeleteMessage extends PageMessageBase<"previewThreadDelete">, HostRequestFields {
  line: number;
  endLine: number;
}

/** One replacement of the find bar: a matched text of the rendered page and what it becomes. */
export interface FindReplaceItem {
  /** The source lines of the mapped block the match is in. */
  line: number;
  endLine: number;
  /** The matched text as the page shows it. */
  find: string;
  /** Which occurrence of `find` among the `occurrences` of the block's rendered text it is (0-based). */
  occurrence: number;
  occurrences: number;
  /** The replacement text (a regular expression's `$1` groups are already expanded). */
  replacement: string;
}

/**
 * Replace matches of the find bar: the host edits only the matched source spans. A dry run plans
 * the replacement and answers its counts without editing the document.
 */
export interface PreviewFindReplaceMessage extends PageMessageBase<"previewFindReplace">, HostRequestFields {
  items: FindReplaceItem[];
  dryRun?: boolean;
}

/** Move of a body block past its neighbour from the "+" bar. */
export interface PreviewBlockMoveMessage extends PageMessageBase<"previewBlockMove"> {
  line: number;
  endLine: number;
  neighbourLine: number;
  neighbourEndLine: number;
  direction: "up" | "down";
  /** The moved block's viewport top (the host knows the new line). */
  pinViewportTop?: number;
}

/** Copy of the selected blocks as Markdown. */
export interface PreviewBlocksCopyMessage extends PageMessageBase<"previewBlocksCopy"> {
  line: number;
  endLine: number;
}

/** Cut of the selected blocks. */
export interface PreviewBlocksCutMessage extends PageMessageBase<"previewBlocksCut"> {
  line: number;
  endLine: number;
  pinViewportTop?: number;
}

/** Delete of the selected blocks (or of one block, from its Delete block button). */
export interface PreviewBlocksDeleteMessage extends PageMessageBase<"previewBlocksDelete"> {
  line: number;
  endLine: number;
  pinViewportTop?: number;
}

/** Removal of a blank run, from the keyboard or its Delete block button. */
export interface PreviewBlankRunDeleteMessage extends PageMessageBase<"previewBlankRunDelete"> {
  line: number;
  endLine: number;
  pinViewportTop?: number;
}

/** Paste of the clipboard as blocks after a source line (0 = start of the body). */
export interface PreviewBlocksPasteMessage extends PageMessageBase<"previewBlocksPaste"> {
  insertAfterLine: number;
  /** The blank run the pasted blocks replace (the line above it is `insertAfterLine`). */
  replaceBlankRun?: BlankRunFields;
  pinLine?: number;
  pinViewportTop?: number;
}

/** Files dropped from the Explorer: their `file:` addresses and the source line to write the links after. */
export interface PreviewDropFilesMessage extends PageMessageBase<"previewDropFiles"> {
  insertAfterLine: number;
  /** The page's number of this drop, which the answer repeats. */
  dropId?: number;
  uris: string[];
  pinLine?: number;
  pinViewportTop?: number;
}

/** A new review comment thread on a selection or on whole blocks. */
export interface PreviewCommentCreateMessage extends PageMessageBase<"previewCommentCreate"> {
  selection: CommentSelection;
  body: string;
  /**
   * The passage of a code block the thread is about (`selection` is then the whole blocks around it),
   * frames drawn on a picture (`selection` is then the picture), or an element of a diagram
   * (`selection` is then the diagram, and the rank counts the diagrams of its block of the content).
   */
  target?: CodeTarget | ImageTargetRequest | DiagramTarget;
  /** The comment box that saves: the host follows its passage from the text it was opened on. */
  boxId?: string;
}

/** A reply to a review comment thread. */
export interface PreviewCommentReplyMessage extends PageMessageBase<"previewCommentReply"> {
  threadId: string;
  body: string;
  /** The reply editor that sends: the host keeps how the reply ended until the editor closes. */
  boxId?: string;
}

/**
 * A new comment box opened. The `revision` of the message is that of the render its passage was
 * read from, its `requestId` the render the page shows: the host keeps the text of that render, and
 * the diagram files it drew, until the box closes.
 */
export interface PreviewCommentBoxOpenMessage extends PageMessageBase<"previewCommentBoxOpen"> {
  boxId: string;
}

/**
 * A comment box or reply editor is done (saved, discarded, cancelled, closed empty, or folded to
 * select again), not merely hidden or replaced by a reload: the host forgets what it kept for it.
 */
export interface PreviewCommentBoxCloseMessage extends PageMessageBase<"previewCommentBoxClose"> {
  boxId: string;
}

/**
 * A reloaded page asks, for a box it kept, where its passage is now and how its last Save or
 * Reply ended. `selection` and `target` are those of the box as it was opened; a reply editor
 * sends neither.
 */
export interface PreviewCommentBoxLocateMessage extends PageMessageBase<"previewCommentBoxLocate"> {
  boxId: string;
  selection?: CommentSelection;
  target?: CodeTarget | ImageTargetRequest | DiagramTarget;
}

/** Resolve or reopen a review comment thread. */
export interface PreviewCommentResolveMessage extends PageMessageBase<"previewCommentResolve"> {
  threadId: string;
  resolved: boolean;
}

/** Delete a review comment thread. */
export interface PreviewCommentDeleteMessage extends PageMessageBase<"previewCommentDelete"> {
  threadId: string;
}

/** A new code, picture or diagram target for a review comment thread, or the new passage of a thread on text. */
export interface PreviewCommentRetargetMessage extends PageMessageBase<"previewCommentRetarget"> {
  threadId: string;
  target: CodeTarget | ImageRetarget | TextRetarget | DiagramTarget;
}

/** The page's answer to a host flush request: its final saves were posted before it. */
export interface PreviewEditFlushedMessage extends PageMessageBase<"previewEditFlushed"> {
  flushId: string;
  flushed: boolean;
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-076
/** The page applied the `previewThreadChange` that moved it to `newRevision`; it edits nothing. */
export interface PreviewThreadChangeAppliedMessage extends PageMessageBase<"previewThreadChangeApplied"> {
  newRevision: number;
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-076
/** The page could not apply the `previewThreadChange` to `newRevision` and changed nothing; it edits nothing. */
export interface PreviewThreadChangeRefusedMessage extends PageMessageBase<"previewThreadChangeRefused"> {
  newRevision: number;
}

/** The page closed the inline editor the host asked about with `previewEditorWatch`. */
export interface PreviewEditClosedMessage extends PageMessageBase<"previewEditClosed"> {
  editId: string;
  /** Set when the writer cancelled while the final save was in flight: the save outlives the editor. */
  detached?: true;
}

/**
 * The page's answer to the error of a detached save that gave back the writer's text: whether it
 * reopened an editor with that text (`reopened`), or could not (the host then shows the text).
 */
export interface PreviewEditReopenMessage extends PageMessageBase<"previewEditReopen"> {
  editId: string;
  reopened: boolean;
}

/** The labels of the document, for the MyST palette. */
export type PreviewListTargetsMessage = PageMessageBase<"previewListTargets"> & HostRequestFields;
/** The citation keys of the workspace `.bib` files, for the MyST palette. */
export type PreviewListCitationsMessage = PageMessageBase<"previewListCitations"> & HostRequestFields;
/** A native open dialog for a `{doc}` path. */
export type PreviewPickDocumentMessage = PageMessageBase<"previewPickDocument"> & HostRequestFields;
/** A native open dialog for an image file. */
export type PreviewPickImageMessage = PageMessageBase<"previewPickImage"> & HostRequestFields;

/** An image pasted into the text box, as plain base64; the host names and writes the file. */
export interface PreviewPasteImageMessage extends PageMessageBase<"previewPasteImage">, HostRequestFields {
  mime: string;
  dataBase64: string;
}

/** A local file of a PlantUML `!include` for the built-in engine. */
export interface PreviewPlantUmlIncludeMessage extends PageMessageBase<"previewPlantUmlInclude">, HostRequestFields {
  /** The name the directive gives. */
  path: string;
  /** The id the host gave the including file, or null for the document itself. */
  from: string | null;
}

/** The warning banner's button opens the Problems view. */
export type PreviewShowProblemsMessage = PageMessageBase<"previewShowProblems">;

// @implements_req SwRS-MDOKFSTUDIO-WORK-030
/** The page flushed its typed text and asks the host to save the document the preview shows. */
export type PreviewSaveRequestMessage = PageMessageBase<"previewSaveRequest">;

/** The warning banner was closed for the warning set named by `key`. */
export interface PreviewWarningBannerClosedMessage extends PageMessageBase<"previewWarningBannerClosed"> {
  key: string;
}

/** Rich text pasted into the text box: the clipboard's HTML, converted to Markdown by the host. */
export interface PreviewPasteHtmlMessage extends PageMessageBase<"previewPasteHtml">, HostRequestFields {
  html: string;
}

// @implements_req SwRS-MDOKFSTUDIO-EMBED-022
/** The answer to a `previewNotice`: the label of the chosen action, absent when the notice was closed. */
export interface PreviewNoticeAnswerMessage extends PageMessageBase<"previewNoticeAnswer"> {
  noticeId: string;
  action?: string;
}

/** The answer to a `previewConfirm`: true when the reader confirmed, false when they cancelled. */
export interface PreviewConfirmAnswerMessage extends PageMessageBase<"previewConfirmAnswer"> {
  confirmId: string;
  confirmed: boolean;
}

/** The reader opened a folder of the file picker, or searched it with `query`. */
export interface PreviewPickerBrowseMessage extends PageMessageBase<"previewPickerBrowse"> {
  pickerId: string;
  folder: string;
  query?: string;
}

/** The reader chose `path` in the file picker, or cancelled it (`path` absent). */
export interface PreviewPickerChoiceMessage extends PageMessageBase<"previewPickerChoice"> {
  pickerId: string;
  path?: string;
}

/**
 * A key the page does not handle, handed back to the host so the application around the Studio can
 * react to it (the host sends it on as a synthetic keyboard event).
 */
export interface PreviewKeyDownMessage extends PageMessageBase<"previewKeyDown"> {
  key: string;
  code: string;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
}

/** An image of the page did not load: `src` is the address the page asked for. */
export interface PreviewAssetFailedMessage extends PageMessageBase<"previewAssetFailed"> {
  src: string;
}

/** Every message a preview page sends to its host. */
export type PageToHostMessage =
  | PageStateMessageUnion
  | PreviewCopyTextMessage
  | PreviewExportHtmlMessage
  | PreviewHistoryGoMessage
  | PreviewViewPreferenceChangedMessage
  | PreviewSideBySideChangedMessage
  | PreviewBaselineRequestedMessage
  | PreviewPaletteModeChangedMessage
  | PreviewLabelRenameMessage
  | PreviewDiagramTextEditMessage
  | PreviewThreadReplyMessage
  | PreviewThreadDeleteMessage
  | PreviewFindReplaceMessage
  | PreviewBlockMoveMessage
  | PreviewBlocksCopyMessage
  | PreviewBlocksCutMessage
  | PreviewBlocksDeleteMessage
  | PreviewBlankRunDeleteMessage
  | PreviewBlocksPasteMessage
  | PreviewDropFilesMessage
  | PreviewCommentCreateMessage
  | PreviewCommentReplyMessage
  | PreviewCommentBoxOpenMessage
  | PreviewCommentBoxCloseMessage
  | PreviewCommentBoxLocateMessage
  | PreviewCommentResolveMessage
  | PreviewCommentDeleteMessage
  | PreviewCommentRetargetMessage
  | PreviewEditFlushedMessage
  | PreviewThreadChangeAppliedMessage
  | PreviewThreadChangeRefusedMessage
  | PreviewEditClosedMessage
  | PreviewEditReopenMessage
  | PreviewListTargetsMessage
  | PreviewListCitationsMessage
  | PreviewPickDocumentMessage
  | PreviewPickImageMessage
  | PreviewPasteImageMessage
  | PreviewPlantUmlIncludeMessage
  | PreviewShowProblemsMessage
  | PreviewSaveRequestMessage
  | PreviewWarningBannerClosedMessage
  | PreviewPasteHtmlMessage
  | PreviewNoticeAnswerMessage
  | PreviewConfirmAnswerMessage
  | PreviewPickerBrowseMessage
  | PreviewPickerChoiceMessage
  | PreviewKeyDownMessage
  | PreviewAssetFailedMessage;

/** The type names of {@link PageToHostMessage}. */
export type PageToHostType = PageToHostMessage["type"];

/** The page message of one type (or of a union of types). */
export type PageMessageOf<T extends PageToHostType> = Extract<PageToHostMessage, { type: T }>;
