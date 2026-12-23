/**
 * The document clicks and keys of the page: a click or Enter on a mapped block reveals its source
 * line, or edits it in edit mode; a click on a properties cell edits the field; the issue badge,
 * the Description column toggle, the Refresh button.
 * The order in which these listeners are bound matters (see `../runtime.ts`).
 */

import { inAdded, type ContentChange } from "../modules/contentChange";
import { linkActivationEdits } from "./linkEditing";
import { MAPPINGS_SELECTOR, type PageInput, type PageRuntime } from "./pageRuntime";

/**
 * The edit-mode clicks bound before the link navigation, so they also run first when listeners are
 * not capturing: a plain click on a link value edits its field, and a plain click on an image
 * inside a link edits its block instead of following the link; Cmd/Ctrl+click still navigates.
 */
export function bindEditModeCaptureClicks(rt: PageRuntime): void {
  const { document, state } = rt;
  document.addEventListener("click", (event) => {
    if (!state.editMode || event.metaKey || event.ctrlKey || !(event.target instanceof Element)) return;
    const link = event.target.closest('a[data-sphinx-preview-navigation^="okf-link:"]');
    const cell = link ? link.closest("[data-okf-edit-cell]") : undefined;
    const row = cell ? cell.closest("tr[data-okf-field]") : undefined;
    if (!cell || !row || cell.getAttribute("data-okf-edit-cell") === "name"
      || row.getAttribute("data-okf-editable") !== "true") return;
    event.preventDefault?.();
    event.stopImmediatePropagation?.();
    rt.frontmatter.closeRefusedEditorFor(cell);
    rt.frontmatter.openFrontmatterEditor(row);
  }, true);
  document.addEventListener("click", (event) => {
    if (!state.editMode || event.metaKey || event.ctrlKey || !(event.target instanceof Element)) return;
    if (event.target.tagName !== "IMG" || !event.target.closest("a")) return;
    if (event.target.closest("[data-okf-properties]") || event.target.closest("[data-sphinx-preview-block-editor]")) return;
    const block = event.target.closest<HTMLElement>(MAPPINGS_SELECTOR);
    if (!block) return;
    event.preventDefault?.();
    event.stopImmediatePropagation?.();
    rt.editMode.openMappedEditor(block, event.target, "end");
  }, true);
}

