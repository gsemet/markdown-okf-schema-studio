/**
 * The API of each feature of the page runtime contract: what a feature module offers to the others
 * through the {@link PageRuntime}. The contract itself is in `pageRuntime.ts`, which re-exports
 * these types.
 */

import type { PreviewEditCommandName } from "../../core/protocol/hostToPage";
import type { ContentChange } from "../modules/contentChange";
import type {
  NavigateAnchorMessage,
  PreviewBlockMoveResultMessage,
  PreviewBlocksResultMessage,
  PreviewContentPatchMessage,
  PreviewEditSourceMessage,
  PreviewFrontmatterResultMessage,
  SourceScrollMessage,
} from "../../core/protocol/hostToPage";
import type {
  BlockEdit,
  CaretPoint,
  CaretPosition,
  ControlTextEdit,
  FrontmatterEdit,
  SelectionAnchor,
  TextControl,
} from "./pageRuntimeEdits";

/** A measured mapped block of the page (`features/blockLayout.ts`). */
export interface LayoutEntry {
  element: HTMLElement;
  sourceLine: number;
  endLine: number;
  /** Document y of the soft-wrapped source lines after the first, when they could be measured. */
  lineTops?: number[];
  top: number;
  height: number;
  domOrder: number;
}

/**
 * The mapped blocks of one read of the page, for one action: a content patch replaces them, so it
 * is not kept past the action.
 */
export interface MappedBlockTree {
  /** As {@link MappedBlocks.topLevelMappedBlocks}. */
  topLevelMappedBlocks(): HTMLElement[];
  /** As {@link MappedBlocks.mappedChildren}, for a mapped block. */
  mappedChildren(block: Element): HTMLElement[];
  /** As {@link MappedBlocks.selectableBlocks}. */
  selectableBlocks(): HTMLElement[];
}

/** Reads the mapped blocks of the page (`features/mappedBlocks.ts`). */
export interface MappedBlocks {
  /** The mapped blocks of this document that no other mapped block contains, by source line. */
  topLevelMappedBlocks(): HTMLElement[];
  /** The mapped blocks one level inside `block` (its nearest mapped descendants), by source line. */
  mappedChildren(block: Element): HTMLElement[];
  /** The top-level blocks without the properties section. */
  selectableBlocks(): HTMLElement[];
  /** One read of the page for a walk of many blocks. */
  readBlockTree(): MappedBlockTree;
  /** The first and last source line of a block. */
  blockRange(block: Element): { line: number; endLine: number };
  /** True for a block that comes from an included file. */
  isIncludedBlock(block: Element): boolean;
  /** The body block that starts at `line`. */
  bodyBlockAtLine(line: number): HTMLElement | undefined;
  /** The properties section (frontmatter table), if the page shows one. */
  propertiesSection(): HTMLElement | null | undefined;
  /** The outermost valid mapped block that is `element` or holds it, read from its ancestors only. */
  topLevelOf(element: Element): HTMLElement | undefined;
  /** The first top-level mapped block of the page (none for an empty one). */
  firstTopLevelMappedBlock(): HTMLElement | undefined;
  /** The top-level body blocks before and after `block`, found from its place in the DOM (no properties section). */
  topLevelNeighbours(block: Element): { previous?: HTMLElement; next?: HTMLElement };
  /** The nearest GitHub alert or admonition around `element`, itself included (no context-tag panel). */
  admonitionAround(element: Element): HTMLElement | undefined;
  /**
   * The element an edit of `target` opens on, with its source range: the nearest alert or admonition
   * for itself or its title, else the list item that holds `target` (the whole list for the list; no
   * list outside that admonition), else `target`. `exact` (keyboard): a block of an item, alone.
   */
  editingElementFor(
    target: HTMLElement,
    options?: { exact?: boolean },
  ): { element: HTMLElement; sourceRange: { line: number; endLine: number } | undefined };
  /** The lines of the list itself (not of its container), from its mapped elements. */
  listRange(list: Element): { line: number; endLine: number } | undefined;
  /** True when the page shows a rendered preview (not a status page). */
  hasRenderedPreview(): boolean;
}

