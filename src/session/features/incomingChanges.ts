/**
 * The incoming changes controller (T16): marks the source lines that differ from the HEAD commit,
 * read through the `VcsInfo` port, and posts them again when HEAD moves.
 */

import { incomingChangeRanges } from "../../core/frontmatter/frontmatterChanges";
import { lineHunks } from "../../core/mapping/lineDiff";
import type { PreviewPanel } from "../../host-api/previewPanel";
import type { PreviewManager } from "../previewManager";
import type { PreviewSession } from "../previewSession";
import { revisionOfStage } from "../sessionDocuments";
import { renderBaselineContent } from "./baselineDiff";
import { fireAndForget } from "../../host-api/logger";

/** Incoming-change marks of one page (owned by the incoming changes controller). */
export interface IncomingState {
  /** Debounce timer of the marks. */
  timer?: ReturnType<typeof setTimeout>;
  /** Watch on the HEAD commit of the repository of the shown file, and the file it was made for. */
  watch?: { path: string; subscription: { dispose(): void } };
  /** The page may show marks (ranges were posted and not cleared since the page loaded). */
  marksShown: boolean;
  /** The "enabled" value last posted to the page; the page starts with true. */
  enabledPosted: boolean;
  /** The side-by-side diff of changed blocks is on in the page (CR 147). */
  sideBySide: boolean;
  /** The session took the side-by-side choice of its panel (lazily, see `IncomingChangesController`). */
  sideBySideAdopted: boolean;
  /** The page asked for the HEAD rendering once (a click on a change bar, CR 463). */
  baselineWanted: boolean;
  /**
   * The HEAD text last rendered for the side-by-side diff and the page content made from it, for the
   * document (path) it was rendered for: two documents with the same HEAD text never share a rendering,
   * nor do two lists of hidden comments (`hidden`).
   */
  baseline?: { path: string; text: string; hidden: string; html: string | undefined };
}

/** A fresh {@link IncomingState}. */
export function createIncomingState(): IncomingState {
  return { marksShown: false, enabledPosted: true, sideBySide: false, sideBySideAdopted: false, baselineWanted: false };
}

const INCOMING_CHANGES_DEBOUNCE_MS = 300;

/** Marks of the lines that differ from HEAD. */
export class IncomingChangesController {
  /** The side-by-side choice of each preview panel: it outlives the session a switch to another root recreates. */
  private readonly sideBySideChoices = new WeakMap<PreviewPanel, boolean>();

  public constructor(
    private readonly manager: PreviewManager,
    /** Renders the text at HEAD for the side-by-side diff (replaced in tests). */
    private readonly renderBaseline: typeof renderBaselineContent = renderBaselineContent,
  ) {}

  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-033
  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-036
  /**
   * Tells the page which source lines differ from HEAD (T16). Nothing is posted for a file Git does
   * not know, unless marks or a different "enabled" value must be taken back. Stale ids are dropped by
   * the page; a result for a stage that is no longer current is dropped here.
   */
  private async post(preview: PreviewSession): Promise<void> {
    const { host, choices } = this.manager;
    const stage = preview.stage;
    if (preview.disposed || !stage) return;
    const enabled = preview.configuration.showIncomingChanges;
    const state = this.adopt(preview);
    let ranges: { start: number; end: number }[] = [];
    let removed: ReturnType<typeof lineHunks> = [];
    const tracked = enabled && host.workspace.trusted && preview.documentUri.startsWith("file:");
    const marksOn = tracked && choices.viewPreferences.incomingChanges;
    const sideBySide = tracked && (state.sideBySide || state.baselineWanted);
    let baseline: { html: string; hunks: ReturnType<typeof lineHunks> } | undefined;
    // @implements_req SwRS-MDOKFSTUDIO-REVIEW-005
    // No comparison can be made (untrusted workspace, not a file): the page says so while the mode is on.
    const unavailable = enabled && !tracked && state.sideBySide;
    if (marksOn || sideBySide) {
      const documentId = host.documents.idOf(stage.activeDocumentPath);
      const base = await host.vcs.headText(documentId, stage.sourceText.length);
      if (preview.disposed || preview.stage !== stage) return;
      if (base) {
        if (marksOn) {
          ranges = incomingChangeRanges(base.text, stage.sourceText);
          // CR 463: a run of removed lines with no line in its place gets a marker of its own.
          removed = lineHunks(base.text, stage.sourceText).filter((hunk) => hunk.end < hunk.start);
        }
        this.watchBaseline(preview, documentId, stage.activeDocumentPath);
        if (sideBySide) {
          const hunks = lineHunks(base.text, stage.sourceText);
          if (hunks.length === 0) {
            baseline = { html: "", hunks };
          } else {
            // @implements_req SwRS-MDOKFSTUDIO-REVIEW-024
            const hidden = JSON.stringify(stage.hiddenComments ?? []);
            if (state.baseline?.text !== base.text || state.baseline.path !== stage.activeDocumentPath || state.baseline.hidden !== hidden) {
              state.baseline = { path: stage.activeDocumentPath, text: base.text, hidden, html: await this.renderBaseline(this.manager, preview, stage, base.text) };
              if (preview.disposed || preview.stage !== stage || !(state.sideBySide || state.baselineWanted)) return;
            }
            // A baseline that cannot be rendered is posted empty: the page keeps the green bars.
            if (state.baseline.html !== undefined) baseline = { html: state.baseline.html, hunks };
          }
        }
      }
    }
    if (sideBySide) {
      this.postBaseline(preview, stage, baseline ?? { html: "", hunks: [] }, baseline !== undefined);
      // A click asks once: the card shows the baseline it got, and a later change closes the card.
      state.baselineWanted = false;
      if (!state.sideBySide) state.baseline = undefined;
    } else if (unavailable) {
      this.postBaseline(preview, stage, { html: "", hunks: [] }, false);
    }
    if (ranges.length === 0 && removed.length === 0 && !state.marksShown && enabled === state.enabledPosted) {
      return;
    }
    state.marksShown = ranges.length > 0 || removed.length > 0;
    state.enabledPosted = enabled;
    preview.probe.incomingPosts += 1;
    preview.probe.lastIncomingChanges = { enabled, ranges };
    fireAndForget(this.manager.host.logger, preview.postToPage({
      type: "previewIncomingChanges",
      enabled,
      ranges,
      removed,
      documentId: stage.activeDocumentIdentity,
      revision: revisionOfStage(stage),
      requestId: stage.requestId,
    }), "postToPage");
  }

  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-005
  /**
   * Tells the page the HEAD rendering and the hunks of the shown text (empty when nothing differs).
   * `available` is false, with an empty rendering and no hunk, when no comparison can be made for the
   * document: the file is not known to Git, its text at HEAD cannot be rendered, the workspace is not
   * trusted or the document is not a file.
   */
  private postBaseline(
    preview: PreviewSession,
    stage: NonNullable<PreviewSession["stage"]>,
    baseline: { html: string; hunks: ReturnType<typeof lineHunks> },
    available: boolean,
  ): void {
    preview.probe.baselinePosts += 1;
    preview.probe.lastBaseline = { hunks: baseline.hunks.length, htmlLength: baseline.html.length };
    fireAndForget(this.manager.host.logger, preview.postToPage({
      type: "previewBaselineDiff",
      html: baseline.html,
      hunks: baseline.hunks,
      available,
      documentId: stage.activeDocumentIdentity,
      revision: revisionOfStage(stage),
      requestId: stage.requestId,
    }), "postToPage");
  }

