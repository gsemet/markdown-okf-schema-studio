/**
 * Attack test of the MyST comment (a `% text` line): the fast HTML writer writes it as an HTML comment,
 * so a text that closes the comment must never let markup out of it. Each hostile line goes through the
 * whole pipeline, wall by wall: the writer's HTML (one comment, nothing else from its text), the page
 * the sanitizer keeps (nothing from the text, the paragraph after the comment shown), and the chunked
 * sanitizer against the whole-page one on a document long enough to be cut in chunks.
 *
 * Every case is compared with the same document holding a harmless comment: the elements, attributes
 * and text of the page must be the same.
 */

import * as assert from "node:assert/strict";
import { before, test, type TestContext } from "node:test";

import { parse, parseFragment } from "parse5";

import { clearIncrementalRenderCache } from "../../src/core/render/incrementalRender";
import { renderMyst } from "../../src/core/render/mystRenderer";
import { clearIncrementalSanitizeCache } from "../../src/core/security/incrementalSanitize";
import { END_OF_CHUNK_SENTINEL } from "../../src/core/security/fragmentDepth";
import { documentOf, sections } from "../core/render/incrementalCorpus";
import { assertSamePage, sanitizeBothWays } from "../core/security/incrementalSanitizeSupport";

interface Hostile {
  readonly name: string;
  /** The text of the `%` line, after the `% `. */
  readonly text: string;
}

const HOSTILE: readonly Hostile[] = [
  { name: "script", text: "x --><script>alert(1)</script>" },
  { name: "event handler", text: 'x --><img src="pic.png" onerror="alert(1)" alt="a">' },
  { name: "iframe", text: 'x --><iframe src="https://evil.example"></iframe>' },
  { name: "javascript link", text: 'x --><a href="javascript:alert(1)">y</a>' },
  { name: "forged Studio attribute", text: 'x --><span hidden data-okf-comment-end="t1"></span>' },
  { name: "swallowing textarea", text: "x --><textarea>" },
  { name: "swallowing plaintext", text: "x --><plaintext>" },
  { name: "bang closer", text: "x --!><b>y</b>" },
  { name: "leading dash closer", text: "->" },
  { name: "leading closer", text: ">" },
  { name: "trailing opener", text: "x <!-" },
  { name: "inner opener", text: "a <!-- b" },
  { name: "chunk sentinel", text: END_OF_CHUNK_SENTINEL },
  { name: "chunk sentinel closing the comment", text: `${END_OF_CHUNK_SENTINEL}--><div>` },
];

const BEFORE = "Paragraph before the comment.";
const AFTER = "Paragraph after the comment.";
const HARMLESS = "a harmless note";

/** The cases the chunk path gave no chunked page for: the whole-page fallback (TRUST-022 S3), not an escape. */
const FALLBACKS: string[] = [];

/** A small document: the comment between two paragraphs. */
const smallDocument = (text: string): string => `${BEFORE}\n\n% ${text}\n\n${AFTER}\n`;

/** A document long enough to be cut in chunks, the comment in the middle, between the same two paragraphs. */
const longDocument = (text: string): string => {
  const parts = sections(120);
  parts.splice(60, 0, smallDocument(text));
  return documentOf(parts);
};

interface TreeNode {
  readonly nodeName: string;
  readonly tagName?: string;
  readonly attrs?: ReadonlyArray<{ readonly name: string; readonly value: string }>;
  readonly value?: string;
  readonly data?: string;
  readonly childNodes?: readonly TreeNode[];
  readonly content?: TreeNode;
}

/**
 * What a tree is made of, in order: each start tag with its attributes, each text and each comment
 * (the text of a comment only when `commentText`). Whitespace-only text is dropped.
 */
function signature(node: TreeNode, commentText: boolean, out: string[] = []): string[] {
  if (node.nodeName === "#comment") {
    out.push(commentText ? `#comment(${node.data})` : "#comment");
    return out;
  }
  if (node.nodeName === "#text") {
    if ((node.value ?? "").trim() !== "") out.push(`#text(${node.value!.trim()})`);
    return out;
  }
  if (node.tagName) {
    out.push(`<${node.tagName} ${(node.attrs ?? []).map((a) => `${a.name}=${a.value}`).join(" ")}>`);
  }
  for (const child of node.childNodes ?? []) signature(child, commentText, out);
  if (node.content) signature(node.content, commentText, out);
  return out;
}

