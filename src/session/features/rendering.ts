/**
 * The rendering controller: what the page shows and how it gets there. It turns finished renders
 * into a new page document or an in-place content patch (T34), keeps the host's record of the page
 * (html, nonce, status), shows the pending overlay of a slow render (D-22), loads the full document
 * when a patched page does not acknowledge it, and answers the page's ready report. The page
 * document and the host's record of it are in its base class, `PageDocumentController`
 * (`pageDocument.ts`).
 */

import type { BuildQueueState, BuildRequestOptions } from "../../core/render/buildQueue";
import {
  DEFAULT_PREVIEW_CONFIGURATION,
  PREVIEW_STARTUP_SETTING_KEYS,
  previewBootSettings,
  PreviewConfiguration,
} from "../../core/configuration/previewConfiguration";
import { ignoredLinkRoots } from "../../core/frontmatter/fileLinks";
import type { HostDocument } from "../../host-api/documentStore";
import {
  diagnosticsFitPatch,
  planContentPatch,
  runtimeContextKey,
  type RuntimeContextSettings,
} from "../../core/preview/contentPatch";
import { planContentPatchDelta } from "../../core/preview/contentPatchDelta";
import { pageForPlan } from "../../core/preview/pageDescription";
import { describedPageOf, pageText, withPageStatus, withReusedNonce } from "../../core/preview/pageParts";
import {
  buildPreviewWebviewHtml,
  buildStatusWebviewHtml,
  formatStatusDiagnostic,
  PreviewStatus,
} from "../webview";
import type { PageMessageOf } from "../../core/protocol/pageToHost";
import { PreviewDiagnostic, RenderError, RenderResult, RenderStage } from "../../core/render/renderPipeline";
import { isBroadRestrictedRoot, type PolicyFiles } from "../../core/security/resource-policy";
import { needsRefresh } from "../../core/state/editLock";
import type { PreviewPanelState } from "../../core/state/previewState";
import type { PreviewRuntimeContext } from "../../core/protocol/bootContext";
import type { PageMessageRouter } from "../pageMessages";
import type { PreviewSession } from "../previewSession";
import { IGNORED_LINK_ROOT_CODE, ignoredLinkRootDiagnostics } from "../restrictedSettings";
import { isDocumentEligible, revisionOfStage } from "../sessionDocuments";
import { PENDING_OVERLAY_DELAY_MS, type ToolbarState } from "./pageLoadState";
import { PageDocumentController } from "./pageDocument";
import { fireAndForget } from "../../host-api/logger";

function diagnosticDetails(error: unknown): PreviewDiagnostic[] {
  return error instanceof RenderError ? error.diagnostics : [];
}

function runtimeContextSettings(context: PreviewRuntimeContext): RuntimeContextSettings {
  const settings: Record<string, unknown> = {
    documentId: context.documentId,
    activeSourceFile: context.activeSourceFile,
  };
  for (const key of PREVIEW_STARTUP_SETTING_KEYS) {
    settings[key] = context[key];
  }
  return settings as RuntimeContextSettings;
}

function sameResourceRoots(previous: readonly string[], next: readonly string[]): boolean {
  return previous.length === next.length && previous.every((root, index) => root === next[index]);
}

// @implements_req SwRS-MDOKFSTUDIO-TRUST-002
// @implements_req SwRS-MDOKFSTUDIO-TRUST-004
/**
 * The webview's local resource roots (before the extension bundle). A preview with restricted reads loads the
 * images of the document folder (`resourceRoot`, even a broad one) and of the workspace folder
 * (`workspaceFolder`, unless it is broad); a trusted one loads from its resource root.
 */
export async function previewLocalResourceRoots(
  files: Pick<PolicyFiles, "realpath" | "homeFolder" | "caseInsensitivePaths">,
  resourceRoot: string,
  restrictedReads: boolean,
  workspaceFolder?: string,
): Promise<string[]> {
  if (!restrictedReads) return [resourceRoot];
  const extra = workspaceFolder !== undefined && workspaceFolder !== resourceRoot
    && !await isBroadRestrictedRoot(files, workspaceFolder) ? [workspaceFolder] : [];
  return [resourceRoot, ...extra];
}

