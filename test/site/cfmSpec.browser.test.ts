/**
 * Acceptance test of the Collaborative Flavored Markdown (CFM) specification pages in a real Chromium. The site
 * build's CFM step is run into a folder of the temp directory: every example is shown by the Studio itself (a
 * diagram that cannot be drawn stops it), the pages are written at the four addresses, and the pages are then
 * served on 127.0.0.1 and read like a tool author does: an example beside its rendering, the raw text copied,
 * the file downloaded, the same page on a narrow and a wide window. Skipped, with a message, when no Chromium
 * can start or the web host bundle is not built, unless STUDIO_REQUIRE_CHROMIUM=1, which fails the test instead.
 */
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as http from "node:http";
import type { AddressInfo } from "node:net";
import * as os from "node:os";
import * as path from "node:path";
import { after, test, type TestContext } from "node:test";

import { chromium, type Browser } from "playwright-core";

import { hostBuilt, hostFolder } from "../host-web/hostServer";
import { pageDocument, renderedMarkdownFiles, renderMarkdownBody } from "./buildSite";
import { checkDisplayed, openExample, startCaptureServer } from "./cfmCapture";
import { CFM_ROOT, cfmVersions, latestCfmVersion,parseCfmSource, readCfmSource, readDisplayExpectations } from "./cfmSource";
import { CFM_CARD_IMAGE, CFM_TITLE, writeCfmPages } from "./cfmSpec";

const TYPES: Readonly<Record<string, string>> = {
  ".html": "text/html; charset=utf-8", ".md": "text/markdown; charset=utf-8", ".png": "image/png", ".svg": "image/svg+xml", ".css": "text/css", ".js": "text/javascript",
};
const REQUIRED = process.env.STUDIO_REQUIRE_CHROMIUM === "1";
const BUILD_TIMEOUT_MS = 15 * 60_000;

let built: Promise<string> | undefined;
let builtRoot: string | undefined;

/** The CFM pages of every version, written once into the temp directory. */
function pages(): Promise<string> {
  built ??= (async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "cfm-pages-"));
    builtRoot = root;
    await writeCfmPages({ renderBody: renderMarkdownBody, pageDocument: (title, page, body, card, extras) => pageDocument(title, page, body, card, extras) }, root);
    return root;
  })();
  return built;
}

after(() => {
  if (builtRoot) fs.rmSync(builtRoot, { recursive: true, force: true });
});

function serve(root: string): http.Server {
  return http.createServer((request, response) => {
    const pathname = decodeURIComponent(new URL(request.url ?? "/", "http://127.0.0.1").pathname);
    const asked = path.join(root, path.normalize(pathname));
    const file = pathname.endsWith("/") ? path.join(asked, "index.html") : asked;
    if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return void response.writeHead(404).end();
    response.writeHead(200, { "content-type": TYPES[path.extname(file)] ?? "application/octet-stream" });
    response.end(fs.readFileSync(file));
  });
}

async function launchOrSkip(t: TestContext): Promise<Browser | undefined> {
  if (!REQUIRED && !hostBuilt()) {
    t.skip(`the web host bundle is missing in ${hostFolder} (run \`npm run bundle\` then \`npm run bundle:web-host\`)`);
    return undefined;
  }
  try {
    return await chromium.launch();
  } catch (error) {
    if (REQUIRED) throw new Error(`Chromium is required (STUDIO_REQUIRE_CHROMIUM=1) and cannot start: ${error instanceof Error ? error.message : String(error)}`);
    t.skip("no Chromium can start here (run `just dev` to install it)");
    return undefined;
  }
}

