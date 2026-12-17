/**
 * A record kept in parts (CR-632) says what the whole-text functions say of the same page: the page
 * text, the description (key, content start and end) and the shell comparison. A page rendered for
 * real is cut into parts, edited by the part functions and by the text functions, and compared.
 */
import * as assert from "node:assert/strict";
import * as path from "node:path";
import { test } from "node:test";

import { replacePropertiesTableInPage } from "../../../src/core/frontmatter/propertiesTable";
import { reusePageNonce } from "../../../src/core/preview/contentPatch";
import { trueDescription } from "../../../src/core/preview/pageDescription";
import {
  type PartedPage,
  pageText,
  shellsDiffer,
  withPageStatus,
  withPropertiesTable,
  withReusedNonce,
} from "../../../src/core/preview/pageParts";
import { setPageStatus } from "../../../src/core/preview/previewStatus";
import { createNodeFileSystem } from "../../../src/node-services/nodeFileSystem";
import { renderPreviewDocument } from "../../../src/core/render/renderPipeline";
import { buildPreviewWebviewHtml } from "../../../src/session/webview";
import { fakeAssetResolver } from "../../shared/fakeAssets";

const extensionRoot = path.resolve(__dirname, "../../../..");
const assets = fakeAssetResolver({
  cspSource: "vscode-webview://csp",
  url: (filePath) => "file://vscode-webview://resource" + filePath,
  extensionRoot,
});
let nextRequestId = 1;

/** A page text a render built, with the description the builder gave it. */
async function builtPage(markdown: string): Promise<{ html: string; key: string; start: number; end: number }> {
  const requestId = nextRequestId++;
  const sourcePath = path.join(extensionRoot, "tests", "fixtures", "sphinx-features", "inline.md");
  const result = await renderPreviewDocument({
    files: createNodeFileSystem(),
    document: { uri: { scheme: "file", fsPath: sourcePath }, languageId: "markdown", version: requestId, getText: () => markdown },
    workspaceRoot: extensionRoot,
    requestId,
    isWorkspaceTrusted: () => true,
  });
  const built = await buildPreviewWebviewHtml(createNodeFileSystem(), result.html, result.stage.outputDirectory, assets, {
    documentId: result.stage.activeDocumentIdentity,
    revision: requestId,
    requestId,
    activeSourceFile: result.stage.activeDocumentPath,
    initialViewPreferences: { zoom: 100, widthMode: "margin", toc: false, incomingChanges: true, comments: true, toolbarCollapsed: false },
  }, extensionRoot, undefined, 960);
  const html = pageText(built);
  const description = trueDescription(html, built.description);
  assert.ok(description, "the builder describes the page it builds");
  return { html, key: description.key, start: description.contentStart, end: description.contentEnd };
}

type Page = Awaited<ReturnType<typeof builtPage>>;

/** The text record of a page, and the same page as a record with parts (the body in lines, as chunks). */
function recordsOf(page: Page): { text: PartedPage; parts: PartedPage } {
  const content = page.html.slice(page.start, page.end);
  return {
    text: { html: page.html, description: { html: page.html, contentStart: page.start, contentEnd: page.end, key: page.key } },
    parts: {
      parts: {
        before: page.html.slice(0, page.start),
        table: "",
        body: content.split("\n"),
        tail: "",
        after: page.html.slice(page.end),
        key: page.key,
      },
    },
  };
}

/** What a record says of its page: its text and the description that is true of it. */
function said(record: PartedPage): { html: string; description: { contentStart?: number; contentEnd?: number; key?: string } } {
  const html = pageText(record);
  const description = trueDescription(html, record.description);
  return { html, description: { contentStart: description?.contentStart, contentEnd: description?.contentEnd, key: description?.key } };
}

const MARKDOWN = "# Title\n\nFirst paragraph.\n\n- one\n- two\n\nLast paragraph.\n";

