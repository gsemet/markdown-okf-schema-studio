/**
 * The scroll sync controller: the pairing of the page with a text editor that shows its document.
 * The editor's scroll moves the page and the page's scroll moves the editor, as the settings allow;
 * the single scroll anchor of a preview survives renders (docs/scroll-anchoring.md); a final save
 * pins the edited block on screen across the render that follows (R7). Hosts without a text editor
 * report none (`HostCapabilities.editorPairing`), and the page then runs without pairing.
 */

import * as path from "../../core/path/hostPath";

import type { DocumentChange } from "../../host-api/documentStore";
import type { PairedEditor } from "../../host-api/textEditors";
import { pageLiveStateMessages } from "../../core/preview/pageLiveState";
import { PENDING_LINE_WINDOW_MS } from "../../core/navigation/pendingLine";
import type { RevealScroll } from "../../core/protocol/hostToPage";
import type { PageIdentity } from "../../core/protocol/envelope";
import type { PageMessageOf } from "../../core/protocol/pageToHost";
import { EditorEchoGuard, shiftLineForEdits, type ScrollAnchor } from "../../core/scroll/anchorPolicy";
import type { PageMessageRouter } from "../pageMessages";
import type { PreviewManager } from "../previewManager";
import type { PreviewSession } from "../previewSession";
import { revisionOfStage } from "../sessionDocuments";
import { fireAndForget } from "../../host-api/logger";

/** Scroll state of one page (owned by the scroll sync controller). */
export interface ScrollState {
  /** Drops editor visible-range events caused by the host's own reveals. */
  echoGuard: EditorEchoGuard;
  /** The single scroll anchor of this preview (see docs/scroll-anchoring.md). */
  anchor?: ScrollAnchor & { documentId: string };
  /** Edited element position carried across the render that follows a final save (R7). */
  pendingPin?: {
    documentId: string;
    line: number;
    viewportTop: number;
    expiresAt: number;
    /** Renders of an older document version (an in-flight autosave build) must not consume the pin. */
    minVersion: number;
  };
  /**
   * A line the page is asked to reveal and mark once it is ready (Studio opened at a line, a jump
   * into the file the side preview shows): it belongs to a document and has an age, and is dropped
   * past `PENDING_LINE_WINDOW_MS`.
   */
  pendingRevealLine?: { line: number; documentId: string; at: number; scroll: RevealScroll };
  /** The line marker the page shows, posted by `previewRevealLine` (removed when the document is edited or switched). */
  markedLine?: { line: number; documentId: string };
  lastSourceScrollLine?: number;
  lastRevealedSourceLine?: number;
  /** The reading line a panel restored after a window reload saved; its first render takes it. */
  restoredLine?: number;
  /**
   * Until when the text editor's scroll is the echo of an edit the preview itself applied (CR 134):
   * VS Code reveals the end of a large paste in the editor, and the page must not follow that move
   * while the writer is still in the block editor. `Infinity` while the edit is being applied.
   */
  ownEditUntil?: number;
}

/** How long after an own edit settled the editor's scroll still counts as its echo. */
export const OWN_EDIT_ECHO_MS = 750;

/** A fresh {@link ScrollState}. */
export function createScrollState(): ScrollState {
  return { echoGuard: new EditorEchoGuard() };
}

/** Scroll sync between the page and its paired text editor. */
export class ScrollSyncController {
  public constructor(private readonly manager: PreviewManager) {}

  /** Registers the handlers of the page's scroll and reveal reports. */
  public register(router: PageMessageRouter): void {
    router.on("previewScroll", (message, preview) => {
      this.manager.view.recordPreviewState(preview, message);
      this.revealFromPage(preview, message);
    });
    router.on("previewReveal", (message, preview) => {
      this.manager.view.recordPreviewState(preview, message);
      this.revealFromPage(preview, message);
    });
    // @implements_req SwRS-MDOKFSTUDIO-WORK-027
    // @implements_req SwRS-MDOKFSTUDIO-PREVIEW-061
    router.on("previewAnchorModeChanged", (value, preview) => {
      this.manager.view.recordPreviewState(preview, value);
      if (typeof value.anchorToEditor === "boolean") {
        preview.configuration = {
          ...preview.configuration,
          scrollPreviewWithEditor: value.anchorToEditor,
        };
        // The page changed its own setting; it is not a difference that needs a new document.
        if (preview.page.loadedContext) {
          preview.page.loadedContext = { ...preview.page.loadedContext, scrollPreviewWithEditor: value.anchorToEditor };
        }
        // @implements_req SwRS-MDOKFSTUDIO-WORK-052
        // In the Studio pane of a source/Studio pair the button is the pair's link: the host learns it.
        this.manager.sourceStudioPair?.anchorModeChanged(preview.panel.column, value.anchorToEditor);
        if (value.anchorToEditor) {
          this.syncEditorToPreview(undefined);
        }
      }
    });
  }

