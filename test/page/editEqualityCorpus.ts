/**
 * The corpus of the edit equality tests (CR 614): long documents, each holding one family of
 * constructs, and the edits a writer makes in them. A page that took an edit holds what a freshly
 * loaded page holds; these tests run in a real Chromium, in the page runtime (`editEqualityInChromium`)
 * and in the Studio of a web application (`test/host-web/editEqualityInChromium`).
 *
 * Every case names the path its edit takes: `incremental` (the changed block range is rendered and
 * patched alone, a delta) or `full` (the whole document is rendered and patched). A case fails when
 * the edit takes the other path, so a document that falls back to a full render is seen, and so is a
 * change that sends a document to a full render without a reason. A document that is not cut into
 * chunks (see `splitIntoRenderChunks`) takes the full path for every edit, and so does an edit that
 * adds or removes a construct that stops the cut. The documents of the shipped docs have no
 * hand-written expectation: it is computed from the cut of their text.
 */
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";

import type { Frame, Page } from "playwright-core";

import { markerText, serializeThreadBlock } from "../../src/core/comments/inFileFormat";
import { splitIntoRenderChunks } from "../../src/core/render/incrementalRender";
import { sections } from "../core/render/incrementalCorpus";
import { firstDifference } from "./threadChangeHelpers";

/** How an edit is shown: the changed range alone (a delta), or the whole content. */
export type RenderPath = "incremental" | "full";

/** Where in the document an edit lands: in the first section, a middle one, the last, or in the block of constructs. */
export type EditPlace = "first" | "middle" | "last" | "constructs";

/** A document as parts joined by `join`, with its frontmatter and the files it includes. */
export interface EqualityText {
  readonly frontmatter: string;
  readonly parts: readonly string[];
  readonly join: string;
  readonly files: Readonly<Record<string, string>>;
}

export interface EqualityEdit {
  readonly name: string;
  readonly place: EditPlace;
  /** The document before the edit, when it is not the base one (an edit that removes what the base lacks). */
  readonly prepare?: (text: EqualityText) => EqualityText;
  readonly apply: (text: EqualityText) => EqualityText;
  /** True when the edit adds or removes a construct that still sends the document to a full render. */
  readonly touchesReference?: boolean;
}

export interface EqualityDocument {
  readonly name: string;
  /** Whether the base text is cut into chunks (hand-written), or `undefined`: computed from the text. */
  readonly base: RenderPath | undefined;
  readonly text: EqualityText;
  readonly edits: readonly EqualityEdit[];
  /** What a loaded page of the base text must show, so that the comparison is not between two empty pages. */
  readonly shows?: { readonly highlights?: boolean; readonly diagnostics?: boolean };
}

/** The text of a document. */
export const textOf = (document: EqualityText): string => `${document.frontmatter}${document.parts.join(document.join)}`;

/** The properties table data of a frontmatter, as the host gives it to the page. */
export function propertiesOf(frontmatter: string): { data: Record<string, string>; raw: string; startLine: number; endLine: number } | undefined {
  if (frontmatter === "") return undefined;
  const lines = frontmatter.split("\n");
  const body = lines.slice(1, lines.indexOf("---", 1));
  const data: Record<string, string> = {};
  for (const line of body) {
    const [key, ...value] = line.split(": ");
    if (key) data[key] = value.join(": ");
  }
  return { data, raw: `${body.join("\n")}\n`, startLine: 1, endLine: body.length + 2 };
}

const FRONTMATTER = "---\ntitle: Edit equality\nstatus: draft\n---\n\n";
const FRONTMATTER_CHANGED = "---\ntitle: Edit equality, edited\nstatus: review\n---\n\n";

const strip = (text: string): string => text.replace(/^---\r?\n[\s\S]*?\r?\n---[ \t]*(?:\r?\n|$)/u, "");

