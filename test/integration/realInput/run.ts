import * as assert from "node:assert/strict";
import * as path from "node:path";
import * as vscode from "vscode";
import { type Page } from "playwright-core";

import {
  DEFAULT_STRESS_REPEAT,
  hostStressPlan,
  STRESS_ON_DEMAND_SCENARIOS,
  STRESS_SCENARIOS_BY_HOST,
} from "../../shared/stressPlan";
import { run as runCheckboxToggle } from "../checkboxToggle.test";
import { run as runDiffPreviewScroll } from "../diffPreviewScroll.test";
import { run as runDropFiles } from "../dropFiles.test";
import { run as runPasteUrl } from "../pasteUrl.test";
import { scenarioFindInPreview } from "../findInPreview.test";
import { scenarioLinkedTargetSave } from "../linkedTargetSave";
import { scenarioTableMoves } from "../tableMoves";
import { scenarioListItemMoves } from "../listItemMoves";
import { scenarioLineEndingLeave } from "./lineEndingLeave";
import {
  connectWorkbench,
  createEvidence,
  type Evidence,
  setViewport,
} from "./harness";
import {
  scenarioFigureInsert,
  scenarioImagePaste,
  scenarioIncomingChanges,
  scenarioReviewThreads,
} from "../realWindowGaps";
import { scenarioTableStructure } from "../tableStructureReal";
import { scenarioToc } from "../tocWindow";
import { scenarioReadmeHtml } from "../readmeHtmlWindow";
import { scenarioMystBlocks } from "../mystBlocksWindow";
import { scenarioPerformanceProbe } from "../performanceProbe";
import { scenarioPerf547 } from "../perf547";
import { scenarioPerfComplex } from "../perfComplex";
import * as fs from "node:fs";
import { E2E_REPORT_ROOT } from "../../reportPaths";
import {
  tocLoopControl,
  tocLoopRounds,
  tocLoopSteps,
  tocLoopSummary,
  toggleDelayMaxMs,
  type TocLoopStepName,
  type TocLoopTally,
} from "../../shared/tocLoop";
import { DEFAULT_RUN_NAMES, QA210_REPLAY_NAMES, type DefaultRunName } from "../../shared/realInputNames";
import { loggedScenario } from "../../shared/scenarioLog";
import { setWorkbenchPage, takeFailureFocusDump } from "./common";
import { scenarioAlertTypePickProbe } from "./alertPickProbe";
import { scenarioTableInsertFromSlash } from "./tableInsertSlash";
import { installWorkbenchFocusTrace, withFocusDumpOnFailure, workbenchFocusDump } from "../../shared/workbenchFocusDump";
import { scenarioArrowNavigation, scenarioBlockMoveKeys, scenarioBlockMoveSelection, scenarioBlockSelection, scenarioCtrlEnterCommit, scenarioHiddenReviewMarks, scenarioOpenWithEditor, scenarioParagraphBlurCommit, scenarioReviewComments, scenarioTableCellBold, scenarioTableCellEnter, scenarioTableCellInlineCode, scenarioTableMinimalDiff, scenarioTodoToggle } from "./blockKeys";
import { scenarioEnterCommitsTextField, scenarioEscapeCancels, scenarioFrontmatterStructuralMinimalPatch, scenarioFrontmatterValueMinimalPatch, scenarioLinkPanel, scenarioLinkPanelPrefill, scenarioPalette, scenarioShortcuts, scenarioSlashMenu, scenarioTypingUndoGrouping, scenarioUndoStaysInEditor } from "./textEditing";
import { scenarioAlertDropdown, scenarioCaretAtClick, scenarioEditAffordances, scenarioEditModeNoReflow, scenarioEnterContinuesList, scenarioFigureEditor, scenarioPreviewKeepsMarkdown, scenarioSaveKeepsBlockInPlace, scenarioTabIndents, scenarioTableTab, scenarioTableToolbar } from "./editorWidgets";
import { scenarioAddFieldPositionAndEscape, scenarioBooleanOneClick, scenarioCommentBlockEdit, scenarioCustomKeyAndOpenNewField, scenarioFrontmatterActionsLayout, scenarioListEditorClickAndKeys, scenarioListLinkCompletion, scenarioReadableLinkDiagnostics, scenarioRefusedValueKeepsEditorUsable, scenarioRequiredAndPositionedAdd } from "./frontmatterFields";
import { scenarioContentPatchedInPlace, scenarioImageEditing, scenarioInsertAfterFinalFigure, scenarioInsertBlocksFromPreview, scenarioLargeDocumentPatched, scenarioPendingOverlayWithoutReload, scenarioPropertiesTableWithoutReload, scenarioStatusPageTwoLines, withIncrementalUpdates } from "./renderPatching";
import { scenarioFocusChangeKeepsPreviewStill, scenarioHiddenPreviewCatchesUp, scenarioPreviewGroupLock, scenarioTitleBarButton, scenarioToolbarState } from "./previewWindow";
import { scenarioFindRightAfterClick } from "./findAfterClick";
import { scenarioFindWideTable } from "./findWideTable";
import { scenarioLiveChart } from "./liveChart";
import { scenarioTableEscapeKeepsCellsLeft } from "./tableEscape";
import { scenarioLabelRenameAboveTable } from "./labelRenameAboveTable";
import { scenarioTableTabRow } from "./tableTabRow";
import { scenarioRawCopy } from "./rawCopy";
import { scenarioTableGridPaste, scenarioTableGridPasteFromHeader } from "./tableGridPaste";
import { scenarioTableInContainer } from "./tableInContainer";
import { scenarioTableShortDelimiter } from "./tableShortDelimiter";
import { scenarioColumnMoveKeepsBlockIdAtRowEnd, scenarioTailedTableMovesAndOpensCellEditor } from "./tableRowTokens";
import { scenarioUndoRestoresCommentMark } from "./tableCommentUndo";
import { scenarioCommentRetarget, scenarioCommentTextRetarget } from "./codeRetarget";
import { scenarioCommentFrames, scenarioCommentFramesChange } from "./imageFrames";
import {
  scenarioCommentDiagramFile, scenarioCommentDiagramPick, scenarioCommentPlantUml, scenarioCommentPlantUmlFile, scenarioCommentSequenceMessage,
} from "./diagramPick";
import { scenarioDiagramTextEdit } from "./diagramTextEdit";
import { scenarioWideTableTab } from "./wideTableTab";
import { scenarioRevertAfterExternalWriteRendersCell, scenarioUndoUnderCellEditorRendersTable } from "./tableStaleRender";
import { scenarioFlushBeforeBack, scenarioFlushBeforeLink, scenarioFlushBeforeTabSwitch, scenarioFlushCellAndFrontmatter, scenarioFlushFrontmatterKeptAsTyped } from "./flushBeforeNavigate";
import { scenarioLinkClickEditsInEditMode } from "./linkEditMode";
import { scenarioPendingLinkClickFollows, scenarioPendingLinkResolvesAfterHideShow } from "./pendingLink";
import { QA210_REPLAYS } from "./qa210Replays";
import { scenarioSourceStudioSplit } from "./sourceStudioPair";