  // @implements_req SwRS-MDOKFSTUDIO-WORK-018
  /** The visible text editor that shows the preview's document, if any. */
  public visibleEditorFor(preview: PreviewSession): PairedEditor | undefined {
    const { host } = this.manager;
    if (!host.capabilities.editorPairing) {
      return undefined;
    }
    return host.editors.visible().find((candidate) => candidate.document.id === preview.documentUri);
  }

  // @implements_req SwRS-MDOKFSTUDIO-WORK-019
  private revealEditorLine(
    preview: PreviewSession,
    line: number,
    position: "top" | "center-if-outside",
  ): void {
    if (!preview.configuration.scrollEditorWithPreview) {
      return;
    }
    const stage = preview.stage;
    if (!stage) {
      return;
    }
    const documentPath = path.resolve(stage.activeDocumentPath);
    // The real file's side only: a `git:` side or a virtual document of a diff can share the path
    // but its id is not a `file:` one (SwRS-MDOKFSTUDIO-WORK-019).
    const editor = this.manager.host.editors.visible().find(
      (candidate) => candidate.document.id.startsWith("file:") && path.resolve(candidate.fsPath) === documentPath,
    );
    if (!editor) {
      return;
    }
    const zeroBasedLine = Math.max(0, Math.min(editor.document.lineCount - 1, line - 1));
    preview.scroll.echoGuard.expect(
      preview.documentUri,
      (editor.firstVisibleLine ?? zeroBasedLine) + 1,
      zeroBasedLine + 1,
    );
    preview.scroll.lastRevealedSourceLine = zeroBasedLine + 1;
    editor.revealLine(zeroBasedLine, position);
  }

  // @implements_req SwRS-MDOKFSTUDIO-WORK-018
  // @implements_req SwRS-MDOKFSTUDIO-PREVIEW-062
  /** The editor's first visible line moves the pages of its document (all visible editors when undefined). */
  public syncEditorToPreview(editor: PairedEditor | undefined): void {
    const sourceEditors = editor ? [editor] : this.manager.host.editors.visible();
    for (const sourceEditor of sourceEditors) {
      const documentIdentity = sourceEditor.document.id;
      const firstVisibleLine = sourceEditor.firstVisibleLine;
      if (firstVisibleLine === undefined) {
        continue;
      }
      for (const preview of this.manager.sessions()) {
        const stage = preview.stage;
        if (preview.disposed || !stage || preview.documentUri !== documentIdentity) {
          continue;
        }
        // @implements_req SwRS-MDOKFSTUDIO-EDIT-077
        // @implements_req SwRS-MDOKFSTUDIO-EDIT-132
        // The editor scrolled to show the edit the preview just applied: the page is where the writer is.
        if (preview.scroll.ownEditUntil !== undefined && Date.now() < preview.scroll.ownEditUntil) {
          continue;
        }
        const sourceLine = firstVisibleLine + 1;
        const lastRevealed = preview.scroll.lastRevealedSourceLine;
        const revealedLineIsVisible = lastRevealed !== undefined
          && sourceEditor.isLineVisible(lastRevealed - 1);
        if (preview.configuration.scrollPreviewWithEditor
          && preview.scroll.echoGuard.isEcho(documentIdentity, sourceLine, Date.now(), revealedLineIsVisible)) {
          continue;
        }
        if (!preview.configuration.scrollPreviewWithEditor && !preview.configuration.markEditorSelection) {
          continue;
        }
        if (preview.configuration.scrollPreviewWithEditor) {
          // The editor leads: its first visible line becomes the anchor.
          preview.scroll.anchor = { line: sourceLine, owner: "editor", documentId: documentIdentity };
        }
        preview.scroll.lastSourceScrollLine = sourceLine;
        fireAndForget(this.manager.host.logger, preview.postToPage({
          type: "sourceScroll",
          documentId: stage.activeDocumentIdentity,
          revision: revisionOfStage(stage),
          requestId: stage.requestId,
          line: sourceLine,
          selectionLine: sourceEditor.selectionLine + 1,
        }), "postToPage");
      }
    }
  }

