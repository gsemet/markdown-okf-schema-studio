/**
 * The page scripts of the registered diagram kinds: the registry says which bundle a page needs
 * (`buildPreviewWebviewHtml`), proved with fake kinds registered by the test only.
 */
import * as assert from "node:assert/strict";
import * as os from "node:os";
import { test } from "node:test";

import type { AssetResolver } from "../../src/host-api/assetResolver";
import {
  type DiagramKindDescriptor,
  diagramScriptConflicts,
  diagramKinds,
  diagramScripts,
  useDiagramKindsForTest,
} from "../../src/core/render/diagramKinds";
import { createNodeFileSystem } from "../../src/node-services/nodeFileSystem";
import { buildPreviewWebviewHtml } from "../../src/session/webview";
import { moduleKind, OWN_KIND, SKETCH_KIND } from "../core/render/diagramKindFakes";
import { pageText } from "../../src/core/preview/pageParts";

const assets: AssetResolver = {
  cspSource: "vscode-webview://csp",
  resourceUri: (resource) => `vscode-webview://res${resource}`,
  bundleUri: (...segments) => `vscode-webview://bundle/${segments.join("/")}`,
};

const page = (content: string): string =>
  `<html><head></head><body><main id="sphinx-myst-preview-content">${content}</main></body></html>`;

const figure = (kind: string, extra = ""): string =>
  `<figure class="myst-diagram-figure myst-${kind}-figure${extra}"><div class="myst-diagram myst-${kind}-diagram" data-diagram-kind="${kind}">src</div></figure>`;

const COMMON_ONLY_X = '<figure class="myst-diagram-figure myst-x-figure align-center"><div class="myst-diagram myst-x-diagram" data-diagram-kind="x">s</div></figure>';
const LEGACY_ONLY_X = '<figure class="myst-x-figure"><p>legacy</p></figure>';

async function build(kinds: readonly DiagramKindDescriptor[], content: string, renderer: "builtin" | "host" = "builtin"): Promise<string> {
  const restore = useDiagramKindsForTest(kinds);
  try {
    return pageText(await buildPreviewWebviewHtml(createNodeFileSystem(),
      page(content), os.tmpdir(), assets, undefined, undefined, undefined, undefined, [], renderer,
    ));
  } finally {
    restore();
  }
}

const scripts = (html: string, attribute: string): string[] =>
  html.match(new RegExp(`<script[^>]*${attribute}[^>]*></script>`, "gu")) ?? [];

test("a classic kind's script is added once, deferred, with the page nonce, only for a page holding a figure of the kind", async () => {
  const html = await build([SKETCH_KIND], figure("sketch") + figure("sketch"));
  const tags = scripts(html, "data-sphinx-preview-sketch-renderer");
  assert.equal(tags.length, 1);
  assert.match(tags[0]!, /src="vscode-webview:\/\/bundle\/sketchPreview\.js"/u);
  assert.match(tags[0]!, / defer /u);
  assert.doesNotMatch(tags[0]!, /type="module"/u);
  const nonce = /nonce="([^"]+)"/u.exec(tags[0]!)?.[1];
  assert.ok(nonce);
  assert.ok(html.includes(`nonce-${nonce}`), "the nonce is the page's own");

  assert.deepEqual(scripts(await build([SKETCH_KIND], "<p>no figure</p>"), "data-sphinx-preview-sketch-renderer"), []);
  assert.deepEqual(scripts(await build([SKETCH_KIND], figure("own")), "data-sphinx-preview-sketch-renderer"), [], "another kind's figure asks for no script");
  assert.deepEqual(scripts(await build([], figure("sketch")), "data-sphinx-preview-sketch-renderer"), [], "an unregistered kind asks for none");
});

test("a module kind's script waits for its condition and is a module for both of its markers", async () => {
  const builtinOnly = moduleKind((settings) => settings.plantUmlRenderer === "builtin");
  for (const content of [COMMON_ONLY_X, LEGACY_ONLY_X]) {
    const accepted = scripts(await build([builtinOnly], content, "builtin"), "data-sphinx-preview-x-renderer");
    assert.equal(accepted.length, 1, content);
    assert.match(accepted[0]!, /<script type="module" nonce="[^"]+" src="vscode-webview:\/\/bundle\/xPreview\.js" data-sphinx-preview-x-renderer>/u);
    assert.deepEqual(scripts(await build([builtinOnly], content, "host"), "data-sphinx-preview-x-renderer"), [], "the condition refuses");
  }
  assert.doesNotMatch(COMMON_ONLY_X, /class="myst-x-figure"/u, "the common page has no legacy string");
  assert.deepEqual(scripts(await build([builtinOnly], "<p>nothing</p>"), "data-sphinx-preview-x-renderer"), []);
});

test("a kind with its own page module gets its script like any other", async () => {
  const html = await build([OWN_KIND], figure("own"));
  assert.equal(scripts(html, "data-sphinx-preview-own-renderer").length, 1);
});

test("two kinds that share a bundle give one script element on a page holding both", async () => {
  const twin: DiagramKindDescriptor = { ...SKETCH_KIND, id: "twin", fences: ["twin"], directives: ["twin"], extensions: [".twin"], plainImageSuffixes: [] };
  const both = await build([SKETCH_KIND, twin], figure("sketch") + figure("twin"));
  assert.equal(scripts(both, "data-sphinx-preview-sketch-renderer").length, 1);
  const onlySecond = await build([SKETCH_KIND, twin], figure("twin"));
  assert.equal(scripts(onlySecond, "data-sphinx-preview-sketch-renderer").length, 1, "either kind asks for the shared bundle");
  assert.deepEqual(diagramScriptConflicts([SKETCH_KIND, twin]), []);
});

test("two kinds that share a bundle must agree on its attribute, type and condition", () => {
  const refuses = (): boolean => false;
  const base: DiagramKindDescriptor = { ...SKETCH_KIND, script: { bundle: "shared.js", attribute: "data-a", type: "classic", loadWhen: undefined } };
  const other = (script: Partial<NonNullable<DiagramKindDescriptor["script"]>>): DiagramKindDescriptor => ({
    ...base,
    id: "other",
    script: { ...base.script!, ...script },
  });
  assert.deepEqual(diagramScriptConflicts([base, other({})]), []);
  assert.deepEqual(diagramScriptConflicts([base, other({ attribute: "data-b" })]), ["sketch and other share shared.js and differ on attribute"]);
  assert.deepEqual(diagramScriptConflicts([base, other({ type: "module" })]), ["sketch and other share shared.js and differ on type"]);
  assert.deepEqual(diagramScriptConflicts([base, other({ loadWhen: refuses })]), ["sketch and other share shared.js and differ on loadWhen"]);
  assert.deepEqual(diagramScriptConflicts([base, { ...other({}), script: { ...base.script!, bundle: "elsewhere.js", attribute: "data-b" } }]), []);
});

test("the shipped kinds agree on their shared bundles", () => {
  assert.deepEqual(diagramScriptConflicts(diagramKinds()), []);
});

test("the scripts a page asks for are listed from the registered kinds, one per bundle", () => {
  const restore = useDiagramKindsForTest([SKETCH_KIND]);
  try {
    assert.deepEqual(diagramScripts(figure("sketch"), { plantUmlRenderer: "host" }).map((tag) => tag.bundle), ["sketchPreview.js"]);
  } finally {
    restore();
  }
});
