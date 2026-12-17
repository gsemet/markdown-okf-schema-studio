/**
 * Requirement tests of the page build (`buildPreviewWebviewHtml`, which sanitizes the rendered HTML
 * and adds the policy and the extension scripts) for rows no other test checked: embed, object and
 * form, a srcset with no safe candidate, wiki links, a bad anchor, xlink:href, the stylesheet
 * removals, a policy meta in the body and the nonce of the diagram scripts and the maths style. The page insertions of the host (the
 * accessibility style, the toolbar, the status and the runtime scripts) are checked against attribute
 * values and comments that hold a fake tag.
 * Each test asserts the behaviour of the current code.
 */
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { afterEach, test } from "node:test";

import { parse, serialize } from "parse5";

import { statusMarkup } from "../../src/core/preview/previewStatus";
import { escapeHtml } from "../../src/core/syntax/markdownSyntax";
import { renderPreviewDocument, type PreviewDiagnostic } from "../../src/core/render/renderPipeline";
import { buildPreviewWebviewHtml, setPreviewStatus } from "../../src/session/webview";
import { fakeAssetResolver } from "../shared/fakeAssets";
import { createNodeFileSystem } from "../../src/node-services/nodeFileSystem";
import { attribute, findElement, findElements, parseHtml, type HtmlElement } from "../core/render/dom";
import { pageText } from "../../src/core/preview/pageParts";

const directories: string[] = [];

afterEach(() => {
  for (const directory of directories.splice(0)) {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

function folder(): string {
  const directory = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "trust-page-build-")));
  directories.push(directory);
  return directory;
}

async function build(content: string, directory = folder()) {
  const assets = fakeAssetResolver({ cspSource: "vscode-webview://csp", url: (filePath) => `webview:/${filePath}`, extensionRoot: directory });
  return await buildPreviewWebviewHtml(createNodeFileSystem(),
    `<html><head></head><body><main id="sphinx-myst-preview-content">${content}</main></body></html>`,
    directory, assets, undefined, undefined, undefined, undefined, [], "builtin",
  );
}

const codes = (diagnostics: ReadonlyArray<{ code: string }>, code: string): number =>
  diagnostics.filter((entry) => entry.code === code).length;

// @tests_req SwRS-MDOKFSTUDIO-TRUST-009#S1
test("an embed, an object and a form are removed with their content and each records blocked-active-element", async () => {
  const built = await build(
    '<p>before</p><embed src="movie.swf"><object data="file.pdf"><p>inside-object</p></object>'
    + '<form action="/send"><input name="q"><p>inside-form</p></form><p>after</p>',
  );
  assert.doesNotMatch(pageText(built), /<embed|<object|<form|<input|inside-object|inside-form/iu);
  assert.match(pageText(built), /<p[^>]*>before<\/p>/u);
  assert.match(pageText(built), /<p[^>]*>after<\/p>/u);
  const removed = built.diagnostics.filter((entry) => entry.code === "blocked-active-element").map((entry) => entry.message);
  assert.deepEqual(removed, [
    "Removed <embed> from preview output.",
    "Removed <object> from preview output.",
    "Removed <form> from preview output.",
  ]);
});

