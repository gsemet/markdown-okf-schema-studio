/**
 * What the host tells the page of its mode at boot (CR 596): the VS Code page's boot context gets no
 * new field, any other mode and the hidden controls are in it, and a mode that changed between the
 * html and the page's ready is sent again.
 */

import * as assert from "node:assert/strict";
import { test } from "node:test";

import { StudioController } from "../../src/session/studioController";
import type { PreviewManager } from "../../src/session/previewManager";
import type { PreviewSession } from "../../src/session/previewSession";
import type { HiddenControl, StudioMode } from "../../src/core/protocol/studioMode";

function harness(mode: StudioMode, hiddenControls: readonly HiddenControl[] = []) {
  const posted: Array<Record<string, unknown>> = [];
  const preview = {
    mode, hiddenControls, disposed: false, page: {} as { bootedMode?: StudioMode },
    stage: { activeDocumentIdentity: "file:///a.md", activeDocumentRevision: 3, requestId: 5 },
    postToPage: (message: Record<string, unknown>) => { posted.push(message); return Promise.resolve(true); },
  };
  const manager = { host: { logger: { warn: () => undefined, error: () => undefined } } };
  const controller = new StudioController(manager as unknown as PreviewManager);
  return { controller, preview: preview as unknown as PreviewSession & typeof preview, posted };
}

// @tests_req SwRS-MDOKFSTUDIO-TOOLBAR-139#S2
test("a read-write session with no hidden control adds nothing to the boot context: the VS Code page is unchanged", () => {
  const { controller, preview } = harness("readwrite");
  assert.deepEqual(controller.bootFields(preview), {});
  assert.equal(controller.initialMode, "readwrite");
  assert.deepEqual(controller.initialHiddenControls, []);
});

// @tests_req SwRS-MDOKFSTUDIO-TOOLBAR-139#S1
test("another mode and the hidden controls are in the boot context; hiding Problems turns the Problems button off", () => {
  const limited = harness("limited", ["export", "paste-image"]);
  assert.deepEqual(limited.controller.bootFields(limited.preview), {
    studioMode: "limited", hiddenControls: ["export", "paste-image"],
  });
  const problems = harness("readonly", ["problems"]);
  assert.deepEqual(problems.controller.bootFields(problems.preview), {
    studioMode: "readonly", hiddenControls: ["problems"], warningsInProblems: false,
  });
});

// @tests_req SwRS-MDOKFSTUDIO-BLOCK-287#S4
test("a mode that changed after the html was built is sent again when the page reports ready", async () => {
  const { controller, preview, posted } = harness("readwrite");
  controller.bootFields(preview);
  controller.syncAfterReady(preview);
  assert.deepEqual(posted, [], "the page booted in the current mode");
  preview.mode = "limited";
  controller.syncAfterReady(preview);
  await Promise.resolve();
  assert.deepEqual((posted as Array<Record<string, unknown>>).map((message) => [message.type, message.mode, message.documentId, message.revision, message.requestId]),
    [["previewMode", "limited", "file:///a.md", 3, 5]]);
});
