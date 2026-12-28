import * as assert from "node:assert/strict";
import { test } from "node:test";

import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

import { inspectFrontmatterLinks } from "../../../src/core/frontmatter/fileLinks";
import {
  analyzeFrontmatter,
  createFrontmatterFieldPatch,
  createFrontmatterFieldRenamePatch,
  extractFrontmatter,
  guardedPatch,
  matchFrontmatterBlock,
} from "../../../src/core/frontmatter/okfFrontmatter";
import { renderPropertiesTable } from "../../../src/core/frontmatter/propertiesTable";
import { renderMyst } from "../../../src/core/render/mystRenderer";
import { pageText } from "../../../src/core/preview/pageParts";
import { createNodeFileSystem } from "../../../src/node-services/nodeFileSystem";
import { nodeSchemaFiles } from "../../../src/node-services/schemaFiles";
import { buildPreviewWebviewHtml } from "../../../src/session/webview";
import { fakeAssetResolver } from "../../shared/fakeAssets";
import { attribute, findElement, parseHtml } from "../render/dom";

// STAB-01: the closing fence must stand on its own line. A value ending in `...` or `---` must
// not close the block, and a table edit must change exactly the edited line.

interface Fixture {
  name: string;
  titleLine: string;
  closing?: string;
  eol?: string;
}

const fixtures: Fixture[] = [
  { name: "value ending in three dots", titleLine: "title: To be continued..." },
  { name: "value ending in four dots", titleLine: "title: Wait...." },
  { name: "value ending in three dashes", titleLine: "title: Section---" },
  { name: "dashes inside a quoted string", titleLine: 'title: "a --- b ... c"' },
  { name: "CRLF line endings", titleLine: "title: To be continued...", eol: "\r\n" },
  { name: "trailing spaces after the closing fence", titleLine: "title: Plain", closing: "---  " },
  { name: "dot-dot-dot closing fence", titleLine: "title: Plain...", closing: "..." },
];

function build(fixture: Fixture, status: string): string {
  const eol = fixture.eol ?? "\n";
  return [
    "---", fixture.titleLine, "author: Ada", `status: ${status}`, fixture.closing ?? "---", "# Body", "",
  ].join(eol);
}

for (const fixture of fixtures) {
  // @tests_req SwRS-MDOKFSTUDIO-FM-033#S2
  // @tests_req SwRS-MDOKFSTUDIO-FM-001#S2
  // @tests_req SwRS-MDOKFSTUDIO-FM-001#S3
  test(`frontmatter fence: ${fixture.name}`, async () => {
    const source = build(fixture, "draft");
    const extraction = extractFrontmatter(source);
    assert.equal(extraction.error, undefined);
    assert.deepEqual(Object.keys(extraction.frontmatter ?? {}), ["title", "author", "status"]);

    const patch = createFrontmatterFieldPatch(source, "status", "done");
    assert.ok(patch, "the edit produces a patch");
    const edited = source.slice(0, patch.start) + patch.text + source.slice(patch.end);
    assert.equal(edited, build(fixture, "done"), "exactly the status line changes");

    // The body starts on source line 6 and keeps its source mapping.
    const { html } = await renderMyst(source);
    const heading = findElement(parseHtml(html), (element) => element.tagName === "h1");
    assert.ok(heading);
    assert.equal(attribute(heading, "data-line"), "6");
  });
}

