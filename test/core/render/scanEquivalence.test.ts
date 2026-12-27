/**
 * The scans of the renderer that read a text once are checked here against the expressions and loops
 * they stand for, kept as references, on short texts joined in a fixed pseudo-random order.
 */
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import { test } from "node:test";

import MarkdownIt from "markdown-it";
import { stringify } from "yaml";

import { parseDelimited } from "../../../src/core/render/chartInline";
import { showFrontmatterValues } from "../../../src/core/render/frontmatterValues";
import { LABEL_NAME } from "../../../src/core/mapping/labelRename";
import {
  bracketTexts,
  hasFootnoteSyntax,
  lineLabelKey,
  splitIntoRenderChunks,
} from "../../../src/core/render/incrementalRender";
import { detailsCloses, normalizeRawDetailsAndKbd, rawDetailsBody } from "../../../src/core/render/mystBlockTransforms";
import { normalizeContextTagContainers } from "../../../src/core/render/mystContextTags";
import { expandWikiLinks, normalizeAnchors, resolveAnchorIds } from "../../../src/core/render/mystInlineTransforms";
import { type MystNode, setHast } from "../../../src/core/render/mystNode";
import { detectMystSyntax } from "../../../src/core/render/mystSyntaxDetect";
import { atxHeading, cleanHeading, explicitTitle } from "../../../src/core/render/toctreeText";

/** A generator of texts and choices that is the same on every run. */
function random(seed: number) {
  let state = seed;
  const below = (limit: number): number => {
    state = (state * 48_271) % 2_147_483_647;
    return state % limit;
  };
  const joined = (choices: readonly string[], most: number): string =>
    Array.from({ length: 1 + below(most) }, () => choices[below(choices.length)]!).join("");
  return { below, joined };
}

const oneLine = { start: { line: 1 }, end: { line: 1 } };
const html = (value: string): MystNode => ({ type: "html", value, position: oneLine });
const rootOf = (...children: MystNode[]): MystNode => ({ type: "root", children });

// The line of a `$...$` span, read again for each span of the block.
function referenceDollarLine(lines: readonly string[], value: string): number | undefined {
  if (value === "") return undefined;
  const text = lines.join("\n");
  const normalized = value.replace(/\s+/gu, " ");
  for (const match of text.matchAll(/\$(?![\s$])([^$]*?)(?<![\s$])\$(?!\d)/gu)) {
    if (match[1]!.replace(/\s+/gu, " ") === normalized) {
      return 1 + (text.slice(0, match.index).match(/\n/gu)?.length ?? 0);
    }
  }
  return undefined;
}

// @tests_req SwRS-MDOKFSTUDIO-MYST-017#S3
test("the line of a math span is the one found by reading the block again for it", () => {
  const pieces = ["$", "$", "$a$", "$b$ ", " $c d$", "$a\nb$", "a", "b", " ", "  ", "\n", "3", "(", "c d"];
  const values = ["a", "b", "ab", "a b", "a\nb", "3", "c d", "(a", ""];
  let found = 0;
  for (let seed = 1; seed <= 600; seed += 1) {
    const { below, joined } = random(seed);
    const source = joined(pieces, 30);
    const lines = source.split("\n");
    const asked = Array.from({ length: 4 }, () => values[below(values.length)]!);
    const paragraph: MystNode = {
      type: "paragraph",
      position: { start: { line: 1 }, end: { line: lines.length } },
      children: asked.map((value) => ({ type: "inlineMath", value })),
    };
    const expected = asked.map((value) => referenceDollarLine(lines, value)).filter((line) => line !== undefined);
    const first = expected.length > 0 ? Math.min(...expected) : undefined;
    const uses = detectMystSyntax(rootOf(paragraph), source);
    assert.equal(uses.find((use) => use.ext === "dollarmath")?.line, first, JSON.stringify({ source, asked }));
    found += expected.length;
  }
  assert.ok(found > 200, `${found} spans checked`);
});

