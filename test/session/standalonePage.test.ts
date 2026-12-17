/**
 * A standalone page: with a resolver in inline mode the builder writes a placeholder where it would
 * write the URL of a bundle file (`src/session/webview.ts`), and `assembleStandalonePage` fills the
 * placeholders with the host's texts. A resolver without inline mode gets the page it always got.
 */
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import { createRequire } from "node:module";
import * as os from "node:os";
import * as path from "node:path";
import { after, test } from "node:test";
import * as vm from "node:vm";

import { standaloneKatexStylesheet } from "../../src/core/preview/pageBuildEntry";
import { assembleStandalonePage, assetPlaceholder, type PageAssetName } from "../../src/core/preview/standalonePage";
import { PREVIEW_THEME_CSS } from "../../src/core/preview/previewStyles";
import { PAGE_STATE_ATTRIBUTE } from "../../src/core/protocol/framePage";
import { renderPreviewDocument } from "../../src/core/render/renderPipeline";
import type { AssetResolver } from "../../src/host-api/assetResolver";
import { createNodeFileSystem } from "../../src/node-services/nodeFileSystem";
import { buildPreviewWebviewHtml, buildStatusWebviewHtml } from "../../src/session/webview";
import { RenderingController } from "../../src/session/features/rendering";
import type { PreviewManager } from "../../src/session/previewManager";
import type { PreviewSession } from "../../src/session/previewSession";
import { attribute, findElements, parseHtml, type HtmlElement } from "../core/render/dom";
import { sampleScene } from "../page/excalidrawScenes";
import { TWO_BOXES } from "../page/drawioScenes";
import { pageText } from "../../src/core/preview/pageParts";

const workspace = fs.mkdtempSync(path.join(os.tmpdir(), "studio-standalone-"));
after(() => fs.rmSync(workspace, { recursive: true, force: true }));

const BUNDLE = "https://bundle.example/";
const FILES = "https://files.example";

/** The bundle files the builder asked a URL of. */
const asked: string[] = [];
const urls: AssetResolver = {
  cspSource: FILES,
  resourceUri: (filePath) => `${FILES}/${path.basename(filePath)}`,
  bundleUri: (...segments) => {
    asked.push(segments.join("/"));
    return BUNDLE + segments.join("/");
  },
};
const inline: AssetResolver = { ...urls, inlineBundles: true };

const fence = (language: string, body: string): string => `\`\`\`${language}\n${body}\n\`\`\`\n`;

const EVERY_KIND = [
  "# Everything",
  "",
  "A formula $a^2$.",
  "",
  fence("mermaid", "flowchart LR\n  A --> B"),
  fence("plantuml", "@startuml\nA -> B\n@enduml"),
  fence("vega-lite", '{"mark":"bar","data":{"values":[]}}'),
  fence("excalidraw", sampleScene()),
  fence("drawio", TWO_BOXES),
].join("\n");

async function built(markdown: string, assets: AssetResolver): Promise<{ html: string; nonce: string }> {
  const documentPath = path.join(workspace, "doc.md");
  const rendered = await renderPreviewDocument({
    files: createNodeFileSystem(),
    document: { uri: { scheme: "file", fsPath: documentPath }, languageId: "markdown", version: 1, getText: () => markdown },
    workspaceRoot: workspace,
    requestId: 1,
    isWorkspaceTrusted: () => true,
    plantUmlEngine: "builtin",
  });
  const context = { documentId: "file:///doc.md", revision: 1, requestId: 1, activeSourceFile: documentPath };
  const page = await buildPreviewWebviewHtml(createNodeFileSystem(), rendered.html, workspace, assets, context, workspace, undefined, undefined, [], "builtin");
  return { html: pageText(page), nonce: page.nonce };
}

const elements = (html: string, tagName: string): HtmlElement[] => findElements(parseHtml(html), (element) => element.tagName === tagName);
const placeholders = (html: string): HtmlElement[] =>
  elements(html, "script").filter((element) => attribute(element, "type") === "application/x-studio-asset");
const names = (html: string): string[] => placeholders(html).map((element) => attribute(element, "data-studio-asset")!);
const text = (element: HtmlElement): string => element.childNodes.map((node) => ("value" in node ? String(node.value) : "")).join("");
const policy = (html: string): string => attribute(
  elements(html, "meta").find((element) => attribute(element, "http-equiv") === "Content-Security-Policy")!, "content")!;

const standalonePolicy = (nonce: string, origins: string): string => [
  "default-src 'none'", `img-src data:${origins}`, `style-src 'nonce-${nonce}'`, "font-src data:", `media-src data:${origins}`,
  `script-src 'nonce-${nonce}'`, "connect-src 'none'", "frame-src 'none'", "object-src 'none'", "worker-src 'none'",
  "base-uri 'none'", "form-action 'none'",
].join("; ");

