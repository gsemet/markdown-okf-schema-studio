/**
 * The text at the last commit rendered like the page content, for the side-by-side diff of changed
 * blocks (CR 147). The render is the one of the preview itself (same engine, same sanitizer, same
 * resource policy); only the content container's inner HTML is kept.
 */

import { MAX_PATCH_CONTENT_LENGTH } from "../../core/preview/contentPatch";
import { contentOf } from "../../core/preview/pageParts";
import { renderPreviewDocument, type RenderStage } from "../../core/render/renderPipeline";
import type { PreviewManager } from "../previewManager";
import type { PreviewSession } from "../previewSession";
import { buildPreviewWebviewHtml } from "../webview";
import { pagePolicyRoot } from "./rendering";

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-005
/**
 * The sanitized inner HTML of the content container for `baseText`, its blocks numbered by the lines
 * of `baseText`, or undefined when it cannot be rendered, is too large or would carry a script.
 * `shown` is the stage the page shows: the baseline takes its document, identity, paths and list of
 * hidden comments.
 */
export async function renderBaselineContent(
  manager: PreviewManager,
  preview: PreviewSession,
  shown: RenderStage,
  baseText: string,
): Promise<string | undefined> {
  const { host } = manager;
  let result;
  try {
    result = await renderPreviewDocument({
      document: {
        uri: { scheme: "file", fsPath: shown.activeDocumentPath },
        languageId: "markdown",
        getText: () => baseText,
      },
      revision: shown.activeDocumentRevision,
      workspaceRoot: preview.workspaceRoot,
      restrictedReads: preview.restrictedReads,
      requestId: shown.requestId,
      documentIdentity: shown.activeDocumentIdentity,
      isWorkspaceTrusted: () => host.workspace.trusted,
      allowUntrusted: true,
      plantUmlJarPath: preview.plantUmlConfiguration.jarPath,
      plantUmlEngine: manager.plantUml.engineFor(preview),
      // @implements_req SwRS-MDOKFSTUDIO-REVIEW-024
      ...(shown.hiddenComments ? { hiddenComments: shown.hiddenComments } : {}),
      ...(host.capabilities.processes ? { plantUmlProcesses: host.processes } : {}),
      renderSource: host.previewRenderer?.render,
      files: host.files,
    });
  } catch {
    return undefined;
  }
  try {
    const page = await buildPreviewWebviewHtml(
      host.files,
      result.htmlChunks ? undefined : result.html,
      result.stage.outputDirectory,
      preview.panel.assets,
      manager.rendering.runtimeContext(result.stage),
      pagePolicyRoot(preview),
      undefined,
      preview.configuration.maxContentWidth,
      [],
      "host",
      preview.restrictedReads,
      result.htmlChunks
        ? { chunks: result.htmlChunks, blankRunsHtml: result.blankRunsHtml ?? "" }
        : undefined,
    );
    // The content comes from the parts of the page: the page itself is not put together.
    const inner = contentOf(page);
    if (inner === undefined || inner.length > MAX_PATCH_CONTENT_LENGTH) return undefined;
    // The page runtime and the nonce belong to the page shell; content that carries either is not used.
    return /nonce\s*=|<script/iu.test(inner) ? undefined : inner;
  } finally {
    result.stage.dispose();
  }
}