/** One scenario of the default run, named in `test/shared/realInputNames.ts`. */
type Step = readonly [DefaultRunName, () => Promise<unknown>];

/**
 * The scenarios `just ci-stress` repeats in this window (see stressPlan.ts): the CR 041 ones failed
 * on CI as a race at least once; the CR 043 ones are the new real-window captures, proved here
 * before they stay in the required integration job. A new flake fix adds its scenario here.
 */
const STRESS_SCENARIOS: Record<string, (page: Page, evidence: Evidence) => Promise<void>> = {
  "frontmatter-rename": scenarioFrontmatterStructuralMinimalPatch,
  "frontmatter-title": scenarioEnterCommitsTextField,
  "table-tab": scenarioTableTab,
  "list-editor": scenarioListEditorClickAndKeys,
  "flush-cell-frontmatter": scenarioFlushCellAndFrontmatter,
  "flush-frontmatter-typed": scenarioFlushFrontmatterKeptAsTyped,
  "incoming-changes": scenarioIncomingChanges,
  "review-threads": scenarioReviewThreads,
  "image-paste": scenarioImagePaste,
  "linked-target-save": scenarioLinkedTargetSave,
  "slash-menu": scenarioSlashMenu,
  "save-position": scenarioSaveKeepsBlockInPlace,
  "alert-dropdown": scenarioAlertDropdown,
  // CR 328: the three steps that open a preview and click the edit toggle first. Each closes the
  // side bar before its preview opens and restores the state it found.
  "readme-html": scenarioReadmeHtml,
  toc: scenarioToc,
  "myst-blocks": scenarioMystBlocks,
  "find-in-preview": (page) => scenarioFindInPreview(page),
  // CR 326: palette lost a block editor to a late focus move once; checkbox-toggle hung once.
  palette: scenarioPalette,
  // A step of the trusted suite with its own CDP connection and evidence: it ignores the page and
  // evidence of the round and closes its own connection, so each round is the step as CI runs it.
  "checkbox-toggle": async () => runCheckboxToggle(),
  // CR 454: in the default plan after checkbox-toggle; both open their own CDP connection like it. The
  // key list is the default trusted list, then STRESS_ON_DEMAND_SCENARIOS.
  "paste-url": async () => runPasteUrl(),
  "drop-files": async () => runDropFiles(),
  // CR 453: on demand only (STRESS_ON_DEMAND_SCENARIOS), after the default names.
  "table-insert-slash": (page) => scenarioTableInsertFromSlash(page),
  // CR 464: on demand too; a step of the trusted suite that ignores the page of the round, like checkbox-toggle.
  "diff-preview-scroll": async () => runDiffPreviewScroll(),
  // CR 512: on demand too.
  "table-grid-paste-header": scenarioTableGridPasteFromHeader,
  // CR 559: on demand too (CI run 45853781390: the user-lock case of RI-T39 failed once).
  "preview-group-lock": scenarioPreviewGroupLock,
  // "wide-table-tab" is out of the stress table: its LASTCELL click was unstable (under investigation).
};