// @tests_req SwRS-MDOKFSTUDIO-FM-001#S1
test("frontmatter fence: a block closed by three dots is listed in the properties table, and the heading follows", async () => {
  const source = "---\ntitle: Hello\n...\n# Heading\n";
  const analysis = analyzeFrontmatter({ schemaFiles: nodeSchemaFiles, filePath: "/nowhere/a.md", sourceText: source, strictAdditionalProperties: false });
  assert.deepEqual(analysis.fields.map((field) => [field.name, field.value]), [["title", "Hello"]]);
  assert.match(renderPropertiesTable(analysis, true), /data-okf-field="title"[^]*Hello/u);
  const { html } = await renderMyst(source);
  // In the page the preview builds, the table comes first and the heading follows it.
  const page = pageText(await buildPreviewWebviewHtml(createNodeFileSystem(), `<main id="sphinx-myst-preview-content">${html}</main>`,
    os.tmpdir(), fakeAssetResolver({ cspSource: "csp", url: (file) => file }), undefined, undefined,
    { result: analysis, tableEnabled: true }));
  assert.match(page, /<main id="sphinx-myst-preview-content"[^>]*>\s*<section data-okf-properties[^]*<h1\b/u);
  const heading = findElement(parseHtml(html), (element) => element.tagName === "h1");
  assert.equal(heading && attribute(heading, "data-line"), "4");
  assert.doesNotMatch(html, /title: Hello/u, "the block itself is not part of the body");
});

test("frontmatter fence: empty block stays valid", () => {
  const block = matchFrontmatterBlock("---\n---\n# Body\n");
  assert.deepEqual(block && { body: block.body, length: block.length }, { body: "", length: 8 });
  const patch = createFrontmatterFieldPatch("---\n---\n# Body\n", "status", "draft");
  assert.ok(patch);
  assert.equal(
    "---\n---\n# Body\n".slice(0, patch.start) + patch.text + "---\n---\n# Body\n".slice(patch.end),
    "---\nstatus: draft\n---\n# Body\n",
  );
});

test("frontmatter fence: a document without a closing fence has no frontmatter", () => {
  const source = "---\ntitle: Open\nstatus: draft\n# Body\n";
  assert.equal(matchFrontmatterBlock(source), undefined);
  assert.equal(extractFrontmatter(source).present, false);
  assert.equal(createFrontmatterFieldPatch(source, "status", "done"), undefined);
});

test("patch guard refuses patches that lose, duplicate or corrupt a key", () => {
  const source = "---\ntitle: A\nauthor: Ada\nstatus: draft\n---\n# Body\n";
  const keys = ["title", "author", "status"];
  const lineAt = (text: string) => {
    const start = source.indexOf(text);
    return { start, end: start + text.length };
  };
  // A patch that deletes the author key.
  assert.equal(guardedPatch(source, { ...lineAt("author: Ada\n"), text: "" }, keys), undefined);
  // A patch that duplicates the status key.
  assert.equal(guardedPatch(source, { ...lineAt("author: Ada"), text: "status: x" }, keys), undefined);
  // A patch that leaves invalid YAML.
  assert.equal(guardedPatch(source, { ...lineAt("author: Ada"), text: "author: [" }, keys), undefined);
  // A faithful patch passes unchanged.
  const good = { ...lineAt("status: draft"), text: "status: done" };
  assert.equal(guardedPatch(source, good, keys), good);
  // A rename onto an existing key is refused by the public API.
  assert.equal(createFrontmatterFieldRenamePatch(source, "author", "status"), undefined);
});

test("frontmatter fence: CRLF empty block accepts an added field with CRLF endings", () => {
  const source = "---\r\n---\r\n# Body\r\n";
  const patch = createFrontmatterFieldPatch(source, "status", "draft");
  assert.ok(patch);
  const edited = source.slice(0, patch.start) + patch.text + source.slice(patch.end);
  assert.equal(edited, "---\r\nstatus: draft\r\n---\r\n# Body\r\n");
});

// @tests_req SwRS-MDOKFSTUDIO-FM-016#S2
test("linked file details read the frontmatter of a BOM-prefixed file", async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "okf-bom-link-"));
  try {
    fs.writeFileSync(path.join(root, "target.md"), "\uFEFF---\ndescription: With BOM...\n---\n# Body\n");
    const schema = { properties: { target: { "x-okf-link": {
      resolution: "document-relative",
      syntax: "plain",
      preview_shows_fields: ["description"],
    } } } };
    const [result] = await inspectFrontmatterLinks({ target: "target.md" }, schema, {
      files: createNodeFileSystem(),
      filePath: path.join(root, "doc.md"), workspaceRoots: [root],
    });
    assert.deepEqual(result.previewFields, { description: "With BOM..." });
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