/** Scroll sync, anchoring and layout (`features/scrollCore.ts`). */
export interface ScrollCore {
  /** Saves the panel state (throttled while scrolling) and returns it. */
  stateSnapshot(line: number | undefined, throttled?: boolean): PanelStateSnapshot;
  /** The source line at a scroll position. */
  lineAtScroll(scrollTop: number): number | undefined;
  maxScrollTop(): number;
  /** Scrolls without the scroll event being taken as a user scroll. */
  programmaticScroll(top: number): void;
  /**
   * Runs a scroll the page makes on purpose (a find match, a selected block, a row to fix). When it
   * moves the page, the new position becomes the anchor and is reported once, even right after a
   * height change whose settling pass has not run (CR 675).
   */
  ownScroll(run: () => void): void;
  /** Re-applies the anchor after a layout change. */
  applyAnchor(): void;
  /** Keeps `element` still on screen while an inline editor is open. */
  beginEditAnchor(element: Element | undefined): void;
  /** The anchor line every edit message carries. */
  anchorField(): { anchorLine?: number };
  /** The pin of a frontmatter save (the properties section). */
  frontmatterPinFields(cell: Element | undefined): PinFields;
  /** The pin of a final block save. */
  blockPinFields(edit: BlockEdit): PinFields;
  restoreState(): void;
  /** The places of the open dropdowns among the `details` of the page (read again only after a `details` changed). */
  openDisclosures(): readonly number[];
  /** Whether a `details` was added, removed, opened or closed since `openDisclosures` was read. */
  disclosuresChanged(): boolean;
  /** Measures the mapped blocks of the measured zone (viewport plus margin) and rebuilds the anchor map. */
  measure(): void;
  /** `measure` when the blocks moved since the last one: a request reads the layout of now (CR 675). */
  measureIfMoved(): void;
  /** The mapped elements of the measured zone (viewport plus margin), none before the first measure. */
  nearElements(): readonly Element[];
  /** Calls `listener` after each measure of the zone (a scroll that leaves the zone held, a content change). */
  onZoneChange(listener: () => void): void;
  /**
   * Renumbers the lines the core holds (the block list, the measured blocks, the anchor map, the
   * anchor) by a line map, without measuring the layout again (CR 602).
   */
  remapLines(map: (line: number) => number): void;
  /** Re-measures on the next frame and re-applies the anchor. */
  stabilizeLayout(): void;
  /** Marks the tables that scroll sideways; after a patch of a delta, only those of the blocks it made. */
  markWideTables(change?: ContentChange): void;
  /** Before a patch changes the content: true when the block list is current and `blockListChanged` can splice it. */
  settleBlockList(): boolean;
  /** After a patch changed the content: the block list follows the change (see `BlockLayout.contentChanged`). */
  blockListChanged(change: ContentChange, wasCurrent: boolean): void;
  /** Keeps the source line at the reading line across a layout change (zoom, chips, width). */
  keepReadingLine(): void;
  /** Puts an element at the reading line, below the sticky heading band. */
  revealElement(target: Element): void;
  /** The visible block holding a source line (the nearest one when none does), measured on demand. */
  entryForLine(sourceLine: number): LayoutEntry | undefined;
  /** Scrolls silently so a document y sits at the reading line; its source line becomes the anchor. */
  revealPositionSilently(documentY: number, sourceLine: number): void;
  /** `sourceScroll`: the text editor scrolled or its selection moved. */
  followSourceScroll(message: SourceScrollMessage): void;
  /** `navigateAnchor`: a same-page link. */
  navigateToAnchor(message: NavigateAnchorMessage): void;
  /** Binds the window scroll and resize listeners. */
  bindWindow(): void;
  /** Re-measures when the content changes size. */
  observeContent(): void;
}

/** The pin fields of a final save (rule R7), or none. */
export type PinFields = { pinLine: number; pinViewportTop: number } | Record<string, never>;

