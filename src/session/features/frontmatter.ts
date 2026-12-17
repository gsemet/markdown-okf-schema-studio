/**
 * The frontmatter controller: the OKF frontmatter of the shown document, its properties table
 * (patched in place, T30), the link enrichment that resolves its links (with a watch on each linked
 * target), and the edits of a frontmatter field from the table.
 */

import { checkFrontmatterCandidate, FRONTMATTER_STALE, planFrontmatterSave } from "../../core/edits/frontmatterEdit";
import type { LinkedTargetWatch } from "../../host-api/linkedTargets";
import {
  analyzeFrontmatter,
  analyzeFrontmatterLink,
  analyzeFrontmatterWithLinks,
  withPendingLinksUnavailable,
  type FrontmatterOptions,
  type FrontmatterResult,
} from "../../core/frontmatter/okfFrontmatter";
import type { FrontmatterLinkIdentity } from "../../core/frontmatter/fileLinks";
import type { FrontmatterLinkResult } from "../../core/frontmatter/fileLinkTypes";
import { renderPropertiesTable, replacePropertiesTableInPage } from "../../core/frontmatter/propertiesTable";
import { describedPageOf, withPageText, withPropertiesTable } from "../../core/preview/pageParts";
import type { HostDocument } from "../../host-api/documentStore";
import type { SourceMappingOptions } from "../../core/mapping/sourceMapping";
import { flushRefusalMessage } from "../../core/preview/flushWait";
import type { PageMessageOf } from "../../core/protocol/pageToHost";
import type { Revision } from "../../core/protocol/revision";
import type { RenderResult, RenderStage } from "../../core/render/renderPipeline";
import type { PageMessageRouter } from "../pageMessages";
import type { PreviewManager } from "../previewManager";
import type { PreviewSession } from "../previewSession";
import type { PreviewWebviewResult } from "../webview";
import { applyWrittenEdits, currentPreviewDocument, revisionOfStage } from "../sessionDocuments";
import { fireAndForget } from "../../host-api/logger";

/** The watchers of one linked target: the host's one and the direct operating-system one. */
export interface LinkedTargetWatcher {
  dispose(): void;
  direct: LinkedTargetWatch;
  /** Events the host's watcher delivered (the direct watch counts its own). */
  vscodeEvents: number;
  /** The canonical path of the target, resolved once. */
  canonical: string;
}

/** An analysis kept for one revision of one document, under the settings it was made with. */
export interface FrontmatterAnalysis {
  documentUri: string;
  revision: number;
  /** The settings and roots the analysis was made with (see `FrontmatterController.analysisOf`). */
  key: string;
  result: FrontmatterResult;
  /** True when its links are resolved (looked up in the files), not pending. */
  resolved: boolean;
}

/** Frontmatter state of one page (owned by the frontmatter controller). */
export interface FrontmatterState {
  /** The last analysis of the shown document; undefined when it has no frontmatter. */
  result?: FrontmatterResult;
  /** The document the analysis was made for. */
  documentUri?: string;
  /** Revision of the document text the frontmatter analysis was made from. */
  revision?: number;
  /** Revision the frontmatter links were resolved for (link enrichment). */
  linkResultsRevision?: number;
  refreshTimer?: ReturnType<typeof setTimeout>;
  linkEnrichmentTimer?: ReturnType<typeof setTimeout>;
  /** Test hook only (`holdLinkEnrichmentForTests`): while set, a due link enrichment waits, so the links stay pending. */
  linkEnrichmentHeld?: boolean;
  linkedTargetWatchers?: Map<string, LinkedTargetWatcher>;
  /** The analysis of the current revision, kept so that the render, the refresh and the enrichment do not repeat it (PERF-14). */
  analysis?: FrontmatterAnalysis;
  /** The last analysis whose links were resolved, offered to the next revision under the same settings. */
  resolution?: { key: string; result: FrontmatterResult };
  /** Counts the {@link FrontmatterController.invalidateLinks} calls: a resolution started before one is not kept. */
  linkGeneration?: number;
}

/** A fresh {@link FrontmatterState}. */
export function createFrontmatterState(): FrontmatterState {
  return {};
}

