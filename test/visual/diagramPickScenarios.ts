/**
 * Picking an element of a Mermaid flowchart (CR 698), on the flowchart at the end of `45-review-threads`:
 * the dotted outline of the box under the pointer, a clicked box with its "Comment" button, and "Set target"
 * beside it for a click made with the popover of the thread of the flowchart open, in light and dark. And
 * of a sequence, class, state and ER diagram (CR 731), on `109-diagram-elements`: a box highlighted for
 * its thread and an arrow picked, in one picture. And the field of the label of the picked box, opened with
 * "Edit" and holding a long text (CR 771).
 */

import { MAIN, POPOVER, WIDE } from "./scenarioAssertions";
import type { ContentAssertion } from "./scenarios";
import type { ScenarioDefinition } from "./scenarioAssertions";

const FLOWCHART_THREADS_MESSAGE = {
  data: {
    type: "previewComments",
    threads: [{
      id: "t_visual11",
      source: "document",
      orphaned: false,
      anchor: { line: 157, endLine: 160, quote: "", prefix: "", suffix: "" },
      resolved: false,
      createdAt: "2 days ago",
      comments: [{ id: "c_visual11", author: "Marie Dubois", createdAt: "2 days ago", body: "Which of these steps needs a second reader?" }],
      wrapsOneDiagram: true,
    }],
  },
};

const DIAGRAM = `${MAIN} .myst-mermaid-diagram`;
// The centre of a flowchart of three boxes in a row is its middle box.
const IMAGE = `${DIAGRAM} img`;
const OUTLINE = "[data-okf-comment-pick-outline]";
const COMMENT = 'button[data-okf-comment-create="element"]';
const SET_TARGET = '[data-okf-comment-retarget="element"]';
const EDIT = "[data-okf-diagram-edit]";
const TOOLTIP = "[data-okf-diagram-tooltip]";
const FIELD = "[data-okf-diagram-text-field] textarea";
const LONG_TEXT = "A long review of the whole request, read by a second reader before it is approved";

/** One outline of a box, over the middle of the flowchart, in the given state. */
const outlineAssertions = (state: "hover" | "picked"): ContentAssertion[] => [
  { message: `the ${state} outline is drawn and visible`, selector: `${OUTLINE}[data-okf-comment-pick-state="${state}"]`, count: 1, visible: true },
  { message: "it is the only outline", selector: OUTLINE, count: 1 },
  { message: "it is around the box in the middle of the flowchart", selector: MAIN,
    expr: `(() => { const image = document.querySelector('.myst-mermaid-diagram img').getBoundingClientRect(); const box = document.querySelector('[data-okf-comment-pick-outline]').getBoundingClientRect(); return box.width < image.width / 2 && Math.abs((box.left + box.right) / 2 - (image.left + image.right) / 2) <= 8; })()` },
];

const PICKED_ASSERTIONS: ContentAssertion[] = [
  ...outlineAssertions("picked"),
  { message: "the Comment button is shown", selector: COMMENT, count: 1, visible: true, text: "Comment" },
  { message: "the button is named for an element", selector: COMMENT,
    expr: `document.querySelector('${COMMENT}').getAttribute('aria-label') === 'Add a comment on this element'` },
  { message: "the button stands above the box", selector: MAIN,
    expr: `document.querySelector('${COMMENT}').getBoundingClientRect().bottom <= document.querySelector('[data-okf-comment-pick-outline]').getBoundingClientRect().top + 4` },
  // @tests_req SwRS-MDOKFSTUDIO-EDIT-142#S10
  { message: "Edit is offered", selector: EDIT, count: 1, visible: true, text: "Edit" },
  { message: "the tooltip says a double-click edits", selector: TOOLTIP,
    expr: `document.querySelector('${TOOLTIP}').textContent.includes('Double-click to edit')` },
  { message: "the tooltip stands above the box", selector: MAIN,
    expr: `document.querySelector('${TOOLTIP}').getBoundingClientRect().bottom <= document.querySelector('[data-okf-comment-pick-outline]').getBoundingClientRect().top + 4` },
];

const scenario = (
  id: string,
  theme: "light" | "dark",
  pageActions: NonNullable<ScenarioDefinition["pageActions"]>,
  contentAssertions: ContentAssertion[],
  description: string,
): ScenarioDefinition => ({
  id,
  fixture: "45-review-threads",
  theme,
  ...WIDE,
  scroll: { kind: "selector" as const, value: DIAGRAM, offset: 200 },
  render: { commentsEnabled: true as const, hostMessages: [FLOWCHART_THREADS_MESSAGE] },
  pageActions,
  contentAssertions,
  description: `${description}, ${theme} theme.`,
});