/** Runs the stress plan: every round gets its own evidence folder, so captures never repeat. */
async function runStress(page: Page): Promise<void> {
  assert.deepEqual(Object.keys(STRESS_SCENARIOS),
    [...STRESS_SCENARIOS_BY_HOST.trusted, ...STRESS_ON_DEMAND_SCENARIOS],
    "the stress table of the trusted window is the lists in test/shared/stressPlan.ts");
  const plan = hostStressPlan(process.env, "trusted", DEFAULT_STRESS_REPEAT);
  if (plan === undefined) {
    console.log("stress: no scenario of the trusted window was asked for");
    return;
  }
  console.log(`stress: ${plan.repeat} round(s) of ${plan.scenarios.join(", ")}`);
  for (let round = 1; round <= plan.repeat; round += 1) {
    const evidence = createEvidence("real-input");
    let passed = false;
    try {
      for (const name of plan.scenarios) {
        const started = Date.now();
        try {
          await STRESS_SCENARIOS[name]!(page, evidence);
        } catch (error) {
          throw new Error(`stress round ${round}/${plan.repeat}, scenario ${name}: `
            + `${error instanceof Error ? error.message : String(error)}`, { cause: error });
        }
        console.log(`PASS stress ${round}/${plan.repeat} ${name} (${Date.now() - started} ms)`);
      }
      passed = true;
    } finally {
      evidence.finish(passed, false);
    }
  }
  console.log(`stress: ${plan.repeat} round(s) passed`);
}

const TOC_LOOP_STEPS: Record<TocLoopStepName, (page: Page) => Promise<void>> = {
  "readme-html": scenarioReadmeHtml,
  toc: scenarioToc,
  "myst-blocks": scenarioMystBlocks,
};