// @implements_req SwRS-MDOKFSTUDIO-TRUST-001
/** The document input of a page. */
export function installPageInput(rt: PageRuntime): PageInput {
  const { document, window, context, host, state, settings } = rt;

  // @implements_req SwRS-MDOKFSTUDIO-EDIT-009
  // @implements_req SwRS-MDOKFSTUDIO-WORK-008
  function refreshPreview(): void {
    rt.parts.linkTooltip.close();
    if (state.activeBlockEdit?.openRefused) rt.blockEditor.closeBlockEdit(false);
    const openEdit = state.activeBlockEdit || state.activeFrontmatterEdit;
    if (openEdit) {
      openEdit.status.textContent = "Save or cancel this edit before refreshing.";
      return;
    }
    const snapshot = rt.scroll.stateSnapshot(state.anchor?.line ?? rt.scroll.lineAtScroll(window.scrollY));
    host.postMessage({
      type: "previewRefresh",
      documentId: context.documentId,
      revision: context.revision,
      requestId: context.requestId,
      sourceLine: snapshot.sourceLine,
      scrollTop: snapshot.scrollTop,
      ...rt.scroll.anchorField(),
      ...(snapshot.focusedBlockId ? { focusedBlockId: snapshot.focusedBlockId } : {}),
      ...(snapshot.selectedText ? { selectedText: snapshot.selectedText } : {}),
      ...(snapshot.openDisclosures ? { openDisclosures: snapshot.openDisclosures } : {}),
      descriptionsCollapsed: state.descriptionsCollapsed,
      frontmatterCollapsed: state.frontmatterCollapsed,
    });
  }

  // @implements_req SwRS-MDOKFSTUDIO-FM-021
  /**
   * Reports the page state after a display choice changed, so the host carries it to the next page
   * of the panel. `viewToggle` is set only for a reader's press of that control's toggle.
   */
  function postViewState(viewToggle?: "descriptions" | "frontmatter"): void {
    // The snapshot carries the document id too: posted in the place of the message's own.
    const { documentId, ...snapshot } = rt.scroll.stateSnapshot(
      state.anchor?.line ?? rt.scroll.lineAtScroll(window.scrollY));
    host.postMessage({
      type: "previewState",
      documentId,
      revision: context.revision,
      requestId: context.requestId,
      ...snapshot,
      frontmatterCollapsed: state.frontmatterCollapsed,
      ...(viewToggle ? { viewToggle } : {}),
    });
  }

  // @implements_req SwRS-MDOKFSTUDIO-WORK-019
  function postReveal(target: Element, activation: string): void {
    const line = target.getAttribute("data-sphinx-source-line");
    const sourceFile = target.getAttribute("data-sphinx-source-file");
    if (!line || !sourceFile) return;
    host.postMessage({
      type: "previewReveal",
      activation,
      documentId: context.documentId,
      revision: context.revision,
      requestId: context.requestId,
      blockId: target.getAttribute("data-sphinx-preview-block"),
      sourceFile,
      line: Number(line),
    });
  }

  // @implements_req SwRS-MDOKFSTUDIO-FM-005
  function applyDescriptionVisibility(change?: ContentChange): void {
    const collapsed = state.descriptionsCollapsed;
    document.documentElement?.setAttribute("data-okf-descriptions-collapsed", String(collapsed));
    // The controls of a patch are those of the blocks it made: a kept block has them already.
    const within = (selector: string): Element[] =>
      change && !change.whole ? inAdded(change, selector) : Array.from(document.querySelectorAll(selector));
    within("[data-okf-description-toggle]").forEach((button) => {
      const label = collapsed ? "Expand Description column" : "Collapse Description column";
      button.setAttribute("aria-expanded", String(!collapsed));
      button.setAttribute("aria-label", label);
      button.setAttribute("title", label);
    });
    within(".okf-info-row th[colspan]").forEach((cell) => {
      const withDocs = cell.closest(".okf-properties-docs");
      cell.setAttribute("colspan", withDocs && !collapsed ? "3" : "2");
    });
  }

  // @implements_req SwRS-MDOKFSTUDIO-FM-019
  function applyFrontmatterVisibility(change?: ContentChange): void {
    const collapsed = state.frontmatterCollapsed;
    // A freshly rendered table is expanded already: nothing to write until a press collapsed it.
    if (!collapsed && document.documentElement?.getAttribute("data-okf-frontmatter-collapsed") === null) return;
    document.documentElement?.setAttribute("data-okf-frontmatter-collapsed", String(collapsed));
    const toggles = change && !change.whole
      ? inAdded(change, "[data-okf-frontmatter-toggle]")
      : Array.from(document.querySelectorAll("[data-okf-frontmatter-toggle]"));
    toggles.forEach((button) => {
      const label = collapsed ? "Expand frontmatter properties" : "Collapse frontmatter properties";
      button.setAttribute("aria-expanded", String(!collapsed));
      button.setAttribute("aria-label", label);
      button.setAttribute("title", label);
    });
  }

  /** The element an event happened on, when it is an element. */
  const elementOf = (event: Event): Element | undefined => event.target instanceof Element ? event.target : undefined;

  /**
   * The properties cell pressed while a field editor was open to another cell (QA271-07, CR 281).
   * The press closes an unchanged editor, the rows below move up, and the release lands on an
   * ancestor of the cell: the click is then the press's, not its target's.
   */
  let pressedField: { cell: Element; field: string; kind: string } | undefined;

  /** The pressed cell a click completes: the cell itself, or its replacement after a re-render. */
  function pressedCellOf(press: NonNullable<typeof pressedField>, target: Element): Element | undefined {
    const { cell } = press;
    if (cell.isConnected !== false) return target === cell || target.contains(cell) ? cell : undefined;
    // The close applied deferred properties markup: find the field again in the current section.
    const section = document.querySelector("[data-okf-properties]");
    if (!section || !(target === section || section.contains(target) || target.contains(section))) return undefined;
    const row = Array.from(section.querySelectorAll("tr[data-okf-field]"))
      .find((candidate) => candidate.getAttribute("data-okf-field") === press.field);
    return row?.querySelector(`[data-okf-edit-cell="${press.kind}"]`) ?? undefined;
  }

  return {
    refreshPreview,
    applyDescriptionVisibility,
    applyFrontmatterVisibility,
    postViewState,
    // @implements_req SwRS-MDOKFSTUDIO-FM-010
    bindClicks() {
      // Registered first so a checkbox click never opens a block editor or reveals the source.
      rt.parts.checkboxes.bindClicks();
      // The header issue badge jumps to the first row with a problem. It must run before the mapped
      // block click handlers, which would otherwise reveal or edit the properties section.
      document.addEventListener("click", (event) => {
        const badge = event.target instanceof Element ? event.target.closest("[data-okf-badge]") : undefined;
        if (!badge) return;
        event.preventDefault?.();
        event.stopImmediatePropagation?.();
        if (state.frontmatterCollapsed) {
          state.frontmatterCollapsed = false;
          applyFrontmatterVisibility();
          rt.scroll.measure();
          postViewState();
        }
        const row = document.querySelector?.(
          "tr[data-okf-field].okf-error, tr[data-okf-field].okf-warning, tr[data-okf-field].okf-info");
        if (!row) return;
        rt.scroll.ownScroll(() => row.scrollIntoView?.({ block: "center" }));
        const cell = row.querySelector?.<HTMLElement>('[data-okf-edit-cell="value"]') ?? row.querySelector?.<HTMLElement>("th");
        if (cell) {
          if (cell.getAttribute("tabindex") === null) cell.setAttribute("tabindex", "-1");
          cell.focus?.({ preventScroll: true });
          cell.setAttribute("data-okf-issue-highlight", "true");
          window.setTimeout(() => cell.removeAttribute("data-okf-issue-highlight"), 1500);
        }
      });
      document.addEventListener("click", (event) => {
        const button = event.target instanceof Element
          ? event.target.closest("[data-okf-description-toggle]") : undefined;
        if (!button) return;
        event.preventDefault?.();
        event.stopImmediatePropagation?.();
        state.descriptionsCollapsed = !state.descriptionsCollapsed;
        applyDescriptionVisibility();
        rt.scroll.measure();
        postViewState("descriptions");
      });
      // @implements_req SwRS-MDOKFSTUDIO-FM-019
      document.addEventListener("click", (event) => {
        const button = event.target instanceof Element
          ? event.target.closest("[data-okf-frontmatter-toggle]") : undefined;
        if (!button) return;
        event.preventDefault?.();
        event.stopImmediatePropagation?.();
        state.frontmatterCollapsed = !state.frontmatterCollapsed;
        applyFrontmatterVisibility();
        rt.scroll.measure();
        postViewState("frontmatter");
      });
      // @implements_req SwRS-MDOKFSTUDIO-FM-028
      // The press decides the field: it never prevents a default, so focus and selection behave as
      // before; the click below completes it when the layout moved between press and release.
      document.addEventListener("mousedown", (event) => {
        pressedField = undefined;
        const edit = state.activeFrontmatterEdit;
        if (!state.editMode || !edit || event.button !== 0
          || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || !(event.target instanceof Element)
          || event.target.closest("[data-okf-frontmatter-editor]")) return;
        const cell = event.target.closest("[data-okf-edit-cell]");
        const row = cell?.closest("tr[data-okf-field]");
        const field = row?.getAttribute("data-okf-field");
        const kind = cell?.getAttribute("data-okf-edit-cell");
        if (!cell || !row || !field || !kind || row.getAttribute("data-okf-editable") !== "true"
          || edit.valueCell === cell) return;
        pressedField = { cell, field, kind };
      }, true);
      // @implements_req SwRS-MDOKFSTUDIO-EDIT-009
      // @implements_req SwRS-MDOKFSTUDIO-FM-023
      // @implements_req SwRS-MDOKFSTUDIO-FM-028
      document.addEventListener("click", (event) => {
        const press = pressedField;
        pressedField = undefined;
        if (event.target instanceof Element
          && event.target.closest('a[data-sphinx-preview-navigation^="okf-link:"]')) return;
        const frontmatterEditor = event.target instanceof Element
          ? event.target.closest("[data-okf-frontmatter-editor]")
          : undefined;
        if (frontmatterEditor) return;
        const clicked = event.target instanceof Element
          ? event.target.closest("[data-okf-edit-cell]")
          : undefined;
        // A click that completes a press on a cell the layout moved away from belongs to that cell.
        const cell = clicked ?? (press && state.editMode && event.target instanceof Element
          ? pressedCellOf(press, event.target) : undefined);
        const row = cell?.closest("tr[data-okf-field]");
        if (!cell || !row || !state.editMode) return;
        event.preventDefault?.();
        event.stopPropagation?.();
        // An editor left with its refused text closes without a save and this field opens (CR 218).
        rt.frontmatter.closeRefusedEditorFor(cell);
        if (cell.getAttribute("data-okf-edit-cell") === "name") {
          rt.frontmatter.openFrontmatterKeyEditor(row, cell);
        } else if (row.getAttribute("data-okf-type") === "checkbox") {
          rt.frontmatter.openFrontmatterEditor(row, { toggleBoolean: true });
        } else {
          rt.frontmatter.openFrontmatterEditor(row);
        }
      });
      // @implements_req SwRS-MDOKFSTUDIO-EDIT-005
      // @implements_req SwRS-MDOKFSTUDIO-TABLE-006
      document.addEventListener("click", (event) => {
        const extendsSelection = state.editMode && event.shiftKey && !event.ctrlKey && !event.metaKey && !event.altKey;
        if (state.editMode && !extendsSelection) rt.selection.clearBlockSelection();
        if (event.target instanceof Element && event.target.closest(".sphinx-preview-insert-point")) return;
        // A row, column or list item handle only moves what it is for: a click on it opens no editor.
        // @implements_req SwRS-MDOKFSTUDIO-EDIT-045
        if (event.target instanceof Element
          && (event.target.closest("[data-okf-row-handle]") || event.target.closest("[data-okf-col-handle]")
            || event.target.closest("[data-okf-list-item-handle]"))) return;
        // A chip is reserved for expanding its comment; the rest of the block edits.
        if (event.target instanceof Element && event.target.closest(".okf-chip")) return;
        // @implements_req SwRS-MDOKFSTUDIO-MYST-022
        // The tab bar of a tab set only selects a tab; the panels below it edit.
        if (event.target instanceof Element && event.target.closest(".myst-tab-list")) return;
        // The open thread is a small form of its own: clicking in it never opens the block editor.
        if (event.target instanceof Element
          && event.target.closest('.okf-comment[data-okf-comment-kind="thread"] > .okf-comment-body')) return;
        const target = event.target instanceof Element
          ? event.target.closest<HTMLElement>(MAPPINGS_SELECTOR)
          : undefined;
        // In edit mode a plain click on a link inside a block edits the block (CR 217); a Cmd/Ctrl
        // click only follows the link, and so does any click in reading mode.
        const linkEdits = linkActivationEdits(state.editMode, event);
        if (!target || (!linkEdits && (target.closest("a")
          || (state.editMode && event.target instanceof Element && event.target.closest("a"))))) {
          if (state.editMode && state.activeBlockEdit?.selectedCell && !state.activeBlockEdit.finishing) {
            rt.blockEditor.postBlockEditSave(true);
          }
          return;
        }
        if (extendsSelection) {
          event.preventDefault?.();
          rt.selection.selectBlocksTo(target);
          return;
        }
        // @implements_req SwRS-MDOKFSTUDIO-DIAG-026
        if (state.editMode) {
          event.preventDefault?.();
          const eventTarget = elementOf(event)!;
          rt.editMode.openMappedEditor(
            target,
            eventTarget,
            rt.editMode.clickCaretContext(target, eventTarget, event.clientX, event.clientY) ?? "end",
          );
          return;
        }
        postReveal(target, "click");
      });
      rt.editMode.bindHover();
      document.addEventListener("keydown", (event) => {
        if (event.key !== "Enter" && event.key !== " ") return;
        const element = elementOf(event);
        if (element && element.closest(".sphinx-preview-insert-point")) return;
        if (element
          && (["INPUT", "TEXTAREA", "SELECT", "BUTTON"].includes(element.tagName)
            || (element as HTMLElement).isContentEditable)) return;
        if (element && element.closest("[data-okf-description-toggle]")) return;
        if (element && element.closest("[data-okf-frontmatter-toggle]")) return;
        if (element && element.closest(".okf-chip")) return;
        if (element && element.closest('a[data-sphinx-preview-navigation^="okf-link:"]')) return;
        const frontmatterEditor = element ? element.closest("[data-okf-frontmatter-editor]") : undefined;
        const cell = element ? element.closest("[data-okf-edit-cell]") : undefined;
        const row = cell?.closest("tr[data-okf-field]");
        if (!frontmatterEditor && cell && row && state.editMode) {
          event.preventDefault?.();
          rt.frontmatter.closeRefusedEditorFor(cell);
          if (cell.getAttribute("data-okf-edit-cell") === "name") {
            rt.frontmatter.openFrontmatterKeyEditor(row, cell);
          } else {
            rt.frontmatter.openFrontmatterEditor(row);
          }
          return;
        }
        const target = element ? element.closest<HTMLElement>(MAPPINGS_SELECTOR) : undefined;
        if (!target) return;
        // In edit mode Enter or Space on a link inside a block edits the block (CR 217); with Cmd or
        // Ctrl, or in reading mode, it only follows the link.
        if (element!.closest("a") && !linkActivationEdits(state.editMode, event)) return;
        event.preventDefault?.();
        if (state.editMode) {
          rt.editMode.openMappedEditor(target, element!);
          return;
        }
        postReveal(target, "keyboard");
      });
    },
  };
}
