/**
 * The decisions of the source/Studio pair: the two editor groups made by splitting a Studio tab, a
 * text editor on the left (top) and Studio on the right (bottom), that scroll together and follow
 * the Markdown document opened in either. Pure data in, a decision out: the VS Code host reads the
 * editor groups into these shapes and acts on the answers (`src/host-vscode/sourceStudioPair.ts`).
 *
 * The code says `sourceStudioPair`, never bare `pair` or `paired`: editor pairing (a text editor
 * shows the page's file) is another thing (see the glossary).
 *
 * This module must not import `vscode`.
 */

/** The workspace-state key of the pair's record. */
export const SOURCE_STUDIO_PAIR_RECORD_KEY = "markdownOkfSchemaStudio.sourceStudioPair";

/** What an editor tab is, for the pair. */
export type PairTabKind = "studio" | "text" | "other";

/** One editor tab as the pair reads it. */
export interface PairTab {
  readonly kind: PairTabKind;
  /** The URI string of the tab's document; none for a tab that is not a file. */
  readonly documentId: string | undefined;
  /** True for a Markdown document (a `.md` file) shown by Studio or as text. */
  readonly markdown: boolean;
  /** True for a preview tab (the italic tab of a single Explorer click). */
  readonly isPreview: boolean;
}

/** One pane of the pair as the decisions read it. */
export interface PairPane {
  readonly tabs: readonly PairTab[];
  readonly active: PairTab | undefined;
  /** {@link tabKey} of the active tab at the last decision. */
  readonly seenKey: string;
}

/** A stable text for what a pane shows: a change of it is a change of the pane's active tab. */
export function tabKey(tab: PairTab | undefined): string {
  return tab === undefined ? "" : `${tab.kind}:${tab.documentId ?? ""}`;
}

/** True for a Studio tab of a Markdown document. */
export function isStudioMarkdown(tab: PairTab): boolean {
  return tab.kind === "studio" && tab.markdown;
}

/** True for a Markdown text tab. */
export function isTextMarkdown(tab: PairTab): boolean {
  return tab.kind === "text" && tab.markdown;
}

// @implements_req SwRS-MDOKFSTUDIO-LIFE-199
/**
 * Whether a new editor group is a split of a Studio tab: its only tab is a Studio tab of the
 * Markdown document D, the tab that was active in the group that was active before is a Studio tab
 * of D, and no pair exists (a split while a pair exists is VS Code's own split, one pair per
 * window). Split Editor, Open to the Side and Open With beside look the same to the extension.
 */
export function isSplitOfStudioTab(input: {
  readonly newGroupTabs: readonly PairTab[];
  readonly previousActiveTab: PairTab | undefined;
  readonly pairExists: boolean;
}): boolean {
  const { newGroupTabs, previousActiveTab, pairExists } = input;
  if (pairExists || previousActiveTab === undefined || newGroupTabs.length !== 1) return false;
  const only = newGroupTabs[0]!;
  return isStudioMarkdown(only)
    && isStudioMarkdown(previousActiveTab)
    && only.documentId === previousActiveTab.documentId;
}

/** True when the group at `columnA` is the source pane (the lower column: left, or top). */
export function isSourceColumn(columnA: number, columnB: number): boolean {
  return columnA < columnB;
}

/** What to do for a Markdown document that became active in a pane of the linked pair. */
export interface FollowDecision {
  /** The pane the document became active in. */
  readonly origin: "source" | "studio";
  readonly documentId: string;
  /** Open the tabs as preview tabs (the opening that started the following was one). */
  readonly preview: boolean;
  /** The tab of the origin pane is in the wrong role (a Studio tab in the source pane, a text tab in the Studio pane): replace it. */
  readonly replaceOrigin: boolean;
}

function followCandidate(pane: PairPane, pairDocument: string): PairTab | undefined {
  const tab = pane.active;
  if (tab === undefined || !tab.markdown || tab.documentId === undefined) return undefined;
  // The pair's own document is not a following: Open as Text and Open in Studio change a tab's kind only.
  if (tab.documentId === pairDocument || tabKey(tab) === pane.seenKey) return undefined;
  return tab;
}

