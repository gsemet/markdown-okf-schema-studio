import * as assert from "node:assert/strict";
import { test } from "node:test";

import {
  hashKey,
  installContentMorph,
  morphKey,
  planKeyedMorph,
  positionSignature,
} from "../../../src/page/modules/contentMorph";

// @tests_req SwRS-MDOKFSTUDIO-WORK-015#S7
test("PERF-05: unchanged blocks are kept in place, changed and new ones come from the patch", () => {
  assert.deepEqual(planKeyedMorph(["<p>a</p>", "<p>b</p>", "<p>c</p>"], ["<p>a</p>", "<p>B</p>", "<p>c</p>"]), [0, -1, 2]);
  assert.deepEqual(planKeyedMorph(["<p>a</p>"], ["<h1>t</h1>", "<p>a</p>"]), [-1, 0], "an insertion before shifts nothing else");
  assert.deepEqual(planKeyedMorph(["<p>a</p>", "<p>b</p>"], ["<p>b</p>"]), [1], "a removed block is dropped");
});

test("PERF-05: equal blocks pair in document order and each kept node is used once", () => {
  assert.deepEqual(planKeyedMorph(["<hr>", "<p>x</p>", "<hr>"], ["<hr>", "<hr>", "<hr>"]), [0, 2, -1]);
});

test("PERF-05: nodes without a recorded key (text, nodes the page added) are never kept", () => {
  assert.deepEqual(planKeyedMorph([undefined, "<p>a</p>"], [undefined, "<p>a</p>"]), [-1, 1]);
});

test("PERF-05: the first page and a patch give a block with a link the same key", () => {
  // VS Code's webview loader gives every link without a title its href as title when it loads the
  // first page; a content patch does not go through the loader. The keys must still match, or the
  // block (a drawn Mermaid diagram with a captioned link) is rebuilt once on the first patch.
  const fromPatch = '<figure class="myst-mermaid-figure"><div class="myst-mermaid-diagram">graph TD</div>'
    + '<figcaption>See <a class="reference internal" href="#flow">the flow</a>.</figcaption></figure>';
  const loadedByVsCode = fromPatch.replace('href="#flow">', 'href="#flow" title="#flow">');
  assert.equal(morphKey(loadedByVsCode), morphKey(fromPatch));
  assert.deepEqual(planKeyedMorph([morphKey(loadedByVsCode)], [morphKey(fromPatch)]), [0]);
});

test("PERF-05: a link title the host wrote itself stays part of the key", () => {
  const titled = '<p><a href="other.md" title="Other note">x</a></p>';
  assert.equal(morphKey(titled), titled);
  assert.notEqual(morphKey(titled), morphKey('<p><a href="other.md" title="Renamed note">x</a></p>'));
  assert.equal(morphKey('<p><abbr title="t">t</abbr></p>'), '<p><abbr title="t">t</abbr></p>', "only links are touched");
  assert.equal(morphKey('<p><a data-title="x" href="x">x</a></p>'), '<p><a data-title="x" href="x">x</a></p>');
  assert.equal(morphKey('<p><a href="a" title="a">1</a><a title="b" href="b">2</a></p>'), '<p><a href="a">1</a><a href="b">2</a></p>');
});

// A minimal DOM for the top-level blocks of a content patch: enough for the morph, which parses
// the incoming HTML in a template, reads `outerHTML` and writes attributes.
class FakeNode {
  readonly nodeType = 1;
  readonly children: FakeNode[] = [];
  className = "";
  constructor(readonly tag: string, readonly attributes: Map<string, string>, readonly inner: string) {}
  getAttribute(name: string): string | null { return this.attributes.get(name) ?? null; }
  setAttribute(name: string, value: string): void { this.attributes.set(name, value); this.writes += 1; }
  removeAttribute(name: string): void { this.attributes.delete(name); this.writes += 1; }
  writes = 0;
  get outerHTML(): string {
    const attributes = Array.from(this.attributes, ([name, value]) => ` ${name}="${value}"`).join("");
    return `<${this.tag}${attributes}>${this.inner}</${this.tag}>`;
  }
}

