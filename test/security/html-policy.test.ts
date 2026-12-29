import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { afterEach, test } from "node:test";

import { classifyPreviewReference } from "../../src/core/navigation/previewNavigation";
import { createContentSecurityPolicy } from "../../src/core/security/csp";
import {
  injectContentSecurityPolicy,
  rewriteSphinxHtml,
  sanitizeCss,
  sanitizeTableStyle,
} from "../../src/core/security/html-sanitizer";
import { ResourcePolicy } from "../../src/core/security/resource-policy";
import { createNodeFileSystem } from "../../src/node-services/nodeFileSystem";
import { within } from "../shared/hostileInputs";

const temporaryDirectories: string[] = [];

afterEach(() => {
  for (const directory of temporaryDirectories.splice(0)) {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

// @tests_req SwRS-MDOKFSTUDIO-TRUST-008#S6
// @tests_req SwRS-MDOKFSTUDIO-TRUST-009#S1
test("rewrites local resources and removes active HTML content", async () => {
  const output = fs.mkdtempSync(path.join(os.tmpdir(), "liveview-html-test-"));
  temporaryDirectories.push(output);
  for (const file of ["theme.css", "theme.js", "image.png", "font.woff2", "movie.mp4", "chapter.html"]) {
    fs.writeFileSync(path.join(output, file), file);
  }
  const policy = new ResourcePolicy(createNodeFileSystem(), [{ label: "output", directory: output }]);
  // The sanitizer is synchronous: the policy answers from the file facts it gathered beforehand.
  await policy.prime(["theme.css", "theme.js", "image.png", "movie.mp4", "chapter.html"]
    .map((request) => ({ request, baseDirectory: output })));
  const navigations = new Map([
    ["chapter.html", await policy.resolveNavigation("chapter.html", output)],
    ["javascript:alert(1)", await policy.resolveNavigation("javascript:alert(1)", output)],
  ]);
  const resolveResource = (request: string, baseDirectory: string) => {
    const resourcePath = policy.resolvePrimed(request, baseDirectory);
    return resourcePath ? { path: resourcePath, uri: `webview://${path.basename(resourcePath)}` } : undefined;
  };
  const result = rewriteSphinxHtml(
    "<!doctype html><html><head><link rel=\"stylesheet\" href=\"theme.css\"><script src=\"theme.js\"></script></head><body onload=\"run()\"><svg onload=\"run()\"><g><script>alert(1)</script><foreignObject>bad</foreignObject></g></svg><img src=\"image.png\" srcset=\"image.png 1x, data:image/png;base64,AAAA 2x\" onclick=\"run()\"><video poster=\"image.png\"><source src=\"movie.mp4\"></video><a href=\"chapter.html\">chapter</a><a href=\"javascript:alert(1)\">bad</a><iframe src=\"image.png\"></iframe></body></html>",
    {
      outputRoot: output,
      policy,
      nonce: "unit-nonce",
      resolveResource,
      resolveNavigation: (request, baseDirectory) => {
        const navigation = navigations.get(request) ?? { kind: "blocked" as const };
        if (navigation.kind === "local") {
          return { path: navigation.path, uri: `webview://${path.basename(navigation.path)}` };
        }
        return navigation;
      },
    },
  );

  // The linked stylesheet is ignored (the preview supplies its own theme), so its element is gone.
  assert.doesNotMatch(result.html, /theme\.css|<link/u);
  assert.match(result.html, /webview:\/\/image\.png/);
  assert.match(result.html, /webview:\/\/movie\.mp4/);
  // A trusted preview drops the script too; the host adds its own scripts after sanitizing.
  assert.doesNotMatch(result.html, /<script|nonce=/u);
  assert.doesNotMatch(result.html, /onclick|onload|href="javascript:|foreignObject|<iframe/iu);
  assert.doesNotMatch(result.html, /href="webview:\/\/chapter\.html"/u);
  assert.match(result.html, /href="#"[^>]+data-sphinx-preview-navigation="chapter\.html"/u);
  assert.match(result.html, /data-sphinx-preview-navigation="javascript:alert\(1\)"/u);
  assert.match(result.html, /srcset=\"webview:\/\/image\.png 1x\"/);
  // The SVG script and the foreignObject each record their real code (there is no blocked-svg-content).
  assert.ok(result.diagnostics.some((entry) => entry.code === "blocked-inline-script"));
  assert.deepEqual(
    result.diagnostics.filter((entry) => entry.code === "blocked-active-element").map((entry) => entry.message),
    ["Removed <foreignobject> from preview output.", "Removed <iframe> from preview output."],
  );
});

// @tests_req SwRS-MDOKFSTUDIO-TRUST-005#S1
test("reduced previews remove external scripts while retaining contained media", async () => {
  const output = fs.mkdtempSync(path.join(os.tmpdir(), "liveview-html-test-"));
  temporaryDirectories.push(output);
  fs.writeFileSync(path.join(output, "theme.js"), "alert(1)");
  fs.writeFileSync(path.join(output, "image.png"), "image");
  const policy = new ResourcePolicy(createNodeFileSystem(), [{ label: "output", directory: output }]);
  await policy.prime(["theme.js", "image.png"].map((request) => ({ request, baseDirectory: output })));
  const result = rewriteSphinxHtml(
    '<html><body><script src="theme.js"></script><img src="image.png" alt="image"></body></html>',
    {
      outputRoot: output,
      policy,
      nonce: "unit-nonce",
      resolveResource: (request, baseDirectory) => {
        const resourcePath = policy.resolvePrimed(request, baseDirectory);
        return resourcePath ? { path: resourcePath, uri: `webview://${path.basename(resourcePath)}` } : undefined;
      },
      resolveNavigation: () => ({ kind: "blocked" }),
    },
  );

  assert.doesNotMatch(result.html, /<script/u);
  assert.match(result.html, /webview:\/\/image\.png/u);
  assert.ok(result.diagnostics.some((entry) => entry.code === "blocked-script"));
});

// @tests_req SwRS-MDOKFSTUDIO-TRUST-005#S2
test("trusted previews also remove scripts and a nonce attribute of the document", async () => {
  const output = fs.mkdtempSync(path.join(os.tmpdir(), "liveview-html-test-"));
  temporaryDirectories.push(output);
  fs.writeFileSync(path.join(output, "theme.js"), "alert(1)");
  const policy = new ResourcePolicy(createNodeFileSystem(), [{ label: "output", directory: output }]);
  await policy.prime([{ request: "theme.js", baseDirectory: output }]);
  const result = rewriteSphinxHtml(
    '<html><body><script src="theme.js"></script><script src="https://example.invalid/x.js"></script>'
    + '<p nonce="stolen">text</p></body></html>',
    {
      outputRoot: output,
      policy,
      nonce: "unit-nonce",
      resolveResource: (request, baseDirectory) => {
        const resourcePath = policy.resolvePrimed(request, baseDirectory);
        return resourcePath ? { path: resourcePath, uri: `webview://${path.basename(resourcePath)}` } : undefined;
      },
      resolveNavigation: () => ({ kind: "blocked" }),
    },
  );

  assert.doesNotMatch(result.html, /<script|nonce=|theme\.js/u);
  assert.equal(result.diagnostics.filter((entry) => entry.code === "blocked-script").length, 2);
  assert.ok(result.diagnostics.some((entry) => entry.code === "blocked-attribute"));
});

const bareContext = {
  outputRoot: "/workspace",
  policy: new ResourcePolicy(createNodeFileSystem(), []),
  nonce: "unit-nonce",
  resolveResource: () => undefined,
  resolveNavigation: () => ({ kind: "blocked" as const }),
};

test("removes tens of thousands of siblings in linear time", () => {
  const count = 50_000;
  const html = `<html><body><main>${"<foo>x</foo>".repeat(count)}<p>kept</p></main></body></html>`;
  const result = within(2000, () => rewriteSphinxHtml(html, bareContext), "50k removals");

  assert.match(result.html, /<p dir="auto">kept<\/p>/u);
  assert.equal(result.diagnostics.filter((entry) => entry.code === "blocked-element").length, count);
});

// @tests_req SwRS-MDOKFSTUDIO-TRUST-009#S7
test("cuts very deep nesting with a visible marker instead of throwing", () => {
  const depth = 10_000;
  const html = `<html><body><main>${"<ul><li>".repeat(depth)}deep${"</li></ul>".repeat(depth)}</main></body></html>`;
  const result = rewriteSphinxHtml(html, bareContext);

  assert.match(result.html, /Content cut: nesting is too deep/u);
  assert.doesNotMatch(result.html, /deep<\/li>/u);
  assert.ok(result.diagnostics.some((entry) => entry.code === "truncated-depth"));
});

test("maps rendered source lines to the active preview document", () => {
  const result = rewriteSphinxHtml(
    '<html><body><main><h1 data-line="1">Title</h1><p data-line="4" data-end-line="6">Body</p><p>Unmapped</p></main></body></html>',
    {
      outputRoot: "/workspace",
      policy: new ResourcePolicy(createNodeFileSystem(), []),
      nonce: "unit-nonce",
      sourceMapping: { sourceFile: "/workspace/active.md", documentId: "preview-1" },
      resolveResource: () => undefined,
      resolveNavigation: () => ({ kind: "blocked" }),
    },
  );

  assert.match(result.html, /<h1 data-line="1"[^>]*data-sphinx-source-file="\/workspace\/active\.md"[^>]*data-sphinx-source-line="1"[^>]*data-sphinx-preview-document="preview-1"[^>]*data-sphinx-preview-block="source-block-1"[^>]*tabindex="0"/u);
  assert.match(result.html, /<p data-line="4" data-end-line="6"[^>]*data-sphinx-source-end-line="6"[^>]*data-sphinx-preview-block="source-block-2"[^>]*tabindex="0">Body<\/p>/u);
  assert.match(result.html, /<p dir="auto">Unmapped<\/p>/u);
});

test("keeps the included-block marker next to the source mapping", () => {
  const result = rewriteSphinxHtml(
    '<html><body><main><p data-line="3" data-end-line="4" data-sphinx-preview-included="true">In</p></main></body></html>',
    {
      outputRoot: "/workspace",
      policy: new ResourcePolicy(createNodeFileSystem(), []),
      nonce: "unit-nonce",
      sourceMapping: { sourceFile: "/workspace/active.md", documentId: "preview-1" },
      resolveResource: () => undefined,
      resolveNavigation: () => ({ kind: "blocked" }),
    },
  );
  assert.match(result.html, /data-sphinx-preview-included="true"/u);
  assert.match(result.html, /data-sphinx-source-line="3"[^>]*data-sphinx-source-end-line="4"/u);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-043#S4
test("keeps the single-line marker of a one-line card part next to the source mapping", () => {
  const result = rewriteSphinxHtml(
    '<html><body><main><div class="myst-grid-card-option" data-line="4" data-end-line="4" data-single-line="true">H</div></main></body></html>',
    {
      outputRoot: "/workspace",
      policy: new ResourcePolicy(createNodeFileSystem(), []),
      nonce: "unit-nonce",
      sourceMapping: { sourceFile: "/workspace/active.md", documentId: "preview-1" },
      resolveResource: () => undefined,
      resolveNavigation: () => ({ kind: "blocked" }),
    },
  );
  assert.match(result.html, /data-single-line="true"[^>]*data-sphinx-source-line="4"[^>]*data-sphinx-source-end-line="4"/u);
});

test("CR038: a column width in percent becomes a stylesheet rule; other widths are dropped", () => {
  const result = rewriteSphinxHtml(
    '<html><head></head><body><table><colgroup>'
    + '<col data-myst-table-style="width: 25%"><col data-myst-table-style="width: 75%">'
    + '<col data-myst-table-style="width: 400px"><col data-myst-table-style="width: calc(100vw)">'
    + '</colgroup><tr><td>a</td><td>b</td><td>c</td><td>d</td></tr></table></body></html>',
    {
      outputRoot: "/tmp",
      policy: new ResourcePolicy(createNodeFileSystem(), []),
      nonce: "unit-nonce",
      resolveResource: () => undefined,
      resolveNavigation: () => ({ kind: "blocked" }),
    },
  );
  assert.match(result.html, /\.myst-inline-table-style-1\s*\{[^}]*width: 25%/u);
  assert.match(result.html, /\.myst-inline-table-style-2\s*\{[^}]*width: 75%/u);
  assert.doesNotMatch(result.html, /400px|calc|data-myst-table-style|style="/u);
});

test("rewrites sanitized table styles into a nonce-bearing stylesheet", () => {
  const result = rewriteSphinxHtml(
    '<html><head></head><body><table><tr>'
    + '<th data-myst-table-style="background: -webkit-linear-gradient(20deg, #09009f, #e743d9); '
    + '-webkit-background-clip: text; -webkit-text-fill-color: transparent">Gradient</th>'
    + '<td data-myst-table-style="background-color: red; color: white; position: fixed; '
    + 'background-image: url(javascript:alert(1))">Difference</td>'
    + '</tr></table><p data-myst-table-style="color: red">Not a table cell</p>'
    + '<p style="color: red">Direct style</p></body></html>',
    {
      outputRoot: "/tmp",
      policy: new ResourcePolicy(createNodeFileSystem(), []),
      nonce: "unit-nonce",
      resolveResource: () => undefined,
      resolveNavigation: () => ({ kind: "blocked" }),
    },
  );

  assert.match(result.html, /<style nonce="unit-nonce" data-sphinx-preview-table-styles="">/u);
  assert.match(result.html, /\.myst-inline-table-style-1\s*\{[^}]*-webkit-background-clip: text/u);
  assert.match(result.html, /\.myst-inline-table-style-2\s*\{[^}]*background-color: red; color: white/u);
  assert.doesNotMatch(result.html, /data-myst-table-style|style="|javascript:|position:\s*fixed/u);
});

test("blocks hostile CSS imports, schemes, and URLs while preserving local assets", () => {
  const css = [
    "@import url('https://example.test/remote.css');",
    '@import "https://example.test/no-semicolon.css" screen',
    "@font-face { src: url('font.woff2'); }",
    ".remote { background: url(data:image/png;base64,AAAA); }",
    ".script { background: url(javascript:alert(1)); }",
  ].join("\n");
  const sanitized = sanitizeCss(css, (request) => (request === "font.woff2" ? "font.woff2" : undefined));

  assert.match(sanitized, /@import url\("about:blank"\)|blocked @import/);
  assert.match(sanitized, /url\("font\.woff2"\)/);
  assert.doesNotMatch(sanitized, /https:\/\/example|data:image|javascript:/iu);
});

// @tests_req SwRS-MDOKFSTUDIO-TRUST-006#S3
test("generates a restrictive nonce-bearing CSP", () => {
  const csp = createContentSecurityPolicy("vscode-webview://unit", "nonce-value");

  assert.match(csp, /default-src 'none'/);
  assert.match(csp, /script-src 'nonce-nonce-value'(;|$)/);
  assert.match(csp, /img-src vscode-webview:\/\/unit data:/);
  assert.doesNotMatch(csp, /\*/);
  assert.doesNotMatch(csp, /unsafe-inline|unsafe-eval/);
});

test("adds the CSP as a head meta without retaining a weaker policy", () => {
  const html = injectContentSecurityPolicy(
    "<html><head><meta http-equiv=\"Content-Security-Policy\" content=\"default-src *\"></head><body>ok</body></html>",
    "default-src 'none'; img-src vscode-webview://unit",
  );

  assert.equal((html.match(/Content-Security-Policy/gu) ?? []).length, 1);
  assert.doesNotMatch(html, /default-src \*/u);
  assert.match(html, /img-src vscode-webview:\/\/unit/);
});

test("removes refresh metadata with surrounding whitespace", () => {
  const result = rewriteSphinxHtml(
    '<html><head><meta http-equiv=" refresh " content="0;url=https://evil.test"></head><body>ok</body></html>',
    {
      outputRoot: "/tmp",
      policy: new ResourcePolicy(createNodeFileSystem(), []),
      nonce: "unit-nonce",
      resolveResource: () => undefined,
      resolveNavigation: () => ({ kind: "blocked" }),
    },
  );

  assert.doesNotMatch(result.html, /http-equiv/iu);
});

test("keeps deferred relative navigation inert and host-routable", () => {
  const result = rewriteSphinxHtml(
    '<html><body><h1 data-sphinx-source-file="/workspace/active.md" data-sphinx-source-line="4" data-sphinx-preview-block="heading">Title</h1><img src="image.png"><a href="chapter-two.md">Next</a></body></html>',
    {
      outputRoot: "/tmp",
      policy: new ResourcePolicy(createNodeFileSystem(), []),
      nonce: "unit-nonce",
      resolveResource: () => undefined,
      resolveNavigation: () => ({ kind: "deferred", value: "chapter-two.md" }),
    },
  );

  assert.match(result.html, /<main[^>]+aria-label="Markdown OKF-Schema Studio preview content"/u);
  assert.match(result.html, /data-sphinx-source-line="4"[^>]+tabindex="0"/u);
  assert.match(result.html, /<img[^>]+alt=""/u);
  assert.match(result.html, /href="#"[^>]+data-sphinx-preview-navigation="chapter-two\.md"/u);
});

// @tests_req SwRS-MDOKFSTUDIO-MDEXT-005#S3
test("a mapped block that already carries a tabindex keeps it, so a radio group list stays out of the Tab order", () => {
  const result = rewriteSphinxHtml(
    '<html><body><ul role="radiogroup" tabindex="-1" data-sphinx-source-file="/workspace/active.md" data-sphinx-source-line="3" data-sphinx-preview-block="list">'
      + '<li tabindex="-1"><p>Option</p></li></ul><p data-sphinx-source-file="/workspace/active.md" data-sphinx-source-line="6" data-sphinx-preview-block="after">After</p></body></html>',
    {
      outputRoot: "/tmp",
      policy: new ResourcePolicy(createNodeFileSystem(), []),
      nonce: "unit-nonce",
      resolveResource: () => undefined,
      resolveNavigation: () => ({ kind: "blocked" }),
    },
  );

  assert.match(result.html, /<ul[^>]+tabindex="-1"[^>]*data-sphinx-preview-block="list"|<ul[^>]+data-sphinx-preview-block="list"[^>]*tabindex="-1"/u);
  assert.doesNotMatch(result.html, /<ul[^>]+tabindex="0"/u);
  assert.match(result.html, /data-sphinx-source-line="6"[^>]+tabindex="0"/u, "a mapped block without one still gets a tab stop");
});

// @tests_req SwRS-MDOKFSTUDIO-MYST-009#S1
// @tests_req SwRS-MDOKFSTUDIO-MYST-009#S3
test("resolves parent-relative figure images through the workspace root", async () => {
  const workspace = fs.mkdtempSync(path.join(os.tmpdir(), "liveview-figure-test-"));
  temporaryDirectories.push(workspace);
  const documentDirectory = path.join(workspace, "book", "chapters");
  const images = path.join(workspace, "book", "external-img");
  fs.mkdirSync(documentDirectory, { recursive: true });
  fs.mkdirSync(images, { recursive: true });
  const figure = path.join(images, "figure.svg");
  fs.writeFileSync(figure, "<svg/>");

  // Mirrors buildPreviewWebviewHtml's policy composition: the document directory is
  // the base for relative resolution, the workspace root bounds what may leave it.
  const policy = new ResourcePolicy(createNodeFileSystem(), [
    { label: "preview document directory", directory: documentDirectory },
    { label: "workspace root", directory: workspace },
  ]);
  const resolveResource = (request: string, baseDirectory: string) => {
    const resourcePath = policy.resolvePrimed(request, baseDirectory);
    // A URI path, like asWebviewUri: forward slashes on every platform.
    return resourcePath ? { path: resourcePath, uri: `webview://${resourcePath.split(path.sep).join("/")}` } : undefined;
  };
  await policy.prime([{ request: "../external-img/figure.svg", baseDirectory: documentDirectory }]);
  const html = `<figure><img src="../external-img/figure.svg" alt="figure"></figure>`;
  const rewritten = rewriteSphinxHtml(html, {
    outputRoot: documentDirectory,
    policy,
    nonce: "figure-test",
    resolveResource,
    resolveNavigation: () => ({ kind: "blocked" }),
  });

  assert.match(rewritten.html, /src="webview:\/\/[^"]*external-img\/figure\.svg"/u);
  assert.doesNotMatch(rewritten.html, /blocked-resource/u);
  assert.ok(!rewritten.diagnostics.some((diagnostic) => diagnostic.code === "blocked-resource"));
});

test("strips figure images that escape even the workspace root", async () => {
  const workspace = fs.mkdtempSync(path.join(os.tmpdir(), "liveview-figure-test-"));
  temporaryDirectories.push(workspace);
  const documentDirectory = path.join(workspace, "book", "chapters");
  fs.mkdirSync(documentDirectory, { recursive: true });

  const policy = new ResourcePolicy(createNodeFileSystem(), [
    { label: "preview document directory", directory: documentDirectory },
    { label: "workspace root", directory: workspace },
  ]);
  const resolveResource = (request: string, baseDirectory: string) => {
    const resourcePath = policy.resolvePrimed(request, baseDirectory);
    return resourcePath ? { path: resourcePath, uri: `webview://${resourcePath}` } : undefined;
  };
  await policy.prime([{ request: "../../../etc/hostname", baseDirectory: documentDirectory }]);
  const html = `<figure><img src="../../../etc/hostname" alt="escape"></figure>`;
  const rewritten = rewriteSphinxHtml(html, {
    outputRoot: documentDirectory,
    policy,
    nonce: "figure-test",
    resolveResource,
    resolveNavigation: () => ({ kind: "blocked" }),
  });

  assert.doesNotMatch(rewritten.html, /\ssrc=/u);
  assert.ok(rewritten.diagnostics.some((diagnostic) => diagnostic.code === "blocked-resource"));
});

// @tests_req SwRS-MDOKFSTUDIO-MYST-009#S5
test("data-okf-width keeps a plain length and nothing else", () => {
  const output = fs.mkdtempSync(path.join(os.tmpdir(), "liveview-html-test-"));
  temporaryDirectories.push(output);
  const policy = new ResourcePolicy(createNodeFileSystem(), [{ label: "output", directory: output }]);
  const result = rewriteSphinxHtml(
    "<body><main><img data-okf-width=\"60%\"><img data-okf-width=\"12.5em\"><img data-okf-width=\"300\">"
    + "<img data-okf-width=\"60%;position:fixed\"><img data-okf-width=\"url(x)\"><img data-okf-width=\"\">"
    + "<img data-okf-width=\"calc(1px)\"><img data-okf-width=\"auto\"></main></body>",
    {
      outputRoot: output,
      policy,
      nonce: "unit-nonce",
      resolveResource: () => undefined,
      resolveNavigation: () => ({ kind: "blocked" }) as never,
    },
  );
  assert.deepEqual([...result.html.matchAll(/data-okf-width="([^"]*)"/gu)].map((match) => match[1]),
    ["60%", "12.5em", "300"]);
  assert.doesNotMatch(result.html, /position:fixed|url\(x\)|calc\(|"auto"/u);
  // Every image stays, and each dropped value is reported.
  assert.equal(result.html.match(/<img\b/gu)?.length, 8);
  const reported = result.diagnostics.filter((entry) => entry.code === "blocked-okf-width").map((entry) => entry.message);
  assert.ok(reported.length >= 4 && reported.every((message) => message === "Removed an unsupported figure width."), String(reported));
});

// @tests_req SwRS-MDOKFSTUDIO-GFM-017#S3
// @tests_req SwRS-MDOKFSTUDIO-GFM-017#S4
test("table styles share the colour grammar and refuse every injection shape", () => {
  assert.equal(
    sanitizeTableStyle("td", "color: Red; background-color: hsl(10, 20%, 30%); -webkit-text-fill-color: rgba(1,2,3,.5)"),
    "color: red; background-color: hsl(10, 20%, 30%); -webkit-text-fill-color: rgba(1,2,3,.5)",
  );
  assert.equal(sanitizeTableStyle("td", "color: rgb(0 0 0 / 50%)"), "color: rgb(0 0 0 / 50%)");
  assert.equal(sanitizeTableStyle("td", "color: Inherit"), "color: inherit");
  assert.equal(sanitizeTableStyle("td", "color: rgb(0, 0 0)"), undefined);
  for (const value of [
    "var(--x)", "url(x)", "expression(1)", "red !important", "red /* x */", "red\\", "r\\65 d", "revert",
    "notacolour", "red} body{color:blue", "rgb(var(--a),0,0)", "hsl(0,0%,0%) url(x)", "red\u0000",
  ]) {
    assert.equal(sanitizeTableStyle("td", `color: ${value}`), undefined, value);
    assert.equal(sanitizeTableStyle("td", `background-color: ${value}`), undefined, value);
    assert.equal(sanitizeTableStyle("td", `background: linear-gradient(red, ${value})`), undefined, value);
  }
  assert.equal(sanitizeTableStyle("td", "background: linear-gradient(to right, red, hsl(0,0%,0%))"), undefined);
  assert.equal(
    sanitizeTableStyle("td", "background: linear-gradient(to right, red 10%, blue)"),
    "background: linear-gradient(to right, red 10%, blue)",
  );
});

// @tests_req SwRS-MDOKFSTUDIO-MDEXT-004#S1
// @tests_req SwRS-MDOKFSTUDIO-MDEXT-004#S2
// @tests_req SwRS-MDOKFSTUDIO-MDEXT-004#S3
test("span style keeps only named, hex, rgb and hsl colour and background-color as data attributes", () => {
  const output = fs.mkdtempSync(path.join(os.tmpdir(), "liveview-html-test-"));
  temporaryDirectories.push(output);
  const policy = new ResourcePolicy(createNodeFileSystem(), [{ label: "output", directory: output }]);
  const run = (body: string) => rewriteSphinxHtml(`<body><main>${body}</main></body>`, {
    outputRoot: output,
    policy,
    nonce: "unit-nonce",
    resolveResource: () => undefined,
    resolveNavigation: () => ({ kind: "blocked" }) as never,
  });
  const kept = run("<span style=\"color: #c00; background-color: rgba(1, 2, 3, 0.5)\">a</span>");
  assert.match(kept.html, /<span data-okf-color="#c00" data-okf-background="rgba\(1, 2, 3, 0\.5\)">a<\/span>/u);
  assert.doesNotMatch(kept.html, /style=/u);
  assert.equal(kept.diagnostics.length, 0);

  for (const style of [
    "color: url(x)", "color: expression(1)", "color: var(--x)", "color: #c00 !important",
    "color: #c00 /* x */", "color: rgb(300,0,0)", "color: rgba(0,0,0,2)", "position: fixed",
    "background: #c00", "color: #c00; position: fixed",
  ]) {
    const result = run(`<span style="${style}">a</span>`);
    assert.doesNotMatch(result.html, /style=|url\(|expression|var\(|!important|\/\*|position/u, style);
    assert.ok(result.diagnostics.length > 0, `diagnostic for ${style}`);
    assert.ok(result.diagnostics.every((entry) => entry.code === "removed-unsafe-style"), style);
    const colours = [...result.html.matchAll(/data-okf-(?:color|background)="([^"]*)"/gu)].map((match) => match[1]);
    assert.deepEqual(colours, style === "color: #c00; position: fixed" ? ["#c00"] : [], style);
  }

  const named = run("<span style=\"color: Red; background-color: hsla(0, 0%, 0%, 0.5)\">a</span>");
  assert.match(named.html, /<span data-okf-color="Red" data-okf-background="hsla\(0, 0%, 0%, 0\.5\)">a<\/span>/u);
  assert.equal(named.diagnostics.length, 0);

  for (const style of [
    "color: red; background-color: var(--x)", "color: red} body{color:blue", "color: r\\65 d", "color: red /* x */",
    "color: red !important", "color: revert", "color: hsl(0 0 0)", "color: url(x)",
  ]) {
    const result = run(`<span style="${style.replace(/"/gu, "&quot;")}">a</span>`);
    assert.doesNotMatch(result.html, /style=|var\(|url\(|!important|\/\*|\}|\\/u, style);
    assert.deepEqual(result.diagnostics.map((entry) => entry.code), ["removed-unsafe-style"], style);
  }

  const other = run("<p style=\"color: #c00\">a</p><b style=\"color: #c00\">b</b><b data-okf-color=\"#c00\">c</b>"
    + "<span data-okf-color=\"url(x)\">d</span><span data-okf-background=\"#fff\">e</span>");
  assert.doesNotMatch(other.html, /style=|data-okf-color="(?:#c00|url\(x\))"/u);
  assert.match(other.html, /data-okf-background="#fff"/u);
  assert.ok(other.diagnostics.length >= 4);
});

// @tests_req SwRS-MDOKFSTUDIO-GFM-003#S2
// @tests_req SwRS-MDOKFSTUDIO-GFM-003#S3
test("emits dir=auto on block elements and keeps only ltr, rtl and auto", () => {
  const output = fs.mkdtempSync(path.join(os.tmpdir(), "liveview-html-test-"));
  temporaryDirectories.push(output);
  const policy = new ResourcePolicy(createNodeFileSystem(), [{ label: "output", directory: output }]);
  const result = rewriteSphinxHtml(
    "<html><body><main><h1>T</h1><p>a</p><p dir=\"rtl\">b</p><p dir=\"RTL \">c</p><p dir=\"evil\">d</p>"
    + "<ul><li>e</li></ul><blockquote>f</blockquote><table><tr><th>g</th><td>h</td></tr></table><div>i</div></main></body></html>",
    {
      outputRoot: output,
      policy,
      nonce: "n",
      resolveResource: () => undefined,
      resolveNavigation: () => ({ kind: "blocked" }),
    },
  );
  for (const tag of ["h1", "li", "blockquote", "th", "td"]) {
    assert.match(result.html, new RegExp(`<${tag}[^>]* dir="auto"`, "u"), tag);
  }
  assert.match(result.html, /<p dir="auto">a<\/p>/u);
  assert.match(result.html, /<p dir="rtl">b<\/p>/u);
  assert.match(result.html, /<p dir="rtl">c<\/p>/u);
  assert.match(result.html, /<p dir="auto">d<\/p>/u);
  assert.doesNotMatch(result.html, /evil/u);
  assert.doesNotMatch(result.html, /<div[^>]* dir=/u);
  assert.ok(result.diagnostics.some((entry) => entry.code === "blocked-dir"));
});

// @tests_req SwRS-MDOKFSTUDIO-GFM-003#S2
// @tests_req SwRS-MDOKFSTUDIO-GFM-003#S3
test("the first paragraph or heading of a list item gets no dir, so the item takes its direction", () => {
  const output = fs.mkdtempSync(path.join(os.tmpdir(), "liveview-html-test-"));
  temporaryDirectories.push(output);
  const policy = new ResourcePolicy(createNodeFileSystem(), [{ label: "output", directory: output }]);
  const result = rewriteSphinxHtml(
    "<html><body><main><ul><li>\n<p>a</p><p>b</p></li><li><h2>c</h2></li><li><p dir=\"rtl\">d</p></li>"
    + "<li><script>x()</script><p>e</p></li><li><blockquote><p>f</p></blockquote></li></ul></main></body></html>",
    {
      outputRoot: output,
      policy,
      nonce: "n",
      resolveResource: () => undefined,
      resolveNavigation: () => ({ kind: "blocked" }),
    },
  );
  assert.match(result.html, /<li dir="auto">\n<p>a<\/p><p dir="auto">b<\/p><\/li>/u);
  assert.match(result.html, /<li dir="auto"><h2>c<\/h2><\/li>/u);
  assert.match(result.html, /<li dir="auto"><p dir="rtl">d<\/p><\/li>/u);
  assert.match(result.html, /<li dir="auto"><p>e<\/p><\/li>/u);
  // Only a paragraph or a heading leaves its direction to the item.
  assert.match(result.html, /<li dir="auto"><blockquote dir="auto"><p dir="auto">f<\/p><\/blockquote><\/li>/u);
});

// @tests_req SwRS-MDOKFSTUDIO-GFM-003#S2
// @tests_req SwRS-MDOKFSTUDIO-GFM-003#S3
// @tests_req SwRS-MDOKFSTUDIO-GFM-003#S5
test("the other blocks of a list item that takes the direction of its text do not turn with it", () => {
  const output = fs.mkdtempSync(path.join(os.tmpdir(), "liveview-html-test-"));
  temporaryDirectories.push(output);
  const policy = new ResourcePolicy(createNodeFileSystem(), [{ label: "output", directory: output }]);
  const body = (html: string): string => rewriteSphinxHtml(`<html><body><main>${html}</main></body></html>`, {
    outputRoot: output,
    policy,
    nonce: "n",
    resolveResource: () => undefined,
    resolveNavigation: () => ({ kind: "blocked" }),
  }).html.replace(/^[\s\S]*<main[^>]*>|<\/main>[\s\S]*$/gu, "");

  assert.equal(
    body("<ul><li><p>a</p><pre><code>b</code></pre><table></table><div class=\"c\">d</div><div>e</div>"
      + "<div dir=\"rtl\">f</div> <em>g</em><ul></ul></li></ul>"),
    "<ul><li dir=\"auto\"><p>a</p><pre dir=\"ltr\"><code>b</code></pre><table dir=\"ltr\"></table>"
      + "<div class=\"c\" dir=\"ltr\">d</div><div dir=\"auto\">e</div><div dir=\"rtl\">f</div> <em>g</em><ul></ul></li></ul>",
  );
  // Text before the first element: that paragraph is not the text of the item, and nothing turns.
  assert.equal(
    body("<ul><li>English text<p>a</p><pre>b</pre></li><li> <!-- c --><p>d</p></li></ul>"),
    "<ul><li dir=\"auto\">English text<p dir=\"auto\">a</p><pre>b</pre></li><li dir=\"auto\"> <!-- c --><p>d</p></li></ul>",
  );
  // An item that takes no direction from a first paragraph is left as it was.
  assert.equal(
    body("<ul><li><p dir=\"rtl\">a</p><pre>b</pre></li><li><pre>c</pre></li></ul>"),
    "<ul><li dir=\"auto\"><p dir=\"rtl\">a</p><pre>b</pre></li><li dir=\"auto\"><pre>c</pre></li></ul>",
  );
});

test("a blocked link has no href and names the reason in its title", () => {
  const output = fs.mkdtempSync(path.join(os.tmpdir(), "liveview-html-test-"));
  temporaryDirectories.push(output);
  const policy = new ResourcePolicy(createNodeFileSystem(), [{ label: "output", directory: output }]);
  const result = rewriteSphinxHtml(
    "<html><body><a href=\"https%3A/../x\">bad</a></body></html>",
    {
      outputRoot: output,
      policy,
      nonce: "unit-nonce",
      resolveResource: () => undefined,
      resolveNavigation: () => ({ kind: "blocked", reason: "The navigation scheme is not allowed in the preview." }),
    },
  );
  assert.doesNotMatch(result.html, /href="https/u);
  assert.match(result.html, /title="The navigation scheme is not allowed in the preview\."/u);
});

test("the SVG presentation attributes pass the final sanitizer only with a local value", () => {
  const output = fs.mkdtempSync(path.join(os.tmpdir(), "liveview-html-test-"));
  temporaryDirectories.push(output);
  const policy = new ResourcePolicy(createNodeFileSystem(), [{ label: "output", directory: output }]);
  const result = rewriteSphinxHtml(
    '<!doctype html><html><body><svg><defs><marker id="m"></marker></defs><path d="M0 0" marker-end="url(https://e.test/m.svg#m)" visibility="visible" paint-order="image-set(x 1x)"></path><path d="M1 1" marker-end="url(#m)" font-style="italic"></path></svg></body></html>',
    {
      outputRoot: output,
      policy,
      nonce: "unit-nonce",
      resolveResource: () => undefined,
      resolveNavigation: () => ({ kind: "blocked" as const }),
    },
  );
  assert.doesNotMatch(result.html, /e\.test|image-set/u);
  assert.match(result.html, /marker-end="url\(#m\)"/u);
  assert.match(result.html, /visibility="visible"/u);
  assert.match(result.html, /font-style="italic"/u);
});

test("the SVG value check never touches aria attributes nor an HTML element", () => {
  const output = fs.mkdtempSync(path.join(os.tmpdir(), "liveview-html-test-"));
  temporaryDirectories.push(output);
  const policy = new ResourcePolicy(createNodeFileSystem(), [{ label: "output", directory: output }]);
  const result = rewriteSphinxHtml(
    '<!doctype html><html><body><button aria-label="Copy (Ctrl+C)">c</button><div aria-label="Metadata: data:info">m</div>'
      + '<a aria-label="Open https://example.com">o</a><p rotate="9" textlength="4">p</p>'
      + '<figure class="myst-svg-figure"><svg role="img" aria-label="Sales (2025)"><rect width="1" height="1" rotate="9"></rect></svg></figure></body></html>',
    {
      outputRoot: output,
      policy,
      nonce: "unit-nonce",
      resolveResource: () => undefined,
      resolveNavigation: () => ({ kind: "blocked" as const }),
    },
  );
  assert.match(result.html, /aria-label="Copy \(Ctrl\+C\)"/u);
  assert.match(result.html, /aria-label="Metadata: data:info"/u);
  assert.match(result.html, /aria-label="Open https:\/\/example\.com"/u);
  assert.match(result.html, /aria-label="Sales \(2025\)"/u);
  assert.match(result.html, /<rect[^>]* rotate="9"/u, "an SVG attribute stays on an SVG element");
  assert.doesNotMatch(result.html, /<p[^>]*(rotate|textlength)=/u, "but not on an HTML element");
});

/** The page sanitizer with the link rules of the preview page. */
const sanitizeSvgContent = (svg: string) => rewriteSphinxHtml(`<!doctype html><html><body><svg>${svg}</svg></body></html>`, {
  ...bareContext,
  resolveNavigation: (request: string) => {
    const reference = classifyPreviewReference(request);
    return reference.kind === "relative" || reference.kind === "wiki" ? { kind: "deferred" as const, value: reference.value } : reference;
  },
});

// @tests_req SwRS-MDOKFSTUDIO-TRUST-009#S8
for (const name of ["fill", "stroke", "clip-path", "mask"]) {
  test(`an SVG ${name} keeps a url() only when it names an id of the page`, () => {
    for (const value of ["url(https://e.test/a.svg#a)", "url(a.svg#a) red", "url(data:image/svg+xml,a)", "u\\72l(//e.test/a)"]) {
      const result = sanitizeSvgContent(`<path d="M0 0" ${name}="${value}"></path>`);
      assert.doesNotMatch(result.html, new RegExp(` ${name}=`, "u"), value);
      assert.ok(result.diagnostics.some((entry) => entry.code === "blocked-attribute"), value);
    }
    for (const value of ["url(#a)", "url(#a) red", "#abc", "none", "currentColor", "rgb(1, 2, 3)", "var(--studio-editor-foreground, currentColor)"]) {
      const result = sanitizeSvgContent(`<path d="M0 0" ${name}="${value}"></path>`);
      assert.ok(result.html.includes(` ${name}="${value}"`), `${value}: ${result.html}`);
    }
  });
}

// @tests_req SwRS-MDOKFSTUDIO-TRUST-009#S8
for (const element of ["image", "use"]) {
  for (const name of ["href", "xlink:href"]) {
    test(`an SVG ${element} loses a remote ${name}, which is not kept as a navigation`, () => {
      for (const value of ["http://e.test/a.svg#a", "HTTPS://e.test/a.svg#a", "mailto:a@b.c", "xmpp:a@b.c"]) {
        const result = sanitizeSvgContent(`<${element} ${name}="${value}"></${element}>`);
        assert.ok(result.html.includes(`<${element}></${element}>`), `${value}: ${result.html}`);
        assert.ok(result.diagnostics.some((entry) => entry.code === "blocked-resource"), value);
      }
      // A local `href` beside the remote one stays.
      if (name === "xlink:href") {
        const both = sanitizeSvgContent(`<${element} xlink:href="https://e.test/a" href="#a"></${element}>`);
        assert.match(both.html, / href="#a"/u);
        assert.doesNotMatch(both.html, /e\.test/u);
      }
      const local = sanitizeSvgContent(`<${element} ${name}="#a"></${element}><${element} ${name}="other.svg"></${element}>`);
      assert.ok(local.html.includes(` ${name}="#a"`), local.html);
      assert.ok(local.html.includes(` ${name}="#"`), local.html);
      for (const value of ["data:image/png;base64,AAAA", "//e.test/a"]) {
        assert.doesNotMatch(sanitizeSvgContent(`<${element} ${name}="${value}"></${element}>`).html, / (?:xlink:)?href=/u, value);
      }
    });
  }
}

// @tests_req SwRS-MDOKFSTUDIO-TRUST-009#S8
test("an SVG link keeps its remote address", () => {
  const result = sanitizeSvgContent('<a href="https://e.test/a"><text>t</text></a>');
  assert.match(result.html, /<a href="https:\/\/e\.test\/a" data-sphinx-preview-navigation="https:\/\/e\.test\/a">/u);
});
