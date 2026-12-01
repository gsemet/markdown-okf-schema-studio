/**
 * Excalidraw drawings (CR 527): a fence and a directive with options are drawn natively in the
 * preview as pictures that follow the theme, with the drawing's fonts, and a scene that cannot be
 * drawn shows its reason with the source kept below it.
 */

import { WIDE, type ScenarioDefinition } from "./scenarioAssertions";
import type { ContentAssertion } from "./scenarios";

const THEMES = [
  ["v23", "cream", "light", "Cream"],
  ["v24", "dark", "dark", "Dark"],
] as const;

const BROKEN_THEMES = [
  ["v25", "cream", "light", "Cream"],
  ["v26", "dark", "dark", "Dark"],
] as const;

const BROKEN_ASSERTIONS: ContentAssertion[] = [
  { message: "a scene that is not valid JSON shows one error naming the reason", selector: "main .myst-excalidraw-diagram[data-render-state='error'] .myst-diagram-error", count: 1, visible: true },
  { message: "the source of the scene is shown below the error", selector: "main .myst-excalidraw-figure details.myst-diagram-source", count: 1, visible: true },
  { message: "the text after the drawing stays readable", selector: "main p", text: "Text after the broken drawing stays readable." },
];

const DRAWN_ASSERTIONS: ContentAssertion[] = [
  { message: "the fence and the directive are two drawn pictures", selector: "main .myst-excalidraw-diagram[data-render-state='rendered'] > img", count: 2, visible: true },
  { message: "no drawing is left as a code block or an error", selector: "main .myst-diagram-error, main pre.myst-excalidraw-source", count: 0 },
  { message: "the caption of the directive is shown under its drawing", selector: "main figure.myst-excalidraw-figure figcaption", text: "A drawing with its caption" },
  {
    message: "each picture is an SVG image that carries the drawing's fonts as data",
    selector: "main .myst-excalidraw-diagram > img",
    expr: "[...document.querySelectorAll('main .myst-excalidraw-diagram > img')].every((image) => image.src.startsWith('data:image/svg+xml'))",
  },
  {
    message: "the directive's width option sets its picture to 60 % of the column",
    selector: "main figure.myst-excalidraw-figure.align-center .myst-excalidraw-diagram > img",
    expr: "(() => { const image = document.querySelector('main figure.myst-excalidraw-figure.align-center .myst-excalidraw-diagram > img'); "
      + "const column = image.closest('figure').getBoundingClientRect().width; return Math.abs(image.getBoundingClientRect().width - column * 0.6) < 2; })()",
  },
];

export const EXCALIDRAW_SCENARIOS: ScenarioDefinition[] = [
  ...THEMES.map(([version, mode, theme, label]) => ({
    // @tests_req SwRS-MDOKFSTUDIO-DIAG-130#S1
    // @tests_req SwRS-MDOKFSTUDIO-DIAG-131#S1
    // @tests_req SwRS-MDOKFSTUDIO-DIAG-132#S1
    id: `diagrams/${version}-excalidraw-${mode}-900`,
    fixture: "100-excalidraw",
    theme,
    previewThemeMode: mode,
    ...WIDE,
    scroll: { kind: "top" as const },
    contentAssertions: DRAWN_ASSERTIONS,
    description: `${label} theme, 900 px pane: an excalidraw fence and a directive with a caption and a width `
      + "are drawn natively as two pictures with the drawing's fonts.",
  })),
  ...BROKEN_THEMES.map(([version, mode, theme, label]) => ({
    // @tests_req SwRS-MDOKFSTUDIO-DIAG-133#S1
    id: `diagrams/${version}-excalidraw-broken-${mode}-900`,
    fixture: "101-excalidraw-broken",
    theme,
    previewThemeMode: mode,
    ...WIDE,
    scroll: { kind: "top" as const },
    contentAssertions: BROKEN_ASSERTIONS,
    description: `${label} theme, 900 px pane: an excalidraw fence whose scene is not valid JSON shows one error with its reason and keeps its source.`,
  })),
];