test("a tool author reads an example beside its rendering and takes the page's Markdown", { timeout: BUILD_TIMEOUT_MS }, async (t) => {
  // @tests_req StRS-MDOKFSTUDIO-DELIV-004#S1
  // @accepts_req StRS-MDOKFSTUDIO-DELIV-004#S1
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-039#S1
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-040#S1
  const probe = await launchOrSkip(t);
  if (!probe) return;
  await probe.close();
  const root = await pages();
  const version = latestCfmVersion();
  const source = readCfmSource(version);
  const examples = parseCfmSource(source).examples;

  // The four addresses, and the Markdown twin is the source, byte for byte.
  for (const folder of ["cfm", `cfm/${version}`]) {
    assert.ok(fs.existsSync(path.join(root, folder, "index.html")), `${folder}/index.html is written`);
    assert.ok(fs.readFileSync(path.join(root, folder, "index.md")).equals(fs.readFileSync(path.join(CFM_ROOT, version, "index.md"))), `${folder}/index.md is the source`);
    assert.ok(fs.existsSync(path.join(root, folder, "files")) && fs.existsSync(path.join(root, folder, "_schema")), `${folder} has files/ and _schema/`);
    const html = fs.readFileSync(path.join(root, folder, "index.html"), "utf8");
    assert.ok(html.includes('<link rel="alternate" type="text/markdown" href="index.md">'), `${folder}: the alternate link`);
    assert.ok(html.includes("This page as Markdown:"), `${folder}: the visible line`);
    assert.ok(/<a href="(\.\/|\.\.\/|cfm\/)">CFM<\/a>/u.test(html), `${folder}: the CFM link of the header`);
  }
  for (const example of examples) assert.ok(fs.statSync(path.join(root, "cfm", version, "captures", `example-${example.number}.png`)).size > 0, `a picture of example ${example.number}`);
  // An earlier version stays at its fixed address, byte for byte, and names cfm/ as the latest.
  const earlier = cfmVersions().filter((name) => name !== version);
  assert.ok(earlier.includes("0.1"), `0.1 is an earlier version: ${earlier.join(", ")}`);
  for (const older of earlier) {
    assert.ok(fs.readFileSync(path.join(root, "cfm", older, "index.md")).equals(fs.readFileSync(path.join(CFM_ROOT, older, "index.md"))), `cfm/${older}/index.md is the source`);
    const html = fs.readFileSync(path.join(root, "cfm", older, "index.html"), "utf8");
    assert.ok(html.includes('The latest version is always at <a href="../"><code>cfm/</code></a>'), `cfm/${older}/ names cfm/ as the latest version`);
  }
  assert.ok(!renderedMarkdownFiles().some((file) => file.split(path.sep).join("/").includes("/docs/cfm/")), "the site build does not render the specification as an ordinary page");
  assert.ok(!/legacy|> \*\*(Note|Tip|Warning|Important|Caution)\*\*/iu.test(source), "the source names no former format");

  const server = serve(root);
  const browser = await chromium.launch();
  try {
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, acceptDownloads: true, permissions: ["clipboard-read", "clipboard-write"] });
    const page = await context.newPage();
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.route("**/*", (intercepted) => (new URL(intercepted.request().url()).origin === origin ? intercepted.continue() : intercepted.abort()));
    await page.goto(`${origin}/cfm/`, { waitUntil: "load" });

    // An example sits beside its rendering on a wide window, below it on a narrow one.
    const box = async (selector: string): Promise<{ x: number; y: number; width: number }> => {
      const found = await page.locator(selector).first().boundingBox();
      assert.ok(found, selector);
      return found;
    };
    const wideCode = await box("#example-1 + .cfm-example pre");
    const widePicture = await box("#example-1 + .cfm-example img");
    assert.ok(widePicture.x > wideCode.x + wideCode.width - 1 && Math.abs(widePicture.y - wideCode.y) < 4, `wide: the picture is beside the Markdown ${JSON.stringify([wideCode, widePicture])}`);
    await page.setViewportSize({ width: 420, height: 900 });
    const narrowCode = await box("#example-1 + .cfm-example pre");
    const narrowPicture = await box("#example-1 + .cfm-example img");
    assert.ok(narrowPicture.y > narrowCode.y + 20 && Math.abs(narrowPicture.x - narrowCode.x) < 4, `narrow: the picture is below the Markdown ${JSON.stringify([narrowCode, narrowPicture])}`);
    const sideways = (): Promise<{ scroll: number; client: number }> => page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, client: document.documentElement.clientWidth }));
    const narrowSize = await sideways();
    assert.ok(narrowSize.scroll <= narrowSize.client, `narrow: the page scrolls sideways (scrollWidth ${narrowSize.scroll}, clientWidth ${narrowSize.client})`);
    await page.setViewportSize({ width: 1280, height: 900 });
    const wideSize = await sideways();
    assert.ok(wideSize.scroll <= wideSize.client, `wide: the page scrolls sideways (scrollWidth ${wideSize.scroll}, clientWidth ${wideSize.client})`);

    // Every example has its own link, shown beside its number.
    const links = await page.evaluate(() => [...document.querySelectorAll("h4[id^='example-'] a.cfm-permalink")].map((link) => ({ href: link.getAttribute("href"), text: link.textContent, id: link.parentElement?.id })));
    assert.equal(links.length, examples.length, "one visible link per example");
    assert.ok(links.every((link) => link.href === `#${link.id}` && link.text === `#${link.id}`), "each link is the example's own, and its text says so");
    assert.ok(await page.locator("h4#example-1 a.cfm-permalink").isVisible(), "the link of an example is visible");
    assert.ok((await page.locator(".cfm-addresses").innerText()).includes("Each example has its own link"), "the page says each example has its own link");

    // Every picture of the page has loaded and carries the sentence of its example as its text.
    const pictures = await page.evaluate(() => [...document.querySelectorAll(".cfm-example img")].map((image) => ({ ok: (image as HTMLImageElement).complete && (image as HTMLImageElement).naturalWidth > 0 || (image as HTMLImageElement).loading === "lazy", alt: image.getAttribute("alt") ?? "" })));
    assert.equal(pictures.length, examples.length, "one picture per example");
    assert.ok(pictures.every((picture) => picture.alt.startsWith("Rendering of example ")), "each picture has its sentence as text");
    const last = `#example-${examples.length}`;
    await page.locator(last).scrollIntoViewIfNeeded();
    await page.waitForFunction((selector) => { const image = document.querySelector(`${selector} + .cfm-example img`) as HTMLImageElement | null; return !!image && image.complete && image.naturalWidth > 0; }, last);

    // Copy raw text puts the page's Markdown on the clipboard; Download .md saves cfm-<version>.md.
    await page.getByRole("button", { name: "Copy raw text" }).click();
    await page.getByText("Copied", { exact: true }).waitFor();
    // A Windows clipboard turns each line feed into a carriage return and a line feed.
    assert.equal((await page.evaluate(() => navigator.clipboard.readText())).replace(/\r\n/gu, "\n"), source, "the clipboard holds the Markdown source");
    const download = page.waitForEvent("download");
    await page.getByRole("link", { name: "Download .md" }).click();
    assert.equal((await download).suggestedFilename(), `cfm-${version}.md`);

    // The opened page names its social card, with its title and its picture, for a link pasted elsewhere.
    const tag = (name: string): Promise<string | null> => page.locator(`meta[property="${name}"], meta[name="${name}"]`).getAttribute("content");
    assert.equal(await tag("twitter:card"), "summary_large_image");
    assert.equal(await tag("og:title"), CFM_TITLE);
    assert.equal(await tag("twitter:title"), CFM_TITLE);
    assert.ok((await tag("og:image"))?.endsWith(`/${CFM_CARD_IMAGE}`), "the card names its picture");
    assert.deepEqual(errors, []);
    await context.close();
  } finally {
    await browser.close();
    server.closeAllConnections();
    server.close();
  }
});

