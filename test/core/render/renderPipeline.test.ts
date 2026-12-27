import * as assert from "node:assert/strict";
import { test } from "node:test";

import { invalidateConfCache } from "../../../src/core/myst/confLocator";
import {
  renderPreviewDocument,
  RenderCanceledError,
  RenderError,
  resetRenderHooksForTests,
  setRenderOverrideForTests,
  WorkspaceTrustError,
  type RenderOptions,
} from "../../../src/core/render/renderPipeline";
import { createNodeFileSystem } from "../../../src/node-services/nodeFileSystem";

function options(overrides: Partial<RenderOptions> = {}): RenderOptions {
  return {
    document: {
      uri: { scheme: "file", fsPath: "/workspace/active.md" },
      languageId: "markdown",
      getText: () => "# Unsaved buffer\n",
    },
    workspaceRoot: "/workspace",
    requestId: 11,
    documentIdentity: "file:///active.md",
    revision: 7,
    isWorkspaceTrusted: () => true,
    files: createNodeFileSystem(),
    ...overrides,
  };
}

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-001#S1
// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-008#S1
// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-008#S2
// @tests_req SwRS-MDOKFSTUDIO-MYST-017#S4
test("the render pipeline retains buffer identity and attaches source diagnostics", async (context) => {
  context.after(resetRenderHooksForTests);
  let observed = "";
  setRenderOverrideForTests(async (source) => {
    observed = source;
    return { html: "<h1>Unsaved buffer</h1>", diagnostics: [{
      code: "renderer-warning", severity: "warning", line: 3, message: "Unknown directive",
    }] };
  });
  const result = await renderPreviewDocument(options());
  assert.equal(observed, "# Unsaved buffer\n");
  assert.equal(result.html, "<h1>Unsaved buffer</h1>");
  assert.equal(result.stage.activeDocumentIdentity, "file:///active.md");
  assert.equal(result.stage.activeDocumentRevision, 7);
  assert.equal(result.stage.requestId, 11);
  assert.equal(result.stage.sourceText, observed);
  assert.deepEqual(result.diagnostics, [{
    code: "myst-diagnostic", severity: "warning", line: 3,
    message: "Unknown directive", file: result.stage.activeDocumentPath,
  }]);
});

test("the trust gate prevents renderer invocation unless reduced mode is allowed", async (context) => {
  context.after(resetRenderHooksForTests);
  let calls = 0;
  setRenderOverrideForTests(async () => { calls += 1; return { html: "<p>Reduced</p>" }; });
  await assert.rejects(renderPreviewDocument(options({ isWorkspaceTrusted: () => false })), WorkspaceTrustError);
  assert.equal(calls, 0);
  const result = await renderPreviewDocument(options({
    isWorkspaceTrusted: () => false, allowUntrusted: true,
  }));
  assert.equal(result.html, "<p>Reduced</p>");
  assert.equal(calls, 1);
});