// @implements_req SwRS-MDOKFSTUDIO-TRUST-002
/**
 * The second root of the resource policy of a page: a preview with restricted reads also loads the images of
 * its workspace folder (Restricted Mode), a trusted one its workspace root.
 */
export function pagePolicyRoot(
  preview: Pick<PreviewSession, "restrictedReads" | "workspaceFolder" | "workspaceRoot">,
): string {
  return preview.restrictedReads ? preview.workspaceFolder?.path ?? preview.workspaceRoot : preview.workspaceRoot;
}

/** The message of a failure, or `fallback` when it carries none (an empty message counts as none). */
// @implements_req SwRS-MDOKFSTUDIO-PREVIEW-008
export function failureMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message !== "" ? error.message : fallback;
}

/** Renders, page documents, content patches, status and the pending overlay. */
export class RenderingController extends PageDocumentController {
  /** Registers the handlers of the page's ready report and of its reports on a content patch. */
  public register(router: PageMessageRouter): void {
    router.on("previewReady", (value, preview) => this.onReady(preview, value));
    // The two reports on a patch are taken by `handlePageState` before the gate (they concern the
    // page's own work, whatever the newest stage is): nothing is left to dispatch.
    router.on("previewContentPatchReceived", () => undefined);
    router.on("previewContentPatchFailed", () => undefined);
  }

  // @implements_req SwRS-MDOKFSTUDIO-WORK-028
  // @implements_req SwRS-MDOKFSTUDIO-FM-021
  /** The runtime context of a page that shows `stage` (read by the page at startup). */
  public runtimeContext(
    stage: RenderStage,
    state?: PreviewPanelState,
    configuration: PreviewConfiguration = DEFAULT_PREVIEW_CONFIGURATION,
    initialAnchor?: number,
    initialPin?: { line: number; viewportTop: number },
    toolbarState?: ToolbarState,
    carriedView?: PreviewRuntimeContext["carriedView"],
  ): PreviewRuntimeContext {
    const { host, choices } = this.manager;
    choices.refreshThreadAuthor(host.documents.idOf(stage.activeDocumentPath));
    const threadAuthor = choices.threadAuthor;
    const previewThemeMode = choices.previewThemeMode;
    return {
      documentId: stage.activeDocumentIdentity,
      revision: revisionOfStage(stage),
      requestId: stage.requestId,
      activeSourceFile: stage.activeDocumentPath,
      ...(threadAuthor !== "" ? { threadAuthor } : {}),
      ...(initialAnchor !== undefined ? { initialAnchor } : {}),
      ...(initialPin ? { initialPin } : {}),
      ...previewBootSettings(configuration),
      themeKind: host.theme.kind,
      // @implements_req SwRS-MDOKFSTUDIO-EDIT-143
      ...(host.capabilities.save ? { diagramFileEdit: true } : {}),
      ...(toolbarState ?? {}),
      ...(choices.dismissedWarningBanners.has(stage.activeDocumentIdentity)
        ? { dismissedWarningBanner: choices.dismissedWarningBanners.get(stage.activeDocumentIdentity) }
        : {}),
      ...(host.workspace.trusted ? {} : { warningsInProblems: false }),
      ...(previewThemeMode ? { previewThemeMode } : {}),
      initialViewPreferences: choices.viewPreferences,
      ...(carriedView ? { carriedView } : {}),
      ...(state && state.documentId === stage.activeDocumentIdentity
        ? {
          initialState: {
            sourceLine: state.sourceLine,
            scrollTop: state.scrollTop,
            focusedBlockId: state.focusedBlockId,
            selectedText: state.selectedText,
            openDisclosures: state.openDisclosures,
            descriptionsCollapsed: state.descriptionsCollapsed,
          },
        }
        : {}),
    };
  }


