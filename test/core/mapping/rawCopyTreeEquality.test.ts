/**
 * The tree reads a selection edge by walking around the point (CR-663): at every boundary point of a
 * rendered page it gives the edge the reading that numbers the whole content first gives
 * (`rawCopyNumbered.ts`).
 */
import * as assert from "node:assert/strict";
import { test } from "node:test";

import { RawCopyTree, type RawCopyPoint, type RawCopyTreeAdapter } from "../../../src/core/mapping/rawCopyTree";
import { isPageChrome } from "../../../src/page/features/rawCopy";
import { attribute, findElement, hasClass, parseHtml, type HtmlElement, type HtmlNode } from "../render/dom";
import { previewHtml } from "./rawCopyFrames";
import { NumberedRawCopyTree } from "./rawCopyNumbered";

const isElement = (node: HtmlNode): node is HtmlElement => "tagName" in node && "attrs" in node;
const childrenOf = (node: HtmlNode): HtmlNode[] => ("childNodes" in node ? node.childNodes : []);

const adapter: RawCopyTreeAdapter<HtmlNode> = {
  isText: (node) => node.nodeName === "#text",
  data: (node) => ("value" in node ? node.value : ""),
  tagName: (node) => (isElement(node) ? node.tagName : ""),
  hasClass: (node, name) => isElement(node) && hasClass(node, name),
  attributeNames: (node) => (isElement(node) ? node.attrs.map((entry) => entry.name) : []),
  attribute: (node, name) => (isElement(node) ? attribute(node, name) ?? null : null),
  parent: (node) => ("parentNode" in node ? node.parentNode ?? undefined : undefined),
  children: childrenOf,
};

/** Every node of a tree, in document order. */
const nodesOf = (node: HtmlNode): HtmlNode[] => [node, ...childrenOf(node).flatMap(nodesOf)];

/** Every boundary point a selection can have on a node (in a long text, its ends and its middle). */
function pointsOf(node: HtmlNode): Array<RawCopyPoint<HtmlNode>> {
  if (adapter.isText(node)) {
    const { length } = adapter.data(node);
    return [...new Set([0, 1, length >> 1, Math.max(0, length - 1), length])].map((offset) => ({ node, offset }));
  }
  return Array.from({ length: childrenOf(node).length + 1 }, (_, offset) => ({ node, offset }));
}

/** Compares the two readings at every point of the content (the callers give no other); returns the edges. */
async function compare(source: string, decorate: (html: string) => string = (html) => html) {
  const root = parseHtml(decorate(await previewHtml(source))) as HtmlNode;
  const main = findElement(root as never, (element) => attribute(element, "id") === "sphinx-myst-preview-content")! as HtmlNode;
  const tree = new RawCopyTree(adapter, main, isPageChrome);
  const numbered = new NumberedRawCopyTree(adapter, main, isPageChrome);
  const edges: Array<ReturnType<typeof tree.edge>> = [];
  for (const node of nodesOf(main)) {
    for (const point of pointsOf(node)) {
      for (const side of ["start", "end"] as const) {
        const edge = tree.edge(point, side);
        const where = `${side} at offset ${point.offset} of ${node.nodeName} ${adapter.isText(node) ? JSON.stringify(adapter.data(node)) : ""}`;
        assert.deepStrictEqual(edge, numbered.edge(point, side), where);
        edges.push(edge);
      }
    }
  }
  // The comparison is of edges that say something.
  assert.ok(edges.some((edge) => edge.frames.length > 0 && edge.text !== ""), "some edge reads a text");
  return { edges, main };
}

