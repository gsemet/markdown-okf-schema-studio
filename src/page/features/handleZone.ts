/**
 * Where the edit handles that take no room are built: the row and column handles of tables, the
 * handles of list items and the insertion bars. They are built for the blocks that are near the view
 * (the measured zone of `blockLayout.ts`: the viewport plus a margin) and stay while their block does.
 * Turning edit mode on shows or hides them by CSS and builds those of the blocks near the view, so
 * the work of a toggle does not grow with the document. A content change builds them again for the
 * blocks near the view; the first Tab in edit mode (outside an open block editor) builds the rest, so the Tab order is the one of a
 * page that has every handle.
 */

import type { ContentChange } from "../modules/contentChange";
import type { HandleZone, PageRuntime } from "./pageRuntime";

// @implements_req SwRS-MDOKFSTUDIO-EDIT-138
/** Installs the handle zone: it follows the measured zone and the first Tab of edit mode. */
export function installHandleZone(rt: PageRuntime): HandleZone {
  const { document, state } = rt;
  // The top-level blocks that have their handles, and whether every block of the page has.
  const built = new Set<Element>();
  let everything = false;
  // A content setup is under way: it measures the view, then calls `contentChanged`, which builds once.
  let held = false;

  const inOrder = (left: Element, right: Element): number =>
    left.compareDocumentPosition(right) & 4 ? -1 : 1;

  /** The top-level blocks of the measured zone; undefined when the page cannot say. */
  function nearBlocks(): HTMLElement[] | undefined {
    const near = rt.scroll.nearElements?.();
    if (!near || near.length === 0) return undefined;
    const tops = new Set<HTMLElement>();
    near.forEach((element) => {
      const top = element.isConnected ? rt.blocks.topLevelOf(element) : undefined;
      if (top) tops.add(top);
    });
    return tops.size > 0 ? [...tops] : undefined;
  }

  // The tables with row handles (the width mode keeps their room on the left, so a table that gains the
  // handles after it was measured is measured again, as the page-wide build, which ran first, made it).
  const rowHandleTables = (): number => document.querySelectorAll?.('[data-okf-row-handles="true"]')?.length ?? 0;
  function widthAfter(before: number): void {
    if (rowHandleTables() !== before) rt.parts.widthMode.update();
  }

  function buildEverything(blurFocused = false): void {
    const before = rowHandleTables();
    everything = true;
    built.clear();
    rt.tableRowMove.refresh(undefined, blurFocused);
    rt.listItemMove.refresh();
    rt.insertPoints.refreshInsertPoints();
    widthAfter(before);
  }

  function build(force = false, blurFocused = false): void {
    if (!state.editMode || held) return;
    if (everything) {
      // Edit mode came on again: the handles are placed on the boxes the page has now.
      if (force) buildEverything(blurFocused);
      return;
    }
    const near = nearBlocks();
    // A page that cannot say what is near (nothing measured, or an empty document) builds them all.
    if (!near) {
      buildEverything(blurFocused);
      return;
    }
    let grew = force;
    built.forEach((block) => {
      if (!block.isConnected) {
        built.delete(block);
        grew = true;
      }
    });
    near.forEach((block) => {
      if (!built.has(block)) {
        built.add(block);
        grew = true;
      }
    });
    if (!grew) return;
    everything = false;
    const scope = [...built].sort(inOrder);
    const before = rowHandleTables();
    rt.tableRowMove.refresh(scope, blurFocused);
    rt.listItemMove.refresh(scope);
    rt.insertPoints.refreshInsertPoints(scope);
    widthAfter(before);
  }

  function contentChanged(change?: ContentChange): void {
    held = false;
    built.clear();
    everything = false;
    if (state.editMode) {
      // A handle that held the focus lets it go, as a rebuilt one does.
      build(true, true);
      // The blank-line blocks sit after the bar above them: they are placed again now the bars are there.
      if (rt.blankLines.blocks().length > 0) rt.blankLines.refresh(change);
      return;
    }
    // With edit mode off a patch leaves no handle of the old blocks behind.
    rt.tableRowMove.refresh([]);
    rt.listItemMove.refresh([]);
    rt.insertPoints.refreshInsertPoints();
  }

  rt.scroll.onZoneChange?.(() => build());
  // Before the browser moves the focus: every handle is in the page, in the places a full build puts them.
  // A Tab inside an open block editor moves between its own controls: it builds nothing.
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Tab" || !state.editMode || everything) return;
    const target = event.target;
    if (target instanceof Element && target.closest("[data-sphinx-preview-block-editor]")) return;
    buildEverything();
  }, true);

  return { build, contentChanged, hold: () => { held = true; } };
}