/** The record that holds its text, with `markup` as its table; undefined when the text does not change. */
function textWithTable(record: PreviewWebviewResult, markup: string): PreviewWebviewResult | undefined {
  if (record.html === undefined) return undefined;
  const page = replacePropertiesTableInPage(
    { html: record.html, description: record.description },
    markup,
    record.propertiesTableHtml,
  );
  return page.html === record.html ? undefined : withPageText(record, page);
}

const FRONTMATTER_DEBOUNCE_MS = 300;
const LINK_ENRICHMENT_DEBOUNCE_MS = 150;

/** The frontmatter, its properties table and its links. */
export class FrontmatterController {
  public constructor(private readonly manager: PreviewManager) {}

  /** Registers the handler of a frontmatter field save. */
  public register(router: PageMessageRouter): void {
    router.on("previewFrontmatterSave", (message, preview) =>
      this.manager.edits.trackPendingSave(preview, this.handleSave(preview, message)));
  }

  private optionsFor(
    preview: PreviewSession,
    filePath: string,
    sourceText: string,
    workspaceRoots: string[],
  ): Omit<FrontmatterOptions, "inspectLinks"> {
    return {
      schemaFiles: this.manager.schemaPreload?.schemaFiles ?? this.manager.host.schemaFiles!,
      filePath,
      sourceText,
      stopDir: preview.workspaceRoot,
      allowSchemaResolution: !preview.restrictedReads,
      strictAdditionalProperties: preview.frontmatterConfiguration.strictAdditionalProperties,
      bundleRoot: preview.frontmatterConfiguration.bundleRoot,
      projectRoot: preview.frontmatterConfiguration.projectRoot,
      bundleRootSource: preview.rootSources.bundleRoot,
      projectRootSource: preview.rootSources.projectRoot,
      allowOutsideWorkspaceLinks: preview.frontmatterConfiguration.allowOutsideWorkspaceLinks,
      workspaceRoots,
    };
  }

  /**
   * The frontmatter analysis of `sourceText` with the settings and roots of the preview; its links stay
   * pending (no file lookup) unless `reuseLinks`, a resolved analysis with the same links, gives their results.
   */
  public analyze(
    preview: PreviewSession,
    filePath: string,
    sourceText: string,
    workspaceRoots: string[] = preview.sessionRoots,
    reuseLinks?: FrontmatterResult,
  ): FrontmatterResult {
    return analyzeFrontmatter({
      ...this.optionsFor(preview, filePath, sourceText, workspaceRoots),
      inspectLinks: false,
      ...(reuseLinks ? { reuseLinks } : {}),
    });
  }

  /** Everything but the text that an analysis and the resolution of its links depend on. */
  private keyOf(preview: PreviewSession, filePath: string, workspaceRoots: string[]): string {
    const configuration = preview.frontmatterConfiguration;
    return JSON.stringify([
      this.linkEpoch,
      filePath,
      preview.workspaceRoot,
      preview.restrictedReads,
      workspaceRoots,
      configuration.strictAdditionalProperties,
      configuration.bundleRoot,
      configuration.projectRoot,
      preview.rootSources.bundleRoot,
      preview.rootSources.projectRoot,
      configuration.allowOutsideWorkspaceLinks,
    ]);
  }

  /** Bumped when a change outside any one preview can change what links resolve to (see {@link invalidateAllLinks}). */
  private linkEpoch = 0;

  // @implements_req SwRS-MDOKFSTUDIO-FM-011
  /**
   * The analysis of the document `documentUri` at `revision`, made at most once for the same text and
   * settings (PERF-14): the render, the refresh and the link enrichment share it. Its links come from the
   * last resolved analysis when the links of the text are the same, otherwise they stay pending.
   */
  public analysisOf(
    preview: PreviewSession,
    documentUri: string,
    revision: number,
    filePath: string,
    sourceText: string,
    workspaceRoots: string[] = preview.sessionRoots,
  ): FrontmatterAnalysis {
    const state = preview.frontmatter;
    const key = this.keyOf(preview, filePath, workspaceRoots);
    const kept = state.analysis;
    if (kept && kept.documentUri === documentUri && kept.revision === revision && kept.key === key) {
      return kept;
    }
    const reuse = state.resolution?.key === key ? state.resolution.result : undefined;
    const result = this.analyze(preview, filePath, sourceText, workspaceRoots, reuse);
    const analysis: FrontmatterAnalysis = {
      documentUri,
      revision,
      key,
      result,
      resolved: reuse !== undefined && result.linkResults !== undefined && result.linkResults === reuse.linkResults,
    };
    state.analysis = analysis;
    return analysis;
  }

