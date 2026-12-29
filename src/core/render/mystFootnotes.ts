/**
 * The page-only label line of each footnote of the footnotes section (`data-okf-footnote-line` on
 * its `li`): the page reads it to place the blank-line block of a run inside a footnote, and to
 * send the line the host reads the footnote's indent from. It is never `data-line`.
 */

import type { MystNode } from "./mystNode";

/** The attribute of a footnote `li`: the source line of its `[^label]:` line. */
const FOOTNOTE_LINE_ATTRIBUTE = "data-okf-footnote-line";

const ID_PREFIX = "user-content-fn-";

function collect(node: MystNode, found: MystNode[]): void {
  if (node.type === "footnoteDefinition") found.push(node);
  for (const child of node.children ?? []) collect(child, found);
}

const escapeLabel = (label: string): string => label.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");

/** Lines that open a footnote definition, with the label they name. */
const LABEL_LINE = /^ {0,3}\[\^([^]*?)\]:/u;

/** A key shared by every two labels that match each other without regard to case. */
const labelKey = (label: string): string => label.toLowerCase().toUpperCase().toLowerCase();

/** The numbers of the source lines that open a footnote definition, in order, by label key. */
function labelLines(sourceLines: readonly string[]): Map<string, number[]> {
  const found = new Map<string, number[]>();
  sourceLines.forEach((text, index) => {
    const label = LABEL_LINE.exec(text)?.[1];
    if (label === undefined) return;
    const key = labelKey(label);
    const lines = found.get(key);
    if (lines) lines.push(index + 1);
    else found.set(key, [index + 1]);
  });
  return found;
}

/** How many of the ordered `numbers` are at most `limit`. */
function countUpTo(numbers: readonly number[], limit: number): number {
  let low = 0;
  let high = numbers.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (numbers[middle] <= limit) low = middle + 1;
    else high = middle;
  }
  return low;
}

// @implements_req SwRS-MDOKFSTUDIO-EDIT-049
/**
 * The label line of each footnote definition of the tree, by lower-case identifier. The parser maps a
 * definition to the line of its first reference, so the line is found in the source: the nearest
 * `[^label]:` line at or above the start of the definition's first child (a label alone on its
 * line has the body below it). A definition with no child, or no such line, is left out.
 */
export function footnoteLabelLines(root: MystNode, sourceLines: readonly string[]): Map<string, number> {
  const definitions: MystNode[] = [];
  collect(root, definitions);
  const lines = new Map<string, number>();
  // The source is read once: a definition whose line is not found, as in a list, would read it all.
  const opening = definitions.length > 0 ? labelLines(sourceLines) : new Map<string, number[]>();
  for (const definition of definitions) {
    const identifier = definition.identifier?.toLowerCase();
    const bodyLine = definition.children?.find((child) => child.position?.start?.line !== undefined)?.position?.start?.line;
    if (identifier === undefined || bodyLine === undefined || lines.has(identifier)) continue;
    const written = definition.label ?? definition.identifier ?? "";
    const label = new RegExp(`^ {0,3}\\[\\^${escapeLabel(written)}\\]:`, "iu");
    const candidates = opening.get(labelKey(written)) ?? [];
    for (let at = countUpTo(candidates, bodyLine) - 1; at >= 0; at -= 1) {
      if (label.test(sourceLines[candidates[at] - 1])) {
        lines.set(identifier, candidates[at]);
        break;
      }
    }
  }
  return lines;
}

/** Adds the label line attribute to each footnote `li` of the writer's HTML that has a known line. */
export function addFootnoteLines(html: string, lines: ReadonlyMap<string, number>): string {
  if (lines.size === 0 || !html.includes(`<li id="${ID_PREFIX}`)) return html;
  return html.replace(/<li id="user-content-fn-([^"]*)">/gu, (match, id: string) => {
    let identifier = id;
    try {
      identifier = decodeURIComponent(id);
    } catch {
      // A malformed escape: the id is compared as it is.
    }
    const line = lines.get(identifier.toLowerCase());
    return line === undefined ? match : `<li id="${ID_PREFIX}${id}" ${FOOTNOTE_LINE_ATTRIBUTE}="${String(line)}">`;
  });
}
