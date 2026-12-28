/**
 * Compact Mermaid diagrams in every theme (CR-572): a state diagram and a flowchart drawn with the
 * default label size and spacings, and the flowchart again with an author's 28px label size, in the
 * light, dark and cream previews and in high contrast (forced colours). The sizes and the colours of
 * the drawn picture are checked by `test/page/mermaidCompact.test.ts`; the screenshots show the
 * node text centred, the edge labels on the page background and the lighter borders and shadows.
 */

import { MERMAID_DISPLAY_SCALE } from "../../src/core/render/mermaidFont";
import { measureEdgeLabelContrast } from "../shared/mermaidEdgeLabelContrast";
import { WIDE, type ScenarioDefinition } from "./scenarioAssertions";
import type { ContentAssertion } from "./scenarios";

const IMAGES = "main .myst-mermaid-diagram[data-render-state='rendered'] img.myst-mermaid-image";

/**
 * The edge labels of the state diagram (6) and of the flowchart (4), counted and measured in the page
 * with the function of the headless test (`measureEdgeLabelContrast`, self-contained): each text is
 * at 4.5:1 on its background. A failure names the label and the colours.
 */
const EDGE_LABEL_CONTRAST = `(() => { const measure = ${measureEdgeLabelContrast.toString()}; `
  + `const [state, flow] = [...document.querySelectorAll("${IMAGES}")].slice(0, 2).map((image) => measure(image.src)); `
  + "if (state.length !== 6 || flow.length !== 4) return `edge labels: ${state.length} in the state diagram (6), ${flow.length} in the flowchart (4)`; "
  + "const low = [...state, ...flow].filter((label) => !(label.ratio >= 4.5)); "
  + "return low.length === 0 ? true : low.map((label) => `${label.label}: ${label.ratio.toFixed(2)}:1, ${label.text} on ${label.background}`).join('; '); })()";

const ASSERTIONS: ContentAssertion[] = [
  { message: "the three diagrams are drawn as loaded images", selector: IMAGES, count: 3, visible: true },
  { message: "no diagram shows an error", selector: ".myst-mermaid-diagram[data-render-state='error'], .myst-mermaid-error", count: 0 },
  {
    message: "every image has loaded with a size of its own",
    selector: IMAGES,
    expr: `[...document.querySelectorAll("${IMAGES}")].every((image) => image.complete && image.naturalWidth > 0 && image.naturalHeight > 0)`,
  },
  {
    message: "the state diagram has 6 edge labels and the flowchart 4, each text at 4.5:1 or more on its background",
    selector: IMAGES,
    expr: EDGE_LABEL_CONTRAST,
  },
  {
    message: `the first two diagrams are shown at the display scale (${MERMAID_DISPLAY_SCALE}) of their drawing, so their text reads at 14px`,
    selector: IMAGES,
    expr: `(() => { const images = [...document.querySelectorAll("${IMAGES}")].slice(0, 2); `
      + "const ratios = images.map((image) => image.getBoundingClientRect().width / image.naturalWidth); "
      + `return ratios.every((ratio) => Math.abs(ratio - ${MERMAID_DISPLAY_SCALE}) < 0.01) || JSON.stringify(ratios); })()`,
  },
  {
    message: "the flowchart that sets a 28px label size is shown as drawn, larger than the same flowchart at the default size",
    selector: IMAGES,
    expr: `(() => { const images = [...document.querySelectorAll("${IMAGES}")]; const box = (image) => image.getBoundingClientRect(); `
      + "return Math.abs(box(images[2]).width - images[2].naturalWidth) < 1 "
      + "&& box(images[2]).width > box(images[1]).width && box(images[2]).height > box(images[1]).height; })()",
  },
  { message: "the text after the diagrams stays readable", selector: "main p", text: "Text after the diagrams stays readable." },
];

const VARIANTS = [
  ["v39", "light", "light", "Light", {}],
  ["v40", "dark", "dark", "Dark", {}],
  ["v41", "cream", "light", "Cream", { previewThemeMode: "cream" as const }],
  // A full page capture drops the forced colours, so this one captures a viewport that holds the whole page.
  ["v42", "high-contrast", "light", "High contrast (forced colours)", { forcedColors: true as const, height: 2600, fullPage: false }],
] as const;

export const DIAGRAM_COMPACT_SCENARIOS: ScenarioDefinition[] = VARIANTS.map(([version, slug, theme, label, extra]) => ({
  // @tests_req SwRS-MDOKFSTUDIO-DIAG-045#S1
  // @tests_req SwRS-MDOKFSTUDIO-DIAG-045#S2
  // @tests_req SwRS-MDOKFSTUDIO-DIAG-002#S8
  id: `diagrams/${version}-mermaid-compact-${slug}-900`,
  fixture: "106-mermaid-compact",
  theme,
  ...WIDE,
  scroll: { kind: "top" as const },
  fullPage: true,
  ...extra,
  contentAssertions: ASSERTIONS,
  description: `${label}, 900 px pane: a state diagram and a flowchart are drawn compact, with the node text centred, the edge labels on the page `
    + "background and light borders and shadows, and a flowchart whose author sets a 28px label size keeps that size and is larger.",
}));