// @tests_req SwRS-MDOKFSTUDIO-MYST-017#S1
test("an HTML admonition is found where the single expression found one", () => {
  const reference = /<div\b[^>]*\bclass\s*=\s*["'][^"']*\badmonition\b/iu;
  const pieces = [
    "<div", "<DIV ", "<div>", "<divx ", " ", "\n", ">", "class", " = ", "=", "\"", "'", "admonition", " note ", "x", "-",
  ];
  const openings = ["<div ", "<div ", "<div ", "<div>", "<p ", "", "<div a='>' "];
  const attributes = [
    "class=\"admonition\"", "class = 'note admonition", " CLASS=\"admonition tip\"", "class=\"x\"", "class=admonition", "id=\"a\"",
  ];
  let found = 0;
  const runs = 3000;
  for (let seed = 1; seed <= runs; seed += 1) {
    const { below, joined } = random(seed);
    const value = seed % 2 === 0
      ? joined(pieces, 14)
      : `${joined(pieces, 4)}${openings[below(openings.length)]}${joined(attributes, 2)}${joined(pieces, 3)}`;
    const expected = reference.test(value);
    const uses = detectMystSyntax(rootOf(html(value)), "x");
    assert.equal(uses.some((use) => use.ext === "html_admonition"), expected, JSON.stringify(value));
    if (expected) found += 1;
  }
  assert.ok(found > runs / 10 && found < runs, `${found} of ${runs} match`);
});

/** What `= this.o` shows for the front matter object `o`. */
function shownObject(object: Record<string, unknown>): string {
  const code: MystNode = { type: "inlineCode", value: "= this.o" };
  // JSON is YAML, and gives every string back as it is.
  showFrontmatterValues(rootOf(code), `---\no: ${JSON.stringify(object)}\n---\n`, []);
  return code.value!;
}

const referenceOneLine = (value: unknown): string =>
  stringify(value, { collectionStyle: "flow", lineWidth: 0 }).trim().replace(/\s*\n\s*/gu, " ");

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-014#S3
test("an object is shown on one line as the single expression wrote it, consecutive newlines included", () => {
  const pieces = ["a", "b", " ", "  ", "\n", "\n", "\n\n", "\n\n\n", "\t", ":", ",", "\"", "- "];
  let multiline = 0;
  for (let seed = 1; seed <= 300; seed += 1) {
    const { joined } = random(seed);
    // Long enough for a string holding a newline to be written on several lines.
    const object = { k: joined(pieces, 40), list: [joined(pieces, 30)] };
    assert.equal(shownObject(object), referenceOneLine(object), JSON.stringify(object));
    if (stringify(object, { collectionStyle: "flow", lineWidth: 0 }).trim().includes("\n")) multiline += 1;
  }
  assert.ok(multiline > 100, `${multiline} of 300 are written on several lines`);
  const newlines = { a: "x\n\n\ny", b: "  \n\n  " };
  assert.equal(shownObject(newlines), referenceOneLine(newlines));
});

function referenceTyped(cell: string): unknown {
  const value = cell.trim();
  if (value === "") return null;
  if (/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/iu.test(value)) return Number(value);
  if (value === "true") return true;
  if (value === "false") return false;
  return cell;
}

const readCell = (cell: string): unknown => parseDelimited(`a,b\n${cell},1\n`, ",")[0]!.a;

// @tests_req SwRS-MDOKFSTUDIO-DIAG-021#S5
test("a data cell is a number where the former expression read one", () => {
  const pieces = ["1", "23", "0", ".", "e", "E", "+", "-", " ", "x"];
  let numbers = 0;
  const runs = 2000;
  for (let seed = 1; seed <= runs; seed += 1) {
    const cell = random(seed).joined(pieces, 5);
    const expected = referenceTyped(cell);
    assert.deepStrictEqual(readCell(cell), expected, JSON.stringify(cell));
    if (typeof expected === "number") numbers += 1;
  }
  assert.ok(numbers > runs / 10 && numbers < runs, `${numbers} of ${runs} are numbers`);
  assert.deepStrictEqual(["1.", ".5", "1e3", "1.x"].map(readCell), [1, 0.5, 1000, "1.x"]);
});

function referenceExplicitTitle(entry: string): { name: string; title: string } | undefined {
  const found = /^(.+?)\s*<([^<>]+)>$/u.exec(entry);
  return found ? { name: found[2]!.trim(), title: found[1]!.trim() } : undefined;
}

const referenceCleanHeading = (raw: string): string => raw
  .replace(/\s+\{#[^}]*\}\s*$/u, "")
  .replace(/\[([^\]]*)\]\([^)]*\)/gu, "$1")
  .replace(/`([^`]*)`/gu, "$1")
  .replace(/[*_~]/gu, "")
  .trim();

// @tests_req SwRS-MDOKFSTUDIO-MYST-014#S2
test("a toctree entry has a title where the former expression found one", () => {
  const pieces = ["a", "Title", " ", " ", "<", ">", "doc", "\n", "\u2028", "/"];
  let titled = 0;
  const runs = 3000;
  for (let seed = 1; seed <= runs; seed += 1) {
    const { below, joined } = random(seed);
    const entry = (below(2) === 0 ? joined(pieces, 10) : `${joined(pieces, 5)}<${joined(pieces, 2)}>`).trim();
    const expected = referenceExplicitTitle(entry);
    assert.deepStrictEqual(explicitTitle(entry), expected, JSON.stringify(entry));
    if (expected) titled += 1;
  }
  assert.ok(titled > runs / 10 && titled < runs, `${titled} of ${runs} have a title`);
});

// @tests_req SwRS-MDOKFSTUDIO-MYST-014#S2
test("an ATX heading is read as the former expression read it", () => {
  const starts = ["# ", "#\t", "   # ", "    # ", "## ", "#", ""];
  const pieces = ["a", "b", " ", "  ", "\t", "#", "##", "\r", "\u2029"];
  let headings = 0;
  const runs = 3000;
  for (let seed = 1; seed <= runs; seed += 1) {
    const { below, joined } = random(seed);
    const line = `${starts[below(starts.length)]}${joined(pieces, 8)}`;
    const expected = /^ {0,3}#[ \t]+(.*?)(?:[ \t]+#+)?[ \t]*$/u.exec(line)?.[1];
    assert.equal(atxHeading(line), expected, JSON.stringify(line));
    if (expected !== undefined) headings += 1;
  }
  assert.ok(headings > runs / 10 && headings < runs, `${headings} of ${runs} are headings`);
  assert.equal(atxHeading("# ##"), "##");
});

// @tests_req SwRS-MDOKFSTUDIO-MYST-014#S2
test("a heading loses its id, links and marks as the former expressions removed them", () => {
  const pieces = ["a", "T", " ", "  ", "\n", "{", "#", "{#", "}", "[", "]", "(", ")", "](", "`", "*", "_"];
  let changed = 0;
  const runs = 4000;
  for (let seed = 1; seed <= runs; seed += 1) {
    const { below, joined } = random(seed);
    const raw = below(2) === 0 ? joined(pieces, 14) : `${joined(pieces, 6)} {#${joined(pieces, 3)}}${below(2) ? "  " : ""}`;
    const expected = referenceCleanHeading(raw);
    assert.equal(cleanHeading(raw), expected, JSON.stringify(raw));
    if (expected !== raw.trim()) changed += 1;
  }
  assert.ok(changed > runs / 4 && changed < runs, `${changed} of ${runs} change`);
  assert.equal(cleanHeading("T {#a {#b}"), "T");
});