// @tests_req SwRS-MDOKFSTUDIO-TRUST-008#S4
test("the lookup ignores the query and fragment of a reference and the webview address ends with them", async () => {
  const directory = folder();
  fs.writeFileSync(path.join(directory, "image.png"), "png");
  const built = await build(
    '<img src="image.png?v=1#preview" alt="query"><img src="image.png#a?b" alt="hash">',
    directory,
  );
  const sourceOf = (alt: string): string =>
    /src="([^"]*)"/u.exec(new RegExp(`<img[^>]*alt="${alt}"[^>]*>`, "u").exec(pageText(built))?.[0] ?? "")?.[1] ?? "";
  assert.match(sourceOf("query"), /^webview:\/[^?#]*image\.png\?v=1#preview$/u);
  assert.match(sourceOf("hash"), /^webview:\/[^?#]*image\.png#a\?b$/u);
  assert.equal(codes(built.diagnostics, "missing-resource"), 0);
});

// @tests_req SwRS-MDOKFSTUDIO-TRUST-008#S7
test("a srcset whose candidates are all refused is removed and records blocked-srcset", async () => {
  const directory = folder();
  fs.writeFileSync(path.join(directory, "local.png"), "png");
  const built = await build(
    '<img src="local.png" srcset="data:image/png;base64,AAAA 1x, javascript:alert(1) 2x" alt="refused">'
    + '<img src="local.png" srcset="local.png 1x, data:image/png;base64,AAAA 2x" alt="mixed">',
    directory,
  );
  const refused = /<img[^>]*alt="refused"[^>]*>/u.exec(pageText(built))?.[0] ?? "";
  assert.ok(refused, pageText(built));
  assert.doesNotMatch(refused, /srcset/u, "the attribute is removed");
  assert.match(refused, /src="webview:\//u, "the src of the image is still served");
  const mixed = /<img[^>]*alt="mixed"[^>]*>/u.exec(pageText(built))?.[0] ?? "";
  assert.match(mixed, /srcset="webview:\/[^" ]*local\.png 1x"/u, "only the local candidate stays");
  const srcset = built.diagnostics.filter((entry) => entry.code === "blocked-srcset");
  assert.equal(srcset.length, 1);
  assert.equal(srcset[0]?.message, "Removed a srcset with no safe local candidates.");
});

// @tests_req SwRS-MDOKFSTUDIO-TRUST-010#S2
test("a wiki link is routed by the host, a bad anchor and javascript: lose their href with blocked-navigation", async () => {
  const built = await build('<a href="wiki:Some Page">wiki</a><a href="# x">bad</a><a href="javascript:alert(1)">script</a>');
  assert.match(pageText(built), /<a href="#" data-sphinx-preview-navigation="wiki:Some Page">wiki<\/a>/u);
  const bad = /<a[^>]*>bad<\/a>/u.exec(pageText(built))?.[0] ?? "";
  assert.doesNotMatch(bad, /href=/u, "no href remains on the bad anchor");
  assert.match(bad, /data-sphinx-preview-navigation="# x"/u);
  const script = /<a[^>]*>script<\/a>/u.exec(pageText(built))?.[0] ?? "";
  assert.doesNotMatch(script, /href=/u);
  const blocked = built.diagnostics.filter((entry) => entry.code === "blocked-navigation");
  assert.deepEqual(blocked.map((entry) => entry.value), ["# x", "javascript:alert(1)"]);
  for (const entry of blocked) {
    assert.equal(entry.message, "Removed navigation outside the preview policy.");
  }
});

// @tests_req SwRS-MDOKFSTUDIO-TRUST-010#S3
test("an SVG xlink:href is treated like an HTML link: blocked loses its address, allowed keeps it, both keep the request for the host", async () => {
  const built = await build(
    '<svg><a xlink:href="javascript:alert(2)"><text>blocked</text></a><a xlink:href="#section"><text>allowed</text></a></svg>',
  );
  const blocked = /<a[^>]*><text>blocked/u.exec(pageText(built))?.[0] ?? "";
  assert.ok(blocked, pageText(built));
  assert.doesNotMatch(blocked, /href=/u, "the blocked address is removed");
  const allowed = /<a[^>]*><text>allowed/u.exec(pageText(built))?.[0] ?? "";
  assert.match(allowed, /xlink:href="#section"/u, "the allowed address is kept");
  assert.equal(codes(built.diagnostics, "blocked-navigation"), 1);
  // The HTML parser names the attribute href (with the xlink prefix), so both links get the
  // navigation attribute like an HTML link, and the host routes the click.
  assert.match(blocked, /data-sphinx-preview-navigation="javascript:alert\(2\)"/u);
  assert.match(allowed, /data-sphinx-preview-navigation="#section"/u);
});

// @tests_req SwRS-MDOKFSTUDIO-TRUST-010#S4
test("a linked stylesheet is removed: inside the roots it is ignored, outside it is refused, each with blocked-stylesheet", async () => {
  const directory = folder();
  fs.writeFileSync(path.join(directory, "theme.css"), "p { color: red }");
  const built = await build('<link rel="stylesheet" href="theme.css"><link rel="stylesheet" href="../../../outside.css"><p>Text</p>', directory);
  assert.doesNotMatch(pageText(built), /<link|theme\.css|outside\.css/u);
  const stylesheets = built.diagnostics.filter((entry) => entry.code === "blocked-stylesheet");
  assert.deepEqual(stylesheets.map((entry) => [entry.message, entry.value]), [
    ["Removed a stylesheet outside staged output.", "../../../outside.css"],
    ["Ignored a linked stylesheet; the preview supplies its own theme.", path.join(directory, "theme.css")],
  ]);
});

// @tests_req SwRS-MDOKFSTUDIO-TRUST-006#S4
test("a policy meta element in the body is kept as an inert element; only the policy of the head applies", async () => {
  const built = await build('<meta http-equiv="Content-Security-Policy" content="default-src *"><p>Text</p>');
  const head = /<head>([\s\S]*?)<\/head>/u.exec(pageText(built))?.[1] ?? "";
  assert.equal(head.match(/http-equiv="Content-Security-Policy"/gu)?.length, 1);
  assert.match(head, /content="default-src 'none';/u);
  const body = /<body>([\s\S]*)<\/body>/u.exec(pageText(built))?.[1] ?? "";
  assert.match(body, /<meta content="default-src \*">/u, "the element in the body is not removed");
  assert.doesNotMatch(body, /http-equiv/u, "it loses its http-equiv attribute, so it sets no policy");
  assert.equal(pageText(built).match(/http-equiv="Content-Security-Policy"/gu)?.length, 1);
});

// @tests_req SwRS-MDOKFSTUDIO-TRUST-007#S2
test("the Mermaid and PlantUML scripts and the maths style carry the page nonce", async () => {
  const directory = folder();
  const documentPath = path.join(directory, "page.md");
  const markdown = "```mermaid\ngraph TD; A-->B\n```\n\n```plantuml\n@startuml\nA -> B\n@enduml\n```\n\n$$\n\\sqrt{x^2}\n$$\n";
  fs.writeFileSync(documentPath, markdown);
  const rendered = await renderPreviewDocument({
    files: createNodeFileSystem(),
    document: { uri: { scheme: "file", fsPath: documentPath }, languageId: "markdown", version: 1, getText: () => markdown },
    workspaceRoot: directory, requestId: 1, isWorkspaceTrusted: () => true, plantUmlEngine: "builtin",
  });
  const assets = fakeAssetResolver({ cspSource: "vscode-webview://csp", url: (filePath) => `webview:/${filePath}`, extensionRoot: directory });
  const html = pageText(await buildPreviewWebviewHtml(createNodeFileSystem(), rendered.html, directory, assets, undefined, undefined, undefined, undefined, [], "builtin"));
  const nonce = /'nonce-([^']+)'/u.exec(html)?.[1];
  assert.ok(nonce);
  const mermaid = /<script[^>]*data-sphinx-preview-mermaid[^>]*>/u.exec(html)?.[0] ?? "";
  const plantuml = /<script[^>]*data-sphinx-preview-plantuml[^>]*>/u.exec(html)?.[0] ?? "";
  assert.match(mermaid, new RegExp(`nonce="${nonce}"`, "u"), "the Mermaid script");
  assert.match(plantuml, new RegExp(`nonce="${nonce}"`, "u"), "the PlantUML script");
  assert.match(html, /class="[^"]*katex/u, "the maths block is rendered");
  const styles = html.match(/<style\b[^>]*>/gu) ?? [];
  assert.ok(styles.length > 0);
  for (const style of styles) {
    assert.match(style, new RegExp(`nonce="${nonce}"`, "u"), style);
  }
  for (const script of html.match(/<script\b[^>]*>/gu) ?? []) {
    if (/type="application\/json"/u.test(script)) continue;
    assert.match(script, new RegExp(`nonce="${nonce}"`, "u"), script);
  }
});

interface ParsedNode {
  nodeName: string;
  attrs?: { name: string; value: string }[];
  childNodes?: ParsedNode[];
}

const findNodes = (node: ParsedNode, name: string): ParsedNode[] => [
  ...(node.nodeName === name ? [node] : []),
  ...(node.childNodes ?? []).flatMap((child) => findNodes(child, name)),
];

async function buildFromMarkdown(markdown: string, directory = folder()): Promise<string> {
  const documentPath = path.join(directory, "page.md");
  fs.writeFileSync(documentPath, markdown);
  const rendered = await renderPreviewDocument({
    files: createNodeFileSystem(),
    document: { uri: { scheme: "file", fsPath: documentPath }, languageId: "markdown", version: 1, getText: () => markdown },
    workspaceRoot: directory, requestId: 1, isWorkspaceTrusted: () => true, plantUmlEngine: "builtin",
  });
  const assets = fakeAssetResolver({ cspSource: "vscode-webview://csp", url: (filePath) => `webview:/${filePath}`, extensionRoot: directory });
  return pageText(await buildPreviewWebviewHtml(createNodeFileSystem(), rendered.html, directory, assets, undefined, undefined, undefined, undefined, [], "builtin"));
}

async function buildFromPage(page: string): Promise<string> {
  const directory = folder();
  const assets = fakeAssetResolver({ cspSource: "vscode-webview://csp", url: (filePath) => `webview:/${filePath}`, extensionRoot: directory });
  return pageText(await buildPreviewWebviewHtml(createNodeFileSystem(), page, directory, assets, undefined, undefined, undefined, undefined, [], "builtin"));
}

function checkPolicyAndScripts(html: string): void {
  const nonce = /'nonce-([^']+)'/u.exec(html)?.[1];
  assert.ok(nonce, html);
  const document = parse(html) as unknown as ParsedNode;
  const [head] = findNodes(document, "head");
  assert.ok(head, html);
  const elements = (head.childNodes ?? []).filter((node) => node.nodeName !== "#text" && node.nodeName !== "#comment");
  const policies = elements.filter((node) => node.nodeName === "meta" && node.attrs?.some((a) => a.name === "http-equiv" && a.value.toLowerCase() === "content-security-policy"));
  assert.equal(policies.length, 1, html);
  assert.equal(elements[0], policies[0], "the policy is the first element of the head");
  assert.match(policies[0]?.attrs?.find((a) => a.name === "content")?.value ?? "", /^default-src 'none'/u);
  for (const script of findNodes(document, "script")) {
    if (script.attrs?.some((a) => a.name === "type" && a.value === "application/json")) continue;
    assert.equal(script.attrs?.find((a) => a.name === "nonce")?.value, nonce, `script without the page nonce in ${html}`);
  }
}

