/**
 * What a chunk must satisfy to be sanitized on its own: the helpers of `sanitizeHtmlFragment`.
 * The whole page parses a chunk inside the rest of the page, the fragment parser parses it alone.
 */

import { MAX_SANITIZER_DEPTH } from "./svgSanitizer";

/** Comment appended to a chunk before it is parsed: it ends the fragment only when the chunk leaves nothing open. */
export const END_OF_CHUNK_SENTINEL = "okf-end-of-chunk";

/** A fragment nested deeper than this is left to the whole-page pass, which counts depth from the document. */
export const MAX_FRAGMENT_DEPTH = MAX_SANITIZER_DEPTH - 8;

interface TreeNode {
  readonly childNodes?: readonly TreeNode[];
}

// @implements_req SwRS-MDOKFSTUDIO-TRUST-022
/** The nesting depth of a parsed fragment, counted up to {@link MAX_FRAGMENT_DEPTH} + 1 (no recursion). */
export function fragmentDepth(root: TreeNode): number {
  let deepest = 0;
  const stack: Array<{ node: TreeNode; depth: number }> = [{ node: root, depth: 0 }];
  while (stack.length > 0) {
    const { node, depth } = stack.pop()!;
    if (depth > deepest) deepest = depth;
    if (deepest > MAX_FRAGMENT_DEPTH) return deepest;
    for (const child of node.childNodes ?? []) stack.push({ node: child, depth: depth + 1 });
  }
  return deepest;
}
