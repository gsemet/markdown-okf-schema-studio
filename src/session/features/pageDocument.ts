/**
 * The page document of a session, the base of the rendering controller (`rendering.ts`): the only
 * place that assigns the page document, the host's record of the page (html, nonce, status,
 * resource roots), the status and pending documents, the pending overlay messages, and the content
 * patch with its full-load fallback (T34).
 */

import { reusePageNonce } from "../../core/preview/contentPatch";
import type { PageDescription } from "../../core/preview/pageDescription";
import { describedPageOf, pageText, withPageText, withReusedNonce } from "../../core/preview/pageParts";
import { setPageStatus } from "../../core/preview/previewStatus";
import { updatedRangesForPatch } from "../../core/preview/updatedRanges";
import {
  buildStatusWebviewHtml,
  PREVIEW_STATUS_LABELS,
  type PreviewStatus,
  type PreviewWebviewResult,
} from "../webview";
import type { ContentPatchDelta } from "../../core/protocol/hostToPage";
import type { PreviewDiagnostic, RenderStage } from "../../core/render/renderPipeline";
import { createNonce } from "../../core/security/csp";
import type { PreviewManager } from "../previewManager";
import type { PreviewSession } from "../previewSession";
import { revisionOfStage } from "../sessionDocuments";
import { CONTENT_PATCH_ACK_TIMEOUT_MS, CONTENT_PATCH_APPLY_TIMEOUT_MS, MAX_PATCH_TIMINGS } from "./pageLoadState";
import { fireAndForget } from "../../host-api/logger";

/** The page document of a session and the host's record of it. */
export class PageDocumentController {
  public constructor(protected readonly manager: PreviewManager) {}

  /** Turns scripts on and sets the folders the page may load from; remembered for the patch check. */
  public setResourceRoots(preview: PreviewSession, roots: readonly string[]): void {
    preview.page.resourceRoots = roots;
    preview.panel.setResourceRoots(roots);
  }

  public clearPendingOverlay(preview: PreviewSession): void {
    if (preview.overlay.timer !== undefined) {
      clearTimeout(preview.overlay.timer);
      preview.overlay.timer = undefined;
    }
    preview.overlay.due = false;
    preview.overlay.visible = false;
  }

