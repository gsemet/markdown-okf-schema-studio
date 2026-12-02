/**
 * One model for Mermaid, PlantUML and Vega (CR 528): a directive that names a diagram file and an
 * image link alone in its paragraph draw the file with the layout every kind shares (figure, caption,
 * alternative, width, link to the file); a file that cannot be read draws nothing and says why in the
 * same box for every kind, and a diagram that cannot be drawn keeps its source below its reason.
 */

import { shownSource, WIDE, type ScenarioDefinition } from "./scenarioAssertions";
import type { ContentAssertion } from "./scenarios";

const THEMES = [
  ["v35", "cream", "light", "Cream"],
  ["v36", "dark", "dark", "Dark"],
] as const;

const DIAGRAM = "main .myst-diagram[data-render-state='rendered']";

const ASSERTIONS: ContentAssertion[] = [
  { message: "the Mermaid file, the PlantUML link and the two chart forms are drawn", selector: DIAGRAM, count: 4, visible: true },
  { message: "each drawn file diagram is a link to its file, inside its figure", selector: "main figure.myst-diagram-figure a.myst-diagram-file[href]", count: 4 },
  {
    message: "the links name the Mermaid file, the PlantUML file and the chart file twice",
    selector: "main a.myst-diagram-file",
    expr: "[...document.querySelectorAll('main a.myst-diagram-file')].map((link) => link.getAttribute('data-sphinx-preview-navigation')).join(' ') "
      + "=== 'diagram-files/flow.mmd plantuml/sequence.puml diagram-files/bars.vl.json diagram-files/bars.vl.json'",
  },
  { message: "the caption of the Mermaid directive is shown under its diagram", selector: "main figure.myst-mermaid-figure figcaption", text: "A Mermaid file" },
  { message: "the caption of the chart directive is shown under its chart", selector: "main figure.myst-vega-figure figcaption", text: "A chart file" },
  {
    message: "the Mermaid picture says what the writer asked and takes 60 % of its width",
    selector: "main .myst-mermaid-diagram > img",
    expr: "(() => { const image = document.querySelector('main .myst-mermaid-diagram > img'); "
      + "return image.alt === 'A request goes from the client to the server' && image.style.width === '60%'; })()",
  },
  {
    message: "the PlantUML picture takes the text of the image link as its alternative",
    selector: "main .myst-plantuml-diagram > img",
    expr: "document.querySelector('main .myst-plantuml-diagram > img').alt === 'The sequence of a greeting'",
  },
  {
    message: "each chart is an image with a label: the writer's text for the link, the default for the directive",
    selector: "main .myst-vega-diagram svg",
    expr: "[...document.querySelectorAll('main .myst-vega-diagram svg')].map((svg) => svg.getAttribute('role') + ':' + svg.getAttribute('aria-label')).join('|') "
      + "=== 'img:Chart diagram|img:Bars by letter'",
  },
  { message: "the three files that cannot be read draw nothing and show one error box each", selector: "main .myst-diagram-file-error", count: 3, visible: true },
  {
    message: "each of the three boxes says its kind and the file it could not find",
    selector: "main .myst-diagram-file-message",
    expr: "[...document.querySelectorAll('main .myst-diagram-file-message')].map((message) => message.textContent.trim()).join('|') "
      + "=== 'Mermaid file not found: diagram-files/gone.mmd.|PlantUML file not found: diagram-files/gone.puml.|Chart file not found: diagram-files/gone.vl.json.'",
  },
  {
    message: "the three boxes share the error colour of every diagram error",
    selector: "main .myst-diagram-file-message",
    expr: "[...document.querySelectorAll('main .myst-diagram-file-message')].every((message) => getComputedStyle(message).color === getComputedStyle(document.querySelector('main .myst-diagram-error')).color)",
  },
  { message: "the chart fence that cannot be drawn shows one error with its reason", selector: "main .myst-vega-diagram[data-render-state='error'] .myst-diagram-error", count: 1, visible: true },
  {
    message: "only the diagram that failed shows its source, and it is closed",
    selector: "main details.myst-diagram-source",
    expr: "(() => { const shown = [...document.querySelectorAll('main details.myst-diagram-source')].filter((panel) => panel.getBoundingClientRect().height > 0); "
      + "return shown.length === 1 && !shown[0].hasAttribute('open') && shown[0].closest('figure').querySelector('.myst-diagram-error') !== null; })()",
  },
  { message: "the text after the diagrams stays readable", selector: "main p", text: "Text after the diagrams stays readable." },
];

export const DIAGRAM_FILE_SCENARIOS: ScenarioDefinition[] = THEMES.map(([version, mode, theme, label]) => ({
  // @tests_req SwRS-MDOKFSTUDIO-DIAG-134#S1
  // @tests_req SwRS-MDOKFSTUDIO-DIAG-135#S1
  // @tests_req SwRS-MDOKFSTUDIO-DIAG-135#S4
  // @tests_req SwRS-MDOKFSTUDIO-DIAG-136#S1
  id: `diagrams/${version}-diagram-files-${mode}-900`,
  fixture: "104-diagram-files",
  theme,
  previewThemeMode: mode,
  plantumlExpectation: "builtin" as const,
  ...WIDE,
  scroll: { kind: "top" as const },
  fullPage: true,
  contentAssertions: ASSERTIONS,
  description: `${label} theme, 900 px pane: a Mermaid file, a PlantUML file and a chart file are drawn by a directive or an image link `
    + "with the same figure, caption, alternative and width; three files that cannot be read and a chart fence that cannot be drawn "
    + "show their reason in the same layout.",
}));

