/**
 * The source/Studio pair, host side: the two editor groups made by splitting a Studio tab. It
 * watches the tab events, makes the pair when a Studio tab is split (the lower column shows the raw
 * text, the other keeps Studio), makes both panes follow the Markdown document opened in either
 * while the pair is linked, keeps the record that restores it after a window reload, and ends it
 * when a group closes or a pane loses its role. What to do is decided by the pure module
 * `src/core/navigation/sourceStudioPair.ts`; this file reads the groups and acts.
 *
 * Open to the Side, Open With beside and the title-bar split give the extension the same events, so
 * they all make the pair (the Q20 probe of CR-575).
 */

import * as path from "node:path";

import * as vscode from "vscode";

import {
  SOURCE_STUDIO_PAIR_RECORD_KEY,
  decideFollow,
  isSourceColumn,
  isSplitOfStudioTab,
  isStudioMarkdown,
  isTextMarkdown,
  parseSourceStudioPairRecord,
  relinkDocument,
  sourceStudioPairEnds,
  tabKey,
  canRestoreSourceStudioPair,
  type FollowDecision,
  type PairPane,
  type PairTab,
} from "../core/navigation/sourceStudioPair";
import type { SourceStudioPairView } from "../host-api/sourceStudioPair";
import type { Logger } from "../host-api/logger";
import type { PreviewManager } from "../session/previewManager";
import { replaceStudioTabWithText } from "./studioAsText";
import type { StudioSelections } from "./studioSelections";
import { EDITOR_VIEW_TYPE } from "./studioTabs";

/** What the pair needs of the activation. */
export interface SourceStudioPairDeps {
  readonly manager: PreviewManager;
  readonly studioSelections: StudioSelections;
  readonly logger: Logger;
  /** The workspace state that keeps the record of the pair. */
  readonly state: vscode.Memento;
  /** The starting link of a new pair: the user setting `scrollPreviewWithEditor`. */
  readonly startingLink: () => boolean;
}

/** The live pair: its two groups (by identity: view columns shift) and what it follows. */
interface LivePair {
  source: vscode.TabGroup;
  studio: vscode.TabGroup;
  /** The pair's document: the document of the Studio pane's Studio tab. */
  document: string;
  /** The pair link, the anchor mode of the Studio pane. */
  linked: boolean;
  seenSource: string;
  seenStudio: string;
}

function isMarkdownUri(uri: vscode.Uri): boolean {
  return uri.scheme === "file" && path.extname(uri.fsPath).toLowerCase() === ".md";
}

/** The pair's reading of one editor tab. */
export function readPairTab(tab: vscode.Tab): PairTab {
  const input = tab.input;
  if (input instanceof vscode.TabInputCustom && input.viewType === EDITOR_VIEW_TYPE) {
    return { kind: "studio", documentId: input.uri.toString(), markdown: isMarkdownUri(input.uri), isPreview: tab.isPreview };
  }
  if (input instanceof vscode.TabInputText) {
    return { kind: "text", documentId: input.uri.toString(), markdown: isMarkdownUri(input.uri), isPreview: tab.isPreview };
  }
  return { kind: "other", documentId: undefined, markdown: false, isPreview: tab.isPreview };
}

/** The source/Studio pair of one window. */
export class SourceStudioPair implements SourceStudioPairView {
  private pair: LivePair | undefined;
  /** The groups already read: a group not in it (with a tab) is new. */
  private known = new Set<vscode.TabGroup>();
  /** The active tab of the group that was active before the last event: the origin of a split. */
  private previousActive: { group: vscode.TabGroup; tab: PairTab } | undefined;
  private running = false;
  private again = false;
  private relinkRequested = false;

  public constructor(private readonly deps: SourceStudioPairDeps) {}

  /** Starts watching the tab events and restores the pair of the record, when its groups are still there. */
  public start(): vscode.Disposable[] {
    const groups = vscode.window.tabGroups.all;
    this.known = new Set(groups.filter((group) => group.tabs.length > 0));
    this.rememberActive();
    this.restore(groups);
    return [
      vscode.window.tabGroups.onDidChangeTabGroups(() => this.schedule()),
      vscode.window.tabGroups.onDidChangeTabs(() => this.schedule()),
    ];
  }

