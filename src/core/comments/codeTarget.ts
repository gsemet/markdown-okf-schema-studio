/**
 * The target of a review thread inside a code block: which code block between the markers of the
 * thread, and which characters of its content. The positions count what the reader sees: 1-based
 * lines of the content (no fence, option line or container indentation) and 1-based columns in
 * Unicode code points, the first and the last selected character both included.
 *
 * Pure module with no host API, no DOM and no parser: the thread format, the host and the page share it.
 */

import { MAX_BODY_LENGTH } from "./commentModel";

/** The elements of the page whose code is not a code block of the document, by class and by attribute. */
export const NOT_DOCUMENT_CODE_CLASSES = [
  "myst-diagram-figure", "myst-mermaid-figure", "myst-plantuml-figure", "myst-vega-figure",
  "myst-diagram-file-error", "math", "math-display", "okf-comment", "okf-chip",
] as const;
export const NOT_DOCUMENT_CODE_ATTRIBUTES = [
  "data-okf-properties", "data-okf-comment-popover", "data-sphinx-preview-included", "data-footnotes",
  "data-sphinx-preview-block-editor", "data-sphinx-preview-editing", "data-okf-sbs-card",
] as const;

export interface CodePosition {
  line: number;
  column: number;
}

/** What the `<target kind="code">` element of a thread block holds. */
export interface CodeTarget {
  kind: "code";
  /** The 1-based rank of the code block among those between the markers of the thread. */
  block: number;
  start: CodePosition;
  end: CodePosition;
  /** The selected text, its lines separated by LF. */
  text: string;
}

/** A passage of a code block as offsets of its content, `to` excluded. */
export interface CodeRange {
  from: number;
  to: number;
}

/** The content of a code block, or a passage of it, with LF line breaks. */
export const lfText = (value: string): string => value.replace(/\r\n?/gu, "\n");

/** The offset of `position` in `code`; a position beyond its line or the block is its end. */
function offsetOf(code: string, position: CodePosition): number {
  let at = 0;
  for (let line = 1; line < position.line; line += 1) {
    const next = code.indexOf("\n", at);
    if (next < 0) return code.length;
    at = next + 1;
  }
  for (let column = 1; column < position.column && at < code.length && code[at] !== "\n"; column += 1) {
    at += code.codePointAt(at)! > 0xffff ? 2 : 1;
  }
  return at;
}

/** The position of the character that starts at `offset`. */
function positionOf(code: string, offset: number): CodePosition {
  const lines = code.slice(0, offset).split("\n");
  return { line: lines.length, column: [...lines[lines.length - 1]!].length + 1 };
}

const samePosition = (left: CodePosition, right: CodePosition): boolean =>
  left.line === right.line && left.column === right.column;

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-237
/** The target of the characters `from` to `to` (excluded) of `code`, the content of code block `block`. */
export function codeTargetAt(code: string, block: number, from: number, to: number): CodeTarget {
  const text = code.slice(from, to);
  const last = to - ([...text.slice(-2)].at(-1)?.length ?? 1);
  return { kind: "code", block, start: positionOf(code, from), end: positionOf(code, Math.max(from, last)), text };
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-238
/**
 * Where the passage of `target` is in `code`, the content of its code block: at its stored start,
 * else at the occurrence nearest to it (in code points; of two at the same distance, the one after),
 * else nowhere. `exact` says that it stands where the thread block says.
 */
export function findCodeTarget(code: string, target: CodeTarget): (CodeRange & { exact: boolean }) | undefined {
  const text = lfText(target.text);
  const stored = offsetOf(code, target.start);
  const range = (from: number, exact: boolean) => ({ from, to: from + text.length, exact });
  if (code.startsWith(text, stored) && samePosition(positionOf(code, stored), target.start)) {
    return range(stored, samePosition(codeTargetAt(code, target.block, stored, stored + text.length).end, target.end));
  }
  const before = code.lastIndexOf(text, stored);
  const after = code.indexOf(text, stored);
  if (before < 0 || after < 0) {
    const only = Math.max(before, after);
    return only < 0 ? undefined : range(only, false);
  }
  const distance = (from: number, to: number): number => [...code.slice(from, to)].length;
  return range(distance(stored, after) <= distance(before, stored) ? after : before, false);
}

const isCount = (value: unknown): value is number => Number.isSafeInteger(value) && (value as number) >= 1;

const isPosition = (value: unknown): value is CodePosition => typeof value === "object" && value !== null
  && isCount((value as CodePosition).line) && isCount((value as CodePosition).column);

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-237
/** Whether `value` is a target a thread block can hold. */
export function isCodeTarget(value: unknown): value is CodeTarget {
  if (typeof value !== "object" || value === null) return false;
  const { kind, block, start, end, text } = value as CodeTarget;
  return kind === "code" && isCount(block) && isPosition(start) && isPosition(end)
    && (end.line > start.line || (end.line === start.line && end.column >= start.column))
    && typeof text === "string" && text.length >= 1 && text.length <= MAX_BODY_LENGTH;
}