/**
 * The source panel of a diagram that cannot be drawn, in the shape of a diagram written in the document
 * (`figure > div.myst-diagram + details`, a sibling of the diagram) and in the shape of a diagram read from a
 * file (`figure > a.myst-diagram-file > div.myst-diagram`, the panel a sibling of the link). The figure is found by
 * its failed diagram.
 */
const failedSource = (kind: string, fromFile: boolean): string => fromFile
  ? `main figure:has(> a.myst-diagram-file > .myst-${kind}-diagram[data-render-state="error"]) > a.myst-diagram-file ~ details.myst-${kind}-source`
  : `main figure:has(> .myst-${kind}-diagram[data-render-state="error"]) > .myst-${kind}-diagram ~ details.myst-${kind}-source`;

/** The source panel of a failed diagram is shown, closed, with a computed display other than none, whatever the theme. */
const failedSourceAssertions = (kind: string, label: string, fromFile: boolean, text: string): ContentAssertion[] => [
  shownSource(failedSource(kind, fromFile), text),
  {
    message: `the source panel of the ${label} ${fromFile ? "file" : "fence"} that cannot be drawn has a computed display other than none`,
    selector: failedSource(kind, fromFile),
    expr: `getComputedStyle(document.querySelector('${failedSource(kind, fromFile)}')).display !== 'none'`,
  },
];

const ERROR_ASSERTIONS: ContentAssertion[] = [
  { message: "the Mermaid file and fence that cannot be drawn each show one error box with the shared class", selector: "main .myst-mermaid-diagram[data-render-state='error'] .myst-mermaid-error.myst-diagram-error", count: 2, visible: true },
  { message: "the chart file and fence that cannot be drawn each show one error box with the shared class", selector: "main .myst-vega-diagram[data-render-state='error'] .myst-vega-error.myst-diagram-error", count: 2, visible: true },
  {
    message: "each PlantUML file and fence that cannot be drawn shows the engine's error picture and no error box",
    selector: "main .myst-plantuml-diagram[data-render-state='error']",
    expr: "(() => { const failed = [...document.querySelectorAll('main .myst-plantuml-diagram[data-render-state=\"error\"]')]; "
      + "return failed.length === 2 && failed.every((diagram) => diagram.querySelectorAll('img').length === 1 && diagram.querySelector('.myst-diagram-error') === null); })()",
  },
  {
    message: "the three files are in the file shape and the three fences in the direct shape",
    selector: "main figure.myst-diagram-figure",
    expr: "document.querySelectorAll('main figure > a.myst-diagram-file > .myst-diagram').length === 3 && document.querySelectorAll('main figure > .myst-diagram').length === 3",
  },
  ...failedSourceAssertions("mermaid", "Mermaid", true, "A-->"),
  ...failedSourceAssertions("plantuml", "PlantUML", true, "this is not plantuml"),
  ...failedSourceAssertions("vega", "chart", true, '"mark": "bar"'),
  ...failedSourceAssertions("mermaid", "Mermaid", false, "B-->"),
  ...failedSourceAssertions("plantuml", "PlantUML", false, "this is also not plantuml"),
  ...failedSourceAssertions("vega", "chart", false, '"mark": "line"'),
  {
    message: "exactly the six failed diagrams show their source, closed",
    selector: "main details.myst-diagram-source",
    expr: "(() => { const shown = [...document.querySelectorAll('main details.myst-diagram-source')].filter((panel) => panel.getBoundingClientRect().height > 0); "
      + "return shown.length === 6 && shown.every((panel) => !panel.hasAttribute('open') && panel.closest('figure').querySelector('[data-render-state=\"error\"]') !== null); })()",
  },
  { message: "the text after the failed diagrams stays readable", selector: "main p", text: "Text after the failed diagrams stays readable." },
];

export const DIAGRAM_FILE_ERROR_SCENARIOS: ScenarioDefinition[] = ([
  ["v37", "cream", "light", "Cream"],
  ["v38", "dark", "dark", "Dark"],
] as const).map(([version, mode, theme, label]) => ({
  // @tests_req SwRS-MDOKFSTUDIO-DIAG-015#S1
  // @tests_req SwRS-MDOKFSTUDIO-DIAG-032#S1
  // @tests_req SwRS-MDOKFSTUDIO-DIAG-123#S3
  id: `diagrams/${version}-diagram-file-errors-${mode}-900`,
  fixture: "105-diagram-file-errors",
  theme,
  previewThemeMode: mode,
  plantumlExpectation: "builtin" as const,
  mermaidExpectation: "error" as const,
  ...WIDE,
  scroll: { kind: "top" as const },
  fullPage: true,
  contentAssertions: ERROR_ASSERTIONS,
  description: `${label} theme, 900 px pane: a Mermaid, a PlantUML and a chart file that can be read but not drawn, and the same three written in `
    + "the document, show their reason in the same layout, and all six show their source panel, closed.",
}));
