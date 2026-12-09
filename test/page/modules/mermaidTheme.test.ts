import * as assert from "node:assert/strict";
import { test } from "node:test";

import {
  blendNormal,
  browserSvgXml,
  mapTableau,
  mermaidThemeCss,
  recolourSankey,
  recolourTreemapLabels,
  repaintMermaidSvg,
  rewriteDefaultFills,
  type SvgNode,
  type SvgXml,
} from "../../../src/page/modules/mermaidTheme";

const CATEGORIES = ["#000001", "#000002", "#000003", "#000004", "#000005", "#000006", "#000007", "#000008"];
const SANKEY = '<svg id="m" aria-roledescription="sankey" viewBox="0 0 10 10"><g/></svg>';
const TREEMAP = '<svg id="m" aria-roledescription="treemap"><g/></svg>';

/** One element of the stand-in document: the selectors it answers to and its attributes. */
class Element implements SvgNode {
  public constructor(public readonly selectors: string[], public readonly attributes: Record<string, string>) {}
  public getAttribute(name: string): string | null { return this.attributes[name] ?? null; }
  public setAttribute(name: string, value: string): void { this.attributes[name] = value; }
}

/** A stand-in for the XML parser and serializer, with only the three calls the repaint uses. */
function stubXml(elements: Element[], parsed = true): SvgXml & { parses: number; selected: string[] } {
  const stub = {
    parses: 0,
    selected: [] as string[],
    parse() {
      stub.parses += 1;
      if (!parsed) return null;
      return {
        querySelectorAll: (selector: string) => {
          stub.selected.push(selector);
          return elements.filter((element) => element.selectors.includes(selector));
        },
      };
    },
    serialize: () => "serialized",
  };
  return stub;
}