// @tests_req SwRS-MDOKFSTUDIO-TRUST-006#S6
test("a head or a meta with a > in an attribute cannot move or remove the policy, from a document or from a page", async () => {
  const vector1 = '<head title=">" class="><script>alert(1)</script>">';
  const vector2 = '<meta name="author" content="http-equiv=content-security-policy" title="><script src=x></script>">';
  for (const vector of [vector1, vector2]) {
    // The renderer may drop the element before the page build; the page build must hold on its own.
    checkPolicyAndScripts(await buildFromMarkdown(`${vector}\n\nparagraph\n`));
    checkPolicyAndScripts(await buildFromPage(`<html>${vector.startsWith("<head") ? vector : `<head>${vector}`}</head><body><p>paragraph</p></body></html>`));
  }
});

// @tests_req SwRS-MDOKFSTUDIO-TRUST-006#S6
test("a page whose text mentions http-equiv parses to the same document as one that does not", async () => {
  const body = "```mermaid\ngraph TD; A-->B\n```\n\n$$\n\\sqrt{x^2}\n$$\n\n";
  const directory = folder();
  const normalize = (html: string, text: string): string => {
    const nonce = /'nonce-([^']+)'/u.exec(html)?.[1] ?? "";
    assert.ok(nonce);
    return serialize(parse(html)).split(nonce).join("NONCE").split(`about ${text}`).join("about TEXT");
  };
  const mentioned = await buildFromMarkdown(`${body}about http-equiv\n`, directory);
  const plain = await buildFromMarkdown(`${body}about something\n`, directory);
  assert.equal(normalize(mentioned, "http-equiv"), normalize(plain, "something"));
  const head = findNodes(parse(mentioned) as unknown as ParsedNode, "head")[0];
  const policies = (head?.childNodes ?? []).filter((node) => node.attrs?.some((a) => a.name === "http-equiv"));
  assert.equal(policies.length, 1);
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-024#S4
// @tests_req SwRS-MDOKFSTUDIO-MYST-005#S8
test("a 20,000-deep svg fence and a 20,000-deep context tag block build a page with the depth marker and no foreign script", { timeout: 120_000 }, async () => {
  const directory = folder();
  const documentPath = path.join(directory, "page.md");
  const markdown = `\`\`\`svg\n<svg>${"<g>".repeat(20_000)}${"</g>".repeat(20_000)}</svg>\n\`\`\`\n\n`
    + `${"<ctx-x>\n".repeat(20_000)}body\n${"</ctx-x>\n".repeat(20_000)}`;
  fs.writeFileSync(documentPath, markdown);
  const rendered = await renderPreviewDocument({
    files: createNodeFileSystem(),
    document: { uri: { scheme: "file", fsPath: documentPath }, languageId: "markdown", version: 1, getText: () => markdown },
    workspaceRoot: directory, requestId: 1, isWorkspaceTrusted: () => true, plantUmlEngine: "builtin",
  });
  const assets = fakeAssetResolver({ cspSource: "vscode-webview://csp", url: (filePath) => `webview:/${filePath}`, extensionRoot: directory });
  const html = pageText(await buildPreviewWebviewHtml(createNodeFileSystem(), rendered.html, directory, assets, undefined, undefined, undefined, undefined, [], "builtin"));
  assert.match(html, /\[Content cut: nesting is too deep for the preview\.\]/u);
  const nonce = /'nonce-([^']+)'/u.exec(html)?.[1];
  assert.ok(nonce);
  for (const script of html.match(/<script\b[^>]*>/gu) ?? []) {
    if (/type="application\/json"/u.test(script)) continue;
    assert.match(script, new RegExp(`nonce="${nonce}"`, "u"), script);
  }
});

