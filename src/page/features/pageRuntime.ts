/**
 * The contract between the feature modules of the page runtime (see `../runtime.ts`): the page
 * services every feature reads, the state several features share, the open editors, and the API of
 * each feature. A feature module receives the {@link PageRuntime} and reaches another feature only
 * through it (`rt.scroll.applyAnchor()`), never by importing it, so features can call each other in
 * both directions. The runtime fills every slot before it binds the first listener, and no feature
 * calls another one while it is being installed. The state of the open editors and the pending
 * edits is in `pageRuntimeEdits.ts`, the API of each feature in `pageRuntimeFeatures.ts`.
 */

import type { PreviewRuntimeContext } from "../../core/protocol/bootContext";
import type { AnchorPolicy, ScrollAnchor } from "../../core/scroll/anchorPolicy";
import type { HostMessageRouter } from "../hostMessages";
import type { DetachedSave, DetachedSaves } from "./detachedSaveState";
import type { createBlockSelection } from "../modules/blockSelection";
import type { installChipToggle } from "../modules/chipToggle";
import type { installTabs } from "../modules/tabs";
import type { installExportSnapshot } from "../modules/exportSnapshot";
import type { installCodeCopy } from "../modules/codeCopy";
import type { installCommentCompose } from "../modules/commentCompose";
import type { CommentDrafts } from "../modules/commentDrafts";
import type { installCommentThreads } from "../modules/commentThreads";
import type { ContentMorph } from "../modules/contentMorph";
import type { EditActionRegistry } from "../modules/editActions";
import type { CodeBlockTools } from "../modules/codeBlockDirective";
import type { FigureTools } from "../modules/figureDirective";
import type { FigureEditButton } from "../modules/figurePanel";
import type { installFirstClearance } from "../modules/firstClearance";
import type { FindBar } from "../modules/findBar";
import type { HeadingFold } from "../modules/headingFold";
import type { installHistoryControls } from "../modules/historyControls";
import type { HostRequests } from "../modules/hostRequests";
import type { installIncomingChanges } from "../modules/incomingChanges";
import type { installSideBySide } from "../modules/sideBySide";
import type { installInlineThreads } from "../modules/inlineThread";
import type { installLabelRename } from "../modules/labelRename";
import type { installLinkNavigation } from "../modules/linkNavigation";
import type { MarkdownTableTools } from "../modules/markdownTable";
import type { installMotion } from "../modules/motion";
import type { PasteHtml } from "../modules/pasteHtml";
import type { PasteImage } from "../modules/pasteImage";
import type { PasteUrl } from "../modules/pasteUrl";
import type { createTextEditingTools } from "../modules/textEditing";
import type { installTocColumn } from "../modules/tocColumn";
import type { installWarningBanner } from "../modules/warningBanner";
import type { installWidthMode } from "../modules/widthMode";
import type { installViewControls } from "../modules/viewControls";
import type { PageBus, PageEvents } from "../pageBus";
import type { PageDiagnostics } from "../pageDiagnostics";
import type { PageHost, PageHostApi } from "../pageHost";
import type { PageSettings } from "../pageSettings";
import type { AnchorMode } from "./anchorMode";
import type { Checkboxes } from "./checkboxes";
import type { LinkTooltip } from "./linkTooltip";
import type { StatusRegion } from "./statusRegion";
import type { StickyHeadings } from "./stickyHeadings";
import type { LineMarker } from "./lineMarker";
import type { ThemeMode } from "./themeMode";
import type {
  BlockEdit,
  EditAnchor,
  FrontmatterEdit,
  PendingBlockNavigation,
  PendingBlockSelection,
  PendingFrontmatterEdit,
  PendingMoveSelection,
} from "./pageRuntimeEdits";
import type { StudioMode } from "../../core/protocol/studioMode";
import type { StudioModeControl } from "./studioMode";
import type {
  BlankLines,
  BlockEditor,
  BlockMoves,
  BlockSelectionView,
  BlockSourceEditor,
  ContentPatch,
  EditMode,
  EditorChrome,
  FileDrop,
  FrontmatterEditor,
  InsertHover,
  InsertPoints,
  ListItemMove,
  MappedBlocks,
  MappedBlockTree,
  PageInput,
  ScrollCore,
  TableCellEditor,
  TableRowMove,
  HandleZone,
  TextControls,
} from "./pageRuntimeFeatures";