  // @implements_req SwRS-MDOKFSTUDIO-EDIT-035
  /** Remembers the pin of an accepted final save for the render that shows the saved text (R7). */
  public storePendingPin(
    preview: PreviewSession,
    message: { documentId: string; pinLine?: number; pinViewportTop?: number },
    minVersion: number,
  ): void {
    if (
      message.pinLine === undefined
      || message.pinViewportTop === undefined
      || message.documentId !== preview.documentUri
    ) {
      return;
    }
    preview.scroll.pendingPin = {
      documentId: message.documentId,
      line: message.pinLine,
      viewportTop: message.pinViewportTop,
      expiresAt: Date.now() + 5000,
      minVersion,
    };
  }

  /**
   * Returns the pin of the last final save. A render of an older document version (for example an
   * in-flight autosave build) does not get the pin and does not consume it; the first render at or
   * after the saved version uses it once. An expired pin is dropped.
   */
  public takePendingPin(
    preview: PreviewSession,
    documentId: string,
    renderedVersion: number,
    now: number = Date.now(),
  ): { line: number; viewportTop: number } | undefined {
    const pin = preview.scroll.pendingPin;
    if (!pin) {
      return undefined;
    }
    if (pin.expiresAt < now || pin.documentId !== documentId) {
      preview.scroll.pendingPin = undefined;
      return undefined;
    }
    if (renderedVersion < pin.minVersion) {
      return undefined;
    }
    preview.scroll.pendingPin = undefined;
    return { line: pin.line, viewportTop: pin.viewportTop };
  }

  // @implements_req SwRS-MDOKFSTUDIO-WORK-020
  /** Source line the next render shows at the preview reading line (anchoring rule R6). */
  public initialAnchorLine(preview: PreviewSession): number | undefined {
    const { restoredLine } = preview.scroll;
    preview.scroll.restoredLine = undefined;
    if (preview.scroll.anchor?.documentId === preview.documentUri) {
      return preview.scroll.anchor.line;
    }
    if (!preview.configuration.scrollPreviewWithEditor) {
      return undefined;
    }
    const firstVisibleLine = this.visibleEditorFor(preview)?.firstVisibleLine;
    if (firstVisibleLine === undefined) {
      return undefined;
    }
    const editorLine = firstVisibleLine + 1;
    if (restoredLine === undefined || !this.editorStillShows(preview, editorLine, restoredLine)) {
      return editorLine;
    }
    // The editor's report of that same place is not a scroll of the reader.
    preview.scroll.echoGuard.expect(preview.documentUri, editorLine, restoredLine);
    preview.scroll.anchor = { line: restoredLine, owner: "preview", documentId: preview.documentUri };
    return restoredLine;
  }

  // @implements_req SwRS-MDOKFSTUDIO-WORK-020
  /**
   * True when the editor, whose first visible line is `editorLine`, is where revealing `line` at its
   * top leaves it: with sticky scroll on, VS Code keeps up to `maxLineCount` lines above a revealed
   * line, under the sticky lines.
   */
  private editorStillShows(preview: PreviewSession, editorLine: number, line: number): boolean {
    const editor = this.manager.host.settings.section("editor", preview.documentUri);
    const covered = editor.get("stickyScroll.enabled", true) ? editor.get("stickyScroll.maxLineCount", 5) : 0;
    return line >= editorLine && line - editorLine <= covered;
  }