/** A Markdown file built through the shipped pipeline, with the scroll context on, and its status. */
async function builtFromMarkdown(markdown: string): Promise<{ html: string; withStatus: string; diagnostics: PreviewDiagnostic[] }> {
  const directory = folder();
  const documentPath = path.join(directory, "page.md");
  fs.writeFileSync(documentPath, markdown);
  const rendered = await renderPreviewDocument({
    files: createNodeFileSystem(),
    document: { uri: { scheme: "file", fsPath: documentPath }, languageId: "markdown", version: 1, getText: () => markdown },
    workspaceRoot: directory, requestId: 1, isWorkspaceTrusted: () => true, plantUmlEngine: "builtin",
  });
  const assets = fakeAssetResolver({ cspSource: "vscode-webview://csp", url: (filePath) => `webview:/${filePath}`, extensionRoot: directory });
  const built = await buildPreviewWebviewHtml(createNodeFileSystem(), rendered.html, rendered.stage.outputDirectory, assets, {
    documentId: rendered.stage.activeDocumentIdentity, revision: 1, requestId: 1, activeSourceFile: rendered.stage.activeDocumentPath,
  }, directory, undefined, 960, [], "builtin");
  const diagnostics = rendered.diagnostics;
  return {
    html: pageText(built),
    withStatus: setPreviewStatus(pageText(built), "success", undefined, diagnostics),
    diagnostics,
  };
}

