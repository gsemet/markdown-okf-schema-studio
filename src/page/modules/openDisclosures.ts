/**
 * The open dropdowns of the page, by their place among the `details` elements (CR 633). The page keeps them
 * across a patch by that place, and reports them with every state it posts. Finding them reads every
 * `details` of the document, so the list is kept and read again only when a `details` was added, removed,
 * opened or closed, which a mutation observer tells: a patch that changed no dropdown costs no read.
 */

export interface OpenDisclosures {
  /** The places of the open `details`, in the order of the document. */
  indices(): readonly number[];
  /**
   * Whether a `details` was added, removed, opened or closed since `indices()` was last read. True without
   * a mutation observer (a page that cannot tell looks at the document each time).
   */
  changed(): boolean;
}

/** Tracks the open `details` of `document`; `Observer` is the window's mutation observer, when it has one. */
export function trackOpenDisclosures(document: Document, Observer: typeof MutationObserver | undefined): OpenDisclosures {
  const query = (): number[] => Array.from(document.querySelectorAll("details"))
    .map((element, index) => element.open ? index : undefined)
    .filter((index): index is number => index !== undefined);
  const holdsDetails = (node: Node): boolean =>
    node.nodeType === 1 && ((node as Element).matches("details") || (node as Element).querySelector("details") !== null);
  // The list as last read; undefined once something that can change it happened.
  let known: number[] | undefined;
  const note = (records: readonly MutationRecord[]): void => {
    if (known === undefined) return;
    for (const record of records) {
      const stale = record.type === "attributes"
        ? record.target.nodeName === "DETAILS"
        : [...Array.from(record.addedNodes), ...Array.from(record.removedNodes)].some(holdsDetails);
      if (stale) {
        known = undefined;
        return;
      }
    }
  };
  const watch = Observer && document.body ? new Observer((records) => note(records)) : undefined;
  watch?.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["open"] });
  return {
    indices() {
      if (!watch) return query();
      note(watch.takeRecords());
      known ??= query();
      return known;
    },
    changed() {
      if (!watch) return true;
      note(watch.takeRecords());
      return known === undefined;
    },
  };
}
