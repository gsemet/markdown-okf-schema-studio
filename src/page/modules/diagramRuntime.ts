/**
 * The page runtime of the diagram kinds the common renderer draws (`ownPageModule: false`): a
 * kind's bundle hands over one `draw` function, and this module does the rest — finds the diagrams,
 * draws them in a queue, keeps the drawings by source and theme, shows each as an image, shows the
 * error or the missing renderer in place, and sizes the drawing.
 */
import { type DiagramKindDescriptor, diagramKinds } from "../../core/render/diagramKinds";
import { createDiagramScheduler, type DiagramScheduler } from "./diagramQueue";
import { sizeDrawnDiagram } from "./figureSizes";
import { createMermaidCache } from "./mermaidCache";
import { watchPreviewTheme } from "./motion";
import { replacedElements } from "./replacedRoots";
import { isDarkBackground } from "./plantumlDiagram";

/** What a drawing is asked for. */
export interface DiagramDrawOptions {
  readonly dark: boolean;
  /** The kind's own options the writer gave ({} if none). */
  readonly options: Readonly<Record<string, string>>;
}

/**
 * What a kind's bundle registers, whatever the load order:
 * `(globalThis.studioDiagramDrawers ??= []).push(drawer)`.
 */
export interface DiagramDrawer {
  /** The descriptor id. */
  readonly kind: string;
  /** A complete SVG document of the source. */
  draw(source: string, options: DiagramDrawOptions): Promise<string>;
}

type DrawerHost = Window & typeof globalThis & { studioDiagramDrawers?: DiagramDrawer[] };

// Kept here for the callers of the runtime; it lives in `figureSizes.ts` so that a kind's own page
// bundle (Mermaid, PlantUML, Vega) can size its drawing without loading the runtime.
export { sizeDrawnDiagram };

/** Replaces what the diagram element holds and says in which state that leaves it. */
function show(diagram: Element, content: Element, state: "rendered" | "error" | "unavailable"): void {
  diagram.textContent = "";
  diagram.appendChild(content);
  diagram.setAttribute("data-render-state", state);
}

function showImage(diagram: Element, source: string): void {
  const image = diagram.ownerDocument.createElement("img");
  image.setAttribute("class", "myst-diagram-image");
  image.setAttribute("alt", diagram.getAttribute("data-diagram-alt") || diagram.getAttribute("aria-label") || "");
  image.setAttribute("src", source);
  show(diagram, image, "rendered");
  sizeDrawnDiagram(diagram, image);
}

// @implements_req SwRS-MDOKFSTUDIO-DIAG-032
function showProblem(diagram: Element, state: "error" | "unavailable", text: string, reason?: string): void {
  const document = diagram.ownerDocument;
  const create = (tag: string, content?: string, className?: string): Element => {
    const element = document.createElement(tag);
    if (className) element.setAttribute("class", className);
    if (content !== undefined) element.textContent = content;
    return element;
  };
  const box = create("div", undefined, "myst-diagram-error");
  box.appendChild(create("p", text));
  if (reason !== undefined) {
    const details = create("details", undefined, "myst-diagram-error-details");
    details.appendChild(create("summary", "Show the error"));
    details.appendChild(create("pre", reason));
    box.appendChild(details);
  }
  show(diagram, box, state);
}

/**
 * Draws the diagrams of `kinds` that have no page module of their own, now and after every content
 * update and theme change. Does nothing when there is no such kind.
 */
