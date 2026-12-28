import { MERMAID_DISPLAY_SCALE, MERMAID_FONT_FAMILY, MERMAID_FONT_SIZE, MERMAID_SEQUENCE_FONT_SIZE } from "../../core/render/mermaidFont";
import { chartCategories, chartThemeFrom, labelColourOn } from "./chartTheme";
import { authorFontSize } from "./mermaidAuthorSize";
import { createDiagramScheduler } from "./diagramQueue";
import { replacedElements } from "./replacedRoots";
import { watchPreviewTheme } from "./motion";
import { displaySize } from "./mermaidDisplaySize";
import { createMermaidCache, diagramKey } from "./mermaidCache";
import { showMermaidError } from "./mermaidError";
import { sizeDrawnDiagram } from "./figureSizes";
import { diagramSizing } from "./mermaidSizing";
import { fitSequenceNotes } from "./mermaidSequenceNotes";
import { ganttThemeVariables, repaintMermaidSvg, treemapThemeVariables } from "./mermaidTheme";

const CSS_SYSTEM_COLOR_KEYWORDS = new Set([
  "accentcolor",
  "accentcolortext",
  "activeborder",
  "activetext",
  "buttonborder",
  "buttonface",
  "buttontext",
  "canvas",
  "canvastext",
  "field",
  "fieldtext",
  "graytext",
  "highlight",
  "highlighttext",
  "inactiveborder",
  "inactivecaption",
  "inactivecaptiontext",
  "linktext",
  "mark",
  "marktext",
  "menu",
  "menutext",
  "scrollbar",
  "selecteditem",
  "selecteditemtext",
  "visitedtext",
  "window",
  "windowframe",
  "windowtext",
]);

function themeVariable(name: string, fallback: string): string {
  const value = getComputedStyle(document.body).getPropertyValue(name).trim();
  return value && !CSS_SYSTEM_COLOR_KEYWORDS.has(value.toLowerCase()) ? value : fallback;
}

/**
 * The background colour of the preview theme, as the browser computes a colour (`rgb()`), which is
 * what `chartThemeFrom` reads. Forced colours (Windows high contrast) replace the body's one with the
 * system's, while the picture keeps the theme's colours: the theme variable is then computed on an
 * element they leave alone, so the browser parses it whatever its form (`#rrggbb`, `#rgb`, a name).
 */
function pageBackground(): string {
  const computed = getComputedStyle(document.body).backgroundColor;
  const forced = typeof matchMedia === "function" && matchMedia("(forced-colors: active)").matches;
  const variable = forced ? themeVariable("--studio-editor-background", "") : "";
  if (!variable) return computed;
  const probe = document.body.appendChild(document.createElement("div"));
  probe.style.forcedColorAdjust = "none";
  probe.style.backgroundColor = variable;
  const parsed = getComputedStyle(probe).backgroundColor;
  probe.remove();
  return parsed;
}

function normalizeSvgForDataImage(svg: string): string {
  return svg.replace(/<br>/gu, "<br />");
}

/** The shadow colour under a node when the theme gives none (`--studio-widget-shadow`). */
const SHADOW_FALLBACK = "rgba(0, 0, 0, 0.2)";

const diagramSelector = ".myst-mermaid-diagram";
const diagrams = Array.from(document.querySelectorAll<HTMLElement>(diagramSelector));
// Mermaid ids must be unique across every render of the page, including renders of replaced content.
let diagramCounter = 0;
const diagramSources = new WeakMap<HTMLElement, string>();
// The key (theme and source) each diagram node was last drawn with, and the drawings by key
// (PERF-07): unchanged diagrams are not drawn again by a content update or an attribute change.
const drawnKeys = new WeakMap<HTMLElement, string>();
const drawings = createMermaidCache();
let initializedTheme: string | undefined;