  /** True while a pair exists. */
  public get exists(): boolean {
    return this.pair !== undefined;
  }

  /** The pair's link, or undefined when no pair exists. */
  public get linked(): boolean | undefined {
    return this.pair?.linked;
  }

  /** The record kept in the workspace state, as stored (for the tests: it is gone once the pair ends). */
  public get storedRecord(): unknown {
    return this.deps.state.get(SOURCE_STUDIO_PAIR_RECORD_KEY);
  }

  // @implements_req SwRS-MDOKFSTUDIO-LIFE-201
  public isStudioPane(column: number | undefined): boolean {
    return this.pair !== undefined && column !== undefined && this.pair.studio.viewColumn === column;
  }

  // @implements_req SwRS-MDOKFSTUDIO-LIFE-201
  public anchorModeChanged(column: number | undefined, linked: boolean): void {
    const pair = this.pair;
    if (!pair || !this.isStudioPane(column) || pair.linked === linked) return;
    pair.linked = linked;
    if (linked) {
      this.relinkRequested = true;
      this.schedule();
    }
  }

  /** The group where a link of the linked pair's Studio pane opens its target, when the active group is that pane. */
  public paneForLinks(): vscode.ViewColumn | undefined {
    const pair = this.pair;
    if (!pair || !pair.linked || vscode.window.tabGroups.activeTabGroup !== pair.studio) return undefined;
    return pair.studio.viewColumn;
  }

  /** The starting link of a Studio tab that opens in the Studio pane: the pair's own. */
  public linkForNewStudioTab(column: number | undefined): boolean | undefined {
    return this.isStudioPane(column) ? this.pair?.linked : undefined;
  }

  // -------------------------------------------------------------------------------------------
  // Serialised reading of the events
  // -------------------------------------------------------------------------------------------

  private schedule(): void {
    if (this.running) {
      this.again = true;
      return;
    }
    this.running = true;
    void (async () => {
      try {
        do {
          this.again = false;
          try {
            await this.reconcile();
          } catch (error) {
            this.deps.logger.error("The source/Studio pair could not follow the editors.", error);
          }
        } while (this.again);
      } finally {
        this.running = false;
      }
    })();
  }

  private async reconcile(): Promise<void> {
    const groups = vscode.window.tabGroups.all;
    if (this.pair) {
      await this.reconcilePair(groups);
    } else {
      await this.detectSplit(groups);
    }
    this.known = new Set(groups.filter((group) => group.tabs.length > 0));
    this.rememberActive();
    this.persist();
  }

  private rememberActive(): void {
    const active = vscode.window.tabGroups.activeTabGroup;
    const tab = active?.activeTab;
    if (active && tab && this.known.has(active)) this.previousActive = { group: active, tab: readPairTab(tab) };
  }

  // @implements_req SwRS-MDOKFSTUDIO-LIFE-199
  private async detectSplit(groups: readonly vscode.TabGroup[]): Promise<void> {
    const previous = this.previousActive;
    if (!previous) return;
    for (const group of groups) {
      if (this.known.has(group) || group === previous.group || group.tabs.length === 0) continue;
      const split = isSplitOfStudioTab({
        newGroupTabs: group.tabs.map(readPairTab),
        previousActiveTab: previous.tab,
        pairExists: false,
      });
      if (split && groups.includes(previous.group)) {
        await this.makePair(previous.group, group, previous.tab.documentId!);
        return;
      }
    }
  }

  private async makePair(previous: vscode.TabGroup, created: vscode.TabGroup, document: string): Promise<void> {
    const source = isSourceColumn(previous.viewColumn, created.viewColumn) ? previous : created;
    const studio = source === previous ? created : previous;
    const link = this.deps.manager.latest((preview) =>
      preview.inStudioTab && !preview.disposed && preview.panel.column === studio.viewColumn && preview.documentUri === document)
      ?.configuration.scrollPreviewWithEditor ?? this.deps.startingLink();
    this.pair = { source, studio, document, linked: link, seenSource: "", seenStudio: "" };
    this.notifyPanes();
    const tab = source.tabs.find((candidate) => {
      const read = readPairTab(candidate);
      return isStudioMarkdown(read) && read.documentId === document && candidate.isActive;
    });
    if (tab && tab.input instanceof vscode.TabInputCustom) {
      // The source pane shows the raw text, the way Open as Text does; the focus stays where it is.
      await replaceStudioTabWithText(
        { manager: this.deps.manager, studioSelections: this.deps.studioSelections },
        source,
        tab,
        tab.input,
        { preserveFocus: true },
      );
    }
    this.markSeen(this.pair);
  }

