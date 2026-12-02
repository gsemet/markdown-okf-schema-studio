/**
 * The diagram kind registry and what it drives in the host: the lookups, the markup a descriptor's
 * cosmetic fields change, the sanitizer rules of a kind's attributes, and the takeover of the
 * directives mystmd defines too. Proved with fake kinds (`diagramKindFakes.ts`).
 */
import * as assert from "node:assert/strict";
import { test } from "node:test";

import { convertDiagrams } from "../../../src/core/render/diagramFigures";
import {
  diagramCssName,
  diagramKindOfDirective,
  diagramKindOfFence,
  diagramKindOfImageUrl,
  diagramKinds,
  MYSTMD_DIAGRAM_DIRECTIVES,
  useDiagramKindsForTest,
  withoutMystDirectives,
} from "../../../src/core/render/diagramKinds";
import { loadEngine, MYST_PARSE_OPTIONS } from "../../../src/core/render/mystEngine";
import type { MystNode } from "../../../src/core/render/mystNode";
import { ResourcePolicy } from "../../../src/core/security/resource-policy";
import { rewriteSphinxHtml } from "../../../src/core/security/html-sanitizer";
import { createNodeFileSystem } from "../../../src/node-services/nodeFileSystem";
import { attribute, findElement, findElements, hasClass, parseHtml, textContent } from "./dom";
import { MERMAID_LIKE_KIND, OWN_KIND, renderWithKinds, SKETCH_KIND } from "./diagramKindFakes";

test("the shipped registry is the one list and a test registers its own kinds for a while", () => {
  const shipped = diagramKinds();
  const restore = useDiagramKindsForTest([SKETCH_KIND]);
  assert.deepEqual(diagramKinds(), [SKETCH_KIND]);
  assert.equal(diagramKindOfFence("SKETCH"), SKETCH_KIND, "a fence language is read in lower case");
  assert.equal(diagramKindOfDirective("Sketch"), SKETCH_KIND);
  assert.equal(diagramKindOfFence("mermaid"), undefined);
  restore();
  assert.equal(diagramKinds(), shipped);
  assert.equal(diagramKindOfFence("sketch"), undefined, "a restored registry knows no fake kind");
});

test("an image URL names a diagram file only as a relative path with the kind's ending", () => {
  const restore = useDiagramKindsForTest([SKETCH_KIND]);
  try {
    assert.equal(diagramKindOfImageUrl("dir/a.sketch"), SKETCH_KIND);
    assert.equal(diagramKindOfImageUrl("DIR/A.SKETCH"), SKETCH_KIND, "the ending is read in lower case");
    assert.equal(diagramKindOfImageUrl("a.plain.sketch"), undefined, "a plain image suffix stays an image");
    for (const url of ["https://x/a.sketch", "C:/a.sketch", "/a.sketch", "\\a.sketch", "a.sketch?x=1", "a.sketch#frag", "a.png", "", undefined]) {
      assert.equal(diagramKindOfImageUrl(url), undefined, String(url));
    }
  } finally {
    restore();
  }
});

test("a descriptor's class stem defaults to its id", () => {
  assert.equal(diagramCssName(SKETCH_KIND), "sketch");
  assert.equal(diagramCssName(OWN_KIND), "stem");
});

test("a kind's cosmetic fields reach the host markup: stem, summary, refusal class", async () => {
  const { html } = await renderWithKinds(
    "```own\nbody\n```\n\n```{own} missing.own\n```\n",
    { kinds: [OWN_KIND] },
  );
  const figure = findElement(html, (element) => element.tagName === "figure");
  assert.ok(figure);
  assert.equal(hasClass(figure, "myst-diagram-figure"), true);
  assert.equal(hasClass(figure, "myst-stem-figure"), true);
  assert.equal(hasClass(figure, "myst-own-figure"), false);
  assert.ok(findElement(figure, (element) => hasClass(element, "myst-stem-diagram") && hasClass(element, "myst-diagram")));
  assert.equal(attribute(findElement(figure, (element) => hasClass(element, "myst-diagram"))!, "data-diagram-kind"), "own", "the id stays the kind");
  const panel = findElement(figure, (element) => hasClass(element, "myst-diagram-source"));
  assert.equal(hasClass(panel!, "myst-stem-source"), true);
  assert.equal(textContent(findElement(panel!, (element) => element.tagName === "summary")!), "Own source");
  const message = findElement(html, (element) => hasClass(element, "myst-diagram-file-message"));
  assert.equal(hasClass(message!, "myst-own-error"), true);
  assert.equal(hasClass(findElement(html, (element) => hasClass(element, "myst-diagram-file-error"))!, "myst-stem-file-error"), true);
});

