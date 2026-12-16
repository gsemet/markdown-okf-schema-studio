/**
 * Six real use cases of the requirements bundle, frozen at the head of CR-441 (the Main paths sections as they were
 * then, and every SwRS they cite with its scenario kinds and its number of test files), so the map checks keep the
 * shapes they were designed on: one path with three other outcomes, a path that splits early, three paths of which two
 * join and one stands alone, a short one, long captions, and a path that splits mid-way.
 */
import { requirement } from "./fixture";

interface FrozenUseCase {
  readonly id: string;
  readonly scope: string;
  readonly mainPaths: string;
}

/** The use cases, in the order of the shapes above. */
export const FROZEN_USE_CASES: readonly FrozenUseCase[] = [
  {
    id: "StRS-MDOKFSTUDIO-EDIT-003",
    scope: "block-editing",
    mainPaths: "### Main paths\n\n#### Path 1: Edit a block in place\n\n1. Edit mode is on\n   - SwRS-MDOKFSTUDIO-EDIT-005: the writer clicks a rendered block and its editor opens with the lines of the block\n   - Option SwRS-MDOKFSTUDIO-EDIT-005 (refusal): in reading mode a click opens no editor\n   - Option SwRS-MDOKFSTUDIO-EDIT-006 (nominal): hovering outlines the element a click would edit\n   - Option SwRS-MDOKFSTUDIO-EDIT-007 (nominal): the caret is placed at the clicked word\n2. The framed editor is open in place of the block\n   - SwRS-MDOKFSTUDIO-EDIT-008: the host sends the source and the frame shows the text box, the line range and the keys, with Done and Cancel\n3. The writer edits the raw Markdown of the block with Done and Cancel at hand\n",
  },
  {
    id: "StRS-MDOKFSTUDIO-FM-004",
    scope: "frontmatter-schema",
    mainPaths: "### Main paths\n\n#### Path 1: Follow a link field\n\n1. A schema annotates a property with `x-okf-link`\n   - SwRS-MDOKFSTUDIO-FM-012: the page finds the annotation and resolves the target apart from its query and fragment\n   - Option SwRS-MDOKFSTUDIO-FM-012 (refusal): an invalid annotation or link value marks the field with an E10 error\n2. The link target is checked against the files\n   - SwRS-MDOKFSTUDIO-FM-013: a document-relative, bundle-relative or project-relative target must be an existing file inside its root\n   - Option SwRS-MDOKFSTUDIO-FM-014 (nominal): a filename-stem is accepted when exactly one file matches\n   - Option SwRS-MDOKFSTUDIO-FM-013 (refusal): a configured root that cannot be used\n3. The link is shown pending, then resolved\n   - SwRS-MDOKFSTUDIO-FM-015: about 150 ms later the table is replaced so that a resolving link is a keyboard-focusable link with a tooltip\n   - Option SwRS-MDOKFSTUDIO-FM-015 (refusal): a link that does not resolve shows an error or warning mark and a plain label\n4. The link is a focusable link\n   - SwRS-MDOKFSTUDIO-FM-017: a click or Enter opens the target in the editor at the marker line\n   - Option SwRS-MDOKFSTUDIO-FM-016 (nominal): the tooltip lists the fields of the target found in its frontmatter\n   - Option SwRS-MDOKFSTUDIO-FM-017 (refusal): an unusable link opens nothing and shows a warning\n5. The target is open in the editor\n\n#### Path 2: Link problems in the badge\n\n1. The link target is checked against the files\n   - SwRS-MDOKFSTUDIO-FM-010: the badge in the table title counts the link problems\n   - Option SwRS-MDOKFSTUDIO-FM-010 (refusal): a table with info rows only\n2. The badge counts the problems of the link fields\n",
  },
  {
    id: "StRS-MDOKFSTUDIO-EDIT-007",
    scope: "block-editing",
    mainPaths: "### Main paths\n\n#### Path 1: Move a block with an arrow\n\n1. Edit mode is on\n   - SwRS-MDOKFSTUDIO-EDIT-020: the writer clicks an enabled arrow of an insert point and the page asks the host to swap the block with its neighbour\n   - Option SwRS-MDOKFSTUDIO-EDIT-020 (boundary): the arrows are disabled at the ends of the document\n   - Option SwRS-MDOKFSTUDIO-EDIT-023 (refusal): the arrows beside an included block are disabled\n2. The host is asked to swap the block with its neighbour\n   - SwRS-MDOKFSTUDIO-EDIT-021: the host replaces only the lines from the first block to the second, keeping the blank separator\n   - Option SwRS-MDOKFSTUDIO-EDIT-022 (refusal): a move whose ranges do not match the document is refused with a reason\n3. The two blocks are swapped in the document\n   - SwRS-MDOKFSTUDIO-EDIT-013: the swap is one undo step and the preview renders once\n4. The block is at its new place and one undo reverts the move\n\n#### Path 2: Move a block with the keyboard\n\n1. A body block is focused in edit mode\n   - SwRS-MDOKFSTUDIO-EDIT-024: Alt+ArrowUp or Alt+ArrowDown requests the move and focuses the block at its new place\n   - Option SwRS-MDOKFSTUDIO-EDIT-027 (nominal): with blocks selected the whole selection moves\n2. The host is asked to swap the block with its neighbour\n   - SwRS-MDOKFSTUDIO-EDIT-021: the host replaces only the lines from the first block to the second, keeping the blank separator\n3. The two blocks are swapped in the document\n   - SwRS-MDOKFSTUDIO-EDIT-013: the swap is one undo step and the preview renders once\n4. The block is at its new place and one undo reverts the move\n\n#### Path 3: Move a list item\n\n1. Edit mode is on and a list has two items or more\n   - SwRS-MDOKFSTUDIO-EDIT-045: the writer drags the handle of an item onto a sibling, or presses Alt+Up or Alt+Down on it, and the page saves the list's lines with the item moved\n   - Option SwRS-MDOKFSTUDIO-EDIT-045 (refusal): a drop in place or over another list, an open editor or an unreadable source moves nothing\n2. The list's lines are saved with the item at its new place\n   - SwRS-MDOKFSTUDIO-EDIT-013: the save is one undo step and the preview renders once\n3. The item is at its new place, the numbers of an ordered list in order, and one undo reverts the move\n",
  },
  {
    id: "StRS-MDOKFSTUDIO-MYST-003",
    scope: "myst",
    mainPaths: "### Main paths\n\n#### Path 1: A formula\n\n1. A document holds `$...$`, `$$...$$` or a `{math}` role or directive\n   - SwRS-MDOKFSTUDIO-MYST-008: the page typesets it with the KaTeX of the extension bundle, offline\n   - Option SwRS-MDOKFSTUDIO-MYST-008 (refusal): an unparsable formula stays readable\n2. The formula is typeset\n",
  },
  {
    id: "StRS-MDOKFSTUDIO-REVIEW-004",
    scope: "review-annotations",
    mainPaths: "### Main paths\n\n#### Path 1: Open a comment chip\n\n1. A document holds an HTML comment\n   - SwRS-MDOKFSTUDIO-REVIEW-024: the renderer writes a gray chip labelled comment\n   - Option SwRS-MDOKFSTUDIO-REVIEW-025 (nominal): the word TODO shows as a green chip\n   - Option SwRS-MDOKFSTUDIO-REVIEW-024 (refusal): a tool comment gets no chip\n2. A chip stands in the text\n   - SwRS-MDOKFSTUDIO-REVIEW-026: the reader clicks the chip, or presses Enter or Space on it, and its comment box opens\n   - Option SwRS-MDOKFSTUDIO-REVIEW-003 (nominal): in edit mode the opened block is titled with the literal tag\n   - Option SwRS-MDOKFSTUDIO-REVIEW-027 (nominal): the Comments button hides the gray and thread chips\n3. The comment box shows the comment text\n\n#### Path 2: Mark a line as TODO\n\n1. A block editor is open on a line\n   - SwRS-MDOKFSTUDIO-REVIEW-028: the writer runs the TODO action from the edition palette or the slash menu and each touched line is wrapped in a TODO comment\n   - Option SwRS-MDOKFSTUDIO-REVIEW-028 (nominal): lines that are all wrapped are unwrapped by the same action\n   - Option SwRS-MDOKFSTUDIO-REVIEW-028 (refusal): a line that already holds a comment end is never wrapped\n2. The touched lines are wrapped in a TODO comment, or unwrapped\n",
  },
  {
    id: "StRS-MDOKFSTUDIO-MYST-005",
    scope: "myst",
    mainPaths: "### Main paths\n\n#### Path 1: Reference a label\n\n1. A document holds a `(name)=` label\n   - SwRS-MDOKFSTUDIO-MYST-010: the page shows a faint anchor icon on the next paragraph or heading, without moving the text\n   - Option SwRS-MDOKFSTUDIO-MYST-010 (boundary): a label before another block or at the end\n2. The label shows an anchor icon\n   - SwRS-MDOKFSTUDIO-MYST-007: a `{ref}` to the label renders an in-page link showing the target text or the given text\n   - Option SwRS-MDOKFSTUDIO-MYST-007 (boundary): explicit text and paragraph labels\n3. The reference is an in-page link\n\n#### Path 2: Rename a label\n\n1. The label shows an anchor icon\n   - SwRS-MDOKFSTUDIO-MYST-011: in edit mode a click on the icon opens a Rename label popover with the name selected\n   - Option SwRS-MDOKFSTUDIO-MYST-011 (refusal): an invalid name is not sent\n   - Option SwRS-MDOKFSTUDIO-EDIT-009 (nominal): an open block editor makes the label rename refused with its reason\n2. The Rename label popover is open\n   - SwRS-MDOKFSTUDIO-MYST-012: the page posts the rename with a source line, two valid names and the current render, and the host answers with the same edit id\n   - Option SwRS-MDOKFSTUDIO-MYST-012 (refusal): a malformed or stale message\n3. The host holds a valid rename\n   - SwRS-MDOKFSTUDIO-MYST-012: the host changes only the `(old)=` text of the stated line, as one undo step\n   - Option SwRS-MDOKFSTUDIO-MYST-012 (refusal): a line that is no longer `(old)=` changes nothing\n4. The label has its new name in the source\n",
  },
];