  // @implements_req SwRS-MDOKFSTUDIO-LIFE-203
  private async reconcilePair(groups: readonly vscode.TabGroup[]): Promise<void> {
    const pair = this.pair!;
    const sourceTabs = groups.includes(pair.source) ? pair.source.tabs.map(readPairTab) : undefined;
    const studioTabs = groups.includes(pair.studio) ? pair.studio.tabs.map(readPairTab) : undefined;
    if (sourceStudioPairEnds({ sourceTabs, studioTabs })) {
      this.endPair();
      return;
    }
    if (this.relinkRequested) {
      this.relinkRequested = false;
      await this.relink(pair);
    }
    if (!pair.linked) {
      this.markSeen(pair);
      return;
    }
    const decision = decideFollow({
      pairDocument: pair.document,
      source: this.paneOf(pair.source, pair.seenSource),
      studio: this.paneOf(pair.studio, pair.seenStudio),
      studioIsActive: vscode.window.tabGroups.activeTabGroup === pair.studio,
    });
    if (decision) {
      pair.document = decision.documentId;
      await this.follow(pair, decision);
    }
    this.markSeen(pair);
  }

  private paneOf(group: vscode.TabGroup, seenKey: string): PairPane {
    return { tabs: group.tabs.map(readPairTab), active: group.activeTab ? readPairTab(group.activeTab) : undefined, seenKey };
  }

  private markSeen(pair: LivePair): void {
    pair.seenSource = tabKey(pair.source.activeTab ? readPairTab(pair.source.activeTab) : undefined);
    pair.seenStudio = tabKey(pair.studio.activeTab ? readPairTab(pair.studio.activeTab) : undefined);
  }

  // -------------------------------------------------------------------------------------------
  // Acting
  // -------------------------------------------------------------------------------------------

  // @implements_req SwRS-MDOKFSTUDIO-LIFE-200
  /** Shows the document in each pane in its role, with the tab kind of the opening; the focus stays. */
  private async follow(pair: LivePair, decision: FollowDecision): Promise<void> {
    const uri = vscode.Uri.parse(decision.documentId);
    const { preview } = decision;
    try {
      if (decision.origin === "source") {
        const tab = pair.source.activeTab;
        if (decision.replaceOrigin && tab && tab.input instanceof vscode.TabInputCustom) {
          await replaceStudioTabWithText(
            { manager: this.deps.manager, studioSelections: this.deps.studioSelections },
            pair.source,
            tab,
            tab.input,
            { preview, preserveFocus: true },
          );
        }
        await this.openStudio(pair.studio, uri, preview);
      } else {
        // The text first: the document stays open in the source pane while the Studio pane swaps its text tab.
        await this.openText(pair.source, uri, preview);
        const tab = pair.studio.activeTab;
        if (decision.replaceOrigin && tab) {
          await this.openStudio(pair.studio, uri, preview);
          if (pair.studio.tabs.includes(tab)) await vscode.window.tabGroups.close(tab, true);
        }
      }
    } catch (error) {
      this.deps.logger.error("The source/Studio pair could not open " + decision.documentId + ".", error);
    }
  }

  // @implements_req SwRS-MDOKFSTUDIO-LIFE-201
  /** The link was turned on: the source pane shows the Studio pane's document as text. */
  private async relink(pair: LivePair): Promise<void> {
    const document = relinkDocument({
      studioActive: pair.studio.activeTab ? readPairTab(pair.studio.activeTab) : undefined,
      sourceActive: pair.source.activeTab ? readPairTab(pair.source.activeTab) : undefined,
    });
    if (document === undefined) return;
    pair.document = document;
    try {
      await this.openText(pair.source, vscode.Uri.parse(document), false);
    } catch (error) {
      this.deps.logger.error("The source/Studio pair could not show " + document + " as text.", error);
    }
  }

