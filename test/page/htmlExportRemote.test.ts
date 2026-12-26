/**
 * An exported file opened from disk in headless Chromium makes no request to a server: the charts of
 * a document that name one, and a remote reference planted in a finished file. A local HTTP server
 * counts the requests. Skipped, with a message, when no Chromium can start here.
 */
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as http from "node:http";
import type { AddressInfo } from "node:net";
import * as os from "node:os";
import * as path from "node:path";
import { test, type TestContext } from "node:test";
import { pathToFileURL } from "node:url";

import { parse } from "parse5";
import { chromium, type Browser } from "playwright-core";

import { walkElements, type HtmlParent } from "../../src/core/export/exportDom";
import { buildHtmlExport } from "../../src/core/export/htmlExport";
import { openChartPage, takeSnapshot } from "./chartPage";

interface CountingServer {
  readonly origin: string;
  /** The path of every request received since the last reading; reading empties the list. */
  readonly take: () => string[];
  readonly close: () => Promise<void>;
}

async function countingServer(): Promise<CountingServer> {
  let requests: string[] = [];
  const server = http.createServer((request, response) => {
    requests.push(request.url ?? "");
    response.writeHead(404).end();
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  return {
    origin: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    take: () => {
      const taken = requests;
      requests = [];
      return taken.sort();
    },
    close: async () => {
      server.closeAllConnections();
      await new Promise((resolve) => server.close(resolve));
    },
  };
}

/** Opens `html` from disk by its `file:` address, paints it, moves the pointer over `hover`, and waits for the network. */
async function openFromDisk(browser: Browser, html: string, hover: string): Promise<void> {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "html-export-"));
  const file = path.join(folder, "export.html");
  fs.writeFileSync(file, html);
  const page = await browser.newPage();
  try {
    await page.goto(pathToFileURL(file).href, { waitUntil: "networkidle" });
    await page.screenshot({ fullPage: true });
    for (const element of await page.locator(hover).all()) await element.hover({ force: true });
    await page.waitForLoadState("networkidle");
  } finally {
    await page.close();
    fs.rmSync(folder, { recursive: true, force: true });
  }
}

const fence = (language: string, spec: unknown): string => `\`\`\`${language}\n${JSON.stringify(spec)}\n\`\`\`\n`;

/** The value of every attribute of the document. */
function attributeValues(root: HtmlParent): string[] {
  const values: string[] = [];
  walkElements(root, (element) => values.push(...element.attrs.map((entry) => entry.value)));
  return values;
}

/** Two charts with a remote cursor image and two with a remote paint, one of them written with a CSS escape. */
function remoteCharts(origin: string): string {
  const cursor = (name: string): string => `url(${origin}/${name}.png), auto`;
  const bar = (mark: unknown, extra: object = {}) => ({
    width: 120, height: 80, data: { values: [{ a: "x", b: 3 }] }, mark,
    encoding: { x: { field: "a", type: "nominal" }, y: { field: "b", type: "quantitative" } }, ...extra,
  });
  return [
    "# Remote charts",
    fence("vega", {
      width: 120, height: 80, signals: [{ name: "cursor", value: cursor("cursor-vega") }],
      marks: [{ type: "rect", encode: { enter: { width: { value: 100 }, height: { value: 60 }, fill: { value: "steelblue" } } } }],
    }),
    fence("vega-lite", bar("bar", { params: [{ name: "cursor", value: cursor("cursor-vega-lite") }] })),
    fence("vega-lite", bar({ type: "bar", color: `url(${origin}/mark-color.svg#a) red` })),
    fence("vega", {
      width: 120, height: 80,
      marks: [{ type: "rect", encode: { enter: { width: { value: 100 }, height: { value: 60 }, fill: { value: `u\\72l(${origin}/escaped.svg#a)` } } } }],
    }),
  ].join("\n\n");
}

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-067#S5
test("an exported file of charts that name a remote server makes no request to it", async (t: TestContext) => {
  const server = await countingServer();
  try {
    const opened = await openChartPage(remoteCharts(server.origin), {}, "light", "cream");
    if (!opened) {
      t.skip("no Chromium can start here (run `just dev` to install it)");
      return;
    }
    try {
      const { page, browser } = opened;
      await page.waitForFunction(() => document.querySelectorAll(".myst-vega-diagram > .myst-vega-view > svg").length === 4, undefined, { timeout: 30_000 });
      const { html } = buildHtmlExport(await takeSnapshot(page), { stem: "chart", maxContentWidth: 0, imageData: () => undefined });
      assert.equal(html.match(/class="myst-vega-view"/gu)?.length, 4, "the four charts are in the file");
      server.take();
      await openFromDisk(browser, html, ".myst-vega-view");
      const requests = server.take();
      t.diagnostic(`requests of the exported file: ${requests.length} ${JSON.stringify(requests)}`);
      assert.deepEqual(requests, []);
      // The source listing of a chart is text and keeps the address; no attribute does.
      assert.deepEqual(attributeValues(parse(html)).filter((value) => value.includes(server.origin)), []);
    } finally {
      await opened.close();
    }
  } finally {
    await server.close();
  }
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-067#S5
test("the policy of an exported file blocks a remote reference planted after the guard", async (t: TestContext) => {
  let browser: Browser;
  try {
    browser = await chromium.launch();
  } catch {
    t.skip("no Chromium can start here (run `just dev` to install it)");
    return;
  }
  const server = await countingServer();
  try {
    const { html } = buildHtmlExport(
      { contentHtml: '<main><h1 id="t">Planted</h1></main>', rootAttributes: {}, tokens: {}, mathStyles: "", shownTabs: [] },
      { stem: "planted", maxContentWidth: 0, imageData: () => undefined },
    );
    const planted = html.replace("</body>", `<img src="${server.origin}/img.png" alt="planted">`
      + `<svg width="20" height="20"><rect width="20" height="20" fill="url(${server.origin}/fill.svg#a)"></rect></svg>`
      + `<p style="background: url(${server.origin}/style.png)">planted</p></body>`);
    await openFromDisk(browser, planted, "p");
    const withPolicy = server.take();
    await openFromDisk(browser, planted.replace(/<meta http-equiv="Content-Security-Policy"[^>]*>\n/u, ""), "p");
    const withoutPolicy = server.take();
    t.diagnostic(`requests with the policy: ${withPolicy.length}; without the policy: ${withoutPolicy.length} ${JSON.stringify(withoutPolicy)}`);
    assert.ok(withoutPolicy.length > 0, "the test can see a request");
    assert.deepEqual(withPolicy, []);
  } finally {
    await server.close();
    await browser.close();
  }
});