// The layout engine and the two plugins are chunks of their own, registered before the first
// drawing. Each loads its engine only when a diagram needs it.
// @implements_req SwRS-MDOKFSTUDIO-DIAG-001
const mermaidReady = Promise.all([
  import("mermaid"),
  import("@mermaid-js/layout-elk"),
  import("@mermaid-js/plugin-hand-drawn/loader"),
  import("@mermaid-js/plugin-math"),
]).then(async ([{ default: mermaid }, { default: elkLayouts }, { handDrawnLoader }, { math }]) => {
  mermaid.registerLayoutLoaders(elkLayouts);
  await mermaid.registerPlugins([handDrawnLoader, math]);
  const sizing = diagramSizing() as NonNullable<Parameters<typeof mermaid.initialize>[0]>;

  const readThemeState = () => {
    // Mermaid measures the labels on a canvas of the page and the picture is an SVG image: both use
    // the same pinned system font and size (mermaidFont.ts), not the page font.
    // @implements_req SwRS-MDOKFSTUDIO-DIAG-002
    const theme = chartThemeFrom((name) => themeVariable(name, ""), pageBackground());
    const categories = chartCategories(theme);
    const scaleColours: Record<string, string> = {};
    for (let index = 0; index < 12; index += 1) {
      const colour = categories[index % categories.length]!;
      scaleColours[`cScale${index}`] = colour;
      scaleColours[`cScalePeer${index}`] = colour;
      scaleColours[`cScaleLabel${index}`] = labelColourOn(colour, theme);
    }
    const themeVariables = {
      background: "transparent",
      primaryColor: themeVariable("--studio-textCodeBlock-background", "#f0f0f0"),
      primaryTextColor: themeVariable("--studio-editor-foreground", "#1f1f1f"),
      primaryBorderColor: themeVariable("--sphinx-preview-border", "#808080"),
      lineColor: themeVariable("--studio-editor-foreground", "#1f1f1f"),
      secondaryColor: themeVariable("--studio-textBlockQuote-background", "#f0f0f0"),
      tertiaryColor: themeVariable("--studio-editor-background", "#ffffff"),
      // Mermaid lightens `primaryColor` for the odd attribute rows of an entity: on a dark page that
      // gives a light grey row whose text cannot be read.
      ...(theme.dark ? { rowOdd: themeVariable("--studio-editor-background", "#ffffff") } : {}),
      // Mermaid fills the circle of an optional relationship white: it takes the fill of the entities.
      erMarkerFill: themeVariable("--studio-textCodeBlock-background", "#f0f0f0"),
      ...ganttThemeVariables(theme),
      ...scaleColours,
      edgeLabelBackground: theme.background,
      dropShadow: `drop-shadow(0px 1px 1px ${themeVariable("--studio-widget-shadow", SHADOW_FALLBACK)})`,
      fontFamily: MERMAID_FONT_FAMILY,
      fontSize: MERMAID_FONT_SIZE,
    };
    const themeInput = { ...themeVariables, sizing, displayScale: MERMAID_DISPLAY_SCALE };
    const themeKey = JSON.stringify(themeInput);
    return { theme, categories, themeVariables, themeKey };
  };

  let currentTheme = readThemeState();
  const ensureInitialized = (): void => {
    if (initializedTheme === currentTheme.themeKey) return;
    initializedTheme = currentTheme.themeKey;
    mermaid.initialize({
      ...sizing,
      startOnLoad: false,
      securityLevel: "strict",
      theme: "base",
      fontFamily: MERMAID_FONT_FAMILY,
      themeVariables: currentTheme.themeVariables,
    });
  };

  // @implements_req SwRS-MDOKFSTUDIO-DIAG-001
  // @implements_req SwRS-MDOKFSTUDIO-DIAG-034
  const showImage = (diagram: HTMLElement, src: string, scaled: boolean): void => {
    const image = document.createElement("img");
    image.className = "myst-mermaid-image";
    image.alt = diagram.getAttribute("data-diagram-alt") || "Mermaid diagram";
    image.src = src;
    const shown = scaled && !diagram.hasAttribute("data-okf-width") ? displaySize(src, MERMAID_DISPLAY_SCALE) : undefined;
    if (shown) {
      image.setAttribute("width", String(shown.width));
      image.setAttribute("height", String(shown.height));
    }
    diagram.replaceChildren(image);
    diagram.dataset.renderState = "rendered";
    sizeDrawnDiagram(diagram, image);
  };

  /**
   * The configuration of one drawing that its diagram type asks for. Mermaid's `detectType` throws
   * for a source it cannot tell: the drawing then says why.
   */
  // @implements_req SwRS-MDOKFSTUDIO-DIAG-002
  // @implements_req SwRS-MDOKFSTUDIO-DIAG-045
  const typeOptions = (source: string): Parameters<typeof mermaid.render>[2] => {
    let type: string | undefined;
    try {
      type = mermaid.detectType(source);
    } catch {
      return undefined;
    }
    if (type === "treemap") return { config: { themeVariables: treemapThemeVariables(currentTheme.theme.foreground) } };
    if (type === "sequence") return { config: { fontSize: MERMAID_SEQUENCE_FONT_SIZE } };
    return undefined;
  };

  // @implements_req SwRS-MDOKFSTUDIO-DIAG-003
  const drawOne = async (diagram: HTMLElement): Promise<void> => {
    const source = diagramSources.get(diagram) ?? diagram.textContent?.trim() ?? "";
    if (!source) return;
    diagramSources.set(diagram, source);
    const key = diagramKey({ themeKey: currentTheme.themeKey }, source);
    const plan = drawings.plan(diagram.dataset.renderState === undefined ? undefined : drawnKeys.get(diagram), key);
    if (plan.action === "keep") return;
    drawnKeys.set(diagram, key);
    const authorSize = authorFontSize(source);
    if (plan.action === "reuse") {
      showImage(diagram, plan.image, authorSize === undefined);
      return;
    }
    ensureInitialized();
    const id = `myst-mermaid-${diagramCounter}`;
    diagramCounter += 1;
    try {
      const rendered = await mermaid.render(id, source, typeOptions(source));
      const repainted = repaintMermaidSvg(fitSequenceNotes(normalizeSvgForDataImage(rendered.svg)), currentTheme.categories);
      const src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(repainted)}`;
      drawings.store(key, src);
      if (drawnKeys.get(diagram) === key) showImage(diagram, src, authorSize === undefined);
    } catch (err) {
      if (drawnKeys.get(diagram) !== key) return;
      showMermaidError(diagram, err instanceof Error ? err.message : String(err));
      diagram.dataset.renderState = "error";
    }
  };

  return {
    prepareTurn: async () => {
      await document.fonts?.ready;
      currentTheme = readThemeState();
    },
    drawOne,
  };
});

const pageWindow = (typeof window !== "undefined" ? window : globalThis) as Window & typeof globalThis;
const scheduler = createDiagramScheduler<HTMLElement>({
  document,
  window: pageWindow,
  parallelWithoutRaf: true,
  beforeTurn: async () => {
    const api = await mermaidReady;
    await api.prepareTurn();
  },
  draw: async (diagram) => {
    const api = await mermaidReady;
    await api.drawOne(diagram);
  },
});

scheduler.enqueue(diagrams);

document.addEventListener("studio:content-replaced", (event) => {
  scheduler.enqueue(() =>
    replacedElements<HTMLElement>(document, event, diagramSelector)
      .filter((diagram) => diagram.dataset.renderState === undefined),
  );
});

watchPreviewTheme(MutationObserver, document, () => {
  scheduler.enqueue(() => Array.from(document.querySelectorAll<HTMLElement>(diagramSelector)));
});
