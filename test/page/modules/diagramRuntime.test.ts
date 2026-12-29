/**
 * The page runtime of the diagram kinds the common renderer draws: the drawer queue, the drawing
 * and its cache key, the error and unavailable displays, the sizing, and a kind with its own page
 * module left alone. Proved with fake kinds and a fake drawer, in the fake DOM of the module tests.
 */
import * as assert from "node:assert/strict";
import { test } from "node:test";

import { MERMAID_LIKE_KIND, OWN_KIND, SKETCH_KIND } from "../../core/render/diagramKindFakes";
import { diagramKinds } from "../../../src/core/render/diagramKinds";
import { installDiagramRuntime, sizeDrawnDiagram, type DiagramDrawer, type DiagramDrawOptions } from "../../../src/page/modules/diagramRuntime";
import { fakeMutationObservers, THEME_SWITCHING } from "./entryHarness";
import { FakeDocument, FakeElement, type Listener } from "./fakeDom";

/** An element that answers the compound selectors (`figure.myst-diagram-figure`) and `classList` the runtime uses. */
class RuntimeElement extends FakeElement {
  get parentElement(): FakeElement | null { return this.parentNode; }
  get classList() {
    const classes = () => (this.attrs.get("class") ?? "").split(/\s+/u);
    return { contains: (name: string) => classes().includes(name) };
  }
  override matches(selector: string): boolean {
    return selector.split(",").map((token) => token.trim()).some((token) => {
      const compound = /^([a-z0-9]*)((?:\.[\w-]+)*)$/iu.exec(token);
      if (!compound) return this.matchesToken(token);
      const [, tag, classes] = compound;
      return (tag === "" || this.tagName.toLowerCase() === tag!.toLowerCase())
        && (classes ?? "").split(".").filter(Boolean).every((name) => this.matchesToken(`.${name}`));
    });
  }
}

class RuntimeDocument extends FakeDocument {
  readonly documentElement = this;
  readyState = "loading";
  override createElement(tag: string): RuntimeElement {
    const element = new RuntimeElement(tag);
    element.ownerDocument = this;
    return element;
  }
  override querySelectorAll(selector: string): FakeElement[] {
    // The two selectors of `applyFigureSizes`: a picture with a width, drawn or not.
    if (selector.includes("data-okf-width")) {
      return this.descendants().filter((element) => element.hasAttribute("data-okf-width")
        && (element.tagName === "img" || (element.tagName === "svg" && element.closest(".myst-diagram") !== null)));
    }
    return super.querySelectorAll(selector);
  }
}

interface FakeWindow {
  background: string;
  studioDiagramDrawers?: DiagramDrawer[];
  readonly listeners: Map<string, Listener[]>;
  readonly observers: Array<() => void>;
  readonly changeAttribute: (element: FakeElement, name: string, value: string | null) => void;
  getComputedStyle(): { backgroundColor: string };
  addEventListener(type: string, listener: Listener): void;
  MutationObserver: ReturnType<typeof fakeMutationObservers>["FakeMutationObserver"];
}

function createWindow(): FakeWindow {
  const { observers, changeAttribute, FakeMutationObserver } = fakeMutationObservers();
  const listeners = new Map<string, Listener[]>();
  const window: FakeWindow = {
    background: "rgb(255, 255, 255)",
    listeners,
    observers,
    changeAttribute,
    getComputedStyle: () => ({ backgroundColor: window.background }),
    addEventListener: (type, listener) => { listeners.set(type, [...(listeners.get(type) ?? []), listener]); },
    MutationObserver: FakeMutationObserver,
  };
  return window;
}

const SVG = "<svg xmlns=\"http://www.w3.org/2000/svg\"></svg>";
const settle = async (): Promise<void> => {
  for (let turn = 0; turn < 6; turn += 1) await new Promise<void>((resolve) => setImmediate(resolve));
};