// @tests_req SwRS-MDOKFSTUDIO-DIAG-005#S7
test("a Sankey takes the palette by Tableau10 index, ignoring case, in nodes, gradient stops and links", () => {
  const first = new Element(["rect"], { fill: "#4E79A7" });
  const tenth = new Element(["rect"], { fill: "#bab0ab" });
  const stop = new Element(["stop"], { "stop-color": "#e15759" });
  const link = new Element(["path"], { stroke: "#f28e2c" });
  const xml = stubXml([first, tenth, stop, link]);
  assert.equal(recolourSankey(SANKEY, CATEGORIES, xml), "serialized");
  assert.equal(first.attributes.fill, "#000001");
  assert.equal(tenth.attributes.fill, "#000002", "index 9 folds onto the 8 colours");
  assert.equal(stop.attributes["stop-color"], "#000003");
  assert.equal(link.attributes.stroke, "#000002");
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-005#S7
test("a Sankey keeps a colour that is not Tableau10 (an author's nodeColors) and a gradient reference", () => {
  const own = new Element(["rect"], { fill: "#123456" });
  const gradient = new Element(["path"], { stroke: "url(#gradient-1)" });
  const bare = new Element(["rect"], {});
  recolourSankey(SANKEY, CATEGORIES, stubXml([own, gradient, bare]));
  assert.equal(own.attributes.fill, "#123456");
  assert.equal(gradient.attributes.stroke, "url(#gradient-1)");
  assert.deepEqual(bare.attributes, {}, "no attribute is added");
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-005#S7
test("a Sankey link is no longer multiplied, and its other styles stay", () => {
  const link = new Element(["g.link"], { style: "mix-blend-mode: multiply" });
  const other = new Element(["g.link"], { style: "opacity: 1; mix-blend-mode:multiply" });
  const plain = new Element(["g.link"], {});
  recolourSankey(SANKEY, CATEGORIES, stubXml([link, other, plain]));
  assert.equal(link.attributes.style, "mix-blend-mode: normal");
  assert.equal(other.attributes.style, "opacity: 1; mix-blend-mode: normal");
  assert.equal(plain.attributes.style, undefined);
  assert.equal(blendNormal("mix-blend-mode: multiply"), "mix-blend-mode: normal");
  assert.equal(blendNormal("mix-blend-mode: screen"), "mix-blend-mode: screen");
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-005#S7
test("a diagram that is not a Sankey is returned as it is, and never parsed", () => {
  const xml = stubXml([new Element(["rect"], { fill: "#4e79a7" })]);
  const flowchart = '<svg aria-roledescription="flowchart-v2"><text>aria-roledescription="sankey"</text></svg>';
  assert.equal(recolourSankey(flowchart, CATEGORIES, xml), flowchart);
  assert.equal(recolourSankey("<svg><rect/></svg>", CATEGORIES, xml), "<svg><rect/></svg>");
  assert.equal(xml.parses, 0);
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-005#S6
// @tests_req SwRS-MDOKFSTUDIO-DIAG-005#S7
test("a Sankey or treemap that does not parse as XML is returned as it is", () => {
  const xml = stubXml([], false);
  assert.equal(recolourSankey(SANKEY, CATEGORIES, xml), SANKEY);
  assert.equal(recolourTreemapLabels(TREEMAP, "#111111", xml), TREEMAP);
  assert.equal(xml.parses, 2);
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-005#S7
test("mapTableau maps the ten colours by index, and leaves any other colour", () => {
  assert.equal(mapTableau("#4e79a7", CATEGORIES), "#000001");
  assert.equal(mapTableau(" #BAB0AB ", CATEGORIES), "#000002");
  assert.equal(mapTableau("#e15759", ["#aa0000"]), "#aa0000", "a palette shorter than the index repeats");
  assert.equal(mapTableau("#4e79a8", CATEGORIES), "#4e79a8");
  assert.equal(mapTableau("rgb(78, 121, 167)", CATEGORIES), "rgb(78, 121, 167)", "only the hex form Mermaid writes");
});

const FOREGROUND = "#1f1f1f";

// @tests_req SwRS-MDOKFSTUDIO-DIAG-005#S6
test("rewriteDefaultFills sets Mermaid's default fill and keeps the author's (the three styles of a drawing)", () => {
  assert.equal(
    rewriteDefaultFills("fill:#ffffff; font-size:12px;fill:#00aa00 !important", FOREGROUND),
    `fill: ${FOREGROUND}; font-size:12px;fill:#00aa00 !important`,
    "the raw style: Mermaid's default, then the author's with !important",
  );
  assert.equal(
    rewriteDefaultFills("font-size: 23px; fill: rgb(31, 31, 31);", FOREGROUND),
    `font-size: 23px; fill: ${FOREGROUND};`,
    "the style as Chromium rewrites it: one fill, in rgb()",
  );
  assert.equal(
    rewriteDefaultFills("fill: rgb(0, 170, 0) !important;", FOREGROUND),
    "fill: rgb(0, 170, 0) !important;",
    "the author's colour, rewritten by Chromium",
  );
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-005#S6
test("rewriteDefaultFills rewrites every default fill and leaves the other properties", () => {
  assert.equal(rewriteDefaultFills("fill:white;fill : red ;stroke:blue", FOREGROUND), `fill: ${FOREGROUND};fill: ${FOREGROUND};stroke:blue`);
  assert.equal(rewriteDefaultFills("fill-opacity: 0.3; stroke: red", FOREGROUND), "fill-opacity: 0.3; stroke: red", "fill-opacity is not fill");
  assert.equal(rewriteDefaultFills("fill:#fff;fill:#0a0 ! IMPORTANT", FOREGROUND), `fill: ${FOREGROUND};fill:#0a0 ! IMPORTANT`);
  assert.equal(rewriteDefaultFills("", FOREGROUND), "");
  assert.equal(rewriteDefaultFills("fill:#fff", "rgb($1)"), "fill: rgb($1)", "the colour is written as it is");
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-005#S6
test("a treemap has the default fill of its four label classes rewritten, and no other element", () => {
  const classes = ["treemapLabel", "treemapValue", "treemapSectionLabel", "treemapSectionValue"];
  const labels = classes.map((name) => new Element([`.${name}`], { style: "fill:#ffffff;" }));
  const author = new Element([".treemapLabel"], { style: "fill:#fff;fill:#00aa00 !important" });
  const noStyle = new Element([".treemapValue"], {});
  const section = new Element([".treemapSection", "rect"], { style: "fill:#ffffff;", fill: "#4e79a7" });
  const xml = stubXml([...labels, author, noStyle, section]);
  assert.equal(recolourTreemapLabels(TREEMAP, FOREGROUND, xml), "serialized");
  for (const label of labels) assert.equal(label.attributes.style, `fill: ${FOREGROUND};`);
  assert.equal(author.attributes.style, `fill: ${FOREGROUND};fill:#00aa00 !important`);
  assert.deepEqual(noStyle.attributes, {});
  assert.deepEqual(section.attributes, { style: "fill:#ffffff;", fill: "#4e79a7" });
  assert.deepEqual(xml.selected, classes.map((name) => `.${name}`), "only the four label classes are visited");
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-005#S6
test("a diagram that is not a treemap keeps its labels, and is never parsed", () => {
  const xml = stubXml([new Element([".treemapLabel"], { style: "fill:#fff;" })]);
  assert.equal(recolourTreemapLabels(SANKEY, FOREGROUND, xml), SANKEY);
  assert.equal(xml.parses, 0);
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-005#S6
// @tests_req SwRS-MDOKFSTUDIO-DIAG-005#S7
test("the repaint picks the pass by the type of the diagram and leaves the others", () => {
  const colours = { categories: CATEGORIES, foreground: FOREGROUND };
  const rect = new Element(["rect"], { fill: "#4e79a7" });
  const label = new Element([".treemapLabel"], { style: "fill:#fff;" });
  assert.equal(repaintMermaidSvg(SANKEY, colours, stubXml([rect, label])), "serialized");
  assert.equal(rect.attributes.fill, "#000001");
  assert.equal(label.attributes.style, "fill:#fff;");
  assert.equal(repaintMermaidSvg(TREEMAP, colours, stubXml([rect, label])), "serialized");
  assert.equal(label.attributes.style, `fill: ${FOREGROUND};`);
  const other = stubXml([rect]);
  assert.equal(repaintMermaidSvg("<svg><g/></svg>", colours, other), "<svg><g/></svg>");
  assert.equal(other.parses, 0);
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-005#S6
// @tests_req SwRS-MDOKFSTUDIO-DIAG-005#S7
test("the browser parser and serializer are created at each call, not when the module loads", () => {
  assert.equal(typeof globalThis.DOMParser, "undefined", "this module loaded where there is no DOMParser");
  assert.equal(typeof browserSvgXml.parse, "function");
  assert.throws(() => browserSvgXml.parse("<svg/>"), ReferenceError);
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-005#S6
test("the diagram style sheet sets the two treemap tints and has no !important", () => {
  const css = mermaidThemeCss();
  assert.match(css, /rect\.treemapSection\s*\{\s*fill-opacity:\s*0\.25;\s*\}/u);
  assert.match(css, /rect\.treemapLeaf\s*\{\s*fill-opacity:\s*0\.2;\s*\}/u);
  assert.doesNotMatch(css, /!important/u);
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-005#S8
test("the diagram style sheet draws an edge label whole, in the colour it is given, with a white fallback", () => {
  const css = mermaidThemeCss("#1f1f1f");
  assert.match(css, /\.edgeLabel rect[^{]*\{\s*fill:\s*#1f1f1f;\s*opacity:\s*1;\s*\}/u, "the box covers the line under the text");
  assert.match(css, /\.labelBkg[^{]*\{\s*background-color:\s*#1f1f1f;\s*\}/u);
  assert.match(css, /\.edgeLabel p[^{]*\{\s*background-color:\s*#1f1f1f;\s*\}/u);
  assert.doesNotMatch(css, /!important/u);
  assert.match(mermaidThemeCss(), /fill:\s*#ffffff/u, "a light page when none is given");
  assert.doesNotMatch(css, /#ffffff/u, "the colour given is the only one");
});