/** The SwRS the use cases cite: scope, scenario kinds and number of test files at the freeze. */
const FROZEN_BEHAVIOURS: Readonly<Record<string, { readonly scope: string; readonly kinds: readonly string[]; readonly tests: number }>> = {
  "SwRS-MDOKFSTUDIO-EDIT-005": { scope: "block-editing", kinds: ["nominal", "nominal", "nominal", "boundary", "nominal", "refusal", "refusal", "nominal", "refusal", "nominal", "boundary"], tests: 16 },
  "SwRS-MDOKFSTUDIO-EDIT-006": { scope: "block-editing", kinds: ["nominal", "nominal", "boundary", "refusal", "nominal", "refusal", "nominal"], tests: 5 },
  "SwRS-MDOKFSTUDIO-EDIT-007": { scope: "block-editing", kinds: ["nominal", "nominal", "boundary", "boundary"], tests: 3 },
  "SwRS-MDOKFSTUDIO-EDIT-008": { scope: "block-editing", kinds: ["nominal", "nominal", "nominal", "nominal", "boundary", "boundary", "nominal", "boundary", "nominal", "nominal", "nominal", "nominal"], tests: 5 },
  "SwRS-MDOKFSTUDIO-FM-012": { scope: "frontmatter-schema", kinds: ["nominal", "nominal", "boundary", "refusal", "boundary", "refusal", "nominal"], tests: 2 },
  "SwRS-MDOKFSTUDIO-FM-013": { scope: "frontmatter-schema", kinds: ["nominal", "nominal", "refusal", "refusal", "refusal", "boundary", "nominal", "refusal", "boundary", "refusal", "nominal"], tests: 4 },
  "SwRS-MDOKFSTUDIO-FM-014": { scope: "frontmatter-schema", kinds: ["nominal", "refusal", "refusal", "nominal", "boundary", "nominal"], tests: 3 },
  "SwRS-MDOKFSTUDIO-FM-015": { scope: "frontmatter-schema", kinds: ["nominal", "nominal", "refusal", "boundary", "nominal", "refusal", "nominal", "refusal"], tests: 4 },
  "SwRS-MDOKFSTUDIO-FM-017": { scope: "frontmatter-schema", kinds: ["nominal", "nominal", "nominal", "refusal", "boundary"], tests: 3 },
  "SwRS-MDOKFSTUDIO-FM-016": { scope: "frontmatter-schema", kinds: ["nominal", "boundary", "nominal", "nominal", "boundary", "nominal", "nominal", "nominal"], tests: 10 },
  "SwRS-MDOKFSTUDIO-FM-010": { scope: "frontmatter-schema", kinds: ["nominal", "boundary", "nominal", "refusal", "nominal", "boundary", "nominal"], tests: 6 },
  "SwRS-MDOKFSTUDIO-EDIT-020": { scope: "block-editing", kinds: ["nominal", "boundary", "refusal", "boundary", "nominal", "refusal", "refusal", "nominal", "nominal", "refusal", "boundary"], tests: 4 },
  "SwRS-MDOKFSTUDIO-EDIT-023": { scope: "block-editing", kinds: ["nominal", "refusal", "refusal", "boundary", "refusal", "refusal", "refusal", "refusal"], tests: 8 },
  "SwRS-MDOKFSTUDIO-EDIT-021": { scope: "block-editing", kinds: ["nominal", "boundary", "boundary", "boundary", "nominal", "boundary"], tests: 3 },
  "SwRS-MDOKFSTUDIO-EDIT-022": { scope: "block-editing", kinds: ["refusal", "refusal", "refusal", "refusal", "refusal", "nominal"], tests: 4 },
  "SwRS-MDOKFSTUDIO-EDIT-013": { scope: "block-editing", kinds: ["nominal", "nominal", "nominal", "nominal", "boundary", "refusal", "refusal", "boundary"], tests: 8 },
  "SwRS-MDOKFSTUDIO-EDIT-024": { scope: "block-editing", kinds: ["nominal", "boundary", "refusal", "refusal", "boundary", "nominal", "refusal"], tests: 5 },
  "SwRS-MDOKFSTUDIO-EDIT-027": { scope: "block-editing", kinds: ["nominal", "nominal", "nominal", "boundary", "refusal", "refusal", "nominal", "refusal"], tests: 4 },
  "SwRS-MDOKFSTUDIO-EDIT-045": { scope: "block-editing", kinds: ["nominal", "nominal", "nominal", "nominal", "boundary", "boundary", "refusal"], tests: 7 },
  "SwRS-MDOKFSTUDIO-MYST-008": { scope: "myst", kinds: ["nominal", "boundary", "nominal", "refusal", "refusal", "refusal", "refusal", "boundary", "boundary"], tests: 6 },
  "SwRS-MDOKFSTUDIO-REVIEW-024": { scope: "review-annotations", kinds: ["nominal", "nominal", "nominal", "refusal", "nominal", "refusal", "boundary", "boundary", "boundary"], tests: 2 },
  "SwRS-MDOKFSTUDIO-REVIEW-025": { scope: "review-annotations", kinds: ["nominal", "boundary", "refusal", "nominal", "boundary"], tests: 1 },
  "SwRS-MDOKFSTUDIO-REVIEW-026": { scope: "review-annotations", kinds: ["nominal", "nominal", "refusal", "nominal", "nominal", "boundary", "nominal", "boundary"], tests: 4 },
  "SwRS-MDOKFSTUDIO-REVIEW-003": { scope: "review-annotations", kinds: ["nominal", "boundary", "boundary", "refusal"], tests: 4 },
  "SwRS-MDOKFSTUDIO-REVIEW-027": { scope: "review-annotations", kinds: ["boundary", "nominal", "nominal", "nominal", "nominal", "nominal", "nominal", "nominal", "boundary", "nominal", "refusal"], tests: 10 },
  "SwRS-MDOKFSTUDIO-REVIEW-028": { scope: "review-annotations", kinds: ["nominal", "nominal", "nominal", "boundary", "boundary", "refusal", "boundary", "nominal"], tests: 3 },
  "SwRS-MDOKFSTUDIO-MYST-010": { scope: "myst", kinds: ["nominal", "boundary", "nominal", "boundary"], tests: 2 },
  "SwRS-MDOKFSTUDIO-MYST-007": { scope: "myst", kinds: ["nominal", "boundary", "boundary"], tests: 2 },
  "SwRS-MDOKFSTUDIO-MYST-011": { scope: "myst", kinds: ["nominal", "boundary", "refusal", "nominal", "refusal", "nominal", "refusal", "boundary", "nominal", "boundary"], tests: 8 },
  "SwRS-MDOKFSTUDIO-EDIT-009": { scope: "block-editing", kinds: ["nominal", "nominal", "boundary", "boundary", "boundary", "boundary"], tests: 15 },
  "SwRS-MDOKFSTUDIO-MYST-012": { scope: "myst", kinds: ["nominal", "nominal", "refusal", "boundary", "nominal", "refusal", "refusal"], tests: 4 },
};

