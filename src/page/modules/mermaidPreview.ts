import { MERMAID_DISPLAY_SCALE, MERMAID_FONT_FAMILY, MERMAID_FONT_SIZE, MERMAID_MEASURE_CLASS } from "../../core/render/mermaidFont";
import { chartCategories, chartThemeFrom, labelColourOn } from "./chartTheme";
import { authorFontSize } from "./mermaidAuthorSize";
import { displaySize } from "./mermaidDisplaySize";
import { createMermaidCache, diagramKey } from "./mermaidCache";
import { showMermaidError } from "./mermaidError";
import { sizeDrawnDiagram } from "./figureSizes";
import { mermaidThemeCss, repaintMermaidSvg } from "./mermaidTheme";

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

// @implements_req SwRS-MDOKFSTUDIO-DIAG-001
/**
 * The spacings of a diagram drawn with no size of its own: about 60 % of Mermaid 12.4's defaults
 * (rounded up), per diagram type, so a diagram is compact by default (its label size is
 * `MERMAID_FONT_SIZE`, 14px). Mermaid's defaults, from its config schema:
 * - `flowchart`: `nodeSpacing` 50, `rankSpacing` 50, `padding` 15, `diagramPadding` 8;
 * - `state` and `class`: `nodeSpacing` 50 and `rankSpacing` 50 (a missing value is 50);
 * - `er`: `nodeSpacing` 140, `rankSpacing` 80, `entityPadding` 15, `diagramPadding` 20;
 * - `sequence`: `actorMargin` 50, `boxMargin` 10.
 * Mermaid 12.4's default `elk` layout ignores `nodeSpacing` and `rankSpacing` (it uses its own
 * 40px base) and its flowchart `padding` (the default look sizes nodes itself): these values take
 * effect where Mermaid reads them (the other layouts, `entityPadding`, `actorMargin`, `boxMargin`,
 * `diagramPadding`) and stay in the config so a diagram that sets its layout gets them too.
 * `diagramSizing` merges them per type with `useMaxWidth: false`. A diagram's own `%%{init}%%`
 * directive or front matter `config:` is merged over this by Mermaid at each draw, so a value the
 * author sets wins and the others keep these.
 */
const COMPACT_SPACINGS = {
  flowchart: { nodeSpacing: 30, rankSpacing: 30, padding: 8, diagramPadding: 5 },
  state: { nodeSpacing: 30, rankSpacing: 30 },
  class: { nodeSpacing: 30, rankSpacing: 30 },
  er: { nodeSpacing: 84, rankSpacing: 48, entityPadding: 9, diagramPadding: 12 },
  sequence: { actorMargin: 30, boxMargin: 6 },
} as const;