  // @implements_req SwRS-MDOKFSTUDIO-WORK-012
  /**
   * The only place that assigns a session's page document; a new document must report ready again
   * and the overlay of the replaced document is gone with it.
   */
  public assignWebviewHtml(target: PreviewSession, html: string): void {
    // @implements_req SwRS-MDOKFSTUDIO-REVIEW-076
    // The record's content predates a thread-only change the page took in place: loading it would
    // show the page without that change. The current text is rendered first; the render replaces
    // the record, and a second attempt (a failed render shows its status) loads what the record holds.
    if (target.webview.outdated && target.panel.html !== html && this.renderOutdatedRecord(target)) return;
    // The host ignores an assignment of the identical string, so no new document is loaded and no
    // new ready report will come; only a changed string replaces the document (and is counted).
    const changed = target.panel.html !== html;
    // Work that waited for the edit runs once the page is assigned, so it sees the new document.
    let queuedAfterAssign: Array<() => void> | undefined;
    if (changed) {
      target.probe.htmlAssignments += 1;
      target.page.readyRequestId = undefined;
      target.page.assignedRequestId = target.stage?.requestId;
      target.page.recordKeepsLoadedNonce = false;
      target.page.patchedRequestId = undefined;
      target.page.receivedRequestId = undefined;
      target.page.insidePatchRequestId = undefined;
      target.page.chainReadyRequestId = undefined;
      // A full page replacement always destroys the inline editor, whatever the stage.
      if (target.edits.active) {
        target.edits.active = undefined;
        queuedAfterAssign = target.edits.lock.release();
      } else if (target.edits.lock.pageEditorOpen) {
        queuedAfterAssign = target.edits.lock.closePageEditor();
      }
      target.edits.watchedPageEditorId = undefined;
      // A new document supersedes a patch that was waiting for its acknowledgement.
      this.clearContentPatchTimer(target);
      target.page.propertiesTableAwaited = undefined;
      target.page.patchedPropertiesTable = undefined;
      // The replaced document takes its overlay with it; the new one is not pending until told so.
      this.clearPendingOverlay(target);
    }
    target.panel.html = html;
    if (queuedAfterAssign && !target.disposed) {
      queuedAfterAssign.forEach((work) => work());
    }
  }

  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-076
  /**
   * Renders the current text because the record of the page is outdated (see `PreviewWebviewResult`):
   * once per record. Returns true when that render was requested now; the caller then loads nothing.
   */
  public renderOutdatedRecord(preview: PreviewSession): boolean {
    const outdated = preview.webview.outdated;
    const document = preview.document;
    if (!outdated || outdated.asked || preview.disposed || !document) return false;
    outdated.asked = true;
    fireAndForget(this.manager.host.logger,
      this.manager.rendering.refreshPreviewDocument(preview, document, { immediate: true }), "refreshPreviewDocument");
    return true;
  }

  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-076
  /**
   * A ready report from a page that loaded an older document than the stage shows (the webview was
   * created anew and VS Code kept the html of the last assignment, which predates a thread-only change
   * the page took in place): it reports an older revision under the stage's request. When the record
   * is outdated the current text is rendered and loaded as a new document; when the record follows the
   * change (see `recordAfterThreadChange`) it is loaded as it is, under a fresh nonce, with no render.
   */
  public noteOutdatedReload(
    preview: PreviewSession,
    report: { documentId: string; revision: number; requestId: number },
  ): boolean {
    const stage = preview.stage;
    if (!stage || report.documentId !== stage.activeDocumentIdentity
      || report.requestId !== stage.requestId || report.revision === revisionOfStage(stage)) return false;
    preview.page.readyRequestId = undefined;
    preview.page.patchedRequestId = undefined;
    if (preview.webview.outdated) {
      this.renderOutdatedRecord(preview);
      return true;
    }
    // The nonce of the record is the one the old document had: the new document gets its own.
    preview.page.recordKeepsLoadedNonce = true;
    this.freshNonceRecord(preview);
    this.assignWebviewHtml(preview, pageText(preview.webview));
    return true;
  }

  protected postPendingOverlay(preview: PreviewSession, visible: boolean): void {
    const stage = preview.stage;
    if (!stage || preview.disposed) {
      return;
    }
    fireAndForget(this.manager.host.logger, preview.postToPage({
      type: "previewPendingOverlay",
      documentId: stage.activeDocumentIdentity,
      revision: revisionOfStage(stage),
      requestId: stage.requestId,
      visible,
      label: PREVIEW_STATUS_LABELS.pending,
      message: preview.overlay.message,
    }), "postToPage");
  }

  /** A render finished or failed: stop the timer and hide an overlay that stays in the loaded page. */
  protected endPendingOverlay(preview: PreviewSession): void {
    const wasVisible = preview.overlay.visible;
    this.clearPendingOverlay(preview);
    if (wasVisible) {
      this.postPendingOverlay(preview, false);
    }
  }

  /**
   * Replaces the page document with `html` (a status or a reload of the record). `description` is
   * the description of `html` when the caller has one (see `pageDescription.ts`).
   */
  public setPanelHtml(
    preview: PreviewSession,
    html: string,
    diagnostics: PreviewWebviewResult["diagnostics"] = preview.webview.diagnostics,
    description?: PageDescription,
  ): void {
    if (preview.disposed) {
      return;
    }
    // A document loaded from a record that went through a patch gets a nonce of its own.
    const previousNonce = preview.webview.nonce;
    const freshNonce = this.freshNonceRecord(preview);
    const recorded = freshNonce === undefined
      ? { html, description }
      : reusePageNonce({ html, description }, previousNonce, freshNonce);
    preview.webview = { ...withPageText(preview.webview, recorded), diagnostics };
    this.assignWebviewHtml(preview, recorded.html);
  }

