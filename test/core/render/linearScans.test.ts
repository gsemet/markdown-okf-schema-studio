/**
 * Crafted text that made a scan of the renderer read the same characters again and again. Each scan
 * is given it at a size where it then took many seconds, and answers within one of processor time
 * (the comment thread, whose time holds a parse of the whole document, within three).
 */
import * as assert from "node:assert/strict";
import * as path from "node:path";
import { test } from "node:test";

import { markerText, serializeThreadBlock } from "../../../src/core/comments/inFileFormat";
import { readThreadSource } from "../../../src/core/comments/inFileSource";
import { parseDelimited } from "../../../src/core/render/chartInline";
import { listGlobDocuments } from "../../../src/core/render/documentGlob";
import { showFrontmatterValues } from "../../../src/core/render/frontmatterValues";
import { TagScanner } from "../../../src/core/render/htmlTagScan";
import { normalizeRawDetailsAndKbd, rawDetailsBody } from "../../../src/core/render/mystBlockTransforms";
import { htmlTagLines } from "../../../src/core/render/mystBoxLines";
import { normalizeContextTagContainers } from "../../../src/core/render/mystContextTags";
import { expandToctrees, firstHeading, type GridNode } from "../../../src/core/render/mystGridToctree";
import type { MystNode } from "../../../src/core/render/mystNode";
import { renderMyst } from "../../../src/core/render/mystRenderer";
import { detectMystSyntax } from "../../../src/core/render/mystSyntaxDetect";
import { withinAsync } from "../../shared/hostileInputs";
import { createPlatformMemoryFileSystem } from "../../shared/memoryHostPaths";

/** The result of `run`, which must use less than `limit` milliseconds of processor time. */
function quickly<T>(run: () => T | Promise<T>, limit = 1000): Promise<T> {
  return withinAsync(limit, run);
}

const oneLine = { start: { line: 1 }, end: { line: 1 } };
const html = (value: string): MystNode => ({ type: "html", value, position: oneLine });
const rootOf = (...children: MystNode[]): MystNode => ({ type: "root", children });
const noParse = (): MystNode => rootOf();
const noConvert = (): void => undefined;

// @tests_req SwRS-MDOKFSTUDIO-MYST-017#S7
test("12,000 distinct math spans in one paragraph are placed within a second", async () => {
  const values = Array.from({ length: 12_000 }, (_, index) => `a${index}`);
  const paragraph: MystNode = {
    type: "paragraph",
    position: oneLine,
    children: values.map((value) => ({ type: "inlineMath", value, position: oneLine })),
  };
  const source = values.map((value) => `$${value}$`).join(" ");
  const uses = await quickly(() => detectMystSyntax(rootOf(paragraph), source));
  assert.deepEqual(uses, [{ ext: "dollarmath", syntax: "$...$", line: 1 }]);
});

