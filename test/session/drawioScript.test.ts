/**
 * The draw.io script is loaded by a page that holds a drawing, whichever way the drawing was
 * written (fence, directive, image link), and by no other page: the real render pipeline writes
 * the page, the page builder adds the scripts the registry asks for.
 */
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { test } from "node:test";

import { renderPreviewDocument } from "../../src/core/render/renderPipeline";
import type { AssetResolver } from "../../src/host-api/assetResolver";
import { createNodeFileSystem } from "../../src/node-services/nodeFileSystem";
import { buildPreviewWebviewHtml } from "../../src/session/webview";
import { pageText } from "../../src/core/preview/pageParts";

const assets: AssetResolver = {
  cspSource: "vscode-webview://csp",
  resourceUri: (resource) => `vscode-webview://res${resource}`,
  bundleUri: (...segments) => `vscode-webview://bundle/${segments.join("/")}`,
};

const SCENE = '<mxGraphModel><root><mxCell id="0"/><mxCell id="1" parent="0"/></root></mxGraphModel>';
const ATTRIBUTE = "data-sphinx-preview-drawio";

/** The `<script>` tags of the draw.io bundle in the page built for `markdown`. */
async function drawioScripts(markdown: string): Promise<string[]> {
  const workspace = fs.mkdtempSync(path.join(os.tmpdir(), "studio-drawio-script-"));
  try {
    fs.writeFileSync(path.join(workspace, "a.drawio"), SCENE);
    const documentPath = path.join(workspace, "doc.md");
    const rendered = await renderPreviewDocument({
      files: createNodeFileSystem(),
      document: { uri: { scheme: "file", fsPath: documentPath }, languageId: "markdown", version: 1, getText: () => markdown },
      workspaceRoot: workspace,
      requestId: 1,
      isWorkspaceTrusted: () => true,
      plantUmlEngine: "builtin",
    });
    const html = pageText(await buildPreviewWebviewHtml(createNodeFileSystem(), rendered.html, workspace, assets, undefined, workspace, undefined, undefined, [], "builtin"));
    return html.match(new RegExp(`<script[^>]*${ATTRIBUTE}[^>]*></script>`, "gu")) ?? [];
  } finally {
    fs.rmSync(workspace, { recursive: true, force: true });
  }
}

const FENCE = `\`\`\`drawio\n${SCENE}\n\`\`\`\n`;

// @tests_req SwRS-MDOKFSTUDIO-DIAG-028#S1
test("a page holding a draw.io fence, directive or image link loads the draw.io script once, as a classic deferred script", async () => {
  const pages: ReadonlyArray<readonly [form: string, markdown: string]> = [
    ["fence", `# T\n\n${FENCE}`],
    ["directive", "# T\n\n```{drawio} a.drawio\n```\n"],
    ["directive with its scene as body", `# T\n\n\`\`\`{drawio}\n${SCENE}\n\`\`\`\n`],
    ["image link", "# T\n\n![A drawing](a.drawio)\n"],
    ["several drawings", `# T\n\n${FENCE}\n![A drawing](a.drawio)\n\n\`\`\`{drawio} a.drawio\n\`\`\`\n`],
    ["a drawing in an admonition", `# T\n\n:::{note}\n${FENCE}\n:::\n`],
  ];
  for (const [form, markdown] of pages) {
    const tags = await drawioScripts(markdown);
    assert.equal(tags.length, 1, form);
    assert.match(tags[0]!, /src="vscode-webview:\/\/bundle\/drawioPreview\.js"/u, form);
    assert.match(tags[0]!, / defer /u, form);
    assert.doesNotMatch(tags[0]!, /type="module"/u, `${form}: a classic script`);
    assert.match(tags[0]!, /nonce="[^"]+"/u, form);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-028#S1
test("a page without a drawing loads no draw.io script, even when it speaks of one", async () => {
  const pages: ReadonlyArray<readonly [form: string, markdown: string]> = [
    ["plain text", "# T\n\nNothing to draw.\n"],
    ["a Mermaid diagram", "# T\n\n```mermaid\nflowchart LR\n  A --> B\n```\n"],
    ["the word in a code block", "# T\n\n```text\n```drawio\n```\n"],
    ["a plain .drawio.svg image", "# T\n\n![Exported](a.drawio.svg)\n"],
    ["a plain .drawio.png image", "# T\n\n![Exported](a.drawio.png)\n"],
    ["an image link inside a sentence", "# T\n\nSee ![the drawing](a.drawio) in the text.\n"],
    ["a text link to the file", "# T\n\nOpen [the drawing](a.drawio).\n"],
  ];
  for (const [form, markdown] of pages) assert.deepEqual(await drawioScripts(markdown), [], form);
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-028#S1
test("an Excalidraw figure loads no draw.io script, and a draw.io figure no Excalidraw one", async () => {
  const excalidraw = `# T\n\n\`\`\`excalidraw\n${JSON.stringify({ type: "excalidraw", version: 2, elements: [] })}\n\`\`\`\n`;
  assert.deepEqual(await drawioScripts(excalidraw), []);
  const workspace = fs.mkdtempSync(path.join(os.tmpdir(), "studio-drawio-script-"));
  try {
    const rendered = await renderPreviewDocument({
      files: createNodeFileSystem(),
      document: { uri: { scheme: "file", fsPath: path.join(workspace, "doc.md") }, languageId: "markdown", version: 1, getText: () => `# T\n\n${FENCE}` },
      workspaceRoot: workspace,
      requestId: 1,
      isWorkspaceTrusted: () => true,
      plantUmlEngine: "builtin",
    });
    const html = pageText(await buildPreviewWebviewHtml(createNodeFileSystem(), rendered.html, workspace, assets, undefined, workspace, undefined, undefined, [], "builtin"));
    assert.equal(html.includes("data-sphinx-preview-excalidraw"), false);
  } finally {
    fs.rmSync(workspace, { recursive: true, force: true });
  }
});
