/**
 * The source pass that rewrites GitHub alert blockquotes (`> [!NOTE]`, `> **Note**`) into MyST
 * admonitions before parsing, leaving fenced code untouched, and the tree pass that maps the lines
 * of the rewritten text back to the lines of the document.
 */

import { blockQuoteEnd, dedent, INDENTED, isLoneTagLine, lazyLineAsText, opensHtmlBlock } from "../syntax/blockQuoteRange";
import { advanceFence } from "../syntax/markdownSyntax";
import type { MystNode } from "./mystNode";

const GITHUB_ALERT_TYPES = new Map([
  ["NOTE", "note"],
  ["TIP", "tip"],
  ["IMPORTANT", "important"],
  ["WARNING", "warning"],
  ["CAUTION", "caution"],
]);

const ALERT_MARKER = /^(\s*)>\s*\[!([A-Za-z]+)\](?:[ \t]+(\S(?:.*?\S)?))?[ \t]*$/u;
const GITHUB_BOLD_ALERT_MARKER = /^(\s*)>\s*\*\*(Note|Important|Warning)\*\*[ \t]*$/iu;

const COLON_OPEN = /^\s*(:{3,})(?!:)\s*\S/u;
const COLON_CLOSE = /^\s*(:{3,})[ \t]*$/u;
/** A tag alone on its line, opening (after list or definition markers too) or closing. */
const OPENING_TAG_LINE = /^(\s*(?:(?:[-*+:]|\d{1,9}[.)])\s+)*)<([a-z][a-z0-9_-]*)>\s*$/u;
const CLOSING_TAG_LINE = /^\s*<\/([a-z][a-z0-9_-]*)>\s*$/u;

/** The tags opened, each alone on its line, above the current line and not closed yet. */
class OpenTags {
  /** For each name, the columns where its open tags start. */
  private readonly columns = new Map<string, number[]>();

  /** Takes in the next line of the text, one outside fenced code. */
  read(line: string): void {
    const opening = OPENING_TAG_LINE.exec(line);
    if (opening) {
      const columns = this.columns.get(opening[2]);
      if (columns) columns.push(opening[1].length);
      else this.columns.set(opening[2], [opening[1].length]);
      return;
    }
    this.columns.get(CLOSING_TAG_LINE.exec(line)?.[1] ?? "")?.pop();
  }

  /**
   * True when `line` closes one of these tags for a block indented by `indent`: a tag four columns
   * further in is indented code there.
   */
  closedBy(line: string, indent: number): boolean {
    const column = this.columns.get(CLOSING_TAG_LINE.exec(line)?.[1] ?? "")?.at(-1);
    return column !== undefined && column < indent + 4;
  }
}

/** The lines after an alert that a closing tag ended, up to the next blank line. */
interface FreedLines {
  /** The last line GitHub reads in the alert. */
  readonly to: number;
  /** The indentation of the alert, which its lazy lines are read after. */
  readonly indent: number;
  /** A paragraph of these lines is open. */
  paragraph: boolean;
}

