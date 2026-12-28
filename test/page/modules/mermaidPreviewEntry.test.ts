import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import { before, test } from "node:test";
import { pathToFileURL } from "node:url";

import { MERMAID_DISPLAY_SCALE, MERMAID_FONT_SIZE } from "../../../src/core/render/mermaidFont";
import { bundleEntry, EntryDocument, type EntryElement, runEntry, type EntryRun, THEME_SWITCHING } from "./entryHarness";
import { MERMAID_PLUGIN_STAND_INS } from "./mermaidStandIn";

/**
 * A stand-in for the `mermaid` package: every `render` call is recorded and stays pending until
 * the test settles it, so the tests decide in which order the drawings finish. Every `initialize`
 * argument is recorded too, as plain data, and what was registered before each drawing.
 */
const MERMAID_STAND_IN = `
const calls = globalThis.mermaidCalls;
const initializations = globalThis.mermaidInitializations;
const registered = [];
export default {
  registerLayoutLoaders: (loaders) => { registered.push(loaders); },
  registerPlugins: async (plugins) => { registered.push(...plugins); },
  detectType: (source) => {
    if (source === "no diagram") throw new Error("No diagram type detected");
    return source.startsWith("treemap") ? "treemap" : "flowchart";
  },
  initialize: (config) => { initializations.push(JSON.parse(JSON.stringify(config))); },
  render: (id, source, options) => new Promise((resolve, reject) => {
    calls.push({ id, source, options: options && JSON.parse(JSON.stringify(options)), registered: [...registered], resolve, reject });
  }),
};
`;

interface MermaidCall {
  readonly id: string;
  readonly source: string;
  /** The configuration of this drawing alone. */
  readonly options: { readonly config: { readonly themeVariables: Record<string, unknown> } } | undefined;
  /** What was registered on Mermaid when this drawing started. */
  readonly registered: string[];
  resolve(result: { svg: string }): void;
  reject(error: Error): void;
}

let bundle = "";
before(async () => {
  bundle = await bundleEntry("src/page/modules/mermaidPreview.ts", { mermaid: MERMAID_STAND_IN, ...MERMAID_PLUGIN_STAND_INS });
});

interface Page {
  readonly document: EntryDocument;
  readonly run: EntryRun;
  readonly calls: MermaidCall[];
  /** The arguments of `mermaid.initialize`, in order. */
  readonly initializations: MermaidInitialization[];
  /** The page tokens: the code block background, and any other CSS value by its name. */
  readonly theme: { background: string; tokens: Record<string, string> };
}

interface MermaidInitialization {
  readonly themeVariables: Record<string, string>;
  /** The per-type spacings and `useMaxWidth`, spread at the top of the configuration. */
  readonly [type: string]: unknown;
}

function openPage(sources: readonly string[]): { page: Page; diagrams: EntryElement[] } {
  const document = new EntryDocument();
  const diagrams = sources.map((source) => document.diagram("myst-mermaid-diagram", source));
  const theme = { background: "#f0f0f0", tokens: {} as Record<string, string> };
  const calls: MermaidCall[] = [];
  const initializations: MermaidInitialization[] = [];
  const run = runEntry(
    bundle,
    document,
    (name) => (name === "--studio-textCodeBlock-background" ? theme.background : theme.tokens[name] ?? ""),
    { mermaidCalls: calls, mermaidInitializations: initializations },
  );
  return { page: { document, run, calls, initializations, theme }, diagrams };
}

function shown(diagram: EntryElement): string | undefined {
  return (diagram.querySelector("img") as unknown as { src?: string } | null)?.src;
}

