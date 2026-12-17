/**
 * The link around the diagram of a file form, after the real sanitizer: it keeps its class and
 * gets the navigation request the page follows on a click (`data-sphinx-preview-navigation`).
 */
import * as assert from "node:assert/strict";
import { test } from "node:test";

import type { AssetResolver } from "../../src/host-api/assetResolver";
import { useDiagramKindsForTest } from "../../src/core/render/diagramKinds";
import { createNodeFileSystem } from "../../src/node-services/nodeFileSystem";
import { buildPreviewWebviewHtml } from "../../src/session/webview";
import { attribute, findElement, findElements, hasClass, parseHtml, textContent } from "../core/render/dom";
import { renderWithKinds, SKETCH_KIND } from "../core/render/diagramKindFakes";
import { pageText } from "../../src/core/preview/pageParts";

const assets: AssetResolver = {
  cspSource: "vscode-webview://csp",
  resourceUri: (resource) => `vscode-webview://res${resource}`,
  bundleUri: (...segments) => `vscode-webview://bundle/${segments.join("/")}`,
};

test("the sanitized link of a diagram file carries the file as its navigation request, and the diagram stays inside it", async () => {
  const { result, workspace } = await renderWithKinds(
    "```{sketch} dir/b.sketch\n```\n\n![the sketch](a.sketch)\n\n```{sketch}\ninline\n```\n",
    { files: { "a.sketch": "A", "dir/b.sketch": "B" } },
  );
  const restore = useDiagramKindsForTest([SKETCH_KIND]);
  let built: string;
  try {
    built = pageText(await buildPreviewWebviewHtml(
      createNodeFileSystem(), result.html, result.stage.outputDirectory, assets, undefined, workspace.workspaceRoot,
    ));
  } finally {
    restore();
  }
  const html = parseHtml(built);
  const links = findElements(html, (element) => element.tagName === "a" && hasClass(element, "myst-diagram-file"));
  assert.deepEqual(links.map((link) => attribute(link, "data-sphinx-preview-navigation")), ["dir/b.sketch", "a.sketch"]);
  assert.deepEqual(
    links.map((link) => textContent(findElement(link, (element) => hasClass(element, "myst-diagram"))!)),
    ["B", "A"],
  );
  const inline = findElements(html, (element) => hasClass(element, "myst-diagram") && textContent(element) === "inline");
  assert.equal(inline.length, 1, "a body form has no link");
});