  // @implements_req SwRS-MDOKFSTUDIO-TRUST-007
  /**
   * A patch keeps the nonce of the loaded document, and the record of the page carries it. A new
   * document must not reuse a nonce that an earlier document already had: before the record is loaded
   * as a new document, its nonce is replaced by a fresh one (same generator as a render). Returns the
   * fresh nonce, or undefined when the record has its own nonce already.
   */
  public freshNonceRecord(preview: PreviewSession): string | undefined {
    if (!preview.page.recordKeepsLoadedNonce || preview.webview.nonce === "") {
      return undefined;
    }
    const nonce = createNonce();
    preview.webview = { ...withReusedNonce(preview.webview, preview.webview.nonce, nonce), nonce };
    preview.page.recordKeepsLoadedNonce = false;
    return nonce;
  }

  /** Shows `status` (with its message and diagnostics) in the page's status area. */
  public setStatus(
    preview: PreviewSession,
    status: PreviewStatus,
    message?: string,
    diagnostics: Readonly<PreviewDiagnostic[]> = [],
  ): void {
    if (preview.disposed) {
      return;
    }
    preview.status = status;
    preview.shownStatus = undefined;
    const securityDiagnostics = preview.webview.diagnostics.filter(
      (diagnostic) => !("file" in diagnostic),
    );
    const page = setPageStatus(describedPageOf(preview.webview), status, message, diagnostics);
    this.setPanelHtml(preview, page.html, [...securityDiagnostics, ...diagnostics], page.description);
  }

  // @implements_req SwRS-MDOKFSTUDIO-TRUST-004
  /** Shows the pending status; `clearContent` replaces the page with a status document. */
  public showPending(
    preview: PreviewSession,
    clearContent: boolean,
    message = "Rendering the active Markdown buffer.",
  ): void {
    if (clearContent) {
      preview.stage = undefined;
      preview.state = undefined;
      preview.webview = {
        html: buildStatusWebviewHtml("pending", preview.panel.cspSource, message, [], preview.panel.assets.inlineBundles),
        diagnostics: [],
        nonce: "",
      };
      this.setResourceRoots(preview, []);
      preview.shownStatus = undefined;
      this.assignWebviewHtml(preview, pageText(preview.webview));
      preview.status = "pending";
      return;
    }
    this.setStatus(preview, "pending", message);
  }

  // @implements_req SwRS-MDOKFSTUDIO-WORK-016
  /**
   * True when the loaded page shows `stage`, or will once it has handled the messages already sent
   * (a chain of content patches whose acknowledgements are still on their way).
   */
  public pageHasStage(preview: PreviewSession, stage: RenderStage): boolean {
    return preview.page.readyRequestId === stage.requestId || preview.page.patchedRequestId === stage.requestId;
  }

  public clearContentPatchTimer(preview: PreviewSession): void {
    if (preview.page.contentPatchTimer !== undefined) {
      clearTimeout(preview.page.contentPatchTimer);
      preview.page.contentPatchTimer = undefined;
    }
  }

  /**
   * Settles the change kept pending by `noteOutsideChange`: a keystroke seen since the change
   * means the writer typed it; none means another tool made it.
   */
  private settlePendingOutsideChange(preview: PreviewSession): void {
    const pending = preview.page.pendingOutsideChange;
    if (!pending) return;
    preview.page.pendingOutsideChange = undefined;
    const lastKeystroke = this.manager.host.editors.lastKeystrokeAt?.();
    if (lastKeystroke !== undefined && lastKeystroke >= pending.at) return;
    preview.page.outsideChangeVersion = Math.max(preview.page.outsideChangeVersion ?? 0, pending.version);
  }

