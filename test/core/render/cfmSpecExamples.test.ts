/**
 * Every numbered example of the Collaborative Flavored Markdown (CFM) specification, `docs/cfm/<version>/index.md`,
 * is rendered by the Studio's pipeline and compared with the result stated for it in
 * `test/core/render/cfm-spec-examples/<version>.json`. A wrong result, an example with no stated result, a stated
 * result with no example, a module or a declared difference with no example, and an unexpected warning all fail.
 */
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import { describe, test } from "node:test";

import { readThreadSource } from "../../../src/core/comments/inFileSource";
import { analyzeFrontmatter } from "../../../src/core/frontmatter/okfFrontmatter";
import { renderPreviewDocument } from "../../../src/core/render/renderPipeline";
import { rewriteSphinxHtml } from "../../../src/core/security/html-sanitizer";
import { ResourcePolicy } from "../../../src/core/security/resource-policy";
import { nodeSchemaFiles } from "../../../src/node-services/schemaFiles";
import { createNodeFileSystem } from "../../../src/node-services/nodeFileSystem";
import { EXTENSION_ROOT } from "../../reportPaths";
import { CFM_ROOT, cfmVersions, exampleDocument, parseCfmSource, readCfmSource, type CfmExample } from "../../site/cfmSource";
import { findElements, textContent, parseHtml, attribute, type HtmlElement, type HtmlNode } from "./dom";

/** A check on the rendered page: how many elements a selector finds, and the text of the first one. */
interface PageCheck {
  selector: string;
  count?: number;
  text?: string;
}

interface ExpectedThread {
  id: string;
  resolved?: boolean;
  authors?: string[];
  first?: string;
  reason?: string;
  code?: { block: number; start: string; end: string; text: string };
  image?: { src?: string; picture?: string; frames: number };
  diagram?: { diagram: number; element: string; id?: string; from?: string; to?: string; start: string; end: string; text: string };
  /** For the display test only: the tag of the element that carries the highlight itself, when it is no text (`pre`, a code block framed whole). */
  on?: string;
}

interface Expected {
  kind: "thread" | "invalid" | "html" | "frontmatter";
  threads?: ExpectedThread[];
  checks?: PageCheck[];
  /** Texts that must not show in the page: a thread's markers and block are comments, never text. */
  hidden?: string[];
  /** The codes of the warnings the example is expected to raise, and no other. */
  diagnostics?: string[];
  /** For a row of the table "Where CFM differs from GFM": its index, from 0. */
  difference?: number;
  fields?: string[];
  schemaFound?: boolean;
  errors?: number;
  linkFields?: string[];
}

interface ExpectedFile {
  version: string;
  examples: Record<string, Expected>;
}

/** What to do when an example fails: the two honest ways out. */
const WAYS_OUT = "Either the rendering is wrong: fix the code. Or the specification changed: change the example, its stated result in the JSON file and, when a rule or a result changed, the version, in this same pull request.";

const MODULES = ["GFM base", "Annotations", "Extensions", "MyST", "Diagrams", "Properties"];

function expectedPath(version: string): string {
  return path.join(EXTENSION_ROOT, "test", "core", "render", "cfm-spec-examples", `${version}.json`);
}

function readExpected(version: string): ExpectedFile {
  return JSON.parse(fs.readFileSync(expectedPath(version), "utf8")) as ExpectedFile;
}

/** Matches one compound selector (`tag.class[attr][attr=value]`) against an element. */
function matchesCompound(element: HtmlElement, compound: string): boolean {
  const tag = /^[a-z][a-z0-9-]*/iu.exec(compound)?.[0];
  if (tag && element.tagName !== tag.toLowerCase()) return false;
  let rest = compound.slice(tag?.length ?? 0);
  while (rest.length > 0) {
    const klass = /^\.([\w-]+)/u.exec(rest);
    if (klass) {
      if (!(attribute(element, "class") ?? "").split(/\s+/u).includes(klass[1]!)) return false;
      rest = rest.slice(klass[0].length);
      continue;
    }
    const attr = /^\[([\w-]+)(?:=((?:[^\]\\]|\\.)*))?\]/u.exec(rest);
    if (!attr) throw new Error(`The selector "${compound}" is not one of tag, .class, [attribute] or [attribute=value]`);
    const value = attribute(element, attr[1]!);
    if (value === undefined) return false;
    if (attr[2] !== undefined && value !== attr[2]) return false;
    rest = rest.slice(attr[0].length);
  }
  return true;
}

/** The elements a descendant selector (`aside p`, compounds separated by spaces) finds, in document order. */
function select(root: HtmlNode, selector: string): HtmlElement[] {
  const parts = selector.split(/ (?![^[]*\])/u);
  const last = parts[parts.length - 1]!;
  return findElements(root, (element) => {
    if (!matchesCompound(element, last)) return false;
    let index = parts.length - 2;
    let current = (element as unknown as { parentNode?: HtmlNode }).parentNode;
    while (index >= 0 && current) {
      if ("tagName" in current && matchesCompound(current as HtmlElement, parts[index]!)) index -= 1;
      current = (current as unknown as { parentNode?: HtmlNode }).parentNode;
    }
    return index < 0;
  });
}