test("the CFM pages carry the tags of their social card", { timeout: BUILD_TIMEOUT_MS }, async (t) => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-041#S1
  const probe = await launchOrSkip(t);
  if (!probe) return;
  await probe.close();
  const root = await pages();
  for (const folder of ["cfm", `cfm/${latestCfmVersion()}`]) {
    const html = fs.readFileSync(path.join(root, folder, "index.html"), "utf8");
    assert.ok(html.includes('<meta property="og:image" content="') && html.includes("og/cfm.png"), `${folder}: the Open Graph picture`);
    assert.ok(html.includes('<meta name="twitter:card" content="summary_large_image">'), `${folder}: the Twitter card`);
  }
});

test("each CFM page names the other's address, the fixed one and the latest one", { timeout: BUILD_TIMEOUT_MS }, async (t) => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-039#S1
  const probe = await launchOrSkip(t);
  if (!probe) return;
  await probe.close();
  const root = await pages();
  const version = latestCfmVersion();
  const server = serve(root);
  const browser = await chromium.launch();
  try {
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    const page = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
    const addresses = async (folder: string): Promise<{ text: string; links: Array<{ text: string; href: string }> }> => {
      await page.goto(`${origin}/${folder}`, { waitUntil: "load" });
      return page.evaluate(() => {
        const line = document.querySelector(".cfm-addresses") as HTMLElement;
        return { text: line.innerText, links: [...line.querySelectorAll("a")].map((link) => ({ text: link.textContent ?? "", href: link.href })) };
      });
    };
    const latest = await addresses("cfm/");
    assert.ok(latest.text.includes("latest version") && latest.text.includes(`cfm/${version}/`), `cfm/ names cfm/${version}/ in its text: ${latest.text}`);
    assert.ok(latest.links.some((link) => link.text === `cfm/${version}/` && link.href === `${origin}/cfm/${version}/`), "cfm/ links to the fixed address");
    const fixed = await addresses(`cfm/${version}/`);
    assert.ok(fixed.text.includes("cfm/") && fixed.text.includes("latest version") && fixed.text.includes(`cfm/${version}/`), `cfm/${version}/ names the latest address in its text: ${fixed.text}`);
    assert.ok(fixed.links.some((link) => link.text === "cfm/" && link.href === `${origin}/cfm/`), `cfm/${version}/ links to the latest address`);
  } finally {
    await browser.close();
    server.closeAllConnections();
    server.close();
  }
});

