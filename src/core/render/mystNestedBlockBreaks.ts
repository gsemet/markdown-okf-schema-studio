/**
 * The MyST block break (`+++`) splits a document at its root only. Inside a container (a
 * directive, a quote, a list item, an alert) the parser still leaves a break node that the HTML
 * writer cannot resolve and throws on, so such a line becomes the paragraph of text it is on GitHub.
 *
 * A `block` node has a second origin: the `{code-cell}` directive returns its code and its output
 * wrapped in one. No `+++` line exists there, so that wrapper only gives way to its content.
 */

import type { MystNode } from "./mystNode";

/** A break node: of a `+++` line (`meta` holds the text after the marker), or the wrapper of a code cell. */
type BreakNode = MystNode & { meta?: string };

function isBreak(node: MystNode): boolean {
  return node.type === "blockBreak" || node.type === "block";
}

/** The wrapper of a code cell, told by its `kind`: a node made of a `+++` line has none. */
function isCodeCell(node: MystNode): boolean {
  return node.type === "block" && node.kind === "notebook-code";
}

function asText(node: BreakNode): MystNode {
  const meta = typeof node.meta === "string" ? node.meta.trim() : "";
  return {
    type: "paragraph",
    ...(node.position ? { position: node.position } : {}),
    children: [{ type: "text", value: meta ? `+++ ${meta}` : "+++" }],
  };
}

/**
 * Rewrites the break nodes below `node`; the content of a nested `block` takes its place, after the
 * text of its `+++` line when it has one.
 */
function rewrite(node: MystNode): void {
  if (!node.children) return;
  const children: MystNode[] = [];
  for (const child of node.children) {
    if (!isBreak(child)) {
      rewrite(child);
      children.push(child);
      continue;
    }
    if (!isCodeCell(child)) children.push(asText(child));
    for (const inner of child.children ?? []) {
      rewrite(inner);
      children.push(inner);
    }
  }
  node.children = children;
}

// @implements_req SwRS-MDOKFSTUDIO-MYST-030
/** Turns every `+++` line below a root child into text; the root's own breaks stay. */
export function textifyNestedBlockBreaks(root: MystNode): void {
  for (const child of root.children ?? []) rewrite(child);
}