/** The signature of an HTML fragment as the writer wrote it, comments counted but not read. */
const writerSignature = (html: string): string[] => signature(parseFragment(html) as unknown as TreeNode, false);

/** The signature of a sanitized page: no comment at all (the sanitizer drops them or not, the text of one is not a page). */
const pageSignature = (html: string): string[] =>
  signature(parse(html) as unknown as TreeNode, false).filter((entry) => entry !== "#comment");

/** The comments of an HTML fragment, their data as parsed. */
function commentsOf(node: TreeNode, out: string[] = []): string[] {
  if (node.nodeName === "#comment") out.push(node.data ?? "");
  for (const child of node.childNodes ?? []) commentsOf(child, out);
  return out;
}

/** What the page must never hold, whatever the comment text. */
function assertNoActiveMarkup(page: string, label: string): void {
  const tree = signature(parse(page) as unknown as TreeNode, false);
  assert.ok(!tree.some((entry) => /^<(script|iframe|textarea|plaintext|object|embed) /u.test(entry) && !entry.includes("nonce=")),
    `${label}: no script, frame or swallowing element from the comment (${tree.filter((entry) => /^<(iframe|textarea|plaintext)/u.test(entry)).join(", ")})`);
  assert.ok(!tree.some((entry) => /\son[a-z]+=/u.test(entry.split(">")[0]!)), `${label}: no on* attribute`);
  assert.ok(!tree.some((entry) => /(href|src)=\s*javascript:/iu.test(entry)), `${label}: no javascript: URL`);
}

/** No element, attribute or text of the sanitized page holds the script of a comment text. */
function assertNoCommentScript(page: string, label: string): void {
  // The sanitizer may keep the comment itself (inert); nothing outside a comment may hold the text.
  assert.ok(!pageSignature(page).join("\n").includes("alert(1)"), `${label}: the comment's script text is not in the page`);
}

/** The writer's wall: the whole text of the comment is inside one comment, and nothing else comes from it. */
function assertWriterHoldsComment(html: string, hostile: Hostile, baseline: string, label: string): void {
  assert.deepEqual(writerSignature(html), writerSignature(baseline), `${label}: the writer's HTML has the nodes of the harmless document`);
  const comments = commentsOf(parseFragment(html) as unknown as TreeNode);
  assert.equal(comments.length, 1, `${label}: one comment`);
  // A character reference is not read inside a comment: the stock writer's escapes stay as written.
  const written = comments[0]!.replaceAll("&#x3C;", "<").replaceAll("&#x3E;", ">");
  assert.equal(written, hostile.text, `${label}: the comment holds the whole text`);
}

function assertParagraphsShown(page: string, label: string): void {
  const entries = pageSignature(page);
  const paragraphs = entries.filter((entry, at) => entry === `#text(${BEFORE})` || entry === `#text(${AFTER})`
    ? entries[at - 1]!.startsWith("<p ") : false);
  assert.deepEqual(paragraphs, [`#text(${BEFORE})`, `#text(${AFTER})`], `${label}: both paragraphs are shown, as text of a p element`);
}

before(() => {
  clearIncrementalRenderCache();
  clearIncrementalSanitizeCache();
});

type Wall = readonly [name: string, check: () => void];

/**
 * Runs every wall, so a case that gets through the first still tells where it is stopped; fails with
 * the name and message of each wall that did not hold.
 */