  // @implements_req SwRS-MDOKFSTUDIO-FM-015
  /**
   * Forgets the analysis kept for the preview and the link results it reuses: a linked file, a save or a
   * click says the results may be out of date, so the next analysis resolves the links again.
   */
  public invalidateLinks(preview: PreviewSession): void {
    const state = preview.frontmatter;
    state.linkGeneration = (state.linkGeneration ?? 0) + 1;
    state.analysis = undefined;
    state.resolution = undefined;
  }

  /** Every preview forgets its kept analysis: the stem index changed, or a refresh was asked. */
  public invalidateAllLinks(): void {
    this.linkEpoch += 1;
  }

  /** The same analysis with the links resolved and the stem suggestions, through the host's file system. */
  public analyzeWithLinks(
    preview: PreviewSession,
    filePath: string,
    sourceText: string,
    workspaceRoots: string[] = preview.sessionRoots,
  ): Promise<FrontmatterResult> {
    return analyzeFrontmatterWithLinks({
      ...this.optionsFor(preview, filePath, sourceText, workspaceRoots),
      files: this.manager.host.files,
      inspectLinks: true,
    });
  }

  /** Resolves only the link `identity` names, through the host's file system; undefined when there is none. */
  public analyzeLink(
    preview: PreviewSession,
    filePath: string,
    sourceText: string,
    identity: FrontmatterLinkIdentity,
    workspaceRoots: string[] = preview.sessionRoots,
  ): Promise<FrontmatterLinkResult | undefined> {
    return analyzeFrontmatterLink({
      ...this.optionsFor(preview, filePath, sourceText, workspaceRoots),
      files: this.manager.host.files,
      inspectLinks: true,
    }, identity);
  }

  /** Records an analysis; with resolved links, watches each linked target that the table shows. */
  public setState(
    preview: PreviewSession,
    frontmatter: FrontmatterResult,
    documentUri: string,
    revision: Revision,
    linksResolved: boolean,
  ): void {
    const state = preview.frontmatter;
    state.result = frontmatter.present ? frontmatter : undefined;
    state.documentUri = documentUri;
    state.revision = revision;
    state.linkResultsRevision = linksResolved ? revision : undefined;
    if (linksResolved) {
      const targets = new Set(frontmatter.linkResults?.filter((link) =>
        link.resolvedPath && (link.tooltipFields !== undefined || link.previewFields !== undefined),
      ).map((link) => link.resolvedPath as string));
      state.linkedTargetWatchers ??= new Map();
      let changed = false;
      for (const [target, watcher] of state.linkedTargetWatchers) {
        if (!targets.has(target)) {
          watcher.dispose();
          state.linkedTargetWatchers.delete(target);
          changed = true;
        }
      }
      for (const target of targets) {
        if (state.linkedTargetWatchers.has(target)) continue;
        changed = true;
        const refresh = (): void => {
          preview.probe.linkedTargetEvents += 1;
          const document = preview.document;
          if (document && !preview.disposed) {
            // The target changed: the next resolution reads it again.
            this.invalidateLinks(preview);
            this.scheduleLinkEnrichment(preview, preview.documentUri, document.revision);
          }
        };
        // One host watcher and one direct watch per target, shared by the previews that link it
        // (capped); both may report the same write, the link enrichment they schedule is debounced.
        // The direct watch is armed when it returns, before the properties table shows the link as resolved.
        const entry: LinkedTargetWatcher = {
          dispose: () => undefined, direct: undefined as unknown as LinkedTargetWatch, vscodeEvents: 0,
          canonical: this.manager.canonicalPath(target),
        };
        const hold = this.manager.linkedTargetWatches.acquire(target, refresh, () => {
          entry.vscodeEvents += 1;
        });
        entry.direct = hold.direct;
        entry.dispose = () => hold.dispose();
        state.linkedTargetWatchers.set(target, entry);
      }
      // The folders of the linked targets are watched with the other files the render depends on.
      if (changed) preview.dependencyWatch.sync();
    }
  }

  /** True when the preview watches `canonical` as a linked target (paths compared canonically). */
  public watchesLinkedTarget(preview: PreviewSession, canonical: string): boolean {
    return [...preview.frontmatter.linkedTargetWatchers?.values() ?? []]
      .some((entry) => entry.canonical === canonical);
  }