/** The panel state the page saves and reports. */
export interface PanelStateSnapshot {
  documentId: string;
  sourceFile: string;
  sourceLine: number | undefined;
  scrollTop: number;
  focusedBlockId?: string;
  selectedText?: string;
  openDisclosures?: number[];
  [key: string]: unknown;
}

/** Keyboard and text helpers of the editor text boxes (`features/textControls.ts`). */
export interface TextControls {
  /** The block-to-block move of an arrow key at the edge of a text box. */
  boundaryNavigation(control: TextControl, event: KeyboardEvent): { step: number; caretPosition: "start" | "end" } | undefined;
  homeEndInControl(event: KeyboardEvent, control: TextControl): boolean;
  /** Keeps Cmd/Ctrl+Z and +Y in the text box (the host editor never sees them). */
  keepUndoInControl(event: KeyboardEvent): boolean;
  /** Cancels the native action of the VS Code undo, redo, select-all and delete-line keys; they reach VS Code. */
  hostEditKey(event: KeyboardEvent): boolean;
  /** Applies a command VS Code's key binding ran to the focused text box; false when none has the focus. */
  runEditCommand(command: PreviewEditCommandName): boolean;
  wrapSelectionInControl(event: KeyboardEvent, control: TextControl, onFallbackInput: () => void): boolean;
  paletteShortcut(event: KeyboardEvent, control: TextControl, onFallbackInput: () => void): boolean;
  applyTextEdit(control: TextControl, rawEdit: ControlTextEdit, onFallbackInput: () => void): void;
  focusTextControlAtLastContent(control: HTMLElement, caretPosition?: CaretPosition): void;
  /** A text field outside the editor frame took the focus after the editor opened (the find field). */
  focusMovedToAnotherField(edit: { element: HTMLElement; focusAtOpen?: Element | null }): boolean;
}

/** The block editor: open, save, autosave, close, flush (`features/blockEditor.ts`). */
export interface BlockEditor {
  openBlockEditor(target: HTMLElement, selectedCell: HTMLTableCellElement | undefined,
    sourceRange: { line: number; endLine: number; insertAfterLine?: number; replaceBlankRun?: { line: number; endLine: number; itemLine?: number; containerLine?: number } } | undefined,
    initialCaretPosition?: CaretPosition): void;
  closeBlockEdit(cancel?: boolean): void;
  postEditClosed(editId: string, detached?: boolean): void;
  postBlockEditSave(final: boolean): boolean | undefined;
  autosaveBlockEdit(): void;
  saveBlockEdit(): void;
  cancelBlockEdit(): void;
  flushOpenEditorsThen(navigate: (flushed: boolean) => void): void;
  saveDocumentFromKey(): void;
  clearPendingBlockNavigation(): void;
  rememberPendingBlockNavigation(target: Element, caretPosition: CaretPosition, selectedCell?: HTMLTableCellElement,
    explicitIndices?: { tableRowIndex: number; tableColumnIndex: number; tableRank?: number },
    thenMove?: { direction: "up" | "down"; caretOffset: number }, addedRow?: boolean): void;
  createEditorButtons(edit: BlockEdit): HTMLElement;
  blockEditHint(edit: BlockEdit): string;
  moveBlockFromEditor(event: KeyboardEvent, control: TextControl): boolean;
  navigateBlockEdit(event: KeyboardEvent, control: TextControl): boolean;
  hideTableCellContent(cell: HTMLTableCellElement): HTMLElement;
  restoreTableCellContent(edit: BlockEdit): void;
  /** Saves pending work when the page is hidden or goes away. */
  bindPageHide(): void;
}

/** The text box of the block editor, built when the source arrives (`features/blockSourceEditor.ts`). */
export interface BlockSourceEditor {
  receiveBlockEditSource(message: PreviewEditSourceMessage): void;
}

