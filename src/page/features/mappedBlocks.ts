/**
 * The mapped blocks of the rendered content: the elements that carry a source file and line
 * ({@link MAPPINGS_SELECTOR}). These helpers read them from the page each time (a content patch
 * replaces them) and keep no state.
 */

import type { PreviewRuntimeContext } from "../../core/protocol/bootContext";
import { MAPPINGS_SELECTOR, type MappedBlocks, type MappedBlockTree } from "./pageRuntime";

/** A source path with forward slashes, to compare paths written on different platforms. */
export function normalizeSourcePath(value: string): string {
  return value.replaceAll("\\", "/");
}

/** The mapped-block helpers of a page. */
export function createMappedBlocks(document: Document, context: PreviewRuntimeContext): MappedBlocks {
  function isValid(element: Element): boolean {
    const sourceFile = element.getAttribute("data-sphinx-source-file");
    const documentId = element.getAttribute("data-sphinx-preview-document");
    const sourceLine = Number(element.getAttribute("data-sphinx-source-line"));
    return documentId === context.documentId
      && Boolean(sourceFile)
      && normalizeSourcePath(sourceFile!) === normalizeSourcePath(context.activeSourceFile)
      && Number.isSafeInteger(sourceLine)
      && sourceLine >= 1;
  }

  function validMappedBlocks(): HTMLElement[] {
    return Array.from(document.querySelectorAll<HTMLElement>(MAPPINGS_SELECTOR)).filter(isValid);
  }

  function byLine(left: Element, right: Element): number {
    return Number(left.getAttribute("data-sphinx-source-line")) - Number(right.getAttribute("data-sphinx-source-line"));
  }

  function topLevelMappedBlocks(): HTMLElement[] {
    const mapped = validMappedBlocks();
    const mappedSet = new Set<Element>(mapped);
    return mapped
      .filter((element) => {
        for (let parent = element.parentElement; parent; parent = parent.parentElement) {
          if (mappedSet.has(parent)) return false;
        }
        return true;
      })
      .sort(byLine);
  }

  // @implements_req SwRS-MDOKFSTUDIO-EDIT-038
  // The mapped blocks one level inside `block`: those whose nearest mapped ancestor is `block`.
  function mappedChildren(block: Element): HTMLElement[] {
    const mapped = validMappedBlocks();
    const mappedSet = new Set<Element>(mapped);
    return mapped
      .filter((element) => {
        if (element === block || !block.contains(element)) return false;
        let parent = element.parentElement;
        while (parent && !mappedSet.has(parent)) parent = parent.parentElement;
        return parent === block;
      })
      .sort(byLine);
  }

  // @implements_req SwRS-MDOKFSTUDIO-EDIT-026
  // @implements_req SwRS-MDOKFSTUDIO-PREVIEW-040
  function isSelectable(block: Element): boolean {
    return block.getAttribute("data-okf-properties") === null && block.getAttribute("data-okf-folded") === null;
  }

  function selectableBlocks(): HTMLElement[] {
    return topLevelMappedBlocks().filter(isSelectable);
  }

  // @implements_req SwRS-MDOKFSTUDIO-EDIT-005
  // @implements_req SwRS-MDOKFSTUDIO-EDIT-038
  // @implements_req SwRS-MDOKFSTUDIO-EDIT-024
  // One read of the page for a walk of the blocks: {@link topLevelMappedBlocks} and
  // {@link mappedChildren} read the whole page at each call.
  function readBlockTree(): MappedBlockTree {
    const mapped = validMappedBlocks();
    const mappedSet = new Set<Element>(mapped);
    const topLevel: HTMLElement[] = [];
    const childrenOf = new Map<Element, HTMLElement[]>();
    for (const element of mapped) {
      let parent = element.parentElement;
      while (parent && !mappedSet.has(parent)) parent = parent.parentElement;
      if (!parent) {
        topLevel.push(element);
        continue;
      }
      const siblings = childrenOf.get(parent);
      if (siblings) siblings.push(element);
      else childrenOf.set(parent, [element]);
    }
    topLevel.sort(byLine);
    childrenOf.forEach((children) => children.sort(byLine));
    return {
      topLevelMappedBlocks: () => [...topLevel],
      selectableBlocks: () => topLevel.filter(isSelectable),
      mappedChildren: (block) => [...(childrenOf.get(block) ?? [])],
    };
  }

  function blockRange(block: Element): { line: number; endLine: number } {
    const line = Number(block.getAttribute("data-sphinx-source-line"));
    const endLine = Number(block.getAttribute("data-sphinx-source-end-line") || line);
    return { line, endLine };
  }

  function isIncludedBlock(block: Element): boolean {
    return block.getAttribute("data-sphinx-preview-included") !== null
      || Boolean(block.closest?.("[data-sphinx-preview-included]"));
  }

  function bodyBlockAtLine(line: number): HTMLElement | undefined {
    return topLevelMappedBlocks().find((block) =>
      block.getAttribute("data-okf-properties") === null
      && block.getAttribute("data-okf-folded") === null
      && Number(block.getAttribute("data-sphinx-source-line")) === line);
  }

  // The properties section is the first top-level block of the page: the query finds it, else the first block says.
  function propertiesSection(): HTMLElement | null | undefined {
    const found = document.querySelector?.<HTMLElement>("[data-okf-properties]");
    if (found) return found;
    const first = firstTopLevelMappedBlock();
    return first && first.getAttribute("data-okf-properties") !== null ? first : found;
  }

  // @implements_req SwRS-MDOKFSTUDIO-EDIT-139
  // The reads below look at one block and what is next to it. `topLevelMappedBlocks` reads the whole
  // page (every mapped element, four attributes each, then the ancestors of each): a block open that
  // called it was a page-wide scan for each call.
  function topLevelOf(element: Element): HTMLElement | undefined {
    let found: HTMLElement | undefined;
    for (let node: Element | null = element; node; node = node.parentElement) {
      if ((node.getAttribute("data-sphinx-source-line") !== null) && isValid(node)) found = node as HTMLElement;
    }
    return found;
  }

  function firstTopLevelMappedBlock(): HTMLElement | undefined {
    const near = document.querySelector<HTMLElement>(MAPPINGS_SELECTOR);
    // The first mapped element is nearly always valid: the full read is for a page that starts with a foreign one.
    const first = near && isValid(near) ? near : Array.from(document.querySelectorAll<HTMLElement>(MAPPINGS_SELECTOR)).find(isValid);
    return first && topLevelOf(first);
  }

  function lastTopLevelIn(root: Element): HTMLElement | undefined {
    const mapped = Array.from(root.querySelectorAll<HTMLElement>(MAPPINGS_SELECTOR));
    for (let index = mapped.length - 1; index >= 0; index -= 1) {
      if (!isValid(mapped[index]!)) continue;
      let top = mapped[index]!;
      for (let parent = top.parentElement; parent && parent !== root; parent = parent.parentElement) {
        if (isValid(parent) && (parent.getAttribute("data-sphinx-source-line") !== null)) top = parent;
      }
      return top;
    }
    return undefined;
  }

  function topLevelNeighbours(block: Element): { previous?: HTMLElement; next?: HTMLElement } {
    const own = (candidate: Element | undefined): HTMLElement | undefined =>
      candidate && candidate.getAttribute("data-okf-properties") === null ? candidate as HTMLElement : undefined;
    let previous: HTMLElement | undefined;
    let next: HTMLElement | undefined;
    for (let node: Element | null = block; node && !previous; node = node.parentElement) {
      for (let at = node.previousElementSibling; at && !previous; at = at.previousElementSibling) {
        previous = ((at.getAttribute("data-sphinx-source-line") !== null) && isValid(at) ? at as HTMLElement : undefined) ?? lastTopLevelIn(at);
      }
    }
    for (let node: Element | null = block; node && !next; node = node.parentElement) {
      for (let at = node.nextElementSibling; at && !next; at = at.nextElementSibling) {
        const first = (at.getAttribute("data-sphinx-source-line") !== null) && isValid(at) ? at
          : Array.from(at.querySelectorAll<HTMLElement>(MAPPINGS_SELECTOR)).find(isValid);
        next = first && topLevelOf(first);
      }
    }
    const lineOf = (candidate: Element): number => Number(candidate.getAttribute("data-sphinx-source-line"));
    // A document with footnotes has a block the render puts out of the order of the source (the section at
    // the end, whatever the line of the definitions): the block before it in the source has another neighbour
    // than the one beside it in the page. Then, and for any block beside an out-of-order one, the neighbours
    // are those by line, as the page-wide read gives them.
    const outOfOrder = document.querySelector("[data-okf-footnote-line]") !== null
      || (previous && lineOf(previous) > lineOf(block)) || (next && lineOf(next) < lineOf(block));
    if (outOfOrder) {
      const all = topLevelMappedBlocks();
      const at = all.indexOf(block as HTMLElement);
      if (at >= 0) return { previous: own(all[at - 1]), next: own(all[at + 1]) };
    }
    return { previous: own(previous), next: own(next) };
  }

  // @implements_req SwRS-MDOKFSTUDIO-EDIT-005
  function sourceRangeForList(list: Element, reference: Element): { line: number; endLine: number } | undefined {
    const mappedElements: Element[] = [];
    if (list.getAttribute("data-sphinx-source-line") !== null) mappedElements.push(list);
    mappedElements.push(...list.querySelectorAll(MAPPINGS_SELECTOR));
    return spanOf(mappedElements, reference);
  }

  // The first and last line of the `elements` mapped to the same source file and document as
  // `reference`.
  function spanOf(elements: Element[], reference: Element): { line: number; endLine: number } | undefined {
    const sourceFile = reference.getAttribute("data-sphinx-source-file");
    const documentId = reference.getAttribute("data-sphinx-preview-document");
    let firstLine = Number.POSITIVE_INFINITY;
    let lastLine = 0;
    for (const element of elements) {
      if (
        element.getAttribute("data-sphinx-source-file") !== sourceFile
        || element.getAttribute("data-sphinx-preview-document") !== documentId
      ) continue;
      const line = Number(element.getAttribute("data-sphinx-source-line"));
      const endLine = Number(element.getAttribute("data-sphinx-source-end-line") || line);
      if (
        !Number.isSafeInteger(line)
        || line < 1
        || !Number.isSafeInteger(endLine)
        || endLine < line
      ) continue;
      firstLine = Math.min(firstLine, line);
      lastLine = Math.max(lastLine, endLine);
    }
    return Number.isFinite(firstLine) ? { line: firstLine, endLine: lastLine } : undefined;
  }

  // @implements_req SwRS-MDOKFSTUDIO-EDIT-005
  // The lines of a mapped GitHub alert of the same file and document as `reference`: from its
  // marker line to its last quoted line.
  function sourceRangeForAlert(alert: Element, reference: Element): { line: number; endLine: number } | undefined {
    if (
      alert.getAttribute("data-sphinx-source-file") !== reference.getAttribute("data-sphinx-source-file")
      || alert.getAttribute("data-sphinx-preview-document") !== reference.getAttribute("data-sphinx-preview-document")
    ) return undefined;
    const line = Number(alert.getAttribute("data-sphinx-source-line"));
    const endLine = Number(alert.getAttribute("data-sphinx-source-end-line") || line);
    if (!Number.isSafeInteger(line) || line < 1 || !Number.isSafeInteger(endLine) || endLine < line) return undefined;
    return { line, endLine };
  }

  // @implements_req SwRS-MDOKFSTUDIO-EDIT-005
  // The lines of a list item: the range the renderer gives the item (from its first line to the
  // line before the next item, so a blank line that separates two items belongs to the first,
  // as it belongs to the list), widened to the mapped blocks inside it.
  function sourceRangeForItem(item: Element, reference: Element): { line: number; endLine: number } | undefined {
    return spanOf([item, ...item.querySelectorAll(MAPPINGS_SELECTOR)], reference);
  }

  // @implements_req SwRS-MDOKFSTUDIO-EDIT-038
  // The lines of a block inside a list item, edited on its own from the keyboard. The paragraph of
  // a tight item is mapped to its first line only: a block mapped to one line reaches the line
  // before the next mapped block of the item, or the end of the item. Inside an admonition or an
  // alert the renderer maps each block to all its lines, so its own lines are taken as they are.
  function sourceRangeForInnerBlock(block: Element, item: Element): { line: number; endLine: number } | undefined {
    const span = spanOf([block], block);
    if (!span || span.endLine > span.line || admonitionAround(block)) return span;
    const itemEnd = Number(item.getAttribute("data-sphinx-source-end-line"));
    const next = mappedChildren(item).map((child) => Number(child.getAttribute("data-sphinx-source-line")))
      .filter((line) => line > span.line)
      .sort((left, right) => left - right)[0];
    const limit = next !== undefined ? next - 1 : itemEnd;
    return Number.isSafeInteger(limit) && limit > span.endLine ? { line: span.line, endLine: limit } : span;
  }

  function hasClass(element: Element, name: string): boolean {
    return Boolean(element.getAttribute("class")?.split(/\s+/u).includes(name));
  }

  // @implements_req SwRS-MDOKFSTUDIO-EDIT-005
  // The nearest GitHub alert or admonition around `element`, `element` included. A context-tag
  // panel (SwRS-MDOKFSTUDIO-MYST-005) is not one.
  function admonitionAround(element: Element): HTMLElement | undefined {
    const selector = "[data-okf-github-alert], aside.admonition, details.admonition";
    let found = element.closest?.<HTMLElement>(selector) ?? null;
    while (found && hasClass(found, "myst-context-admonition")) {
      found = found.parentElement?.closest?.<HTMLElement>(selector) ?? null;
    }
    return found ?? undefined;
  }

  // True when `target` is the title of `admonition` (a direct child of it) or lies inside it.
  function isInTitle(target: Element, admonition: Element): boolean {
    for (let node: Element | null = target; node && node !== admonition; node = node.parentElement) {
      if (node.parentElement === admonition) return hasClass(node, "admonition-title");
    }
    return false;
  }

  function editingElementFor(target: HTMLElement, options: { exact?: boolean } = {}): ReturnType<MappedBlocks["editingElementFor"]> {
    // A GitHub alert or an admonition edits whole only when it is the target itself (its frame, a
    // keyboard selection of it) or the target is its title; the nearest one decides. Any other block
    // of its body edits as a block outside it does, under the list rules below.
    const admonition = admonitionAround(target);
    if (admonition && (target === admonition || isInTitle(target, admonition))) {
      const sourceRange = sourceRangeForAlert(admonition, target);
      if (sourceRange) return { element: admonition, sourceRange };
    }
    // A click in a list item edits that item; a click on the list itself (outside its items)
    // edits the whole list. From the keyboard (`exact`), a block inside an item edits that block.
    // A list around the admonition never takes over a block of its body.
    const found = target.closest?.<HTMLElement>("ul, ol");
    const list = found && (!admonition || admonition.contains(found)) ? found : undefined;
    if (list) {
      const item = target.closest?.<HTMLElement>("li");
      if (item && item.parentElement === list) {
        if (options.exact && target !== item) {
          const sourceRange = sourceRangeForInnerBlock(target, item);
          if (sourceRange) return { element: target, sourceRange };
        } else {
          const sourceRange = sourceRangeForItem(item, target);
          if (sourceRange) return { element: item, sourceRange };
        }
      }
      const sourceRange = sourceRangeForList(list, target);
      if (sourceRange) return { element: list, sourceRange };
    }
    return { element: target, sourceRange: undefined };
  }

  // @implements_req SwRS-MDOKFSTUDIO-EDIT-045
  // The lines of a list on its own, even inside an alert or an admonition: the list is mapped to
  // its source file, so it is its own reference.
  function listRange(list: Element): { line: number; endLine: number } | undefined {
    return sourceRangeForList(list, list);
  }

  function hasRenderedPreview(): boolean {
    const status = document.querySelector?.("[data-sphinx-preview-status]")
      ?.getAttribute?.("data-sphinx-preview-status");
    return status === "success" || status === "recovery";
  }

  return {
    topLevelMappedBlocks,
    mappedChildren,
    selectableBlocks,
    readBlockTree,
    blockRange,
    isIncludedBlock,
    bodyBlockAtLine,
    propertiesSection,
    topLevelOf,
    firstTopLevelMappedBlock,
    topLevelNeighbours,
    admonitionAround,
    editingElementFor,
    listRange,
    hasRenderedPreview,
  };
}