test("Mermaid draws only once the page fonts are loaded", async () => {
  const document = new EntryDocument();
  document.diagram("myst-mermaid-diagram", "graph TD; A-->B");
  let fontsLoaded!: () => void;
  Object.assign(document, { fonts: { ready: new Promise<void>((resolve) => { fontsLoaded = resolve; }) } });
  const calls: MermaidCall[] = [];
  const run = runEntry(bundle, document, () => "", { mermaidCalls: calls, mermaidInitializations: [] });
  await run.settle();
  assert.equal(calls.length, 0, "nothing is measured while the fonts load");
  fontsLoaded();
  await run.settle();
  assert.equal(calls.length, 1);
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-001#S7
test("the ELK layouts and the two plugins are registered before the first drawing, which appends nothing to the page", async () => {
  const { page } = openPage(["graph TD; A-->B"]);
  const elements = page.document.body.childNodes.length;
  await page.run.settle();
  assert.deepEqual([...page.calls[0]!.registered], ["elk-layouts", "hand-drawn", "math"]);
  assert.equal(page.calls[0]!.options, undefined, "a flowchart is drawn with the page's configuration only");
  assert.equal(page.document.body.childNodes.length, elements, "Mermaid measures on a canvas: the page styles no element for it");
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-001#S2
test("the page draws nothing in an empty Mermaid diagram and shows no message", async () => {
  const { page, diagrams } = openPage([""]);
  await page.run.settle();
  assert.equal(page.calls.length, 0, "Mermaid is not asked to draw an empty text");
  assert.equal(diagrams[0]!.querySelector("img"), null);
  assert.equal(diagrams[0]!.querySelector(".myst-mermaid-error"), null);
  assert.equal(diagrams[0]!.textContent, "");
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-003#S3
test("Mermaid element ids never repeat, also for the diagrams of replaced content", async () => {
  const { page, diagrams } = openPage(["graph TD; A-->B", "graph TD; C-->D"]);
  await page.run.settle();
  assert.deepEqual(page.calls.map((call) => call.id), ["myst-mermaid-0", "myst-mermaid-1"]);
  page.calls.forEach((call) => call.resolve({ svg: "<svg>first</svg>" }));
  await page.run.settle();
  assert.deepEqual(diagrams.map((diagram) => diagram.dataset.renderState), ["rendered", "rendered"]);

  const added = page.document.diagram("myst-mermaid-diagram", "graph TD; E-->F");
  page.document.fire("studio:content-replaced");
  await page.run.settle();
  assert.deepEqual(page.calls.map((call) => call.id), ["myst-mermaid-0", "myst-mermaid-1", "myst-mermaid-2"],
    "the counter continues, an earlier id is never reused");
  page.calls[2]!.resolve({ svg: "<svg>third</svg>" });
  await page.run.settle();
  assert.equal(added.dataset.renderState, "rendered");
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-003#S4
test("Mermaid draw passes run one at a time, in the order they were requested", async () => {
  const { page } = openPage(["graph TD; A-->B"]);
  await page.run.settle();
  assert.equal(page.calls.length, 1, "the first pass is drawing");

  // A content patch and a theme change arrive while the first pass is still drawing.
  const added = page.document.diagram("myst-mermaid-diagram", "graph TD; C-->D");
  page.document.fire("studio:content-replaced");
  page.theme.background = "#202020";
  page.run.observers.forEach((notify) => notify());
  await page.run.settle();
  assert.equal(page.calls.length, 1, "no second pass starts before the first one finishes");

  page.calls[0]!.resolve({ svg: "<svg>one</svg>" });
  await page.run.settle();
  assert.deepEqual(page.calls.slice(1).map((call) => call.source), ["graph TD; C-->D"],
    "the content pass draws the new diagram; the theme pass still waits for it");

  page.calls[1]!.resolve({ svg: "<svg>two</svg>" });
  await page.run.settle();
  assert.deepEqual(page.calls.slice(2).map((call) => call.source), ["graph TD; A-->B"],
    "the theme pass then redraws only the diagram not yet drawn with the new colours");
  page.calls[2]!.resolve({ svg: "<svg>three</svg>" });
  await page.run.settle();
  assert.equal(added.dataset.renderState, "rendered");
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-003#S2
// @tests_req SwRS-MDOKFSTUDIO-DIAG-003#S5
test("a Mermaid theme change during a drawing is drawn after that drawing ends", async () => {
  const { page, diagrams } = openPage(["graph TD; A-->B"]);
  await page.run.settle();
  page.theme.background = "#202020";
  page.run.observers.forEach((notify) => notify());
  assert.equal(page.calls.length, 1, "the new theme is not drawn while the first pass runs");
  page.calls[0]!.resolve({ svg: "<svg>old theme</svg>" });
  await page.run.settle();
  assert.equal(page.calls.length, 2, "the new theme is drawn after the first pass");
  assert.match(decodeURIComponent(shown(diagrams[0]!)!), /old theme/u, "the first drawing is shown until the new one ends");
  page.calls[1]!.resolve({ svg: "<svg>new theme</svg>" });
  await page.run.settle();
  assert.match(decodeURIComponent(shown(diagrams[0]!)!), /new theme/u);

  // A drawing of the previous theme coming back later is served from the cache, not drawn again.
  page.theme.background = "#f0f0f0";
  page.run.observers.forEach((notify) => notify());
  await page.run.settle();
  assert.equal(page.calls.length, 2, "an earlier drawing of the same source and colours is reused");
  assert.match(decodeURIComponent(shown(diagrams[0]!)!), /old theme/u);
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-003#S6
test("a failed Mermaid drawing shows one error for the current key and sets the error state", async () => {
  const { page, diagrams } = openPage(["graph TD; A-->"]);
  await page.run.settle();
  page.calls[0]!.reject(new Error("Parse error on line 1"));
  await page.run.settle();
  const diagram = diagrams[0]!;
  assert.equal(diagram.dataset.renderState, "error");
  assert.equal(diagram.querySelectorAll(".myst-mermaid-error").length, 1);
  assert.match(diagram.querySelector("details")!.textContent, /Parse error on line 1/u);
  assert.equal(shown(diagram), undefined, "no picture beside the error");
});

/** The theme variables Mermaid is initialized with when the page draws one diagram with these tokens. */
async function drawnVariables(tokens: Record<string, string>): Promise<Record<string, string>> {
  const { page } = openPage(["graph TD; A-->B"]);
  Object.assign(page.theme.tokens, tokens);
  await page.run.settle();
  return page.initializations[0]!.themeVariables;
}

// @tests_req SwRS-MDOKFSTUDIO-DIAG-002#S1
// @tests_req SwRS-MDOKFSTUDIO-DIAG-002#S4
test("a light page gives Mermaid the chart palette as its twelve scale colours, with a label colour for each", async () => {
  const variables = await drawnVariables({});
  const palette = ["#2f6db5", "#d9822b", "#3f9a68", "#b6455f", "#7a5ab8", "#2e9aa6", "#a08a1f", "#6b7280"];
  const labels = ["#ffffff", "#1f1f1f", "#1f1f1f", "#ffffff", "#ffffff", "#1f1f1f", "#1f1f1f", "#ffffff"];
  for (let index = 0; index < 12; index += 1) {
    assert.equal(variables[`cScale${index}`], palette[index % 8], `cScale${index}`);
    assert.equal(variables[`cScalePeer${index}`], palette[index % 8], `cScalePeer${index}`);
    assert.equal(variables[`cScaleLabel${index}`], labels[index % 8], `cScaleLabel${index}`);
  }
  assert.equal("darkMode" in variables, false, "Mermaid derives its other colours as before");
  assert.equal(variables.primaryColor, "#f0f0f0", "the existing variables are kept");
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-002#S1
test("a dark page gives Mermaid the dark palette (cScale1 is #f0a85c), and the accent token is cScale0", async () => {
  const dark = await drawnVariables({ "background-color": "rgb(30, 30, 30)" });
  assert.equal(dark.cScale0, "#6aa7e8", "the dark fallback accent");
  assert.equal(dark.cScale1, "#f0a85c");
  assert.equal(dark.cScalePeer1, "#f0a85c");
  assert.equal(dark.cScaleLabel1, "#1e1e1e", "the editor background is the best label on the dark palette");
  assert.equal(dark.cScale9, "#f0a85c", "the palette repeats after eight");
  const accented = await drawnVariables({ "--studio-textLink-foreground": "#3794ff", "background-color": "rgb(30, 30, 30)" });
  assert.equal(accented.cScale0, "#3794ff");
  assert.equal(accented.cScale1, "#f0a85c");
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-002#S6
test("a treemap alone is drawn with the treemap tints and label colours; a source with no type is left to Mermaid", async () => {
  const { page } = openPage(["treemap-beta\n\"A\": 1", "no diagram"]);
  page.theme.tokens["--studio-editor-foreground"] = "#123456";
  await page.run.settle();
  const variables = page.calls[0]!.options!.config.themeVariables;
  assert.equal(variables.treemapSectionFillOpacity, 0.25);
  assert.equal(variables.treemapLeafFillOpacity, 0.2);
  assert.equal(variables.cScaleLabel0, "#123456");
  assert.equal(variables.treemapLeafLabelColor, "#123456");
  assert.equal("treemapSectionFillOpacity" in page.initializations[0]!.themeVariables, false, "no other diagram gets them");
  page.calls[0]!.resolve({ svg: "<svg>drawn</svg>" });
  await page.run.settle();
  assert.equal(page.calls[1]!.options, undefined);
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-003#S2
// @tests_req SwRS-MDOKFSTUDIO-DIAG-002#S3
test("a change of the link colour alone draws the diagram again; the same tokens draw nothing", async () => {
  const { page, diagrams } = openPage(["graph TD; A-->B"]);
  await page.run.settle();
  page.calls[0]!.resolve({ svg: "<svg>first</svg>" });
  await page.run.settle();
  assert.equal(page.calls.length, 1);

  page.run.observers.forEach((notify) => notify());
  await page.run.settle();
  assert.equal(page.calls.length, 1, "the theme did not change: nothing is drawn");
  assert.equal(page.initializations.length, 1, "and Mermaid is not initialized again");

  page.theme.tokens["--studio-textLink-foreground"] = "#ff00aa";
  page.run.observers.forEach((notify) => notify());
  await page.run.settle();
  assert.equal(page.calls.length, 2, "a new accent redraws");
  assert.equal(page.initializations.length, 2, "with Mermaid initialized with the new colours");
  assert.equal(page.initializations[1]!.themeVariables.cScale0, "#ff00aa");
  page.calls[1]!.resolve({ svg: "<svg>second</svg>" });
  await page.run.settle();
  assert.match(decodeURIComponent(shown(diagrams[0]!)!), /second/u);

  page.run.observers.forEach((notify) => notify());
  await page.run.settle();
  assert.equal(page.calls.length, 2, "the same tokens again draw nothing");
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-001#S5
// @tests_req SwRS-MDOKFSTUDIO-DIAG-003#S2
test("a drawing of another type than Sankey and treemap is shown as Mermaid returned it, with its <br> fixed", async () => {
  const { page, diagrams } = openPage(["graph TD; A-->B"]);
  await page.run.settle();
  page.calls[0]!.resolve({ svg: '<svg aria-roledescription="flowchart-v2"><br></svg>' });
  await page.run.settle();
  assert.equal(
    decodeURIComponent(shown(diagrams[0]!)!),
    'data:image/svg+xml;charset=utf-8,<svg aria-roledescription="flowchart-v2"><br /></svg>',
  );
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-034#S4
test("a drawn Mermaid image takes the writer's alternative and width, and says \"Mermaid diagram\" otherwise", async () => {
  const { page, diagrams } = openPage(["graph TD; A-->B", "graph TD; C-->D"]);
  diagrams[0]!.setAttribute("data-diagram-alt", "The flow of A to B");
  diagrams[0]!.setAttribute("data-okf-width", "40%");
  await page.run.settle();
  page.calls.forEach((call) => call.resolve({ svg: "<svg>drawn</svg>" }));
  await page.run.settle();
  const [first, second] = diagrams.map((diagram) => diagram.querySelector("img")!);
  assert.equal((first as unknown as { alt: string }).alt, "The flow of A to B");
  assert.equal(first!.getAttribute("data-okf-width"), "40%", "the width is copied to the picture, where the page sizes it");
  assert.equal((second as unknown as { alt: string }).alt, "Mermaid diagram");
  assert.equal(second!.getAttribute("data-okf-width"), null);
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-034#S4
// @tests_req SwRS-MDOKFSTUDIO-DIAG-003#S2
test("a Mermaid image drawn again after a theme change keeps the writer's alternative and width, new drawing or reused one", async () => {
  const { page, diagrams } = openPage(["graph TD; A-->B"]);
  diagrams[0]!.setAttribute("data-diagram-alt", "The flow of A to B");
  diagrams[0]!.setAttribute("data-okf-width", "40%");
  await page.run.settle();
  page.calls[0]!.resolve({ svg: "<svg>light</svg>" });
  await page.run.settle();
  const picture = (): EntryElement => diagrams[0]!.querySelector("img") as EntryElement;
  const altOf = (image: EntryElement): string => (image as unknown as { alt: string }).alt;

  page.theme.background = "#202020";
  page.run.observers.forEach((notify) => notify());
  await page.run.settle();
  page.calls[1]!.resolve({ svg: "<svg>dark</svg>" });
  await page.run.settle();
  assert.match(decodeURIComponent(shown(diagrams[0]!)!), /dark/u, "the second drawing is the one shown");
  assert.equal(altOf(picture()), "The flow of A to B", "the new picture takes the alternative");
  assert.equal(picture().getAttribute("data-okf-width"), "40%", "and the width, which sizeDrawnDiagram sets on it");

  page.theme.background = "#f0f0f0";
  page.run.observers.forEach((notify) => notify());
  await page.run.settle();
  assert.equal(page.calls.length, 2, "the first drawing comes back from the cache");
  assert.match(decodeURIComponent(shown(diagrams[0]!)!), /light/u);
  assert.equal(altOf(picture()), "The flow of A to B");
  assert.equal(picture().getAttribute("data-okf-width"), "40%");
});

/** The spacings the page tightens, by diagram type. */
const SPACING_NAMES: Record<string, readonly string[]> = {
  flowchart: ["nodeSpacing", "rankSpacing", "padding", "diagramPadding"],
  state: ["nodeSpacing", "rankSpacing"],
  class: ["nodeSpacing", "rankSpacing"],
  er: ["nodeSpacing", "rankSpacing", "entityPadding", "diagramPadding"],
  sequence: ["actorMargin", "boxMargin"],
};

/**
 * Mermaid's own spacing defaults, read from the installed packages. The flowchart and
 * entity-relationship ones are in their generated defaults; a state or class diagram with no spacing
 * takes the one of the layout, and the sequence diagram keeps its own in its metrics.
 */
async function mermaidDefaults(): Promise<Record<string, Record<string, number>>> {
  const packages = path.resolve(__dirname, "../../../../node_modules/@mermaid-js");
  const generated = async (section: "flowchart" | "er"): Promise<Record<string, unknown>> => {
    const file = path.join(packages, `diagram-${section}`, "dist", "generated", "config-defaults.js");
    const loaded = await import(pathToFileURL(file).href) as Record<string, Record<string, unknown>>;
    return loaded[`${section}ConfigDefaults`]!;
  };
  const inCode = (file: string, name: string): number => {
    const found = new RegExp(`\\b${name}: (?:xy\\()?(\\d+)`, "u").exec(fs.readFileSync(path.join(packages, file), "utf8"));
    assert.ok(found, `Mermaid's default ${name} is in ${file}`);
    return Number(found[1]);
  };
  const flowchart = await generated("flowchart");
  const er = await generated("er");
  const layout = "core/dist/layout/layered/index.js";
  const sequence = "diagram-sequence/dist/layout/metrics.js";
  const read = (type: string, name: string): number => {
    if (type === "flowchart") return Number(flowchart[name]);
    if (type === "er") return Number(er[name]);
    return inCode(type === "sequence" ? sequence : layout, name);
  };
  return Object.fromEntries(Object.entries(SPACING_NAMES).map(([type, names]) =>
    [type, Object.fromEntries(names.map((name) => [name, read(type, name)]))]));
}

// @tests_req SwRS-MDOKFSTUDIO-DIAG-001#S4
// @tests_req SwRS-MDOKFSTUDIO-DIAG-045#S1
test("Mermaid is initialized with the pinned label size and spacings of at most 60 % of its defaults", async () => {
  const installed = await mermaidDefaults();
  const { page } = openPage(["graph TD; A-->B"]);
  await page.run.settle();
  const initialization = page.initializations[0]!;
  assert.equal(initialization.layout, undefined, "ELK is named per diagram type, not for every one");
  assert.equal(initialization.themeVariables.fontSize, MERMAID_FONT_SIZE, "the size the page pins is the one Mermaid draws with");
  for (const [type, defaults] of Object.entries(installed)) {
    const config = initialization[type] as Record<string, unknown> | undefined;
    assert.ok(config, `${type} has a configuration`);
    assert.equal(config.useMaxWidth, false, `${type} keeps its natural width`);
    assert.equal(config.layout, type === "sequence" ? undefined : "elk", `${type} keeps its layout engine`);
    for (const [name, value] of Object.entries(defaults)) {
      const set: unknown = config[name];
      assert.equal(typeof set, "number", `${type}.${name} is set`);
      assert.ok((set as number) <= Math.ceil(value * 0.6), `${type}.${name} is ${String(set)}, at most ${Math.ceil(value * 0.6)}`);
    }
  }
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-002#S8
test("Mermaid gets the page background as its edge label colour and a light shadow in the theme's shadow colour", async () => {
  const { page } = openPage(["graph TD; A-->B"]);
  page.theme.tokens["background-color"] = "rgb(250, 250, 250)";
  await page.run.settle();
  const light = page.initializations[0]!;
  assert.equal(light.themeVariables.edgeLabelBackground, "#fafafa", "the colour of the page, not Mermaid's beige");
  assert.equal(light.themeVariables.dropShadow, "drop-shadow(0px 1px 1px rgba(0, 0, 0, 0.2))", "the fallback shadow colour");

  const shadowed = openPage(["graph TD; A-->B"]);
  shadowed.page.theme.tokens["--studio-widget-shadow"] = "rgb(1, 2, 3)";
  await shadowed.page.run.settle();
  assert.equal(shadowed.page.initializations[0]!.themeVariables.dropShadow, "drop-shadow(0px 1px 1px rgb(1, 2, 3))");
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-002#S8
// @tests_req SwRS-MDOKFSTUDIO-DIAG-003#S2
test("a new page background draws the diagram again with its edge label colour", async () => {
  const { page } = openPage(["graph TD; A-->B"]);
  await page.run.settle();
  page.calls[0]!.resolve({ svg: "<svg>light</svg>" });
  await page.run.settle();
  page.theme.tokens["background-color"] = "rgb(32, 32, 32)";
  page.run.observers.forEach((notify) => notify());
  await page.run.settle();
  assert.equal(page.initializations.length, 2);
  assert.equal(page.initializations[1]!.themeVariables.edgeLabelBackground, "#202020");
  assert.equal(page.calls.length, 2);
});

// The toolbar's button fades the colours: the computed background is still the old one when the
// theme attribute changes, and the end of the fade only takes the switching mark back.
// @tests_req SwRS-MDOKFSTUDIO-DIAG-002#S2
test("after the toolbar's theme switch Mermaid draws again with the new page colours", async () => {
  const { page } = openPage(["graph TD; A-->B"]);
  page.theme.tokens["background-color"] = "rgb(255, 255, 255)";
  await page.run.settle();
  page.calls[0]!.resolve({ svg: "<svg>light</svg>" });
  await page.run.settle();
  page.run.changeAttribute(page.document, THEME_SWITCHING, "true");
  page.run.changeAttribute(page.document, "data-sphinx-preview-theme-mode", "dark");
  await page.run.settle();
  page.theme.tokens["background-color"] = "rgb(32, 32, 32)";
  page.run.changeAttribute(page.document, THEME_SWITCHING, null);
  await page.run.settle();
  assert.equal(page.initializations.at(-1)!.themeVariables.edgeLabelBackground, "#202020");
  assert.equal(page.calls.length, 2);
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-045#S2
test("a diagram that sets its own font size reaches Mermaid as written, with the pinned size for the others", async () => {
  const sized = "%%{init: {'themeVariables': {'fontSize': '28px'}}}%%\ngraph TD; A-->B";
  const { page } = openPage([sized, "graph TD; C-->D"]);
  await page.run.settle();
  assert.equal(page.calls[0]!.source, sized);
  page.calls[0]!.resolve({ svg: "<svg>one</svg>" });
  await page.run.settle();
  assert.equal(page.initializations.length, 1, "the author's size is Mermaid's to merge: the page configuration is the same");
  assert.equal(page.initializations[0]!.themeVariables.fontSize, MERMAID_FONT_SIZE);
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-045#S2
test("the width of a diagram changes its shown width only: Mermaid gets the same configuration", async () => {
  const plain = openPage(["graph TD; A-->B"]);
  await plain.page.run.settle();
  const widthened = openPage(["graph TD; A-->B"]);
  widthened.diagrams[0]!.setAttribute("data-okf-width", "40%");
  await widthened.page.run.settle();
  assert.deepEqual(widthened.page.initializations, plain.page.initializations);
  assert.equal(widthened.page.calls[0]!.source, plain.page.calls[0]!.source);
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-003#S2
test("a change of the shadow colour alone draws the diagram again, with the new shadow", async () => {
  const { page } = openPage(["graph TD; A-->B"]);
  await page.run.settle();
  page.calls[0]!.resolve({ svg: "<svg>first</svg>" });
  await page.run.settle();
  page.theme.tokens["--studio-widget-shadow"] = "rgb(9, 9, 9)";
  page.run.observers.forEach((notify) => notify());
  await page.run.settle();
  assert.equal(page.calls.length, 2, "a new shadow colour redraws");
  assert.equal(page.initializations[1]!.themeVariables.dropShadow, "drop-shadow(0px 1px 1px rgb(9, 9, 9))");
});

const SVG_OF = (width: number, height: number): string => `<svg viewBox="0 0 ${width} ${height}">drawn</svg>`;

// @tests_req SwRS-MDOKFSTUDIO-DIAG-045#S1
test("a diagram drawn at the default label size is shown at the display scale, in whole pixels, whatever its size", async () => {
  const { page, diagrams } = openPage(["graph TD; A-->B"]);
  await page.run.settle();
  page.calls[0]!.resolve({ svg: SVG_OF(661, 554) });
  await page.run.settle();
  const image = diagrams[0]!.querySelector("img")!;
  assert.equal(image.getAttribute("width"), String(Math.round(661 * MERMAID_DISPLAY_SCALE)));
  assert.equal(image.getAttribute("height"), String(Math.round(554 * MERMAID_DISPLAY_SCALE)));
  assert.ok(MERMAID_DISPLAY_SCALE < 1, "a scale under 1 never enlarges a picture");
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-045#S1
test("the effective label size, the pinned size times the display scale, is at least 12px and 14px where the sizes allow", () => {
  const effective = Number.parseFloat(MERMAID_FONT_SIZE) * MERMAID_DISPLAY_SCALE;
  assert.ok(effective >= 12, `the effective size is ${effective}px`);
  assert.ok(Math.abs(effective - 14) < 1e-9, `and 14px: ${effective}px`);
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-045#S2
test("a diagram with a width or its own label size is not scaled again: the width sets its size, an own size is shown as drawn", async () => {
  const { page, diagrams } = openPage([
    "graph TD; A-->B",
    "%%{init: {'themeVariables': {'fontSize': '28px'}}}%%\ngraph TD; C-->D",
  ]);
  diagrams[0]!.setAttribute("data-okf-width", "40%");
  await page.run.settle();
  page.calls[0]!.resolve({ svg: SVG_OF(661, 554) });
  await page.run.settle();
  page.calls[1]!.resolve({ svg: SVG_OF(661, 554) });
  await page.run.settle();
  const [widthened, own] = diagrams.map((diagram) => diagram.querySelector("img")!);
  assert.equal(widthened!.getAttribute("data-okf-width"), "40%");
  assert.equal(widthened!.getAttribute("width"), null, "the width of the writer is the only size");
  assert.equal(own!.getAttribute("width"), null, "a diagram that sets its own label size is shown as drawn");
  assert.equal(own!.getAttribute("height"), null);
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-003#S2
test("a reused drawing is shown at the display scale too", async () => {
  const { page, diagrams } = openPage(["graph TD; A-->B"]);
  await page.run.settle();
  page.calls[0]!.resolve({ svg: SVG_OF(400, 200) });
  await page.run.settle();
  page.theme.background = "#202020";
  page.run.observers.forEach((notify) => notify());
  await page.run.settle();
  page.calls[1]!.resolve({ svg: SVG_OF(500, 300) });
  await page.run.settle();
  page.theme.background = "#f0f0f0";
  page.run.observers.forEach((notify) => notify());
  await page.run.settle();
  assert.equal(page.calls.length, 2, "the first drawing comes back from the cache");
  assert.equal(diagrams[0]!.querySelector("img")!.getAttribute("width"), String(Math.round(400 * MERMAID_DISPLAY_SCALE)));
});