test("the examples are displayed in the Cream theme, and a display that differs from the stated result fails naming the example", { timeout: BUILD_TIMEOUT_MS }, async (t) => {
  // @tests_req SwRS-MDOKFSTUDIO-DELIV-040#S1
  const probe = await launchOrSkip(t);
  if (!probe) return;
  let server: Awaited<ReturnType<typeof startCaptureServer>> | undefined;
  try {
    const version = latestCfmVersion();
    const examples = parseCfmSource(readCfmSource(version)).examples;
    const expectations = readDisplayExpectations(version);
    const { origin } = server = await startCaptureServer(version);
    const attempt = async (number: number, change: (want: NonNullable<ReturnType<typeof expectations.get>>) => void): Promise<string> => {
      const example = examples[number - 1]!;
      const want = structuredClone(expectations.get(number)!);
      change(want);
      const opened = await openExample(probe, origin, example);
      try {
        await checkDisplayed(opened, example, want);
        return "";
      } catch (error) {
        return error instanceof Error ? error.message : String(error);
      } finally {
        await opened.close();
      }
    };
    // The Cream theme: nothing is stored, so the page shows the default theme mode, and the check asserts it.
    assert.equal(await attempt(1, () => undefined), "", "example 1 displays as stated, in the Cream theme");
    // A thread with no highlight, a thread that does not open, and a frame count other than stated fail, naming the example.
    assert.match(await attempt(1, (want) => { want.threads[0]!.id = "t_00000000"; }), /^example 1: the thread t_00000000 has no highlight/u);
    assert.match(await attempt(23, (want) => { want.threads[0]!.frames = 3; }), /^example 23: the page draws 2 frames for the thread t_8b9c0d1e, the stated result says 3/u);
    assert.match(await attempt(2, (want) => { want.diagnostics = []; want.kind = "thread"; want.threads = [{ id: "t_1a2b3c4d" }]; }), /^example 2: the thread t_1a2b3c4d has no highlight/u);
    // An element of a diagram: its box is highlighted, and a thread that only marks the whole diagram is not enough.
    assert.equal(await attempt(26, (want) => { assert.equal(want.threads[0]!.element, true); }), "", "example 26 highlights its box and opens its thread");
    assert.match(await attempt(25, (want) => { want.threads[0]!.element = true; }), /^example 25: the thread t_0d1e2f3a has no highlight over its element of the diagram/u);
  } finally {
    await probe.close();
    await server?.stop();
  }
});