export const DIAGRAM_PICK_SCENARIOS: ScenarioDefinition[] = (["light", "dark"] as const).flatMap((theme, index) => [
  // @tests_req SwRS-MDOKFSTUDIO-REVIEW-091#S1
  scenario(`review-annotations/v${53 + index}-flowchart-element-hover-${theme}-900`, theme,
    [{ hover: IMAGE, waitMs: 500 }],
    [...outlineAssertions("hover"), { message: "a hover offers no button", selector: COMMENT, count: 0 }],
    "The box of a flowchart under the pointer has a dotted outline"),
  // @tests_req SwRS-MDOKFSTUDIO-REVIEW-091#S2
  scenario(`review-annotations/v${55 + index}-flowchart-element-picked-${theme}-900`, theme,
    [{ click: IMAGE, waitMs: 500 }],
    PICKED_ASSERTIONS,
    "A clicked box of a flowchart keeps its outline and shows the Comment button"),
  // @tests_req SwRS-MDOKFSTUDIO-REVIEW-092#S1
  scenario(`review-annotations/v${57 + index}-flowchart-element-set-target-${theme}-900`, theme,
    [{ click: '[data-okf-comment-badge="t_visual11"]', waitMs: 500 }, { click: IMAGE, waitMs: 500 }],
    [
      ...PICKED_ASSERTIONS,
      // The click on the box closed the popover (its reply box is empty): the offer stays.
      { message: "the popover of the thread is closed by that click", selector: POPOVER, count: 0 },
      { message: "Set target is offered", selector: SET_TARGET, visible: true, text: "Set target" },
      { message: "Set target stands beside Comment", selector: MAIN,
        expr: `(() => { const set = document.querySelector('${SET_TARGET}').getBoundingClientRect(); const own = document.querySelector('${COMMENT}').getBoundingClientRect(); return set.right <= own.left + 1 && Math.abs(set.top - own.top) <= 4; })()` },
    ],
    "A box clicked with the popover of the thread of its flowchart open offers Set target beside Comment"),
]);

// @tests_req SwRS-MDOKFSTUDIO-EDIT-142#S11
DIAGRAM_PICK_SCENARIOS.push(...(["light", "dark"] as const).map((theme, index) =>
  scenario(`review-annotations/v${83 + index}-flowchart-element-label-field-${theme}-900`, theme,
    [{ click: IMAGE, waitMs: 500 }, { click: EDIT, waitMs: 300 }, { fill: FIELD, value: LONG_TEXT, waitMs: 300 }],
    [
      { message: "the field holds the long text", selector: FIELD, count: 1, visible: true },
      { message: "the tooltip is gone", selector: TOOLTIP, count: 0 },
      { message: "the text wraps and is wholly visible in the field", selector: MAIN,
        expr: `(() => { const field = document.querySelector('${FIELD}'); const line = parseFloat(getComputedStyle(field).lineHeight); return field.clientHeight >= 2 * line - 1 && field.scrollHeight <= field.clientHeight + 1 && field.scrollWidth <= field.clientWidth + 1; })()` },
      { message: "the field stays inside the window", selector: MAIN,
        expr: `(() => { const box = document.querySelector('${FIELD}').getBoundingClientRect(); return box.left >= 0 && box.top >= 0 && box.right <= window.innerWidth && box.bottom <= window.innerHeight; })()` },
    ],
    "The label of the picked box of a flowchart, edited with Edit and typed long, wraps in its place")));

/**
 * The diagrams of `109-diagram-elements`: the lines of each, the box its thread is
 * on and the drawings that box has (a participant has one above and one below its lifeline).
 */
const TYPED = [
  { type: "sequence", line: 7, endLine: 13, box: "Reader", drawings: 2 },
  { type: "class", line: 21, endLine: 24, box: "Document", drawings: 1 },
  { type: "state", line: 32, endLine: 35, box: "Open", drawings: 1 },
  { type: "er", line: 43, endLine: 46, box: "THREAD", drawings: 1 },
] as const;

