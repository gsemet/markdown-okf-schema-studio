/**
 * The view state controller: how the reader looks at the page, never the document. It records the
 * page's scroll and disclosure state, keeps the reader's choices (theme mode, view preferences,
 * edit and palette mode, closed warning banners), follows the host's color theme and handles the
 * Refresh button. None of these messages edit the document.
 */

import { isPaletteMode } from "../../core/configuration/editingConfiguration";
import type { PageStateMessageUnion } from "../../core/protocol/pageToHost";
import { isPreviewThemeMode } from "../../core/state/previewTheme";
import { parsePreviewPanelState } from "../../core/state/previewState";
import type { PreviewPanel } from "../../host-api/previewPanel";
import type { PreviewRuntimeContext } from "../../core/protocol/bootContext";
import type { PageMessageRouter } from "../pageMessages";
import type { PreviewManager } from "../previewManager";
import type { PreviewSession } from "../previewSession";
import { isDocumentEligible, revisionOfStage } from "../sessionDocuments";
import { fireAndForget } from "../../host-api/logger";

type CarriedView = NonNullable<PreviewRuntimeContext["carriedView"]>;

/** The page's view state and the reader's choices. */
export class ViewStateController {
  /** Per panel, so it outlives a session that is replaced in the same panel (like the histories). */
  private readonly carried = new WeakMap<PreviewPanel, CarriedView>();

  public constructor(private readonly manager: PreviewManager) {}

  /** Registers the handlers of the page's view messages. */
  public register(router: PageMessageRouter): void {
    const { manager } = this;
    // @implements_req SwRS-MDOKFSTUDIO-WORK-027
    // @implements_req SwRS-MDOKFSTUDIO-TRUST-003
    // @implements_req SwRS-MDOKFSTUDIO-REVIEW-035
    // A view preference only changes how the preview looks (workspace state, no document edit); the
    // value is validated by the protocol.
    router.on("previewViewPreferenceChanged", (message, preview) => {
      manager.choices.setViewPreference(message.preference, message.value);
      if (message.preference === "incomingChanges") {
        manager.incoming.schedule(preview, 0);
      }
    });
    // @implements_req SwRS-MDOKFSTUDIO-REVIEW-005
    // The side-by-side diff is a view of the page like the preferences above: no document edit; the
    // baseline is posted for a trusted, tracked file only.
    router.on("previewSideBySideChanged", (message, preview) => {
      manager.incoming.setSideBySide(preview, message.on);
    });
    // @implements_req SwRS-MDOKFSTUDIO-REVIEW-042
    // A click on a change bar or a removed-lines marker asks for the HEAD rendering, once.
    router.on("previewBaselineRequested", (_message, preview) => {
      manager.incoming.requestBaseline(preview);
    });
    // @implements_req SwRS-MDOKFSTUDIO-TRUST-001
    // The palette mode is a workspace choice like the edit mode: it changes buttons only, never the
    // rendering, so it is saved from the page whatever the trust.
    router.on("previewPaletteModeChanged", (message) => {
      if (isPaletteMode(message.mode)) {
        fireAndForget(manager.host.logger, manager.choices.setPaletteMode(message.mode), "setPaletteMode");
      }
    });
    // @implements_req SwRS-MDOKFSTUDIO-MYST-019
    // CR 050: the warning banner. Opening the Problems view and closing the banner edit nothing.
    router.on("previewShowProblems", () =>
      manager.host.ui.showProblems());
    router.on("previewWarningBannerClosed", (message, preview) => {
      manager.choices.dismissedWarningBanners.set(preview.documentUri, message.key);
    });
    // @implements_req SwRS-MDOKFSTUDIO-WORK-027
    router.on("previewThemeModeChanged", (message) => {
      if (isPreviewThemeMode(message.previewThemeMode)) {
        manager.choices.setPreviewThemeMode(message.previewThemeMode);
      }
    });
    router.on("previewEditModeChanged", (message, preview) => {
      if (typeof message.editMode === "boolean") {
        manager.choices.setEditMode(message.editMode, preview.mode);
      }
    });
    // The remaining page-state messages each report the page's scroll state first.
    router.on("previewState", (message, preview) => {
      this.recordPreviewState(preview, message);
    });
    // @implements_req SwRS-MDOKFSTUDIO-EDIT-009
    // @implements_req SwRS-MDOKFSTUDIO-WORK-008
    router.on("previewRefresh", (value, preview) => {
      this.recordPreviewState(preview, value);
      if (preview.document) {
        manager.prepareRefresh(preview);
        fireAndForget(manager.host.logger, manager.rendering.refreshPreviewDocument(preview, preview.document), "refreshPreviewDocument");
      }
    });
  }

