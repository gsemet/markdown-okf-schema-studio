/**
 * The page message dispatcher: every message of a preview page arrives here. It is validated by the
 * protocol, matched to the preview by the gate of its type, then handed to the one handler a feature
 * controller registered for that type on the typed router.
 */

import {
  isPageStateMessage,
  isPageToHostMessage,
  type PageMessageOf,
  type PageStateMessageUnion,
  type PageToHostMessage,
  type PageToHostType,
} from "../core/protocol/pageToHost";
import { reportsReloadedDocument } from "../core/preview/contentPatch";
import type { MessageRouter } from "../core/protocol/router";
import type { PreviewManager } from "./previewManager";
import type { PreviewSession } from "./previewSession";
import { EXPORT_REFUSED } from "../core/export/exportSnapshot";
import { LABEL_GONE, MALFORMED_TOGGLE, STALE_REQUEST } from "../core/edits/sourceEdits";
import { revisionOfStage } from "./sessionDocuments";
import { fireAndForget } from "../host-api/logger";
import { modeAllows, modeRefusalReason } from "./modeGate";
import { pageText } from "../core/preview/pageParts";

/** What a page message handler returns: the work it started, when a caller may wait for it. */
export type PageMessageResult = PromiseLike<void> | void;

/** The host's router of page messages: one handler per type, the preview session as context. */
export type PageMessageRouter = MessageRouter<PageToHostMessage, [PreviewSession], PageMessageResult>;

/**
 * How a page message is matched to the preview before its handler runs; a message that does not
 * pass is dropped. Every type has a gate: the table is typed by the protocol union.
 * - `render`: it names the render the host holds (document, revision and request).
 * - `comment`: `render` with any revision of the document. A thread action is planned on the
 *   current text (a thread is named by its ID, a selection by its own text), so a newer revision
 *   does not stale it, and typed text must not be lost to a race with typing.
 * - `document`: it names the document the preview shows; the render may be one behind (a file read
 *   is bounded by the include policy anyway; the warning banner belongs to the document).
 * - `own-id`: matched by an id of its own only, an editor id or a flush id: the answer must reach
 *   the waiting host even when the stage moved on, or already follows the next document.
 * - `page-state`: the `render` gate of the page-state family, with what comes around it (see
 *   {@link PageMessageDispatcher}).
 */
export type PageMessageGate = "render" | "comment" | "document" | "own-id" | "page-state";

/** The gate of every page message type. */
export const PAGE_MESSAGE_GATES: { readonly [T in PageToHostType]: PageMessageGate } = {
  previewReady: "page-state",
  previewContentPatchReceived: "page-state",
  previewContentPatchFailed: "page-state",
  previewScroll: "page-state",
  previewReveal: "page-state",
  previewState: "page-state",
  previewLink: "page-state",
  previewLinkDiscover: "page-state",
  previewThemeModeChanged: "page-state",
  previewRefresh: "page-state",
  previewAnchorModeChanged: "page-state",
  previewEditModeChanged: "page-state",
  previewEditOpen: "page-state",
  previewEditSave: "page-state",
  previewEditCancel: "page-state",
  previewFrontmatterSave: "page-state",
  previewCheckboxToggle: "page-state",
  previewCopyText: "document",
  previewExportHtml: "document",
  previewHistoryGo: "render",
  previewViewPreferenceChanged: "render",
  previewSideBySideChanged: "render",
  previewBaselineRequested: "render",
  previewPaletteModeChanged: "render",
  previewLabelRename: "render",
  previewDiagramTextEdit: "render",
  previewThreadReply: "render",
  previewThreadDelete: "render",
  previewFindReplace: "render",
  previewBlockMove: "render",
  previewBlocksCopy: "render",
  previewBlocksCut: "render",
  previewBlocksDelete: "render",
  previewBlankRunDelete: "render",
  previewBlocksPaste: "render",
  previewDropFiles: "render",
  previewListTargets: "render",
  previewListCitations: "render",
  previewPickDocument: "render",
  previewPickImage: "render",
  previewPasteImage: "render",
  previewPasteHtml: "render",
  previewCommentCreate: "comment",
  previewCommentReply: "comment",
  previewCommentResolve: "comment",
  previewCommentDelete: "comment",
  previewCommentRetarget: "comment",
  // A comment box talks whatever the render (its open names an older one on purpose), and its
  // close is taken whatever document the preview shows: what the host kept is always released.
  previewCommentBoxOpen: "document",
  previewCommentBoxClose: "own-id",
  previewCommentBoxLocate: "document",
  previewPlantUmlInclude: "document",
  previewShowProblems: "document",
  previewSaveRequest: "document",
  previewWarningBannerClosed: "document",
  previewEditClosed: "own-id",
  previewEditReopen: "own-id",
  previewEditFlushed: "own-id",
  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-076
  previewThreadChangeApplied: "own-id",
  previewThreadChangeRefused: "own-id",
  // The answers of the page to a notice, a confirmation and a picker of the host: matched by the id
  // the host gave. No VS Code handler registers for them, so a VS Code page's message is ignored.
  previewNoticeAnswer: "own-id",
  previewConfirmAnswer: "own-id",
  previewPickerBrowse: "own-id",
  previewPickerChoice: "own-id",
  previewKeyDown: "document",
  previewAssetFailed: "document",
};