  // @implements_req SwRS-MDOKFSTUDIO-FM-015
  /** Resolves the frontmatter links of `documentUri` at `revision` after a debounce (T30). */
  public scheduleLinkEnrichment(
    preview: PreviewSession,
    documentUri: string,
    revision: number,
    result?: RenderResult,
    generation?: number,
  ): void {
    const { manager } = this;
    const state = preview.frontmatter;
    if (state.linkEnrichmentTimer) {
      clearTimeout(state.linkEnrichmentTimer);
    }
    const due = (): void => {
      if (state.linkEnrichmentHeld) {
        state.linkEnrichmentTimer = setTimeout(due, LINK_ENRICHMENT_DEBOUNCE_MS);
        return;
      }
      state.linkEnrichmentTimer = undefined;
      // A rejection is logged, never unhandled; a failed resolution shows its links unavailable.
      fireAndForget(
        manager.host.logger,
        this.enrichLinks(preview, documentUri, revision, result, generation),
        "link enrichment",
      );
    };
    state.linkEnrichmentTimer = setTimeout(due, LINK_ENRICHMENT_DEBOUNCE_MS);
  }

  /**
   * The body of the debounced enrichment: resolves the links through the host's file system, then
   * records and patches them unless the document, its revision or the render moved on meanwhile.
   */
  private async enrichLinks(
    preview: PreviewSession,
    documentUri: string,
    revision: number,
    result: RenderResult | undefined,
    generation: number | undefined,
  ): Promise<void> {
    const { manager } = this;
    const current = preview.document;
    if (preview.disposed
      || !manager.has(preview)
      || preview.documentUri !== documentUri
      || !current
      || current.id !== documentUri
      || current.revision !== revision
      || (result !== undefined && !manager.rendering.isCurrentRender(preview, result, generation))) {
      return;
    }
    const stale = (): boolean => preview.disposed
      || !manager.has(preview)
      || preview.documentUri !== documentUri
      || preview.document !== current
      || current.revision !== revision
      || (result !== undefined && !manager.rendering.isCurrentRender(preview, result, generation));
    const state = preview.frontmatter;
    const filePath = manager.pathOf(current);
    const key = this.keyOf(preview, filePath, preview.sessionRoots);
    const kept = state.analysis;
    if (kept?.resolved && kept.documentUri === documentUri && kept.revision === revision && kept.key === key) {
      // The links of this text are already resolved (PERF-14): the table shows them.
      return;
    }
    const linkGeneration = state.linkGeneration;
    let frontmatter: FrontmatterResult;
    let resolved = true;
    try {
      frontmatter = await this.analyzeWithLinks(preview, filePath, current.getText());
    } catch (error) {
      if (stale()) return;
      // @implements_req SwRS-MDOKFSTUDIO-FM-015
      // The resolution failed: no pending link stays, each says why (a click or a later change retries).
      const shown = preview.frontmatter;
      if (shown.documentUri !== documentUri || shown.revision !== revision || !shown.result) throw error;
      frontmatter = withPendingLinksUnavailable(shown.result, error instanceof Error ? error.message : String(error));
      resolved = false;
      // A later change resolves the links again.
      state.resolution = undefined;
      manager.host.logger.error("link enrichment failed.", error);
    }
    if (stale()) return;
    if (resolved && state.linkGeneration === linkGeneration) {
      // Kept for this revision, and for the next ones whose links are the same.
      state.analysis = { documentUri, revision, key, result: frontmatter, resolved: true };
      state.resolution = { key, result: frontmatter };
    }
    this.setState(preview, frontmatter, documentUri, revision, resolved);
    const stage = preview.stage;
    const sourceMapping = stage && stage.activeDocumentIdentity === documentUri ? {
      documentId: stage.activeDocumentIdentity,
      activeSourceFile: stage.activeDocumentPath,
    } : undefined;
    manager.edits.deferWhileEditing(preview, "links", () => {
      if (!preview.disposed
        && preview.document === current
        && current.revision === revision
        && preview.stage === stage) {
        this.patchPropertiesTable(preview, frontmatter, sourceMapping);
      }
    });
  }

