/**
 * The state of the open editors and the pending edits of the page runtime contract: the block and
 * frontmatter editors, the carets, and the navigations and selections that wait for a save. The
 * contract itself is in `pageRuntime.ts`, which re-exports these types.
 */

import type { EditPalette } from "../modules/editPalette";
import type { CodeBlockPanel } from "../modules/codeBlockPanel";
import type { FigurePanel } from "../modules/figurePanel";
import type { LinkPanel } from "../modules/linkPanel";
import type { MarkdownTableModel } from "../modules/markdownTable";
import type { SlashMenu } from "../modules/slashMenu";
import type { TextEdit } from "../modules/textEditing";

/**
 * Where the caret goes in a text box that opens: its start, the end of its text, a text offset, or
 * the rendered text around a click (mapped back to the source by `mapRenderedCaret`).
 */
export type CaretPosition = "start" | "end" | CaretPoint;

/** A caret given by offset (`offset`) or by the rendered text around it (`before`, `after`). */
export interface CaretPoint {
  offset?: number;
  before?: string;
  after?: string;
}

/** While an inline editor is open: the element kept still on screen, and its viewport top. */
export interface EditAnchor {
  element: Element;
  viewportTop: number;
}

/** A text box of an editor that takes a native text edit (the block text box or a cell box). */
export type TextControl = HTMLTextAreaElement | HTMLInputElement;

/** A text edit applied to a text box: the replaced range, its text and the selection after it. */
export type ControlTextEdit = TextEdit;

/**
 * The open block editor: a raw Markdown text box under a block, an insertion (`insertAfterLine`), or
 * the cell editor of a pipe table (`selectedCell`, with the row and column indices of the rendered
 * table). The fields after `initialCaretPosition` arrive with the source (`previewEditSource`) or as
 * the editor builds its parts. `tableRowIndex` and `tableColumnIndex` are set whenever
 * `selectedCell` is; the code that reads them has checked the cell editor first and asserts them.
 */
export interface BlockEdit {
  target: HTMLElement;
  renderedTarget: HTMLElement;
  element: HTMLElement;
  status: HTMLElement;
  editId: string;
  line: number;
  endLine: number;
  insertAfterLine?: number;
  /** The blank run the new block replaces (a block written where the blank-line block was). */
  replaceBlankRun?: { line: number; endLine: number; itemLine?: number; containerLine?: number };
  selectedCell?: HTMLTableCellElement;
  renderedCellContent?: HTMLElement;
  /** The Markdown text the cell editor showed when it opened in the cell, to tell an edited cell. */
  cellTextAtOpen?: string;
  /** A cell left earlier in this edit session (Tab, an arrow or a click) holds text that differs from its opening text. */
  keptCellChange?: boolean;
  /**
   * The rendered row index of a row that Tab added in the session before this one: Escape or Cancel
   * in it removes the row while it is still empty. Lives for this session only.
   */
  tabAddedRow?: number;
  tableRowIndex?: number;
  tableColumnIndex?: number;
  initialCaretPosition: CaretPosition;
  /**
   * The editor edits one line that must stay one line (a card's `:header:` or `:footer:` option, or
   * its title line; the renderer marks them `data-single-line`): plain Enter saves like Done,
   * Shift+Enter and Alt+Enter do nothing, and Tab and Shift+Tab do nothing.
   */
  singleLine?: boolean;
  /** The element that held the focus when the editor opened (its source was not there yet). */
  focusAtOpen?: Element | null;
  /** A top-level body block or list item: an emptied text deleted on Done (the final save says so). */
  deleteWhenEmpty?: true;
  /** The host refused to open this editor: the frame holds the reason and a way out. */
  openRefused?: boolean;
  originalText?: string;
  lastPostedText?: string;
  hasAutosavedChange?: boolean;
  finishing?: boolean;
  trailingLineEnding?: string;
  textarea?: HTMLTextAreaElement;
  tableInput?: HTMLTextAreaElement;
  tableModel?: MarkdownTableModel;
  /** The text of a table conversion waiting to be saved (any later change drops it). */
  convertedText?: string;
  resizeTextarea?: () => void;
  autosaveTimer?: number;
  tableMenu?: HTMLElement;
  tableMenuHeight?: number;
  tableMenuPositionListener?: () => void;
  actionButtons?: HTMLButtonElement[];
  palette?: EditPalette;
  paletteHeight?: number;
  cellPalette?: EditPalette;
  slashMenu?: SlashMenu;
  cellSlash?: SlashMenu;
  linkPanel?: LinkPanel;
  closeLinkPanel?: (restore?: boolean) => void;
  linkPanelShift?: number;
  figurePanel?: FigurePanel;
  closeFigurePanel?: (restore?: boolean) => void;
  figurePanelShift?: number;
  codeBlockPanel?: CodeBlockPanel;
  closeCodeBlockPanel?: (restore?: boolean) => void;
  codeBlockPanelShift?: number;
  /** How far opening the palette and panels scrolled the page down (a close scrolls it back). */
  paletteShift?: number;
  /** The distance the frame reserves under the sticky palette riding down over it (px; 0 when none). */
  paletteReserve?: number;
  /** The pane, bar and tall state the tall frame's sticking line was measured for ("" when not tall). */
  paletteTopKey?: string;
  /** The element that holds the palette above the frame. */
  host?: HTMLElement;
  hintReplaced?: boolean;
  /** The identity a reopened editor's saves keep (CR 475). */
  saveIdentity?: { documentId: string; revision: number; requestId: number };
  /** The host waits for `previewEditClosed` of this editor (STAB-03). */
  reportClose?: boolean;
  /** The Edit figure button opened this editor: show the figure form once the source is in. */
  openFigureForm?: boolean;
}