  private async openText(group: vscode.TabGroup, uri: vscode.Uri, preview: boolean): Promise<void> {
    const documentId = uri.toString();
    const line = this.deps.manager.latest((candidate) => candidate.inStudioTab && candidate.documentUri === documentId)
      ?.state?.sourceLine;
    this.deps.studioSelections.expect(documentId, line === undefined ? 0 : line - 1, "no-mark");
    const document = await vscode.workspace.openTextDocument(uri);
    const at = new vscode.Position(line === undefined ? 0 : line - 1, 0);
    await vscode.window.showTextDocument(document, {
      viewColumn: group.viewColumn,
      preview,
      preserveFocus: true,
      selection: new vscode.Range(at, at),
    });
  }

  private async openStudio(group: vscode.TabGroup, uri: vscode.Uri, preview: boolean): Promise<void> {
    await vscode.commands.executeCommand("vscode.openWith", uri, EDITOR_VIEW_TYPE, {
      viewColumn: group.viewColumn,
      preview,
      preserveFocus: true,
    });
  }

  // -------------------------------------------------------------------------------------------
  // The end, the record and the restore
  // -------------------------------------------------------------------------------------------

  // @implements_req SwRS-MDOKFSTUDIO-LIFE-203
  private endPair(): void {
    this.pair = undefined;
    this.relinkRequested = false;
    void this.deps.state.update(SOURCE_STUDIO_PAIR_RECORD_KEY, undefined);
    this.notifyPanes();
  }

  // @implements_req SwRS-MDOKFSTUDIO-LIFE-202
  /** Keeps the record of the pair: its groups' view columns (they shift when a group opens before them). */
  private persist(): void {
    const pair = this.pair;
    if (!pair) return;
    const next = { sourceViewColumn: pair.source.viewColumn, studioViewColumn: pair.studio.viewColumn };
    const stored = parseSourceStudioPairRecord(this.deps.state.get(SOURCE_STUDIO_PAIR_RECORD_KEY));
    if (stored?.sourceViewColumn === next.sourceViewColumn && stored.studioViewColumn === next.studioViewColumn) return;
    void this.deps.state.update(SOURCE_STUDIO_PAIR_RECORD_KEY, next);
  }

  // @implements_req SwRS-MDOKFSTUDIO-LIFE-202
  /** After a reload: the pair is back when its groups still hold their roles; the record is dropped otherwise. Opens nothing. */
  private restore(groups: readonly vscode.TabGroup[]): void {
    const raw = this.deps.state.get(SOURCE_STUDIO_PAIR_RECORD_KEY);
    if (raw === undefined) return;
    const record = parseSourceStudioPairRecord(raw);
    const source = record && groups.find((group) => group.viewColumn === record.sourceViewColumn);
    const studio = record && groups.find((group) => group.viewColumn === record.studioViewColumn);
    const sourceTabs = source?.tabs.map(readPairTab);
    const studioTabs = studio?.tabs.map(readPairTab);
    if (!source || !studio || !canRestoreSourceStudioPair({ sourceTabs, studioTabs })) {
      void this.deps.state.update(SOURCE_STUDIO_PAIR_RECORD_KEY, undefined);
      return;
    }
    const activeStudio = studio.activeTab ? readPairTab(studio.activeTab) : undefined;
    const document = (activeStudio && isStudioMarkdown(activeStudio) ? activeStudio : studioTabs!.find(isStudioMarkdown))?.documentId;
    if (document === undefined || !studioTabs!.some(isStudioMarkdown) || !sourceTabs!.some(isTextMarkdown)) {
      void this.deps.state.update(SOURCE_STUDIO_PAIR_RECORD_KEY, undefined);
      return;
    }
    this.pair = { source, studio, document, linked: this.deps.startingLink(), seenSource: "", seenStudio: "" };
    this.markSeen(this.pair);
  }

  /** Each Studio page learns whether it is the Studio pane's (the anchor button stays usable there). */
  private notifyPanes(): void {
    this.deps.manager.events.onVisibleEditorsChanged();
  }
}
