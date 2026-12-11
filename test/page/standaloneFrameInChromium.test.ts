/**
 * The standalone page in a real sandboxed frame (Chromium), apart from what each engine draws
 * (`standaloneEnginesInChromium.test.ts`) and the theme (`standaloneThemeInChromium.test.ts`): the
 * envelopes the frame posts to its host page, the parent-only filter of its messages, the saved state
 * that comes back at the next load, the status page, an engine the host lacks, and the size of each
 * asset a host embeds. The frame and its host page are those of `standaloneFrameHarness.ts`. Skipped,
 * with a message, when no Chromium starts (`STUDIO_REQUIRE_CHROMIUM=1` makes that a failure).
 */
import * as assert from "node:assert/strict";
import { test } from "node:test";
import * as vm from "node:vm";
import * as zlib from "node:zlib";

import { assembleStandalonePage } from "../../src/core/preview/standalonePage";
import { buildStatusWebviewHtml } from "../../src/session/webview";
import { launch, TIMEOUT_MS } from "./chromiumPage";
import { TWO_BOXES } from "./drawioScenes";
import { sampleScene } from "./excalidrawScenes";
import {
  assetTexts, builtAssets, builtPage, documentOf, envelope, FILLER, fence, IDENTITY, lookup, open, rendered, unexpected,
} from "./standaloneFrameHarness";

const NAMES = ["runtime", "styles", "katex", "mermaid", "plantuml", "vega", "excalidraw", "drawio"];

