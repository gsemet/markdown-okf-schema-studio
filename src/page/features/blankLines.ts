/**
 * The blank-line blocks of edit mode: one reachable block for each shown blank line (CommonMark blank
 * lines, or the empty `>` lines of a quote; the separator Markdown needs stays hidden). The host finds
 * the ranges of shown lines and appends them as the last element of the content
 * (`<div hidden data-okf-blank-runs="L-E L-L">`); the page reads the list only there, so authored
 * content cannot forge one. A range is located once, and its blocks (`{ line: n, endLine: n }`, one
 * per line, in line order) all go at that spot. The blocks are the page's own
 * elements (never mapped to a source line, so no other feature takes them for a block of the
 * document): they are made here and tracked here. Where a block goes, and which runs show nothing
 * (a fence, a table, a closed dropdown, a folded section), is decided in `blankRunHosts.ts`: a run
 * inside a container shows inside it, and keeps the line the host reads the container's indent from
 * (`itemLine` for a list item, `containerLine` for any other container).
 */

import { changedLines, type ContentChange } from "../modules/contentChange";
import { createDeleteBlockButton } from "../modules/deleteBlockButton";
import { type BlankLines, type PageRuntime } from "./pageRuntime";
import { hasClass, locateRun, placeInHost, prepareRunBlocks, type Host, type RunLines } from "./blankRunHosts";

const CONTENT_ID = "sphinx-myst-preview-content";
const RUNS_ATTRIBUTE = "data-okf-blank-runs";
const BLOCK_CLASS = "sphinx-preview-blank-lines";
const INSERT_POINT_CLASS = "sphinx-preview-insert-point";
const SELECTED_ATTRIBUTE = "data-sphinx-preview-block-selected";
const RUN_PATTERN = /^([1-9][0-9]{0,8})-([1-9][0-9]{0,8})$/u;

interface Run extends RunLines {
  /** The first line of the range this block came from (its run, for the selection after a delete). */
  first: number;
  /** A run inside a list: the first line of the list item that holds its block. */
  itemLine?: number;
  /** A run inside another container: the line the host reads its indent from. */
  containerLine?: number;
  /** The top-level block that holds the run, for a run inside a container it holds. */
  holder?: HTMLElement;
  /** True for a run shown inside a container (a footnote included). */
  inside?: true;
}

// @implements_req SwRS-MDOKFSTUDIO-EDIT-049
/** The ranges of the host's list, in order; a malformed or overlapping entry is dropped (a range may be one line). */
function parseRuns(value: string | null): RunLines[] {
  const runs: RunLines[] = [];
  for (const entry of (value ?? "").split(" ")) {
    const match = RUN_PATTERN.exec(entry);
    if (!match) continue;
    const run = { line: Number(match[1]), endLine: Number(match[2]) };
    const last = runs[runs.length - 1];
    if (run.endLine >= run.line && (!last || run.line > last.endLine)) runs.push(run);
  }
  return runs;
}

