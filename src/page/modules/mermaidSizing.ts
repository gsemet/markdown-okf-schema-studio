/**
 * The config sections Studio gives Mermaid, one per diagram type: the size the picture takes, the
 * compact spacings and the layout engine. Pure: no Mermaid, no DOM.
 */

/**
 * Every section Mermaid 13 reads `useMaxWidth` from. Mermaid has no call that lists them, so a test
 * compares this list with the installed diagram packages and fails when one is missing.
 */
export const USE_MAX_WIDTH_SECTIONS: readonly string[] = [
  "agentflow", "architecture", "block", "c4", "c4beta", "class", "cynefin", "er", "eventmodeling",
  "flowchart", "gantt", "gitGraph", "ishikawa", "journey", "json", "kanban", "mindmap", "packet",
  "pie", "quadrantChart", "radar", "railroad", "requirement", "sankey", "sequence", "state",
  "swimlane", "timeline", "treeView", "treemap", "usecase", "venn", "wardley-beta", "xyChart",
  "zenuml",
];

/**
 * The layout Studio names for a section, so a diagram is laid out as Mermaid 12 laid it out: by ELK
 * for these types, which Mermaid 13 no longer does by default. A swimlane reads the `flowchart`
 * section too: without its own entry, the flowchart's ELK would replace its lanes. A type that is
 * not here keeps the layout of Mermaid 13.
 */
export const SECTION_LAYOUTS: Readonly<Record<string, string>> = {
  agentflow: "elk",
  class: "elk",
  er: "elk",
  flowchart: "elk",
  requirement: "elk",
  state: "elk",
  swimlane: "swimlane",
  usecase: "elk",
};

// @implements_req SwRS-MDOKFSTUDIO-DIAG-001
// @implements_req SwRS-MDOKFSTUDIO-DIAG-045
/**
 * The spacings of a diagram drawn with no size of its own: about 60 % of Mermaid 13's defaults
 * (rounded up), per diagram type, so a diagram is compact by default (its label size is
 * `MERMAID_FONT_SIZE`, shown at `MERMAID_DISPLAY_SCALE`). Mermaid's defaults:
 * - `flowchart`: `nodeSpacing` 50, `rankSpacing` 50, `padding` 15, `diagramPadding` 8;
 * - `state` and `class`: `nodeSpacing` 50 and `rankSpacing` 50 (a missing value is 50);
 * - `er`: `nodeSpacing` 140, `rankSpacing` 80, `entityPadding` 15, `diagramPadding` 20;
 * - `sequence`: `actorMargin` 50, `boxMargin` 10.
 * ELK, the layout of most of these sections, takes its node and rank spacing from these values.
 * A diagram's own `%%{init}%%` directive or front matter `config:` is merged over this by Mermaid
 * at each draw, so a value the author sets wins and the others keep these.
 */
const COMPACT_SPACINGS: Readonly<Record<string, Readonly<Record<string, number>>>> = {
  flowchart: { nodeSpacing: 30, rankSpacing: 30, padding: 8, diagramPadding: 5 },
  state: { nodeSpacing: 30, rankSpacing: 30 },
  class: { nodeSpacing: 30, rankSpacing: 30 },
  er: { nodeSpacing: 84, rankSpacing: 48, entityPadding: 9, diagramPadding: 12 },
  sequence: { actorMargin: 30, boxMargin: 6 },
};

/**
 * The sections of the configuration: each type that sizes itself by `useMaxWidth` keeps its
 * natural size, with its compact spacings and, where it applies, its layout.
 */
export function diagramSizing(): Record<string, Record<string, unknown>> {
  return Object.fromEntries(USE_MAX_WIDTH_SECTIONS.map((name) => [name, {
    useMaxWidth: false,
    ...COMPACT_SPACINGS[name],
    ...(name in SECTION_LAYOUTS ? { layout: SECTION_LAYOUTS[name] } : {}),
  }]));
}