const MARKERS: Readonly<Record<string, string>> = {
  runtime: "data-sphinx-preview-scroll-sync",
  katex: "data-studio-math-stylesheet",
  mermaid: "data-sphinx-preview-mermaid",
  plantuml: "data-sphinx-preview-plantuml",
  vega: "data-sphinx-preview-vega",
  excalidraw: "data-sphinx-preview-excalidraw",
  drawio: "data-sphinx-preview-drawio",
};
const ENGINES = ["mermaid", "plantuml", "vega", "excalidraw", "drawio"];

// @tests_req SwRS-MDOKFSTUDIO-TRUST-018#S2
// @tests_req SwRS-MDOKFSTUDIO-TRUST-018#S6
test("inline mode is taken before a bundle URL: placeholders, no bundle URL, a policy with no host source", async () => {
  asked.length = 0;
  const page = await built(EVERY_KIND, inline);

  assert.deepEqual(asked, [], "no bundle URL is asked of a resolver in inline mode");
  assert.doesNotMatch(page.html, /bundle\.example/u, "no src, href or url() names a file of the bundle");
  assert.deepEqual(names(page.html).sort(), ["styles", "runtime", "katex", ...ENGINES].sort());
  for (const element of placeholders(page.html)) {
    const name = attribute(element, "data-studio-asset")!;
    assert.equal(attribute(element, "nonce"), page.nonce, name);
    if (MARKERS[name]) assert.notEqual(attribute(element, MARKERS[name]), undefined, `${name} keeps its marker`);
    assert.equal(text(element), "", name);
  }
  const order = names(page.html);
  for (const engine of ENGINES) {
    assert.ok(order.indexOf("runtime") < order.indexOf(engine), `the runtime runs before ${engine}`);
  }
  assert.equal(policy(page.html), standalonePolicy(page.nonce, ` ${FILES}`));
  assert.equal(policy((await built("Text.\n", { ...inline, cspSource: "" })).html).split("; ")[1], "img-src data:");

  // The same document with URLs: the bundle files, no placeholder, no state element.
  const linked = await built(EVERY_KIND, urls);
  assert.deepEqual(names(linked.html), []);
  assert.ok(!linked.html.includes(PAGE_STATE_ATTRIBUTE));
  assert.match(linked.html, /src="https:\/\/bundle\.example\/preview\.js"/u);
  assert.match(linked.html, /src="https:\/\/bundle\.example\/mermaidPreview\.js"/u);
  // Changed for CR-606: a script runs by its nonce alone, whatever the host origin of the files.
  assert.match(policy(linked.html), /script-src 'nonce-[^ ;']+'(;|$)/u);

  // A host that serves no bundle and asks for no inline mode: the styles are in the page, as before.
  const bare = await built("Text.\n", { ...urls, bundleUri: () => undefined });
  assert.ok(bare.html.includes(PREVIEW_THEME_CSS.slice(0, 200)));
  assert.deepEqual(names(bare.html), []);
  assert.ok(!bare.html.includes("preview.js"));
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-043#S2
// @tests_req SwRS-MDOKFSTUDIO-MYST-026#S2
test("a standalone page asks only for the engines and the style sheets its document needs", async () => {
  assert.deepEqual(names((await built("Plain text.\n", inline)).html).sort(), ["runtime", "styles"]);
  assert.deepEqual(names((await built(fence("mermaid", "flowchart LR\n  A --> B"), inline)).html).sort(), ["mermaid", "runtime", "styles"]);
  assert.deepEqual(names((await built("$a^2$\n", inline)).html).sort(), ["katex", "runtime", "styles"]);
});

// @tests_req SwRS-MDOKFSTUDIO-TRUST-018#S4
// @tests_req SwRS-MDOKFSTUDIO-MYST-026#S3
test("assembly puts each asset in its element with the nonce, and nothing where the host lacks one", async () => {
  const page = await built(EVERY_KIND, inline);
  const lacking: PageAssetName[] = ["katex", "mermaid"];
  const html = assembleStandalonePage(page.html, page.nonce, (name) => (lacking.includes(name) ? undefined : `/* asset ${name} */`), { zoom: 2 });

  assert.doesNotMatch(html, /x-studio-asset|data-studio-asset/u, "no placeholder is left");
  const filled = (tagName: string): HtmlElement[] => elements(html, tagName).filter((element) => text(element).startsWith("/* asset "));
  assert.deepEqual(filled("style").map(text), ["/* asset styles */"]);
  assert.deepEqual(filled("script").map(text).sort(),
    ["runtime", "plantuml", "vega", "excalidraw", "drawio"].map((name) => `/* asset ${name} */`).sort());
  for (const element of [...filled("script"), ...filled("style")]) {
    const name = text(element).slice("/* asset ".length, -" */".length);
    assert.equal(attribute(element, "nonce"), page.nonce, name);
    assert.equal(attribute(element, "type"), undefined, `${name} is a classic element`);
    if (MARKERS[name]) assert.notEqual(attribute(element, MARKERS[name]), undefined, `${name} keeps its marker`);
  }
  assert.equal(elements(html, "link").length, 0);
  const state = elements(html, "script").filter((element) => attribute(element, PAGE_STATE_ATTRIBUTE) !== undefined);
  assert.deepEqual(state.map((element) => [attribute(element, "type"), JSON.parse(text(element))]), [["application/json", { zoom: 2 }]]);
  assert.ok(!assembleStandalonePage(page.html, page.nonce, () => undefined).includes(PAGE_STATE_ATTRIBUTE), "no state, no element");
});

// @tests_req SwRS-MDOKFSTUDIO-TRUST-018#S5
test("the text of an asset or of the saved state cannot end its element", () => {
  const script = [
    'var a = "</script><!--<script>$& $\' $1</head>";',
    "var b = /<\\/script>|<!--/u.source;",
    "var c = `</SCRIPT >`;",
  ].join("\n");
  const style = 'body::after { content: "</style><script>$&"; }';
  const page = `<!DOCTYPE html><html><head>${assetPlaceholder("styles", "n+1")}</head><body>${assetPlaceholder("runtime", "n+1")}</body></html>`;
  const state = { text: "</script><!--</head>" };

  const html = assembleStandalonePage(page, "n+1", (name) => (name === "styles" ? style : script), state);

  const [stateElement, runtime] = elements(html, "script");
  assert.equal(elements(html, "script").length, 2, "no text opened an element of its own");
  assert.deepEqual(JSON.parse(text(stateElement!)), state);
  const values = (code: string): unknown => vm.runInNewContext(`${code}\n;[a, b.replace(/\\\\x3C!--/u, "<!--").replace(/\\\\\\//gu, "/"), c]`);
  assert.deepEqual(JSON.stringify(values(text(runtime!))), JSON.stringify(values(script)), "the script means what it meant");
  const [sheet] = elements(html, "style");
  assert.equal(elements(html, "style").length, 1);
  assert.equal(text(sheet!), 'body::after { content: "<\\/style><script>$&"; }');
});

// @tests_req SwRS-MDOKFSTUDIO-MYST-026#S1
test("the KaTeX style sheet of a standalone page holds each font it names as a data URL", () => {
  const katex = path.dirname(createRequire(__filename).resolve("katex"));
  const css = standaloneKatexStylesheet(fs.readFileSync(path.join(katex, "katex.min.css"), "utf8"), () => "data:font/woff2;base64,AA==");

  const urlsOfSheet = [...css.matchAll(/url\(([^)]*)\)/gu)].map((match) => match[1]);
  assert.ok(urlsOfSheet.length >= 20, "the fonts of KaTeX");
  assert.deepEqual([...new Set(urlsOfSheet)], ["data:font/woff2;base64,AA=="]);
});

// @tests_req SwRS-MDOKFSTUDIO-TRUST-018#S3
// @tests_req SwRS-MDOKFSTUDIO-TRUST-018#S6
test("a status page of an inline resolver carries the standalone policy, another the VS Code one", () => {
  const standalone = buildStatusWebviewHtml("pending", "", "Waiting.", [], true);
  const nonce = /nonce="([^"]+)"/u.exec(standalone)![1]!;
  assert.equal(policy(standalone), standalonePolicy(nonce, ""));

  const webview = buildStatusWebviewHtml("pending", "vscode-webview://csp", "Waiting.");
  assert.match(policy(webview), /style-src vscode-webview:\/\/csp 'nonce-/u);
  // A nonce may start with "-": cut each form on its own delimiter, not on a character class.
  const withoutNonce = (html: string): string => html.replace(/nonce="[^"]*"/gu, 'nonce="N"').replace(/'nonce-[^']*'/gu, "'nonce-N'");
  assert.equal(withoutNonce(webview),
    withoutNonce(buildStatusWebviewHtml("pending", "vscode-webview://csp", "Waiting.", [], undefined)));
});