export function installDiagramRuntime(
  document: Document,
  window: Window & typeof globalThis,
  kinds: readonly DiagramKindDescriptor[] = diagramKinds(),
): void {
  const drawn = kinds.filter((kind) => !kind.ownPageModule);
  if (drawn.length === 0) return;
  const drawers = new Map<string, DiagramDrawer>();
  // The kinds whose renderer did not come: their diagrams say so until a drawer registers.
  const missing = new Set<string>();
  // One viewport-first cooperative scheduler per kind: a slow renderer holds back its own kind only.
  const schedulers = new Map<string, DiagramScheduler<Element>>();
  const sources = new WeakMap<Element, string>();
  const drawnKeys = new WeakMap<Element, string>();
  const drawings = createMermaidCache();
  // Cached per drain turn so drawing 96 diagrams does not call getComputedStyle 96 times.
  let turnDark = false;
  // The lightness every drawing was last queued for, and whether a drawing turn has read the other since.
  let queuedDark: boolean | undefined;
  let drewOtherLightness = false;

  const readDark = (): boolean => {
    turnDark = isDarkBackground(window.getComputedStyle(document.body).backgroundColor);
    return turnDark;
  };

// @implements_req SwRS-MDOKFSTUDIO-DIAG-031
  const draw = async (kind: DiagramKindDescriptor, diagram: Element): Promise<void> => {
    const drawer = drawers.get(kind.id);
    if (!drawer) {
      if (missing.has(kind.id) && diagram.getAttribute("data-render-state") === "pending") {
        showProblem(diagram, "unavailable",
          `The ${kind.label} renderer is not available. Its source remains available below.`);
      }
      return;
    }
    const source = sources.get(diagram) ?? diagram.textContent ?? "";
    sources.set(diagram, source);
    const dark = turnDark;
    const options = diagram.getAttribute("data-diagram-options") ?? "";
    const key = JSON.stringify([kind.id, dark, options, source]);
    const plan = drawings.plan(drawnKeys.get(diagram), key);
    if (plan.action === "keep") return;
    drawnKeys.set(diagram, key);
    if (plan.action === "reuse") {
      showImage(diagram, plan.image);
      return;
    }
    try {
      const svg = await drawer.draw(source, {
        dark,
        options: JSON.parse(options || "{}") as Record<string, string>,
      });
      const image = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
      drawings.store(key, image);
      showImage(diagram, image);
    } catch (error) {
      showProblem(diagram, "error", `Unable to render ${kind.label} diagram. Its source remains available below.`,
        error instanceof Error ? error.message : String(error));
    }
  };

  const schedulerFor = (kind: DiagramKindDescriptor): DiagramScheduler<Element> => {
    let scheduler = schedulers.get(kind.id);
    if (!scheduler) {
      scheduler = createDiagramScheduler<Element>({
        document,
        window,
        // The first turn records the theme; after that only a theme change does, so a drawing pass
        // that runs while the colours fade cannot hide the change from the diagrams drawn before,
        // nor keep its own drawing when the fade goes back to the theme it left.
        beforeTurn: () => {
          const dark = readDark();
          queuedDark ??= dark;
          drewOtherLightness ||= dark !== queuedDark;
        },
        draw: (diagram) => draw(kind, diagram),
      });
      schedulers.set(kind.id, scheduler);
    }
    return scheduler;
  };

  const queueDraws = (kind: DiagramKindDescriptor, event?: Event): void => {
    // A patch of a delta names the blocks it made: the diagrams it kept are drawn and stay so.
    const diagrams = replacedElements<Element>(document, event, ".myst-diagram")
      .filter((diagram) => diagram.getAttribute("data-diagram-kind") === kind.id);
    if (diagrams.length === 0) return;
    const toQueue: Element[] = [];
    for (const diagram of diagrams) {
      const state = diagram.getAttribute("data-render-state");
      if (!state) {
        // Kept before anything replaces the element's text.
        sources.set(diagram, diagram.textContent ?? "");
        diagram.setAttribute("data-render-state", "pending");
      } else if (state === "unavailable" && drawers.has(kind.id)) {
        diagram.setAttribute("data-render-state", "pending");
      }
      toQueue.push(diagram);
    }
    schedulerFor(kind).enqueue(toQueue);
  };
  const queueAll = (event?: Event): void => drawn.forEach((kind) => queueDraws(kind, event));

  const markMissing = (kind: DiagramKindDescriptor): void => {
    if (drawers.has(kind.id)) return;
    missing.add(kind.id);
    queueDraws(kind);
  };

  const register = (drawer: DiagramDrawer): void => {
    drawers.set(drawer.kind, drawer);
    const kind = drawn.find((candidate) => candidate.id === drawer.kind);
    if (kind) queueDraws(kind);
  };

  const queued = ((window as DrawerHost).studioDiagramDrawers ??= []);
  queued.splice(0).forEach(register);
  queued.push = (...added) => {
    added.forEach(register);
    return 0;
  };
  queueAll();

  // A renderer that cannot come is told by an event, never by a delay: its script failed to load,
  // or the page finished loading (every script has run) without its drawer.
  const scripts = Array.from(document.querySelectorAll("script"));
  for (const kind of drawn) {
    const attribute = kind.script?.attribute;
    if (attribute === undefined) continue;
    scripts.filter((script) => script.hasAttribute(attribute))
      .forEach((script) => script.addEventListener("error", () => markMissing(kind)));
  }
  if (document.readyState === "complete") drawn.forEach(markMissing);
  else window.addEventListener("load", () => drawn.forEach(markMissing));

  document.addEventListener("studio:content-replaced", queueAll);
  if (typeof window.MutationObserver !== "undefined") {
    watchPreviewTheme(window.MutationObserver, document, () => {
      if (!document.querySelector(".myst-diagram")) return;
      const dark = readDark();
      if (!drewOtherLightness && dark === queuedDark) return;
      queuedDark = dark;
      drewOtherLightness = false;
      queueAll();
    });
  }
}