// @implements_req SwRS-MDOKFSTUDIO-LIFE-200
/**
 * Whether the linked pair follows: a Markdown document other than the pair's became the active tab
 * of one of its panes. A non-Markdown document, a diff or the pair's own document is no following
 * (the pair stays on its last Markdown document); when both panes changed, the active one leads.
 */
export function decideFollow(input: {
  readonly pairDocument: string;
  readonly source: PairPane;
  readonly studio: PairPane;
  /** True when the Studio pane's group is the active group. */
  readonly studioIsActive: boolean;
}): FollowDecision | undefined {
  const fromSource = followCandidate(input.source, input.pairDocument);
  const fromStudio = followCandidate(input.studio, input.pairDocument);
  const origin = fromSource && fromStudio ? (input.studioIsActive ? "studio" : "source") : fromSource ? "source" : fromStudio ? "studio" : undefined;
  if (origin === undefined) return undefined;
  const tab = (origin === "source" ? fromSource : fromStudio)!;
  return {
    origin,
    documentId: tab.documentId!,
    preview: tab.isPreview,
    replaceOrigin: origin === "source" ? tab.kind === "studio" : tab.kind === "text",
  };
}

// @implements_req SwRS-MDOKFSTUDIO-LIFE-203
/**
 * Whether the pair ends: one of its two groups closed, or a pane has no tab left in its role (the
 * source pane no Markdown text tab, the Studio pane no Studio tab). A non-Markdown tab shown in a
 * pane does not end it.
 */
export function sourceStudioPairEnds(input: {
  readonly sourceTabs: readonly PairTab[] | undefined;
  readonly studioTabs: readonly PairTab[] | undefined;
}): boolean {
  const { sourceTabs, studioTabs } = input;
  if (sourceTabs === undefined || studioTabs === undefined) return true;
  return !sourceTabs.some(isTextMarkdown) || !studioTabs.some(isStudioMarkdown);
}

// @implements_req SwRS-MDOKFSTUDIO-LIFE-201
/**
 * The document the source pane must show for a relink: the Studio pane's active Studio tab's
 * document, when the source pane's active tab is not already a text tab of it.
 */
export function relinkDocument(input: {
  readonly studioActive: PairTab | undefined;
  readonly sourceActive: PairTab | undefined;
}): string | undefined {
  const { studioActive, sourceActive } = input;
  if (studioActive === undefined || !isStudioMarkdown(studioActive) || studioActive.documentId === undefined) return undefined;
  if (sourceActive !== undefined && isTextMarkdown(sourceActive) && sourceActive.documentId === studioActive.documentId) return undefined;
  return studioActive.documentId;
}

/** The record kept in the workspace state (the groups' view columns). */
export interface SourceStudioPairRecord {
  readonly sourceViewColumn: number;
  readonly studioViewColumn: number;
}

// @implements_req SwRS-MDOKFSTUDIO-LIFE-202
/** The record read back from the workspace state; undefined when it is missing or malformed. */
export function parseSourceStudioPairRecord(raw: unknown): SourceStudioPairRecord | undefined {
  if (typeof raw !== "object" || raw === null) return undefined;
  const { sourceViewColumn, studioViewColumn } = raw as Record<string, unknown>;
  const valid = (value: unknown): value is number => typeof value === "number" && Number.isInteger(value) && value >= 1;
  if (!valid(sourceViewColumn) || !valid(studioViewColumn) || sourceViewColumn === studioViewColumn) return undefined;
  return { sourceViewColumn, studioViewColumn };
}

/**
 * Whether a record is restored: the group at the source column holds a Markdown text tab and the
 * group at the Studio column holds a Studio tab. Undefined groups (gone) never restore.
 */
export function canRestoreSourceStudioPair(input: {
  readonly sourceTabs: readonly PairTab[] | undefined;
  readonly studioTabs: readonly PairTab[] | undefined;
}): boolean {
  return !sourceStudioPairEnds(input);
}
