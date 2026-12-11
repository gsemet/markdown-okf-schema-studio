/**
 * The mode of the Studio, host side: the edit policy a session starts with, what the boot context
 * tells the page about it, and the change of mode at run time. The enforcement itself is the
 * page-message gate (`pageMessages.ts`, `modeGate.ts`); the page only shows what the mode allows.
 * The VS Code host never changes the defaults, so its sessions stay read-write and its pages' boot
 * context does not change.
 */

import {
  DEFAULT_STUDIO_MODE,
  type HiddenControl,
  modeAllowsEditing,
  type StudioMode,
} from "../core/protocol/studioMode";
import { fireAndForget } from "../host-api/logger";
import type { ToolbarState } from "./features/pageLoadState";
import type { PreviewManager } from "./previewManager";
import type { PreviewSession } from "./previewSession";
import { revisionOfStage } from "./sessionDocuments";

/** Why a change of mode was refused: the typed text of the open block could not be written in time. */
export const MODE_FLUSH_FAILED = "The text typed in the open block could not be written in time; the mode did not change.";

/** The mode and hidden controls of the sessions of a manager. */
export class StudioController {
  /** The mode a new session starts in (a host sets it before it creates a session). */
  public initialMode: StudioMode = DEFAULT_STUDIO_MODE;
  /** The controls a new session hides from its page. */
  public initialHiddenControls: readonly HiddenControl[] = [];

  public constructor(private readonly manager: PreviewManager) {}

  /**
   * The boot context fields of a page about to be built for `preview`, and the mode that build
   * carries. A read-write Studio with no hidden control adds nothing: the VS Code page is unchanged.
   */
  public bootFields(preview: PreviewSession): Pick<ToolbarState, "studioMode" | "hiddenControls" | "warningsInProblems"> {
    preview.page.bootedMode = preview.mode;
    return {
      ...(preview.mode !== DEFAULT_STUDIO_MODE ? { studioMode: preview.mode } : {}),
      ...(preview.hiddenControls.length > 0 ? { hiddenControls: preview.hiddenControls } : {}),
      ...(preview.hiddenControls.includes("problems") ? { warningsInProblems: false } : {}),
    };
  }

  // @implements_req SwRS-MDOKFSTUDIO-BLOCK-287
  /**
   * Changes the mode of a session, and tells its loaded page without a reload. Leaving read-write
   * first writes the typed text of the open block (`flushSession`), then has the page save and close
   * its editors (`flushPageEdits`), both while the session is still read-write so that the final
   * save is not refused; only then does the mode apply and the page leave edit mode. When the typed
   * text does not reach the document within the flush bound the change is refused, the mode stays
   * and the typed text is kept.
   */
  public async setMode(preview: PreviewSession, mode: StudioMode): Promise<void> {
    if (preview.disposed || preview.mode === mode) return;
    if (modeAllowsEditing(preview.mode) && !modeAllowsEditing(mode)) {
      if (!(await this.manager.edits.flushSession(preview))) throw new Error(MODE_FLUSH_FAILED);
      await this.manager.edits.flushPageEdits(preview);
    }
    if (preview.disposed) return;
    preview.mode = mode;
    await this.postMode(preview);
  }

  /** Tells the page the session's mode; nothing is sent while no page is up (its boot context carries it). */
  public postMode(preview: PreviewSession): PromiseLike<boolean> {
    const stage = preview.stage;
    if (preview.disposed || !stage) return Promise.resolve(false);
    return preview.postToPage({
      type: "previewMode",
      documentId: stage.activeDocumentIdentity,
      revision: revisionOfStage(stage),
      requestId: stage.requestId,
      mode: preview.mode,
    });
  }

  /**
   * A page reported ready: when the mode changed after the html it loaded was built, the message
   * that told it may have come too early to be heard, so it is sent again.
   */
  public syncAfterReady(preview: PreviewSession): void {
    if (preview.page.bootedMode === preview.mode) return;
    fireAndForget(this.manager.host.logger, this.postMode(preview), "postToPage");
  }
}