/** The palette, panels and toolbars around an open editor (`features/editorChrome.ts`). */
export interface EditorChrome {
  toolbarUsableTop(bar: { top: number; left: number; right?: number; width: number }, content?: Element): number;
  revealTableToolbar(menu: HTMLElement, cell: Element): void;
  placePaletteAboveFrame(edit: BlockEdit, paletteElement: HTMLElement): void;
  syncPaletteSticky(edit: BlockEdit): void;
  reservePaletteClearance(edit: BlockEdit): void;
  revealCaretBelowPalette(edit: BlockEdit, textarea: HTMLTextAreaElement): void;
  frameContains(edit: BlockEdit, node: Node | null | undefined): boolean;
  keepTextInPlaceBelowPalette(edit: BlockEdit, textTopBefore: number | undefined): number;
  openLinkPanel(control: TextControl, onFallbackInput: () => void): void;
  /** The Card or Grid form, in the link panel's place. */
  openDirectivePanel(control: HTMLTextAreaElement, onFallbackInput: () => void, kind: "card" | "grid"): void;
  openFigurePanel(control: HTMLTextAreaElement, onFallbackInput: () => void, first?: boolean, focus?: "caption"): void;
  openCodeBlockPanel(control: HTMLTextAreaElement, onFallbackInput: () => void): void;
  openFigureEditor(figure: HTMLElement): void;
  /** Keeps the palette sticky state right on resize and scroll. */
  bindPaletteSticky(): void;
}

/** The cell editor of a pipe table (`features/tableCellEditor.ts`). */
export interface TableCellEditor {
  switchTableCell(edit: BlockEdit, selectedCell: HTMLTableCellElement, caretPosition: CaretPosition): void;
  renderTableCellEditor(edit: BlockEdit): void;
  /** Escape and the Cancel button: cancels only the open cell once a cell left holds typed text. */
  cancelTableCellEdit(edit: BlockEdit): void;
  /** Brings the open cell editor back inside its table's scroll box after a layout pass. */
  revealOpenCell(): void;
  /** Binds the pointer tracking and the Escape key of the cell editor. */
  bindKeys(): void;
}

/** The frontmatter editors of the properties table (`features/frontmatterEditor.ts`). */
export interface FrontmatterEditor {
  openFrontmatterEditor(row: Element, options?: { newField?: boolean; toggleBoolean?: boolean }): void;
  openFrontmatterKeyEditor(row: Element, nameCell: Element): void;
  closeFrontmatterEditor(reason?: string): void;
  applyPropertiesMarkup(markup: string, seq: number | undefined): void;
  receiveFrontmatterResult(message: PreviewFrontmatterResultMessage): void;
  setFrontmatterEditCells(enabled: boolean): void;
  /** Posts an add or remove of a field from the field menu. */
  postFrontmatterAction(edit: FrontmatterEdit, action: "add" | "remove", fieldName: string, fieldValue: unknown,
    afterField?: string): void;
  consumePendingFrontmatterEdit(): void;
  resumePendingFrontmatterEdit(): void;
  /** Saves the open frontmatter editor as a flush; true when a save was posted. */
  flushFrontmatterEditor(): boolean;
  /** True while the open editor is idle and still holds the text of its refused save (CR 218). */
  holdsRefusedText(): boolean;
  /**
   * Closes, without a save, an editor that still holds its refused text when another field's
   * cell is clicked (CR 218); true when it closed.
   */
  closeRefusedEditorFor(cell: Element): boolean;
  /** Binds Escape inside the properties section. */
  bindKeys(): void;
}

/** Block selection, and copy, cut and paste of blocks (`features/blockSelectionView.ts`). */
export interface BlockSelectionView {
  syncSelectionModel(): HTMLElement[];
  renderBlockSelection(blocks: HTMLElement[]): void;
  clearBlockSelection(keepPending?: boolean): void;
  rememberSelectionAnchor(block: Element | undefined): void;
  /** Reads the position of the remembered block now (before a patch replaces the blocks). */
  settleSelectionAnchor(): void;
  selectBlocksNow(anchor: SelectionAnchor | undefined, targetIndex: number, scroll?: boolean): void;
  selectBlocksTo(node: Element): void;
  applyPendingBlockSelection(): void;
  /**
   * Runs `action` (cancel or save of the open block editor) and leaves the edited block selected,
   * so the arrow keys carry on from it (keyboard-only editing).
   */
  finishEditorWithSelection(kind: "cancel" | "save", action: () => void): void;
  receiveBlocksResult(message: PreviewBlocksResultMessage): void;
  /**
   * Deletes `block`, or the whole block selection when it ends at `block` (the Delete block button).
   * False when nothing was sent.
   */
  requestDeleteBlock(block: HTMLElement): boolean;
  /** Removes the blank run of the blank-line block `block` (its Delete block button, Delete, Backspace). */
  requestDeleteBlankLines(block: HTMLElement): boolean;
  bindKeys(): void;
}