// @tests_req SwRS-MDOKFSTUDIO-TRUST-018#S3
test("the pending and missing-source pages of a session with an inline resolver are standalone ones", () => {
  const session = (): PreviewSession => ({
    disposed: false,
    status: "success",
    shownStatus: undefined,
    webview: { html: "", diagnostics: [], nonce: "n" },
    probe: { htmlAssignments: 0 },
    page: { resourceRoots: [], recordKeepsLoadedNonce: false },
    edits: { active: undefined, lock: { pageEditorOpen: false, drop: () => undefined }, watchedPageEditorId: undefined },
    overlay: { timer: undefined, due: false, visible: false },
    queue: { cancel: () => undefined, clearLastGood: () => undefined },
    panel: { html: "", cspSource: "", assets: inline, setResourceRoots: () => undefined },
  }) as unknown as PreviewSession;
  const controller = new RenderingController({} as unknown as PreviewManager);

  const pending = session();
  controller.showPending(pending, true);
  const missing = session();
  controller.setMissingSource(missing);

  for (const [status, preview] of [["pending", pending], ["missing-source", missing]] as const) {
    assert.match(preview.panel.html, new RegExp(`data-sphinx-preview-status="${status}"`, "u"));
    const nonce = /nonce="([^"]+)"/u.exec(preview.panel.html)![1]!;
    assert.equal(policy(preview.panel.html), standalonePolicy(nonce, ""), status);
  }
});