/** List, quote and definition markers, before the text of a line. */
const LINE_MARKERS = /^\s*(?:(?:(?:[*+:-]|\d{1,9}[.)])(?=\s|$)|>)\s*)*/u;
/** The text of a line that leaves no paragraph open: none, a heading, a rule, a fence, a MyST comment, target or definition. */
const NO_PARAGRAPH = /^(?:$|[#%]|:{3}|`{3}|~{3}|\+{3}|\*{3}|_{3}|[=-]+\s*$|\$\$|\([^)]*\)=|\[[^\]]+\]:)/u;

/** True when a paragraph is open after `content`, given whether one was open before it. */
function leavesParagraph(content: string, open: boolean): boolean {
  if (INDENTED.test(content)) return open;
  const text = content.replace(LINE_MARKERS, "");
  return !NO_PARAGRAPH.test(text) && !opensHtmlBlock(text);
}

/**
 * A line of `freed`, as the lines to parse in its place. A lazy line is paragraph text for GitHub, so
 * it is written to stay visible text. A tag alone on its line starts an HTML block here, which would
 * hide the lines after it: a blank line ends that block at once (a link keeps its text).
 */
function freedLine(freed: FreedLines, line: string, lazy: boolean, closesTag: boolean): string[] {
  const content = dedent(line, freed.indent);
  const tag = closesTag || (!freed.paragraph && isLoneTagLine(content) && !/^\s*<a\s/iu.test(content));
  const before = tag && freed.paragraph ? [""] : [];
  freed.paragraph = !tag && leavesParagraph(content, freed.paragraph);
  return [
    ...before,
    lazy ? line.slice(0, line.length - content.length) + lazyLineAsText(content) : line,
    ...(tag ? [""] : []),
  ];
}

function stripQuote(line: string): string {
  return line.replace(/^\s*>\s?/u, "");
}

/** The alert a marker line opens: its indentation, its admonition and its title; else undefined. */
function readAlertMarker(line: string): { indent: string; kind: string; title: string | undefined } | undefined {
  const bracket = line.match(ALERT_MARKER);
  const marker = bracket ?? line.match(GITHUB_BOLD_ALERT_MARKER);
  const kind = marker ? GITHUB_ALERT_TYPES.get(marker[2].toUpperCase()) : undefined;
  return marker && kind ? { indent: marker[1], kind, title: bracket?.[3] } : undefined;
}

/** True when `line` is the marker line of a GitHub alert. */
export const isAlertMarkerLine = (line: string): boolean => readAlertMarker(line) !== undefined;

// @implements_req SwRS-MDOKFSTUDIO-EDIT-047
/**
 * The prefix (indentation and `>`) of the GitHub alert whose body holds the zero-based lines
 * `from` to `to`: each of them carries it, and an alert marker line above them opens the quote
 * that holds them. Undefined for any other lines.
 */
export function alertBodyPrefix(lines: readonly string[], from: number, to: number): string | undefined {
  for (let above = from - 1; above >= 0 && lines[above]!.trim() !== ""; above -= 1) {
    const marker = readAlertMarker(lines[above]!);
    if (!marker) continue;
    const prefix = `${marker.indent}>`;
    const holds = blockQuoteEnd(lines, above, marker.indent.length) >= to
      && lines.slice(from, to + 1).every((line) => line.startsWith(prefix));
    return holds ? prefix : undefined;
  }
  return undefined;
}

/** The rewritten text and, when an alert was rewritten, where each of its lines comes from. */
export interface ExpandedGithubAlerts {
  readonly text: string;
  /**
   * For each line of `text`, the one-based line of the input it comes from; `undefined` when no
   * alert was rewritten (the lines are the input's). The admonition's opening and `:class:` lines
   * come from the marker line, its closing line from the alert's last line.
   */
  readonly sourceLines: readonly number[] | undefined;
  /** The one-based lines of `text` where the admonition of a rewritten alert opens. */
  readonly alertLines: readonly number[];
}

// @implements_req SwRS-MDOKFSTUDIO-GFM-015
// @implements_req SwRS-MDOKFSTUDIO-MDEXT-001
// @implements_req SwRS-MDOKFSTUDIO-EDIT-047
/** Rewrites alert blockquotes, including optional titles, into MyST admonitions. */
export function expandGithubAlertsWithLines(text: string): ExpandedGithubAlerts {
  const lines = text.split(/\r\n|\r|\n/u);
  const output: string[] = [];
  const sourceLines: number[] = [];
  const alertLines: number[] = [];
  let rewritten = false;
  let fence: string | undefined;
  /** The lengths of the colon fences (`:::{card}`) still open at the current line. */
  const colonFences: number[] = [];
  /** A tag stands above the current line with no blank line between: an HTML block may be open. */
  let tagAbove = false;
  const openTags = new OpenTags();
  let freed: FreedLines | undefined;
  /** Appends output lines that come from the zero-based input line `from`. */
  const push = (from: number, ...added: string[]): void => {
    for (const line of added) {
      output.push(line);
      sourceLines.push(from + 1);
    }
  };

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    tagAbove = line.trim() !== "" && (tagAbove || /<\/?[A-Za-z]/u.test(line));
    const wasInFence = fence !== undefined;
    fence = advanceFence(line, fence);
    if (wasInFence || fence !== undefined) {
      push(index, line);
      continue;
    }

    if (line.trim() === "") freed = undefined;
    const lazy = freed !== undefined && index <= freed.to && !/^\s*>/u.test(line);
    const closesTag = lazy && openTags.closedBy(line, freed?.indent ?? 0);
    openTags.read(line);

    const marker = readAlertMarker(line);
    const colonOpen = marker ? undefined : line.match(COLON_OPEN);
    const colonClose = colonOpen ? undefined : line.match(COLON_CLOSE);
    if (colonClose && colonFences.length > 0 && colonClose[1].length >= colonFences[colonFences.length - 1]) {
      colonFences.pop();
    } else if (colonOpen) {
      colonFences.push(colonOpen[1].length);
    }
    if (!marker) {
      push(index, ...(freed ? freedLine(freed, line, lazy, closesTag) : [line]));
      continue;
    }

    rewritten = true;
    const { indent, kind, title } = marker;
    // The alert runs over its quoted lines and its lazy continuation lines (CommonMark), up to a
    // line closing a tag opened above it: that line closes the context tag around the alert.
    // @implements_req SwRS-MDOKFSTUDIO-MYST-005
    let end = index;
    const quoteEnd = blockQuoteEnd(lines, index, indent.length);
    while (end < quoteEnd && !openTags.closedBy(lines[end + 1], indent.length)) end += 1;
    if (freed || end < quoteEnd) freed = { to: quoteEnd, indent: indent.length, paragraph: false };
    // A colon fence closes at the first colon line at least as long as the container's own, and
    // an inner container must be shorter than the enclosing one, so inside a colon container
    // (the shortest has three colons) the alert is a backtick directive instead: its closing
    // line cannot end the container.
    let colons = ":::";
    if (colonFences.length > 0) {
      // Longer than any backtick fence opened in the quoted body, so the body cannot close it.
      let longest = 3;
      for (let at = index + 1; at <= end; at += 1) {
        const run = stripQuote(lines[at]).match(/^\s*(`{3,})/u);
        if (run) longest = Math.max(longest, run[1].length);
      }
      colons = "`".repeat(longest + 1);
    } else {
      // Longer than any colon fence in the body (a `::::{grid}` of `:::{card}`), so the body's
      // containers close before the admonition does.
      let longest = 2;
      for (let at = index + 1; at <= end; at += 1) {
        const body = stripQuote(lines[at]);
        const run = body.match(COLON_OPEN) ?? body.match(COLON_CLOSE);
        if (run) longest = Math.max(longest, run[1].length);
      }
      colons = ":".repeat(longest + 1);
    }
    alertLines.push(output.length + 1);
    push(index, `${indent}${colons}{${kind}}${title ? ` ${title}` : ""}`, `${indent}:class: simple`);
    // A lazy line is unquoted into the body, where it is no longer lazy: it is written so that
    // it stays paragraph text (a `===` would otherwise underline a heading).
    for (let at = index + 1; at <= end; at += 1) {
      const source = lines[at];
      push(at, indent + (/^\s*>/u.test(source) ? stripQuote(source) : lazyLineAsText(dedent(source, indent.length))));
    }
    // The admonition ends on the alert's last line, quoted or lazy: its closing fence (and the
    // blank line added before an unquoted line) map there.
    const blankNext = end + 1 < lines.length && lines[end + 1].trim() === "";
    push(end, `${indent}${colons}`);
    if (!blankNext) push(end, "");
    // The closing line takes the place of the blank line after the alert. Below a tag that blank
    // line is kept: a raw HTML block ends only there, and would hide the text after it.
    index = blankNext && !tagAbove ? end + 1 : end;
    if (blankNext) freed = undefined;
  }

  return { text: output.join("\n"), sourceLines: rewritten ? sourceLines : undefined, alertLines };
}

/** Rewrites alert blockquotes, including optional titles, into MyST admonitions. */
export function expandGithubAlerts(text: string): string {
  return expandGithubAlertsWithLines(text).text;
}

/**
 * The function from a line of the tree parsed from `expanded.text` to the line of the input text.
 * `firstLine` is the tree's number of the first line of the text (1 when the tree counts from the
 * text, the frontmatter lines plus one when it counts from the whole file); lines before it are
 * kept, lines after the text keep their distance to its last line.
 */
export function alertLineMapper(expanded: ExpandedGithubAlerts, firstLine = 1): (line: number) => number {
  const sourceLines = expanded.sourceLines;
  if (!sourceLines || sourceLines.length === 0) return (line) => line;
  const shift = firstLine - 1;
  return (line) => {
    const index = line - shift;
    if (index < 1) return line;
    const known = Math.min(index, sourceLines.length);
    return sourceLines[known - 1]! + (index - known) + shift;
  };
}

// @implements_req SwRS-MDOKFSTUDIO-GFM-015
// @implements_req SwRS-MDOKFSTUDIO-MDEXT-001
/**
 * Maps the source lines of a tree parsed from `expanded.text` back to the lines of the input
 * text (see `alertLineMapper`): the positions of every node and the `data-line` /
 * `data-end-line` attributes a pass has already set. The admonition of each rewritten alert is
 * flagged `githubAlert`: the flag lets the title or the frame open the whole alert in one block
 * editor.
 */
export function mapAlertSourceLines(root: MystNode, expanded: ExpandedGithubAlerts, firstLine = 1): void {
  if (!expanded.sourceLines) return;
  const map = alertLineMapper(expanded, firstLine);
  const alertLines = new Set(expanded.alertLines.map((line) => line + firstLine - 1));
  const visit = (node: MystNode): void => {
    if (node.type === "mystDirective" && alertLines.has(node.position?.start?.line ?? 0)) {
      for (const child of node.children ?? []) {
        if (child.type === "admonition") child.data = { ...(child.data ?? {}), githubAlert: true };
      }
    }
    if (node.position?.start?.line !== undefined) {
      node.position.start.line = map(node.position.start.line);
    }
    if (node.position?.end?.line !== undefined) {
      node.position.end.line = map(node.position.end.line);
    }
    const properties = node.data?.hProperties as Record<string, unknown> | undefined;
    for (const name of ["data-line", "data-end-line"]) {
      const value = properties?.[name];
      if (properties && typeof value === "number") {
        properties[name] = map(value);
      }
    }
    for (const child of node.children ?? []) {
      visit(child);
    }
  };
  visit(root);
}