/** Whether the render of `text` is cut into chunks, as the renderer decides. */
export function isChunked(text: string): boolean {
  const body = strip(text);
  return splitIntoRenderChunks(body, text.slice(0, text.length - body.length).split("\n").length) !== undefined;
}

/** The path the edit of `before` into `after` takes: a delta needs both texts cut into chunks. */
export const pathOfEdit = (before: string, after: string): RenderPath => isChunked(before) && isChunked(after) ? "incremental" : "full";

/** The path a hand-written case expects: from its base and its edit. */
export function expectedPath(base: RenderPath, edit: EqualityEdit): RenderPath {
  return base === "incremental" && edit.touchesReference !== true ? "incremental" : "full";
}

/** Where each place is in the sections of a long document: its first section, a middle one, its last, the block of constructs. */
const SECTION_COUNT = 120;
const SLOT = { first: 0, middle: 30, last: SECTION_COUNT - 1 } as const;
const CONSTRUCTS_AT = 60;

/** A marker word in the block of constructs, that an edit replaces. */
export const CONSTRUCT_WORD = "CONSTRUCTWORD";

/** A long document: the 120 sections, with `constructs` in the section 61. */
function longText(constructs: string, files: Record<string, string> = {}, also: ReadonlyArray<readonly [number, string]> = []): EqualityText {
  const parts = sections(SECTION_COUNT);
  parts[CONSTRUCTS_AT] = `${parts[CONSTRUCTS_AT]}\n${constructs}\n`;
  for (const [index, more] of also) parts[index] = `${parts[index]}\n${more}\n`;
  return { frontmatter: FRONTMATTER, parts, join: "\n", files };
}

const at = (text: EqualityText, index: number, change: (part: string) => string): EqualityText =>
  ({ ...text, parts: text.parts.map((part, position) => position === index ? change(part) : part) });

const slotOf = (place: EditPlace): number => place === "constructs" ? CONSTRUCTS_AT : SLOT[place];

/** The edits of a writer, in one place of the document. */
function editsAt(place: EditPlace): EqualityEdit[] {
  const index = slotOf(place);
  const edit = (name: string, apply: (part: string) => string, more: Partial<EqualityEdit> = {}): EqualityEdit =>
    ({ name: `${name} (${place})`, place, apply: (text) => at(text, index, apply), ...more });
  const word = place === "constructs" ? CONSTRUCT_WORD : "Body paragraph";
  return [
    edit("replace a word", (part) => part.replace(word, word === CONSTRUCT_WORD ? "CHANGEDWORD" : "Rewritten paragraph")),
    edit("insert a line", (part) => part.replace(" and enough", "\nan inserted line and enough")),
    edit("delete a line", (part) => part.replace(/\n[^\n]+\n\n/u, "\n\n")),
    edit("insert a block", (part) => `${part}\nAn inserted paragraph.\n\nAnother inserted paragraph.\n`),
    edit("split a paragraph", (part) => part.replace(" with a [link", "\n\nwith a [link")),
    edit("add a heading", (part) => `${part}\n### An added heading\n\nUnder the added heading.\n`),
  ];
}