const elementChildren = (element: HtmlElement): HtmlElement[] =>
  element.childNodes.filter((node): node is HtmlElement => "tagName" in node);

const isScript = (element: HtmlElement, name: string): boolean => element.tagName === "script" && attribute(element, name) !== undefined;

/** The four insertions of the host are at their place and no element came out of the document's text. */
function assertInsertionsInPlace(html: string, withStatus: string): void {
  const document = parseHtml(html);
  assert.equal(findElements(document, (element) => element.tagName === "img").length, 0, "no element came out of the attribute or the comment");
  const head = findElement(document, (element) => element.tagName === "head");
  const body = findElement(document, (element) => element.tagName === "body");
  assert.ok(head && body, html);
  const accessibility = elementChildren(head).filter((element) => attribute(element, "data-sphinx-preview-accessibility") !== undefined);
  assert.equal(accessibility.length, 1, "one accessibility style");
  assert.equal(elementChildren(head).at(-1), accessibility[0], "the accessibility style is the last element of the head");
  assert.ok(attribute(elementChildren(body)[0], "data-sphinx-preview-toolbar") !== undefined, "the toolbar is the first child of the body");
  const last = elementChildren(body).slice(-2);
  assert.ok(isScript(last[0], "data-sphinx-preview-runtime-context"), "the boot context is among the last elements of the body");
  assert.ok(isScript(last[1], "data-sphinx-preview-scroll-sync"), "the preview.js script is the last element of the body");
  const statusBody = findElement(parseHtml(withStatus), (element) => element.tagName === "body");
  assert.ok(statusBody && attribute(elementChildren(statusBody)[0], "data-sphinx-preview-status") !== undefined, "the status is the first child of the body");
  assert.equal(findElements(parseHtml(withStatus), (element) => element.tagName === "img").length, 0);
  // Every script of the page is the host's (nonced); no script came out of an attribute or a comment.
  for (const script of findElements(document, (element) => element.tagName === "script")) {
    if (attribute(script, "type") !== "application/json") {
      assert.ok(attribute(script, "nonce") !== undefined, "every script carries the page nonce");
    }
    assert.ok(!/alert/u.test(JSON.stringify(script.childNodes.map((node) => ("value" in node ? node.value : "")))), "no script of the document");
  }
}