  // @implements_req SwRS-MDOKFSTUDIO-WORK-021
  /** Records the scroll and disclosure state a page message reports. */
  public recordPreviewState(preview: PreviewSession, message: PageStateMessageUnion): void {
    const stage = preview.stage;
    if (!stage) {
      return;
    }
    const state = parsePreviewPanelState({
      documentId: message.documentId,
      sourceFile: stage.activeDocumentPath,
      sourceLine: message.sourceLine ?? message.line,
      scrollTop: message.scrollTop,
      focusedBlockId: message.focusedBlockId,
      selectedText: message.selectedText,
      openDisclosures: message.openDisclosures,
      descriptionsCollapsed: message.descriptionsCollapsed ?? preview.state?.descriptionsCollapsed,
    });
    if (!state || state.documentId !== preview.documentUri) {
      return;
    }
    preview.state = state;
    preview.states.set(preview.documentUri, state);
    this.carryFromMessage(preview, message);
    // @implements_req SwRS-MDOKFSTUDIO-FM-005
    // The workspace choice follows the reader's press only, never a state the page merely reports.
    if (message.viewToggle === "descriptions" && typeof state.descriptionsCollapsed === "boolean") {
      this.manager.choices.recordCollapsedDescriptions(preview.documentUri, state.descriptionsCollapsed);
    }
  }

  // @implements_req SwRS-MDOKFSTUDIO-FM-021
  /** The panel's carried display choices, in memory only; undefined before the page reported any. */
  public carriedViewOf(panel: PreviewPanel): CarriedView | undefined {
    return this.carried.get(panel);
  }

  // @implements_req SwRS-MDOKFSTUDIO-FM-021
  /** Keeps the state the page shows, each control apart, for the next page of the panel. */
  private carryFromMessage(preview: PreviewSession, message: PageStateMessageUnion): void {
    const { descriptionsCollapsed, frontmatterCollapsed } = message;
    if (typeof descriptionsCollapsed !== "boolean" && typeof frontmatterCollapsed !== "boolean") {
      return;
    }
    this.carried.set(preview.panel, {
      ...this.carried.get(preview.panel),
      ...(typeof descriptionsCollapsed === "boolean" ? { descriptionsCollapsed } : {}),
      ...(typeof frontmatterCollapsed === "boolean" ? { frontmatterCollapsed } : {}),
    });
  }

  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-027
  /** Tells the page whether the gray comment chips show. Stale ids are dropped by the page. */
  public postShowComments(preview: PreviewSession): void {
    const stage = preview.stage;
    if (preview.disposed || !stage) return;
    fireAndForget(this.manager.host.logger, preview.postToPage({
      type: "previewShowComments",
      showComments: preview.configuration.showComments,
      documentId: stage.activeDocumentIdentity,
      revision: revisionOfStage(stage),
      requestId: stage.requestId,
    }), "postToPage");
  }

  // @implements_req SwRS-MDOKFSTUDIO-EDIT-054
  /**
   * Gives the page the text of the document of the render it reports ready for, so a copied
   * selection can be cut from the source. Nothing is posted for a render that is no longer the
   * current stage.
   */
  public postSourceText(preview: PreviewSession, readyRequestId: number): void {
    const stage = preview.stage;
    if (preview.disposed || !stage || stage.requestId !== readyRequestId) return;
    fireAndForget(this.manager.host.logger, preview.postToPage({
      type: "previewSourceText",
      text: stage.sourceText,
      documentId: stage.activeDocumentIdentity,
      revision: revisionOfStage(stage),
      requestId: stage.requestId,
    }), "postToPage");
  }

  // @implements_req SwRS-MDOKFSTUDIO-PREVIEW-027
  /** The host's color theme changed: the page re-themes at once, the render follows. */
  public notifyTheme(preview: PreviewSession): void {
    const { manager } = this;
    preview.probe.themeChanges += 1;
    const stage = preview.stage;
    if (stage) {
      fireAndForget(this.manager.host.logger, preview.postToPage({
        type: "themeChanged",
        themeKind: manager.host.theme.kind,
        documentId: stage.activeDocumentIdentity,
        revision: revisionOfStage(stage),
        requestId: stage.requestId,
      }), "postToPage");
    }
    if (preview.document && isDocumentEligible(preview.document)) {
      // The page re-themes itself at once; the render with the new theme waits for an open editor.
      // A first page still on its way gets the theme itself, at its boot or with its ready answer.
      const document = preview.document;
      manager.rendering.renderUnlessFirstPageComes(preview, () => {
        manager.edits.deferWhileEditing(preview, "theme-render", () => {
          if (!preview.disposed) fireAndForget(manager.host.logger, manager.rendering.refreshPreviewDocument(preview, document), "refreshPreviewDocument");
        });
      });
    }
  }
}