export type {
  BlockEdit,
  CaretPoint,
  CaretPosition,
  ControlTextEdit,
  EditAnchor,
  FrontmatterControl,
  FrontmatterEdit,
  PendingBlockNavigation,
  PendingBlockSelection,
  PendingFrontmatterEdit,
  PendingMoveSelection,
  SelectionAnchor,
  TextControl,
} from "./pageRuntimeEdits";
export type {
  BlankLines,
  BlockEditor,
  BlockMoves,
  BlockSelectionView,
  BlockSourceEditor,
  ContentPatch,
  EditMode,
  EditorChrome,
  FileDrop,
  FrontmatterEditor,
  InsertHover,
  InsertMove,
  InsertPoints,
  LayoutEntry,
  ListItemMove,
  MappedBlocks,
  MappedBlockTree,
  PageInput,
  PanelStateSnapshot,
  PinFields,
  ScrollCore,
  TableCellEditor,
  TableRowMove,
  HandleZone,
  TextControls,
} from "./pageRuntimeFeatures";

/** The palette modes of the block editor (see `PALETTE_MODES`). */
export type PaletteMode = "strict" | "gfm" | "myst" | "full";

/** What the runtime reads from the saved state of the page at startup. */
export interface RuntimeSavedState {
  documentId?: string;
  descriptionsCollapsed?: boolean;
  editMode?: unknown;
  paletteMode?: string;
  pendingBlockNavigation?: PendingBlockNavigation;
  pendingMoveSelection?: PendingMoveSelection;
  pendingFrontmatterEdit?: PendingFrontmatterEdit;
  pendingFrontmatterEditOpenedIn?: number;
}

/** The state several features read and write. */
export interface PageRuntimeState {
  /** Clicks and keys edit the document. */
  editMode: boolean;
  /** The mode of the Studio (read-write in the VS Code host); only read-write allows edit mode. */
  studioMode: StudioMode;
  paletteMode: PaletteMode;
  /** The Description column of the properties table is collapsed. */
  descriptionsCollapsed: boolean;
  /** The properties table is collapsed below its header; kept in memory only, never persisted. */
  frontmatterCollapsed: boolean;
  activeBlockEdit: BlockEdit | undefined;
  /** A final save its closed editor left in flight (CR 475). */
  detachedSave: DetachedSave | undefined;
  activeFrontmatterEdit: FrontmatterEdit | undefined;
  /** Numbers the edit ids of this page. */
  editSequence: number;
  /** The single scroll anchor of this preview (see anchorPolicy.ts / docs/scroll-anchoring.md). */
  anchor: ScrollAnchor | undefined;
  /** While an inline editor is open, layout changes keep the edited block still on screen. */
  editAnchor: EditAnchor | undefined;
  /** True when this load restored the pinned position; previewReady then reports the pinned anchor. */
  pinApplied: boolean;
  /** True while the open editors are flushed: their saves keep the typed text as it is. */
  flushingEditors: boolean;
  /** True while a content patch closes the block editor. */
  applyingContentPatch: boolean;
  pendingBlockSelection: PendingBlockSelection | undefined;
  pendingBlockNavigation: PendingBlockNavigation | undefined;
  /**
   * After a move of a block selection: where the selection sits once the move is rendered. Kept in
   * the saved state so a full reload of the page (not only a content patch) restores it.
   */
  pendingMoveSelection: PendingMoveSelection | undefined;
  pendingFrontmatterEdit: PendingFrontmatterEdit | undefined;
  /** The requestId of the render whose load opened the editor for the pending edit. */
  pendingEditOpenedIn: number | undefined;
  /** Latest properties-table markup the host sent while a frontmatter editor was open (T30). */
  deferredPropertiesMarkup: string | undefined;
  deferredPropertiesSeq: number | undefined;
}

