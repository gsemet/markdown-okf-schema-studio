/**
 * The thread-only changes of a shown page (CR 602). A comment action (a reply, a resolve or reopen, a
 * delete) that only rewrites the thread block and its markers does not render the document again: the
 * session tells the page what moved, the page applies it in place and confirms. Anything else, and any
 * doubt, renders as before: the edit of a comment action reaches {@link ThreadChangeController.tryApply}
 * through the change event of the document, and a `false` there is the whole of today's path.
 */

import { shiftDiagnosticLines } from "../../core/comments/threadChangeDiagnostics";
import type { MovedStatusDiagnostic } from "../../core/comments/threadChangeUpdate";
import { diagnosticsFitPatch } from "../../core/preview/contentPatch";
import { withPageStatus } from "../../core/preview/pageParts";
import { recordAfterThreadChange } from "../../core/preview/recordAfterThreadChange";
import { formatStatusDiagnostic } from "../../core/preview/previewStatus";
import type { PostedCommentThread } from "../../core/protocol/hostToPage";
import type { PageMessageOf } from "../../core/protocol/pageToHost";
import type { PreviewDiagnostic, RenderStage } from "../../core/render/renderPipeline";
import type { HostDocument } from "../../host-api/documentStore";
import { fireAndForget } from "../../host-api/logger";
import type { PageMessageRouter } from "../pageMessages";
import type { PreviewManager } from "../previewManager";
import type { PreviewSession } from "../previewSession";
import { revisionOfStage } from "../sessionDocuments";
import type { PreviewWebviewResult } from "../webview";
import type { ThreadChangeClaim } from "./documentComments";
import { CONTENT_PATCH_APPLY_TIMEOUT_MS } from "./pageLoadState";

/** One update on its way to a page: from the decision to the page's answer. */
interface PendingUpdate {
  readonly stage: RenderStage;
  readonly claim: ThreadChangeClaim;
  readonly newRevision: number;
  /** The text and revision the stage had; set once the stage holds the new ones. */
  previous?: { sourceText: string; revision: number; diagnostics: PreviewDiagnostic[] };
  /** Whether the diagnostics moved with the text: the Problems panel follows once the page applied it. */
  moved?: boolean;
  timer?: ReturnType<typeof setTimeout>;
}

/**
 * The diagnostics of the stage as a render of the new text gives them, or `undefined` when one stands
 * in the lines the action writes (a render then). One that names no line, or a line the action does
 * not write, is the same diagnostic at the line its text now stands on: the line map of the update
 * (`mapLine`) moves it like any other line, in the status region, the Problems panel and the stage.
 * The files the render read (`stage.dependencies`) are paths, not lines: an included file's nodes carry
 * the lines of their `{include}` directive, which the line map moves like any other, and a thread
 * block never changes what a file includes.
 */
export function shiftedDiagnostics(
  stage: Pick<RenderStage, "diagnostics">,
  claim: Pick<ThreadChangeClaim, "update" | "written">,
): PreviewDiagnostic[] | undefined {
  return shiftDiagnosticLines(stage.diagnostics, claim.update.lineMap, claim.written);
}

/** Whether the diagnostics of the stage are the ones a render of the new text gives, once their lines moved. */
export function diagnosticsStay(stage: Pick<RenderStage, "diagnostics">, claim: Pick<ThreadChangeClaim, "update" | "written">): boolean {
  const shifted = shiftedDiagnostics(stage, claim);
  return shifted !== undefined && diagnosticsFitPatch(shifted.map(formatStatusDiagnostic));
}