const mermaidReady = import("mermaid").then(({ default: mermaid }) => {
  // Every type that sizes itself by `useMaxWidth`, and every type with compact spacings (a type
  // Mermaid lists no `useMaxWidth` for still gets its spacings).
  const sizedTypes = new Set([
    ...Object.entries(mermaid.mermaidAPI.getConfig())
      .filter(([, config]) => config && typeof config === "object" && "useMaxWidth" in config)
      .map(([name]) => name),
    ...Object.keys(COMPACT_SPACINGS),
  ]);
  const diagramSizing = Object.fromEntries(
    [...sizedTypes].map((name) => [name, {
      useMaxWidth: false,
      ...COMPACT_SPACINGS[name as keyof typeof COMPACT_SPACINGS],
    }]),
  ) as NonNullable<Parameters<typeof mermaid.initialize>[0]>;

  const renderDiagrams = async (pending: readonly HTMLElement[]): Promise<void> => {
    // Mermaid measures label text while it draws, so wait for the page fonts: a label measured
    // with a fallback font gets a box that is too narrow for the font shown later.
    await document.fonts?.ready;
    // The labels are measured in the page and drawn in an SVG image: both use the same pinned
    // system font and size (mermaidFont.ts), not the page font, or the image cuts the labels.
    // @implements_req SwRS-MDOKFSTUDIO-DIAG-005
    const theme = chartThemeFrom((name) => themeVariable(name, ""), getComputedStyle(document.body).backgroundColor);
    const categories = chartCategories(theme);
    // The twelve scale colours of the palette diagrams (treemap, mindmap, timeline, kanban, radar):
    // the chart palette, repeated, each with the label colour that reads best on it.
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
      ...scaleColours,
      // An edge label sits on the page background, so it reads as no frame and covers the line
      // under its text (Mermaid's default is the secondary colour: a beige box).
      edgeLabelBackground: theme.background,
      // The shadow under a node: lighter than Mermaid's (one pixel down, one of blur), in the
      // theme's own shadow colour, as the preview's widgets use it.
      dropShadow: `drop-shadow(0px 1px 1px ${themeVariable("--studio-widget-shadow", SHADOW_FALLBACK)})`,
      fontFamily: MERMAID_FONT_FAMILY,
      fontSize: MERMAID_FONT_SIZE,
    };
    // Mermaid's theme, the diagram style sheet and the spacings are one input: all are in the keys
    // below, so a diagram drawn with other values is drawn again, never reused (DIAG-009).
    // The scale the picture is shown at is part of the input too, though it is applied when the image
    // is shown: a change of it is a change of what the reader sees.
    const themeInput = { ...themeVariables, themeCSS: mermaidThemeCss(theme.background), sizing: diagramSizing, displayScale: MERMAID_DISPLAY_SCALE };
    const themeKey = JSON.stringify(themeInput);
    const ensureInitialized = (): void => {
      if (initializedTheme === themeKey) return;
      initializedTheme = themeKey;
      mermaid.initialize({
        ...diagramSizing,
        startOnLoad: false,
        securityLevel: "strict",
        theme: "base",
        fontFamily: MERMAID_FONT_FAMILY,
        themeVariables,
        themeCSS: themeInput.themeCSS,
      });
    };

    // @implements_req SwRS-MDOKFSTUDIO-DIAG-001
    // @implements_req SwRS-MDOKFSTUDIO-DIAG-135
    const showImage = (diagram: HTMLElement, src: string, scaled: boolean): void => {
      const image = document.createElement("img");
      image.className = "myst-mermaid-image";
      image.alt = diagram.getAttribute("data-diagram-alt") || "Mermaid diagram";
      image.src = src;
      // A diagram drawn at the default label size is shown scaled down by one constant, so its text
      // reads at the effective size. The author's `:width:` sets the shown width itself (the page
      // sets it through the style, which beats these attributes), and a diagram that sets its own
      // label size is shown as drawn. `max-width: 100%` still caps a wide picture to the column.
      const shown = scaled && !diagram.hasAttribute("data-okf-width") ? displaySize(src, MERMAID_DISPLAY_SCALE) : undefined;
      if (shown) {
        image.setAttribute("width", String(shown.width));
        image.setAttribute("height", String(shown.height));
      }
      diagram.replaceChildren(image);
      diagram.dataset.renderState = "rendered";
      sizeDrawnDiagram(diagram, image);
    };

    // @implements_req SwRS-MDOKFSTUDIO-DIAG-009
    await Promise.all(pending.map(async (diagram) => {
      const source = diagramSources.get(diagram) ?? diagram.textContent?.trim() ?? "";
      if (!source) {
        return;
      }

      diagramSources.set(diagram, source);
      const key = diagramKey(themeInput, source);
      const plan = drawings.plan(diagram.dataset.renderState === undefined ? undefined : drawnKeys.get(diagram), key);
      if (plan.action === "keep") {
        return;
      }
      drawnKeys.set(diagram, key);
      const authorSize = authorFontSize(source);
      if (plan.action === "reuse") {
        showImage(diagram, plan.image, authorSize === undefined);
        return;
      }
      ensureInitialized();
      const id = `myst-mermaid-${diagramCounter}`;
      diagramCounter += 1;
      // Mermaid measures and draws in this element, which the page style sheet gives the font
      // and size of the image (`.myst-mermaid-measure`), then the element goes away.
      const measure = document.createElement("div");
      measure.className = MERMAID_MEASURE_CLASS;
      // A diagram that sets its own label size (an `init` directive or its front matter) is drawn
      // at that size, so it is measured at that size too, or its labels would be cut. The policy
      // allows a style set from script, not a style attribute.
      if (authorSize) measure.style.setProperty("font-size", authorSize);
      document.body.appendChild(measure);
      try {
        const rendered = await mermaid.render(id, source, measure);
        const repainted = repaintMermaidSvg(normalizeSvgForDataImage(rendered.svg), { categories, foreground: theme.foreground });
        const src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(repainted)}`;
        drawings.store(key, src);
        // Defence only: passes run one at a time on `renderQueue` and a pass plans each node once, so
        // the node's key cannot change while Mermaid draws. If passes ever ran in parallel, the
        // drawing would stay in the cache and only the drawing of the node's current key be shown.
        if (drawnKeys.get(diagram) === key) showImage(diagram, src, authorSize === undefined);
      } catch (err) {
        // Defence only, as above: the key cannot change while Mermaid draws.
        if (drawnKeys.get(diagram) !== key) return;
        showMermaidError(diagram, err instanceof Error ? err.message : String(err));
        diagram.dataset.renderState = "error";
      } finally {
        measure.remove();
      }
    }));
  };

  return renderDiagrams;
});

let renderQueue = mermaidReady.then((renderDiagrams) => renderDiagrams(diagrams));

document.addEventListener("studio:content-replaced", () => {
  renderQueue = renderQueue.then(async () => (await mermaidReady)(
    Array.from(document.querySelectorAll<HTMLElement>(diagramSelector))
      .filter((diagram) => diagram.dataset.renderState === undefined),
  ));
});

const themeObserver = new MutationObserver(() => {
  renderQueue = renderQueue.then(async () => (await mermaidReady)(
    Array.from(document.querySelectorAll<HTMLElement>(diagramSelector)),
  ));
});
themeObserver.observe(document.documentElement, {
  attributes: true,
  attributeFilter: ["data-sphinx-preview-theme-mode", "data-sphinx-preview-theme", "class", "style"],
});
themeObserver.observe(document.body, {
  attributes: true,
  attributeFilter: ["class", "style"],
});