/**
 * `STUDIO_REAL_INPUT_SCENARIO=toc-loop`: the steps of `STUDIO_TOC_LOOP_STEPS` (default
 * `readme-html,toc,myst-blocks`, the three steps that once reopened the side bar) in a round,
 * `STUDIO_TOC_LOOP` rounds (default 1). `STUDIO_TOC_LOOP_CONTROL=1` closes the side bar before each
 * step. Optionally with `STUDIO_TOGGLE_DELAY_MS` delays around the edit toggle. A failed round is
 * logged with its message (it carries the toggle state #205 records) and the loop goes on, so one
 * dispatch counts the clean and the failed rounds; the step fails at the end if any round failed.
 */
async function runTocLoop(page: Page): Promise<void> {
  // Validate both knobs before round 1: a bad value is a configuration error, not N failed rounds.
  const rounds = tocLoopRounds(process.env);
  const delayMax = toggleDelayMaxMs(process.env);
  const steps = tocLoopSteps(process.env);
  const control = tocLoopControl(process.env);
  const tally: TocLoopTally = { rounds, passed: 0, failed: 0, failures: [] };
  const summaryFile = path.join(E2E_REPORT_ROOT, "toc-loop-summary.json");
  const writeSummary = (): void => {
    fs.mkdirSync(E2E_REPORT_ROOT, { recursive: true });
    fs.writeFileSync(summaryFile, `${JSON.stringify(tally, null, 2)}\n`);
  };
  console.log(`toc-loop: ${rounds} round(s) of ${steps.join(",")}, side bar control ${control ? "on" : "off"}, `
    + `toggle delay up to ${delayMax} ms`);
  for (let round = 1; round <= rounds; round += 1) {
    const started = Date.now();
    let atFailure: string | undefined;
    try {
      // The dump is read where a step failed, before its cleanup closes the editors. The failures of
      // the toggle ran right after a step that reopens the side bar (CR 328): the default round
      // repeats that adjacency; the control closes the side bar before each step.
      for (const step of steps) {
        if (control) await vscode.commands.executeCommand("workbench.action.closeSidebar");
        await withFocusDumpOnFailure(page, () => TOC_LOOP_STEPS[step](page), (dump) => { atFailure = `${step}: ${dump}`; });
      }
      await vscode.commands.executeCommand("workbench.action.closeSidebar");
      tally.passed += 1;
      console.log(`PASS toc-loop ${round}/${rounds} (${Date.now() - started} ms)`);
    } catch (error) {
      tally.failed += 1;
      const message = error instanceof Error ? error.message : String(error);
      tally.failures.push(`round ${round}: ${message}`);
      console.error(`FAIL toc-loop ${round}/${rounds} (${Date.now() - started} ms): ${message}`);
      if (atFailure !== undefined) console.error(`toc-loop round ${round}, workbench focus at the failing step: ${atFailure}`);
      console.error(`toc-loop round ${round}, workbench focus after the scenario's cleanup: ${await workbenchFocusDump(page)}`);
    }
    // After every round, so a deadline kill keeps the tally so far.
    writeSummary();
  }
  console.log(tocLoopSummary(tally));
  if (tally.failed > 0) throw new Error(`${tocLoopSummary(tally)}. ${tally.failures.join(" || ")}`);
}