  // @implements_req SwRS-MDOKFSTUDIO-FM-011
  /**
   * Recomputes the frontmatter payload from the current buffer and re-renders
   * only the properties table, without running the heavier Sphinx build. Falls
   * back to a full render of the already-built webview by relaying on the last
   * good webview HTML string: the table is replaced in place via its anchor.
   */
  public refresh(preview: PreviewSession, document: HostDocument): void {
    const { manager } = this;
    const state = preview.frontmatter;
    if (!manager.has(preview) || document.id !== preview.documentUri) {
      return;
    }
    if (state.refreshTimer) {
      clearTimeout(state.refreshTimer);
    }
    state.refreshTimer = setTimeout(() => {
      state.refreshTimer = undefined;
      if (!manager.has(preview) || preview.disposed) {
        return;
      }
      const current = preview.document;
      if (!current || current.id !== preview.documentUri || current.revision !== document.revision) {
        return;
      }
      const { result, resolved } = this.analysisOf(
        preview,
        preview.documentUri,
        current.revision,
        manager.pathOf(current),
        current.getText(),
      );
      this.setState(preview, result, preview.documentUri, current.revision, resolved);
      const sourceMapping = preview.stage ? {
        documentId: preview.stage.activeDocumentIdentity,
        activeSourceFile: preview.stage.activeDocumentPath,
      } : undefined;
      this.patchPropertiesTable(preview, result, sourceMapping);
      if (!resolved) {
        this.scheduleLinkEnrichment(preview, preview.documentUri, current.revision);
      }
    }, FRONTMATTER_DEBOUNCE_MS);
  }

  /** Stops the frontmatter refresh and the link enrichment of a preview. */
  public cancelPending(preview: PreviewSession): void {
    const state = preview.frontmatter;
    if (state.refreshTimer) {
      clearTimeout(state.refreshTimer);
      state.refreshTimer = undefined;
    }
    if (state.linkEnrichmentTimer) {
      clearTimeout(state.linkEnrichmentTimer);
      state.linkEnrichmentTimer = undefined;
    }
  }

  /** Stops the watches of the linked targets of a preview. */
  public disposeWatchers(preview: PreviewSession): void {
    for (const watcher of preview.frontmatter.linkedTargetWatchers?.values() ?? []) watcher.dispose();
    preview.frontmatter.linkedTargetWatchers?.clear();
  }

  // @implements_req SwRS-MDOKFSTUDIO-FM-002
  /**
   * Applies a fresh frontmatter result to the properties section (T30). The host's record of the page
   * is always updated; a page that is ready for the current stage is patched in place with the same
   * markup, without reloading it. Nothing happens when the markup did not change. A page that is not
   * ready yet loads the new document instead.
   */
  private patchPropertiesTable(
    preview: PreviewSession,
    result: FrontmatterResult,
    sourceMapping: SourceMappingOptions | undefined,
  ): void {
    if (preview.disposed) {
      return;
    }
    const markup = renderPropertiesTable(
      result,
      preview.frontmatterConfiguration.propertiesTable,
      sourceMapping,
    );
    // A record that keeps parts takes the table in its table part: no parse and no page text. A
    // record that holds its text takes it from its description, and the page is parsed only when the
    // text has no true description.
    const record = preview.webview;
    const kept = withPropertiesTable(record, markup);
    if (kept !== undefined && record.parts?.table === markup) {
      return;
    }
    const edited = kept ?? textWithTable(record, markup);
    if (edited === undefined) {
      return;
    }
    // The delta planner of the next render reads the table of the record: it must be the table the page
    // shows (a record of an unchunked render has none to keep).
    const recordedTable = record.propertiesTableHtml === undefined ? {} : { propertiesTableHtml: markup };
    const stage = preview.stage;
    if (stage && preview.page.readyRequestId === stage.requestId) {
      // preview.webview is the host's record of the page; the loaded document is patched by the
      // message, so the panel's html is deliberately not assigned (no reload).
      preview.webview = { ...edited, ...recordedTable };
      preview.page.patchedPropertiesTable = markup;
      this.postPropertiesTable(preview, stage, markup);
      return;
    }
    preview.webview = { ...record, ...recordedTable };
    const page = describedPageOf(edited);
    this.manager.rendering.setPanelHtml(preview, page.html, undefined, page.description);
  }