const scenarioText = (kind: string, index: number): string => `### Scenario (${kind}): Frozen ${index + 1}\n\n- GIVEN a box\n- WHEN it is used\n- THEN it works\n\n`;

/** A requirements report of the frozen use cases and behaviours, in the shape of `fixtureReport`. */
export function frozenReport(): string {
  const requirements: unknown[] = FROZEN_USE_CASES.map((useCase) => requirement(useCase.id, "StRS", useCase.scope, {
    text: `## Frozen\n\n${useCase.mainPaths}\n<!-- okf:links:start -->\n`,
  }));
  for (const [id, behaviour] of Object.entries(FROZEN_BEHAVIOURS)) {
    const parents = FROZEN_USE_CASES.filter((useCase) => useCase.mainPaths.includes(id)).map((useCase) => useCase.id);
    requirements.push(requirement(id, "SwRS", behaviour.scope, {
      derivesFrom: parents,
      text: behaviour.kinds.map(scenarioText).join(""),
      testedIn: Array.from({ length: behaviour.tests }, (_, index) => `test/frozen/${id}-${index + 1}.test.ts`),
    }));
  }
  return JSON.stringify({ generated_at: "2026-11-21T10:00:00+00:00", totals: { combined_coverage_percent: 100 }, scopes: {}, requirements });
}
