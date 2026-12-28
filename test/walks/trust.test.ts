/**
 * Walks of the trust use cases on the walk bench (`bench.ts`): one test per use-case path, each from
 * its starting state to its final result, as the user goes through it.
 */
import * as assert from "node:assert/strict";
import * as http from "node:http";
import type { AddressInfo } from "node:net";
import * as path from "node:path";
import { test } from "node:test";

import { hintOver } from "../page/chromiumPage";
import { recordConnections } from "../shared/connectionRecorder";
import { assertCopiesByKeyboard, assertCopyButtonInCorner } from "../shared/gfmReading";
import { readStudioTexts } from "../shared/studioTexts";
import { fixtures, openWalk, TIMEOUT_MS, until, type Walk } from "./bench";

const GROUP = "trust-security";
const CONTENT = "#sphinx-myst-preview-content";
/** The host every network address of `hostile.md` names; it never resolves. */
const REMOTE_HOST = "example.invalid";
const MOD = process.platform === "darwin" ? "Meta" : "Control";

/** The addresses the walk's browser asked for that are not the bench's (`data:` and `blob:` leave no machine). */
const outsideRequests = (walk: Walk): string[] =>
  walk.requests.filter((address) => !address.startsWith(`${walk.origin}/`) && !/^(?:data|blob):/u.test(address));

/** The decoded width of the image with the alternative text `alt`; 0 until it is decoded. */
const widthOfImage = (walk: Walk, alt: string): Promise<number> =>
  walk.page.locator(`${CONTENT} img[alt="${alt}"]`).evaluate((image: HTMLImageElement) =>
    (image.complete ? image.naturalWidth : 0));

// @tests_req StRS-MDOKFSTUDIO-TRUST-001#S1
test("in an untrusted workspace, the preview opens with restricted reads and the edited text reaches the file", async (t) => {
  const walk = await openWalk(t, { files: fixtures(GROUP, "edit-restricted.md"), open: "edit-restricted.md", trusted: false });
  if (!walk) return;
  assert.equal(walk.restrictedReads(), true, "an untrusted workspace opens with restricted reads");
  const toggle = walk.page.locator("[data-sphinx-preview-edit-toggle]");
  assert.equal(await toggle.getAttribute("aria-disabled"), null, "the edit button is enabled");
  await hintOver(walk.page);
  if ((await toggle.getAttribute("data-edit-mode")) !== "on") await toggle.click();
  await walk.page.locator(`${CONTENT} p`, { hasText: "First line of the restricted note." }).click();
  await walk.page.locator("[data-sphinx-preview-block-editor] textarea").waitFor({ timeout: TIMEOUT_MS });
  await walk.page.keyboard.press(process.platform === "darwin" ? "Meta+ArrowDown" : "Control+End");
  await walk.page.keyboard.type(" Typed in Restricted Mode.");
  await walk.page.keyboard.press(`${MOD}+s`);
  const edited = "First line of the restricted note. Typed in Restricted Mode.";
  await until("the save to write the edited text", () => walk.host.writes.some((write) => write.text.includes(edited)));
  assert.ok(walk.documentText().includes(edited), "the document holds the new text");
  assert.ok((await walk.textOf("edit-restricted.md")).includes(edited), "the file holds the new text");
});

