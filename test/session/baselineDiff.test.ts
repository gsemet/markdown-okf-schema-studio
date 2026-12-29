/** The text at HEAD rendered for the side-by-side diff (CR 147): the real render and sanitizer. */
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { test } from "node:test";

import { extractMainContent, parsedPageCount, wholePageBuiltCount } from "../../src/core/preview/contentPatch";
import { pageText } from "../../src/core/preview/pageParts";
import { joinedRenderCount } from "../../src/core/render/chunkedContent";
import { renderPreviewDocument } from "../../src/core/render/renderPipeline";
import { createNodeFileSystem } from "../../src/node-services/nodeFileSystem";
import { renderBaselineContent } from "../../src/session/features/baselineDiff";
import { buildPreviewWebviewHtml } from "../../src/session/webview";
import { fakeAssetResolver } from "../shared/fakeAssets";
import { documentOf, sections } from "../core/render/incrementalCorpus";

const stage: any = {
  activeDocumentPath: "/ws/doc.md",
  activeDocumentIdentity: "file:///ws/doc.md",
  activeDocumentRevision: 4,
  requestId: 9,
};

function stubs() {
  const manager: any = {
    host: { capabilities: { processes: false }, workspace: { trusted: true }, previewRenderer: undefined, files: createNodeFileSystem() },
    plantUml: { engineFor: () => "builtin" },
    rendering: {
      runtimeContext: (headStage: any) => ({
        documentId: headStage.activeDocumentIdentity,
        revision: headStage.activeDocumentRevision,
        requestId: headStage.requestId,
        activeSourceFile: headStage.activeDocumentPath,
      }),
    },
  };
  const preview: any = {
    workspaceRoot: "/ws",
    restrictedReads: false,
    plantUmlConfiguration: {},
    configuration: {},
    panel: { assets: fakeAssetResolver({ cspSource: "vscode-resource:", url: (filePath) => `vscode-resource:${filePath}` }) },
  };
  return { manager, preview };
}

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-005#S1
test("CR147: the HEAD text is rendered as the content of the page, its blocks numbered by the lines of that text", async () => {
  const { manager, preview } = stubs();
  const html = await renderBaselineContent(manager, preview, stage, "# Title\n\nOld paragraph.\n\n- one\n- two\n");
  assert.ok(html !== undefined);
  assert.doesNotMatch(html, /<html|<main|<body/u, "only the inner HTML of the content container");
  assert.match(html, /<h1[^>]*data-line="1"[^>]*>/u);
  assert.match(html, /<p[^>]*data-line="3"[^>]*>Old paragraph\.<\/p>/u);
  assert.match(html, /data-sphinx-source-line="3"/u);
  assert.doesNotMatch(html, /nonce\s*=|<script/iu);
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-005#S2
test("CR147: raw scripts of the HEAD text never reach the page", async () => {
  const { manager, preview } = stubs();
  const html = await renderBaselineContent(manager, preview, stage, "Text\n\n<script>alert(1)</script>\n\nAfter\n");
  assert.ok(html === undefined || !/<script/iu.test(html));
});

// @tests_req SwRS-MDOKFSTUDIO-TRUST-017#S1
test("CR251: in Restricted Mode the HEAD text shows an image of the workspace folder outside the document folder", async () => {
  const sandbox = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "baseline-readonly-")));
  try {
    const guide = path.join(sandbox, "ws", "docs", "guide");
    fs.mkdirSync(guide, { recursive: true });
    fs.mkdirSync(path.join(sandbox, "ws", "images"));
    fs.writeFileSync(path.join(sandbox, "ws", "images", "x.png"), "png");
    const { manager, preview } = stubs();
    manager.host.workspace.trusted = false;
    preview.restrictedReads = true;
    preview.workspaceRoot = guide;
    preview.workspaceFolder = { path: path.join(sandbox, "ws") };
    const readOnlyStage = { ...stage, activeDocumentPath: path.join(guide, "doc.md") };
    const html = await renderBaselineContent(manager, preview, readOnlyStage, "![x](../../images/x.png)\n");
    assert.ok(html !== undefined);
    assert.ok(html.includes(`src="vscode-resource:${path.join(sandbox, "ws", "images", "x.png")}"`), html);
  } finally {
    fs.rmSync(sandbox, { recursive: true, force: true });
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-005#S1
test("CR632: the baseline of a long document, taken from the parts of its page, equals the one taken from the whole page", async () => {
  const { manager, preview } = stubs();
  const baseText = documentOf(sections(120));
  const html = await renderBaselineContent(manager, preview, stage, baseText);
  assert.ok(html !== undefined);

  // The same render, built as one whole page (no chunks) and read the way it was before.
  const rendered = await renderPreviewDocument({
    document: { uri: { scheme: "file", fsPath: stage.activeDocumentPath }, languageId: "markdown", getText: () => baseText },
    revision: stage.activeDocumentRevision,
    workspaceRoot: preview.workspaceRoot,
    restrictedReads: preview.restrictedReads,
    requestId: stage.requestId,
    documentIdentity: stage.activeDocumentIdentity,
    isWorkspaceTrusted: () => true,
    allowUntrusted: true,
    plantUmlEngine: "builtin",
    files: manager.host.files,
  });
  try {
    assert.ok(rendered.htmlChunks && rendered.htmlChunks.length > 1, "the document is rendered by chunks");
    const whole = await buildPreviewWebviewHtml(
      manager.host.files, rendered.html, rendered.stage.outputDirectory, preview.panel.assets,
      manager.rendering.runtimeContext(rendered.stage), "/ws", undefined, preview.configuration.maxContentWidth, [], "host", false,
    );
    assert.equal(whole.parts?.body && typeof whole.parts.body === "string", true, "built without chunks, the page keeps one body");
    assert.equal(html, extractMainContent(pageText(whole))?.inner);
  } finally {
    rendered.stage.dispose();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-005#S1
test("CR632: the baseline of a chunked document parses no whole page and puts none together", async () => {
  const { manager, preview } = stubs();
  const parsed = parsedPageCount();
  const built = wholePageBuiltCount();
  const html = await renderBaselineContent(manager, preview, stage, documentOf(sections(120)));
  assert.ok(html !== undefined);
  // Each chunk the sanitizer meets for the first time is parsed once, in its own small tree: the
  // pages counted here are whole pages, of which a baseline of a chunked document has none.
  assert.equal(wholePageBuiltCount() - built, 0, "whole pages put together for the baseline: 0");
  assert.equal(parsedPageCount() - parsed, 0, "whole pages parsed for the baseline: 0");
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-015#S21
test("CR-726 C6: the baseline of a chunked document does not put its HTML together", async () => {
  const { manager, preview } = stubs();
  const joins = joinedRenderCount();
  const html = await renderBaselineContent(manager, preview, stage, documentOf(sections(120)));
  assert.ok(html !== undefined);
  assert.match(html, /Body paragraph 120 /u, "the baseline holds the last chunk");
  assert.equal(joinedRenderCount(), joins);
});