/** Matches each page message to its preview by its gate, then runs the registered handler. */
export class PageMessageDispatcher {
  public constructor(
    private readonly manager: PreviewManager,
    private readonly router: PageMessageRouter,
  ) {}

  // @implements_req SwRS-MDOKFSTUDIO-TRUST-013
  /**
   * Handles a message of a preview page. The result is the work the handler started (a save, a
   * navigation), or undefined when the message was dropped.
   */
  public handle(preview: PreviewSession, value: unknown): PromiseLike<void> | undefined {
    if (!isPageToHostMessage(value)) {
      this.answerMalformedToggle(preview, value);
      this.answerRefusedExport(preview, value);
      return undefined;
    }
    const { manager } = this;
    // @implements_req SwRS-MDOKFSTUDIO-EMBED-021
    if (!modeAllows(preview.mode, value)) {
      this.refuseForMode(preview, value);
      return undefined;
    }
    switch (PAGE_MESSAGE_GATES[value.type]) {
      case "own-id":
        return preview.disposed ? undefined : this.route(preview, value);
      case "document":
        if (!preview.disposed && value.documentId !== preview.documentUri) this.answerRefusedExport(preview, value);
        return preview.disposed || value.documentId !== preview.documentUri
          ? undefined
          : this.route(preview, value);
      case "comment": {
        const candidate = preview.stage ? { ...value, revision: revisionOfStage(preview.stage) } : value;
        return manager.matchesCurrent(preview, candidate) ? this.route(preview, value) : undefined;
      }
      case "render":
        if (manager.matchesCurrent(preview, value)) return this.route(preview, value);
        this.refuseStaleRequest(preview, value);
        return undefined;
      case "page-state":
        return isPageStateMessage(value) ? this.handlePageState(preview, value) : undefined;
    }
  }

  // @implements_req SwRS-MDOKFSTUDIO-EDIT-001
  /**
   * A checkbox toggle the validator rejected is still answered (when it names its box and render),
   * so the box on the page never stays busy.
   */
  private answerMalformedToggle(preview: PreviewSession, value: unknown): void {
    if (typeof value !== "object" || value === null || preview.disposed || !this.manager.has(preview)) return;
    const { type, documentId, revision, requestId, editId } = value as Record<string, unknown>;
    if (
      type !== "previewCheckboxToggle"
      || documentId !== preview.documentUri
      || typeof revision !== "number" || typeof requestId !== "number"
      || typeof editId !== "string" || editId === "" || editId.length > 100
    ) return;
    this.manager.sourceEdits.postCheckboxResult(
      preview,
      { type, documentId, revision, requestId, editId } as PageMessageOf<"previewCheckboxToggle">,
      { error: MALFORMED_TOGGLE },
    );
  }

  // @implements_req SwRS-MDOKFSTUDIO-PREVIEW-066
  /**
   * An export request the host refuses (a snapshot over the bound or of the wrong shape, or one of
   * another document) is answered, so the page ends its wait and the user is told. Only a message
   * that names its request identity and `editId` can be answered.
   */
  private answerRefusedExport(preview: PreviewSession, value: unknown): void {
    if (typeof value !== "object" || value === null || (value as { type?: unknown }).type !== "previewExportHtml") return;
    if (preview.disposed || !this.manager.has(preview)) return;
    const { type, documentId, revision, requestId, editId } = value as Record<string, unknown>;
    if (
      type !== "previewExportHtml"
      || typeof documentId !== "string" || documentId.length > 2_000
      || typeof revision !== "number" || typeof requestId !== "number"
      || typeof editId !== "string" || editId === "" || editId.length > 100
    ) return;
    const { host, requests } = this.manager;
    fireAndForget(host.logger, host.ui.showError(EXPORT_REFUSED), "showError");
    requests.postHostResult(
      preview,
      { type, documentId, revision, requestId, editId } as PageMessageOf<"previewExportHtml">,
      { ok: false, reason: EXPORT_REFUSED },
    );
  }

