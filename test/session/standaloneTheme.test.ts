/**
 * The theme of a page the builder writes (`src/session/webview.ts`): a resolver in inline mode gets
 * the token sets and the body class of the host's theme kind, a resolver that serves its bundles by
 * URL gets neither, and a page built for another theme kind keeps the shell of the loaded one.
 */
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { after, test } from "node:test";

import { planContentPatch, shellKey } from "../../src/core/preview/contentPatch";
import { renderPreviewDocument } from "../../src/core/render/renderPipeline";
import type { AssetResolver } from "../../src/host-api/assetResolver";
import { createNodeFileSystem } from "../../src/node-services/nodeFileSystem";
import { buildPreviewWebviewHtml } from "../../src/session/webview";
import { pageText } from "../../src/core/preview/pageParts";

const workspace = fs.mkdtempSync(path.join(os.tmpdir(), "studio-standalone-theme-"));
after(() => fs.rmSync(workspace, { recursive: true, force: true }));

const urls: AssetResolver = {
  cspSource: "https://files.example",
  resourceUri: (filePath) => `https://files.example/${path.basename(filePath)}`,
  bundleUri: (...segments) => `https://bundle.example/${segments.join("/")}`,
};
const inline: AssetResolver = { ...urls, inlineBundles: true };

async function built(assets: AssetResolver, themeKind: number | undefined): Promise<string> {
  const documentPath = path.join(workspace, "doc.md");
  const rendered = await renderPreviewDocument({
    files: createNodeFileSystem(),
    document: { uri: { scheme: "file", fsPath: documentPath }, languageId: "markdown", version: 1, getText: () => "# Title\n\nText.\n" },
    workspaceRoot: workspace,
    requestId: 1,
    isWorkspaceTrusted: () => true,
    plantUmlEngine: "builtin",
  });
  const context = {
    documentId: "file:///doc.md", revision: 1, requestId: 1, activeSourceFile: documentPath,
    ...(themeKind === undefined ? {} : { themeKind }),
  };
  return pageText(await buildPreviewWebviewHtml(createNodeFileSystem(), rendered.html, workspace, assets, context, workspace, undefined, undefined, [], "builtin"));
}

const bodyClass = (html: string): string | undefined => /<body[^>]*\sclass="([^"]*)"/u.exec(html)?.[1];

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-033#S2
test("the page of an inline resolver carries the theme of the host's theme kind", async () => {
  for (const [kind, themeClass] of [[1, "vscode-light"], [2, "vscode-dark"], [3, "vscode-dark"], [4, "vscode-light"], [undefined, "vscode-light"]] as const) {
    const html = await built(inline, kind);
    assert.ok((bodyClass(html) ?? "").split(/\s+/u).includes(themeClass), `kind ${kind}: ${bodyClass(html)}`);
    const nonce = /<style nonce="([^"]+)" data-studio-theme-tokens>/u.exec(html)?.[1];
    assert.ok(nonce, "the token sets are in a style element with the nonce of the page");
    assert.ok(html.includes(`'nonce-${nonce}'`), "the policy allows that nonce");
    assert.doesNotMatch(html, /<body[^>]*\sstyle=/u, "no style attribute on body");
  }
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-033#S4
test("the page of a resolver that serves bundles by URL has no standalone theme", async () => {
  const html = await built(urls, 2);
  assert.doesNotMatch(html, /data-studio-theme-tokens/u);
  assert.doesNotMatch(bodyClass(html) ?? "", /vscode-(light|dark)/u);
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-034#S2
test("a page built for another theme kind has the shell of the loaded page, so the render is patched in place", async () => {
  const light = await built(inline, 1);
  const dark = await built(inline, 2);
  assert.notEqual(light, dark, "the two pages differ in their text");
  assert.ok(shellKey(light));
  assert.equal(shellKey(dark), shellKey(light), "the theme is not part of the shell");
  assert.ok(planContentPatch(light, dark), "a patch is planned, not a full load");
  // What is not the theme is still part of the shell.
  assert.notEqual(shellKey(light.replace("<main", "<section><main")), shellKey(light));
});