const PAGES: Record<string, string> = {
  paragraphs: "# Title\n\nalpha *beta* gamma **delta [link](https://example.org)** end\n\nsecond paragraph\nover two lines\n\n% a comment line\n\nlast words\n",
  lists: "- one\n- two *three*\n  - nested item\n\n  a second paragraph of the item\n- [ ] task\n\n1. first\n2. second\n\nTerm\n: Definition\n",
  tables: "| head a | head b |\n| --- | --- |\n| cell `one` | cell two |\n| | empty before |\n\nafter the table\n",
  admonitions: ":::{note} A written title\nbody of the note\n:::\n\n:::{warning}\n- item in a warning\n:::\n\n:::{dropdown} Open me\nhidden text\n:::\n\n> [!TIP]\n> a tip\n",
  "inline code and math": "before `code` between $x^2$ after\n\n$x$ starts a line and `ends`\n\n$$\ny = x\n$$\n\n{abbr}`HTML (HyperText)` and ![image](missing.png) text\n\n```python\nvalue = 1\n```\n",
  "footnote back link": "A claim[^note] and another[^other].\n\n[^note]: The first note.\n[^other]: The second note, `code` at its end `x`\n",
  "first and last constructs": "`code first` then words\n\nmiddle\n\nwords then $last$\n",
  "nothing but a diagram and a rule": "text\n\n---\n\n```{mermaid}\ngraph TD; A-->B\n```\n",
};

for (const [name, source] of Object.entries(PAGES)) {
  // @tests_req SwRS-MDOKFSTUDIO-EDIT-059#S1
  // @tests_req SwRS-MDOKFSTUDIO-REVIEW-014#S2
  test(`every point of a page reads as with the whole page numbered: ${name}`, async () => {
    const { edges } = await compare(source);
    assert.ok(edges.some((edge) => edge.extreme === true), "some edge is at an end of the document");
  });
}

const CHROME = [
  "<button>copy</button>",
  "<span class=\"okf-fold-toggle\">fold</span>",
  "<div data-okf-comment-popover=\"t\"><p>popover words</p></div>",
  "<span data-okf-comment-badge=\"t\">badge</span>",
  "<div class=\"sphinx-preview-insert-point\">  </div>",
  "<span class=\"katex-mathml\">mathml</span>",
];

/** Chrome at both ends of the content, between its blocks, and at both ends of every paragraph, item and cell. */
const besideChrome = (html: string): string => {
  let at = 0;
  const next = (): string => CHROME[at++ % CHROME.length]!;
  return html
    .replace(/<main[^>]*>/u, (open) => `${open}${next()}${next()}`)
    .replace(/<\/main>/u, () => `<div data-okf-comment-orphans="1"><p data-line="1" data-sphinx-source-line="1">orphan</p></div>${next()}</main>`)
    .replace(/<(p|li|td)( [^>]*)?>/gu, (open) => `${next()}${open}${next()}`)
    .replace(/<\/(p|li|td)>/gu, (close) => `${next()}${close}${next()}`);
};

// @tests_req SwRS-MDOKFSTUDIO-EDIT-059#S1
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-014#S2
test("every point of a page reads as with the whole page numbered: beside chrome", async () => {
  await compare(Object.values(PAGES).slice(0, 4).join("\n"), besideChrome);
});

// @tests_req SwRS-MDOKFSTUDIO-EDIT-059#S1
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-014#S4
test("every point of a page reads as with the whole page numbered: elements outside any mapped block", async () => {
  // Unmapped elements and blanks before, between and after the mapped blocks: whether a mapped block
  // lies beyond a point decides between "the document's own side" and nothing.
  await compare("one\n\ntwo\n", (html) => html
    .replace(/<main[^>]*>/u, (open) => `${open}<div> </div><div><span></span>loose</div>`)
    .replace(/<\/p>/u, "</p><div>between<img></div>")
    .replace(/<\/main>/u, "<div>tail</div><div> <!--c--> </div></main>"));
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-014#S3
test("a triple click and a select all read as with the whole page numbered", async () => {
  const { main } = await compare("first block\n\nsecond block\n\nthird block\n");
  const tree = new RawCopyTree(adapter, main, isPageChrome);
  const blocks = childrenOf(main).filter(isElement);
  // A triple click ends at the start of the next block: no text of that block is selected.
  assert.equal(tree.edge({ node: blocks[2]!, offset: 0 }, "end").text, "second block");
  // The content itself, from its first to its last point, is the document's own sides.
  assert.equal(tree.edge({ node: main, offset: 0 }, "start").clamp, "start");
  assert.equal(tree.edge({ node: main, offset: childrenOf(main).length }, "end").clamp, "end");
});