function parseBlocks(html: string): FakeNode[] {
  return Array.from(html.matchAll(/<(\w+)((?: [\w-]+="[^"]*")*)>([^<]*)<\/\1>/gu), (match) => {
    const attributes = new Map<string, string>();
    for (const attribute of (match[2] ?? "").matchAll(/ ([\w-]+)="([^"]*)"/gu)) attributes.set(attribute[1]!, attribute[2]!);
    const node = new FakeNode(match[1]!, attributes, match[3] ?? "");
    node.className = attributes.get("class") ?? "";
    return node;
  });
}

function fakeDocument(): Document {
  return {
    createElement: () => {
      const template: { content: { childNodes: FakeNode[] }; innerHTML: string } = {
        content: { childNodes: [] },
        set innerHTML(html: string) { template.content.childNodes = parseBlocks(html); },
        get innerHTML() { return ""; },
      };
      return template;
    },
  } as unknown as Document;
}

class FakeContainer {
  childNodes: FakeNode[] = [];
  get children(): FakeNode[] { return this.childNodes; }
  innerHTML = "";
  replaceChildren(...nodes: FakeNode[]): void { this.childNodes = nodes; }
  /** Every node that left or entered the container, as a browser would restyle it. */
  readonly moved: FakeNode[] = [];
  removeChild(node: FakeNode): void {
    this.childNodes = this.childNodes.filter((child) => child !== node);
    this.moved.push(node);
  }
  insertBefore(node: FakeNode, reference: FakeNode | null): void {
    const rest = this.childNodes.filter((child) => child !== node);
    rest.splice(reference ? rest.indexOf(reference) : rest.length, 0, node);
    this.childNodes = rest;
    this.moved.push(node);
  }
  set(html: string): void { this.childNodes = parseBlocks(html); }
}

const block = (line: number, end: number, id: number, text: string): string =>
  `<p data-line="${line}" data-sphinx-source-line="${line}" data-sphinx-source-end-line="${end}" `
  + `data-sphinx-preview-block="source-block-${id}">${text}</p>`;

// @tests_req SwRS-MDOKFSTUDIO-WORK-015#S7
test("P-07: the key leaves out the source-position attributes and a hash replaces the HTML", () => {
  assert.equal(morphKey(block(3, 4, 2, "x")), "<p>x</p>");
  assert.equal(morphKey(block(10, 11, 7, "x")), morphKey(block(3, 4, 2, "x")));
  assert.notEqual(morphKey(block(3, 4, 2, "x")), morphKey(block(3, 4, 2, "y")));
  assert.equal(morphKey('<p data-line-count="3">x</p>'), '<p data-line-count="3">x</p>', "other data attributes stay");
  assert.equal(positionSignature(block(3, 4, 2, "x")).includes('data-sphinx-source-line="3"'), true);
  assert.equal(hashKey("<p>x</p>"), hashKey("<p>x</p>"));
  assert.notEqual(hashKey("<p>x</p>"), hashKey("<p>y</p>"));
  assert.ok(hashKey(block(1, 1, 1, "x".repeat(10_000))).length < 30, "the key does not grow with the block");
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-015#S9
test("P-07: a line inserted above keeps every block below it and moves its line attributes in place", () => {
  const blocks = 200;
  const before = Array.from({ length: blocks }, (_, index) => block(index * 2 + 1, index * 2 + 1, index + 1, `block ${index}`)).join("");
  const container = new FakeContainer();
  container.set(before);
  const morph = installContentMorph(fakeDocument(), planKeyedMorph, morphKey);
  morph.record(container as unknown as Element);
  const original = [...container.childNodes];
  // A new paragraph (and its blank line) at the top: every block below moves down by two lines.
  const after = block(1, 1, 1, "new") + Array.from({ length: blocks }, (_, index) =>
    block(index * 2 + 3, index * 2 + 3, index + 2, `block ${index}`)).join("");
  const result = morph.replace(container as unknown as Element, after);
  assert.equal(result.kept, blocks, "all blocks below the inserted line are kept");
  assert.equal(result.inserted, 1, "only the new block comes from the patch");
  assert.equal(container.childNodes.length, blocks + 1);
  original.forEach((node, index) => {
    assert.equal(container.childNodes[index + 1], node, `block ${index} is the same node`);
    assert.equal(node.getAttribute("data-sphinx-source-line"), String(index * 2 + 3));
    assert.equal(node.getAttribute("data-sphinx-source-end-line"), String(index * 2 + 3));
    assert.equal(node.getAttribute("data-line"), String(index * 2 + 3));
    assert.equal(node.getAttribute("data-sphinx-preview-block"), `source-block-${index + 2}`);
  });
  // The patch is recorded: the same content again changes nothing, not even an attribute.
  const writes = original.reduce((sum, node) => sum + node.writes, 0);
  const again = morph.replace(container as unknown as Element, after);
  assert.equal(again.kept, blocks + 1);
  assert.equal(original.reduce((sum, node) => sum + node.writes, 0), writes, "unchanged positions are not rewritten");
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-015#S7
// @tests_req SwRS-MDOKFSTUDIO-WORK-015#S9
test("P-07: the insertion bars of kept blocks stay with them and bars of dropped blocks go", () => {
  const container = new FakeContainer();
  container.set(block(1, 1, 1, "a") + block(3, 3, 2, "b"));
  const morph = installContentMorph(fakeDocument(), planKeyedMorph, morphKey);
  morph.record(container as unknown as Element);
  const [a, b] = container.childNodes as [FakeNode, FakeNode];
  const barA = new FakeNode("div", new Map(), "");
  barA.className = "sphinx-preview-insert-point";
  const barB = new FakeNode("div", new Map(), "");
  barB.className = "sphinx-preview-insert-point";
  container.childNodes = [a, barA, b, barB];
  morph.replace(container as unknown as Element, block(1, 1, 1, "a") + block(3, 3, 2, "B changed"));
  assert.equal(container.childNodes[0], a);
  assert.equal(container.childNodes[1], barA, "the bar after a kept block stays");
  assert.notEqual(container.childNodes[2], b);
  assert.equal(container.childNodes.includes(barB), false, "the bar after a replaced block goes");
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-015#S10
test("a block the page rewrote is rebuilt by the next patch, even when its host HTML is unchanged", () => {
  const container = new FakeContainer();
  container.set(block(1, 1, 1, "a") + block(3, 3, 2, "b"));
  const morph = installContentMorph(fakeDocument(), planKeyedMorph, morphKey);
  morph.record(container as unknown as Element);
  const [a, b] = container.childNodes as [FakeNode, FakeNode];
  // The page wrote into a node inside `a` (a table cell left with Tab): it forgets a's key.
  const inner = Object.assign(new FakeNode("span", new Map(), "typed"), { parentNode: a });
  morph.invalidate(inner as unknown as Node);
  const result = morph.replace(container as unknown as Element, block(1, 1, 1, "a") + block(3, 3, 2, "b"));
  assert.equal(result.kept, 1, "only the block the page left alone is kept");
  assert.equal(result.inserted, 1);
  assert.notEqual(container.childNodes[0], a, "the rewritten block is replaced by the host's HTML");
  assert.equal(container.childNodes[1], b);
  // The replacement is recorded again: the same HTML once more keeps both.
  assert.equal(morph.replace(container as unknown as Element, block(1, 1, 1, "a") + block(3, 3, 2, "b")).kept, 2);
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-015#S8
// @tests_req SwRS-MDOKFSTUDIO-WORK-015#S10
test("invalidating a node outside the recorded blocks changes nothing", () => {
  const container = new FakeContainer();
  container.set(block(1, 1, 1, "a"));
  const morph = installContentMorph(fakeDocument(), planKeyedMorph, morphKey);
  morph.record(container as unknown as Element);
  morph.invalidate(new FakeNode("span", new Map(), "loose") as unknown as Node);
  assert.equal(morph.replace(container as unknown as Element, block(1, 1, 1, "a")).kept, 1);
});

/** A block with elements inside: `outerHTML` holds the whole tree, as a browser's does. */
class FakeTree extends FakeNode {
  constructor(tag: string, attributes: Record<string, string>, inside: FakeTree[] = [], readonly text = "") {
    super(tag, new Map(Object.entries(attributes)), "");
    this.children.push(...inside);
  }
  override get outerHTML(): string {
    const attributes = Array.from(this.attributes, ([name, value]) => ` ${name}="${value}"`).join("");
    const inside = this.children.map((child) => child.outerHTML).join("");
    return `<${this.tag}${attributes}>${this.text}${inside}</${this.tag}>`;
  }
}

/** A morph whose template hands out the trees of the next patch. */
function treeMorph(first: FakeTree[]) {
  let next: FakeTree[] = [];
  const document = {
    createElement: () => ({ content: { get childNodes() { return next; } }, set innerHTML(_html: string) { /* prepared */ } }),
  } as unknown as Document;
  const container = new FakeContainer();
  container.childNodes = first;
  const morph = installContentMorph(document, planKeyedMorph, morphKey);
  morph.record(container as unknown as Element);
  const patch = (blocks: FakeTree[]) => {
    next = blocks;
    return morph.replace(container as unknown as Element, "");
  };
  return { container, patch };
}

/** A table block as the renderer writes it, its first line at `line`. */
const tableBlock = (line: number): FakeTree => new FakeTree("table", { "data-line": `${line}`, "data-end-line": `${line + 3}` }, [
  new FakeTree("tr", { "data-okf-marker-line": `${line}` }, [new FakeTree("td", {}, [], "head")]),
  new FakeTree("tr", { "data-okf-marker-line": `${line + 2}` }, [
    new FakeTree("td", {}, [
      new FakeTree("input", { "data-myst-checkbox-line": `${line + 2}` }),
      new FakeTree("input", { "data-myst-radio-line": `${line + 2}` }),
    ]),
  ]),
]);
const lineValues = (node: FakeNode): string[] => [
  ...Array.from(node.attributes).filter(([name]) => /-line$/u.test(name)).map(([name, value]) => `${name}=${value}`),
  ...node.children.flatMap(lineValues),
];

// @tests_req SwRS-MDOKFSTUDIO-WORK-015#S9
test("a moved block keeps its node and gets every line number, past the elements the page added in it", () => {
  const old = tableBlock(3);
  const { container, patch } = treeMorph([old]);
  // The page decorated the block: a handle before the first row, a button inside a cell.
  old.children.unshift(new FakeTree("div", { class: "handle" }));
  old.children[2]!.children[0]!.children.unshift(new FakeTree("button", {}));
  const result = patch([tableBlock(9)]);
  assert.deepEqual([result.kept, result.inserted], [1, 0]);
  assert.equal(container.childNodes[0], old);
  assert.deepEqual(lineValues(old), lineValues(tableBlock(9)), "no line number is left behind");
  assert.deepEqual(container.moved, [], "a node that keeps its place is not taken out of the page");
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-015#S10
test("a moved block whose line numbers are no longer where the host wrote them is rebuilt", () => {
  const drops: Array<[string, (block: FakeTree) => void]> = [
    ["the page removed an element with a line", (block) => { block.children.pop(); }],
    ["the page copied an element with its line", (block) => { block.children.push(block.children[0] as FakeTree); }],
    ["the page rewrote a line", (block) => { block.children[0]!.setAttribute("data-okf-marker-line", "40"); }],
  ];
  for (const [what, change] of drops) {
    const old = tableBlock(3);
    const { container, patch } = treeMorph([old]);
    change(old);
    const fresh = tableBlock(9);
    const result = patch([fresh]);
    assert.deepEqual([result.kept, result.inserted], [0, 1], what);
    assert.deepEqual(container.childNodes, [fresh], what);
    // The new node is recorded: the next patch keeps it.
    assert.equal(patch([tableBlock(9)]).kept, 1, what);
  }
});

test("text that reads like a line attribute stays part of the key", () => {
  const quoted = (line: number): string => `<p data-line="1"><code>&lt;p data-line="${line}"&gt;</code> says data-line="${line}"</p>`;
  assert.notEqual(morphKey(quoted(3)), morphKey(quoted(4)));
  assert.equal(morphKey('<p title="a > b" data-line="3">x</p>'), '<p title="a > b">x</p>');
  assert.equal(positionSignature(quoted(3)), ' data-line="1"');
});

test("applyDelta splices only changed middle elements, shifts suffix positions, and refuses invalidated blocks", () => {
  class LinkedNode extends FakeNode {
    parentNode: LinkedContainer | null = null;
    get nextSibling(): LinkedNode | null {
      if (!this.parentNode) return null;
      const idx = this.parentNode.childNodes.indexOf(this);
      return idx >= 0 && idx + 1 < this.parentNode.childNodes.length ? this.parentNode.childNodes[idx + 1]! : null;
    }
  }
  class LinkedContainer {
    childNodes: LinkedNode[] = [];
    get children(): LinkedNode[] { return this.childNodes; }
    removeChild(node: LinkedNode): void {
      const idx = this.childNodes.indexOf(node);
      if (idx >= 0) this.childNodes.splice(idx, 1);
      node.parentNode = null;
    }
    insertBefore(fragment: { childNodes: LinkedNode[] } | LinkedNode, ref: LinkedNode | null): void {
      const incoming = "childNodes" in fragment ? [...fragment.childNodes] : [fragment];
      const at = ref ? this.childNodes.indexOf(ref) : this.childNodes.length;
      incoming.forEach((node) => { node.parentNode = this; });
      this.childNodes.splice(at < 0 ? this.childNodes.length : at, 0, ...incoming);
    }
    replaceChildren(): void {}
  }
  const makeNode = (tag: string, attrs: Record<string, string>, inner: string): LinkedNode =>
    new LinkedNode(tag, new Map(Object.entries(attrs)), inner);
  const parseLinked = (html: string): LinkedNode[] =>
    parseBlocks(html).map((node) => new LinkedNode(node.tag, new Map(node.attributes), node.inner));
  const doc = {
    createElement: () => {
      const tpl = {
        content: {
          childNodes: [] as LinkedNode[],
          get children() { return this.childNodes; },
        },
        set innerHTML(html: string) { tpl.content.childNodes = parseLinked(html); },
        get innerHTML() { return ""; },
      };
      return tpl;
    },
  } as unknown as Document;

  const container = new LinkedContainer();
  const n0 = makeNode("p", { "data-line": "1", "data-sphinx-source-line": "1", "data-sphinx-preview-block": "source-block-1" }, "prefix");
  const n1 = makeNode("p", { "data-line": "3", "data-sphinx-source-line": "3", "data-sphinx-preview-block": "source-block-2" }, "middle-old");
  const n2 = makeNode("p", { "data-line": "5", "data-sphinx-source-line": "5", "data-sphinx-preview-block": "source-block-3" }, "suffix");
  const blank = makeNode("div", { hidden: "", "data-okf-blank-runs": "2-2" }, "");
  container.insertBefore({ childNodes: [n0, n1, n2, blank] }, null);

  const morph = installContentMorph(doc, planKeyedMorph, morphKey);
  morph.record(container as unknown as Element);

  const outcome = morph.applyDelta(container as unknown as Element, {
    previousElements: 3,
    prefixElements: 1,
    suffixElements: 1,
    replaceHtml: '<p data-line="3" data-sphinx-source-line="3" data-sphinx-preview-block="source-block-2">middle-a</p>'
      + '<p data-line="5" data-sphinx-source-line="5" data-sphinx-preview-block="source-block-3">middle-b</p>',
    suffixLineDelta: 2,
    suffixBlockDelta: 1,
    blankRuns: "2-2 4-4",
  });
  assert.equal(outcome.ok, true);
  if (outcome.ok) {
    assert.equal(outcome.kept, 2);
    assert.equal(outcome.inserted, 2);
  }
  assert.equal(container.childNodes[0], n0, "prefix node stayed untouched");
  assert.equal(container.childNodes[3], n2, "suffix node stayed untouched");
  assert.equal(n2.getAttribute("data-line"), "7");
  assert.equal(n2.getAttribute("data-sphinx-source-line"), "7");
  assert.equal(n2.getAttribute("data-sphinx-preview-block"), "source-block-4");
  assert.equal(blank.getAttribute("data-okf-blank-runs"), "2-2 4-4");

  // Invalidating a kept block makes applyDelta refuse so the caller falls back cleanly.
  morph.invalidate(n0 as unknown as Node);
  const refused = morph.applyDelta(container as unknown as Element, {
    previousElements: 4,
    prefixElements: 1,
    suffixElements: 1,
    replaceHtml: '<p data-line="3">x</p>',
    suffixLineDelta: 0,
    suffixBlockDelta: 0,
  });
  assert.equal(refused.ok, false);
});

// @tests_req SwRS-MDOKFSTUDIO-WORK-015#S11
test("applyDelta keeps the unchanged elements of the changed chunk and rebuilds only the changed one", () => {
  class LinkedNode extends FakeNode {
    parentNode: LinkedContainer | null = null;
    get nextSibling(): LinkedNode | null {
      const siblings = this.parentNode?.childNodes ?? [];
      return siblings[siblings.indexOf(this) + 1] ?? null;
    }
  }
  class LinkedContainer {
    childNodes: LinkedNode[] = [];
    readonly touched: LinkedNode[] = [];
    get children(): LinkedNode[] { return this.childNodes; }
    removeChild(node: LinkedNode): void {
      this.childNodes.splice(this.childNodes.indexOf(node), 1);
      node.parentNode = null;
      this.touched.push(node);
    }
    insertBefore(inserted: LinkedNode | { childNodes: LinkedNode[] }, ref: LinkedNode | null): void {
      const nodes = "childNodes" in inserted ? [...inserted.childNodes] : [inserted];
      for (const node of nodes) {
        const from = this.childNodes.indexOf(node);
        if (from >= 0) this.childNodes.splice(from, 1);
      }
      const at = ref ? this.childNodes.indexOf(ref) : this.childNodes.length;
      nodes.forEach((node) => { node.parentNode = this; this.touched.push(node); });
      this.childNodes.splice(at < 0 ? this.childNodes.length : at, 0, ...nodes);
    }
  }
  const linked = (html: string): LinkedNode[] =>
    parseBlocks(html).map((node) => new LinkedNode(node.tag, new Map(node.attributes), node.inner));
  const doc = {
    createElement: () => {
      const tpl = {
        content: { childNodes: [] as LinkedNode[], get children() { return this.childNodes; } },
        set innerHTML(html: string) { tpl.content.childNodes = linked(html); },
        get innerHTML() { return ""; },
      };
      return tpl;
    },
  } as unknown as Document;
  const container = new LinkedContainer();
  const initial = linked([block(1, 1, 1, "prefix"), block(3, 3, 2, "one"), block(5, 5, 3, "two"), block(7, 7, 4, "three"), block(9, 9, 5, "suffix")].join(""));
  initial.forEach((node) => container.insertBefore(node, null));
  container.touched.length = 0;
  const [prefix, one, two, three, suffix] = initial as [LinkedNode, LinkedNode, LinkedNode, LinkedNode, LinkedNode];
  const morph = installContentMorph(doc, planKeyedMorph, morphKey);
  morph.record(container as unknown as Element);

  // "two" changes and grows by a line: "three" moves down by one line, "one" does not move.
  const outcome = morph.applyDelta(container as unknown as Element, {
    previousElements: 5,
    prefixElements: 1,
    suffixElements: 1,
    replaceHtml: block(3, 3, 2, "one") + block(5, 6, 3, "two edited") + block(8, 8, 4, "three"),
    suffixLineDelta: 1,
    suffixBlockDelta: 0,
  });
  assert.equal(outcome.ok, true);
  assert.deepEqual(container.childNodes.map((node) => node.inner), ["prefix", "one", "two edited", "three", "suffix"]);
  assert.equal(container.childNodes[1], one, "an unchanged element keeps its node");
  assert.equal(container.childNodes[3], three, "an unchanged element that moved keeps its node");
  assert.equal(three.getAttribute("data-line"), "8", "and gets its new line");
  assert.equal(container.childNodes[0], prefix);
  assert.equal(container.childNodes[4], suffix);
  assert.notEqual(container.childNodes[2], two);
  assert.deepEqual(new Set(container.touched), new Set([two, container.childNodes[2]!]), "only the changed element leaves and the new one enters");
  if (outcome.ok) {
    assert.equal(outcome.inserted, 1);
    assert.equal(outcome.freshElements.length, 1);
    assert.equal(outcome.kept, 4);
  }
  // A second delta works from the elements the first one left.
  const again = morph.applyDelta(container as unknown as Element, {
    previousElements: 5,
    prefixElements: 1,
    suffixElements: 1,
    replaceHtml: block(3, 3, 2, "one") + block(5, 6, 3, "two edited") + block(8, 8, 4, "three"),
    suffixLineDelta: 0,
    suffixBlockDelta: 0,
  });
  assert.equal(again.ok, true);
  assert.equal(container.childNodes[1], one);

  // An edit-mode insertion bar after a kept middle block stays after it and the block is not touched.
  const keptMiddle = container.childNodes[2]!;
  const bar = new LinkedNode("div", new Map(), "");
  bar.className = "sphinx-preview-insert-point";
  container.insertBefore(bar, container.childNodes[3]!);
  container.touched.length = 0;
  const withBar = morph.applyDelta(container as unknown as Element, {
    previousElements: 5,
    prefixElements: 1,
    suffixElements: 1,
    replaceHtml: block(3, 3, 2, "one changed") + block(5, 6, 3, "two edited") + block(8, 8, 4, "three"),
    suffixLineDelta: 0,
    suffixBlockDelta: 0,
  });
  assert.equal(withBar.ok, true);
  assert.equal(container.childNodes[2], keptMiddle, "the kept block keeps its node");
  assert.equal(container.childNodes[3], bar, "the bar stays right after its block");
  assert.equal(container.touched.includes(keptMiddle), false, "the kept block is not touched");
  assert.deepEqual(container.childNodes.map((node) => node.inner), ["prefix", "one changed", "two edited", "", "three", "suffix"]);
});