  // @implements_req SwRS-MDOKFSTUDIO-WORK-015
  // @implements_req SwRS-MDOKFSTUDIO-TRUST-005
  // @implements_req SwRS-MDOKFSTUDIO-TRUST-024
  /** Shows a finished render: a content patch when the loaded page allows it, else a new document. */
  public updatePreview(preview: PreviewSession, result: RenderResult): Promise<void> {
    // The file lookups of the page are asynchronous: the shows of one session run one after the
    // other, in the order they were asked, so a late one never overwrites a newer page.
    this.pending.set(preview, (this.pending.get(preview) ?? 0) + 1);
    const next = (this.updates.get(preview) ?? Promise.resolve()).then(async () => {
      try {
        await this.showPreview(preview, result);
      } finally {
        this.pending.set(preview, (this.pending.get(preview) ?? 1) - 1);
      }
    });
    const settled = next.catch(() => undefined);
    this.updates.set(preview, settled);
    fireAndForget(this.manager.host.logger, settled.then(() => this.runHeldRender(preview)), "runHeldRender");
    return next;
  }

  private readonly updates = new WeakMap<PreviewSession, Promise<void>>();
  private readonly pending = new WeakMap<PreviewSession, number>();
  /** The render an event asked for while the first page was on its way (the latest one). */
  private readonly held = new WeakMap<PreviewSession, { documentUri: string; render: () => void }>();

  /** Whether a show asked for the session has not finished yet. */
  public hasPendingShow(preview: PreviewSession): boolean {
    return (this.pending.get(preview) ?? 0) > 0;
  }

  /**
   * Settles when the shows asked so far for the session have finished (the page then holds the
   * rendered document). Never rejects; resolves at once when no show is pending (a disposed
   * session, a hidden panel, a result deferred for an open editor).
   */
  public pendingShow(preview: PreviewSession): Promise<void> {
    return this.updates.get(preview) ?? Promise.resolve();
  }

  private isShowable(preview: PreviewSession, result: RenderResult): boolean {
    return !preview.disposed
      && this.manager.has(preview)
      && preview.documentUri === result.stage.activeDocumentIdentity;
  }