/** The blank-line blocks of edit mode (`features/blankLines.ts`): one block per shown blank line, from the host's list. */
export interface BlankLines {
  /**
   * Builds, keeps and removes the blocks after a change of the content, the mode or the folds. A change
   * that left every shown blank line as it was leaves the blocks as they are.
   */
  refresh(change?: ContentChange): void;
  /** The blocks of the page, in document order. */
  blocks(): HTMLElement[];
  /**
   * The one line of a block (`endLine` is `line`) and `first`, the first line of the range it came from
   * (its "run"); inside a list the item line (`itemLine`), inside another container its line
   * (`containerLine`), and `holder`, the top-level block that holds it.
   */
  runOf(block: Element): { line: number; endLine: number; first: number; itemLine?: number; containerLine?: number; holder?: HTMLElement } | undefined;
  /** The blank-line block a node is in, if any. */
  blockOfTarget(target: EventTarget | null): HTMLElement | undefined;
  /** The selected block, if any. */
  selected(): HTMLElement | undefined;
  /** Selects `block` (and focuses it); with undefined, clears the selection. */
  select(block: HTMLElement | undefined, scroll?: boolean): void;
  /** Opens the editor that writes a block in place of the run. */
  open(block: HTMLElement): void;
}

/** One move of the insertion bar under a body block. */
export interface InsertMove {
  block: HTMLElement;
  previous: HTMLElement | undefined;
  next: HTMLElement | undefined;
}

/** The insertion bar that follows the pointer (`features/insertHover.ts`). */
export interface InsertHover {
  /** The pointer is at this place of the window (tracked while edit mode is off too). */
  pointerAt(x: number, y: number): void;
  /** The pointer went over `target`: its block's bar is marked when edit mode is on. */
  over(target: EventTarget | null): void;
  /** The pointer left the window: no bar is marked and no position is known. */
  leave(): void;
  /** No bar is marked (edit mode went off). */
  clear(): void;
  /** Marks the bar under the last known pointer position, in the next frame. */
  refresh(): void;
}

/** Block insertion points of edit mode (`features/insertPoints.ts`). */
export interface InsertPoints {
  /** The insertion bars of the page, in document order. */
  points(): HTMLElement[];
  /** The move of each insertion bar that has one. */
  readonly moves: Map<Element, InsertMove>;
  refreshInsertPoints(scope?: readonly Element[]): void;
  /** The top-level block a focused or clicked node belongs to (the block of a bar's buttons too). */
  blockOfTarget(target: Element): HTMLElement | undefined;
  bindKeys(): void;
}

/** Files dragged from the Explorer onto the page (`features/fileDrop.ts`). */
export interface FileDrop {
  bindEvents(): void;
  /** The host's answer to a drop: a refused one shows a notice by the bar that took the drop. */
  receiveResult(message: PreviewBlocksResultMessage): void;
  /** The insertion bars were refreshed: a notice whose bar was built again moves to the new one. */
  barsRefreshed(): void;
}

/** Moves of blocks and block selections (`features/blockMoves.ts`). */
export interface BlockMoves {
  /** True while a keyboard move waits for its result and render. */
  inFlight(): boolean;
  requestBlockMove(block: HTMLElement, direction: "up" | "down", mode: "edit" | "focus", caretOffset?: number): boolean;
  moveNeighbour(block: HTMLElement, direction: "up" | "down"): HTMLElement | undefined;
  moveChordDirection(event: KeyboardEvent, inEditor: boolean): "up" | "down" | undefined;
  updateMoveLabels(blocks: HTMLElement[]): void;
  addMoveButtons(point: HTMLElement, move: InsertMove): void;
  resumeBlockMove(): void;
  resumeMoveSelection(): void;
  receiveBlockMoveResult(message: PreviewBlockMoveResultMessage): void;
  bindKeys(): void;
}