/**
 * The value control of a frontmatter editor: a select, a text area, an input, or the group element
 * of the list editor. The list editor's group is a `div` on which the editor sets `disabled` as a
 * plain property, as on the other controls; `value`, `checked`, `rows`, `type` and `step` are only
 * read on the controls that have them.
 */
export type FrontmatterControl = HTMLElement & {
  value: string;
  disabled: boolean;
  checked: boolean;
  rows: number;
  type: string;
  step: string;
};

/** The open frontmatter editor: the value editor of a field, or the editor of its key. */
export interface FrontmatterEdit {
  row?: Element;
  valueCell: Element;
  displayElement: Element | null | undefined;
  editor: HTMLElement;
  /** The value control (see {@link FrontmatterControl}) or the key's text input. */
  control: HTMLElement & { disabled: boolean };
  status: HTMLElement;
  editId?: string;
  saving?: boolean;
  fieldName: string;
  fieldValue: unknown;
  setNullButton?: HTMLButtonElement;
  setDisabled?: (disabled: boolean) => void;
  cancel(): void;
  save?: () => void;
  resizeTextarea?: () => void;
  /** A plain save (Enter, blur) waits for its result; a navigation waits for it too (CR 025). */
  plainSavePending?: boolean;
  /** Runs once the result of the pending save arrives. */
  afterResult?: () => void;
  /**
   * The text the control held when the host refused its last save (CR 218). While the control
   * still holds it, a blur posts nothing again and a click on another field closes the editor.
   */
  refusedText?: string;
  /** Focuses the control of an editor that is not a single text control (the list editor). */
  focusControl?: () => void;
  frontmatterMenu?: HTMLElement;
  frontmatterMenuPositionListener?: undefined;
}

/** A block editor to open once the save of the current one is rendered. */
export interface PendingBlockNavigation {
  thenMove?: { direction: "up" | "down"; caretOffset: number };
  blockId?: string;
  sourceLine: number;
  /**
   * The tag of the block to reopen: a list item and its list (or its first paragraph) start on the
   * same line, so the line alone does not name it.
   */
  tagName?: string;
  caretPosition: CaretPosition;
  tableRowIndex?: number;
  tableColumnIndex?: number;
  /** The row of `tableRowIndex` was added by Tab: the reopened edit remembers it (`BlockEdit.tabAddedRow`). */
  addedRow?: boolean;
  /** The rank of the table among the tables of the block, when the block holds several or is not the table. */
  tableRank?: number;
}

/** Where a moved block selection is restored, by ordinal among the body blocks. */
export interface PendingMoveSelection {
  anchor: number;
  target: number;
  count: number;
  documentId: string;
  version: number;
  at: number;
}

/** After a frontmatter field was added: the field whose editor the next render opens. */
export interface PendingFrontmatterEdit {
  fieldName: string;
  requestId?: number;
}

/** A block selection read by position: the index among the body blocks and the block count. */
export interface SelectionAnchor {
  index: number;
  count: number;
}

/** A block selection that waits for the save of the open editor. */
export interface PendingBlockSelection {
  anchor: SelectionAnchor | undefined;
  targetIndex: number;
  count: number;
  /** Select without scrolling the page (the block of an editor that closed by keyboard). */
  quiet?: boolean;
  /**
   * Set after a delete (or an emptied block committed): `count` is the block count before it and
   * `targetIndex` the first deleted block. The render shows the block that took its place, else the
   * one above, else the Start writing button; `at` bounds how long a second delete waits for it.
   */
  afterDelete?: boolean;
  at?: number;
  /** A deleted blank line `line` of the run (`first`, item or container line): the block now there, else the one above, gets it. */
  blank?: { line: number; first: number; itemLine?: number; containerLine?: number };
}