const TYPED_THREADS_MESSAGE = {
  data: {
    type: "previewComments",
    threads: TYPED.map(({ type, line, endLine, box }) => ({
      id: `t_visual_${type}`,
      source: "document",
      orphaned: false,
      anchor: { line, endLine, quote: "", prefix: "", suffix: "" },
      resolved: false,
      createdAt: "2 days ago",
      comments: [{ id: `c_visual_${type}`, author: "Marie Dubois", createdAt: "2 days ago", body: "Is this one still needed?" }],
      target: { kind: "diagram", diagram: 1, element: "box", name: box },
    })),
  },
};

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-089#S1
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-091#S2
const TYPED_SCENARIOS: ScenarioDefinition[] = TYPED.flatMap(({ type, line, box, drawings }, index) =>
  (["light", "dark"] as const).map((theme, at): ScenarioDefinition => {
    const diagram = `${MAIN} figure[data-sphinx-source-line="${line}"] .myst-mermaid-diagram`;
    const picked = `${OUTLINE}[data-okf-comment-pick-state="picked"]`;
    return {
      id: `review-annotations/v${59 + 2 * index + at}-${type}-element-${theme}-900`,
      fixture: "109-diagram-elements",
      theme,
      ...WIDE,
      scroll: { kind: "selector" as const, value: diagram, offset: 120 },
      render: { commentsEnabled: true as const, hostMessages: [TYPED_THREADS_MESSAGE] },
      pageActions: [{ click: `${diagram} img`, waitMs: 500 }],
      contentAssertions: [
        { message: `the box ${box} is highlighted where it is drawn`, count: drawings, visible: true,
          selector: `[data-okf-comment-element][data-okf-comment-thread="t_visual_${type}"]` },
        { message: "the arrow in the middle of the diagram is picked", count: 1, visible: true,
          selector: `${picked}[data-okf-comment-pick-outline="arrow"]` },
        { message: "the Comment button is shown", selector: COMMENT, count: 1, visible: true, text: "Comment" },
      ],
      description: `A ${type} diagram shows the highlight of a box with a thread and a picked arrow with its Comment button, ${theme} theme.`,
    };
  }));

DIAGRAM_PICK_SCENARIOS.push(...TYPED_SCENARIOS);

/**
 * The same state diagram written in the document and kept in a file: a `.mmd` file (CR 732), on
 * `110-diagram-file-elements`, and a `.puml` file (CR 734), on `112-plantuml-file-elements`. The box
 * `Resolved` of each diagram is highlighted for its thread, and an arrow of the diagram of the file is picked.
 */
const filedScenarios = (filed: {
  readonly fixture: string;
  /** The rank of the light scenario; the dark one follows. */
  readonly first: number;
  readonly id: string;
  readonly engine: "mermaid" | "plantuml";
  /** The name the drawing gives the box `Resolved`. */
  readonly box: string;
  readonly threads: ReadonlyArray<{ readonly id: string; readonly line: number; readonly endLine: number }>;
}): ScenarioDefinition[] => (["light", "dark"] as const).map((theme, at): ScenarioDefinition => {
  const [written, kept] = [filed.threads[0]!, filed.threads[1]!];
  const drawn = (line: number): string => `${MAIN} figure[data-sphinx-source-line="${line}"] .myst-${filed.engine}-diagram`;
  const mark = (id: string): string => `[data-okf-comment-element][data-okf-comment-thread="${id}"]`;
  const picked = `${OUTLINE}[data-okf-comment-pick-state="picked"]`;
  return {
    id: `review-annotations/v${filed.first + at}-${filed.id}-${theme}-900`,
    fixture: filed.fixture,
    theme,
    ...(filed.engine === "plantuml" ? { plantumlExpectation: "builtin" as const } : {}),
    ...WIDE,
    scroll: { kind: "selector" as const, value: drawn(written.line), offset: 120 },
    render: { commentsEnabled: true as const, hostMessages: [{
      data: {
        type: "previewComments",
        threads: filed.threads.map(({ id, line, endLine }) => ({
          id,
          source: "document",
          orphaned: false,
          anchor: { line, endLine, quote: "", prefix: "", suffix: "" },
          resolved: false,
          createdAt: "2 days ago",
          comments: [{ id: `c_${id}`, author: "Marie Dubois", createdAt: "2 days ago", body: "Is this one still needed?" }],
          target: { kind: "diagram", diagram: 1, element: "box", name: filed.box },
        })),
      },
    }] },
    pageActions: [{ click: `${drawn(kept.line)} img`, waitMs: 500 }],
    contentAssertions: [
      ...filed.threads.map(({ id }): ContentAssertion => ({ message: `the box of ${id} is highlighted`, count: 1, visible: true, selector: mark(id) })),
      { message: "the two highlights have the same size", selector: MAIN,
        expr: `(() => { const [a, b] = ['${written.id}', '${kept.id}'].map((id) => document.querySelector('[data-okf-comment-element][data-okf-comment-thread="' + id + '"]').getBoundingClientRect()); return Math.abs(a.width - b.width) <= 1 && Math.abs(a.height - b.height) <= 1; })()` },
      { message: "an arrow is picked", count: 1, visible: true, selector: `${picked}[data-okf-comment-pick-outline="arrow"]` },
      { message: "it is in the diagram of the file", selector: MAIN,
        expr: `(() => { const image = document.querySelector('figure[data-sphinx-source-line="${kept.line}"] img').getBoundingClientRect(); const box = document.querySelector('${picked}').getBoundingClientRect(); return box.top >= image.top - 1 && box.bottom <= image.bottom + 1; })()` },
      { message: "the Comment button is shown", selector: COMMENT, count: 1, visible: true, text: "Comment" },
    ],
    description: `A state diagram written in the document and the same one kept in a file show their highlighted box, and the one of the file a picked arrow, ${theme} theme.`,
  };
});

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-089#S1
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-091#S2
DIAGRAM_PICK_SCENARIOS.push(...filedScenarios({
  fixture: "110-diagram-file-elements", first: 67, id: "file-diagram-element", engine: "mermaid", box: "Resolved",
  threads: [{ id: "t_visual_written", line: 7, endLine: 10 }, { id: "t_visual_filed", line: 18, endLine: 19 }],
}));