export async function run(): Promise<void> {
  const { browser, page } = await connectWorkbench();
  const evidence = createEvidence("real-input");
  let passed = false;
  let complete = false;
  setWorkbenchPage(page);
  // Records the focus moves of the workbench, so a failure dump can name what took the focus.
  await installWorkbenchFocusTrace(page);
  try {
    await setViewport(page, { width: 1400, height: 900 });
    await vscode.commands.executeCommand("workbench.action.closeSidebar");
    await vscode.commands.executeCommand("workbench.action.closeAuxiliaryBar");
    // A single scenario: the registry completeness check is skipped. The stress rounds keep their own
    // evidence; the performance probe and perf-547 measure and report (not part of the integration job).
    const single: Record<string, () => Promise<void>> = {
      toolbar: () => scenarioToolbarState(page, evidence),
      stress: () => runStress(page),
      "toc-loop": () => runTocLoop(page),
      probe: () => scenarioPerformanceProbe(page),
      "perf-547": () => scenarioPerf547(browser, page),
      "perf-complex": () => scenarioPerfComplex(browser, page),
      "link-prefill": () => scenarioLinkPanelPrefill(page, evidence),
      "table-cell-inline-code": () => scenarioTableCellInlineCode(page, evidence),
      "table-moves": () => scenarioTableMoves(page),
      "list-item-moves": () => scenarioListItemMoves(page),
      "line-ending-leave": () => scenarioLineEndingLeave(page),
      "wide-table-tab": () => scenarioWideTableTab(page, evidence),
      "table-stale-render": async () => {
        await scenarioUndoUnderCellEditorRendersTable(page);
        await scenarioRevertAfterExternalWriteRendersCell(page);
      },
      "table-escape": () => scenarioTableEscapeKeepsCellsLeft(page),
      "label-rename-above-table": () => scenarioLabelRenameAboveTable(page),
      "table-tab-row": () => scenarioTableTabRow(page),
      "table-short-delimiter": () => scenarioTableShortDelimiter(page),
      "table-grid-paste": async () => {
        await scenarioTableGridPaste(page);
        await scenarioTableGridPasteFromHeader(page);
      },
      "raw-copy": () => scenarioRawCopy(page),
      "table-in-container": () => scenarioTableInContainer(page),
      "table-row-tokens": async () => {
        await scenarioColumnMoveKeepsBlockIdAtRowEnd(page);
        await scenarioTailedTableMovesAndOpensCellEditor(page);
      },
      "table-comment-undo": () => scenarioUndoRestoresCommentMark(page),
      "comment-retarget": () => scenarioCommentRetarget(page),
      "comment-text-retarget": () => scenarioCommentTextRetarget(page),
      "comment-frames": () => scenarioCommentFrames(page),
      "comment-frames-change": () => scenarioCommentFramesChange(page),
      "comment-diagram-pick": () => scenarioCommentDiagramPick(page),
      "comment-sequence-message": () => scenarioCommentSequenceMessage(page),
      "comment-diagram-file": () => scenarioCommentDiagramFile(page),
      "comment-plantuml": () => scenarioCommentPlantUml(page),
      "comment-plantuml-file": () => scenarioCommentPlantUmlFile(page),
      "diagram-text-edit": () => scenarioDiagramTextEdit(page),
      "find-after-click": () => scenarioFindRightAfterClick(page),
      "find-wide-table": () => scenarioFindWideTable(page),
      "live-chart": () => scenarioLiveChart(page, evidence),
      "alert-type-pick-probe": () => scenarioAlertTypePickProbe(page),
      "link-edit-mode": () => scenarioLinkClickEditsInEditMode(page, evidence),
      "pending-link-click": () => scenarioPendingLinkClickFollows(page, evidence),
      "pending-link-hide-show": () => scenarioPendingLinkResolvesAfterHideShow(page, evidence),
      "source-studio-split": () => scenarioSourceStudioSplit(page, evidence),
      "qa210-replays": async () => {
        for (const replay of QA210_REPLAYS) await replay(page);
      },
    };
    const only = single[process.env.STUDIO_REAL_INPUT_SCENARIO ?? ""];
    if (only) {
      await loggedScenario("real-input", process.env.STUDIO_REAL_INPUT_SCENARIO ?? "", only);
      passed = true;
      return;
    }
    // Every scenario of the default run goes through `loggedScenario`: one `passed:` or `failed:` line each.
    const steps: ReadonlyArray<Step> = [
      ["paragraph-blur-commit", () => scenarioParagraphBlurCommit(page, evidence)],
      ["comment-block-edit", () => scenarioCommentBlockEdit(page, evidence)],
      ["ctrl-enter-commit", () => scenarioCtrlEnterCommit(page, evidence)],
      ["review-comments", () => scenarioReviewComments(page, evidence)],
      ["hidden-review-marks", () => scenarioHiddenReviewMarks(page)],
      ["todo-toggle", () => scenarioTodoToggle(page)],
      ["arrow-navigation", () => scenarioArrowNavigation(page, evidence)],
      ["table-cell-enter", () => scenarioTableCellEnter(page, evidence)],
      ["table-cell-bold", () => scenarioTableCellBold(page, evidence)],
      ["table-cell-inline-code", () => scenarioTableCellInlineCode(page, evidence)],
      ["table-insert-slash", () => scenarioTableInsertFromSlash(page)],
      ["table-minimal-diff", () => scenarioTableMinimalDiff(page, evidence)],
      ["open-with-editor", () => scenarioOpenWithEditor(page, evidence)],
      ["frontmatter-value-minimal-patch", () => scenarioFrontmatterValueMinimalPatch(page, evidence)],
      ["frontmatter-rename", () => scenarioFrontmatterStructuralMinimalPatch(page, evidence)],
      ["frontmatter-title", () => scenarioEnterCommitsTextField(page, evidence)],
      ["escape-cancels", () => scenarioEscapeCancels(page, evidence)],
      ["typing-undo-grouping", () => scenarioTypingUndoGrouping(page, evidence)],
      ["undo-stays-in-editor-side", () => scenarioUndoStaysInEditor(page, evidence, "side")],
      ["undo-stays-in-editor-open-with", () => scenarioUndoStaysInEditor(page, evidence, "open-with")],
      ["enter-continues-list", () => scenarioEnterContinuesList(page, evidence)],
      ["tab-indents", () => scenarioTabIndents(page, evidence)],
      ["shortcuts", () => scenarioShortcuts(page, evidence)],
      ["palette", () => scenarioPalette(page, evidence)],
      ["slash-menu", () => scenarioSlashMenu(page, evidence)],
      ["link-panel", () => scenarioLinkPanel(page, evidence)],
      ["link-prefill", () => scenarioLinkPanelPrefill(page, evidence)],
      ["alert-dropdown", () => scenarioAlertDropdown(page, evidence)],
      // Does a user's alert type pick (keyboard, real mouse press) reach the file? Logs
      // ALERT-PICK-PROBE lines; runs once here, not in the stress rounds.
      ["alert-type-pick-probe", () => scenarioAlertTypePickProbe(page)],
      ["figure-editor", () => scenarioFigureEditor(page, evidence)],
      ["preview-keeps-markdown", () => scenarioPreviewKeepsMarkdown(page, evidence)],
      ["caret-at-click", () => scenarioCaretAtClick(page, evidence)],
      ["edit-affordances", () => scenarioEditAffordances(page, evidence)],
      ["edit-mode-no-reflow", () => scenarioEditModeNoReflow(page, evidence)],
      ["table-tab", () => scenarioTableTab(page, evidence)],
      ["table-toolbar", () => scenarioTableToolbar(page, evidence)],
      // QA replay c5-1: Tab through a table wider than the preview keeps the cell editor in view.
      ["wide-table-tab", () => scenarioWideTableTab(page, evidence)],
      // QA replay 271-c2-1: Escape cancels only the open cell; the cells left keep their text.
      ["table-escape", () => scenarioTableEscapeKeepsCellsLeft(page)],
      // QA replay 271-c1-1: the rename field of a table label opens above the icon, clear of the cells.
      ["label-rename-above-table", () => scenarioLabelRenameAboveTable(page)],
      // QA replay 271-c3-1: a table with a two-dash delimiter row opens the cell editor.
      ["table-short-delimiter", () => scenarioTableShortDelimiter(page)],
      // QA replay 271-c5-2: a spreadsheet paste into a cell fills the cells from it.
      ["table-grid-paste", () => scenarioTableGridPaste(page)],
      // CR-512: the same from a header cell, with the rows the table does not have yet.
      ["table-grid-paste-header", () => scenarioTableGridPasteFromHeader(page)],
      // CR-480: a Select all and a copy put the Markdown on the clipboard.
      ["raw-copy", () => scenarioRawCopy(page)],
      // QA replay 271-c3-3: a table inside a quote, an alert or an admonition opens the cell editor.
      ["table-in-container", () => scenarioTableInContainer(page)],
      // QA replays 271-c1b-1 and 271-c1b-2: block ids and tokens at the end of a table row.
      ["table-row-tokens", () => scenarioColumnMoveKeepsBlockIdAtRowEnd(page)],
      ["table-row-tokens-tailed", () => scenarioTailedTableMovesAndOpensCellEditor(page)],
      // QA replays 271-c3-2 and 271-c6-1: the preview table shows the buffer after an undo or a revert.
      ["table-stale-render", () => scenarioUndoUnderCellEditorRendersTable(page)],
      ["table-stale-render-revert", () => scenarioRevertAfterExternalWriteRendersCell(page)],
      // QA replay 271-c1b-3: an undone row delete brings the comment mark back.
      ["table-comment-undo", () => scenarioUndoRestoresCommentMark(page)],
      // CR-589: a grip dragged and "Set target", by real mouse.
      ["comment-retarget", () => scenarioCommentRetarget(page)],
      // CR-629: the end grip of a comment on text dragged, by real mouse.
      ["comment-text-retarget", () => scenarioCommentTextRetarget(page)],
      // CR-590: frames drawn on an image, by real mouse.
      ["comment-frames", () => scenarioCommentFrames(page)],
      ["comment-frames-change", () => scenarioCommentFramesChange(page)],
      // CR-698: a box of a flowchart picked and commented, then given another box, by real mouse.
      ["comment-diagram-pick", () => scenarioCommentDiagramPick(page)],
      // CR-731: a message of a sequence diagram picked and commented, by real mouse.
      ["comment-sequence-message", () => scenarioCommentSequenceMessage(page)],
      // CR-732: a box of a flowchart kept in a file commented, by real mouse.
      ["comment-diagram-file", () => scenarioCommentDiagramFile(page)],
      // CR-733: a message and a component of two PlantUML diagrams commented, by real mouse.
      ["comment-plantuml", () => scenarioCommentPlantUml(page)],
      // CR-734: a component of a PlantUML diagram kept in a file commented, by real mouse.
      ["comment-plantuml-file", () => scenarioCommentPlantUmlFile(page)],
      // CR-753: the text of an arrow and of a box edited in place, by real mouse and keyboard.
      ["diagram-text-edit", () => scenarioDiagramTextEdit(page)],
      ["table-structure", () => scenarioTableStructure(page)],
      ["table-moves", () => scenarioTableMoves(page)],
      ["list-item-moves", () => scenarioListItemMoves(page)],
      // CR 436: an editor left without a change never stays on "Saving Markdown…", CR LF or LF file.
      ["line-ending-leave", () => scenarioLineEndingLeave(page)],
      ["boolean-one-click", () => scenarioBooleanOneClick(page, evidence)],
      ["list-editor", () => scenarioListEditorClickAndKeys(page, evidence)],
      ["list-link-completion", () => scenarioListLinkCompletion(page, evidence)],
      ["frontmatter-actions-layout", () => scenarioFrontmatterActionsLayout(page, evidence)],
      ["required-and-positioned-add", () => scenarioRequiredAndPositionedAdd(page, evidence)],
      ["custom-key-and-open-new-field", () => scenarioCustomKeyAndOpenNewField(page, evidence)],
      ["add-field-position-and-escape", () => scenarioAddFieldPositionAndEscape(page, evidence)],
      ["readable-link-diagnostics", () => scenarioReadableLinkDiagnostics(page, evidence)],
      ["refused-value-keeps-editor-usable", () => scenarioRefusedValueKeepsEditorUsable(page)],
      // QA 210 replays (CR 228): one fixture each, real mouse and keys.
      ...QA210_REPLAYS.map((replay, index): Step => [QA210_REPLAY_NAMES[index], () => replay(page)]),
      ["insert-blocks-from-preview", () => scenarioInsertBlocksFromPreview(page, evidence)],
      ["insert-after-final-figure", () => scenarioInsertAfterFinalFigure(page, evidence)],
      ["block-move-keys", () => scenarioBlockMoveKeys(page, evidence)],
      ["block-selection", () => scenarioBlockSelection(page, evidence)],
      ["block-move-selection", () => scenarioBlockMoveSelection(page, evidence)],
      ["image-editing", () => scenarioImageEditing(page, evidence)],
      ["focus-change-keeps-preview-still", () => scenarioFocusChangeKeepsPreviewStill(page, evidence)],
      ["hidden-preview-catches-up", () => scenarioHiddenPreviewCatchesUp(page, evidence)],
      ["flush-before-link", () => scenarioFlushBeforeLink(page, evidence)],
      ["link-edit-mode", () => scenarioLinkClickEditsInEditMode(page, evidence)],
      ["pending-link-click", () => scenarioPendingLinkClickFollows(page, evidence)],
      ["pending-link-hide-show", () => scenarioPendingLinkResolvesAfterHideShow(page, evidence)],
      ["flush-before-back", () => scenarioFlushBeforeBack(page, evidence)],
      ["flush-before-tab-switch", () => scenarioFlushBeforeTabSwitch(page, evidence)],
      ["flush-cell-frontmatter", () => scenarioFlushCellAndFrontmatter(page, evidence)],
      ["flush-frontmatter-typed", () => scenarioFlushFrontmatterKeptAsTyped(page, evidence)],
      ["find-after-click", () => scenarioFindRightAfterClick(page)],
      ["find-wide-table", () => scenarioFindWideTable(page)],
      // CR-503: a Vega-Lite chart is a live SVG, its hover detail shows, and the real CSP records no violation.
      ["live-chart", () => scenarioLiveChart(page, evidence)],
      ["save-position", () => scenarioSaveKeepsBlockInPlace(page, evidence)],
      ["status-page-two-lines", () => scenarioStatusPageTwoLines(page, evidence)],
      ["title-bar-button", () => scenarioTitleBarButton(page, evidence)],
      ["toolbar", () => scenarioToolbarState(page, evidence)],
      ["preview-group-lock", () => scenarioPreviewGroupLock(page, evidence)],
      // CR-575: the split of a Studio tab, a link of the Studio pane and an Explorer click, by real input.
      ["source-studio-split", () => scenarioSourceStudioSplit(page, evidence)],
      // RI-T43 describes the document-assignment path, which the setting keeps available.
      ["pending-overlay-without-reload", () => withIncrementalUpdates(false, () => scenarioPendingOverlayWithoutReload(page, evidence))],
      ["properties-table-without-reload", () => scenarioPropertiesTableWithoutReload(page, evidence)],
      ["content-patched-in-place", () => scenarioContentPatchedInPlace(page, evidence)],
      ["large-document-patched", () => scenarioLargeDocumentPatched(page, evidence)],
      // CR 043 (P9 T2): real-window gap fill, also in the stress plan.
      ["incoming-changes", () => scenarioIncomingChanges(page, evidence)],
      ["review-threads", () => scenarioReviewThreads(page, evidence)],
      ["image-paste", () => scenarioImagePaste(page, evidence)],
      ["figure-insert", () => scenarioFigureInsert(page, evidence)],
    ];
    assert.deepEqual(steps.map(([name]) => name), DEFAULT_RUN_NAMES,
      "the default run is the list of names in test/shared/realInputNames.ts");
    assert.equal(QA210_REPLAYS.length, QA210_REPLAY_NAMES.length, "every QA 210 replay has a name in realInputNames.ts");
    for (const [name, scenario] of steps) await loggedScenario("real-input", name, scenario);
    passed = true;
    complete = true;
  } catch (error) {
    // Where the workbench focus was when the step failed (read before the scenario closed its
    // editors), then where it is now, after that cleanup and before the browser detaches.
    const atFailure = takeFailureFocusDump();
    if (atFailure !== undefined) console.error(`Real-input failure, at the failing step: ${atFailure}`);
    console.error(`Real-input failure, after the scenario's cleanup: ${await workbenchFocusDump(page)}`);
    throw error;
  } finally {
    evidence.finish(passed, complete);
    await browser.close();
  }
}