const SPLICE_VECTORS: ReadonlyArray<readonly [string, string]> = [
  ["a meta content with a head end tag", '<meta name="a" content="</head><img src=x>">\n\n# Title\n\ntext\n'],
  ["a meta content with a body start tag", '<meta name="a" content="<body><img src=x>">\n\n# Title\n\ntext\n'],
  ["a meta content with a body end tag", '<meta name="a" content="</body><img src=x>">\n\n# Title\n\ntext\n'],
  ["a first-line comment with a head end tag", "<!-- </head><img src=x> -->\n\n# Title\n\ntext\n"],
  ["a first-line comment with a body start tag", "<!-- <body><img src=x> -->\n\n# Title\n\ntext\n"],
  ["a trailing comment with a body end tag", "# Title\n\ntext\n\n<!-- </body><img src=x> -->\n"],
  ["an attribute value with a body end tag", '<a title="</body><img src=x>">x</a>\n'],
  ["an attribute value with a head end tag and a body start tag", '<a title="</head><body><img src=x>">x</a>\n'],
  ["an inline comment with a body end tag", "text <!-- </body><img src=x> --> more\n"],
  ["an attribute value with a closing quote and a script", '<a title="&quot;><script>alert(1)</script>">x</a>\n'],
  ["an attribute value with a comment end and markup", '<a title="--><img src=x>">x</a>\n'],
  ["an attribute value with a html end tag", '<a title="</html><img src=x>">x</a>\n'],
  ["a code span with every end tag as text", "`</head>` `<body>` `</body>` `</html>`\n"],
  ["escaped end tags as text", "&lt;/body&gt; &lt;/html&gt; and &lt;img src=x&gt;\n"],
];

