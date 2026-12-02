/**
 * draw.io diagrams (CR 535): an image link, a directive with a page and options, a fence and a
 * file saved without adaptive colours are drawn natively in the preview as pictures that follow the
 * theme, and a file that cannot be drawn shows its reason with the source kept below it, in the
 * cream and the dark theme. The files are in `fixtures/drawio/` (the visual harness reads them with
 * `fixturesWorkspace`).
 */

import { WIDE, type ScenarioDefinition } from "./scenarioAssertions";
import type { ContentAssertion } from "./scenarios";

const THEMES = [
  ["v31", "cream", "light", "Cream"],
  ["v32", "dark", "dark", "Dark"],
] as const;

const BROKEN_THEMES = [
  ["v33", "cream", "light", "Cream"],
  ["v34", "dark", "dark", "Dark"],
] as const;

const BROKEN_ASSERTIONS: ContentAssertion[] = [
  { message: "a file that is not XML and a page that the file does not have show one error each", selector: "main .myst-drawio-diagram[data-render-state='error'] .myst-diagram-error", count: 2, visible: true },
  { message: "the reason of a missing page lists the pages of the file", selector: "main .myst-drawio-diagram[data-render-state='error'] .myst-diagram-error", text: "Its pages: Overview, Flow, Network." },
  { message: "the source of each diagram is shown below its error", selector: "main .myst-drawio-figure details.myst-diagram-source", count: 2, visible: true },
  {
    message: "the source panel of each failed diagram is shown (computed display block)",
    selector: "main .myst-drawio-figure details.myst-diagram-source",
    expr: "(() => { const panels = [...document.querySelectorAll('main .myst-drawio-figure .myst-diagram-source')]; "
      + "return panels.length === 2 && panels.every((panel) => getComputedStyle(panel).display === 'block'); })()",
  },
  { message: "the text after the diagrams stays readable", selector: "main p", text: "Text after the broken diagrams stays readable." },
];

/** The pictures of the drawn page in document order, as the text of their SVG. */
const PICTURES = "[...document.querySelectorAll('main .myst-drawio-diagram > img')].map((image) => decodeURIComponent(image.src))";

/** The assertions of the drawn page; `dark` is whether the theme of the scenario is dark. */
const drawnAssertions = (dark: boolean): ContentAssertion[] => [
  { message: "the image link, the two directives with a page, the fence and the file without adaptive colours are five drawn pictures", selector: "main .myst-drawio-diagram[data-render-state='rendered'] > img", count: 5, visible: true },
  { message: "no diagram is left as a code block or an error", selector: "main .myst-diagram-error, main pre.myst-drawio-source", count: 0 },
  { message: "the caption of the directive is shown under its page", selector: "main figure.myst-drawio-figure figcaption", text: "The Flow page of a draw.io file" },
  {
    message: "each picture is an SVG image",
    selector: "main .myst-drawio-diagram > img",
    expr: "[...document.querySelectorAll('main .myst-drawio-diagram > img')].every((image) => image.src.startsWith('data:image/svg+xml'))",
  },
  {
    message: "the image link draws the first page, the name picks Flow and the number picks Network, from the same file",
    selector: "main .myst-drawio-diagram > img",
    expr: `(() => { const pictures = ${PICTURES}; return pictures[0].includes('Start') && !pictures[0].includes('Begin') `
      + "&& pictures[1].includes('Begin') && !pictures[1].includes('Router') && pictures[2].includes('Router') && !pictures[2].includes('Begin'); })()",
  },
  {
    message: "the Flowchart, Cisco and AWS shapes of the file are drawn, not left empty",
    selector: "main .myst-drawio-diagram > img",
    expr: `(() => { const pictures = ${PICTURES}; return pictures[1].includes('<path') && pictures[2].includes('<path'); })()`,
  },
  {
    message: "the page option is kept on the two directives that carry it and on no other diagram",
    selector: "main .myst-drawio-diagram[data-diagram-options]",
    count: 2,
  },
  {
    message: "the figure of the third page floats to the right at 40 % of the column",
    selector: "main figure.myst-drawio-figure.align-right",
    expr: "(() => { const figure = document.querySelector('main figure.myst-drawio-figure.align-right'); "
      + "const column = figure.parentElement; const style = getComputedStyle(column); "
      + "const width = column.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight); "
      + "return getComputedStyle(figure).float === 'right' && Math.abs(figure.getBoundingClientRect().width - width * 0.4) < 4; })()",
  },
  {
    message: dark
      ? "in the dark theme the pictures of the default colours say dark and the file without adaptive colours says light, on a white panel"
      : "in the light theme every picture says light",
    selector: "main .myst-drawio-diagram > img",
    expr: `(() => { const pictures = ${PICTURES}; const dark = (picture) => picture.includes('color-scheme: dark'); `
      + `return ${dark
        ? "dark(pictures[0]) && dark(pictures[3]) && !dark(pictures[4]) && /<rect[^>]*fill=\"#ffffff\"/.test(pictures[4])"
        : "pictures.every((picture) => !picture.includes('color-scheme: dark'))"}; })()`,
  },
  { message: "the text after the diagrams stays readable", selector: "main p", text: "Text after the diagrams stays readable." },
];

export const DRAWIO_SCENARIOS: ScenarioDefinition[] = [
  ...THEMES.map(([version, mode, theme, label]) => ({
    // @tests_req SwRS-MDOKFSTUDIO-DIAG-138#S1
    // @tests_req SwRS-MDOKFSTUDIO-DIAG-140#S1
    // @tests_req SwRS-MDOKFSTUDIO-DIAG-141#S1
    id: `diagrams/${version}-drawio-${mode}-900`,
    fixture: "102-drawio",
    theme,
    previewThemeMode: mode,
    ...WIDE,
    render: { fixturesWorkspace: true as const },
    scroll: { kind: "top" as const },
    contentAssertions: drawnAssertions(theme === "dark"),
    description: `${label} theme, 900 px pane: an image link, two directives that pick a page of a three-page file (by name with a caption, by number floated right at 40 %), `
      + "a fence and a file saved without adaptive colours are drawn natively as five pictures.",
  })),
  ...BROKEN_THEMES.map(([version, mode, theme, label]) => ({
    // @tests_req SwRS-MDOKFSTUDIO-DIAG-142#S1
    id: `diagrams/${version}-drawio-broken-${mode}-900`,
    fixture: "103-drawio-broken",
    theme,
    previewThemeMode: mode,
    ...WIDE,
    render: { fixturesWorkspace: true as const },
    scroll: { kind: "top" as const },
    contentAssertions: BROKEN_ASSERTIONS,
    description: `${label} theme, 900 px pane: a file that is not XML and a directive that names a page the file does not have `
      + "each show one error with its reason and keep their source.",
  })),
];