function collapse(text: string): string {
  return text.replace(/\s+/gu, " ").trim();
}

async function renderExample(example: CfmExample, version: string) {
  const root = path.join(CFM_ROOT, version);
  const text = exampleDocument(example);
  const result = await renderPreviewDocument({
    files: createNodeFileSystem(),
    document: { uri: { scheme: "file", fsPath: path.join(root, "example.md") }, languageId: "markdown", version: 1, getText: () => text } as never,
    workspaceRoot: root,
    requestId: example.number,
    isWorkspaceTrusted: () => true,
    allowUntrusted: true,
    plantUmlEngine: "builtin",
  });
  const rewritten = rewriteSphinxHtml(result.html, {
    outputRoot: root,
    policy: new ResourcePolicy(createNodeFileSystem(), []),
    nonce: "cfm-spec",
    resolveResource: (request) => (/^[a-z][a-z0-9+.-]*:/iu.test(request) ? undefined : { path: path.join(root, request), uri: request }),
    resolveNavigation: (request) => ({ kind: request.startsWith("#") ? "anchor" : "external", value: request }),
  });
  const codes = [...new Set([...result.diagnostics.map((diagnostic) => (diagnostic as { code?: string }).code ?? diagnostic.message), ...rewritten.diagnostics.map((diagnostic) => diagnostic.code)])].sort();
  return { text, html: parseHtml(rewritten.html), codes };
}

function describeFailure(example: CfmExample, what: string): string {
  return `Example ${example.number} of the specification: ${what}\n${WAYS_OUT}\nThe example:\n${example.markdown}`;
}

function checkPage(example: CfmExample, html: HtmlNode, checks: PageCheck[]): void {
  for (const check of checks) {
    const found = select(html, check.selector);
    const wantedCount = check.count ?? (check.text === undefined ? 1 : undefined);
    if (wantedCount !== undefined) {
      assert.equal(found.length, wantedCount, describeFailure(example, `the selector "${check.selector}" finds ${found.length} elements, the stated result says ${wantedCount}`));
    } else {
      assert.ok(found.length > 0, describeFailure(example, `the selector "${check.selector}" finds nothing`));
    }
    if (check.text !== undefined) {
      assert.equal(collapse(textContent(found[0]!)), check.text, describeFailure(example, `the text of "${check.selector}" differs from the stated result`));
    }
  }
}

async function checkThreads(example: CfmExample, text: string, html: HtmlNode, expected: ExpectedThread[], invalid: boolean): Promise<void> {
  const source = await readThreadSource(text);
  assert.deepEqual(source.threads.map((thread) => thread.id), expected.map((thread) => thread.id), describeFailure(example, "the threads read from the document are not the stated ones"));
  expected.forEach((want, index) => {
    const thread = source.threads[index]!;
    if (invalid) {
      assert.equal(thread.reason, want.reason, describeFailure(example, `the thread ${want.id} is not invalid for the stated reason`));
      return;
    }
    assert.equal(thread.reason, undefined, describeFailure(example, `the thread ${want.id} is not valid: ${thread.reason}`));
    // Anchored: the page holds exactly one hidden start marker and one hidden end marker of the thread.
    for (const end of ["start", "end"]) {
      assert.equal(select(html, `[data-okf-comment-${end}=${want.id}]`).length, 1, describeFailure(example, `the thread ${want.id} is not anchored: the page has not exactly one ${end} marker for it`));
    }
    assert.equal(thread.resolved, want.resolved, describeFailure(example, `the thread ${want.id} is not ${want.resolved ? "resolved" : "open"}`));
    assert.deepEqual(thread.comments.map((comment) => comment.author), want.authors, describeFailure(example, "the authors of the messages differ"));
    assert.equal(thread.comments[0]!.body.trim(), want.first, describeFailure(example, "the text of the first message differs"));
    if (want.code) {
      const target = thread.target;
      assert.equal(target?.kind, "code", describeFailure(example, "the thread has no code target"));
      const code = target as unknown as { block: number; start: { line: number; column: number }; end: { line: number; column: number }; text: string };
      assert.deepEqual(
        { block: code.block, start: `${code.start.line}:${code.start.column}`, end: `${code.end.line}:${code.end.column}`, text: code.text.trim() },
        want.code,
        describeFailure(example, "the code target differs"),
      );
      assert.equal(thread.found?.exact, true, describeFailure(example, "the passage is not found in the code at the stated position"));
    }
    if (want.image) {
      const target = thread.target as unknown as { kind: string; src?: string; picture?: string; frames: unknown[] } | undefined;
      assert.equal(target?.kind, "image", describeFailure(example, "the thread has no image target"));
      assert.equal(target?.src, want.image.src, describeFailure(example, "the address of the image differs"));
      assert.equal(target?.picture, want.image.picture, describeFailure(example, "the picture of the target differs"));
      assert.equal(target?.frames.length, want.image.frames, describeFailure(example, "the number of frames differs"));
      assert.equal(thread.pictureFound, true, describeFailure(example, "the picture of the target is not found"));
    }
    if (want.diagram) {
      const target = thread.target;
      if (target?.kind !== "diagram") assert.fail(describeFailure(example, "the thread has no diagram target"));
      const at = ({ line, column }: { line: number; column: number }): string => `${line}:${column}`;
      assert.deepEqual(
        {
          diagram: target.diagram, element: target.element, ...(target.id === undefined ? {} : { id: target.id }),
          ...(target.from === undefined ? {} : { from: target.from, to: target.to }), start: at(target.start), end: at(target.end), text: target.text.trim(),
        },
        want.diagram,
        describeFailure(example, "the diagram target differs"),
      );
      assert.ok(thread.element, describeFailure(example, "the element of the target is not found in the source of the diagram"));
      assert.equal(at(thread.element.start), want.diagram.start, describeFailure(example, "the element is not found at the stated position"));
    }
  });
}