/** The page as the engine and the writer give it, with `data.diagramAttributes` set on the first code block. */
async function htmlWithAttributes(attributes: Record<string, string>): Promise<string> {
  const { mystParse, mystToHtml } = await loadEngine();
  const root = mystParse("```own\nbody\n```\n", MYST_PARSE_OPTIONS);
  const code = root.children?.find((node) => node.type === "code") as MystNode;
  code.data = { diagramAttributes: attributes };
  convertDiagrams(root, { diagnostics: [], parse: (source) => mystParse(source, MYST_PARSE_OPTIONS) });
  return mystToHtml(root);
}

function sanitize(html: string) {
  return rewriteSphinxHtml(`<html><body><main>${html}</main></body></html>`, {
    outputRoot: process.cwd(),
    policy: new ResourcePolicy(createNodeFileSystem(), []),
    nonce: "unit-nonce",
    resolveResource: () => undefined,
    resolveNavigation: () => ({ kind: "blocked" }),
  });
}

test("a per-kind step's attributes are merged onto the diagram element and the sanitizer keeps those with a rule", async () => {
  const restore = useDiagramKindsForTest([OWN_KIND]);
  try {
    const written = await htmlWithAttributes({
      "data-own-kept": "abc",
      "data-own-gone": "x",
      "data-myst-extra": "y",
      "data-diagram-kind": "hijack",
      style: "color:red",
    });
    const diagram = findElement(parseHtml(written), (element) => hasClass(element, "myst-diagram"));
    assert.equal(attribute(diagram!, "data-diagram-kind"), "own", "a generic attribute is never overwritten");
    assert.equal(attribute(diagram!, "data-own-kept"), "abc");
    assert.equal(attribute(diagram!, "style"), undefined, "only data-* attributes are merged");

    const rewritten = sanitize(written);
    const kept = findElement(parseHtml(rewritten.html), (element) => hasClass(element, "myst-diagram"));
    assert.equal(attribute(kept!, "data-own-kept"), "abc", "an attribute with a rule is kept");
    assert.equal(attribute(kept!, "data-myst-extra"), "y", "an attribute under an allowed prefix is kept");
    assert.equal(attribute(kept!, "data-own-gone"), undefined, "an attribute with no rule and no allowed prefix is removed");

    const refused = sanitize(await htmlWithAttributes({ "data-own-kept": "NOT OK 1" }));
    assert.equal(attribute(findElement(parseHtml(refused.html), (element) => hasClass(element, "myst-diagram"))!, "data-own-kept"), undefined);
    assert.ok(refused.diagnostics.some((diagnostic) => diagnostic.code === "blocked-own-kept"), "the rule's diagnostic is reported");
  } finally {
    restore();
  }
});

test("the sanitizer keeps the generic diagram attributes with a valid value only", () => {
  const restore = useDiagramKindsForTest([SKETCH_KIND]);
  try {
    const good = sanitize('<div class="myst-diagram" data-diagram-kind="sketch" data-diagram-file="dir/a.sketch" '
      + 'data-diagram-options="{&quot;style&quot;:&quot;bold&quot;}" data-diagram-alt="x"></div>');
    const element = findElement(parseHtml(good.html), (candidate) => hasClass(candidate, "myst-diagram"))!;
    assert.deepEqual(
      ["data-diagram-kind", "data-diagram-file", "data-diagram-options", "data-diagram-alt"].map((name) => attribute(element, name)),
      ["sketch", "dir/a.sketch", '{"style":"bold"}', "x"],
    );
    const bad = sanitize('<div class="myst-diagram" data-diagram-kind="nobody" data-diagram-file="https://x/a.sketch" '
      + 'data-diagram-options="[1]"></div>');
    const stripped = findElement(parseHtml(bad.html), (candidate) => hasClass(candidate, "myst-diagram"))!;
    assert.deepEqual(
      ["data-diagram-kind", "data-diagram-file", "data-diagram-options"].map((name) => attribute(stripped, name)),
      [undefined, undefined, undefined],
    );
  } finally {
    restore();
  }
});