test("renderer failures preserve the stage and original failure message", async (context) => {
  context.after(resetRenderHooksForTests);
  setRenderOverrideForTests(async () => { throw new Error("Renderer unavailable"); });
  await assert.rejects(renderPreviewDocument(options()), (error: unknown) => {
    assert.ok(error instanceof RenderError);
    assert.equal(error.message, "Renderer unavailable");
    assert.equal(error.stage.sourceText, "# Unsaved buffer\n");
    assert.equal(error.stage.requestId, 11);
    assert.deepEqual(error.diagnostics, []);
    return true;
  });
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-001#S3
test("cancellation while rendering rejects a late successful result", async (context) => {
  context.after(resetRenderHooksForTests);
  let finish: ((value: { html: string }) => void) | undefined;
  setRenderOverrideForTests(() => new Promise((resolve) => { finish = resolve; }));
  const controller = new AbortController();
  const render = renderPreviewDocument(options({ signal: controller.signal }));
  assert.ok(finish);
  controller.abort();
  finish({ html: "<p>Late result</p>" });
  await assert.rejects(render, RenderCanceledError);
});

// @tests_req SwRS-MDOKFSTUDIO-MYST-017#S1
// @tests_req SwRS-MDOKFSTUDIO-MYST-017#S4
// @tests_req SwRS-MDOKFSTUDIO-MYST-017#S5
test("MyST syntax missing from the nearest conf.py warns once per extension, rendering unchanged", async (context) => {
  context.after(resetRenderHooksForTests);
  const fs = await import("node:fs");
  const os = await import("node:os");
  const path = await import("node:path");
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "myst-autodetect-"));
  context.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const source = "# T\n\nIntro\n\n:::{note}\nhi\n:::\n\nTerm\n: Definition\n\nsome ~~gone~~ text\n";
  const render = (): ReturnType<typeof renderPreviewDocument> => renderPreviewDocument({
    ...options(),
    document: {
      uri: { scheme: "file", fsPath: path.join(root, "doc.md") },
      languageId: "markdown",
      getText: () => source,
    },
    workspaceRoot: root,
  });
  const without = await render();
  assert.deepEqual(without.diagnostics.filter((entry) => entry.code === "myst-extension"), []);

  fs.writeFileSync(path.join(root, "conf.py"), [
    "extensions = ['myst_parser']",
    "myst_enable_extensions = ['deflist', 'dollarmath']",
  ].join("\n"));
  invalidateConfCache();
  const warned = await render();
  const warnings = warned.diagnostics.filter((entry) => entry.code === "myst-extension");
  assert.deepEqual(warnings.map((entry) => [entry.severity, entry.line, entry.message]), [
    ["warning", 5, "Warning: `:::` is used but this needs the MyST extension `colon_fence`, which is not enabled in your conf.py. Add \"colon_fence\" to `myst_enable_extensions`."],
    ["warning", 12, "Warning: `~~` is used but this needs the MyST extension `strikethrough`, which is not enabled in your conf.py. Add \"strikethrough\" to `myst_enable_extensions`."],
  ]);
  assert.equal(warned.html, without.html);

  fs.writeFileSync(path.join(root, "conf.py"), "extensions = ['myst_parser']\nmyst_enable_extensions = load()\n");
  invalidateConfCache();
  const uncertain = await render();
  assert.deepEqual(uncertain.diagnostics.filter((entry) => entry.code === "myst-extension"), []);
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-057#S1
test("a render whose request was already given up never starts", async (context) => {
  context.after(resetRenderHooksForTests);
  let calls = 0;
  setRenderOverrideForTests(async () => { calls += 1; return { html: "<p>Stale</p>" }; });
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(renderPreviewDocument(options({ signal: controller.signal })), RenderCanceledError);
  assert.equal(calls, 0);
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-004#S1
// @tests_req SwRS-MDOKFSTUDIO-WORK-057#S1
test("the host's source renderer gets plain data and the signal, and its cancellation stays a cancellation", async () => {
  const seen: unknown[] = [];
  const controller = new AbortController();
  const result = await renderPreviewDocument(options({
    restrictedReads: true,
    signal: controller.signal,
    renderSource: async (input, signal) => {
      seen.push(input, signal);
      return {
        html: "<p>From the worker</p>",
        diagnostics: [{ code: "myst-diagnostic", severity: "warning", message: "m", file: input.documentPath }],
        dependencies: ["/workspace/included.md"],
        plantUmlBases: ["/workspace/included.md"],
      };
    },
  }));
  assert.deepEqual(seen[0], {
    text: "# Unsaved buffer\n", documentPath: result.stage.activeDocumentPath, workspaceRoot: "/workspace", restrictedReads: true,
  });
  assert.equal(seen[1], controller.signal);
  assert.equal(result.html, "<p>From the worker</p>");
  assert.deepEqual(result.stage.dependencies, ["/workspace/included.md"]);
  assert.deepEqual(result.stage.plantUmlBases, ["/workspace/included.md"]);
  assert.equal(result.diagnostics.length, 1);
  await assert.rejects(renderPreviewDocument(options({
    signal: controller.signal,
    renderSource: async () => {
      controller.abort();
      throw new RenderCanceledError();
    },
  })), RenderCanceledError);
});
