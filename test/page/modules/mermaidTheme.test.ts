import * as assert from "node:assert/strict";
import { test } from "node:test";

import {
  blendNormal,
  browserSvgXml,
  mapTableau,
  recolourSankey,
  repaintMermaidSvg,
  treemapThemeVariables,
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

// @tests_req SwRS-MDOKFSTUDIO-DIAG-002#S7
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

// @tests_req SwRS-MDOKFSTUDIO-DIAG-002#S7
test("a Sankey keeps a colour that is not Tableau10 (an author's nodeColors) and a gradient reference", () => {
  const own = new Element(["rect"], { fill: "#123456" });
  const gradient = new Element(["path"], { stroke: "url(#gradient-1)" });
  const bare = new Element(["rect"], {});
  recolourSankey(SANKEY, CATEGORIES, stubXml([own, gradient, bare]));
  assert.equal(own.attributes.fill, "#123456");
  assert.equal(gradient.attributes.stroke, "url(#gradient-1)");
  assert.deepEqual(bare.attributes, {}, "no attribute is added");
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-002#S7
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

// @tests_req SwRS-MDOKFSTUDIO-DIAG-002#S7
test("a diagram that is not a Sankey is returned as it is, and never parsed", () => {
  const xml = stubXml([new Element(["rect"], { fill: "#4e79a7" })]);
  const flowchart = '<svg aria-roledescription="flowchart-v2"><text>aria-roledescription="sankey"</text></svg>';
  assert.equal(recolourSankey(flowchart, CATEGORIES, xml), flowchart);
  assert.equal(recolourSankey("<svg><rect/></svg>", CATEGORIES, xml), "<svg><rect/></svg>");
  assert.equal(xml.parses, 0);
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-002#S7
test("a Sankey that does not parse as XML is returned as it is", () => {
  const xml = stubXml([], false);
  assert.equal(recolourSankey(SANKEY, CATEGORIES, xml), SANKEY);
  assert.equal(xml.parses, 1);
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-002#S7
test("mapTableau maps the ten colours by index, and leaves any other colour", () => {
  assert.equal(mapTableau("#4e79a7", CATEGORIES), "#000001");
  assert.equal(mapTableau(" #BAB0AB ", CATEGORIES), "#000002");
  assert.equal(mapTableau("#e15759", ["#aa0000"]), "#aa0000", "a palette shorter than the index repeats");
  assert.equal(mapTableau("#4e79a8", CATEGORIES), "#4e79a8");
  assert.equal(mapTableau("rgb(78, 121, 167)", CATEGORIES), "rgb(78, 121, 167)", "only the hex form Mermaid writes");
});

const FOREGROUND = "#1f1f1f";

// @tests_req SwRS-MDOKFSTUDIO-DIAG-002#S6
test("a treemap gets tints of 0.25 and 0.2 and every label colour in the foreground, and nothing else", () => {
  const variables = treemapThemeVariables(FOREGROUND);
  const scales = Array.from({ length: 12 }, (_, index) => [`cScaleLabel${index}`, `cScaleLeafLabel${index}`]).flat();
  assert.deepEqual(variables, {
    treemapSectionFillOpacity: 0.25,
    treemapLeafFillOpacity: 0.2,
    treemapLeafLabelColor: FOREGROUND,
    ...Object.fromEntries(scales.map((name) => [name, FOREGROUND])),
  });
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-002#S6
// @tests_req SwRS-MDOKFSTUDIO-DIAG-002#S7
test("the repaint acts on a Sankey only: a treemap and any other diagram are returned as they are", () => {
  const rect = new Element(["rect"], { fill: "#4e79a7" });
  assert.equal(repaintMermaidSvg(SANKEY, CATEGORIES, stubXml([rect])), "serialized");
  assert.equal(rect.attributes.fill, "#000001");
  const other = stubXml([new Element(["rect"], { fill: "#4e79a7" })]);
  assert.equal(repaintMermaidSvg(TREEMAP, CATEGORIES, other), TREEMAP);
  assert.equal(repaintMermaidSvg("<svg><g/></svg>", CATEGORIES, other), "<svg><g/></svg>");
  assert.equal(other.parses, 0);
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-002#S6
// @tests_req SwRS-MDOKFSTUDIO-DIAG-002#S7
test("the browser parser and serializer are created at each call, not when the module loads", () => {
  assert.equal(typeof globalThis.DOMParser, "undefined", "this module loaded where there is no DOMParser");
  assert.equal(typeof browserSvgXml.parse, "function");
  assert.throws(() => browserSvgXml.parse("<svg/>"), ReferenceError);
});
