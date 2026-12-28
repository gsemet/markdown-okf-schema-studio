/**
 * The rendered content's life cycle: everything that binds to it at startup and again after an
 * in-place content patch (T34), the patch itself, and `previewReady`. The host sends the sanitized
 * inner HTML of the content container instead of loading a new document; the runtime keeps running
 * and moves to the new render. The status region is rebuilt from plain text and never goes through
 * innerHTML. The patch was validated by the host message filter (src/core/protocol/hostToPage.ts)
 * before it got here.
 */

import { ALIGNED_FLOAT_ATTRIBUTE } from "../../core/preview/alignedFloat";
import { syncAlignedFloat } from "../modules/alignedFloat";
import { WHOLE_CHANGE, addsOrRemoves, inAdded, touchesBlocks, type ContentChange } from "../modules/contentChange";
import { applyFigureSizes } from "../modules/figureSizes";
import { applyLinkHint, linkBaseTitle } from "../modules/linkNavigation";
import { applySpanColors, isSafeOkfColor } from "../modules/spanColors";
import type { ContentPatch, PageRuntime } from "./pageRuntime";

/** The content life cycle of a page. */
export function installContentPatch(rt: PageRuntime): ContentPatch {
  const { document, window, context, host, state } = rt;
  const { editorTrace } = rt.diagnostics;
  // Elements the content initialization has already bound listeners to, so that running it again
  // on content that was partly kept does not register a second listener.
  const initializedImages = new WeakSet<Element>();
  const initializedDetails = new WeakSet<Element>();

  // @implements_req SwRS-MDOKFSTUDIO-EDIT-032
  // @implements_req SwRS-MDOKFSTUDIO-EDIT-001
  // @implements_req SwRS-MDOKFSTUDIO-MDEXT-006
  // @implements_req SwRS-MDOKFSTUDIO-WORK-015
  const applyContentPatch: ContentPatch["applyContentPatch"] = (message) => {
    if (!document.getElementById?.("sphinx-myst-preview-content")) return;
    // The identifiers of the render the patch moves the page to, read before the work changes the context.
    const reportFields = {
      documentId: context.documentId,
      revision: message.next.revision,
      requestId: message.next.requestId,
    };
    // First, before any other work: the host then knows the patch arrived, however long the work takes.
    host.postMessage({ type: "previewContentPatchReceived", ...reportFields });
    try {
      applyAcceptedPatch(message);
    } catch (error) {
      host.postMessage({ type: "previewContentPatchFailed", ...reportFields });
      throw error;
    }
  };

  const applyAcceptedPatch: ContentPatch["applyContentPatch"] = (message) => {
    const main = document.getElementById?.("sphinx-myst-preview-content");
    if (!main) return;
    const parts = rt.parts;
    const next = message.next;
    rt.selection.settleSelectionAnchor();
    // Carried over because the new content starts with everything closed: the open disclosures.
    const openDisclosures = [...rt.scroll.openDisclosures()];
    // Target hints the host already gave for links; the new link elements start without them. The
    // title is saved without the edit-mode follow hint, which edit mode adds back after the render.
    // A patch of a delta does not read the links before it: the page keeps what the host said of each
    // target (`knownHint`) and the blocks the delta took out are read afterwards.
    const linkHints = new Map<string, { state: string; title: string | null }>();
    const noteHints = (links: Iterable<Element>): void => {
      for (const link of links) {
        const request = link.getAttribute("data-sphinx-preview-navigation");
        const linkState = link.getAttribute("data-sphinx-preview-link-state");
        if (request && linkState) linkHints.set(request, { state: linkState, title: linkBaseTitle(link) });
      }
    };
    if (!message.delta) noteHints(Array.from(document.querySelectorAll("a[data-sphinx-preview-navigation]")));
    // The focused radio option or frontmatter link leaves the document with the block it is in; it
    // gets the focus back below.
    const restoreRadioFocus = parts.checkboxes.keepRadioFocus();
    const restoreLinkFocus = parts.linkTooltip.keepFocus();
    // Editors are closed without cancelling: the document keeps whatever was already saved.
    editorTrace.record("content patch", "request " + context.requestId + " -> " + next.requestId);
    // Whatever the patch closes or restores appears at once; only the updated blocks glow.
    parts.motion.hold();
    state.deferredPropertiesMarkup = undefined;
    rt.frontmatter.closeFrontmatterEditor("content patch");
    state.applyingContentPatch = true;
    // @implements_req SwRS-MDOKFSTUDIO-TABLE-019
    // A table cell editor an outside change reached closes here without a save: the buffer is the truth.
    // @implements_req SwRS-MDOKFSTUDIO-EDIT-051
    // The editor of a blank-line block stays open across an autosave's re-render: its block and frame
    // are put back after the swap. Once its final save was posted (`finishing`), the patch closes it,
    // as for any block: the host answers that save with this render, not with `done`.
    const blankRunEdit = state.activeBlockEdit?.replaceBlankRun && !state.activeBlockEdit.finishing;
    if (!blankRunEdit) rt.blockEditor.closeBlockEdit(false);
    state.applyingContentPatch = false;
    rt.detachedSaves.rendered();
    parts.linkTooltip.close();
    // @implements_req SwRS-MDOKFSTUDIO-GFM-010
    parts.codeCopy.hide();
    rt.editMode.setEditHover(undefined);
    parts.checkboxes.clearPending();
    rt.selection.clearBlockSelection(true);
    parts.statusRegion.applyPendingOverlay({ visible: false, label: "", message: "" });
    // Blocks whose HTML did not change stay in place with what the page did to them (PERF-05).
    // When a surgical chunk delta is provided, splice only the changed middle elements directly.
    let deltaFreshElements: Element[] | undefined;
    let change: ContentChange = WHOLE_CHANGE;
    const blockListCurrent = rt.scroll.settleBlockList();
    const heightBefore = message.delta ? document.documentElement.scrollHeight : undefined;
    if (message.delta) {
      const outcome = parts.contentMorph.applyDelta(main, message.delta);
      if (outcome.ok) {
        deltaFreshElements = outcome.freshElements;
        noteHints(outcome.change.removed.flatMap((root) => [
          ...(root.matches?.("a[data-sphinx-preview-navigation]") ? [root] : []),
          ...Array.from(root.querySelectorAll("a[data-sphinx-preview-navigation]")),
        ]));
        change = heightBefore === undefined ? outcome.change : { ...outcome.change, heightBefore };
        if (message.delta.hasAlignedFloat !== undefined) {
          const currentlyHas = main.hasAttribute(ALIGNED_FLOAT_ATTRIBUTE);
          if (message.delta.hasAlignedFloat && !currentlyHas) main.setAttribute(ALIGNED_FLOAT_ATTRIBUTE, "");
          else if (!message.delta.hasAlignedFloat && currentlyHas) main.removeAttribute(ALIGNED_FLOAT_ATTRIBUTE);
        } else {
          syncAlignedFloat(main);
        }
      } else if (message.contentHtml !== "") {
        // The delta did not match and changed nothing: the whole content replaces the page, so its links
        // are read first, as for a patch without a delta.
        noteHints(Array.from(document.querySelectorAll("a[data-sphinx-preview-navigation]")));
        parts.contentMorph.replace(main, message.contentHtml);
        syncAlignedFloat(main);
      } else {
        throw new Error("Surgical content patch delta did not match the loaded page.");
      }
    } else {
      parts.contentMorph.replace(main, message.contentHtml);
      // Before anything measures the new content: the styles ask the container.
      syncAlignedFloat(main);
    }
    rt.scroll.blockListChanged(change, blockListCurrent);
    parts.codeCopy.refresh(change);
    context.revision = next.revision;
    context.requestId = next.requestId;
    if (next.initialAnchor !== undefined) context.initialAnchor = next.initialAnchor;
    else delete context.initialAnchor;
    if (next.initialPin !== undefined) {
      context.initialPin = { line: next.initialPin.line, viewportTop: next.initialPin.viewportTop };
    } else {
      delete context.initialPin;
    }
    // The dropdowns keep their own state unless the patch added, removed or moved one: they are put back by place then.
    if (openDisclosures.length > 0 && rt.scroll.disclosuresChanged()) context.initialState = { openDisclosures };
    else delete context.initialState;
    document.documentElement.setAttribute("data-sphinx-preview-document-version", String(context.revision));
    document.documentElement.setAttribute("data-sphinx-preview-request-id", String(context.requestId));
    parts.statusRegion.applyStatusRegion(message);
    if (linkHints.size > 0 || deltaFreshElements) {
      const links: Element[] = deltaFreshElements
        ? deltaFreshElements.flatMap((el) => [
          ...(el.matches?.("a[data-sphinx-preview-navigation]") ? [el] : []),
          ...Array.from(el.querySelectorAll?.("a[data-sphinx-preview-navigation]") ?? []),
        ])
        : Array.from(document.querySelectorAll("a[data-sphinx-preview-navigation]"));
      links.forEach((link) => {
        const request = link.getAttribute("data-sphinx-preview-navigation") as string;
        const hint = linkHints.get(request) ?? parts.linkNavigation.knownHint(request);
        if (!hint || link.getAttribute("data-sphinx-preview-link-state") === hint.state) return;
        applyLinkHint(document, link, hint.state, hint.title ?? "");
      });
    }
    state.pinApplied = false;
    initializeContent({ restore: true, change });
    parts.linkNavigation.rescan(change);
    rt.bus.emit("contentReplaced", change);
    postPreviewReady();
    rt.selection.applyPendingBlockSelection();
    restoreRadioFocus?.();
    restoreLinkFocus?.();
    // Set by the host only when the change came from outside the preview or was an undo / redo.
    parts.motion.glow(message.updatedRanges);
  };

  // Everything that binds to elements of the rendered content. Startup runs it once with
  // restore: true; replacing the content in place runs it again with restore: false. The caller
  // posts previewReady; this function never does.
  function initializeContent(options: { restore: boolean; change?: ContentChange }): void {
    const parts = rt.parts;
    const change = options.change ?? WHOLE_CHANGE;
    // Phase 1: DOM writes that do not read layout geometry, grouped together so the browser performs
    // one style/layout pass instead of recalculating 60k+ nodes between each feature.
    rt.editMode.applyEditMode(state.editMode, false, change);
    parts.warningBanner.update();
    parts.stickyBand.updateStickyHeadings(false, change);
    rt.input.applyDescriptionVisibility(change);
    rt.input.applyFrontmatterVisibility(change);
    applyFigureSizes(document, change);
    applySpanColors(document, isSafeOkfColor, change);
    // A block a patch kept has its listeners already: only the blocks it made are looked at.
    const within = (selector: string): Element[] =>
      change.whole ? Array.from(document.querySelectorAll(selector)) : inAdded(change, selector);
    (within("img") as HTMLImageElement[]).forEach((image) => {
      if (initializedImages.has(image)) return;
      initializedImages.add(image);
      image.addEventListener("load", rt.scroll.stabilizeLayout, { once: true });
      image.decode?.().then(rt.scroll.stabilizeLayout).catch(() => undefined);
    });
    // @implements_req SwRS-MDOKFSTUDIO-PREVIEW-037
    parts.headingFold.apply(change);
    rt.blankLines.refresh(change);
    // @implements_req SwRS-MDOKFSTUDIO-PREVIEW-042
    // The matches are searched again in the new content, when it has other blocks than before.
    if (touchesBlocks(change)) parts.find.refresh();
    parts.chipToggle.apply(change);
    parts.tabs.apply(change);
    parts.inlineThreads.apply(change);
    parts.incomingChanges.apply(change);
    if (touchesBlocks(change)) parts.sideBySide.apply();
    // Puts the last threads back on replaced content; skips blocks being edited. A delta plans again
    // only the threads it concerns (commentPlanMemory.ts).
    parts.commentThreads.apply(change);
    // Phase 2: layout measurements and geometry-dependent updates.
    // `firstClearance.update()` runs before table/width/scroll reads so root custom-property
    // writes do not trigger a second full-document layout before `postPreviewReady()`.
    // Only the properties table and the first block set it: a change after them leaves it as it was.
    if (change.whole || change.before === undefined || addsOrRemoves(change, "[data-okf-properties]")) {
      parts.firstClearance.update();
    }
    rt.scroll.markWideTables(change);
    parts.widthMode.update(change);
    parts.tocColumn.refresh(change);
    rt.scroll.measure();
    rt.handleZone.contentChanged(change);
    if (options.restore) {
      rt.scroll.restoreState();
      // After the anchor: the match a Replace moved to is shown over it, once.
      // @implements_req SwRS-MDOKFSTUDIO-PREVIEW-042
      parts.find.showReplaced();
    } else {
      // The startup scan of the link navigation already covered the first content.
      parts.linkNavigation.rescan();
    }
    if (rt.blocks.hasRenderedPreview()) {
      rt.editMode.resumePendingBlockNavigation();
      rt.blockMoves.resumeBlockMove();
      rt.blockMoves.resumeMoveSelection();
    }
    rt.frontmatter.resumePendingFrontmatterEdit();
    within("details").forEach((element) => {
      if (initializedDetails.has(element)) return;
      initializedDetails.add(element);
      element.addEventListener("toggle", () => rt.scroll.stateSnapshot(state.anchor?.line ?? rt.scroll.lineAtScroll(window.scrollY)));
    });
  }

  // Reports the page as ready for the current identifiers: at startup and after a content patch.
  function postPreviewReady(): void {
    const readyState = rt.scroll.stateSnapshot(state.anchor?.line ?? rt.scroll.lineAtScroll(window.scrollY));
    host.postMessage({
      type: "previewReady",
      documentId: context.documentId,
      revision: context.revision,
      requestId: context.requestId,
      sourceLine: readyState.sourceLine,
      scrollTop: readyState.scrollTop,
      ...(state.pinApplied ? rt.scroll.anchorField() : {}),
      ...(readyState.focusedBlockId ? { focusedBlockId: readyState.focusedBlockId } : {}),
      ...(readyState.selectedText ? { selectedText: readyState.selectedText } : {}),
      ...(readyState.openDisclosures ? { openDisclosures: readyState.openDisclosures } : {}),
      descriptionsCollapsed: state.descriptionsCollapsed,
      frontmatterCollapsed: state.frontmatterCollapsed,
      // The host holds its edit lock only while this page has an editor open.
      blockEditOpen: state.activeBlockEdit !== undefined,
    });
  }

  return { applyContentPatch, initializeContent, postPreviewReady };
}