  // @implements_req SwRS-MDOKFSTUDIO-WORK-036
  /**
   * Asks the page to reveal and mark a 1-based source line of `options.documentId` (the shown
   * document by default): at once when the page already shows its render of that document, else
   * when it reports ready (`postPendingRevealLine`).
   */
  public requestRevealLine(
    preview: PreviewSession,
    line: number,
    options: { documentId?: string; scroll?: RevealScroll } = {},
  ): void {
    if (!Number.isSafeInteger(line) || line < 1) {
      return;
    }
    preview.scroll.pendingRevealLine = {
      line,
      documentId: options.documentId ?? preview.documentUri,
      at: Date.now(),
      scroll: options.scroll ?? "reading-line",
    };
    const stage = preview.stage;
    if (stage && preview.page.readyRequestId === stage.requestId) {
      this.postPendingRevealLine(preview);
    }
  }

  // @implements_req SwRS-MDOKFSTUDIO-WORK-039
  /**
   * Asks the side preview that follows the editor to mark a jump's line. The scroll follows the
   * live anchor setting: with scroll sync on the editor leads (`"if-off-screen"`), with it off the
   * page scrolls the line to the reading line.
   */
  public requestJumpMarker(preview: PreviewSession, documentId: string, line: number): void {
    this.requestRevealLine(preview, line, {
      documentId,
      scroll: preview.configuration.scrollPreviewWithEditor ? "if-off-screen" : "reading-line",
    });
  }

  // @implements_req SwRS-MDOKFSTUDIO-WORK-036
  /**
   * Posts the requested line once, only to a visible page that shows its document, and only inside
   * the window (a line past it is dropped; one for another document waits for its render, or is
   * dropped by the switch). The requested line wins over the reading place the page restored: it
   * also becomes the anchor of the next render, except for the side preview that follows the editor
   * with scroll sync on (`"if-off-screen"`): the editor leads there.
   */
  public postPendingRevealLine(preview: PreviewSession): void {
    const pending = preview.scroll.pendingRevealLine;
    const stage = preview.stage;
    if (pending === undefined || preview.disposed || !stage) {
      return;
    }
    if (Date.now() - pending.at > PENDING_LINE_WINDOW_MS) {
      preview.scroll.pendingRevealLine = undefined;
      return;
    }
    // Waits: another document is shown, or the page is hidden (it reports ready again when shown).
    if (pending.documentId !== preview.documentUri
      || stage.activeDocumentIdentity !== pending.documentId
      || preview.panel.visible === false) {
      return;
    }
    preview.scroll.pendingRevealLine = undefined;
    preview.scroll.markedLine = { line: pending.line, documentId: pending.documentId };
    if (pending.scroll === "reading-line") {
      preview.scroll.anchor = { line: pending.line, owner: "preview", documentId: preview.documentUri };
    }
    fireAndForget(this.manager.host.logger, preview.postToPage({
      type: "previewRevealLine",
      documentId: stage.activeDocumentIdentity,
      revision: revisionOfStage(stage),
      requestId: stage.requestId,
      line: pending.line,
      ...(pending.scroll === "reading-line" ? {} : { scroll: pending.scroll }),
    }), "postToPage");
  }

  // @implements_req SwRS-MDOKFSTUDIO-WORK-040
  /** Removes the line marker of the page of `documentId`: the text editor edited the marked document. */
  public clearLineMarker(preview: PreviewSession, documentId: string): void {
    const marked = preview.scroll.markedLine;
    const stage = preview.stage;
    if (!marked || marked.documentId !== documentId || preview.disposed || !stage) {
      return;
    }
    preview.scroll.markedLine = undefined;
    fireAndForget(this.manager.host.logger, preview.postToPage({
      type: "previewLineMarkerClear",
      documentId: stage.activeDocumentIdentity,
      revision: revisionOfStage(stage),
      requestId: stage.requestId,
    }), "postToPage");
  }

  /** The side preview switched to `documentId`: its marker and the pending lines of other documents go. */
  public forgetLinesOutside(preview: PreviewSession, documentId: string): void {
    preview.scroll.markedLine = undefined;
    preview.scroll.restoredLine = undefined;
    if (preview.scroll.pendingRevealLine?.documentId !== documentId) {
      preview.scroll.pendingRevealLine = undefined;
    }
  }