  private async showPreview(preview: PreviewSession, result: RenderResult): Promise<void> {
    const { manager } = this;
    // Deliberately renders results that the buffer has already moved past: a newer build is
    // queued behind it, and dropping them here would freeze the preview while the user types.
    if (!this.isShowable(preview, result)) {
      result.stage.dispose();
      return;
    }
    const context = this.runtimeContext(
      result.stage,
      preview.state,
      preview.configuration,
      result.stage.activeDocumentIdentity === preview.documentUri ? manager.scroll.initialAnchorLine(preview) : undefined,
      manager.scroll.takePendingPin(preview, result.stage.activeDocumentIdentity, result.stage.activeDocumentRevision),
      {
        pairedTextEditor: manager.scroll.visibleEditorFor(preview) !== undefined,
        sourceStudioPair: manager.scroll.inSourceStudioPair(preview),
        initialPaletteMode: manager.choices.initialPaletteMode(),
        initialSideBySide: manager.incoming.sideBySideChoice(preview),
        commentsEnabled: true,
        ...manager.studio.bootFields(preview),
      },
      manager.view.carriedViewOf(preview.panel),
    );
    // @implements_req SwRS-MDOKFSTUDIO-TRUST-002
    // A preview with restricted reads loads images from its document folder and its workspace folder, never from
    // a broad workspace folder (the home folder, a file-system root).
    const localResourceRoots = await previewLocalResourceRoots(
      manager.host.files,
      preview.workspaceRoot,
      preview.restrictedReads,
      preview.workspaceFolder?.path,
    );
    const plantUmlRenderer = result.plantUmlEngine === "builtin" ? "builtin" : "host";
    // Every rendered page loads its runtime and stylesheet from the bundle (PERF-11), and the
    // diagram engines when it has diagrams: the bundle folder is always a resource root.
    const bundleRoot = preview.panel.bundleRoot;
    if (bundleRoot !== undefined) {
      localResourceRoots.push(bundleRoot);
    }
    // A host without `SchemaFiles`: its schema folder is loaded before the synchronous analysis.
    if (manager.schemaPreload && !preview.restrictedReads) {
      await manager.schemaPreload.prepare(result.stage.activeDocumentPath, preview.workspaceRoot);
    }
    // @implements_req SwRS-MDOKFSTUDIO-TRUST-020
    // The restricted settings a repository set, and the link roots it set outside every workspace folder.
    const ignoredRoots = await ignoredLinkRoots({
      files: manager.host.files,
      filePath: result.stage.activeDocumentPath,
      ...(preview.frontmatterConfiguration.bundleRoot ? { bundleRoot: preview.frontmatterConfiguration.bundleRoot } : {}),
      ...(preview.frontmatterConfiguration.projectRoot ? { projectRoot: preview.frontmatterConfiguration.projectRoot } : {}),
      bundleRootSource: preview.rootSources.bundleRoot,
      projectRootSource: preview.rootSources.projectRoot,
      workspaceRoots: preview.sessionRoots,
    });
    preview.settingsDiagnostics = [
      ...preview.settingsDiagnostics.filter((diagnostic) => diagnostic.code !== IGNORED_LINK_ROOT_CODE),
      ...ignoredLinkRootDiagnostics(ignoredRoots),
    ];
    const statusDiagnostics = [...result.diagnostics, ...preview.settingsDiagnostics];
    // The analysis of this text is made once, whoever asks first (PERF-14).
    const analysis = manager.frontmatter.analysisOf(
      preview,
      result.stage.activeDocumentIdentity,
      result.stage.activeDocumentRevision,
      result.stage.activeDocumentPath,
      result.stage.sourceText,
    );
    manager.frontmatter.setState(
      preview,
      analysis.result,
      result.stage.activeDocumentIdentity,
      result.stage.activeDocumentRevision,
      analysis.resolved,
    );
    // The live preview renders in-process and only references workspace files (the document
    // itself and assets like figures), so the workspace folder is the single localResourceRoot.
    const webview = await buildPreviewWebviewHtml(
      manager.host.files,
      result.htmlChunks ? undefined : result.html,
      result.stage.outputDirectory,
      preview.panel.assets,
      context,
      pagePolicyRoot(preview),
      preview.frontmatter.result
        ? {
          result: preview.frontmatter.result,
          tableEnabled: preview.frontmatterConfiguration.propertiesTable,
        }
        : undefined,
      preview.configuration.maxContentWidth,
      [],
      plantUmlRenderer,
      preview.restrictedReads,
      result.htmlChunks
        ? { chunks: result.htmlChunks, blankRunsHtml: result.blankRunsHtml ?? "" }
        : undefined,
    );
    if (!this.isShowable(preview, result)) {
      result.stage.dispose();
      return;
    }
    // @implements_req SwRS-MDOKFSTUDIO-DIAG-012
    // After the last wait (a document switch clears the bases) and before the page gets the content:
    // its first include request already names a base of this render.
    manager.plantUml.rememberRenderBases(preview, result.stage);
    // Read after the last wait: what the page shows now is what this render replaces.
    const previousStage = preview.stage;
    const previousWebview = preview.webview;
    const previousNonce = previousWebview.nonce;
    const previousRoots = preview.page.resourceRoots;
    this.setResourceRoots(preview, localResourceRoots);
    const status: PreviewStatus = preview.hadFailure ? "recovery" : "success";
    // The status is the first thing after the body's opening tag: a record in parts takes it in its
    // first part and builds no page text.
    const page = withPageStatus(webview, status, undefined, statusDiagnostics);
    // A page that is ready for the previous stage gets the new content in place when everything
    // else about it is unchanged; any other case loads the full document (T34).
    const nextContext = runtimeContextSettings(context);
    const statusLines = statusDiagnostics.map(formatStatusDiagnostic);
    const patchAllowed = preview.configuration.incrementalUpdates
      && previousStage !== undefined
      && this.pageHasStage(preview, previousStage)
      && previousStage.activeDocumentIdentity === result.stage.activeDocumentIdentity
      && previousStage.activeDocumentPath === result.stage.activeDocumentPath
      && previousNonce !== ""
      && preview.page.loadedContext !== undefined
      && runtimeContextKey(preview.page.loadedContext) === runtimeContextKey(nextContext)
      && sameResourceRoots(previousRoots, localResourceRoots)
      && diagnosticsFitPatch(statusLines);
    // The delta is planned first, from the parts and the chunks' summaries (CR-632): when it holds, the
    // page text is not read. The full plan runs only without a delta, and reads the two pages.
    const delta = patchAllowed ? planContentPatchDelta(previousWebview, page) : undefined;
    const contentPatch = delta
      ? { contentHtml: "" }
      : patchAllowed
        ? planContentPatch(pageForPlan(describedPageOf(previousWebview)), pageForPlan(describedPageOf(page)))
        : undefined;
    preview.stage = result.stage;
    preview.page.renderPredatesThreadChange = undefined;
    preview.dependencyWatch.sync();
    manager.diagnostics.publish(preview, result);
    preview.probe.renderedStages += 1;
    // The record describes the page the webview shows. A patched page keeps the nonce it was
    // loaded with, so the record carries that nonce instead of the one of this render.
    const recorded = contentPatch ? withReusedNonce(page, webview.nonce, previousNonce) : page;
    preview.webview = {
      ...recorded,
      ...(contentPatch ? { nonce: previousNonce } : {}),
      diagnostics: [...webview.diagnostics, ...result.diagnostics],
    };
    preview.status = status;
    preview.shownStatus = undefined;
    preview.hadFailure = false;
    // @implements_req SwRS-MDOKFSTUDIO-WORK-006
    preview.panel.title = manager.previewTitle(preview, result.stage.activeDocumentPath);
    if (contentPatch && previousStage) {
      // The page removes its pending overlay itself when it applies the patch.
      this.clearPendingOverlay(preview);
      this.postContentPatch(preview, previousStage, result.stage, {
        contentHtml: contentPatch.contentHtml,
        ...(delta ? { delta } : {}),
        status,
        diagnostics: statusLines,
        ...(context.initialAnchor !== undefined ? { initialAnchor: context.initialAnchor } : {}),
        ...(context.initialPin ? { initialPin: context.initialPin } : {}),
      });
      this.armContentPatchFallback(preview, result.stage);
    } else {
      this.assignWebviewHtml(preview, pageText(preview.webview));
      preview.page.loadedContext = nextContext;
    }
    manager.plantUml.scheduleDeferredWork(preview, result);
    manager.incoming.schedule(preview);
    manager.comments.schedule(preview);
  }