  // @implements_req SwRS-MDOKFSTUDIO-TRUST-013
  /**
   * A request of the render gate sent from an older render is answered with the out-of-date reason
   * instead of being dropped, so the page clears what it holds pending and shows the reason. The
   * messages that are no request (history, view preference, palette mode) have no answer type.
   */
  private refuseStaleRequest(preview: PreviewSession, value: PageToHostMessage): void {
    this.refuseRequest(preview, value, value.type === "previewLabelRename" ? LABEL_GONE : STALE_REQUEST);
  }

  // @implements_req SwRS-MDOKFSTUDIO-EMBED-021
  /**
   * A message the session's mode does not allow is answered with the refusal the page already shows
   * for that kind of message (an editor's error, a failed checkbox, a failed comment, a failed
   * request), and nothing is applied. A report that edit mode turned on is answered with the mode,
   * so the page leaves edit mode. A message that has no answer type is dropped.
   */
  private refuseForMode(preview: PreviewSession, value: PageToHostMessage): void {
    const { manager } = this;
    if (preview.disposed || !manager.has(preview) || value.documentId !== preview.documentUri) return;
    const reason = modeRefusalReason(value);
    switch (value.type) {
      case "previewEditModeChanged":
        fireAndForget(manager.host.logger, manager.studio.postMode(preview), "postToPage");
        return;
      case "previewEditOpen":
      case "previewEditSave":
      case "previewEditCancel":
        manager.edits.postEditSourceError(preview, value, reason);
        return;
      case "previewFrontmatterSave":
        manager.frontmatter.postEditError(preview, value, reason);
        return;
      case "previewCheckboxToggle":
        manager.sourceEdits.postCheckboxResult(preview, value, { error: reason });
        return;
      case "previewCommentCreate":
      case "previewCommentReply":
      case "previewCommentResolve":
      case "previewCommentDelete":
      case "previewCommentRetarget":
        fireAndForget(manager.host.logger, preview.postToPage({
          type: "previewCommentResult",
          documentId: value.documentId,
          revision: value.revision,
          requestId: value.requestId,
          ok: false,
          reason,
          kind: value.type.slice("previewComment".length).toLowerCase(),
          ...("boxId" in value && value.boxId !== undefined ? { boxId: value.boxId } : {}),
        }), "postToPage");
        return;
      default:
        this.refuseRequest(preview, value, reason);
    }
  }

  /** Answers a request of the page with `reason`; the messages that are no request have no answer type. */
  private refuseRequest(preview: PreviewSession, value: PageToHostMessage, reason: string): void {
    if (preview.disposed || !this.manager.has(preview) || value.documentId !== preview.documentUri) return;
    const identity = { documentId: value.documentId, revision: value.revision, requestId: value.requestId };
    switch (value.type) {
      case "previewLabelRename":
        fireAndForget(this.manager.host.logger, preview.postToPage({ ...identity, type: "previewLabelRenameResult", editId: value.editId, ok: false, reason }), "postToPage");
        return;
      case "previewBlockMove":
        fireAndForget(this.manager.host.logger, preview.postToPage({ ...identity, type: "previewBlockMoveResult", ok: false, reason }), "postToPage");
        return;
      case "previewBlocksCopy":
      case "previewBlocksCut":
      case "previewBlocksDelete":
      case "previewBlankRunDelete":
      case "previewBlocksPaste":
      case "previewDropFiles":
        fireAndForget(this.manager.host.logger, preview.postToPage({
          ...identity,
          type: "previewBlocksResult",
          op: value.type === "previewBlocksCopy" ? "copy" : value.type === "previewBlocksCut" ? "cut" : value.type === "previewBlocksDelete" ? "delete" : value.type === "previewBlankRunDelete" ? "delete-blank-lines" : value.type === "previewDropFiles" ? "drop" : "paste",
          ...("dropId" in value && value.dropId !== undefined ? { dropId: value.dropId } : {}),
          ok: false,
          reason,
        }), "postToPage");
        return;
      case "previewThreadReply":
      case "previewThreadDelete":
      case "previewDiagramTextEdit":
      case "previewFindReplace":
      case "previewListTargets":
      case "previewListCitations":
      case "previewPickDocument":
      case "previewPickImage":
      case "previewPasteImage":
      case "previewPasteHtml":
        fireAndForget(this.manager.host.logger, preview.postToPage({ ...identity, type: `${value.type}Result`, editId: value.editId, ok: false, reason }), "postToPage");
        return;
      default:
        return;
    }
  }