/** The blank-line blocks of a page. */
export function installBlankLines(rt: PageRuntime): BlankLines {
  const { document, state } = rt;
  const runs = new Map<HTMLElement, Run>();
  let selectedBlock: HTMLElement | undefined;
  // The list the last refresh read, as the host wrote it: a patch that leaves it as it was, and changes
  // nothing near a shown blank line, leaves the blocks where they are.
  let lastRunsText = "";

  // The list of the host: the last element of the content that the page did not make itself, found from
  // the end (the content is not read as a whole).
  function readRunsText(): string {
    const content = document.getElementById?.(CONTENT_ID);
    const children = content?.children;
    for (let index = (children?.length ?? 0) - 1; children && index >= 0; index -= 1) {
      const child = children[index] as HTMLElement;
      if (runs.has(child) || hasClass(child, INSERT_POINT_CLASS)) continue;
      return child.getAttribute(RUNS_ATTRIBUTE) ?? "";
    }
    return "";
  }

  function readRuns(): RunLines[] {
    return parseRuns(readRunsText());
  }

  function remove(block: HTMLElement): void {
    if (selectedBlock === block) selectedBlock = undefined;
    runs.delete(block);
    block.remove();
  }

  // @implements_req SwRS-MDOKFSTUDIO-EDIT-051
  function open(block: HTMLElement): void {
    const run = runs.get(block);
    if (!run || !state.editMode || state.activeFrontmatterEdit) return;
    rt.blockEditor.openBlockEditor(
      block,
      undefined,
      {
        line: run.line,
        endLine: run.line,
        insertAfterLine: run.line - 1,
        replaceBlankRun: {
          line: run.line,
          endLine: run.line,
          ...(run.itemLine !== undefined ? { itemLine: run.itemLine } : {}),
          ...(run.containerLine !== undefined ? { containerLine: run.containerLine } : {}),
        },
      },
      "end",
    );
  }

  function create(): HTMLElement {
    const block = document.createElement("div");
    block.className = BLOCK_CLASS;
    block.setAttribute("role", "button");
    block.setAttribute("tabindex", "0");
    block.setAttribute("aria-label", "Blank line. Press Enter to write a block here.");
    block.setAttribute("data-okf-blank-label", "Blank line");
    block.appendChild(createDeleteBlockButton(document, () => {
      rt.selection.requestDeleteBlankLines(block);
    }));
    block.addEventListener("click", (event) => {
      event.preventDefault?.();
      event.stopPropagation?.();
      // Shift+click extends a block selection; a blank-line block never joins it.
      if ((event as MouseEvent).shiftKey) return;
      open(block);
    });
    return block;
  }

  // Puts `block` where its run is: after the insertion bar that follows the block above it, before
  // the "Start writing" entry of an empty body, or first in the content. `hasProperties` says whether
  // the page shows the front matter section.
  function place(block: HTMLElement, above: HTMLElement | undefined, hasProperties: () => boolean): void {
    const content = document.getElementById?.(CONTENT_ID);
    const points = rt.insertPoints.points();
    const start = points.find((point) => hasClass(point, `${INSERT_POINT_CLASS}--start`));
    const isProperties = above?.getAttribute("data-okf-properties") !== null && above !== undefined;
    if (!above) {
      if (start && start.getAttribute("data-sphinx-insert-after-line") === "0" && !hasProperties()) {
        start.insertAdjacentElement("beforebegin", block);
      } else if (hasProperties()) {
        const afterProperties = points.find((point) => point.getAttribute("data-sphinx-insert-after-line") === "0");
        if (afterProperties) afterProperties.insertAdjacentElement("afterend", block);
        else content?.insertBefore(block, content.firstChild);
      } else {
        content?.insertBefore(block, content.firstChild);
      }
      return;
    }
    const afterLine = isProperties ? 0 : rt.blocks.blockRange(above).endLine;
    const point = points.find((candidate) => candidate.getAttribute("data-sphinx-insert-after-line") === String(afterLine));
    if (point && start === point) {
      point.insertAdjacentElement("beforebegin", block);
      return;
    }
    (point ?? above.closest?.("pre") ?? above).insertAdjacentElement("afterend", block);
  }

  // True while the block is in the content: a content swap detaches the list that held a block
  // inside a list item, but the block keeps its parent, so the chain of parents is followed.
  function inContent(block: HTMLElement): boolean {
    const content = document.getElementById?.(CONTENT_ID);
    for (let parent = block.parentNode as Node | null; parent; parent = parent.parentNode) {
      if (parent === content) return true;
    }
    return false;
  }

  // The children of a container that are not the page's own: blank-line blocks, editor frame, insertion bars.
  const skipOwn = (child: HTMLElement): boolean =>
    runs.has(child) || child === state.activeBlockEdit?.element || hasClass(child, INSERT_POINT_CLASS);

  // A run shown inside a container is attached while the block is in the document: a content swap
  // detaches the old container, and the block keeps its parent.
  const attached = (block: HTMLElement, run: Run): boolean =>
    run.inside ? inContent(block) : Boolean(block.parentNode);

  // The change whose numbering the blocks carry (refresh runs up to three times for one patch): they took
  // its line shift, or were placed again for it.
  let numberedFor: ContentChange | undefined;

  const lineOf = (element: Element | undefined, attribute: string): number | undefined => {
    const line = Number(element?.getAttribute?.(attribute));
    return Number.isSafeInteger(line) && line >= 1 ? line : undefined;
  };

  // The lines of the host's list, when they are exactly `lines` (every line once): the blocks then are
  // the ones the list asks for.
  function listHolds(text: string, lines: ReadonlySet<number>): boolean {
    let count = 0;
    for (const range of parseRuns(text)) count += range.endLine - range.line + 1;
    if (count !== lines.size) return false;
    return parseRuns(text).every((range) => {
      for (let line = range.line; line <= range.endLine; line += 1) if (!lines.has(line)) return false;
      return true;
    });
  }

  // True when the patch left every shown blank line as it was: the host's list is the same, every block is
  // still in the content and no run sits within a line of a changed block. When lines were added or removed,
  // the runs from the first kept block after the change keep their block and take their new line number,
  // as the insertion bars do (a write on the run, no layout read; also when the others are placed again,
  // which then keeps those blocks); the host's list must then be the old one with those lines shifted. A
  // run next to the change or among the changed blocks, a new or a gone run, or an open blank-line editor
  // places the runs again with a read of the whole content: that is the known limit of the blank lines.
  function untouchedBy(change: ContentChange | undefined, text: string): boolean {
    if (!change || change.whole) return false;
    const span = changedLines(change);
    if (!span) return false;
    const shifts = change.lineDelta !== 0;
    if (!shifts && text !== lastRunsText) return false;
    // The blocks already carry the numbering of this change when the refresh ran before for it.
    const delta = change === numberedFor ? 0 : change.lineDelta;
    // The runs that move: from the first line (old numbering) of the first block kept after the change.
    let from = Number.POSITIVE_INFINITY;
    if (shifts) {
      if (state.activeBlockEdit?.replaceBlankRun) return false;
      const start = change.after === undefined ? undefined : lineOf(change.after, "data-sphinx-source-line");
      if (start !== undefined) from = start - delta;
      else if (change.after !== undefined) return false;
    }
    let touched = false;
    const moving: Run[] = [];
    const lines = new Set<number>();
    for (const [block, run] of runs) {
      if (!attached(block, run) || (run.holder && !run.holder.isConnected)) {
        touched = true;
        continue;
      }
      const first = Math.min(run.line, run.itemLine ?? run.line, run.containerLine ?? run.line);
      if (first >= from) {
        moving.push(run);
        lines.add(run.line + delta);
        continue;
      }
      if (run.line >= span.from - 1 && (shifts || first <= span.to + 1)) touched = true;
      lines.add(run.line);
    }
    for (const run of moving) {
      run.line += delta;
      run.endLine += delta;
      run.first += delta;
      if (run.itemLine !== undefined) run.itemLine += delta;
      if (run.containerLine !== undefined) run.containerLine += delta;
    }
    if (shifts) numberedFor = change;
    return !touched && (!shifts || listHolds(text, lines));
  }

  // @implements_req SwRS-MDOKFSTUDIO-EDIT-049
  function refresh(change?: ContentChange): void {
    const editing = state.activeBlockEdit?.replaceBlankRun ? state.activeBlockEdit.target : undefined;
    if (!state.editMode) {
      Array.from(runs.keys()).filter((block) => block !== editing).forEach(remove);
      return;
    }
    // No shown blank line, and none known: nothing to place, nothing to read the blocks for.
    const text = readRunsText();
    if (runs.size === 0 && parseRuns(text).length === 0) {
      lastRunsText = text;
      return;
    }
    if (untouchedBy(change, text)) {
      lastRunsText = text;
      return;
    }
    lastRunsText = text;
    numberedFor = change;
    // One read of the page for every run of this placement: a patch replaces the elements, so nothing
    // is kept for the next one.
    const tree = rt.blocks.readBlockTree();
    const blocks = prepareRunBlocks(rt, tree.topLevelMappedBlocks());
    // The front matter section is looked for at most once: a lookup that finds none reads the whole page.
    let properties: boolean | undefined;
    const hasProperties = (): boolean => (properties ??= Boolean(rt.blocks.propertiesSection()));
    const kept = new Set<HTMLElement>();
    const put = (block: HTMLElement, spot: NonNullable<ReturnType<typeof locateRun>>, run: RunLines): void => {
      if ("host" in spot) placeInHost(block, spot.host, run, tree, skipOwn);
      else place(block, spot.above, hasProperties);
    };
    const runOfHost = (found: Run, host: Host): Run => ({
      ...found,
      inside: true,
      ...(host.itemLine !== undefined ? { itemLine: host.itemLine } : {}),
      ...(host.containerLine !== undefined ? { containerLine: host.containerLine } : {}),
      ...(host.holder ? { holder: host.holder } : {}),
    });
    if (editing) {
      kept.add(editing as HTMLElement);
      // A swap of the content dropped the block and its editor frame: they go back where the run was.
      const held = runs.get(editing as HTMLElement);
      const frame = state.activeBlockEdit?.element;
      if (held && !attached(editing as HTMLElement, held)) {
        const spot = locateRun(rt, held, blocks, tree);
        if (spot) put(editing as HTMLElement, spot, held);
        if (frame) (editing as HTMLElement).insertAdjacentElement("afterend", frame);
      }
    }
    const existing = new Map<string, HTMLElement>();
    const keyOf = (run: Run): string => `${run.line}-${run.itemLine ?? ""}-${run.containerLine ?? ""}`;
    runs.forEach((run, block) => {
      if (attached(block, run)) existing.set(keyOf(run), block);
    });
    // A block goes right after the previous one of its range (after its editor frame, when it has one).
    const putAfter = (block: HTMLElement, previous: HTMLElement): void => {
      const frame = state.activeBlockEdit?.element;
      const anchor = previous === editing && frame && previous.nextElementSibling === frame ? frame : previous;
      if (anchor.nextElementSibling !== block) anchor.insertAdjacentElement("afterend", block);
    };
    for (const found of readRuns()) {
      const spot = locateRun(rt, found, blocks, tree);
      if (!spot) continue;
      const base: Run = "host" in spot ? runOfHost({ ...found, first: found.line }, spot.host) : { ...found, first: found.line };
      let previous: HTMLElement | undefined;
      for (let line = found.line; line <= found.endLine; line += 1) {
        const run: Run = { ...base, line, endLine: line };
        let block = existing.get(keyOf(run));
        const known = block !== undefined;
        if (!block) {
          block = create();
          existing.set(keyOf(run), block);
        }
        runs.set(block, run);
        kept.add(block);
        if (!known || block !== editing) {
          if (previous) putAfter(block, previous);
          else put(block, spot, found);
        }
        previous = block;
      }
    }
    Array.from(runs.keys()).filter((block) => !kept.has(block)).forEach(remove);
  }

  function select(block: HTMLElement | undefined, scroll = true): void {
    if (selectedBlock && selectedBlock !== block) selectedBlock.removeAttribute(SELECTED_ATTRIBUTE);
    selectedBlock = block;
    if (!block) return;
    block.setAttribute(SELECTED_ATTRIBUTE, "true");
    if (scroll) rt.scroll.ownScroll(() => block.scrollIntoView?.({ block: "nearest", inline: "nearest" }));
    block.focus?.({ preventScroll: true });
  }

  // A dropdown that opens or closes shows or hides the blocks inside it. `toggle` does not bubble, so
  // the listener is in the capture phase on the content.
  document.getElementById?.(CONTENT_ID)?.addEventListener("toggle", () => refresh(), true);

  return {
    refresh,
    blocks: () => Array.from(runs.keys()),
    runOf: (block) => runs.get(block as HTMLElement),
    blockOfTarget(target) {
      for (let element = target as HTMLElement | null; element; element = element.parentElement) {
        if (runs.has(element)) return element;
      }
      return undefined;
    },
    selected: () => selectedBlock,
    select,
    open,
  };
}