/** The pure tools of the page (no DOM state of their own). */
export interface PageTools {
  readonly tableTools: MarkdownTableTools;
  readonly textEditing: ReturnType<typeof createTextEditingTools>;
  readonly blockSelection: ReturnType<typeof createBlockSelection>;
  readonly editActions: EditActionRegistry;
  readonly figureTools: FigureTools;
  readonly codeBlockTools: CodeBlockTools;
}

/** The page modules the runtime installed (toolbar, comments, motion, layout helpers). */
export interface PageParts {
  contentMorph: ContentMorph;
  stickyBand: StickyHeadings;
  statusRegion: StatusRegion;
  commentDrafts: CommentDrafts;
  commentThreads: ReturnType<typeof installCommentThreads>;
  commentCompose: ReturnType<typeof installCommentCompose> | undefined;
  linkNavigation: ReturnType<typeof installLinkNavigation>;
  firstClearance: ReturnType<typeof installFirstClearance>;
  codeCopy: ReturnType<typeof installCodeCopy>;
  labelRename: ReturnType<typeof installLabelRename>;
  hostRequests: HostRequests;
  plantUmlFileRequests: HostRequests;
  pasteImage: PasteImage;
  pasteHtml: PasteHtml;
  pasteUrl: PasteUrl;
  warningBanner: ReturnType<typeof installWarningBanner>;
  figureEditButton: FigureEditButton;
  chipToggle: ReturnType<typeof installChipToggle>;
  tabs: ReturnType<typeof installTabs>;
  exportHtml: ReturnType<typeof installExportSnapshot>;
  incomingChanges: ReturnType<typeof installIncomingChanges>;
  sideBySide: ReturnType<typeof installSideBySide>;
  motion: ReturnType<typeof installMotion>;
  historyControls: ReturnType<typeof installHistoryControls>;
  viewControls: ReturnType<typeof installViewControls>;
  widthMode: ReturnType<typeof installWidthMode>;
  tocColumn: ReturnType<typeof installTocColumn>;
  headingFold: HeadingFold;
  find: FindBar;
  themeMode: ThemeMode;
  anchorMode: AnchorMode;
  checkboxes: Checkboxes;
  inlineThreads: ReturnType<typeof installInlineThreads>;
  linkTooltip: LinkTooltip;
}

/** The page runtime: services, shared state and features. */
export interface PageRuntime {
  readonly document: Document;
  readonly window: Window & typeof globalThis;
  /** The boot context; a content patch moves its render identity. */
  readonly context: PreviewRuntimeContext;
  /** Messages and saved state (the webview API in VS Code). */
  readonly host: PageHostApi;
  readonly pageHost: PageHost;
  readonly settings: PageSettings;
  readonly anchorPolicy: AnchorPolicy;
  readonly diagnostics: PageDiagnostics;
  readonly bus: PageBus<PageEvents>;
  readonly hostMessages: HostMessageRouter;
  readonly tools: PageTools;
  readonly state: PageRuntimeState;
  refreshButton: HTMLButtonElement | null | undefined;
  editModeButton: HTMLElement | null | undefined;
  parts: PageParts;
  blocks: MappedBlocks;
  scroll: ScrollCore;
  lineMarker: LineMarker;
  textControls: TextControls;
  blockEditor: BlockEditor;
  blockSourceEditor: BlockSourceEditor;
  detachedSaves: DetachedSaves;
  editorChrome: EditorChrome;
  tableCellEditor: TableCellEditor;
  frontmatter: FrontmatterEditor;
  selection: BlockSelectionView;
  insertHover: InsertHover;
  insertPoints: InsertPoints;
  blankLines: BlankLines;
  fileDrop: FileDrop;
  blockMoves: BlockMoves;
  tableRowMove: TableRowMove;
  listItemMove: ListItemMove;
  handleZone: HandleZone;
  editMode: EditMode;
  studio: StudioModeControl;
  contentPatch: ContentPatch;
  input: PageInput;
}

/** The selector of the mapped blocks of the rendered content. */
export const MAPPINGS_SELECTOR = "[data-sphinx-source-file][data-sphinx-source-line]";