function setup(kinds = [SKETCH_KIND], readyState = "loading") {
  const document = new RuntimeDocument();
  document.readyState = readyState;
  document.content.setAttribute("id", "sphinx-myst-preview-content");
  const window = createWindow();
  const run = (): void => installDiagramRuntime(document as unknown as Document, window as unknown as Window & typeof globalThis, kinds);
  const figure = (kind: string, source: string, attributes: Record<string, string> = {}, figureClass = "") => {
    const holder = document.add("figure", { class: `myst-diagram-figure myst-${kind}-figure ${figureClass}`.trim() });
    return document.add("div", { class: `myst-diagram myst-${kind}-diagram`, "data-diagram-kind": kind, "aria-label": `${kind} diagram`, ...attributes }, holder, source);
  };
  return { document, window, run, figure };
}

function drawer(draws: Array<{ source: string; options: DiagramDrawOptions }>, kind = "sketch", behaviour?: (source: string) => string | Promise<string>): DiagramDrawer {
  return {
    kind,
    draw: async (source, options) => {
      draws.push({ source, options });
      return behaviour ? behaviour(source) : SVG;
    },
  };
}

const state = (diagram: FakeElement): string | null => diagram.getAttribute("data-render-state");

test("a drawer that registers after the page ran draws the pending diagrams as images", async () => {
  const { document, window, run, figure } = setup();
  const diagram = figure("sketch", "SRC", { "data-diagram-alt": "A described drawing" });
  run();
  assert.equal(state(diagram), "pending");
  const draws: Array<{ source: string; options: DiagramDrawOptions }> = [];
  window.studioDiagramDrawers!.push(drawer(draws));
  await settle();
  assert.deepEqual(draws, [{ source: "SRC", options: { dark: false, options: {} } }]);
  assert.equal(state(diagram), "rendered");
  const image = diagram.querySelector("img")!;
  assert.equal(image.getAttribute("class"), "myst-diagram-image");
  assert.equal(image.getAttribute("alt"), "A described drawing");
  assert.equal(image.getAttribute("src"), `data:image/svg+xml;charset=utf-8,${encodeURIComponent(SVG)}`);
  assert.equal(document.querySelectorAll(".myst-diagram").length, 1);
});

test("a drawer queued before the runtime is taken up, and the alternative text falls back to the label", async () => {
  const { window, run, figure } = setup();
  const diagram = figure("sketch", "SRC");
  const draws: Array<{ source: string; options: DiagramDrawOptions }> = [];
  window.studioDiagramDrawers = [drawer(draws)];
  run();
  await settle();
  assert.equal(draws.length, 1);
  assert.equal(diagram.querySelector("img")!.getAttribute("alt"), "sketch diagram");
});

// A kind's own option reaches `draw` and is part of the key a drawing is kept under.
// @tests_req SwRS-MDOKFSTUDIO-DIAG-034#S1
test("the kind's options reach draw and change the cache key; a same key draws once", async () => {
  const { window, run, figure } = setup();
  const bold = figure("sketch", "SRC", { "data-diagram-options": '{"style":"bold"}' });
  const plain = figure("sketch", "SRC", { "data-diagram-options": '{"style":"plain"}' });
  const again = figure("sketch", "SRC", { "data-diagram-options": '{"style":"bold"}' });
  run();
  const draws: Array<{ source: string; options: DiagramDrawOptions }> = [];
  window.studioDiagramDrawers!.push(drawer(draws));
  await settle();
  assert.deepEqual(draws.map((draw) => draw.options.options), [{ style: "bold" }, { style: "plain" }], "the third diagram reuses the first drawing");
  assert.deepEqual([bold, plain, again].map(state), ["rendered", "rendered", "rendered"]);
});

test("a theme change draws a drawing again with the new theme, and nothing else does", async () => {
  const { window, run, figure } = setup();
  const diagram = figure("sketch", "SRC");
  run();
  const draws: Array<{ source: string; options: DiagramDrawOptions }> = [];
  window.studioDiagramDrawers!.push(drawer(draws));
  await settle();
  window.observers.forEach((observer) => observer());
  await settle();
  assert.equal(draws.length, 1, "an attribute change that leaves the theme as it was draws nothing");
  window.background = "rgb(0, 0, 0)";
  window.observers.forEach((observer) => observer());
  await settle();
  assert.deepEqual(draws.map((draw) => draw.options.dark), [false, true]);
  assert.equal(state(diagram), "rendered");
});