// @tests_req SwRS-MDOKFSTUDIO-MYST-005#S2
test("a lone tag is made literal where the former expression took it for a context tag", () => {
  const reference = /^<\/?([a-z][a-z0-9_-]*)(?:\s+[^>]*|\s*\/|\/)>$/u;
  const paired = /^<\/?[a-z][a-z0-9_-]*>$/u;
  const starts = ["<", "</", ""];
  const names = ["x-y", "note_2", "example"];
  const pieces = [" ", "  ", "\t", "\n", "/", "a", "=", "\"", "<", ">"];
  let literal = 0;
  const runs = 3000;
  for (let seed = 1; seed <= runs; seed += 1) {
    const { below, joined } = random(seed);
    const rest = below(4) === 0 ? "" : joined(pieces, 5);
    const value = `${starts[below(starts.length)]}${names[below(names.length)]}${rest}>`;
    const tree = rootOf(html(value));
    normalizeContextTagContainers(tree);
    const expected = reference.test(value) || paired.test(value);
    assert.equal(tree.children![0]!.type, expected ? "paragraph" : "html", JSON.stringify(value));
    if (expected) literal += 1;
  }
  assert.ok(literal > runs / 4 && literal < runs, `${literal} of ${runs} match`);
});

const DETAILS_HEAD = /^<details((?:\s+open(?:=(?:""|"open"))?)?)\s*>\s*(?:<summary>([^<]*)<\/summary>)?\s*$/iu;
const DETAILS_WHOLE = /^<details((?:\s+open(?:=(?:""|"open"))?)?)\s*>\s*(?:<summary>([^<]*)<\/summary>)?([\s\S]*?)<\/details>\s*$/iu;

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-012#S2
test("the body of a <details> written in one block is the one the former expression captured", () => {
  const openings = ["<details", "<DETAILS", "<details open", "<details open=\"\"", ""];
  const pieces = [" ", "  ", "\n", ">", "<summary>", "</summary>", "a", "</details>", "<details>"];
  let matched = 0;
  const runs = 3000;
  for (let seed = 1; seed <= runs; seed += 1) {
    const { below, joined } = random(seed);
    const end = below(2) === 0 ? "</details>" : "";
    const value = `${openings[below(openings.length)]}>${joined(pieces, 8)}${end}`;
    const body = DETAILS_WHOLE.exec(value)?.[3];
    const expected = body === undefined || /<details/iu.test(body) ? undefined : body.trim();
    assert.equal(rawDetailsBody(value), expected, JSON.stringify(value));
    if (expected !== undefined) matched += 1;
  }
  assert.ok(matched > runs / 10 && matched < runs, `${matched} of ${runs} match`);
});

/** A block of a sibling list: an HTML tag, or text. */
const sibling = (value: string): MystNode => value.startsWith("<") ? html(value) : { type: "text", value };

/** The kind and content of each block, wrappers included. */
function shape(nodes: readonly MystNode[]): unknown[] {
  return nodes.map((node) => {
    if (node.type === "html" || node.type === "text") return node.value;
    if (node.type === "rawSummary") return "summary";
    return { [node.type]: shape(node.children ?? []) };
  });
}

const trimmed = (node: MystNode): string => node.type === "html" ? (node.value ?? "").trim() : "";

function referenceDetailsClose(siblings: readonly MystNode[], at: number): number {
  if (!DETAILS_HEAD.test(trimmed(siblings[at]!))) return -1;
  let depth = 1;
  for (let scan = at + 1; scan < siblings.length; scan += 1) {
    if (DETAILS_HEAD.test(trimmed(siblings[scan]!))) depth += 1;
    else if (/^<\/details>$/iu.test(trimmed(siblings[scan]!))) depth -= 1;
    if (depth === 0) return scan;
  }
  return -1;
}

function referenceSpanClose(siblings: readonly MystNode[], at: number): number {
  let depth = 1;
  for (let scan = at + 1; scan < siblings.length; scan += 1) {
    if (/^<span(?:\s[^<>]*)?>$/iu.test(trimmed(siblings[scan]!))) depth += 1;
    else if (/^<\/span>$/iu.test(trimmed(siblings[scan]!))) depth -= 1;
    if (depth === 0) return scan;
  }
  return -1;
}

/** The shape the former loops gave, which searched each closing tag again in each wrapper. */
function referenceShape(siblings: readonly MystNode[]): unknown[] {
  const output: unknown[] = [];
  for (let index = 0; index < siblings.length; index += 1) {
    const value = trimmed(siblings[index]!);
    if (DETAILS_HEAD.test(value)) {
      const close = referenceDetailsClose(siblings, index);
      if (close !== -1) {
        output.push({ rawDetails: ["summary", ...referenceShape(siblings.slice(index + 1, close))] });
        index = close;
        continue;
      }
    }
    if (/^<kbd>$/iu.test(value)) {
      const close = siblings.findIndex((node, at) => at > index && /^<\/kbd>$/iu.test(trimmed(node)));
      if (close !== -1) {
        output.push({ rawKbd: shape(siblings.slice(index + 1, close)) });
        index = close;
        continue;
      }
    }
    if (/^<span\s+style\s*=\s*(?:"([^"<>]*)"|'([^'<>]*)')\s*>$/iu.test(value)) {
      const close = referenceSpanClose(siblings, index);
      if (close !== -1) {
        output.push({ rawColourSpan: referenceShape(siblings.slice(index + 1, close)) });
        index = close;
        continue;
      }
    }
    output.push(siblings[index]!.value);
  }
  return output;
}