  /** True while `result` is the render the session shows (and `generation` its deferred work). */
  public isCurrentRender(
    preview: PreviewSession,
    result: RenderResult,
    generation?: number,
  ): boolean {
    return !preview.disposed
      && this.manager.has(preview)
      && preview.documentUri === result.stage.activeDocumentIdentity
      && preview.stage === result.stage
      && (generation === undefined || preview.page.enrichmentGeneration === generation);
  }

  private armPendingOverlay(preview: PreviewSession): void {
    if (preview.overlay.timer !== undefined || preview.overlay.visible) {
      return;
    }
    const stage = preview.stage;
    preview.overlay.timer = setTimeout(() => {
      preview.overlay.timer = undefined;
      const phase = preview.queue.getState().phase;
      if (
        preview.disposed
        || preview.status !== "pending"
        || preview.stage !== stage
        || (phase !== "debouncing" && phase !== "building")
      ) {
        return;
      }
      if (!stage || !this.pageHasStage(preview, stage)) {
        // The page is still loading and cannot show it; post it with the next ready report.
        preview.overlay.due = true;
        return;
      }
      this.showPendingOverlay(preview);
    }, PENDING_OVERLAY_DELAY_MS);
  }

  private showPendingOverlay(preview: PreviewSession): void {
    preview.overlay.due = false;
    preview.overlay.visible = true;
    preview.probe.pendingOverlayShown += 1;
    this.postPendingOverlay(preview, true);
  }