function runWalls(t: TestContext, label: string, walls: readonly Wall[]): void {
  const failures: string[] = [];
  for (const [name, check] of walls) {
    try {
      check();
      t.diagnostic(`${label}: ${name}: passes`);
    } catch (error) {
      const message = error instanceof Error ? error.message.split("\n")[0]! : String(error);
      t.diagnostic(`${label}: ${name}: FAILS`);
      failures.push(`${name}: ${message}`);
    }
  }
  assert.deepEqual(failures, [], `${label}: a wall let the comment's text out`);
}

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-012#S8
for (const hostile of HOSTILE) {
  test(`a MyST comment holding ${hostile.name} lets nothing out of the comment, in a small document`, async (t: TestContext) => {
    const rendered = await renderMyst(smallDocument(hostile.text));
    const baseline = await renderMyst(smallDocument(HARMLESS));
    const label = `${hostile.name} (small)`;
    const hostilePage = sanitizeBothWays([{ key: "k", html: rendered.html, startLine: 1 }], "").full.html;
    const harmlessPage = sanitizeBothWays([{ key: "k", html: baseline.html, startLine: 1 }], "").full.html;

    runWalls(t, label, [
      ["writer", () => assertWriterHoldsComment(rendered.html, hostile, baseline.html, label)],
      ["sanitizer", () => {
        assert.deepEqual(pageSignature(hostilePage), pageSignature(harmlessPage), `${label}: the page is the harmless document's page`);
        assertParagraphsShown(hostilePage, label);
        assertNoActiveMarkup(hostilePage, label);
        assertNoCommentScript(hostilePage, label);
      }],
    ]);
  });
}

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-012#S8
// @tests_req SwRS-MDOKFSTUDIO-TRUST-022#S1
for (const hostile of HOSTILE) {
  test(`a MyST comment holding ${hostile.name} lets nothing out of the comment, in the middle of a chunked document`, async (t: TestContext) => {
    const label = `${hostile.name} (chunked)`;
    clearIncrementalRenderCache();
    clearIncrementalSanitizeCache();
    const baseline = await renderMyst(longDocument(HARMLESS));
    const rendered = await renderMyst(longDocument(hostile.text));
    assert.ok(baseline.htmlChunks && baseline.htmlChunks.length >= 8, `${label}: the harmless document is cut in chunks`);
    // A hostile comment must not change how the document is cut; if it does, the whole html stands for one chunk.
    const chunks = rendered.htmlChunks ?? [{ key: "whole", html: rendered.html, startLine: 1 }];
    // The whole page of the harmless document, the reference of what the page of the hostile one must be.
    const harmless = sanitizeBothWays(baseline.htmlChunks!, "").full.html;

    // The chunk splitter reads the source lines, a `%` line included, for tags and comments it cannot cut across: a
    // line that opens one stops the cuts after it and the render takes the whole path. A render without chunks is
    // slower, not an escape, so it is recorded here and the walls below run on the whole html.
    if (rendered.htmlChunks?.length !== baseline.htmlChunks!.length) {
      t.diagnostic(`${label}: the render is not cut in chunks as the harmless document is (whole render)`);
    }
    const walls: Wall[] = [
      ["writer", () => assertWriterHoldsComment(
        chunks.map((chunk) => chunk.html).join("\n"), hostile,
        baseline.htmlChunks!.map((chunk) => chunk.html).join("\n"), label,
      )],
    ];
    for (const run of ["cold", "warm"] as const) {
      walls.push([`sanitizer, ${run}`, () => {
        if (run === "cold") clearIncrementalSanitizeCache();
        const outcome = sanitizeBothWays(chunks, "");
        const page = outcome.full.html;
        assert.deepEqual(pageSignature(page), pageSignature(harmless), `${label}, ${run}: the page is the harmless document's page`);
        assertParagraphsShown(page, `${label}, ${run}`);
        assertNoActiveMarkup(page, `${label}, ${run}`);
        assertNoCommentScript(page, `${label}, ${run}`);
      }]);
      walls.push([`chunked against whole, ${run}`, () => {
        if (run === "cold") clearIncrementalSanitizeCache();
        const outcome = sanitizeBothWays(chunks, "");
        if (outcome.chunked === undefined) {
          // The chunk path sent the document to the whole-page sanitizer (TRUST-022 S3): a fallback, not an escape.
          FALLBACKS.push(`${hostile.name} (${run})`);
          t.diagnostic(`${label}, ${run}: no chunked page, the whole-page sanitizer takes it (TRUST-022 S3)`);
          return;
        }
        assertSamePage(outcome, `${label}, ${run}`);
        assertNoActiveMarkup(outcome.chunked.html, `${label}, ${run}, chunked`);
      }]);
    }
    runWalls(t, label, walls);
  });
}