test("withoutMystDirectives removes a directive by its name or by an alias, and nothing else", () => {
  const specs = [{ name: "mermaid" }, { name: "aside", alias: ["margin", "sidebar"] }, { name: "note", alias: "n" }, { name: "math" }];
  assert.deepEqual(withoutMystDirectives(specs, ["mermaid"]).map((spec) => spec.name), ["aside", "note", "math"]);
  assert.deepEqual(withoutMystDirectives(specs, ["sidebar", "n"]).map((spec) => spec.name), ["mermaid", "math"]);
  assert.deepEqual(withoutMystDirectives(specs, []), specs);
});

/** The parser's own directive list, saved when this file loads, before the first render takes `{mermaid}` over. */
const PRISTINE_DIRECTIVES = import("myst-parser").then((parser) => parser.defaultOptions.directives);

const MERMAID_PAGE = [
  "```{mermaid} a.mmd",
  ":label: main-one",
  "```",
  "",
  "```{include} inc.md",
  "```",
  "",
  "````{note}",
  "```{mermaid} a.mmd",
  ":label: nested-one",
  "```",
  "````",
  "",
].join("\n");

test("a kind whose directive mystmd defines too reads it in the main parse, an included file and a nested parse", async () => {
  const files = { "a.mmd": "graph TD; A-->B", "inc.md": "```{mermaid} a.mmd\n:label: included-one\n```\n" };
  // The shipped list holds `mermaid`: the engine takes the directive over for every parse.
  const own = await renderWithKinds(MERMAID_PAGE, { kinds: [MERMAID_LIKE_KIND], files });
  const figures = findElements(own.html, (element) => element.tagName === "figure" && hasClass(element, "myst-diagram-figure"));
  assert.deepEqual(figures.map((figure) => attribute(figure, "id")), ["main-one", "included-one", "nested-one"]);
  assert.deepEqual(
    findElements(own.html, (element) => hasClass(element, "myst-diagram")).map((element) => attribute(element, "data-diagram-file")),
    ["a.mmd", "a.mmd", "a.mmd"],
    "the path reaches the figure",
  );
  assert.deepEqual(
    findElements(own.html, (element) => hasClass(element, "myst-diagram")).map((element) => textContent(element)),
    ["graph TD; A-->B", "graph TD; A-->B", "graph TD; A-->B"],
  );

  assert.deepEqual(MYSTMD_DIAGRAM_DIRECTIVES, ["mermaid"]);

  // Without the takeover mystmd's own {mermaid} reads the directive: no figure is made.
  const { defaultOptions } = await import("myst-parser");
  const taken = defaultOptions.directives;
  assert.ok(!taken.some((spec) => spec.name === "mermaid"), "the engine took {mermaid} over");
  const pristine = await PRISTINE_DIRECTIVES;
  assert.ok(pristine.some((spec) => spec.name === "mermaid"), "the list saved before the engine loaded holds {mermaid}");
  defaultOptions.directives = pristine;
  try {
    const parser = await renderWithKinds(MERMAID_PAGE, { kinds: [MERMAID_LIKE_KIND], files });
    assert.equal(
      findElements(parser.html, (element) => hasClass(element, "myst-diagram")).length,
      0,
      "without the takeover mystmd's own {mermaid} reads the directive",
    );
  } finally {
    defaultOptions.directives = taken;
  }
});

/** The directive names of `kinds` that mystmd defines and the list does not give up; and the list's names no kind has. */
function drift(kinds: readonly { readonly directives: readonly string[] }[], mystmd: ReadonlySet<string>, listed: readonly string[]): string[] {
  const names = new Set(kinds.flatMap((kind) => kind.directives));
  return [
    ...[...names].filter((name) => mystmd.has(name) && !listed.includes(name)).map((name) => `${name} is a mystmd directive and is not in the list`),
    ...listed.filter((name) => !names.has(name)).map((name) => `${name} is in the list and no kind has it`),
  ];
}

test("MYSTMD_DIAGRAM_DIRECTIVES follows the directives of the shipped kinds", async () => {
  const { defaultOptions } = await import("myst-parser");
  const mystmd = new Set(defaultOptions.directives.flatMap((spec) => [spec.name, ...[spec.alias ?? []].flat()]));
  assert.deepEqual(drift(diagramKinds(), mystmd, MYSTMD_DIAGRAM_DIRECTIVES), []);
  const unlisted = drift([MERMAID_LIKE_KIND], new Set(["mermaid"]), []);
  assert.deepEqual(unlisted, ["mermaid is a mystmd directive and is not in the list"], "the check sees a kind that forgot the list");
  assert.deepEqual(drift([SKETCH_KIND], new Set(), ["mermaid"]), ["mermaid is in the list and no kind has it"]);
});
