/** Elements of the blocks that the edit handles are built for. */

/** The elements that match `selector` in the `blocks` (the blocks themselves, then what they hold), in order. */
export function elementsWithin<T extends Element>(blocks: readonly Element[], selector: string): T[] {
  const found: T[] = [];
  for (const block of blocks) {
    if (block.matches(selector)) found.push(block as T);
    block.querySelectorAll(selector).forEach((element) => found.push(element as T));
  }
  return found;
}
