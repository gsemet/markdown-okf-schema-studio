/**
 * Charts and diagrams take the theme's colours (CR-536): the five examples of the writing skill (a
 * Vega-Lite heatmap, a Vega treemap and tree, a Mermaid Sankey and treemap), in the light and dark
 * themes, in the exported HTML file and in Restricted Mode. The fixture is generated from the skill
 * (`gen-chart-theme`, generatedFixtures.ts); `check_chart_theme` reads the colours from the drawn SVG.
 */

import { WIDE, type ScenarioDefinition } from "./scenarioAssertions";
import type { ContentAssertion } from "./scenarios";

const CHART_THEME_ASSERTIONS: ContentAssertion[] = [
  { message: "the three Vega charts are drawn", selector: ".myst-vega-diagram[data-render-state='rendered'] .myst-vega-view svg", count: 3, visible: true },
  { message: "the Sankey and the treemap are drawn as images", selector: ".myst-mermaid-diagram[data-render-state='rendered'] img.myst-mermaid-image", count: 2, visible: true },
  { message: "no chart or diagram shows an error", selector: ".myst-vega-diagram[data-render-state='error'], .myst-mermaid-diagram[data-render-state='error'], .myst-mermaid-error", count: 0 },
];

const COMMON = {
  fixture: "gen-chart-theme",
  ...WIDE,
  scroll: { kind: "top" as const },
  fullPage: true,
  contentAssertions: CHART_THEME_ASSERTIONS,
  chartThemeChecks: true as const,
};

export const CHART_THEME_SCENARIOS: ScenarioDefinition[] = [
  {
    // @tests_req SwRS-MDOKFSTUDIO-DIAG-022#S1
    // @tests_req SwRS-MDOKFSTUDIO-DIAG-002#S6
    // @tests_req SwRS-MDOKFSTUDIO-DIAG-002#S7
    id: "diagrams/v27-chart-theme-light-900",
    theme: "light",
    ...COMMON,
    description: "Light theme, 900 px pane: the examples of the writing skill draw in the theme's colours: the heatmap runs from the low end of its ramp to "
      + "the accent with a matching legend, the treemaps are not near-black, the Sankey holds no Tableau10 colour, and the tree's links are muted and reach their nodes, its labels in the text colour.",
  },
  {
    // @tests_req SwRS-MDOKFSTUDIO-DIAG-022#S1
    // @tests_req SwRS-MDOKFSTUDIO-DIAG-002#S6
    // @tests_req SwRS-MDOKFSTUDIO-DIAG-002#S7
    id: "diagrams/v28-chart-theme-dark-900",
    theme: "dark",
    ...COMMON,
    description: "Dark theme, 900 px pane: the examples of the writing skill draw in the theme's colours: the heatmap runs from the low end of its ramp to "
      + "the accent with a matching legend, the treemaps are not near-black, the Sankey holds no Tableau10 colour, and the tree's links are muted and reach their nodes, its labels in the text colour.",
  },
  {
    // @tests_req SwRS-MDOKFSTUDIO-DIAG-027#S1
    // @tests_req SwRS-MDOKFSTUDIO-DIAG-022#S1
    id: "diagrams/v29-chart-theme-export-html-dark-900",
    theme: "dark",
    ...COMMON,
    // The page itself shows its top only: the step of the exported file is the whole page (a full-page shot of the
    // preview would be the same image as the dark scenario's).
    fullPage: false,
    exportHtml: true as const,
    description: "Dark theme, 900 px pane, and the exported file opened with JavaScript off: the heatmap legend gradient refers to a gradient of the file "
      + "and runs from the low end of the ramp to the accent, the treemap is not near-black, the Sankey holds no Tableau10 colour and the tree's links and labels are as in the preview.",
  },
  {
    // @tests_req SwRS-MDOKFSTUDIO-DIAG-022#S1
    // @tests_req SwRS-MDOKFSTUDIO-DIAG-002#S6
    // @tests_req SwRS-MDOKFSTUDIO-DIAG-002#S7
    id: "diagrams/v30-chart-theme-restricted-light-900",
    theme: "light",
    ...COMMON,
    // Scrolled to the Mermaid figures, so the image differs from the trusted light scenario's full-page shot.
    scroll: { kind: "selector" as const, value: ".myst-mermaid-figure" },
    fullPage: false,
    render: { trusted: false as const, restrictedReads: true as const },
    description: "Light theme, 900 px pane, Restricted Mode (untrusted workspace, restricted reads): the examples of the writing skill still draw "
      + "in the theme's colours, as in a trusted workspace.",
  },
];
