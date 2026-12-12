/**
 * Tells when what the rendered content shows under an unmoved selection may have changed: a change of
 * the content, or a switch of the page root that shows or hides parts of it. The browser announces no
 * selection change for most of them. Without a mapping option the observer looks at no record, so being
 * told costs the same in a large document as in a small one. Pure page module.
 */

/** The content attributes that show or hide a block, or say where its text comes from. */
const CONTENT_ATTRIBUTES = [
  "hidden", "open", "class", "style", "data-line", "data-end-line", "data-okf-folded", "data-okf-sbs-replaced",
  "data-sphinx-preview-editing", "data-sphinx-preview-included",
];

/** The attributes that make a block a mapped block, or say which lines it maps (features/blockLayout.ts). */
const MAPPING_ATTRIBUTES = [
  "data-sphinx-source-file", "data-sphinx-source-line", "data-sphinx-source-end-line", "data-sphinx-preview-document",
];

/** The page root attributes that show or hide content. Its style, which a scroll changes, is not one. */
const ROOT_ATTRIBUTES = [
  "data-okf-descriptions-collapsed", "data-okf-frontmatter-collapsed", "data-okf-show-comments",
  "data-sphinx-preview-comments", "data-okf-incoming-changes", "data-sphinx-preview-incoming",
  "data-sphinx-preview-edit-mode", "data-sphinx-preview-sbs",
];

/** Asks to be told, too, when the set of the elements that match a selector, or their mapping attributes, changed. */
export interface MappingWatch {
  /** The selector of the mapped elements. */
  selector: string;
  /** Runs after a change that added or removed a mapped element, or rewrote a mapping attribute. */
  changed: () => void;
}

/** What `watchShownContent` hands back. */
export interface ShownContentWatch {
  /** Handles the changes the observer has not delivered yet, now: a reader of what changed calls it first. */
  deliver(): void;
}

function isElementNode(node: Node): node is Element {
  return node.nodeType === 1;
}

/** Whether the record added or removed an element that matches the selector, or holds one. */
function touchesMapping(record: MutationRecord, selector: string): boolean {
  if (record.type === "attributes") return MAPPING_ATTRIBUTES.includes(record.attributeName ?? "");
  if (record.type !== "childList") return false;
  const holdsOne = (node: Node): boolean =>
    isElementNode(node) && (node.matches?.(selector) === true || node.querySelector?.(selector) != null);
  return Array.from(record.addedNodes).some(holdsOne) || Array.from(record.removedNodes).some(holdsOne);
}

/** Whether the record is one of a mapping attribute only (it shows or hides nothing by itself). */
function isMappingAttributeOnly(record: MutationRecord): boolean {
  return record.type === "attributes" && MAPPING_ATTRIBUTES.includes(record.attributeName ?? "")
    && !CONTENT_ATTRIBUTES.includes(record.attributeName ?? "");
}

/**
 * Runs `changed` after each such change, before the next frame is drawn. With a `mapping`, the records
 * are looked at (their nodes are matched, not the page): `mapping.changed` runs when one of them touches
 * a mapped element, and a record of a mapping attribute alone does not run `changed`.
 */
// @implements_req SwRS-MDOKFSTUDIO-LIFE-108
// @implements_req SwRS-MDOKFSTUDIO-REVIEW-038
export function watchShownContent(
  document: Document,
  changed: () => void,
  mapping?: MappingWatch,
): ShownContentWatch | undefined {
  const content = document.getElementById?.("sphinx-myst-preview-content");
  if (!content || typeof MutationObserver === "undefined") return undefined;
  const handle = (records: readonly MutationRecord[]): void => {
    if (!mapping) {
      changed();
      return;
    }
    if (records.some((record) => touchesMapping(record, mapping.selector))) mapping.changed();
    if (records.some((record) => !isMappingAttributeOnly(record))) changed();
  };
  const observer = new MutationObserver((records) => handle(records));
  observer.observe(content, {
    childList: true, characterData: true, subtree: true, attributes: true,
    attributeFilter: mapping ? [...CONTENT_ATTRIBUTES, ...MAPPING_ATTRIBUTES] : CONTENT_ATTRIBUTES,
  });
  observer.observe(document.documentElement, { attributeFilter: ROOT_ATTRIBUTES });
  return {
    deliver(): void {
      const records = observer.takeRecords?.() ?? [];
      if (records.length > 0) handle(records);
    },
  };
}