  private postPropertiesTable(preview: PreviewSession, stage: RenderStage, markup: string): void {
    preview.page.propertiesTableSeq += 1;
    preview.page.propertiesTableAwaited = preview.page.propertiesTableSeq;
    fireAndForget(this.manager.host.logger, preview.postToPage({
      type: "previewPropertiesTable",
      documentId: stage.activeDocumentIdentity,
      revision: revisionOfStage(stage),
      requestId: stage.requestId,
      seq: preview.page.propertiesTableSeq,
      markup,
    }), "postToPage");
  }

  // @implements_req SwRS-MDOKFSTUDIO-FM-015
  /**
   * A page reports ready for the render it was assigned: when the host patched a table into the
   * document since (the page was discarded while its panel was hidden and reloaded from the first
   * paint), it gets that table again. A page patched by content (another request id) is left alone.
   */
  public repostPatchedTable(preview: PreviewSession, requestId: number): void {
    const { page } = preview;
    const stage = preview.stage;
    if (preview.disposed
      || page.patchedPropertiesTable === undefined
      || !stage
      || requestId !== stage.requestId
      || requestId !== page.assignedRequestId
      || preview.document?.revision !== stage.activeDocumentRevision) {
      return;
    }
    this.postPropertiesTable(preview, stage, page.patchedPropertiesTable);
  }

  // @implements_req SwRS-MDOKFSTUDIO-FM-034
  /** Answers a frontmatter save with an error the page shows next to the field. */
  public postEditError(
    preview: PreviewSession,
    message: PageMessageOf<"previewFrontmatterSave">,
    error: string,
  ): void {
    if (message.flush === true) {
      // The page is about to be replaced: only a host warning tells the reader the text was dropped.
      const field = message.newFieldName ?? message.fieldName;
      fireAndForget(this.manager.host.logger, this.manager.host.ui.showWarning(flushRefusalMessage(
        field ? `the frontmatter field "${field}"` : "a frontmatter field",
        error,
      )), "showWarning");
    }
    fireAndForget(this.manager.host.logger, preview.postToPage({
      type: "previewFrontmatterResult",
      documentId: message.documentId,
      revision: message.revision,
      requestId: message.requestId,
      editId: message.editId,
      error,
    }), "postToPage");
  }

  private postEditSaved(
    preview: PreviewSession,
    message: PageMessageOf<"previewFrontmatterSave">,
    unchanged = false,
  ): void {
    fireAndForget(this.manager.host.logger, preview.postToPage({
      type: "previewFrontmatterResult",
      documentId: message.documentId,
      revision: message.revision,
      requestId: message.requestId,
      editId: message.editId,
      saved: true,
      ...(unchanged ? { unchanged: true as const } : {}),
    }), "postToPage");
  }

  // @implements_req SwRS-MDOKFSTUDIO-EDIT-013
  private handleSave(preview: PreviewSession, message: PageMessageOf<"previewFrontmatterSave">): PromiseLike<void> | undefined {
    const { manager } = this;
    const document = currentPreviewDocument(preview, message);
    if (!document) {
      this.postEditError(preview, message, FRONTMATTER_STALE);
      return;
    }
    const plan = planFrontmatterSave(document.getText(), preview.frontmatter.result, message);
    if ("error" in plan) {
      this.postEditError(preview, message, plan.error);
      return;
    }
    if (plan.needsSchemaCheck) {
      const candidate = this.analyze(preview, manager.pathOf(document), plan.candidateSource);
      const refusal = checkFrontmatterCandidate(plan, candidate, preview.frontmatter.result);
      if (refusal) {
        this.postEditError(preview, message, refusal.error);
        return;
      }
    }
    // @implements_req SwRS-MDOKFSTUDIO-FM-028
    if (plan.candidateSource === document.getText()) {
      // Nothing to write, so no change event and no render: the answer must say so.
      this.postEditSaved(preview, message, true);
      return;
    }
    return applyWrittenEdits(manager.host.documents, document, [plan.edit]).then((applied) => {
      if (applied) {
        manager.scroll.storePendingPin(preview, message, document.revision);
        this.postEditSaved(preview, message);
      } else {
        this.postEditError(preview, message, "VS Code could not apply the frontmatter edit.");
      }
    }, (error: unknown) => {
      this.postEditError(
        preview,
        message,
        error instanceof Error ? error.message : String(error),
      );
    });
  }
}