/**
 * The six PlantUML types (CR 733), on `111-plantuml-diagram-elements`: the box of each highlighted for its
 * thread and the arrow in the middle picked. A participant of a sequence has two drawings.
 */
const PLANTUML = [
  { type: "sequence", line: 7, endLine: 13, box: "Reader", drawings: 2 },
  { type: "class", line: 21, endLine: 27, box: "Document", drawings: 1 },
  { type: "state", line: 35, endLine: 41, box: "Open", drawings: 1 },
  { type: "component", line: 49, endLine: 53, box: "Preview", drawings: 1 },
  { type: "usecase", line: 61, endLine: 67, box: "Comment", drawings: 1 },
  { type: "deployment", line: 75, endLine: 81, box: "Server", drawings: 1 },
] as const;

const PLANTUML_THREADS_MESSAGE = {
  data: {
    type: "previewComments",
    threads: PLANTUML.map(({ type, line, endLine, box }) => ({
      id: `t_visual_puml_${type}`,
      source: "document",
      orphaned: false,
      anchor: { line, endLine, quote: "", prefix: "", suffix: "" },
      resolved: false,
      createdAt: "2 days ago",
      comments: [{ id: `c_visual_puml_${type}`, author: "Marie Dubois", createdAt: "2 days ago", body: "Is this one still needed?" }],
      target: { kind: "diagram", diagram: 1, element: "box", name: `box:${box}` },
    })),
  },
};

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-089#S1
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-091#S2
const PLANTUML_SCENARIOS: ScenarioDefinition[] = PLANTUML.flatMap(({ type, line, box, drawings }, index) =>
  (["light", "dark"] as const).map((theme, at): ScenarioDefinition => {
    const diagram = `${MAIN} figure[data-sphinx-source-line="${line}"] .myst-plantuml-diagram`;
    const picked = `${OUTLINE}[data-okf-comment-pick-state="picked"]`;
    return {
      id: `review-annotations/v${69 + 2 * index + at}-plantuml-${type}-element-${theme}-900`,
      fixture: "111-plantuml-diagram-elements",
      theme,
      plantumlExpectation: "builtin" as const,
      ...WIDE,
      scroll: { kind: "selector" as const, value: diagram, offset: 120 },
      render: { commentsEnabled: true as const, hostMessages: [PLANTUML_THREADS_MESSAGE] },
      pageActions: [{ click: `${diagram} img`, waitMs: 500 }],
      contentAssertions: [
        { message: `the box ${box} is highlighted where it is drawn`, count: drawings, visible: true,
          selector: `[data-okf-comment-element][data-okf-comment-thread="t_visual_puml_${type}"]` },
        { message: "the arrow in the middle of the diagram is picked", count: 1, visible: true,
          selector: `${picked}[data-okf-comment-pick-outline="arrow"]` },
        { message: "the Comment button is shown", selector: COMMENT, count: 1, visible: true, text: "Comment" },
        { message: "a PlantUML element offers no Edit", selector: EDIT, count: 0 },
      ],
      description: `A PlantUML ${type} diagram shows the highlight of a box with a thread and a picked arrow with its Comment button, ${theme} theme.`,
    };
  }));

DIAGRAM_PICK_SCENARIOS.push(...PLANTUML_SCENARIOS);

// @tests_req SwRS-MDOKFSTUDIO-REVIEW-089#S1
// @tests_req SwRS-MDOKFSTUDIO-REVIEW-091#S2
DIAGRAM_PICK_SCENARIOS.push(...filedScenarios({
  fixture: "112-plantuml-file-elements", first: 81, id: "plantuml-file-element", engine: "plantuml", box: "box:Resolved",
  threads: [{ id: "t_visual_puml_written", line: 7, endLine: 13 }, { id: "t_visual_puml_filed", line: 21, endLine: 22 }],
}));
