/**
 * The grips of a comment written on text (CR 629): the highlight of a thread of `45-review-threads` that
 * stands on words of a paragraph, and on the words of one table cell, is clicked: its popover opens and a
 * grip stands at each end, in the light and the dark theme. Existing scenarios, fixtures and pictures stay as they are.
 */

import { MAIN, POPOVER, WIDE } from "./scenarioAssertions";
import type { ContentAssertion } from "./scenarios";
import type { ScenarioDefinition } from "./scenarioAssertions";

const textThread = (id: string, line: number, body: string) => ({
  id,
  source: "document",
  orphaned: false,
  anchor: { line, endLine: line, quote: "", prefix: "", suffix: "" },
  resolved: false,
  createdAt: "2 days ago",
  comments: [{ id: id.replace("t_", "c_"), author: "Marie Dubois", createdAt: "2 days ago", body }],
  retarget: "text",
});

const TEXT_THREADS_MESSAGE = {
  data: {
    type: "previewComments",
    threads: [
      textThread("t_visual01", 13, "Add the migration step for the settings file."),
      textThread("t_visual03", 31, "Name the person, not only the role."),
    ],
  },
};

const GRIP = "[data-okf-comment-text-grip]";

/** The two grips of the thread `id`, each drawn at the edge of the highlight it moves, inside the page. */
const gripAssertions = (id: string, text: string): ContentAssertion[] => [
  { message: "exactly the words between the markers are highlighted", selector: MAIN,
    expr: `[...document.querySelectorAll('mark[data-okf-comment-thread="${id}"]')].map(m => m.textContent).join('') === '${text}'` },
  { message: "the popover of the thread is open", selector: POPOVER, count: 1, visible: true },
  { message: "a grip stands at each end, drawn and visible", selector: GRIP, count: 2, visible: true },
  { message: "the grips are the start and the end, in that order", selector: MAIN,
    expr: "[...document.querySelectorAll('[data-okf-comment-text-grip]')].map(g => g.getAttribute('data-okf-comment-text-grip')).sort().join() === 'end,start'" },
  { message: "the grips stand at the two ends of the highlight", selector: MAIN,
    expr: `(() => { const marks = [...document.querySelectorAll('mark[data-okf-comment-thread="${id}"]')]; const centre = e => { const r = document.querySelector('[data-okf-comment-text-grip="' + e + '"]').getBoundingClientRect(); return (r.left + r.right) / 2; }; const first = marks[0].getBoundingClientRect(); const last = marks.at(-1).getBoundingClientRect(); return Math.abs(centre('start') - first.left) <= 8 && Math.abs(centre('end') - last.right) <= 8; })()` },
  { message: "no marker or thread block shows as text", selector: MAIN,
    expr: "!document.getElementById('sphinx-myst-preview-content').innerText.includes('COMMENT:')" },
];

const scenario = (id: string, theme: "light" | "dark", where: string, hover: string, thread: string, text: string): ScenarioDefinition => ({
  id,
  fixture: "45-review-threads",
  theme,
  ...WIDE,
  scroll: { kind: "selector" as const, value: hover, offset: 120 },
  render: { commentsEnabled: true as const, hostMessages: [TEXT_THREADS_MESSAGE] },
  pageActions: [{ click: `mark[data-okf-comment-thread="${thread}"]`, waitMs: 500 }],
  contentAssertions: gripAssertions(thread, text),
  description: `The popover of a thread on ${where} is open, ${theme} theme: a grip stands at each end of its highlight.`,
});

export const TEXT_GRIP_SCENARIOS: ScenarioDefinition[] = (["light", "dark"] as const).flatMap((theme, index) => [
  // @tests_req SwRS-MDOKFSTUDIO-REVIEW-082#S1
  scenario(`review-annotations/v${49 + index}-text-grips-paragraph-${theme}-900`, theme, "words of a paragraph",
    `${MAIN} mark[data-okf-comment-thread="t_visual01"]`, "t_visual01", "lists every breaking change"),
  // @tests_req SwRS-MDOKFSTUDIO-REVIEW-082#S1
  scenario(`review-annotations/v${51 + index}-text-grips-cell-${theme}-900`, theme, "the words of a table cell",
    `${MAIN} mark[data-okf-comment-thread="t_visual03"]`, "t_visual03", "on-call"),
]);