function checkFrontmatter(example: CfmExample, version: string, text: string, want: Expected): void {
  const result = analyzeFrontmatter({
    schemaFiles: nodeSchemaFiles,
    filePath: path.join(CFM_ROOT, version, "example.md"),
    sourceText: text,
    stopDir: path.dirname(path.join(CFM_ROOT, version)),
    strictAdditionalProperties: false,
  });
  assert.equal(result.present, true, describeFailure(example, "the document has no front matter"));
  assert.equal(result.schemaFound, want.schemaFound, describeFailure(example, `the schema ${want.schemaFound ? "is not found" : "should not be found"}`));
  assert.deepEqual(result.fields.map((field) => field.name), want.fields, describeFailure(example, "the properties differ"));
  if (want.errors !== undefined) assert.equal(result.summary.errors, want.errors, describeFailure(example, "the front matter does not pass its schema"));
  if (want.linkFields) {
    assert.deepEqual(result.fields.filter((field) => (field.linkResults?.length ?? 0) > 0).map((field) => field.name), want.linkFields, describeFailure(example, "the fields that hold links differ"));
  }
}

// @tests_req SwRS-MDOKFSTUDIO-DELIV-038#S1
// @tests_req SwRS-MDOKFSTUDIO-DELIV-038#S2
// @tests_req SwRS-MDOKFSTUDIO-DELIV-038#S3
describe("the examples of the CFM specification", () => {
  for (const version of cfmVersions()) {
    const source = parseCfmSource(readCfmSource(version));
    const expected = readExpected(version);

    test(`${version}: every example has a stated result and every stated result has an example`, () => {
      const numbers = source.examples.map((example) => String(example.number));
      const stated = Object.keys(expected.examples);
      assert.deepEqual(numbers.filter((number) => !stated.includes(number)), [], `Examples with no stated result in ${version}.json. ${WAYS_OUT}`);
      assert.deepEqual(stated.filter((number) => !numbers.includes(number)), [], `Stated results with no example in ${version}.json. ${WAYS_OUT}`);
      assert.equal(expected.version, version, "the version of the JSON file is the one of its folder");
    });

    test(`${version}: every module has an example, and every declared difference from GFM has one`, () => {
      for (const module of MODULES) {
        assert.ok(source.examples.some((example) => example.module === module), `The module "${module}" has no example. ${WAYS_OUT}`);
      }
      const covered = new Set(Object.values(expected.examples).map((want) => want.difference).filter((index): index is number => index !== undefined));
      source.differenceRows.forEach((row, index) => {
        assert.ok(covered.has(index), `The difference from GFM "${row}" has no example that states it. ${WAYS_OUT}`);
      });
      assert.equal(source.differenceRows.length, 3, `The table of differences from GFM is not read. ${WAYS_OUT}`);
      for (const index of covered) {
        assert.ok(index < source.differenceRows.length, `An example states the difference number ${index + 1}, which is not in the table. ${WAYS_OUT}`);
      }
    });

    for (const example of source.examples) {
      const want = expected.examples[String(example.number)];
      if (!want) continue;
      test(`${version}: example ${example.number} gives its stated result`, async () => {
        const { text, html, codes } = await renderExample(example, version);
        assert.deepEqual(codes, [...(want.diagnostics ?? [])].sort(), describeFailure(example, "the warnings raised are not the stated ones"));
        if (want.kind === "thread" || want.kind === "invalid") {
          await checkThreads(example, text, html, want.threads ?? [], want.kind === "invalid");
        }
        if (want.kind === "frontmatter") checkFrontmatter(example, version, text, want);
        checkPage(example, html, want.checks ?? []);
        const shown = collapse(textContent(html));
        for (const hidden of want.hidden ?? []) {
          assert.ok(!shown.includes(hidden), describeFailure(example, `the page shows "${hidden}", which must stay a comment and never show`));
        }
      });
    }
  }
});