// @tests_req SwRS-MDOKFSTUDIO-TRUST-097#S1
// @tests_req SwRS-MDOKFSTUDIO-TRUST-097#S2
test("the frame reports to its host page in envelopes, hears its parent only, and takes its saved state back", { timeout: 6 * TIMEOUT_MS }, async (t) => {
  const browser = await launch(t);
  if (!browser) return;
  try {
    const page = await builtPage(`# Saved\n\n${FILLER}\n`);
    const opened = await open(browser, assembleStandalonePage(page.html, page.nonce, lookup()), { sibling: true });
    try {
      await envelope(opened, (data) => data.kind === "message" && data.payload?.type === "previewReady");

      const overlay = { type: "previewPendingOverlay", ...IDENTITY, visible: true, label: "Rendering", message: "Please wait" };
      await opened.send(overlay);
      await opened.frame().waitForSelector("[data-sphinx-preview-pending-overlay]");
      const overlayShown = (): Promise<boolean> => opened.frame().evaluate(() => document.querySelector("[data-sphinx-preview-pending-overlay]") !== null);

      // A message the frame posts to itself has the frame as its source, and one a sibling frame of the
      // host page posts to it has the sibling as its source: neither is the parent, neither is heard.
      await opened.frame().evaluate((message) => { window.postMessage({ ...message, visible: false }, "*"); }, overlay);
      await opened.sendFromSibling({ ...overlay, visible: false });
      await opened.frame().evaluate(() => new Promise((resolve) => setTimeout(resolve, 300)));
      assert.ok(await overlayShown(), "a message from another sender is dropped");

      // The page still listens to its parent: the same message from the parent is heard.
      await opened.send({ ...overlay, visible: false });
      await opened.frame().waitForFunction(() => document.querySelector("[data-sphinx-preview-pending-overlay]") === null);

      await opened.frame().evaluate(() => window.scrollTo(0, 400));
      const state = await envelope(opened, (data) => data.kind === "state" && data.payload?.scrollTop > 0);
      assert.equal(typeof state.payload.viewZoom, "number");

      // The next load of the frame is given the state the last one saved.
      const saved = { ...state.payload, viewZoom: 150 };
      await opened.page.close();
      const next = await open(browser, assembleStandalonePage(page.html, page.nonce, lookup(), saved));
      try {
        await next.frame().waitForSelector("h1");
        await envelope(next, (data) => data.kind === "state" && data.payload?.viewZoom === 150).catch(async () => {
          await next.frame().evaluate(() => window.scrollTo(0, 200));
          await envelope(next, (data) => data.kind === "state" && data.payload?.viewZoom === 150);
        });
      } finally {
        await next.close();
      }
    } finally {
      await opened.close().catch(() => undefined);
    }
  } finally {
    await browser.close();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-TRUST-096#S3
// @tests_req SwRS-MDOKFSTUDIO-DIAG-144#S3
test("a standalone status page is drawn, and an engine the host lacks leaves its figure with the source", { timeout: 6 * TIMEOUT_MS }, async (t) => {
  const browser = await launch(t);
  if (!browser) return;
  try {
    const status = buildStatusWebviewHtml("pending", "", "Waiting for the first render.", [], true);
    const nonce = /nonce="([^"]+)"/u.exec(status)![1]!;
    const first = await open(browser, assembleStandalonePage(status, nonce, lookup()));
    try {
      await first.frame().waitForSelector("[data-sphinx-preview-status=pending]");
      assert.match(await first.frame().innerText("body"), /Waiting for the first render/u);
      assert.deepEqual(unexpected(first.problems), []);
    } finally {
      await first.close();
    }

    const page = await builtPage([fence("excalidraw", sampleScene()), fence("drawio", TWO_BOXES), fence("mermaid", "flowchart LR\n  A --> B")].join("\n"));
    const opened = await open(browser, assembleStandalonePage(page.html, page.nonce, lookup(["excalidraw", "drawio"])));
    try {
      await rendered(opened.frame(), "excalidraw", "unavailable");
      await rendered(opened.frame(), "drawio", "unavailable");
      await rendered(opened.frame(), "mermaid");
      assert.match(await opened.frame().innerText("body"), /The Excalidraw renderer is not available/u);
      assert.match(await opened.frame().innerText("body"), /The draw\.io renderer is not available/u);
      assert.deepEqual(unexpected(opened.problems, true), []);
    } finally {
      await opened.close();
    }

    // The engines that keep the source of their figure when they are lacking.
    const quiet = await builtPage(documentOf(["mermaid", "plantuml", "vega"]));
    const without = await open(browser, assembleStandalonePage(quiet.html, quiet.nonce, lookup(["mermaid", "plantuml", "vega"])));
    try {
      await without.frame().waitForSelector("h1");
      await without.frame().evaluate(() => new Promise((resolve) => setTimeout(resolve, 500)));
      const text = await without.frame().innerText("body");
      for (const source of ["flowchart LR", "Alice -> Bob", '"mark":"bar"']) assert.ok(text.includes(source), `the source ${source} stays in the page`);
      assert.equal(await without.frame().locator("[data-render-state]").count(), 0, "nothing is drawn, nothing is marked");
      assert.deepEqual(unexpected(without.problems), []);
    } finally {
      await without.close();
    }
  } finally {
    await browser.close();
  }
});

// The size report of the assets: the text a host embeds, in bytes and gzipped, each on its own line.
test("the size of each asset a host embeds", () => {
  const { sizes } = builtAssets();
  for (const { name, bytes } of sizes) {
    const gzip = zlib.gzipSync(assetTexts()[name]!).length;
    process.stdout.write(`# asset ${name.padEnd(13)} ${String(bytes).padStart(10)} bytes ${String(gzip).padStart(10)} gzip${name === "render-worker" ? " (the web host's worker, not in the page)" : ""}\n`);
    assert.ok(bytes > 0, `${name} is not empty`);
  }
});

test("each script asset is a script that compiles as it is embedded", () => {
  for (const name of [...NAMES.filter((asset) => asset !== "styles" && asset !== "katex"), "render-worker"]) {
    const escaped = assetTexts()[name]!.replace(/<\/script/giu, "<\\/script").replace(/<!--/gu, "\\x3C!--");
    assert.doesNotThrow(() => new vm.Script(escaped, { filename: `${name}.js` }), `${name} compiles`);
  }
});