// The toolbar's button fades the colours: the computed background is still the old one when the
// theme attribute changes, and the end of the fade only takes the switching mark back.
// @tests_req SwRS-MDOKFSTUDIO-DIAG-031#S2
test("after the toolbar's theme switch a drawing is drawn again once the colours have faded", async () => {
  const { document, window, run, figure } = setup();
  figure("sketch", "SRC");
  run();
  const draws: Array<{ source: string; options: DiagramDrawOptions }> = [];
  window.studioDiagramDrawers!.push(drawer(draws));
  await settle();
  window.changeAttribute(document, THEME_SWITCHING, "true");
  window.changeAttribute(document, "data-sphinx-preview-theme-mode", "dark");
  await settle();
  assert.equal(draws.length, 1, "nothing is drawn while the colours fade");
  window.background = "rgb(0, 0, 0)";
  window.changeAttribute(document, THEME_SWITCHING, null);
  await settle();
  assert.deepEqual(draws.map((draw) => draw.options.dark), [false, true]);
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-031#S2
test("a drawing pass while the colours fade does not hide the theme change from the drawings made before", async () => {
  const { document, window, run, figure } = setup();
  figure("sketch", "ONE");
  run();
  const draws: Array<{ source: string; options: DiagramDrawOptions }> = [];
  window.studioDiagramDrawers!.push(drawer(draws));
  await settle();
  window.changeAttribute(document, THEME_SWITCHING, "true");
  window.background = "rgb(0, 0, 0)";
  // A content patch in the middle of the fade: only its new block is drawn by that pass.
  const added = figure("sketch", "TWO").parentNode;
  document.fire("studio:content-replaced", { detail: { roots: [added] } });
  await settle();
  window.changeAttribute(document, THEME_SWITCHING, null);
  await settle();
  assert.deepEqual(draws.map((draw) => [draw.source, draw.options.dark]), [["ONE", false], ["TWO", true], ["ONE", true]]);
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-031#S2
test("a second theme click within the fade leaves no drawing made during the fade in the other variant", async () => {
  const { document, window, run, figure } = setup();
  figure("sketch", "ONE");
  run();
  const draws: Array<{ source: string; options: DiagramDrawOptions }> = [];
  window.studioDiagramDrawers!.push(drawer(draws));
  await settle();
  window.changeAttribute(document, THEME_SWITCHING, "true");
  window.background = "rgb(0, 0, 0)";
  const added = figure("sketch", "TWO").parentNode;
  document.fire("studio:content-replaced", { detail: { roots: [added] } });
  await settle();
  // The second click, before the fade ended: the page ends on the theme it started from.
  window.background = "rgb(255, 255, 255)";
  window.changeAttribute(document, THEME_SWITCHING, null);
  await settle();
  assert.deepEqual(draws.map((draw) => [draw.source, draw.options.dark]), [["ONE", false], ["TWO", true], ["TWO", false]]);
});

test("a new element with the source of an earlier drawing reuses it, a changed source draws again", async () => {
  const { document, window, run, figure } = setup();
  const first = figure("sketch", "ONE");
  run();
  const draws: Array<{ source: string; options: DiagramDrawOptions }> = [];
  window.studioDiagramDrawers!.push(drawer(draws));
  await settle();
  const src = first.querySelector("img")!.getAttribute("src");
  first.parentNode!.parentNode!.removeChild(first.parentNode!);
  const same = figure("sketch", "ONE");
  const changed = figure("sketch", "TWO");
  document.fire("studio:content-replaced");
  await settle();
  assert.deepEqual(draws.map((draw) => draw.source), ["ONE", "TWO"], "the unchanged source is not drawn again");
  assert.equal(same.querySelector("img")!.getAttribute("src"), src);
  assert.equal(state(changed), "rendered");
});

test("a drawing that fails shows the error in place, with the reason, and the next diagram is still drawn", async () => {
  const { window, run, figure } = setup();
  const bad = figure("sketch", "BAD");
  const good = figure("sketch", "GOOD");
  run();
  const draws: Array<{ source: string; options: DiagramDrawOptions }> = [];
  window.studioDiagramDrawers!.push(drawer(draws, "sketch", (source) => {
    if (source === "BAD") throw new Error("the drawer says no");
    return SVG;
  }));
  await settle();
  assert.equal(state(bad), "error");
  const box = bad.querySelector(".myst-diagram-error")!;
  assert.equal(box.querySelector("p")!.textContent, "Unable to render Sketch diagram. Its source remains available below.");
  assert.equal(box.querySelector("summary")!.textContent, "Show the error");
  assert.equal(box.querySelector("pre")!.textContent, "the drawer says no");
  assert.equal(state(good), "rendered");
});

test("with no drawer, the failure of the kind's script says the renderer is not available, and a late drawer draws", async () => {
  const { document, window, run, figure } = setup();
  const script = document.add("script", { "data-sphinx-preview-sketch-renderer": "" }, document.body);
  const diagram = figure("sketch", "SRC");
  run();
  await settle();
  assert.equal(state(diagram), "pending", "nothing is said before an event: no timer decides");
  for (const listener of script.listeners.get("error") ?? []) listener({});
  await settle();
  assert.equal(state(diagram), "unavailable");
  assert.equal(diagram.querySelector("p")!.textContent, "The Sketch renderer is not available. Its source remains available below.");
  assert.equal(diagram.querySelector("details"), null, "no reason is shown: nothing failed to draw");
  const draws: Array<{ source: string; options: DiagramDrawOptions }> = [];
  window.studioDiagramDrawers!.push(drawer(draws));
  await settle();
  assert.equal(state(diagram), "rendered");
  assert.deepEqual(draws.map((draw) => draw.source), ["SRC"]);
});

test("the end of the page load without a drawer says the renderer is not available", async () => {
  const { window, run, figure } = setup();
  const diagram = figure("sketch", "SRC");
  run();
  await settle();
  assert.equal(state(diagram), "pending");
  for (const listener of window.listeners.get("load") ?? []) listener({});
  await settle();
  assert.equal(state(diagram), "unavailable");

  const loaded = setup([SKETCH_KIND], "complete");
  const late = loaded.figure("sketch", "SRC");
  loaded.run();
  await settle();
  assert.equal(state(late), "unavailable", "a page already loaded does not wait for an event that is past");
});

test("a diagram of another kind is not touched by a drawer that is not its own", async () => {
  const { window, run, figure } = setup([SKETCH_KIND, { ...MERMAID_LIKE_KIND, id: "other" }]);
  const sketch = figure("sketch", "S");
  const other = figure("other", "O");
  run();
  const draws: Array<{ source: string; options: DiagramDrawOptions }> = [];
  window.studioDiagramDrawers!.push(drawer(draws));
  await settle();
  assert.deepEqual(draws.map((draw) => draw.source), ["S"]);
  assert.equal(state(sketch), "rendered");
  assert.equal(state(other), "pending");
});

test("a kind with its own page module is left alone: no queue, no state, no unavailable, no error", async () => {
  const { document, window, run, figure } = setup([OWN_KIND], "complete");
  const script = document.add("script", { "data-sphinx-preview-own-renderer": "" }, document.body);
  const diagram = figure("own", "SRC");
  run();
  for (const listener of script.listeners.get("error") ?? []) listener({});
  for (const listener of window.listeners.get("load") ?? []) listener({});
  document.fire("studio:content-replaced");
  await settle();
  assert.equal(window.studioDiagramDrawers, undefined, "no drawer queue is made");
  assert.deepEqual(window.observers, [], "no observer is made");
  assert.equal(window.listeners.size, 0);
  assert.equal(state(diagram), null);
  assert.equal(diagram.textContent, "SRC");
  assert.equal(diagram.querySelector(".myst-diagram-error"), null);
});

// The four kinds that draw in their own page module are never touched by the runtime's "renderer
// is not available" message, whatever their script and the page load do.
// @tests_req SwRS-MDOKFSTUDIO-DIAG-028#S1
test("the shipped Mermaid, PlantUML and Vega kinds are left alone by a window load with no drawer and a failed script", async () => {
  const { document, window, run, figure } = setup([...diagramKinds()]);
  const scripts = ["data-sphinx-preview-mermaid", "data-sphinx-preview-plantuml", "data-sphinx-preview-vega"]
    .map((attribute) => document.add("script", { [attribute]: "" }, document.body));
  const own = ["mermaid", "plantuml", "vega-lite", "vega"].map((kind) => figure(kind, `source of ${kind}`));
  const drawn = figure("excalidraw", "{}");
  run();
  for (const script of scripts) for (const listener of script.listeners.get("error") ?? []) listener({});
  for (const listener of window.listeners.get("load") ?? []) listener({});
  await settle();
  for (const diagram of own) {
    const kind = diagram.getAttribute("data-diagram-kind");
    assert.notEqual(state(diagram), "unavailable", `${kind} is not marked unavailable`);
    assert.equal(state(diagram), null, `${kind} has no state of the runtime`);
    assert.equal(diagram.querySelector(".myst-diagram-error"), null, `${kind} has no error display`);
    assert.equal(diagram.textContent, `source of ${kind}`, `${kind} keeps its source`);
  }
  assert.equal(state(drawn), "unavailable", "a kind the runtime draws, with no drawer, is still told apart");
});

test("a drawn diagram takes its width: on the figure when it floats, on the picture otherwise", async () => {
  const { document, window, run, figure } = setup();
  const inline = figure("sketch", "A", { "data-okf-width": "50%" });
  const floating = figure("sketch", "B", { "data-okf-width": "200" }, "align-right");
  run();
  window.studioDiagramDrawers!.push(drawer([]));
  await settle();
  const inlineImage = inline.querySelector("img")!;
  assert.equal(inlineImage.getAttribute("data-okf-width"), "50%");
  assert.equal(inlineImage.styles.get("width"), "50%");
  const holder = floating.parentNode as FakeElement;
  assert.equal(holder.styles.get("width"), "200px");
  assert.equal(floating.querySelector("img")!.styles.get("width"), undefined);

  const svg = document.add("svg", {}, inline, undefined);
  sizeDrawnDiagram(inline as unknown as Element, svg as unknown as Element);
  assert.equal(svg.getAttribute("data-okf-width"), "50%");
  assert.equal(svg.styles.get("width"), "50%", "an inline SVG inside the diagram element is sized too");
});

// @tests_req SwRS-MDOKFSTUDIO-DIAG-034#S3
test("an inline svg in a floating figure takes the width on the figure, as a drawn picture does", async () => {
  const { document, window, run, figure } = setup();
  const floating = figure("sketch", "C", { "data-okf-width": "40%" }, "align-right");
  run();
  window.studioDiagramDrawers!.push(drawer([]));
  await settle();
  const holder = floating.parentNode as FakeElement;
  const image = floating.querySelector("img")!;
  assert.equal(holder.styles.get("width"), "40%");
  assert.equal(image.styles.get("width"), undefined, "the picture fills the figure, it is not sized itself");

  const svg = document.add("svg", {}, floating, undefined);
  holder.styles.delete("width");
  sizeDrawnDiagram(floating as unknown as Element, svg as unknown as Element);
  assert.equal(svg.getAttribute("data-okf-width"), "40%");
  assert.equal(holder.styles.get("width"), "40%", "the figure takes the width");
  assert.equal(svg.styles.get("width"), undefined, "the inline svg fills the figure, it is not sized itself");
});

test("a theme change on a page with no diagrams does not read computed body styles", async () => {
  const { window, run } = setup();
  let computedStyleCalls = 0;
  window.getComputedStyle = () => {
    computedStyleCalls += 1;
    return { backgroundColor: window.background };
  };
  run();
  window.background = "rgb(0, 0, 0)";
  window.observers.forEach((observer) => observer());
  await settle();
  assert.equal(computedStyleCalls, 0, "no forced style recalculation when the page has no diagrams");
});

test("a diagram added after a theme change on a page without one is drawn in the current theme", async () => {
  const { document, window, run, figure } = setup();
  run();
  const draws: Array<{ source: string; options: DiagramDrawOptions }> = [];
  window.studioDiagramDrawers!.push(drawer(draws));
  window.background = "rgb(0, 0, 0)";
  window.observers.forEach((observer) => observer());
  await settle();
  figure("sketch", "a");
  document.fire("studio:content-replaced");
  await settle();
  assert.deepEqual(draws.map((draw) => draw.options.dark), [true]);
});
