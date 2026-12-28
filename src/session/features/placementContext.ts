import type { SourceRenderInput } from "../../core/render/renderPipeline";
import type { PreviewSession } from "../previewSession";

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-076
/**
 * What the placement check of a new comment renders with: what the shown page was rendered with (the
 * source path of the shown stage, the workspace root, the restricted reads, and the MyST extensions
 * and hidden comments the shown render used, kept on the stage), so that the check compares the pages
 * the preview shows and a creation under a `conf.py` with extensions is applied in place. Plain data.
 * Undefined: no page is shown.
 */
export function placementInputOf(preview: PreviewSession): Omit<SourceRenderInput, "text"> | undefined {
  const stage = preview.stage;
  if (!stage) return undefined;
  return {
    documentPath: stage.activeDocumentPath,
    workspaceRoot: preview.workspaceRoot,
    restrictedReads: preview.restrictedReads === true,
    // The extensions the shown render used, not a `conf.py` read again.
    ...(stage.enabledMystExtensions ? { enabledMystExtensions: stage.enabledMystExtensions } : {}),
    // @implements_req SwRS-MDOKFSTUDIO-REVIEW-024
    // The list of the shown render, not the current setting.
    ...(stage.hiddenComments ? { hiddenComments: stage.hiddenComments } : {}),
  };
}
