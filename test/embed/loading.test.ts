/**
 * What the consuming application downloads and when (`just ci-embed`, the sample application built
 * by Vite against the packed package and served under the desktop application's CSP): the thin entry
 * alone before the first `createStudio`, no engine for a text-only document, and one copy of each
 * engine and of the worker for two instances. Scenarios 1, 2 and 12 of the proof.
 */
import * as assert from "node:assert/strict";
import { test } from "node:test";

import { ENGINE_CHUNKS, launchSample, openSample, TIMEOUT_MS, waitForFullDocument } from "./sampleHarness";

const count = (names: readonly string[], prefix: string): number => names.filter((name) => name.startsWith(`${prefix}-`)).length;

// @tests_req SwRS-MDOKFSTUDIO-EMBED-009#S1
// @tests_req SwRS-MDOKFSTUDIO-EMBED-017#S1
// @tests_req SwRS-MDOKFSTUDIO-EMBED-017#S2
test("scenario 1: before the first createStudio the page loads only its own chunks, then the host and the worker once", { timeout: 6 * TIMEOUT_MS }, async (t) => {
  const browser = await launchSample(t);
  if (!browser) return;
  try {
    const session = await openSample(browser, "01-thin-entry");
    try {
      await session.shot("application loaded, no Studio yet");
      const before = session.chunksRequested();
      assert.ok(before.length > 0 && before.every((name) => name.startsWith("index-")),
        `only the application's own chunks (the thin entry is in them): ${before.join(", ")}`);
      assert.equal(session.page.frames().length, 1, "no iframe");
      assert.equal(session.page.workers().length, 0, "no worker");

      await session.create();
      await session.shot("first createStudio");
      const after = session.chunksRequested();
      assert.equal(count(after, "webStudio"), 1, "the host, session and core chunk, once");
      assert.equal(count(after, "render-worker"), 1, "the worker module, once");
      assert.equal(after.length, new Set(after).size, "no chunk is requested twice");
    } finally {
      await session.close();
    }
  } finally {
    await browser.close();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-EMBED-018#S3
// @tests_req SwRS-MDOKFSTUDIO-MYST-026#S2
// @tests_req SwRS-MDOKFSTUDIO-DIAG-043#S2
test("scenario 2: a text-only document is drawn and no engine chunk is requested", { timeout: 6 * TIMEOUT_MS }, async (t) => {
  const browser = await launchSample(t);
  if (!browser) return;
  try {
    const session = await openSample(browser, "02-text-only");
    try {
      await session.page.selectOption("#document", "plain.md");
      const frame = await session.create();
      assert.match(await frame.innerText("h1"), /A plain note/u);
      assert.match(await frame.innerText("body"), /Second paragraph of the plain note\./u);
      await session.page.waitForTimeout(1500);
      await session.shot("text-only document shown");
      const names = session.chunksRequested();
      for (const chunk of [...ENGINE_CHUNKS, "katex"]) assert.equal(count(names, chunk), 0, `${chunk} is not requested: ${names.join(", ")}`);
      assert.equal(count(names, "render-worker"), 1, "the worker module (KaTeX and the highlighter) is requested at the first createStudio");
    } finally {
      await session.close();
    }
  } finally {
    await browser.close();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-EMBED-016#S1
// @tests_req SwRS-MDOKFSTUDIO-EMBED-018#S2
test("scenario 12: two instances on one page request each engine chunk and the worker once", { timeout: 8 * TIMEOUT_MS }, async (t) => {
  const browser = await launchSample(t);
  if (!browser) return;
  try {
    const session = await openSample(browser, "12-two-instances", { http: ["images/figure.svg"], delay: 10 });
    try {
      const first = await session.create("a");
      const second = await session.create("b");
      await waitForFullDocument(first);
      await waitForFullDocument(second);
      await session.shot("two Studios side by side");
      const names = session.chunksRequested();
      for (const chunk of ["webStudio", "render-worker", "katex", "mermaid", "plantuml", "drawio", "excalidraw"]) {
        assert.equal(count(names, chunk), 1, `${chunk} is requested once for two instances: ${names.join(", ")}`);
      }
      assert.equal(session.page.frames().length, 3, "the page and two frames");
    } finally {
      await session.close();
    }
  } finally {
    await browser.close();
  }
});