/** The row and column handles of pipe tables and list-tables and their moves (`features/tableRowMove.ts`). */
export interface TableRowMove {
  /**
   * Brings the handles up to date: one per body row and one per column of a movable table in edit
   * mode, none otherwise. With a `scope` (top-level blocks) the handles are those of the tables of
   * these blocks only, the others are taken off; without one, those of every table of the page.
   */
  refresh(scope?: readonly Element[], blurFocused?: boolean): void;
  /** Places the handles again on the boxes the tables have now (a breakout or a render moved them). */
  reposition(): void;
  /** Takes the table source a move asked for; false when the message is not for a move. */
  receiveSource(message: PreviewEditSourceMessage): boolean;
}

/** The handles of list items and their moves among their sibling items (`features/listItemMove.ts`). */
export interface ListItemMove {
  /**
   * Brings the handles up to date: one per item of a list of two items or more in edit mode, none
   * otherwise. With a `scope` (top-level blocks) the handles are those of the lists of these blocks only.
   */
  refresh(scope?: readonly Element[]): void;
  /** Places the handles again on the boxes the lists have now (a breakout or a render moved them). */
  reposition(): void;
  /** Takes the list source a move asked for; false when the message is not for a move. */
  receiveSource(message: PreviewEditSourceMessage): boolean;
  /** The list item a handle moves, when `node` is in a list item handle (its edit outline). */
  itemOf(node: Element): Element | undefined;
}

/** Edit mode, the edit hover, and opening the editor of a clicked block (`features/editMode.ts`). */
export interface EditMode {
  applyEditMode(enabled: boolean, buildHandles?: boolean, change?: ContentChange): void;
  setEditHover(element: Element | undefined): void;
  /**
   * Opens the editor of `target` (see `MappedBlocks.editingElementFor`); `exact` opens a block
   * inside a list item on its own (keyboard navigation), not the whole item.
   */
  openMappedEditor(
    target: HTMLElement,
    eventTarget: Element,
    initialCaretPosition?: CaretPosition,
    reveal?: boolean,
    exact?: boolean,
  ): void;
  clickCaretContext(target: HTMLElement, eventTarget: Element, x: number, y: number): CaretPoint | undefined;
  resumePendingBlockNavigation(): void;
  /** The edit mode toggle of the toolbar. */
  bindButton(): void;
  /** The edit hover follows the pointer and the focus. */
  bindHover(): void;
}

/** Content patches, content initialization and `previewReady` (`features/contentPatch.ts`). */
export interface ContentPatch {
  applyContentPatch(message: PreviewContentPatchMessage): void;
  /** `change`: what the patch changed (absent: the whole content, as at startup). */
  initializeContent(options: { restore: boolean; change?: ContentChange }): void;
  postPreviewReady(): void;
}

/** The document clicks and keys that reveal or edit blocks (`features/pageInput.ts`). */
export interface PageInput {
  refreshPreview(): void;
  applyDescriptionVisibility(change?: ContentChange): void;
  applyFrontmatterVisibility(change?: ContentChange): void;
  /** Reports the page state after a display choice changed; `viewToggle` marks a reader's press. */
  postViewState(viewToggle?: "descriptions" | "frontmatter"): void;
  bindClicks(): void;
}

/** The handle zone of a page. */
export interface HandleZone {
  /** Builds the handles of the blocks that came near the view since the last call (all of them when `force`). */
  build(force?: boolean, blurFocused?: boolean): void;
  /** Waits for the next `contentChanged` to build: a content setup measures the view first. */
  hold(): void;
  /** The content was replaced or patched: the handles are made again for the blocks near the view. */
  contentChanged(change?: ContentChange): void;
}