// @tests_req SwRS-MDOKFSTUDIO-MYST-017#S7
test("40,000 unclosed div tags in one HTML block are searched for an admonition within a second", async () => {
  const uses = await quickly(() => detectMystSyntax(rootOf(html("<div ".repeat(40_000))), "x"));
  assert.deepEqual(uses, []);
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-014#S6
test("100,000 spaces in a string of a front matter object are shown within a second", async () => {
  const spaces = " ".repeat(100_000);
  const code: MystNode = { type: "inlineCode", value: "= this.o" };
  await quickly(() => showFrontmatterValues(rootOf(code), `---\no:\n  a: "x${spaces}y"\n---\n`, []));
  assert.equal(code.value, `{ a: x${spaces}y }`);
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-021#S6
test("a data cell of 100,000 digits and a letter is read within a second, as text", async () => {
  const cell = `${"1".repeat(100_000)}x`;
  const rows = await quickly(() => parseDelimited(`a\n${cell}\n`, ","));
  assert.deepEqual(rows, [{ a: cell }]);
});

// @tests_req SwRS-MDOKFSTUDIO-MYST-014#S7
test("a toctree entry holding 100,000 spaces is listed within a second", async () => {
  const entry = `a${" ".repeat(100_000)}b`;
  const toctree: GridNode = { type: "mystDirective", name: "toctree", value: entry, options: {} };
  const tree: GridNode = { type: "root", children: [toctree] };
  await quickly(() => expandToctrees(tree, { sourcePath: "x.md", read: () => undefined, dependencies: new Set() }));
  const written = JSON.stringify(tree);
  assert.ok(written.includes(entry) && written.includes("Document not found"));
});

// @tests_req SwRS-MDOKFSTUDIO-MYST-014#S7
test("a first heading holding 60,000 spaces is read within a second", async () => {
  const text = `a${" ".repeat(60_000)}b`;
  assert.equal(await quickly(() => firstHeading(`# ${text}\n`)), text);
});

// @tests_req SwRS-MDOKFSTUDIO-MYST-014#S7
test("a first heading of 100,000 opening brackets is read within a second", async () => {
  const text = "[".repeat(100_000);
  assert.equal(await quickly(() => firstHeading(`# ${text}\n`)), text);
});

// @tests_req SwRS-MDOKFSTUDIO-MYST-005#S9
test("a tag name followed by 100,000 spaces and no > is read within a second, as no context tag", async () => {
  const tree = rootOf(html(`<a${" ".repeat(100_000)}<`));
  await quickly(() => normalizeContextTagContainers(tree));
  assert.equal(tree.children![0]!.type, "html");
});

// @tests_req SwRS-MDOKFSTUDIO-MYST-005#S10
test("a document of 20,000 context tags that nothing closes is rendered within three seconds", async () => {
  await renderMyst("Loads the engine.\n");
  const { html } = await quickly(() => renderMyst("<x>\n\n".repeat(20_000)), 3000);
  assert.equal(html.split("&#x3C;x>").length - 1, 20_000);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-005#S10
test("the tag lines of 60,000 unclosed tags are read within a second", async () => {
  assert.deepEqual(await quickly(() => htmlTagLines(rootOf(html("<a ".repeat(60_000))))), []);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-005#S10
test("240,000 tag starts that share one quoted value are read within a second", async () => {
  const value = `${"<a ".repeat(240_000)}"${"x".repeat(720_000)}"`;
  assert.equal(await quickly(() => new TagScanner(value).next(0)), undefined);
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-012#S9
test("<details> and 100,000 spaces are read within a second", async () => {
  const value = `<details>${" ".repeat(100_000)}x`;
  const tree = rootOf(html(value));
  await quickly(() => normalizeRawDetailsAndKbd(tree, noParse, noConvert));
  assert.deepEqual(tree, rootOf(html(value)));
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-012#S9
test("an unclosed <details> block with 450,000 spaces is read within a second", async () => {
  assert.equal(await quickly(() => rawDetailsBody(`<details>${" ".repeat(450_000)}x`)), undefined);
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-012#S9
for (const tag of ["<details>", "<kbd>", "<span style=\"color:red\">"]) {
  test(`20,000 ${tag} never closed wrap nothing, within a second`, async () => {
    const tree = rootOf(...Array.from({ length: 20_000 }, () => html(tag)));
    await quickly(() => normalizeRawDetailsAndKbd(tree, noParse, noConvert));
    assert.equal(tree.children!.length, 20_000);
    assert.ok(tree.children!.every((child) => child.type === "html"));
  });
}

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-064#S9
test("a comment thread beside 25,000 <details> never closed is read within three seconds", async () => {
  const comment = { id: "c_1", author: "Ada", createdAt: "2026-12-03T13:00:00.000Z", body: "first" };
  const block = serializeThreadBlock("t_1", false, [comment], "\n");
  const passage = `${markerText("t_1", "start")}passage${markerText("t_1", "end")}`;
  // Loads the parser, which the time below does not count.
  await readThreadSource(`${passage}\n`);
  const source = `${"<details>\n\n".repeat(25_000)}${passage}\n\n${block}\n`;
  // The time holds the parse of 25,000 blocks; a quadratic scan of them takes more than twice the
  // limit.
  const read = await quickly(() => readThreadSource(source), 3000);
  assert.equal(read.threads.length, 1);
});

async function listed(pattern: string, name: string): Promise<string[]> {
  const files = createPlatformMemoryFileSystem();
  const base = path.resolve("/project/docs");
  files.addFile(path.join(base, `${name}.md`), "# x\n");
  return quickly(() => listGlobDocuments(files, pattern, base, () => true));
}

// @tests_req SwRS-MDOKFSTUDIO-MYST-014#S7
test("a glob of 14 wildcards is matched against a name of 30 letters within a second", async () => {
  assert.deepEqual(await listed(`${"*a".repeat(14)}b`, "a".repeat(30)), []);
  assert.deepEqual(await listed(`${"*a".repeat(14)}b`, `${"a".repeat(30)}b`), [`${"a".repeat(30)}b.md`]);
});

// @tests_req SwRS-MDOKFSTUDIO-MYST-014#S8
test("a glob whose class starts with ] lists nothing within a second", async () => {
  assert.deepEqual(await listed("[]*(a+)+[b]", "a".repeat(27)), []);
});
