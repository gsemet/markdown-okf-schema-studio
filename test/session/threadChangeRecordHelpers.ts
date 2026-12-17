/**
 * The record of a shown page as a render builds it (CR-632): the tests of the record that follows a
 * comment action give the preview a real record, and compare it afterwards with the record a render of
 * the new text builds.
 */

import { createNodeFileSystem } from "../../src/node-services/nodeFileSystem";
import { withPageStatus } from "../../src/core/preview/pageParts";
import { renderPreviewDocument, type PreviewDiagnostic } from "../../src/core/render/renderPipeline";
import { buildPreviewWebviewHtml, type PreviewWebviewResult } from "../../src/session/webview";
import { fakeAssetResolver } from "../shared/fakeAssets";
import { FILE, root, type fixture } from "./threadChangeFixture";

type Fixture = ReturnType<typeof fixture>;

const assets = fakeAssetResolver({ cspSource: "vscode-resource:", url: (filePath) => `vscode-resource:${filePath}` });

/**
 * What a render of `text` builds as the record of the page (the page of a session whose status is
 * "success"), the revision of the document being `revision`.
 */
export async function renderedRecord(
  f: Fixture, text: string, revision: number, requestId = 1, diagnostics: PreviewDiagnostic[] = [],
): Promise<PreviewWebviewResult> {
  const files = createNodeFileSystem();
  const rendered = await renderPreviewDocument({
    document: { uri: { scheme: "file", fsPath: FILE }, languageId: "markdown", getText: () => text },
    revision,
    workspaceRoot: root,
    restrictedReads: false,
    requestId,
    documentIdentity: f.document.id,
    isWorkspaceTrusted: () => true,
    allowUntrusted: true,
    plantUmlEngine: "builtin",
    files,
  });
  try {
    const context = { documentId: f.document.id, revision, requestId, activeSourceFile: FILE };
    const built = await buildPreviewWebviewHtml(
      files, rendered.html, rendered.stage.outputDirectory, assets, context, root, undefined, undefined, [], "builtin", false,
      rendered.htmlChunks ? { chunks: rendered.htmlChunks, blankRunsHtml: rendered.blankRunsHtml ?? "" } : undefined,
    );
    return { ...withPageStatus(built, "success", undefined, [...rendered.diagnostics, ...diagnostics]), diagnostics: [...built.diagnostics, ...rendered.diagnostics, ...diagnostics] };
  } finally {
    rendered.stage.dispose();
  }
}