  /** Follows the render queue of a session: pending status, finished render, failure. */
  public handleQueueState(
    preview: PreviewSession,
    state: BuildQueueState<RenderResult, HostDocument>,
  ): void {
    const { manager } = this;
    if (preview.disposed || !manager.has(preview) || !state.request) {
      return;
    }
    if (state.request.document.id !== preview.documentUri) {
      return;
    }
    if (state.phase === "debouncing" || state.phase === "building") {
      const pendingMessage = state.phase === "building"
        ? "Rendering the active buffer."
        : "Waiting for the latest edit.";
      if (preview.stage) {
        // A rendered page exists: leave it untouched (no reload, nothing moves). A floating overlay
        // appears only when the render stays pending (D-22).
        if (preview.status !== "pending") {
          preview.shownStatus = preview.status;
        }
        preview.status = "pending";
        preview.overlay.message = pendingMessage;
        this.armPendingOverlay(preview);
        return;
      }
      if (preview.status === "pending") {
        // The webview already shows a pending status page (from session creation or an earlier
        // phase of this first build): avoid replacing `webview.html` repeatedly before the first
        // render finishes.
        return;
      }
      this.setStatus(preview, "pending", pendingMessage);
      return;
    }
    if (state.phase === "ready" && state.result) {
      this.endPendingOverlay(preview);
      const result = state.result;
      if (preview.edits.lock.shouldDeferResult() && !preview.edits.forceNextResult) {
        // The page has an inline editor open: the render reaches the page when it closes, so the
        // editor keeps its text, caret and selection (STAB-03). A newer outcome replaces this one.
        manager.edits.deferPageWork(preview, "render-result", () => {
          if (preview.stage && result.stage.requestId < preview.stage.requestId) {
            result.stage.dispose(); // a newer render reached the page in the meantime
            return;
          }
          fireAndForget(manager.host.logger, this.updatePreview(preview, result), "Showing a deferred render");
        }, () => result.stage.dispose());
        return;
      }
      // An explicit refresh replaces the page as before, open editor included; an older deferred
      // result must not come back over it.
      preview.edits.forceNextResult = false;
      preview.edits.lock.drop("render-result");
      // The files this render read are watched from now on, before the page shows it.
      preview.dependencyWatch.sync();
      fireAndForget(manager.host.logger, this.updatePreview(preview, result), "Showing a render");
      return;
    }
    if (state.phase !== "failed") {
      return;
    }
    // Once the queue has moved on: a newer request may bring the first page.
    fireAndForget(manager.host.logger, Promise.resolve().then(() => this.runHeldRender(preview)), "runHeldRender");
    this.endPendingOverlay(preview);
    if (preview.edits.lock.shouldDeferResult() && !preview.edits.forceNextResult) {
      // A failed render replaces the page with its status document: it waits for the editor too.
      const error = state.error;
      manager.edits.deferPageWork(preview, "render-result", () => this.showRenderFailure(preview, error));
      return;
    }
    preview.edits.forceNextResult = false;
    preview.edits.lock.drop("render-result");
    this.showRenderFailure(preview, state.error);
  }

  // @implements_req SwRS-MDOKFSTUDIO-PREVIEW-008
  private showRenderFailure(preview: PreviewSession, error: unknown): void {
    if (preview.disposed || !this.manager.has(preview)) {
      return;
    }
    const diagnostics = diagnosticDetails(error);
    preview.hadFailure = true;
    if (preview.stage?.activeDocumentIdentity === preview.documentUri) {
      this.setStatus(
        preview,
        "stale",
        failureMessage(error, "The latest render failed."),
        diagnostics,
      );
      // @implements_req SwRS-MDOKFSTUDIO-REVIEW-008
      // The threads that waited for this render are told on the page that stays.
      this.manager.comments.schedule(preview);
      return;
    }
    this.setStatus(
      preview,
      "error",
      failureMessage(error, "The render failed."),
      diagnostics,
    );
  }