const wrappedShape = (values: readonly string[]): unknown[] => {
  const tree = rootOf(...values.map(sibling));
  normalizeRawDetailsAndKbd(tree, () => rootOf(), () => undefined);
  return shape(tree.children!);
};

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-012#S2
// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-012#S5
test("opening and closing tag blocks wrap what the former loops wrapped, crossed and unclosed ones too", () => {
  const tags = [
    "<details>", "<details open>", "<details><summary>s</summary>", "</details>", "</details>",
    "<kbd>", "</kbd>", "<span style=\"color:red\">", "<span style='x'>", "<span>", "<span class=\"a\">",
    "</span>", "</span>", "text",
  ];
  let wrapping = 0;
  const runs = 3000;
  for (let seed = 1; seed <= runs; seed += 1) {
    const { below } = random(seed);
    const values = Array.from({ length: 2 + below(14) }, () => tags[below(tags.length)]!);
    const nodes = values.map(sibling);
    const expected = referenceShape(nodes);
    assert.deepStrictEqual(wrappedShape(values), expected, JSON.stringify(values));
    const closes = detailsCloses(nodes);
    nodes.forEach((_, at) => {
      assert.equal(closes.get(at) ?? -1, referenceDetailsClose(nodes, at), JSON.stringify(values));
    });
    if (expected.some((entry) => typeof entry === "object")) wrapping += 1;
  }
  assert.ok(wrapping > runs / 4 && wrapping < runs, `${wrapping} of ${runs} wrap something`);
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-012#S2
test("a colour span that opens inside a <details> and closes after it wraps nothing", () => {
  const values = ["<details>", "<span style=\"color:red\">", "text", "</details>", "</span>"];
  assert.deepStrictEqual(wrappedShape(values), [
    { rawDetails: ["summary", "<span style=\"color:red\">", "text"] }, "</span>",
  ]);
});

// The whole page searched again for each label.
function referenceAnchorIds(page: string, labels: ReadonlySet<string>): { html: string; removed: number } {
  let removed = 0;
  if (!page.includes("data-okf-anchor-id=")) return { html: page, removed };
  const html = page.replace(/ data-okf-anchor-id="([^"]*)"/gu, (_match, label: string) => {
    if (!labels.has(label) || !page.includes(` id="${label}"`)) return ` id="${label}"`;
    removed += 1;
    return "";
  });
  return { html, removed };
}

// @tests_req SwRS-MDOKFSTUDIO-MYST-010#S5
test("an anchor icon gets the id that a search of the whole page for its label gave it", (t) => {
  const labels = new Set(["a", "b", "c.d", "e-1:_", "A"]);
  const pieces = [
    " id=\"a\"", " id=\"b\"", " id=\"c.d\"", " id=\"e-1:_\"", " id=\"zz\"", " id=\"a b\"", " id=\" id=\"a\"", " id=\"",
    " id='a'", " data-id=\"a\"", "id=\"b\"", " ID=\"b\"", "\"", " ", "\n", "<p", "<span", ">", "text", "=",
    " data-okf-anchor-id=\"a\"", " data-okf-anchor-id=\"b\"", " data-okf-anchor-id=\"c.d\"", " data-okf-anchor-id=\"e-1:_\"",
    " data-okf-anchor-id=\"A\"", " data-okf-anchor-id=\"zz\"",
  ];
  let changed = 0;
  let removed = 0;
  const runs = 20_000;
  for (let seed = 1; seed <= runs; seed += 1) {
    const page = random(seed).joined(pieces, 14);
    const expected = referenceAnchorIds(page, labels);
    assert.equal(resolveAnchorIds(page, labels), expected.html, JSON.stringify(page));
    if (expected.html !== page) changed += 1;
    if (expected.removed > 0) removed += 1;
  }
  t.diagnostic(`${runs} texts, ${changed} changed, ${removed} with a placeholder removed`);
  assert.ok(changed > runs / 2 && changed < runs, `${changed} of ${runs} change`);
  assert.ok(removed > runs / 10 && removed < changed, `${removed} of ${runs} lose a placeholder`);
});

/** The first line of each chunk, by the depth count and the cut rule, with the tags read on the whole line. */
function referenceChunkStarts(lines: readonly string[]): number[] | undefined {
  const tag = /<(\/?)([a-z][a-z0-9_-]*)(?=[\s/>])[^>]*?(\/?)>/giu;
  const voids = new Set(["br", "img", "hr", "input"]);
  const starts = [1];
  let depth = 0;
  let comment = false;
  let blankBefore = true;
  let contentBefore = "";
  let chunkStart = 0;
  for (const [index, line] of lines.entries()) {
    const blank = line.trim() === "";
    if (index > chunkStart && blankBefore && !blank && !comment && depth === 0
      && !/^(?:=+|-+|:[\w-]+:|>|\|)/u.test(line) && !/^(?:\s+\S|[-*+]\s|\d+[.)]\s)/u.test(contentBefore)) {
      const size = index - chunkStart;
      if ((size >= 60 && /^#{1,6}[ \t]+\S/u.test(line)) || (size >= 180 && /^(?:[A-Za-z#`~:]|!\[)/u.test(line))) {
        starts.push(index + 1);
        chunkStart = index;
      }
    }
    if (!blank) contentBefore = line;
    if (comment) comment = !line.includes("-->");
    else if (line.includes("<!--")) comment = line.lastIndexOf("-->") < line.lastIndexOf("<!--");
    if (!comment && line.includes("<")) {
      for (const [, slash, name, selfClosed] of line.replace(/<!--[\s\S]*?-->/gu, "").matchAll(tag)) {
        if (selfClosed === "/" || voids.has(name!.toLowerCase())) continue;
        depth = slash === "/" ? Math.max(0, depth - 1) : depth + 1;
      }
    }
    blankBefore = blank;
  }
  return comment || depth > 0 || starts.length < 2 ? undefined : starts;
}