  /** Runs the handler of a message that passed its gate; the caller may wait for what it started. */
  private route(preview: PreviewSession, message: PageToHostMessage): PromiseLike<void> | undefined {
    const outcome = this.router.dispatch(message, preview);
    return outcome.handled ? Promise.resolve(outcome.result) : undefined;
  }

  /**
   * An open, a save or a cancel of an editor opened on an older page than the one the host holds is refused
   * with an explicit error the editor shows, instead of being dropped: the reader keeps the text and
   * knows it was not saved (STAB-06).
   */
  private reportStaleEdit(preview: PreviewSession, value: PageStateMessageUnion): void {
    const { manager } = this;
    if (preview.disposed || !manager.has(preview) || value.documentId !== preview.documentUri) {
      return;
    }
    if (value.type === "previewEditSave" || value.type === "previewEditCancel") {
      manager.edits.postEditSourceError(
        preview,
        value,
        "The preview changed while this block was being edited. Copy your text, then reopen the block.",
      );
    } else if (value.type === "previewEditOpen") {
      manager.edits.postEditSourceError(preview, value, STALE_REQUEST);
    } else if (value.type === "previewCheckboxToggle") {
      manager.sourceEdits.postCheckboxResult(preview, value, { error: STALE_REQUEST });
    } else if (value.type === "previewFrontmatterSave") {
      manager.frontmatter.postEditError(preview, value, "The preview changed while this field was being edited. Reopen the field.");
    }
  }

  // @implements_req SwRS-MDOKFSTUDIO-TRUST-003
  // @implements_req SwRS-MDOKFSTUDIO-TRUST-003
  /**
   * The gate of the page-state family. Before the render check, a ready report can show that the
   * webview reloaded an older document, or that it works through a chain of content patches. A stale
   * edit is answered with an error. A message that passes reports the page's anchor and goes to its
   * handler: Restricted Mode and a standalone file edit like a trusted workspace. Unlike the other
   * gates, the result is the handler's own (undefined when it started nothing).
   */
  private handlePageState(preview: PreviewSession, value: PageStateMessageUnion): PromiseLike<void> | undefined {
    const { manager } = this;
    const { rendering } = manager;
    if (value.type === "previewReady") rendering.noteContentPatchReport(preview, value);
    if (value.type === "previewContentPatchReceived" || value.type === "previewContentPatchFailed") {
      // Reports on the page's own work: they act on the host's waits, whatever the newest stage is.
      if (value.type === "previewContentPatchReceived") rendering.noteContentPatchReport(preview, value);
      else rendering.noteContentPatchFailed(preview, value);
      return undefined;
    }
    // @implements_req SwRS-MDOKFSTUDIO-REVIEW-076
    if (value.type === "previewReady" && !preview.disposed && rendering.noteOutdatedReload(preview, value)) return undefined;
    // @implements_req SwRS-MDOKFSTUDIO-WORK-016
    if (value.type === "previewReady" && !preview.disposed && reportsReloadedDocument(value, {
      documentId: preview.stage?.activeDocumentIdentity,
      stageRequestId: preview.stage?.requestId,
      assignedRequestId: preview.page.assignedRequestId,
      reportedReady: preview.page.readyRequestId !== undefined,
    })) {
      // The webview was created again and loaded the html of the last assignment, which predates the
      // content patches it received before: load the current document.
      rendering.freshNonceRecord(preview);
      rendering.assignWebviewHtml(preview, pageText(preview.webview));
      return undefined;
    }
    // @implements_req SwRS-MDOKFSTUDIO-WORK-016
    if (value.type === "previewReady" && rendering.noteEarlierPatchReady(preview, value)) {
      // The page handled an earlier patch of a chain: it is alive and works through the rest.
      return undefined;
    }
    if (!manager.matchesCurrent(preview, value)) {
      this.reportStaleEdit(preview, value);
      return undefined;
    }
    if (value.type !== "previewLinkDiscover" && value.anchorLine !== undefined && value.documentId === preview.documentUri) {
      // The preview reports its anchor with every scroll, refresh and inline edit save.
      preview.scroll.anchor = { line: value.anchorLine, owner: "preview", documentId: value.documentId };
    }
    const outcome = this.router.dispatch(value, preview);
    return outcome.handled && outcome.result ? outcome.result : undefined;
  }
}
