/**
 * The edit of the text of a box or of an arrow of a Mermaid diagram from the preview (CR 753): the page
 * names the element, the planner (`core/comments/diagramTextEdit.ts`) writes the label and keeps the
 * threads on the element, and the document store applies both as one undo step.
 */

import { planDiagramText } from "../../core/comments/diagramTextEdit";
import { STALE_REQUEST } from "../../core/protocol/staleRequest";
import type { PageMessageOf } from "../../core/protocol/pageToHost";
import type { PageMessageRouter } from "../pageMessages";
import type { PreviewManager } from "../previewManager";
import type { PreviewSession } from "../previewSession";
import { applyWrittenEdits, currentPreviewDocument } from "../sessionDocuments";

const EDIT_OPEN = "Save or cancel the open Markdown edit before editing a diagram text.";
const NOT_APPLIED = "VS Code could not apply the diagram edit.";

export class DiagramTextEditController {
  public constructor(private readonly manager: PreviewManager) {}

  public register(router: PageMessageRouter): void {
    router.on("previewDiagramTextEdit", (message, preview) =>
      this.manager.edits.trackPendingSave(preview, this.handle(preview, message)));
  }

  // @implements_req SwRS-MDOKFSTUDIO-EDIT-142
  // @implements_req SwRS-MDOKFSTUDIO-EDIT-009
  private async handle(preview: PreviewSession, message: PageMessageOf<"previewDiagramTextEdit">): Promise<void> {
    const answer = (result: { ok: true; unchanged?: boolean } | { ok: false; reason: string }): void =>
      this.manager.requests.postHostResult(preview, message, result);
    if (preview.edits.active) {
      answer({ ok: false, reason: EDIT_OPEN });
      return;
    }
    try {
      const document = currentPreviewDocument(preview, message);
      const plan = document && await planDiagramText(document.getText(), message);
      // The plan takes time: the document it was made on must still be the one the page shows.
      if (!document || !plan || currentPreviewDocument(preview, message) !== document) {
        answer({ ok: false, reason: STALE_REQUEST });
        return;
      }
      // A block editor can have opened while the edit was planned: its lines must not move under it.
      if (preview.edits.active) {
        answer({ ok: false, reason: EDIT_OPEN });
        return;
      }
      if ("refused" in plan) {
        answer({ ok: false, reason: plan.refused });
        return;
      }
      if (plan.edits.length === 0) {
        // No render follows: the page must not wait for one.
        answer({ ok: true, unchanged: true });
        return;
      }
      const applied = await applyWrittenEdits(this.manager.host.documents, document, plan.edits, { ownUndoStep: true });
      answer(applied ? { ok: true } : { ok: false, reason: NOT_APPLIED });
    } catch (error) {
      // A read-only file rejects with its reason (see `applyWrittenEdits`).
      answer({ ok: false, reason: error instanceof Error ? error.message : String(error) });
    }
  }
}