// @tests_req StRS-MDOKFSTUDIO-TRUST-002#S1
test("an image beside the document is shown from an allowed folder", async (t) => {
  const alt = "A diagram kept next to the document";
  const walk = await openWalk(t, { files: fixtures(GROUP, "local-image.md", "diagram.svg"), open: "local-image.md" });
  if (!walk) return;
  const address = await walk.page.locator(`${CONTENT} img[alt="${alt}"]`).getAttribute("src") ?? "";
  assert.equal(address.split(/[?#]/u)[0], walk.addressOf("diagram.svg"), "the page holds an address of the file");
  const folder = path.dirname(walk.pathOf("diagram.svg"));
  assert.ok(walk.allowedFolders().some((root) => !path.relative(root, folder).startsWith("..")),
    `no allowed folder holds ${folder}: ${walk.allowedFolders().join(", ")}`);
  await until("the image to be decoded in the page", async () => await widthOfImage(walk, alt) > 0);
});

/** What the live page holds of what a hostile document would make it run or load. */
function foreignContent(host: string): {
  hostileRan: string; foreignScripts: string[]; active: string[]; handlers: string[]; loads: string[];
} {
  const content = document.getElementById("sphinx-myst-preview-content");
  const elements = Array.from(content?.querySelectorAll("*") ?? []);
  return {
    hostileRan: String((window as unknown as { hostileRan?: unknown }).hostileRan),
    // Every script of the page is one of the Studio's, loaded from its bundle, or plain data.
    foreignScripts: Array.from(document.scripts)
      .filter((script) => script.type !== "application/json" && !script.src.includes("/out/bundle/"))
      .map((script) => script.src || (script.textContent ?? "").slice(0, 100)),
    active: elements.filter((element) => element.matches("iframe, object, embed, frame, form, style, script"))
      .map((element) => element.tagName),
    handlers: Array.from(document.querySelectorAll("*"))
      .filter((element) => Array.from(element.attributes).some((entry) => entry.name.startsWith("on")))
      .map((element) => element.tagName),
    loads: Array.from(document.querySelectorAll("*"))
      .filter((element) => ["src", "data", "srcset", "poster", "action"]
        .some((name) => element.getAttribute(name)?.includes(host) === true)
        || (element.tagName === "LINK" && element.getAttribute("href")?.includes(host) === true)
        || (element.tagName === "A" && /^\s*javascript:/iu.test(element.getAttribute("href") ?? "")))
      .map((element) => element.tagName),
  };
}

// @tests_req StRS-MDOKFSTUDIO-TRUST-003#S1
test("a document with scripts and unsafe HTML is shown without running or loading anything of it", async (t) => {
  const walk = await openWalk(t, { files: fixtures(GROUP, "hostile.md"), open: "hostile.md" });
  if (!walk) return;
  await walk.page.locator(`${CONTENT} p`, { hasText: "The reader still sees this sentence." }).waitFor();
  const policy = await walk.page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute("content") ?? "";
  for (const directive of ["default-src 'none'", "connect-src 'none'", "frame-src 'none'", "object-src 'none'"]) {
    assert.ok(policy.includes(directive), `the policy lacks ${directive}: ${policy}`);
  }
  assert.doesNotMatch(policy, /unsafe-inline|unsafe-eval|(?:^|\s)\*(?:\s|;|$)/u);
  assert.deepEqual(await walk.page.evaluate(foreignContent, REMOTE_HOST),
    { hostileRan: "undefined", foreignScripts: [], active: [], handlers: [], loads: [] });
  assert.deepEqual(outsideRequests(walk), [], "the page asked for something outside the bench");
});

// @tests_req StRS-MDOKFSTUDIO-TRUST-004#S1
// @tests_req StRS-MDOKFSTUDIO-GFM-002#S1
test("the Copy button of a code block makes the host write the clipboard", async (t) => {
  const walk = await openWalk(t, { files: fixtures(GROUP, "copy-code.md"), open: "copy-code.md" });
  if (!walk) return;
  const button = walk.page.locator("[data-sphinx-preview-code-copy]");
  await hintOver(walk.page);
  await walk.page.locator(`${CONTENT} pre`).first().hover();
  await assertCopyButtonInCorner(walk.page);
  await button.click();
  await until("the host to write the code and the page to say Copied", async () =>
    walk.host.clipboard.length > 0 && await button.getAttribute("aria-label") === "Copied");
  const code = "const answer = 42;\nconsole.log(answer);\n";
  assert.deepEqual(walk.host.clipboard, [code]);
  await assertCopiesByKeyboard(walk.page, walk.page.keyboard, {
    empty: () => Promise.resolve(void walk.host.clipboard.splice(0)),
    read: () => Promise.resolve(walk.host.clipboard.at(-1) ?? ""),
  }, code);
  assert.deepEqual(walk.host.clipboard, [code]);
});

// @tests_req StRS-MDOKFSTUDIO-TRUST-004#S2
test("an edit of the document reaches the page as a content patch", async (t) => {
  const walk = await openWalk(t, { files: fixtures(GROUP, "host-patch.md"), open: "host-patch.md" });
  if (!walk) return;
  const identity = (): Promise<string | null> =>
    walk.page.evaluate(() => document.documentElement.getAttribute("data-sphinx-preview-request-id"));
  const before = await identity();
  // A new page would lose this mark; a patch keeps it.
  await walk.page.evaluate(() => Object.assign(window, { walkMark: "before the edit" }));
  await walk.typeInEditor("\n\nThe paragraph added by the edit.");
  await walk.page.locator(`${CONTENT} p`, { hasText: "The paragraph added by the edit." }).waitFor({ timeout: TIMEOUT_MS });
  assert.equal(await walk.page.evaluate(() => (window as unknown as { walkMark?: string }).walkMark), "before the edit",
    "the page was loaded again instead of patched");
  assert.notEqual(await identity(), before, "the page does not carry the identity of the new render");
});

// @tests_req StRS-MDOKFSTUDIO-TRUST-005#S1
test("the texts Studio shows in the preview speak of the preview and never of Sphinx", async (t) => {
  const walk = await openWalk(t, { files: fixtures(GROUP, "installed.md"), open: "installed.md" });
  if (!walk) return;
  const texts = await walk.page.evaluate(readStudioTexts);
  assert.ok(texts.length > 0, "Studio shows no text of its own");
  assert.deepEqual(texts.filter((text) => /sphinx/iu.test(text)), []);
  assert.ok(texts.some((text) => /preview/iu.test(text)), `no text speaks of the preview: ${texts.join(" | ")}`);
});

// @tests_req StRS-MDOKFSTUDIO-TRUST-007#S1
test("showing code, maths and diagrams opens no connection", async (t) => {
  const recorder = recordConnections();
  t.after(() => recorder.stop());
  const walk = await openWalk(t, { files: fixtures(GROUP, "offline.md"), open: "offline.md" });
  if (!walk) return;
  for (const rendered of [
    `${CONTENT} pre`,
    `${CONTENT} .katex`,
    `${CONTENT} .myst-mermaid-diagram img.myst-mermaid-image`,
    `${CONTENT} .myst-plantuml-diagram img.myst-plantuml-image`,
  ]) {
    await walk.page.locator(rendered).first().waitFor({ timeout: TIMEOUT_MS });
  }
  assert.deepEqual(recorder.connections.map((entry) => entry.target), [], "the host process opened a connection");
  assert.deepEqual(outsideRequests(walk), [], "the page opened a connection");

  // The recorders are proved by a deliberate connection of the host process and of the page.
  const foreign = http.createServer((_request, response) => { response.end("foreign"); });
  await new Promise<void>((resolve) => foreign.listen(0, "127.0.0.1", resolve));
  t.after(() => { foreign.closeAllConnections(); foreign.close(); });
  const port = (foreign.address() as AddressInfo).port;
  await new Promise<void>((resolve, reject) => {
    http.get({ host: "127.0.0.1", port, path: "/host" }, (response) => {
      response.resume();
      response.on("end", resolve);
    }).on("error", reject);
  });
  assert.ok(recorder.connections.some((entry) => entry.target === `127.0.0.1:${port}`),
    `the recorder of the host missed a connection: ${recorder.connections.map((entry) => entry.target).join(", ")}`);
  await walk.page.goto(`http://127.0.0.1:${port}/page`);
  assert.deepEqual(outsideRequests(walk), [`http://127.0.0.1:${port}/page`]);
});

// What the bench itself promises, on which the walks above rest.
test("the bench serves a file only from a folder the session allows", async (t) => {
  const walk = await openWalk(t, {
    files: {
      "note.md": "![Inside](diagram.svg)\n",
      "diagram.svg": fixtures(GROUP, "diagram.svg")["diagram.svg"],
      "../outside/secret.svg": fixtures(GROUP, "diagram.svg")["diagram.svg"],
    },
    open: "note.md",
  });
  if (!walk) return;
  assert.equal((await fetch(walk.addressOf("diagram.svg"))).status, 200);
  assert.equal((await fetch(walk.addressOf("../outside/secret.svg"))).status, 403);
});

test("the bench gives an untrusted workspace restricted reads", async (t) => {
  const setup = { files: { "docs/note.md": "A note.\n" }, open: "docs/note.md" };
  const trusted = await openWalk(t, setup);
  if (!trusted) return;
  assert.equal(trusted.restrictedReads(), false);
  const folder = path.dirname(trusted.pathOf("docs/note.md"));
  assert.ok(!trusted.allowedFolders().includes(folder), "a trusted preview allows the workspace folder, not the document's");
  await trusted.close();
  const untrusted = await openWalk(t, { ...setup, trusted: false });
  if (!untrusted) return;
  assert.equal(untrusted.restrictedReads(), true);
  assert.ok(untrusted.allowedFolders().includes(folder), "restricted reads allow the folder of the document");
});