  // @implements_req SwRS-MDOKFSTUDIO-WORK-017
  /**
   * Sends the new content of the page to the loaded webview (T34). The message is addressed to the
   * identifiers the page currently has; `next` carries the ones it moves to. The caller has already
   * checked that the page is ready and that its shell is unchanged, and has updated the record of the
   * page (`preview.webview`); the webview document itself is not assigned.
   */
  public postContentPatch(
    preview: PreviewSession,
    previous: RenderStage,
    next: RenderStage,
    patch: {
      contentHtml: string;
      delta?: ContentPatchDelta;
      status: PreviewStatus;
      diagnostics: readonly { severity: string; text: string }[];
      initialAnchor?: number;
      initialPin?: { line: number; viewportTop: number };
    },
  ): void {
    preview.probe.contentPatches += 1;
    preview.probe.patchTimings = [...preview.probe.patchTimings.slice(1 - MAX_PATCH_TIMINGS), {
      requestId: next.requestId,
      postedAt: performance.now(),
    }];
    // The patch carries the page's whole content, the latest properties table included.
    preview.page.propertiesTableAwaited = undefined;
    preview.page.patchedPropertiesTable = undefined;
    preview.page.recordKeepsLoadedNonce = true;
    preview.page.patchedRequestId = next.requestId;
    this.settlePendingOutsideChange(preview);
    const updatedRanges = updatedRangesForPatch(
      { sourceText: previous.sourceText, version: previous.activeDocumentRevision },
      { sourceText: next.sourceText, version: next.activeDocumentRevision },
      preview.page.outsideChangeVersion,
    );
    preview.probe.updateGlowPatches = [...preview.probe.updateGlowPatches.slice(-9), {
      fromVersion: previous.activeDocumentRevision,
      toVersion: next.activeDocumentRevision,
      ranges: updatedRanges.map((range) => ({ start: range.start, end: range.end })),
    }];
    fireAndForget(this.manager.host.logger, preview.postToPage({
      type: "previewContentPatch",
      // The runtime matches this against its own document identity; the page can only be patched
      // when the previous and the next stage show the same document, so previous is also the target.
      documentId: previous.activeDocumentIdentity,
      revision: revisionOfStage(previous),
      requestId: previous.requestId,
      next: {
        revision: revisionOfStage(next),
        requestId: next.requestId,
        ...(patch.initialAnchor !== undefined ? { initialAnchor: patch.initialAnchor } : {}),
        ...(patch.initialPin ? { initialPin: patch.initialPin } : {}),
      },
      contentHtml: patch.contentHtml,
      ...(patch.delta ? { delta: patch.delta } : {}),
      status: patch.status,
      label: PREVIEW_STATUS_LABELS[patch.status],
      diagnostics: patch.diagnostics,
      ...(updatedRanges.length > 0 ? { updatedRanges } : {}),
    }), "postToPage");
  }

  // @implements_req SwRS-MDOKFSTUDIO-WORK-016
  /** True when `requestId` names a patch of the current chain: posted, not yet ended by a ready report. */
  private isChainPatch(preview: PreviewSession, requestId: number): boolean {
    const { page } = preview;
    return page.patchedRequestId !== undefined
      && requestId <= page.patchedRequestId
      && (page.readyRequestId === undefined || requestId > page.readyRequestId)
      && (page.chainReadyRequestId === undefined || requestId > page.chainReadyRequestId)
      && preview.probe.patchTimings.some((entry) => entry.requestId === requestId);
  }

  // @implements_req SwRS-MDOKFSTUDIO-WORK-016
  /**
   * Records the page's receipt of a content patch (it starts the 30 s apply guard and ends the 2 s
   * delivery wait), and the host times of the receipt and of the ready report of a patch (the probe).
   * Reports that name another document or no patch of the chain change nothing.
   */
  public noteContentPatchReport(
    preview: PreviewSession,
    report: { type: "previewReady" | "previewContentPatchReceived"; documentId: string; requestId: number },
  ): void {
    if (preview.disposed || report.documentId !== preview.stage?.activeDocumentIdentity) return;
    const timing = preview.probe.patchTimings.find((entry) => entry.requestId === report.requestId);
    if (report.type === "previewContentPatchReceived") {
      if (!this.isChainPatch(preview, report.requestId)) return;
      const { page } = preview;
      if (page.insidePatchRequestId !== undefined && report.requestId < page.insidePatchRequestId) return;
      page.receivedRequestId = report.requestId;
      page.insidePatchRequestId = report.requestId;
      if (timing && timing.receivedAt === undefined) timing.receivedAt = performance.now();
      this.armContentPatchApplyGuard(preview, report.documentId);
    } else if (timing && timing.readyAt === undefined) {
      timing.readyAt = performance.now();
    }
  }