  // @implements_req SwRS-MDOKFSTUDIO-WORK-014
  /** Replaces the page with the missing-source status and stops rendering. */
  public setMissingSource(
    preview: PreviewSession,
    message = "The active Markdown source is unavailable.",
  ): void {
    if (preview.disposed) {
      return;
    }
    preview.queue.cancel();
    preview.queue.clearLastGood();
    this.held.delete(preview);
    // A render that waited for an open editor must not bring the page back over this status.
    preview.edits.lock.drop("render-result");
    preview.stage = undefined;
    preview.state = undefined;
    preview.status = "missing-source";
    preview.shownStatus = undefined;
    this.setResourceRoots(preview, []);
    preview.webview = {
      html: buildStatusWebviewHtml("missing-source", preview.panel.cspSource, message, [], preview.panel.assets.inlineBundles),
      diagnostics: [],
      nonce: "",
    };
    this.assignWebviewHtml(preview, pageText(preview.webview));
  }

  /** Renders `document` again (after the debounce, or at once with `immediate`), or shows the missing source. */
  public refreshPreviewDocument(
    preview: PreviewSession,
    document: HostDocument,
    options: BuildRequestOptions = {},
  ): Promise<unknown> {
    if (!isDocumentEligible(document) || !this.manager.sourceAvailable(preview)) {
      this.setMissingSource(preview);
      return Promise.resolve({ status: "canceled" });
    }
    preview.document = document;
    if (this.deferWhileHidden(preview)) {
      return Promise.resolve({ status: "canceled" });
    }
    return preview.queue.refresh(document, options);
  }

  // @implements_req SwRS-MDOKFSTUDIO-WORK-010
  /**
   * A hidden panel renders nothing: the session is marked dirty and the render runs when the panel
   * is shown (see {@link renderIfDirty}). True when the render was deferred.
   */
  public deferWhileHidden(preview: PreviewSession): boolean {
    if (preview.panel.visible) {
      preview.renderDirty = false;
      return false;
    }
    preview.renderDirty = true;
    return true;
  }

  // @implements_req SwRS-MDOKFSTUDIO-WORK-010
  /** The panel was shown: renders the document now when a render was skipped while it was hidden. */
  public renderIfDirty(preview: PreviewSession): void {
    if (!preview.renderDirty || preview.disposed || !preview.document) {
      return;
    }
    preview.renderDirty = false;
    fireAndForget(this.manager.host.logger, this.refreshPreviewDocument(preview, preview.document), "refreshPreviewDocument");
  }

  // @implements_req SwRS-MDOKFSTUDIO-WORK-011
  // @implements_req SwRS-MDOKFSTUDIO-PREVIEW-027
  /**
   * Runs `render`, asked by an event that does not change the document, unless the first page of the
   * shown revision is on its way (its render queued, building, or being shown): a second full page
   * assigned while the first loads can stay hidden in the webview of VS Code (CR-768). `render` is
   * then held, and runs if no page comes: the build or the show failed, or the show was dropped.
   */
  public renderUnlessFirstPageComes(session: PreviewSession, render: () => void): void {
    if (session.stage || !this.isRenderOnItsWay(session)) {
      render();
      return;
    }
    const { request } = session.queue.getState();
    if (request?.document.id !== session.documentUri || request.documentVersion !== session.document?.revision) {
      render();
      return;
    }
    this.held.set(session, { documentUri: session.documentUri, render });
  }

  /** Whether a render is queued, building, or being shown. */
  private isRenderOnItsWay(session: PreviewSession): boolean {
    const { phase } = session.queue.getState();
    return phase === "debouncing" || phase === "building" || (phase === "ready" && this.hasPendingShow(session));
  }