/** The lines of the status region whose text the shifted diagnostics change (each text once). */
export function movedStatusLines(before: readonly PreviewDiagnostic[], after: readonly PreviewDiagnostic[]): MovedStatusDiagnostic[] {
  const moved = new Map<string, string>();
  before.forEach((diagnostic, index) => {
    const from = formatStatusDiagnostic(diagnostic).text;
    const text = formatStatusDiagnostic(after[index]!).text;
    if (from !== text) moved.set(from, text);
  });
  return [...moved].map(([from, text]) => ({ from, text }));
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-076
/** Shows the thread-only changes of comment actions on the pages without a render. */
export class ThreadChangeController {
  /** The claim of the comment action being applied to each document (see `editDocument`). */
  private readonly claims = new Map<string, ThreadChangeClaim>();
  private readonly pending = new WeakMap<PreviewSession, PendingUpdate>();

  public constructor(private readonly manager: PreviewManager) {}

  /** Registers the handlers of the page's answers to an update. */
  public register(router: PageMessageRouter): void {
    router.on("previewThreadChangeApplied", (message, preview) => this.applied(preview, message));
    router.on("previewThreadChangeRefused", (message, preview) => this.refused(preview, message));
  }

  /**
   * Holds the claim of a comment action while its edit is applied: the change event of that edit
   * finds it. Returns the function that releases it.
   */
  public readonly hold = (claim: ThreadChangeClaim): (() => void) => {
    this.claims.set(claim.documentId, claim);
    return () => {
      if (this.claims.get(claim.documentId) === claim) this.claims.delete(claim.documentId);
    };
  };

  /** Forgets the update of a disposed preview. */
  public clear(preview: PreviewSession): void {
    this.drop(preview);
  }

  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-076
  /**
   * The document of the preview changed. True when the change is a thread-only change the page
   * takes in place: nothing is rendered or assigned for it, and the caller does no more than the
   * follow-up of a change that every preview does. False: the change renders as today.
   */
  public tryApply(preview: PreviewSession, document: HostDocument): boolean {
    // Another change while an update awaits its answer is not thread-only: the render that follows
    // takes over, and the answer, if it comes, finds nothing waiting.
    this.drop(preview);
    const claim = this.claims.get(document.id);
    const stage = preview.stage;
    if (!claim || !stage || !this.qualifies(preview, stage, document, claim)) return false;
    const update: PendingUpdate = { stage, claim, newRevision: document.revision };
    this.pending.set(preview, update);
    this.arm(preview, update);
    fireAndForget(this.manager.host.logger, this.send(preview, update, document), "Updating the review threads");
    return true;
  }

  /** Whether the preview shows exactly the text before the action and may take its change in place. */
  private qualifies(preview: PreviewSession, stage: RenderStage, document: HostDocument, claim: ThreadChangeClaim): boolean {
    const { manager } = this;
    const { page } = preview;
    return !preview.disposed
      && manager.has(preview)
      && preview.panel.visible
      && !preview.renderDirty
      && preview.configuration.incrementalUpdates
      && preview.configuration.showComments
      && manager.sourceAvailable(preview)
      && (preview.status === "success" || preview.status === "recovery")
      && document.id === preview.documentUri
      && stage.activeDocumentIdentity === document.id
      && stage.sourceText === claim.before
      && document.getText() === claim.after
      && diagnosticsStay(stage, claim)
      && page.readyRequestId === stage.requestId
      // A page that took content patches has finished them once it reported the stage ready: it is then
      // what a page loaded for the stage is, and the update may address it.
      && (page.patchedRequestId === undefined || page.patchedRequestId === page.readyRequestId)
      && page.contentPatchTimer === undefined
      && page.insidePatchRequestId === undefined
      && !manager.rendering.hasPendingShow(preview)
      && !["debouncing", "building"].includes(preview.queue.getState().phase)
      && !preview.edits.active
      && !preview.edits.forceNextResult
      && !preview.edits.lock.shouldDeferResult();
  }

  /** Lists the threads, then, when nothing changed meanwhile, records the text on the stage and posts the update. */
  private async send(preview: PreviewSession, update: PendingUpdate, document: HostDocument): Promise<void> {
    const { stage, claim } = update;
    const live = (): boolean => this.pending.get(preview) === update && preview.stage === stage && !preview.disposed;
    let threads: PostedCommentThread[] | undefined;
    try {
      threads = await this.manager.comments.threadsFor(preview, stage, claim.after, live);
    } catch {
      threads = undefined;
    }
    if (!live()) return;
    if (threads === undefined || stage.sourceText !== claim.before || document.getText() !== claim.after) {
      this.fallBack(preview, update);
      return;
    }
    const shifted = shiftedDiagnostics(stage, claim);
    if (shifted === undefined) {
      this.fallBack(preview, update);
      return;
    }
    update.previous = { sourceText: stage.sourceText, revision: revisionOfStage(stage), diagnostics: stage.diagnostics };
    const previousRevision = update.previous.revision;
    const movedDiagnostics = movedStatusLines(stage.diagnostics, shifted);
    update.moved = shifted.some((diagnostic, index) => diagnostic !== stage.diagnostics[index]);
    preview.document = document;
    stage.sourceText = claim.after;
    stage.activeDocumentRevision = update.newRevision;
    stage.diagnostics = shifted;
    this.manager.comments.noteTold(preview, threads);
    const posting = preview.postToPage({
      type: "previewThreadChange",
      documentId: stage.activeDocumentIdentity,
      revision: previousRevision,
      requestId: stage.requestId,
      newRevision: update.newRevision,
      update: claim.update,
      threads,
      ...(movedDiagnostics.length > 0 ? { movedDiagnostics } : {}),
    });
    // The page's apply of a large document takes seconds: the wait for its answer runs from the post.
    this.arm(preview, update);
    await posting;
  }

  /** Starts (or restarts) the wait for the page's answer: no answer in time renders the current text. */
  private arm(preview: PreviewSession, update: PendingUpdate): void {
    if (update.timer !== undefined) clearTimeout(update.timer);
    update.timer = setTimeout(() => this.fallBack(preview, update), CONTENT_PATCH_APPLY_TIMEOUT_MS);
  }

  /** The text of the update is not shown: puts the stage back, so the render that follows patches the page that is there. */
  private revert(preview: PreviewSession, update: PendingUpdate): void {
    const { previous, stage } = update;
    if (previous && preview.stage === stage && stage.activeDocumentRevision === update.newRevision) {
      stage.sourceText = previous.sourceText;
      stage.activeDocumentRevision = previous.revision;
      stage.diagnostics = previous.diagnostics;
    }
  }

  /** Forgets the update that awaits (a newer change takes over). */
  private drop(preview: PreviewSession): void {
    const update = this.pending.get(preview);
    if (!update) return;
    if (update.timer !== undefined) clearTimeout(update.timer);
    this.pending.delete(preview);
  }

  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-076
  /** No answer in time, the page refused, or the threads could not be listed: renders the current text as today. */
  private fallBack(preview: PreviewSession, update: PendingUpdate): void {
    if (this.pending.get(preview) !== update) return;
    this.drop(preview);
    if (preview.disposed || preview.stage !== update.stage) return;
    this.revert(preview, update);
    preview.probe.threadChangeFallbacks += 1;
    const document = preview.document;
    if (document) {
      fireAndForget(this.manager.host.logger,
        this.manager.rendering.refreshPreviewDocument(preview, document, { immediate: true }), "refreshPreviewDocument");
    }
  }

  /** The update the answer names, when it still awaits. */
  private awaited(preview: PreviewSession, answer: { documentId: string; requestId: number; newRevision: number }): PendingUpdate | undefined {
    const update = this.pending.get(preview);
    return update && update.previous !== undefined && preview.stage === update.stage
      && answer.documentId === update.stage.activeDocumentIdentity && answer.requestId === update.stage.requestId
      && answer.newRevision === update.newRevision ? update : undefined;
  }

  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-076
  /**
   * The page applied the update. The host's record of the page follows it (the same update applied to
   * the parts of the record, so the next edit is planned from it); a record that cannot follow exactly
   * is marked outdated (a load of it renders first). What a ready report after a render re-posts
   * follows the new text: the raw-copy source, the selection marker, the incoming changes (and with
   * them the baseline) and the threads.
   */
  private applied(preview: PreviewSession, answer: PageMessageOf<"previewThreadChangeApplied">): void {
    const update = this.awaited(preview, answer);
    if (!update) return;
    this.drop(preview);
    const { manager } = this;
    preview.webview = this.recordAfter(preview, update) ?? { ...preview.webview, outdated: preview.webview.outdated ?? { asked: false } };
    preview.probe.threadChanges += 1;
    preview.page.renderPredatesThreadChange = true;
    manager.view.postSourceText(preview, update.stage.requestId);
    manager.scroll.markEditorSelectionInPreview(preview);
    manager.incoming.schedule(preview, 0);
    // @implements_req SwRS-MDOKFSTUDIO-MYST-018
    // The warnings of the document stand on the lines they now have in the Problems panel too.
    if (update.moved) manager.diagnostics.republish(preview, update.stage);
  }

  /**
   * The record of the page as the page is after the update (CR-632): the same update applied to the
   * parts of the record, the status region and the diagnostics of the record following the moved
   * lines. `undefined` when the record cannot follow exactly: it is then marked outdated.
   */
  private recordAfter(preview: PreviewSession, update: PendingUpdate): PreviewWebviewResult | undefined {
    const { webview } = preview;
    const { previous, stage } = update;
    if (!previous) return undefined;
    let next = recordAfterThreadChange(webview, update.claim.update, update.newRevision);
    if (!next) return undefined;
    if (update.moved) {
      // The stage holds the shifted diagnostics; the record kept the ones of the render it was made from.
      const kept = webview.diagnostics.length - previous.diagnostics.length;
      if (kept < 0 || previous.diagnostics.some((diagnostic, index) => webview.diagnostics[kept + index] !== diagnostic)) return undefined;
      next = {
        ...withPageStatus(next, preview.status, undefined, [...stage.diagnostics, ...preview.settingsDiagnostics]),
        diagnostics: [...webview.diagnostics.slice(0, kept), ...stage.diagnostics],
      };
    }
    return next;
  }

  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-076
  private refused(preview: PreviewSession, answer: PageMessageOf<"previewThreadChangeRefused">): void {
    const update = this.awaited(preview, answer);
    if (update) this.fallBack(preview, update);
  }
}