for (const [name, markdown] of SPLICE_VECTORS) {
  // @tests_req SwRS-MDOKFSTUDIO-TRUST-023#S1
  test(`${name} cannot move the host's insertions or carry markup out of its element`, async () => {
    const { html, withStatus } = await builtFromMarkdown(markdown);
    assertInsertionsInPlace(html, withStatus);
  });
}

// @tests_req SwRS-MDOKFSTUDIO-TRUST-023#S1
test("the text of a document that holds an end tag stays where it was, once", async () => {
  const { html } = await builtFromMarkdown("`</head>` `</body>` `</html>` and `<body>`\n");
  const text = findElement(parseHtml(html), (element) => element.tagName === "main");
  assert.ok(text, html);
  assert.equal(html.match(/<\/html>/gu)?.length, 1, "one real html end tag; the one of the text is escaped");
  assert.equal(html.match(/&lt;\/html&gt;/gu)?.length, 1, "the text of the document keeps its end tag, escaped");
  assert.equal(html.match(/data-sphinx-preview-accessibility/gu)?.length, 1);
  assert.equal(html.match(/data-sphinx-preview-toolbar /gu)?.length, 1);
});

// @tests_req SwRS-MDOKFSTUDIO-TRUST-023#S1
test("a diagnostic whose text holds a dollar sign is shown as written, once, at the start of the body", async () => {
  const markdown = "![x](#tbl:$')\n\n![y](#tbl:$&)\n\n![z](#tbl:$`)\n";
  const { html, withStatus, diagnostics } = await builtFromMarkdown(markdown);
  const messages = diagnostics.map((diagnostic) => diagnostic.message);
  assert.ok(messages.some((message) => message.includes("$'")), `a diagnostic holds $': ${JSON.stringify(messages)}`);
  const statusBody = findElement(parseHtml(withStatus), (element) => element.tagName === "body");
  assert.ok(statusBody && attribute(elementChildren(statusBody)[0], "data-sphinx-preview-status") !== undefined, "the status is the first child of the body");
  assert.equal(withStatus.match(/data-sphinx-preview-status=/gu)?.length, 1, "one status");
  for (const message of messages) {
    assert.ok(withStatus.includes(`${escapeHtml(message)}</li>`), `${message} is shown as written`);
  }
  const scripts = html.match(/<script\b/gu)?.length ?? 0;
  assert.equal(withStatus.match(/<script\b/gu)?.length, scripts, "the page keeps one copy of its scripts");
  assert.equal(withStatus.length, html.length + statusMarkup("success", undefined, diagnostics).length, "the page grows by the status markup only");
});

// @tests_req SwRS-MDOKFSTUDIO-TRUST-023#S1
test("a normal page keeps each insertion where it always was: the style before the head end, the toolbar after the body start, the scripts before the body end", async () => {
  const { html, withStatus } = await builtFromMarkdown("# Title\n\nA paragraph with a [link](https://example.com).\n");
  assert.match(html, /<style nonce="[^"]+" data-sphinx-preview-accessibility>[^<]*<\/style><\/head><body><div data-sphinx-preview-toolbar /u);
  assert.match(html, /<script nonce="[^"]+" src="[^"]*preview\.js" data-sphinx-preview-scroll-sync><\/script><\/body><\/html>$/u);
  assert.match(html, /<\/div><main id="sphinx-myst-preview-content"/u, "the sticky headings and the content follow the toolbar");
  assert.match(withStatus, /<body><aside data-sphinx-preview-status="success" role="status" aria-live="polite"><strong>Preview ready<\/strong><\/aside><div data-sphinx-preview-toolbar /u);
  assertInsertionsInPlace(html, withStatus);
});