  /** Marks the editor's caret line in the page. */
  public markEditorSelectionInPreview(preview: PreviewSession): void {
    const stage = preview.stage;
    const editor = this.visibleEditorFor(preview);
    if (!preview.configuration.markEditorSelection || !stage || !editor) {
      return;
    }
    fireAndForget(this.manager.host.logger, preview.postToPage({
      type: "sourceScroll",
      documentId: stage.activeDocumentIdentity,
      revision: revisionOfStage(stage),
      requestId: stage.requestId,
      selectionLine: editor.selectionLine + 1,
    }), "postToPage");
  }

  /** A scroll of the page or a reveal request moves the text editor, as the settings allow. */
  private revealFromPage(preview: PreviewSession, value: PageMessageOf<"previewScroll" | "previewReveal">): void {
    if (value.type === "previewScroll" && !preview.configuration.scrollPreviewWithEditor) {
      return;
    }
    if (!preview.configuration.scrollEditorWithPreview) {
      return;
    }
    const position = value.type === "previewScroll" ? "top" : "center-if-outside";
    if (value.line !== undefined && value.sourceFile === undefined) {
      this.revealEditorLine(preview, value.line, position);
      return;
    }
    if (
      value.line !== undefined
      && value.sourceFile !== undefined
      && path.resolve(value.sourceFile) === path.resolve(preview.stage?.activeDocumentPath ?? "")
    ) {
      this.revealEditorLine(preview, value.line, position);
    }
  }

  // @implements_req SwRS-MDOKFSTUDIO-WORK-007
  /** A hidden panel shown again catches up with an editor that moved meanwhile. */
  public restorePreviewState(preview: PreviewSession): void {
    preview.probe.restoreCalls += 1;
    // A hidden webview is not retained: the page reloads from its saved state (scroll, edit state);
    // the host only needs to catch up with an editor
    // that moved while the panel was hidden.
    if (preview.configuration.scrollPreviewWithEditor) {
      const editor = this.visibleEditorFor(preview);
      if (editor) {
        this.syncEditorToPreview(editor);
      }
    }
  }

  /** True when the page is the Studio pane's of the source/Studio pair (the anchor button stays usable). */
  public inSourceStudioPair(preview: PreviewSession): boolean {
    return preview.inStudioTab && this.manager.sourceStudioPair?.isStudioPane(preview.panel.column) === true;
  }

  /** Tells the page whether a visible text editor shows its document (the anchor button). */
  public notifyPairing(preview: PreviewSession): void {
    const stage = preview.stage;
    if (preview.disposed || !stage) {
      return;
    }
    fireAndForget(this.manager.host.logger, preview.postToPage({
      type: "previewPairing",
      documentId: stage.activeDocumentIdentity,
      revision: revisionOfStage(stage),
      requestId: stage.requestId,
      pairedTextEditor: this.visibleEditorFor(preview) !== undefined,
      sourceStudioPair: this.inSourceStudioPair(preview),
    }), "postToPage");
  }

  // @implements_req SwRS-MDOKFSTUDIO-PREVIEW-027
  /**
   * Answers a page's ready report with the live state it read from its render's context: a change
   * announced while the page was still loading may have reached it before it listened.
   */
  public postPageLiveState(preview: PreviewSession, ready: PageIdentity): void {
    if (preview.disposed) {
      return;
    }
    for (const message of pageLiveStateMessages(ready, {
      pairedTextEditor: this.visibleEditorFor(preview) !== undefined,
      sourceStudioPair: this.inSourceStudioPair(preview),
      themeKind: this.manager.host.theme.kind,
    })) {
      fireAndForget(this.manager.host.logger, preview.postToPage(message), "postToPage");
    }
  }

  /** Keeps each anchor on the same source text when lines are added or removed above it. */
  public shiftAnchorsForEdits(event: DocumentChange): void {
    const documentIdentity = event.document.id;
    const changes = event.changes.map((change) => ({
      startLine: change.startLine + 1,
      endLine: change.endLine + 1,
      insertedLineCount: change.text.split("\n").length - 1,
    }));
    for (const preview of this.manager.sessions()) {
      const anchor = preview.scroll.anchor;
      if (anchor?.documentId === documentIdentity) {
        preview.scroll.anchor = { ...anchor, line: shiftLineForEdits(anchor.line, changes) };
      }
    }
  }
}