  /**
   * The state of a session, with the side-by-side choice of its panel taken once: a session a switch to
   * another root created starts with the choice its panel made. A new panel starts off.
   */
  private adopt(preview: PreviewSession): IncomingState {
    const state = preview.incoming;
    if (!state.sideBySideAdopted) {
      state.sideBySideAdopted = true;
      state.sideBySide = this.sideBySideChoices.get(preview.panel) ?? state.sideBySide;
    }
    return state;
  }

  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-006
  /** The side-by-side choice of the panel of `preview`: what a page it loads starts with. */
  public sideBySideChoice(preview: PreviewSession): boolean {
    return this.adopt(preview).sideBySide;
  }

  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-006
  /**
   * Switches the side-by-side diff on or off for a page and posts the baseline when it goes on. The
   * choice belongs to the panel: it is kept across the documents the panel shows.
   */
  public setSideBySide(preview: PreviewSession, on: boolean): void {
    const state = this.adopt(preview);
    state.sideBySide = on;
    this.sideBySideChoices.set(preview.panel, on);
    if (!on) state.baseline = undefined;
    else this.schedule(preview, 0);
  }

  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-042
  /** The page asks for the HEAD rendering once, to show the diff card of one block or removal. */
  public requestBaseline(preview: PreviewSession): void {
    preview.incoming.baselineWanted = true;
    this.schedule(preview, 0);
  }

  /** Posts again when the HEAD commit of the repository changes (commit, checkout, pull). */
  private watchBaseline(preview: PreviewSession, documentId: string, documentPath: string): void {
    const state = preview.incoming;
    if (state.watch?.path === documentPath) return;
    state.watch?.subscription.dispose();
    state.watch = undefined;
    const subscription = this.manager.host.vcs.watchHead(documentId, () => this.schedule(preview, 0));
    if (subscription) state.watch = { path: documentPath, subscription };
  }

  /** Posts the marks after `delay` (debounced). */
  public schedule(preview: PreviewSession, delay = INCOMING_CHANGES_DEBOUNCE_MS): void {
    if (preview.disposed) return;
    const state = preview.incoming;
    if (state.timer) clearTimeout(state.timer);
    state.timer = setTimeout(() => {
      state.timer = undefined;
      fireAndForget(this.manager.host.logger, this.post(preview), "Marking the incoming changes");
    }, delay);
  }

  /** Stops the timer and the HEAD watch of a preview. */
  public clear(preview: PreviewSession): void {
    const state = preview.incoming;
    if (state.timer) clearTimeout(state.timer);
    state.timer = undefined;
    state.watch?.subscription.dispose();
    state.watch = undefined;
  }
}