// @tests_req SwRS-MDOKFSTUDIO-WORK-015#S18
test("a document is cut where it was when the tags of a line were read on the whole line", (t) => {
  const pieces = [
    "<div>", "<div ", "</div>", "<div/>", "<div />", "<br>", "<br", "<img src='a'>", "<input ", "<A>", "</a>", "<a ",
    "<a ", "<x-y", "</x-y>", "<!--", "-->", "<!-- <p> -->", ">", ">", "<", "/", " ", " ", "words", "# ",
  ];
  const fillers = ["Some words of a paragraph, long enough to fill the page.", "A second sentence of that paragraph.", ""];
  let cut = 0;
  let tagged = 0;
  const runs = 600;
  for (let seed = 1; seed <= runs; seed += 1) {
    const { below, joined } = random(seed);
    const lines = Array.from({ length: 800 }, (_, index) => (index % 7 === 0 ? `## Heading ${index}` : fillers[below(3)]!));
    const places = Array.from({ length: 1 + below(6) }, () => below(lines.length));
    for (const at of places) lines[at] = joined(pieces, 10);
    // Half of the documents close what their lines left open, further down.
    if (below(2) === 0) lines[Math.min(lines.length - 1, Math.max(...places) + below(200))] = `--> ${"</div>".repeat(20)}`;
    const expected = referenceChunkStarts(lines);
    const actual = splitIntoRenderChunks(lines.join("\n"), 1)?.map((chunk) => chunk.startLine);
    assert.deepStrictEqual(actual, expected, JSON.stringify(places.map((at) => lines[at])));
    if (expected) cut += 1;
    // The same lines with no tag: another cut means that the tags of this document count.
    const bare = referenceChunkStarts(lines.map((line) => line.replaceAll("<", "(")));
    if (expected && String(expected) !== String(bare)) tagged += 1;
  }
  t.diagnostic(`${runs} documents, ${cut} cut into chunks, ${tagged} of them cut elsewhere than without their tags`);
  assert.ok(cut > runs / 4 && cut < runs, `${cut} of ${runs} are cut`);
  assert.ok(tagged > runs / 20, `the tags move the cuts of ${tagged} of ${runs} documents`);
});

// The expressions the chunk cut used before CR 693, which read a long line again from many of its places.
const FOOTNOTE_REFERENCE = /\[\^[^\]\s]+\]/u;
const BRACKET_REFERENCE = /\[([^\]\n]+(?:\n[^\]\n]+)*)\]/gu;

