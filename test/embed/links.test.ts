/**
 * Links, preferences and the Vite development server, in the sample application: a link to a file, to a
 * line, to an address or out of the root reaches the application as `onOpen` or as nothing; a reader's
 * preference survives a reload of the application's page; the sample also runs under `vite` (development
 * mode, unbundled). Scenarios 8, 10 and 14 of the proof (`just ci-embed`).
 */
import { spawn } from "node:child_process";
import * as assert from "node:assert/strict";
import * as net from "node:net";
import * as path from "node:path";
import { test } from "node:test";

import {
  launchSample, openSample, SAMPLE_FOLDER, TIMEOUT_MS, unexpectedProblems, waitForFullDocument,
} from "./sampleHarness";

// @tests_req SwRS-MDOKFSTUDIO-EMBED-013#S1
// @tests_req SwRS-MDOKFSTUDIO-EMBED-013#S2
// @tests_req SwRS-MDOKFSTUDIO-EMBED-023#S1
test("scenario 8: a link to a file, to a line, to an address or out of the root reaches the application as onOpen, or as nothing", { timeout: 8 * TIMEOUT_MS }, async (t) => {
  const browser = await launchSample(t);
  if (!browser) return;
  try {
    const session = await openSample(browser, "08-links");
    try {
      const frame = await session.create();
      await frame.waitForSelector("a[data-sphinx-preview-link-state]");
      assert.equal(await frame.getAttribute("a:has-text('outside the root')", "data-sphinx-preview-link-state"), "blocked", "the link out of the root is shown unavailable");

      const opens = async () => (await session.log()).flatMap((entry) => (entry.kind === "open" ? [entry.target] : []));
      const waitForOpens = (count: number) => session.page.waitForFunction((wanted) => (window as unknown as { __sample: { log: Array<{ kind: string }> } }).__sample.log.filter((entry) => entry.kind === "open").length >= wanted, count, { timeout: TIMEOUT_MS });

      await frame.click("a:has-text('the plain note')");
      await waitForOpens(1);
      assert.deepEqual((await opens())[0], { file: "plain.md", line: 1 }, "a link to a file opens it at its first line");

      await frame.click("a:has-text('line 3 of the plain note')");
      await waitForOpens(2);
      assert.deepEqual((await opens())[1], { file: "plain.md", line: 3 }, "a link that names a line");

      await frame.click("a:has-text('the project')");
      await waitForOpens(3);
      assert.deepEqual((await opens())[2], { url: "https://example.com/studio" }, "a link to an address");

      await frame.click("a:has-text('outside the root')");
      await frame.waitForSelector("[data-studio-notice]");
      assert.match(await frame.innerText("[data-studio-notice]"), /outside the workspace/u);
      await session.shot("blocked link");
      assert.equal((await opens()).length, 3, "the link out of the root calls nothing");
      assert.equal(frame.url(), "about:srcdoc", "the frame was not navigated");
      assert.equal(await session.page.evaluate(() => window.location.pathname), "/", "nor was the window");

      const calls = (await session.calls()).map((call) => call.path);
      assert.ok(calls.every((entry) => !entry.startsWith("..") && !path.isAbsolute(entry)), `no call names a path outside the root: ${calls.join(", ")}`);
    } finally {
      await session.close();
    }
  } finally {
    await browser.close();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-EMBED-014#S1
test("scenario 10: a preference the reader sets is still set after the application's page reloads and a new Studio", { timeout: 8 * TIMEOUT_MS }, async (t) => {
  const browser = await launchSample(t);
  if (!browser) return;
  try {
    const session = await openSample(browser, "10-preferences");
    try {
      await session.page.selectOption("#document", "plain.md");
      let frame = await session.create();
      const mode = (): Promise<string | null> => frame.getAttribute("[data-sphinx-preview-theme-toggle]", "data-theme-mode");
      assert.equal(await mode(), "cream", "the default theme mode");
      await frame.click("[data-sphinx-preview-toolbar-collapse]");
      await frame.click("[data-sphinx-preview-theme-toggle]");
      await frame.waitForFunction(() => document.querySelector("[data-sphinx-preview-theme-toggle]")?.getAttribute("data-theme-mode") === "current");
      await session.page.waitForFunction(() => Object.keys(localStorage).some((key) => key.startsWith("markdownOkfSchemaStudio.")));
      await session.shot("preference set");

      await session.page.reload();
      await session.page.waitForFunction(() => (window as unknown as { __sample?: unknown }).__sample !== undefined, undefined, { timeout: TIMEOUT_MS });
      await session.page.selectOption("#document", "plain.md");
      frame = await session.create();
      assert.equal(await mode(), "current", "the reader's choice came back");
      await session.shot("after reload");
    } finally {
      await session.close();
    }
  } finally {
    await browser.close();
  }
});

/** A free port on the loopback address. */
function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address() as net.AddressInfo;
      server.close(() => resolve(port));
    });
  });
}

test("scenario 14: the sample runs under the Vite development server, with no console error", { timeout: 10 * TIMEOUT_MS }, async (t) => {
  const browser = await launchSample(t);
  if (!browser) return;
  const port = await freePort();
  const child = spawn(process.execPath, [path.join(SAMPLE_FOLDER, "node_modules/vite/bin/vite.js"), "--host", "127.0.0.1", "--port", String(port), "--strictPort"], {
    cwd: SAMPLE_FOLDER, stdio: ["ignore", "ignore", "inherit"],
  });
  try {
    let exited: number | null | undefined;
    child.on("exit", (code) => { exited = code; });
    const deadline = Date.now() + 2 * TIMEOUT_MS;
    for (;;) {
      if (exited !== undefined) throw new Error(`vite exited with ${exited}`);
      if (Date.now() > deadline) throw new Error("vite did not start in time");
      const answered = await fetch(`http://127.0.0.1:${port}/`).then((response) => response.ok, () => false);
      if (answered) break;
      await new Promise((resolve) => setTimeout(resolve, 300));
    }
    const session = await openSample(browser, "14-vite-dev", { url: `http://127.0.0.1:${port}` });
    try {
      const frame = await session.create();
      await waitForFullDocument(frame);
      assert.match(await frame.innerText("body"), /The embedded Studio, in full/u);
      await session.shot("dev server");
      assert.deepEqual(unexpectedProblems(session.problems()), [], "no console error under the development server");
    } finally {
      await session.close();
    }
  } finally {
    child.kill();
    await browser.close();
  }
});
