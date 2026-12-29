/**
 * The walk of a parsed HTML page (`parse5`). The written HTML holds the raw elements of the document
 * as deep as their tags, thousands of levels before the sanitizer cuts them: a recursion over it
 * overflows the stack of the main thread.
 */

// @implements_req SwRS-MDOKFSTUDIO-TRUST-009
/**
 * Visits `roots` and what they hold in document order, with an explicit stack. `visit` gets what the
 * parent handed down and returns what it hands to the children, or undefined to pass over them.
 */
export function walkHtml<N extends object, S>(
  roots: readonly N[],
  handed: S,
  visit: (node: N, handed: S) => S | undefined,
): void {
  const pending: Array<[N, S]> = [];
  const push = (nodes: readonly N[], state: S): void => {
    for (let index = nodes.length - 1; index >= 0; index -= 1) pending.push([nodes[index]!, state]);
  };
  push(roots, handed);
  for (let next = pending.pop(); next; next = pending.pop()) {
    const [node, state] = next;
    const down = visit(node, state);
    if (down !== undefined) push((node as { childNodes?: readonly N[] }).childNodes ?? [], down);
  }
}