const referenceLabelText = (label: string): string =>
  label.replace(/[\t\n\r ]+/gu, " ").replace(/['\u2018\u2019"\u201c\u201d]+/gu, "").trim().toLowerCase();

function referenceLineLabel(line: string): string | undefined {
  const label = (line.includes(")=") ? /^ {0,3}\(([A-Za-z0-9_.:-]+)\)=[ \t]*$/u.exec(line)?.[1] : undefined)
    ?? (line.includes(":") ? /^[ \t]*:(?:name|label):[ \t]*(\S.*?)[ \t]*$/u.exec(line)?.[1] : undefined)
    ?? (line.includes("$$") ? /\$\$[ \t]*\(([^()\s]+)\)[ \t]*$/u.exec(line)?.[1] : undefined);
  return label === undefined ? undefined : referenceLabelText(label);
}

/** Text pieces that no scan treats as plain words. */
const ODD_PIECES = [
  "a", "b", " ", "  ", "\t", "\u00a0", "\u2028", "\u2029", "\"", "'", "\u2019", "\u{1F600}", "\ud800", "\udc00",
];

const DEFINED = ["a", "a b", "b a", "far away"] as const;

/**
 * Documents of sections that are cut at their headings, with a few lines made by `snippet` in them and
 * some link definitions, against the cuts, the definitions of each chunk and the labels of today's
 * expressions. Returns how many are cut into chunks and how many chunks receive a definition.
 */
function compareChunks(runs: number, snippet: (generator: ReturnType<typeof random>) => string): {
  cut: number;
  whole: number;
  given: number;
} {
  let cut = 0;
  let given = 0;
  for (let seed = 1; seed <= runs; seed += 1) {
    const generator = random(seed);
    const { below } = generator;
    // Blocks of lines with a blank line after each.
    const blocks = Array.from({ length: 8 }, (_, section) => [
      [`## Section ${section}`],
      ...Array.from({ length: 40 }, (_, line) => [`Some words of line ${line}, long enough to fill a page.`]),
    ]);
    const add = (section: number, block: string[]): void => {
      blocks[section]!.splice(1 + below(30), 0, block);
    };
    for (let count = 1 + below(5); count > 0; count -= 1) add(below(8), snippet(generator).split(/\r\n|\r|\n/u));
    const definitions = new Map<string, { section: number; line: string }>();
    for (const key of DEFINED.filter(() => below(2) === 0)) {
      const definition = { section: below(8), line: `[${key}]: https://example.org/${key.replaceAll(" ", "-")}` };
      definitions.set(key, definition);
      add(definition.section, [definition.line]);
    }
    const sections = blocks.map((section) => section.flatMap((block) => [...block, ""]));
    const lines = sections.flat();
    const source = lines.join("\n");

    const labels = new Map<string, number>();
    let labelTwice = false;
    sections.forEach((section, at) => {
      for (const line of section) {
        const key = line.trim() === "" ? undefined : referenceLineLabel(line);
        if (key === undefined) continue;
        if (labels.has(key)) labelTwice = true;
        labels.set(key, at);
      }
    });
    let startLine = 1;
    const expected = FOOTNOTE_REFERENCE.test(source) || labelTwice ? undefined : sections.map((section, at) => {
      const text = section.join("\n");
      const used = new Set<string>();
      for (const bracket of text.matchAll(BRACKET_REFERENCE)) {
        const definition = definitions.get(referenceLabelText(bracket[1]!));
        if (definition !== undefined && definition.section !== at) used.add(definition.line);
      }
      const chunk = {
        text,
        startLine,
        lineCount: section.length,
        ...(used.size === 0 ? {} : { definitions: `\n\n${[...used].sort().join("\n")}\n` }),
        ...([...labels.values()].includes(at) || text.includes("{include}") ? { numbered: true } : {}),
      };
      startLine += section.length;
      given += used.size;
      return chunk;
    });
    assert.ok(source.length >= 16_384, "the document is large enough to be cut");
    assert.deepStrictEqual(splitIntoRenderChunks(source, 1), expected, `seed ${seed}`);
    if (expected) cut += 1;
  }
  return { cut, whole: runs - cut, given };
}

/** A line of its own for each line of `text`, so that none of them opens a block. */
const asProse = (text: string): string =>
  text.split("\n").map((line) => line.trim() === "" ? line : `Words ${line}`).join("\n");

// @tests_req SwRS-MDOKFSTUDIO-WORK-015#S20
test("a footnote is found, and a document cut, where the former expression found one", (t) => {
  const pieces = [
    ...ODD_PIECES, "[", "[", "[^", "[^", "[^", "[^", "[^", "[^", "^", "]", "]", "]", "]", "a", "a", "1", "\n", "\n\n", "\r",
  ];
  let matched = 0;
  const runs = 20_000;
  for (let seed = 1; seed <= runs; seed += 1) {
    const text = random(seed).joined(pieces, 16);
    const expected = FOOTNOTE_REFERENCE.test(text);
    assert.equal(hasFootnoteSyntax(text), expected, JSON.stringify(text));
    if (expected) matched += 1;
  }
  t.diagnostic(`${runs} texts, ${matched} with a footnote`);
  assert.ok(matched > runs / 10 && matched < runs, `${matched} of ${runs} match`);
  const documents = compareChunks(300, ({ joined }) => asProse(joined(pieces.filter((piece) => piece !== "\r"), 9)));
  t.diagnostic(`300 documents, ${documents.cut} cut into chunks, ${documents.whole} rendered whole`);
  assert.ok(documents.cut > 150 && documents.whole > 30, `${documents.cut} of 300 are cut`);
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-015#S20
test("a `:name:` or `:label:` line gives the label the former expression captured", (t) => {
  const starts = [":name:", ":label: ", "  :name: ", "\t:label:\t", ":name: ", ":nam: ", "x :name:", "", "(a)= ", "$$ (b) "];
  const pieces = [...ODD_PIECES, " ", "\t", "\u3000", "\f", "\v", "B", ":", "\n", "\r"];
  let labelled = 0;
  const runs = 20_000;
  for (let seed = 1; seed <= runs; seed += 1) {
    const { below, joined } = random(seed);
    for (const line of `${starts[below(starts.length)]}${joined(pieces, 10)}`.split(/\r\n|\r|\n/u)) {
      const expected = referenceLineLabel(line);
      assert.equal(lineLabelKey(line), expected, JSON.stringify(line));
      if (expected !== undefined) labelled += 1;
    }
  }
  t.diagnostic(`${runs} texts, ${labelled} lines with a label`);
  assert.ok(labelled > runs / 10 && labelled < runs, `${labelled} of ${runs} have a label`);
  const short = [...ODD_PIECES.filter((piece) => piece !== "\u2029"), "c", "d"];
  const documents = compareChunks(300, ({ below, joined }) =>
    `${starts[below(5)]}${joined(short, 4)}`);
  t.diagnostic(`300 documents, ${documents.cut} cut into chunks, ${documents.whole} with a label twice`);
  assert.ok(documents.cut > 100 && documents.whole > 10, `${documents.cut} of 300 are cut`);
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-015#S20
test("the bracket texts, and the definitions a chunk receives, are those of the former expression", (t) => {
  const pieces = [...ODD_PIECES, "[", "[", "[", "]", "]", "\n", "\n\n", "\r", "far", " away"];
  let matched = 0;
  const runs = 20_000;
  for (let seed = 1; seed <= runs; seed += 1) {
    const text = random(seed).joined(pieces, 16);
    const expected = Array.from(text.matchAll(BRACKET_REFERENCE), (match) => match[1]);
    assert.deepStrictEqual([...bracketTexts(text)], expected, JSON.stringify(text));
    if (expected.length > 0) matched += 1;
  }
  t.diagnostic(`${runs} texts, ${matched} with a bracket text`);
  assert.ok(matched > runs / 10 && matched < runs, `${matched} of ${runs} match`);
  const named = ["[", "[", "]", "]", "a", "b", " ", "\n", "\n\n", "far", " away", "\"", "'", "\t", "\u00a0", "\u2028"];
  // A defined label written with other spaces, a line break or quotes, between brackets.
  const documents = compareChunks(300, ({ below, joined }) => {
    const spaces = [" ", "\n", "  ", "\t", " '"] as const;
    const name = DEFINED[below(DEFINED.length)]!.replace(" ", () => spaces[below(spaces.length)]!);
    return asProse(below(3) === 0 ? joined(named, 12) : `${joined(named, 2)}[${name}]`);
  });
  t.diagnostic(`300 documents, ${documents.cut} cut into chunks, ${documents.given} definitions given to a chunk`);
  assert.ok(documents.cut > 250 && documents.given > 100, `${documents.given} definitions are given`);
});

// The walk over the labels, the copy of the children, the heading text and the insertion, once per label.
function referenceAnchors(root: MystNode): ReadonlySet<string> {
  const plain = new Set<string>();
  const labels = new Set<string>();
  const headingText = new Map<string, string>();
  const textOf = (node: MystNode): string => node.value ?? (node.children ?? []).map(textOf).join("");
  const anchorProperties = (label: string, line: number | undefined): Record<string, unknown> => ({
    class: "okf-anchor",
    "data-okf-anchor-id": label,
    "data-okf-label": label,
    ...(line === undefined ? {} : { "data-okf-label-line": String(line) }),
    title: `Anchor: ${label}`,
    role: "img",
    "aria-label": `Anchor: ${label}`,
  });
  const visit = (node: MystNode): void => {
    const children = node.children;
    if (!children) return;
    for (let index = 0; index < children.length; index += 1) {
      const target = children[index]!;
      if (target.type === "mystTarget" && target.label && LABEL_NAME.test(target.label)) {
        let next = index + 1;
        while (children[next]?.type === "mystTarget") next += 1;
        const following = children[next];
        const properties = anchorProperties(target.label, target.position?.start?.line);
        labels.add(target.label);
        if (!following || !["heading", "container", "math"].includes(following.type)) plain.add(target.label);
        if (following?.type === "heading") headingText.set(target.label, textOf(following));
        if (following && ["paragraph", "heading"].includes(following.type)) {
          const anchor: MystNode = { type: "okfAnchor" };
          setHast(anchor, "span", properties, []);
          following.children = [anchor, ...(following.children ?? [])];
        } else {
          const row: MystNode = { type: "okfAnchorRow", children: [] };
          setHast(row, "div", { class: "okf-anchor-row" }, [{ type: "element", tagName: "span", properties, children: [] }]);
          children.splice(index, 0, row);
          index += 1;
        }
      }
    }
    children.forEach(visit);
  };
  visit(root);
  const linkRefs = (node: MystNode): void => {
    for (const child of node.children ?? []) {
      const reference = child.type === "mystRole" && child.name === "ref" ? child.children?.[0] : undefined;
      if (reference?.type === "crossReference" && reference.identifier && plain.has(reference.identifier)) {
        child.type = "link";
        child.url = `#${reference.identifier}`;
        child.children = reference.children?.length ? reference.children : [{ type: "text", value: reference.identifier }];
        delete child.name;
        delete child.value;
      } else {
        if (reference?.type === "crossReference" && !reference.children?.length
          && reference.identifier && headingText.has(reference.identifier)) {
          reference.children = [{ type: "text", value: headingText.get(reference.identifier) }];
        }
        linkRefs(child);
      }
    }
  };
  linkRefs(root);
  return labels;
}

/** A tree of labels, the blocks that can follow them and references to them, at several depths. */
function labelledTree(seed: number): MystNode {
  const { below } = random(seed);
  const pick = <Value>(values: readonly Value[]): Value => values[below(values.length)]!;
  const names = ["a", "b", "c.d", "e-1:_", "A", "not a label", "x y", "", undefined] as const;
  const words = (): MystNode => ({ type: "text", value: pick(["Title", "a", " ", "\u2028", ""]) });
  const reference = (): MystNode => ({
    type: "mystRole",
    name: pick(["ref", "ref", "numref"]),
    value: "a",
    children: [{
      type: "crossReference",
      identifier: pick(names),
      ...(below(3) === 0 ? { children: [words()] } : below(2) === 0 ? { children: [] } : {}),
    }],
  });
  const inline = (): MystNode => pick([words, words, reference, (): MystNode => ({ type: "strong", children: [words()] })])();
  const inlines = (): { children?: MystNode[] } =>
    below(6) === 0 ? {} : { children: Array.from({ length: below(3) }, inline) };
  const label = (): MystNode => ({
    type: "mystTarget",
    ...(below(10) === 0 ? {} : { label: pick(names) }),
    ...(below(3) === 0 ? { position: { start: { line: 1 + below(9) }, end: { line: 10 } } } : {}),
  });
  const block = (depth: number): MystNode => {
    const nested = (): MystNode[] => depth < 3 ? blocks(depth + 1) : [];
    return pick([
      (): MystNode => ({ type: "paragraph", ...inlines() }),
      (): MystNode => ({ type: "heading", ...inlines() }),
      (): MystNode => ({ type: "list", children: [{ type: "listItem", children: nested() }] }),
      (): MystNode => ({ type: "blockquote", children: nested() }),
      (): MystNode => ({ type: "container", children: nested() }),
      (): MystNode => ({ type: "math", value: "x" }),
      (): MystNode => ({ type: "code", value: "a" }),
      (): MystNode => ({ type: "table", children: [] }),
    ])();
  };
  const blocks = (depth: number): MystNode[] => Array.from(
    { length: below(5) },
    () => below(2) === 0 ? Array.from({ length: 1 + below(4) }, label) : [block(depth)],
  ).flat();
  return rootOf(...blocks(0), ...(below(3) === 0 ? [label(), label()] : []));
}

// @tests_req SwRS-MDOKFSTUDIO-MYST-010#S6
test("a run of labels gives the tree that placing each label alone gave", (t) => {
  let labelled = 0;
  let rows = 0;
  const runs = 20_000;
  for (let seed = 1; seed <= runs; seed += 1) {
    const expected = labelledTree(seed);
    const actual = labelledTree(seed);
    const labels = referenceAnchors(expected);
    assert.deepStrictEqual([...normalizeAnchors(actual)], [...labels], `seed ${seed}`);
    assert.deepStrictEqual(actual, expected, `seed ${seed}`);
    if (labels.size > 0) labelled += 1;
    if (JSON.stringify(expected).includes("okfAnchorRow")) rows += 1;
  }
  t.diagnostic(`${runs} trees, ${labelled} with labels, ${rows} with a row of their own`);
  assert.ok(labelled > runs / 2 && labelled < runs, `${labelled} of ${runs} have labels`);
  assert.ok(rows > runs / 4, `${rows} of ${runs} have a row`);
});

// The wiki links with the closing `]]` in the expression, which read a long line again from each `[[`.
function referenceWikiLinks(node: MystNode): void {
  if (["link", "image", "code", "inlineCode", "math", "inlineMath", "html"].includes(node.type)) return;
  node.children = node.children?.flatMap((child): MystNode[] => {
    if (child.type !== "text" || !child.value) {
      referenceWikiLinks(child);
      return [child];
    }
    const fragments: MystNode[] = [];
    let offset = 0;
    for (const match of child.value.matchAll(/(?<!!)\[\[([^\]\n]+)\]\]/gu)) {
      const [target, ...alias] = match[1].split("|");
      if (!target.trim()) continue;
      if (match.index > offset) fragments.push({ type: "text", value: child.value.slice(offset, match.index) });
      const fragmentIndex = target.indexOf("#");
      const note = (fragmentIndex < 0 ? target : target.slice(0, fragmentIndex)).trim();
      const heading = fragmentIndex < 0 ? "" : target.slice(fragmentIndex + 1).trim();
      const fragment = heading ? `#${encodeURIComponent(heading)}` : "";
      fragments.push({
        type: "link",
        url: note ? `wiki:${note.split("/").map((segment) => encodeURIComponent(segment)).join("/")}${fragment}` : `#${heading.toLowerCase().replace(/\s+/gu, "-")}`,
        children: [{ type: "text", value: alias.length ? alias.join("|").trim() : target.trim() }],
      });
      offset = match.index + match[0].length;
    }
    if (!fragments.length) return [child];
    if (offset < child.value.length) fragments.push({ type: "text", value: child.value.slice(offset) });
    return fragments;
  });
}

/** A paragraph holding `value`, after the wiki links of `expand`; the error when it throws one. */
function expanded(expand: (node: MystNode) => void, value: string): MystNode | string {
  const node: MystNode = { type: "paragraph", children: [{ type: "text", value }] };
  try {
    expand(node);
  } catch (error) {
    // `encodeURIComponent` refuses a lone surrogate, in both.
    return String(error);
  }
  return node;
}

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-004#S1
// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-004#S4
test("the wiki links of a text are those of the former expression", (t) => {
  const pieces = [
    "[[", "[[", "[[", "[", "]", "]]", "]]", "]]", "!", "|", "#", "\n", "\r", "\u2028", "a", "Note", " ", "/",
    "\u{1F600}", "\ud800", "\udc00",
  ];
  let linked = 0;
  let refused = 0;
  const runs = 40_000;
  for (let seed = 1; seed <= runs; seed += 1) {
    const value = random(seed).joined(pieces, 14);
    const expected = expanded(referenceWikiLinks, value);
    assert.deepStrictEqual(expanded(expandWikiLinks, value), expected, JSON.stringify(value));
    if (typeof expected === "string") refused += 1;
    else if (expected.children!.some((child) => child.type === "link")) linked += 1;
  }
  t.diagnostic(`${runs} texts, ${linked} with a link, ${refused} with an address that cannot be written`);
  assert.ok(linked > runs / 20 && linked < runs, `${linked} of ${runs} have a link`);
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-011#S4
test("the citations of a text are those of the unpatched package", async (t) => {
  // The test run patches the package as it loads it. The file read from node_modules and loaded from a
  // `data:` address is not patched: it imports nothing, so it can be loaded that way.
  const file = path.resolve(__dirname, "../../../../node_modules/markdown-it-myst/dist/citations.js");
  const address = `data:text/javascript;base64,${fs.readFileSync(file).toString("base64")}`;
  const unpatched = (await import(address)) as typeof import("markdown-it-myst");
  const patched = await import("markdown-it-myst");
  assert.notEqual(String(patched.citationsPlugin), String(unpatched.citationsPlugin), "the package under test is patched");
  const parsers = [unpatched.citationsPlugin, patched.citationsPlugin].map((plugin) => new MarkdownIt().use(plugin));
  /** The tokens of the inline rules, which keep the `\r` that the parser would turn into `\n`. */
  const tokensOf = (parser: MarkdownIt, source: string): string => {
    const tokens: ReturnType<MarkdownIt["parseInline"]> = [];
    parser.inline.parse(source, parser, {}, tokens);
    return JSON.stringify(tokens);
  };
  const pieces = [
    "@", "@", "@", "@a", "@b.c", "-@key", "@{k}", "[", "[", "[", "]", "]", "]", ";", "; ", "{", "}", "a", "b", "see ",
    "1", "_", ".", ",", ":", "-", "^", "/", "(", ")", "<", ">", "`", "*", "https://", "http:", "//", "www.", "WWW.",
    "hackmd.com/", "foo.co.uk", "<https://x.org>", "me@example.org", " ", " ", " ", "\t", "\u000b", "\f", "\u00a0",
    "\u1680", "\u2003", "\u3000", "\ufeff", "\n", "\r", "\u2028", "\u2029", "\u{1F600}", "\ud800", "\udc00",
  ];
  let cited = 0;
  let nested = 0;
  const runs = 40_000;
  for (let seed = 1; seed <= runs; seed += 1) {
    const { below, joined } = random(seed);
    // Now and then, more nested brackets than the parser reads.
    const opening = below(50) === 0 ? "[".repeat(90 + below(30)) : "";
    if (opening) nested += 1;
    const source = `${opening}${joined(pieces, 16)}`;
    const expected = tokensOf(parsers[0]!, source);
    assert.equal(tokensOf(parsers[1]!, source), expected, JSON.stringify(source));
    if (expected.includes('"type":"cite"')) cited += 1;
  }
  t.diagnostic(`${runs} texts, ${cited} with a citation, ${nested} after more than 89 \`[\``);
  assert.ok(cited > runs / 4 && cited < runs, `${cited} of ${runs} have a citation`);
  assert.ok(nested > runs / 100, `${nested} of ${runs} start with many brackets`);
});