  /** Runs the held render, once, when no page came and none is on its way. */
  private runHeldRender(session: PreviewSession): void {
    const held = this.held.get(session);
    if (!held || this.isRenderOnItsWay(session)) return;
    this.held.delete(session);
    // After a document switch, the switch renders the new document itself.
    if (!session.disposed && !session.stage && session.documentUri === held.documentUri) held.render();
  }

  /** Renders the shown document again when the page needs it (a dependency change always does). */
  public refreshOpenDocument(preview: PreviewSession, isDependencyChange = false): void {
    const shown = preview.status === "pending" ? preview.shownStatus : preview.status;
    if (!preview.disposed && preview.document && this.manager.sourceAvailable(preview)
      && needsRefresh({
        isDependencyChange,
        shownStatus: shown,
        documentVersion: preview.document.revision,
        stageVersion: preview.stage?.activeDocumentRevision,
      })) {
      fireAndForget(this.manager.host.logger, this.refreshPreviewDocument(preview, preview.document), "refreshPreviewDocument");
    }
  }

  /** The page reports ready: it listens, and gets the live state it may have missed while loading. */
  private onReady(preview: PreviewSession, value: PageMessageOf<"previewReady">): void {
    const { manager } = this;
    manager.view.recordPreviewState(preview, value);
    preview.page.readyRequestId = value.requestId;
    // The newest stage is shown: the page is no longer inside a patch and no wait is left.
    this.endContentPatchWaits(preview);
    manager.frontmatter.repostPatchedTable(preview, value.requestId);
    if (preview.edits.active) {
      // A page of another render, or one that reports no open editor, has no inline editor: the
      // lock would block every later edit (STAB-02).
      // A detached save has no editor on the page (`blockEditOpen: false` is what it reports): it
      // ends with its own answer, and only a replaced page or a document switch releases it (CR 475).
      const outcome = preview.edits.active.detached === true
        ? { released: false, flush: [] }
        : preview.edits.lock.onPreviewReady(value.requestId, value.blockEditOpen);
      if (outcome.released) {
        manager.edits.releaseActiveBlockEdit(preview, false, outcome.flush);
      }
    } else if (preview.edits.lock.pageEditorOpen && value.blockEditOpen === false) {
      // The page reports no open editor: the work that waited for one runs now.
      manager.edits.closePageEditor(preview);
    }
    if (preview.status === "pending" && preview.shownStatus !== undefined && !preview.overlay.visible) {
      if (preview.overlay.due) {
        this.showPendingOverlay(preview);
      } else {
        // A deferred update replaced the page while a render was pending: wait again.
        this.armPendingOverlay(preview);
      }
    }
    // The webview already applied the anchor passed at render time; only refresh the
    // selection marker so a re-render never triggers a second scroll.
    manager.scroll.markEditorSelectionInPreview(preview);
    // A Studio tab opened at a line: reveal and mark it (after the restored reading place).
    manager.scroll.postPendingRevealLine(preview);
    // The page starts with both buttons disabled: tell it what the history of this panel allows.
    manager.history.postHistoryState(preview);
    // A mode change that came after the html was built may not have reached the page.
    manager.studio.syncAfterReady(preview);
    // A pairing or theme change announced before the page listened did not reach it.
    manager.scroll.postPageLiveState(preview, value);
    manager.view.postShowComments(preview);
    // The text of the shown render, for the raw copy of a selection (a patched page reports ready too).
    manager.view.postSourceText(preview, value.requestId);
    // A freshly loaded page has no marks and assumes the marks are enabled; a patched page keeps
    // what it shows.
    if (preview.page.patchedRequestId === undefined) {
      preview.incoming.marksShown = false;
      preview.incoming.enabledPosted = true;
      preview.comments.shown = false;
    }
    preview.comments.posted = undefined;
    manager.incoming.schedule(preview, 0);
    manager.comments.schedule(preview, 0);
  }
}
