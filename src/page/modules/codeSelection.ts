/**
 * The code blocks of the shown page a review comment can target, and what a selection inside one of
 * them names. Only a rendered code block of the document is one: a raw HTML `<pre>` never reaches the
 * page, and a diagram, included content, footnotes and editors are left out.
 */

import {
  codeTargetAt, NOT_DOCUMENT_CODE_ATTRIBUTES, NOT_DOCUMENT_CODE_CLASSES, type CodeTarget,
} from "../../core/comments/codeTarget";
import { MAX_BODY_LENGTH } from "../../core/comments/commentModel";

const NOT_DOCUMENT_CODE = [
  ...NOT_DOCUMENT_CODE_CLASSES.map((name) => `.${name}`), ...NOT_DOCUMENT_CODE_ATTRIBUTES.map((name) => `[${name}]`),
].join(", ");

/** Whether `element` holds the text of a code block of the document (the `code` of its `pre`). */
const isCodeContent =(element: Element): boolean => element.matches("code")
  && (element.parentNode as Element | null)?.matches?.("pre") === true && !element.closest(NOT_DOCUMENT_CODE);

/** The code blocks of the document inside `root`, itself included, in page order. */
export const codesIn = (root: Element): Element[] => [
  ...(root.matches("code") ? [root] : []), ...Array.from(root.querySelectorAll("code")),
].filter(isCodeContent);

/** The text of a code block as its source holds it: the shown text less its last line break. */
export const codeText = (code: Element): string => (code.textContent ?? "").replace(/\n$/u, "");

// The code block a selection boundary is in; a boundary on its `pre` itself counts too.
function codeAt(node: Node): Element | undefined {
  const element = (node.nodeType === 1 ? node : node.parentNode) as Element | null;
  const code = element?.matches("pre")
    ? Array.from(element.childNodes as unknown as ArrayLike<Element>).find((child) => child.nodeType === 1 && child.matches("code"))
    : element?.closest("code");
  return code && isCodeContent(code) ? code : undefined;
}

// The offset in the text of `code` of a boundary inside it or on its `pre`.
function offsetIn(code: Element, container: Node, offset: number): number {
  const length = (node: Node): number => node.textContent?.length ?? 0;
  if (container === code.parentNode) {
    const before = Array.from(container.childNodes as unknown as ArrayLike<Node>).slice(0, offset);
    return before.includes(code) ? codeText(code).length : 0;
  }
  let total = container.nodeType === 3 ? offset
    : Array.from(container.childNodes as unknown as ArrayLike<Node>).slice(0, offset).reduce((sum, node) => sum + length(node), 0);
  for (let node: Node = container; node !== code && node.parentNode; node = node.parentNode) {
    for (let before = node.previousSibling; before; before = before.previousSibling) total += length(before);
  }
  return total;
}

/** The offset in the text of `code` of a caret inside it; none for a caret anywhere else. */
export const caretOffset = (code: Element, node: Node, offset: number): number | undefined =>
  codeAt(node) === code ? Math.min(offsetIn(code, node, offset), codeText(code).length) : undefined;

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-242
/**
 * The code blocks of the document between the two markers of thread `id`, in page order: the
 * `block` rank of a code target counts these.
 */
export function codesBetween(root: Element, id: string): Element[] {
  const nodes = Array.from(root.querySelectorAll("code, [data-okf-comment-start], [data-okf-comment-end]"));
  const marker = (end: string): number => nodes.findIndex((node) =>
    node.getAttribute(`data-okf-comment-${end}`) === id && !node.closest("[data-okf-sbs-card]"));
  const start = marker("start");
  const end = marker("end");
  if (start < 0 || end < 0) return [];
  const codes = new Set(codesIn(root));
  return nodes.slice(start + 1, end).filter((node) => codes.has(node));
}

/** The rank of `code` among the code blocks of the block of the content that holds it. */
function rankOf(code: Element, content: Element | null): number {
  let top = code;
  while (top.parentNode && top.parentNode !== content && (top.parentNode as Node).nodeType === 1) top = top.parentNode as Element;
  return codesIn(top).indexOf(code) + 1;
}

export interface CodePassage {
  /** The code content element the passage is in. */
  code: Element;
  target: CodeTarget;
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-038
// @implements_req SwRS-MDOKFSTUDIO-REVIEW-049
/**
 * The passage a selection names when both its ends are in the text of one code block, without the
 * line breaks at its two ends; none when it is empty or longer than a thread can hold.
 */
export function codePassage(range: Range, selected: string, content: Element | null): CodePassage | undefined {
  const code = codeAt(range.startContainer);
  if (!code) return undefined;
  const text = codeText(code);
  let from = Math.min(offsetIn(code, range.startContainer, range.startOffset), text.length);
  let to: number;
  if (codeAt(range.endContainer) === code) {
    to = Math.min(offsetIn(code, range.endContainer, range.endOffset), text.length);
  } else if (range.endOffset === 0 && selected.replace(/\n+$/u, "") === text.slice(from)) {
    // A triple click on the last line ends at the start of what follows the block.
    to = text.length;
  } else {
    return undefined;
  }
  while (from < to && text[from] === "\n") from += 1;
  while (to > from && text[to - 1] === "\n") to -= 1;
  if (from >= to || to - from > MAX_BODY_LENGTH) return undefined;
  return { code, target: codeTargetAt(text, rankOf(code, content), from, to) };
}