// @tests_req SwRS-MDOKFSTUDIO-WORK-015#S15
test("the status a record with parts is given reads as the status the whole-text function gives the same page", async () => {
  const page = await builtPage(MARKDOWN);
  const { text, parts } = recordsOf(page);
  const diagnostics = [{ message: "A warning", file: "a.md", line: 3, severity: "warning" }];
  const expected = setPageStatus({ html: page.html, description: text.description }, "error", "It failed", diagnostics);
  const given = said(withPageStatus(parts, "error", "It failed", diagnostics));
  assert.equal(given.html, expected.html);
  assert.deepEqual(given.description, {
    contentStart: expected.description?.contentStart,
    contentEnd: expected.description?.contentEnd,
    key: expected.description?.key,
  });
  assert.equal(given.description.key, page.key, "the status is outside the shell key");
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-015#S15
test("the nonce a record with parts reuses reads as the nonce the whole-text function reuses in the same page", async () => {
  const page = await builtPage(MARKDOWN);
  const { text, parts } = recordsOf(page);
  const nonce = /<script nonce="([^"]+)"/u.exec(page.html)?.[1];
  assert.ok(nonce, "the page carries its render's nonce");
  const loaded = "LoadedNonce0123456789";
  const expected = reusePageNonce({ html: page.html, description: text.description }, nonce, loaded);
  const given = said(withReusedNonce(parts, nonce, loaded));
  assert.equal(given.html, expected.html);
  assert.deepEqual(given.description, {
    contentStart: expected.description?.contentStart,
    contentEnd: expected.description?.contentEnd,
    key: expected.description?.key,
  });
  assert.equal(given.html.includes(nonce), false, "no trace of the render's own nonce");
  assert.equal(given.description.key, page.key, "the nonces are outside the shell key");
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-015#S15
test("the properties table a record with parts is given reads as the table the whole-text function puts in the same page", async () => {
  const page = await builtPage(MARKDOWN);
  const { text, parts } = recordsOf(page);
  const first = '<section data-okf-properties="1"><dl><dt>title</dt><dd>One</dd></dl></section>';
  const second = '<section data-okf-properties="1"><dl><dt>title</dt><dd>Two, longer</dd></dl></section>';

  const textWithFirst = replacePropertiesTableInPage({ html: page.html, description: text.description }, first, "");
  const partsWithFirst = withPropertiesTable(parts, first);
  assert.ok(partsWithFirst);
  assert.equal(said(partsWithFirst).html, textWithFirst.html);
  assert.equal(said(partsWithFirst).description.contentStart, textWithFirst.description?.contentStart);
  assert.equal(said(partsWithFirst).description.contentEnd, textWithFirst.description?.contentEnd);

  const textWithSecond = replacePropertiesTableInPage(textWithFirst, second, first);
  const partsWithSecond = withPropertiesTable(partsWithFirst, second);
  assert.ok(partsWithSecond);
  assert.equal(said(partsWithSecond).html, textWithSecond.html);
  assert.equal(said(partsWithSecond).description.contentEnd, textWithSecond.description?.contentEnd);
  assert.equal(said(partsWithSecond).description.key, page.key, "the table is inside the content, outside the shell key");

  assert.equal(withPropertiesTable(text, first), undefined, "a record that holds its text has no parts to put a table in");
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-015#S15
test("shells of a record with parts and of a record with text compare as the shells of two texts", async () => {
  const page = await builtPage(MARKDOWN);
  const other = await builtPage(`${MARKDOWN}\nA formula $x^2$ here.\n`);
  const { text, parts } = recordsOf(page);
  const { text: otherText, parts: otherParts } = recordsOf(other);

  assert.equal(shellsDiffer(parts, text), false, "the same page, in parts and as text");
  assert.equal(shellsDiffer(text, parts), false);
  assert.equal(shellsDiffer(parts, recordsOf(await builtPage("# Another\n\nText.\n")).text), false, "another content, the same shell");

  assert.equal(shellsDiffer(parts, otherText), true, "a first formula, another shell: parts against text");
  assert.equal(shellsDiffer(text, otherParts), true, "text against parts");
  assert.equal(shellsDiffer(parts, otherParts), true, "parts against parts");

  // A text record that lost its description is analyzed, as the full plan does.
  const bare: PartedPage = { html: page.html };
  assert.equal(shellsDiffer(parts, bare), false);
  assert.equal(shellsDiffer(parts, { html: other.html }), true);
});