  // @implements_req SwRS-MDOKFSTUDIO-WORK-016
  /**
   * The page reported ready for an earlier patch of a chain: it is alive and works through the rest.
   * That patch ends and its apply guard stops; when the page is not inside a later patch, the 2 s
   * delivery wait for the newest patch starts from this report. Returns true when it was such a report.
   */
  public noteEarlierPatchReady(preview: PreviewSession, report: { documentId: string; requestId: number }): boolean {
    const { stage, page } = preview;
    if (preview.disposed || !stage || report.documentId !== stage.activeDocumentIdentity
      || report.requestId >= stage.requestId || !this.isChainPatch(preview, report.requestId)) {
      return false;
    }
    page.chainReadyRequestId = report.requestId;
    if (page.insidePatchRequestId !== undefined && page.insidePatchRequestId > report.requestId) {
      return true; // the page is already inside a later patch: its guard keeps running
    }
    page.insidePatchRequestId = undefined;
    this.armContentPatchFallback(preview, stage);
    return true;
  }

  // @implements_req SwRS-MDOKFSTUDIO-WORK-016
  /** The page failed while applying a patch of the chain: its state is unknown, load the full document at once. */
  public noteContentPatchFailed(preview: PreviewSession, report: { documentId: string; requestId: number }): void {
    if (preview.disposed || report.documentId !== preview.stage?.activeDocumentIdentity
      || !this.isChainPatch(preview, report.requestId)) {
      return;
    }
    this.reloadFullDocument(preview);
  }

  /** The newest stage reported ready (or a new document loads): no wait is left. */
  public endContentPatchWaits(preview: PreviewSession): void {
    this.clearContentPatchTimer(preview);
    preview.page.insidePatchRequestId = undefined;
    preview.page.chainReadyRequestId = undefined;
  }

  /** Loads the full document of the record again, with a fresh nonce; every wait ends. */
  private reloadFullDocument(preview: PreviewSession): void {
    this.endContentPatchWaits(preview);
    this.freshNonceRecord(preview);
    this.assignWebviewHtml(preview, pageText(preview.webview));
  }

  /** The apply guard: 30 s from a receipt; the page is inside an acknowledged patch. */
  private armContentPatchApplyGuard(preview: PreviewSession, documentId: string): void {
    this.clearContentPatchTimer(preview);
    preview.page.contentPatchTimer = setTimeout(() => {
      preview.page.contentPatchTimer = undefined;
      const { stage } = preview;
      if (preview.disposed || !stage || stage.activeDocumentIdentity !== documentId
        || preview.page.insidePatchRequestId === undefined || preview.page.readyRequestId === stage.requestId) {
        return;
      }
      this.reloadFullDocument(preview);
    }, CONTENT_PATCH_APPLY_TIMEOUT_MS);
  }

  /**
   * The delivery wait: loads the full document when the newest patch is not acknowledged within 2 s.
   * It never runs while the page is inside an acknowledged patch (its apply guard runs instead).
   */
  public armContentPatchFallback(preview: PreviewSession, stage: RenderStage): void {
    if (preview.page.insidePatchRequestId !== undefined) return;
    this.clearContentPatchTimer(preview);
    preview.page.contentPatchTimer = setTimeout(() => {
      preview.page.contentPatchTimer = undefined;
      if (preview.disposed || preview.stage !== stage || preview.page.readyRequestId === stage.requestId
        || preview.page.insidePatchRequestId !== undefined) {
        return;
      }
      this.reloadFullDocument(preview);
    }, CONTENT_PATCH_ACK_TIMEOUT_MS);
  }
}