/** The edits that need a part to be removed or merged, which are not an edit of one part. */
function structureEdits(place: Exclude<EditPlace, "constructs">): EqualityEdit[] {
  const index = slotOf(place);
  return [
    {
      name: `delete a block (${place})`, place,
      apply: (text) => ({ ...text, parts: text.parts.filter((_part, position) => position !== index) }),
    },
    {
      name: `join a paragraph (${place})`, place,
      prepare: (text) => at(text, index, (part) => part.replace(" with a [link", "\n\nwith a [link")),
      apply: (text) => at(text, index, (part) => part.replace("\n\nwith a [link", " with a [link")),
    },
    {
      name: `remove a heading (${place})`, place,
      apply: (text) => at(text, index, (part) => part.replace(/^## Heading \d+\n\n/u, "")),
    },
  ];
}

const FRONTMATTER_EDIT: EqualityEdit = {
  name: "change the frontmatter", place: "first",
  apply: (text) => ({ ...text, frontmatter: FRONTMATTER_CHANGED }),
};

/**
 * The reference constructs, one by one. Those with `full` still send the document to a full render
 * (they are not equal to a full render when read per chunk, or not read per chunk yet: CR 614, step 1);
 * the others are read per chunk, so the document keeps its cut.
 */
const REFERENCE_CONSTRUCTS: ReadonlyArray<{ readonly name: string; readonly block: string; readonly full?: true }> = [
  { name: "footnote", block: "A note follows this sentence.[^added]\n\n[^added]: The added note.\n", full: true },
  { name: "ref role", block: "(added-target)=\n### Added target\n\nSee {ref}`added-target`.\n" },
  { name: "numref role", block: ":::{figure} missing.png\n:name: added-figure\n\nA figure.\n:::\n\nSee {numref}`added-figure`.\n" },
  { name: "eq role", block: "$$\nx = 1\n$$\n:label: added-equation\n\nSee {eq}`added-equation`.\n" },
  { name: "link definition", block: "See the [added definition][added-definition].\n\n[added-definition]: https://example.org/added\n" },
  { name: "target label", block: "(added-label)=\n### Labelled section\n\nThe labelled section.\n" },
  { name: "table of contents marker", block: "[TOC]\n\nAfter the marker.\n", full: true },
];

/** The edits that add and remove one reference construct, in the first, a middle and the last section. */
function referenceEdits(): EqualityEdit[] {
  return (["first", "middle", "last"] as const).flatMap((place) => REFERENCE_CONSTRUCTS.flatMap(({ name, block, full }) => {
    const index = SLOT[place];
    const add = (text: EqualityText): EqualityText => at(text, index, (part) => `${part}\n${block}`);
    const remove = (text: EqualityText): EqualityText => at(text, index, (part) => part.replace(`\n${block}`, ""));
    return [
      { name: `add a ${name} (${place})`, place, apply: add, ...(full === true ? { touchesReference: true } : {}) },
      { name: `remove a ${name} (${place})`, place, prepare: add, apply: remove, ...(full === true ? { touchesReference: true } : {}) },
    ];
  }));
}

const PLACES = ["first", "middle", "last"] as const;

/** The edits of every kind, in the first, a middle and the last section. */
function allEdits(): EqualityEdit[] {
  return [
    ...PLACES.flatMap((place) => [...editsAt(place), ...structureEdits(place)]),
    FRONTMATTER_EDIT,
    ...referenceEdits(),
  ];
}

/** A few edits of a document that holds a family of constructs: one of each kind in a section, and one inside the constructs. */
function someEdits(): EqualityEdit[] {
  const middle = editsAt("middle");
  const constructs = editsAt("constructs");
  return [
    middle[0]!, middle[3]!, middle[5]!, ...structureEdits("middle").slice(0, 1),
    constructs[0]!, constructs[3]!, constructs[5]!,
    ...editsAt("first").slice(0, 1), ...editsAt("last").slice(3, 4),
    FRONTMATTER_EDIT,
    ...referenceEdits().filter((edit) => edit.name.includes("footnote (middle)")),
  ];
}

const BLOCKS = [
  `A paragraph of the blocks, with ${CONSTRUCT_WORD} in it.`, "",
  "- [ ] open task", "- [x] done task", "  - nested item", "",
  "- ( ) first choice", "- (x) second choice", "",
  "::::{tab-set}", ":::{tab-item} One", "content one", ":::", ":::{tab-item} Two", "content two", ":::", "::::", "",
  "| Name | Value |", "| --- | --- |", "| a | 1 |", "| b | 2 |", "",
  "Term", ": Its definition.", "",
  "> A quote.", ">", "> - an item in a quote", "",
  ":::{note}", "A note with a table.", "", "| x |", "| - |", "| 1 |", ":::", "",
  "```{code-block} js", ":caption: Code", ":linenos:", "x();", "```", "",
  "![picture](missing.png)", "",
  "<!-- a comment -->", "",
  "<p>A paragraph of raw HTML.</p>", "",
  "## Repeated title", "", "First under the repeated title.", "",
  "## Repeated title", "", "Second under the repeated title.", "",
  "::::{grid} 2", ":::{grid-item-card} Card one", "Card text.", ":::", ":::{grid-item-card} Card two", "Card text.", ":::", "::::", "",
  ":::{figure} missing.png", ":align: right", "", "An aligned figure.", ":::", "",
  "Two blank lines follow.", "", "", "", "Then a paragraph.", "",
].join("\n");

const MATH = [
  `Inline math $a^2 + b^2 = c^2$ and a price of $5 or $6 with ${CONSTRUCT_WORD}.`, "",
  "$$", "\\int_0^1 x^2 \\, dx = \\frac{1}{3}", "$$", "",
  "```{math}", "e^{i\\pi} + 1 = 0", "```", "",
].join("\n");

const THREAD = serializeThreadBlock("t_edit", false, [{ id: "c_1", author: "Ada", createdAt: "2026-12-03T13:00:00.000Z", body: "first" }], "\n");
const threadOf = (id: string, resolved: boolean): string =>
  serializeThreadBlock(id, resolved, [{ id: `${id}_c`, author: "Ada", createdAt: "2026-12-03T13:00:00.000Z", body: `the ${id} thread` }], "\n");
const around = (id: string, text: string): string => `${markerText(id, "start")}${text}${markerText(id, "end")}`;
/** A quote that occurs twice in the COMMENTS document, with one thread on each occurrence. */
const TWICE_QUOTED = "the same quoted sentence";
const COMMENTS = [
  `A paragraph with ${around("t_edit", `a ${CONSTRUCT_WORD} passage`)} under discussion.`, "",
  THREAD, "",
  "| Name | Value |", "| --- | --- |", `| ${around("t_cell", "a cell")} | 1 |`, "",
  threadOf("t_cell", false), "",
  `- an item with ${around("t_list", "a listed passage")}`, "- another item", "",
  threadOf("t_list", false), "",
  `A resolved ${around("t_done", "passage")}.`, "",
  threadOf("t_done", true), "",
  threadOf("t_orphan", false), "",
  `First place: ${around("t_twice_a", TWICE_QUOTED)} in the first paragraph.`, "",
  threadOf("t_twice_a", false), "",
  `Second place: ${around("t_twice_b", TWICE_QUOTED)} in the second paragraph.`, "",
  threadOf("t_twice_b", false), "",
  "A paragraph after the threads.", "",
].join("\n");

const DIAGNOSTICS = [
  `A paragraph with ${CONSTRUCT_WORD}.`, "",
  "```{no-such-directive}", "```", "",
  "```{include} missing-file.md", "```", "",
  "![absent picture](absent.png)", "",
].join("\n");

const DIAGRAMS = [
  `A paragraph with ${CONSTRUCT_WORD}.`, "",
  "```mermaid", "flowchart LR", "  A[Start] --> B[End]", "```", "",
  "```plantuml", "@startuml", "Alice -> Bob: hello", "@enduml", "```", "",
  "```vega-lite",
  JSON.stringify({ data: { values: [{ a: "A", b: 1 }, { a: "B", b: 2 }] }, mark: "bar", encoding: { x: { field: "a", type: "nominal" }, y: { field: "b", type: "quantitative" } } }),
  "```", "",
  "```drawio",
  "<mxfile><diagram name=\"Page-1\"><mxGraphModel><root><mxCell id=\"0\"/><mxCell id=\"1\" parent=\"0\"/>"
  + "<mxCell id=\"2\" value=\"Box\" vertex=\"1\" parent=\"1\"><mxGeometry x=\"10\" y=\"10\" width=\"80\" height=\"40\" as=\"geometry\"/></mxCell>"
  + "</root></mxGraphModel></diagram></mxfile>",
  "```", "",
].join("\n");

const INCLUDES = [
  `A paragraph with ${CONSTRUCT_WORD}.`, "",
  "```{include} part-a.md", "```", "",
  "```{include} part-b.md", "```", "",
  "After the includes.", "",
].join("\n");

const INCLUDED_FILES = {
  "part-a.md": "## Included A\n\nThe first included file, with a paragraph.\n\n- item one\n- item two\n",
  "part-b.md": "## Included B\n\nThe second included file.\n\n```ts\nconst included = 1;\n```\n",
};

/** The edits made in an included file: the text of the document stays, the included content changes. */
const INCLUDED_EDITS: EqualityEdit[] = [
  {
    name: "replace a word in an included file", place: "constructs",
    apply: (text) => ({ ...text, files: { ...text.files, "part-a.md": text.files["part-a.md"]!.replace("first included", "changed included") } }),
  },
  {
    name: "insert a block in an included file", place: "constructs",
    apply: (text) => ({ ...text, files: { ...text.files, "part-b.md": `${text.files["part-b.md"]!}\nAn added paragraph in the included file.\n` } }),
  },
];

/** The documents of the corpus that have a hand-written expectation. */
export function corpusDocuments(): EqualityDocument[] {
  return [
    { name: "blocks", base: "incremental", text: longText(BLOCKS), edits: allEdits() },
    // A construct that keeps the full render holds the whole document on the full path, whatever the edit.
    ...REFERENCE_CONSTRUCTS.map((construct): EqualityDocument => ({
      name: `references: ${construct.name}`, base: construct.full === true ? "full" : "incremental",
      text: longText(`${construct.block.replaceAll("added", "base")}\nA paragraph with ${CONSTRUCT_WORD}.\n`),
      edits: [
        // No edit that adds lines to the first section: it moves the cuts of every chunk after it, so no
        // chunk is kept and the page takes the whole content (a cost of the cut, not of the construct).
        editsAt("middle")[0]!, editsAt("last")[3]!, editsAt("last")[5]!, ...structureEdits("middle").slice(0, 1),
        editsAt("constructs")[0]!, FRONTMATTER_EDIT,
      ],
    })),
    { name: "included files", base: "incremental", text: longText(INCLUDES, INCLUDED_FILES), edits: [...someEdits(), ...INCLUDED_EDITS] },
    { name: "diagnostics", base: "incremental", text: longText(DIAGNOSTICS, {}, [[10, DIAGNOSTICS.replace(CONSTRUCT_WORD, "ABOVEWORD")]]), edits: someEdits(), shows: { diagnostics: true } },
    { name: "math", base: "incremental", text: longText(MATH), edits: someEdits() },
    { name: "comments", base: "incremental", text: longText(COMMENTS), edits: someEdits(), shows: { highlights: true } },
    { name: "diagrams", base: "incremental", text: longText(DIAGRAMS), edits: someEdits() },
  ];
}

const REPOSITORY = path.resolve(__dirname, "..", "..", "..");

/** The shipped documents, whose expected path is computed from the cut of their text. */
export const SHIPPED = ["docs/how-we-test.md", "docs/user/review-comments.md"] as const;

/** A plain prose paragraph: words and plain punctuation, on one line or wrapped over several, no markup that the edit could break. */
const PROSE = /^[A-Za-z][A-Za-z ,.'\n:;()"-]{50,}$/u;

/**
 * One shipped document, with edits of its prose paragraphs; its expectation comes from
 * {@link pathOfEdit}. A document with no prose paragraph gets no edit, never an edit that does nothing.
 */
export function shippedDocument(name: string, source: string): EqualityDocument {
  const parts = source.replace(/\r\n/gu, "\n").split("\n\n");
  const prose = parts.flatMap((part, index) => PROSE.test(part) ? [index] : []);
  const picks = { first: prose[0]!, middle: prose[Math.floor(prose.length / 2)]!, last: prose[prose.length - 1]! };
  const places = prose.length === 0 ? [] : ["first", "middle", "last"] as const;
  const edits = places.flatMap((place): EqualityEdit[] => {
    const index = picks[place];
    const change = (apply: (part: string) => string) => (text: EqualityText): EqualityText => at(text, index, apply);
    return [
      { name: `replace a word (${place})`, place, apply: change((part) => part.replace(/\b[a-z]{4,}\b/u, "changed")) },
      { name: `insert a block (${place})`, place, apply: change((part) => `${part}\n\nAn inserted paragraph.`) },
      { name: `delete a block (${place})`, place, apply: (text) => ({ ...text, parts: text.parts.filter((_part, position) => position !== index) }) },
    ];
  });
  return { name, base: undefined, text: { frontmatter: "", parts, join: "\n\n", files: {} }, edits };
}

/** The documents of the shipped docs. */
export function shippedDocuments(): EqualityDocument[] {
  return SHIPPED.map((file) => shippedDocument(file, fs.readFileSync(path.join(REPOSITORY, file), "utf8")));
}

/**
 * Fails a document that would test nothing: one with no edit, a shipped document with an edit that
 * leaves its text unchanged, or one with no case left among `cases` (those a test runs). An edit of an
 * included file keeps the text of its document on purpose, so only shipped documents are held to the
 * second rule.
 */
export function assertTestsSomething(document: EqualityDocument, cases: readonly EqualityEdit[] = document.edits): void {
  const shipped = document.base === undefined;
  assert.ok(document.edits.length > 0, `${document.name}: the edit equality tests find no ${shipped ? "paragraph" : "edit"} to ${shipped ? "edit" : "make"}`);
  for (const edit of shipped ? document.edits : []) {
    const before = edit.prepare ? edit.prepare(document.text) : document.text;
    assert.notEqual(textOf(edit.apply(before)), textOf(before), `${document.name}: the edit "${edit.name}" leaves the text unchanged`);
  }
  assert.ok(cases.length > 0, `${document.name}: the edit equality tests find no case to run`);
}

/**
 * The documents of each shard of the equality tests, by name: CI runs shard n in job `equality` n
 * (`just ci-equality n`, `STUDIO_EQUALITY_SHARD=n`). Sized by the measured seconds of each suite of the
 * Studio test (`test/host-web/editEqualityInChromium.test.ts`) in CI run 51498131829: the sums computed for
 * this layout from those times are 359, 267, 286 and 312 s; the page test runs beside it and is shorter in
 * every shard. `diagrams` is a shard of its own, each of its edits taking about 28 s there.
 * `test/page/editEqualitySharding.test.ts` checks that each document is in exactly one shard.
 */
export const EQUALITY_SHARDS: ReadonlyArray<readonly string[]> = [
  ["diagrams"],
  ["blocks"],
  ["math", "comments", "diagnostics", "included files"],
  ["references: footnote", "references: ref role", "references: numref role", "references: eq role",
    "references: link definition", "references: target label", "references: table of contents marker",
    "docs/how-we-test.md", "docs/user/review-comments.md"],
];

/**
 * The documents of the shard named by `STUDIO_EQUALITY_SHARD` (1 to the number of shards), or all of them
 * when it is not set (a local run).
 */
export function inShard(documents: readonly EqualityDocument[], shard = process.env["STUDIO_EQUALITY_SHARD"]): EqualityDocument[] {
  if (shard === undefined || shard === "") return [...documents];
  const names = EQUALITY_SHARDS[Number(shard) - 1];
  if (!names) throw new Error(`STUDIO_EQUALITY_SHARD must be 1 to ${EQUALITY_SHARDS.length}, got '${shard}'`);
  return documents.filter((document) => names.includes(document.name));
}

/** What a page shows of a document: its content, its comment highlights, its edit handles, the diagnostics it lists. */
export interface PageState {
  readonly content: string;
  readonly highlights: readonly string[];
  readonly handles: readonly string[];
  readonly diagnostics: readonly string[];
}

/**
 * The content as markup with the attributes of each element in name order, followed by its text node
 * boundaries (the markup of two text nodes side by side is that of one). The whitespace between two
 * blocks of the content root is left out: a patch of a changed block range keeps the blocks and not
 * the line breaks between them, which no reader sees (finding of the first run of these tests, see
 * the notes of CR 614). The hover marks follow the pointer, and a draw.io drawing has a random
 * identifier: neither is content.
 */
const contentOf = (target: Page | Frame): Promise<string> => target.evaluate(() => {
  const copy = document.getElementById("sphinx-myst-preview-content")!.cloneNode(true) as HTMLElement;
  for (const child of Array.from(copy.childNodes)) {
    if (child.nodeType === 3 && (child as Text).data.trim() === "") copy.removeChild(child);
  }
  for (const element of [copy, ...copy.querySelectorAll("*")]) {
    element.removeAttribute("data-sphinx-insert-hover");
    element.removeAttribute("data-sphinx-preview-edit-hover");
    const attributes = [...element.attributes].sort((one, two) => (one.name < two.name ? -1 : 1));
    for (const attribute of attributes) element.removeAttribute(attribute.name);
    for (const attribute of attributes) element.setAttribute(attribute.name, attribute.value);
  }
  const shape: string[] = [];
  const walk = (parent: Node): void => {
    for (const child of Array.from(parent.childNodes)) {
      if (child.nodeType === 3) shape.push(`#${JSON.stringify((child as Text).data)}`);
      else if (child.nodeType === 1) { shape.push(`<${(child as Element).localName}`); walk(child); shape.push(">"); }
      else shape.push("?");
    }
  };
  walk(copy);
  // A draw.io drawing gets a random identifier at each drawing.
  return `${copy.innerHTML}\n<!-- nodes\n${shape.join("\n")}\n-->`.replace(/ge-svg-[\w-]+/gu, "ge-svg-ID");
});

/** Reads the state of a page or of the frame of a Studio. */
export async function stateOf(target: Page | Frame): Promise<PageState> {
  const content = await contentOf(target);
  const rest = await target.evaluate(() => {
    const describe = (element: Element): string =>
      `${element.tagName.toLowerCase()} ${[...element.attributes].filter((attribute) => !attribute.name.endsWith("-hover")).map((attribute) => `${attribute.name}=${attribute.value}`).sort().join(" ")}`;
    return {
      highlights: [...document.querySelectorAll("#sphinx-myst-preview-content mark[data-okf-comment-thread]")]
        .map((mark) => `${describe(mark)}|${mark.textContent}`),
      handles: [...document.querySelectorAll("[data-sphinx-preview-edit-toggle], [data-sphinx-preview-block]")].map(describe),
      diagnostics: [...document.querySelectorAll("[data-sphinx-preview-diagnostics] li")].map((item) => item.textContent ?? ""),
    };
  });
  return { content, ...rest };
}

/** The first difference between two states, or `undefined` when they are the same. */
export function differenceOf(left: PageState, right: PageState): string | undefined {
  if (left.content !== right.content) return `content, ${firstDifference(left.content, right.content)}`;
  for (const key of ["highlights", "handles", "diagnostics"] as const) {
    if (JSON.stringify(left[key]) !== JSON.stringify(right[key])) {
      const index = left[key].findIndex((entry, position) => entry !== right[key][position]);
      return `${key}, entry ${index}: ${JSON.stringify(left[key][index])} <> ${JSON.stringify(right[key][index])} (${left[key].length} against ${right[key].length})`;
    }
  }
  return undefined;
}
