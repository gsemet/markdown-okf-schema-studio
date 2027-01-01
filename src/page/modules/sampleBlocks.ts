/**
 * The blocks a sample must not cut: the lines of each list, quote, code, math or HTML block,
 * definition list, table and footnote definition of a text, and of each directive the caret has to
 * leave. Built on the line scan of the raw copy, completed where the renderer ends a block elsewhere.
 */

import { lineOf, RAW_DIRECTIVES, type RawNode, type RawScan, scanSource } from "../../core/mapping/rawCopyScan";
import { diagramKindOfDirective } from "../../core/render/diagramKinds";
import { htmlBlockEnd, isLoneTagLine, opensHtmlBlock } from "../../core/syntax/blockQuoteRange";
import { amsMathEnd, closesDollarMath, DOLLAR_MATH_OPEN, frontmatterRange } from "../../core/syntax/markdownSyntax";

/** The first and last line of a block. */
export interface LineRange {
  readonly first: number;
  readonly last: number;
}

/** Lines MyST reads as a comment or a block break, and the line scan as paragraph lines. */
const NOT_PARAGRAPH = /^[ \t]*(?:%|\+{3,})/u;
/**
 * A `(label)=` target line: the only form read as a label. After the indent, a copy of
 * `TARGET_PATTERN` of the renderer (markdown-it-myst, dist/block.js, not exported); as there,
 * indented 4 columns it is text.
 */
export const TARGET_LINE = /^ {0,3}\((?<label>[a-zA-Z0-9|@<>*./_\-+:]{1,100})\)=\s*$/;
const REFERENCE_START = /^ {0,3}\[(?!\^)/u;
/**
 * A reference definition as markdown-it reads it, over one line or more: the label, the address and
 * an optional title, which nothing but spaces follows on its line.
 */
const REFERENCE = new RegExp(
  "^\\[(?:\\\\[\\s\\S]|[^\\[\\]\\\\])+\\]:[ \\t]*\\n?[ \\t]*(?:<[^<>\\n]*>|[^\\s<]\\S*)"
  + "(?:(?:[ \\t]+|[ \\t]*\\n[ \\t]*)(?:\"(?:\\\\[\\s\\S]|[^\"\\\\])*\"|'(?:\\\\[\\s\\S]|[^'\\\\])*'|\\((?:\\\\[\\s\\S]|[^()\\\\])*\\)))?"
  + "[ \\t]*(?=\\n|$)",
  "u",
);
/** The line that opens a footnote definition, after the markers of its containers. */
const FOOTNOTE_START = /^ {0,3}\[\^[^\]\s]+\]:/u;
const DEFINITION_MARKER = /^ {0,3}[:~][ \t]+\S/u;
/** A definition marker whose line opens a fence or an HTML block, list and quote markers between. */
const DEFINITION_BLOCK = /^( {0,3})[:~](?=[ \t]+(?:(?:[-+*>]|\d{1,9}[.)])[ \t]+)*(?:`{3}|~{3}|:{3}|<))/u;
const DEFINITION_INDENT = /^(?: {2}|\t)/u;
const DIRECTIVE_NAME = /(?:`{3,}|~{3,}|:{3,})[ \t]*\{([^}\s]+)\}/u;
/** Directives whose body is data, besides the raw and diagram ones. */
const DATA_DIRECTIVES = new Set(["list-table", "toctree"]);
/** The nodes of the line scan whose lines an HTML block cannot leave. */
const HOLDERS: ReadonlySet<string> = new Set(["quote", "alert", "item", "footnote", "fence"]);

export const lineText = (scan: RawScan, row: number): string =>
  scan.source.slice(scan.lines[row]!.start, scan.lines[row]!.end);

const holds = (scan: RawScan, row: number, node: RawNode): boolean =>
  scan.lines[row]!.chain.some((segment) => segment.node === node);

/** True for a line of a fenced or indented code block. */
export const inCode = (scan: RawScan, row: number): boolean =>
  scan.lines[row]!.chain.some(({ node }) => node.kind === "code" || node.kind === "icode");

/** True for a line MyST reads as a target: indented less than 4 columns in its container. */
function isTargetLine(scan: RawScan, row: number): boolean {
  const text = lineText(scan, row);
  return /^[ \t]*\(/u.test(text) && TARGET_LINE.test(text.slice(scan.lines[row]!.chain.at(-1)?.to ?? 0));
}

/** True for the first line of a footnote definition: it ends a list item it is not indented into. */
function isFootnoteStart(scan: RawScan, row: number): boolean {
  const { chain } = scan.lines[row]!;
  const own = chain.find(({ node }) => node.kind === "footnote" && node.firstLine === row);
  return FOOTNOTE_START.test(lineText(scan, row).slice(own?.from ?? chain.at(-1)?.to ?? 0));
}

/** The lines of the reference definitions of a text, which no paragraph is open before. */
function definitionRows(scan: RawScan, other: ReadonlySet<number>): Set<number> {
  const found = new Set<number>();
  const isPara = (row: number): boolean => scan.lines[row]?.kind === "para" && !other.has(row) && !inCode(scan, row);
  const inner = (row: number): string => lineText(scan, row).slice(scan.lines[row]!.chain.at(-1)?.to ?? 0);
  for (let row = 0; row < scan.lines.length; row += 1) {
    const { para } = scan.lines[row]!;
    if (!isPara(row) || !REFERENCE_START.test(inner(row))) continue;
    if (isPara(row - 1) && scan.lines[row - 1]!.para === para && !found.has(row - 1)) continue;
    const lines = [inner(row).trimStart()];
    for (let at = row + 1; isPara(at) && scan.lines[at]!.para === para; at += 1) lines.push(inner(at).trimStart());
    const definition = REFERENCE.exec(lines.join("\n"))?.[0];
    if (definition === undefined) continue;
    const count = definition.split("\n").length;
    for (let at = row; at < row + count; at += 1) found.add(at);
    row += count - 1;
  }
  return found;
}

/** The last line of the math block that `row` opens; `open` says a paragraph is open before it. */
function mathBlockEnd(scan: RawScan, row: number, open: boolean): number | undefined {
  const first = lineText(scan, row);
  const amsEnd = amsMathEnd(scan.source, scan.lines[row]!.start, first);
  if (amsEnd !== -1) return lineOf(scan, amsEnd);
  if (open || !DOLLAR_MATH_OPEN.test(first)) return undefined;
  if (closesDollarMath(first, true)) return row;
  for (let at = row + 1; at < scan.lines.length && lineText(scan, at).trim() !== ""; at += 1) {
    if (closesDollarMath(lineText(scan, at))) return at;
  }
  return undefined;
}

interface OtherBlock extends LineRange {
  readonly html: boolean;
}

/**
 * The blocks whose lines the line scan may read as paragraph lines and the renderer gives to
 * another block: HTML blocks, math blocks, targets, comments and block breaks. An HTML block ends
 * with the list item, quote or directive that holds it.
 */
function otherBlocks(scan: RawScan): OtherBlock[] {
  const found: OtherBlock[] = [];
  let open = false;
  let html: RegExp | "blank" | undefined;
  let htmlRow = 0;
  let holders: RawNode[] = [];
  for (let row = 0; row < scan.lines.length; row += 1) {
    const { kind, chain } = scan.lines[row]!;
    const text = lineText(scan, row);
    // A fence line ends an HTML block only when it closes a directive that holds the block.
    const closes = kind === "fence" && scan.nodes.some((node) => node.closeLine === row && node.firstLine < htmlRow);
    if (html !== undefined && !closes && !(html === "blank" && kind === "blank")
      && holders.every((node) => holds(scan, row, node))) {
      found[found.length - 1] = { first: htmlRow, last: row, html: true };
      if (html !== "blank" && html.test(text)) html = undefined;
      continue;
    }
    html = undefined;
    if (kind !== "para" && kind !== "html") {
      open = false;
      continue;
    }
    // A tag alone on its line opens a block only where no paragraph is open.
    if (opensHtmlBlock(text) && !(open && isLoneTagLine(text))) {
      found.push({ first: row, last: row, html: true });
      html = htmlBlockEnd(text, true);
      htmlRow = row;
      holders = chain.map(({ node }) => node).filter((node) => HOLDERS.has(node.kind));
      open = false;
      continue;
    }
    const mathEnd = mathBlockEnd(scan, row, open);
    if (mathEnd !== undefined || NOT_PARAGRAPH.test(text) || isTargetLine(scan, row)) {
      found.push({ first: row, last: mathEnd ?? row, html: false });
      row = mathEnd ?? row;
      open = false;
      continue;
    }
    open = kind === "para" && (open || !REFERENCE_START.test(text));
  }
  return found;
}

/**
 * True when the line `row`, without the markers of the quote or list item above it, still belongs
 * to it: it continues the paragraph of the line before.
 */
function isLazy(scan: RawScan, other: ReadonlySet<number>, row: number): boolean {
  const line = scan.lines[row]!;
  if (line.kind !== "para" || scan.lines[row - 1]!.kind !== "para" || other.has(row - 1) || inCode(scan, row - 1)) return false;
  if (isTargetLine(scan, row)) return false;
  const text = scan.source.slice(line.start + (line.chain.at(-1)?.to ?? 0), line.end);
  return !(opensHtmlBlock(text) && !isLoneTagLine(text)) && amsMathEnd(scan.source, line.start, text) === -1;
}

/** The lines of a code block, quote, alert, list item, footnote definition or table. */
function nodeRange(scan: RawScan, other: ReadonlySet<number>, node: RawNode): LineRange {
  const first = node.firstLine;
  if (node.kind === "table") return { first, last: node.lastLine };
  const quoted = node.kind === "quote" || node.kind === "alert";
  const code = node.kind === "code" || node.kind === "icode";
  let last = first;
  for (let row = first + 1; row < scan.lines.length; row += 1) {
    const blank = scan.lines[row]!.kind === "blank";
    if (holds(scan, row, node)) {
      // A quote takes its empty `>` lines; a list item ends on its last line of text.
      if (quoted || !blank) last = row;
    } else if (code || (quoted && blank) || (node.kind === "item" && isFootnoteStart(scan, row))) break;
    else if (row <= node.lastLine && isLazy(scan, other, row)) last = row;
    else if (!blank || row > node.lastLine) break;
  }
  if (node.kind === "item") {
    // The targets that end an item below a footnote definition are left under the sample.
    let end = last;
    while (end > first && (scan.lines[end]!.kind === "blank" || isTargetLine(scan, end))) end -= 1;
    if (end < last && scan.lines[end]!.chain.some((segment) => segment.node.kind === "footnote")) last = end;
  }
  return { first, last };
}

/** The lists of a text: sibling items of one kind of marker with only blank lines between them. */
function listRanges(scan: RawScan, items: ReadonlyArray<readonly [RawNode, LineRange]>): LineRange[] {
  const lists: Array<{ first: number; last: number }> = [];
  const latest = new Map<RawNode | undefined, { family: string; list: { first: number; last: number } }>();
  for (const [node, range] of items) {
    const line = scan.lines[node.firstLine]!;
    const marker = line.chain.find((segment) => segment.node === node)!;
    // `-`, `+` and `*` start different lists, and so do `1.` and `1)`.
    const family = lineText(scan, node.firstLine).slice(marker.from, marker.to).trim().slice(-1);
    const previous = latest.get(node.parent);
    let joins = previous?.family === family;
    for (let row = (previous?.list.last ?? 0) + 1; joins && row < range.first; row += 1) {
      joins = scan.lines[row]!.kind === "blank";
    }
    if (joins) previous!.list.last = Math.max(previous!.list.last, range.last);
    else {
      const list = { ...range };
      lists.push(list);
      latest.set(node.parent, { family, list });
    }
  }
  return lists;
}

/** A list with the footnote definitions written directly under it, which end it in the preview. */
function withFootnotes(scan: RawScan, other: ReadonlySet<number>, list: LineRange): LineRange {
  let { last } = list;
  const indented = (row: number): boolean => /^(?: {0,3}>[ \t]?)*(?: {4}|\t)/u.test(lineText(scan, row));
  for (let row = last + 1, footnote = false; row < scan.lines.length; row += 1) {
    if (scan.lines[row]!.kind === "blank") continue;
    const direct = row === last + 1;
    if (direct && isFootnoteStart(scan, row)) footnote = true;
    else if (!footnote || !(indented(row)
      || (direct && isLazy(scan, other, row) && scan.lines[row]!.para === scan.lines[row - 1]!.para))) break;
    last = row;
  }
  return { first: list.first, last };
}

/**
 * The definition lists of a text, each from its first term to the last line of its last definition.
 * MyST takes one blank line between a term and its `:` or `~`, and indented paragraphs and blocks.
 */
function definitionLists(scan: RawScan, other: ReadonlySet<number>, opening: ReadonlySet<number>): LineRange[] {
  const definitions = definitionRows(scan, other);
  const found: LineRange[] = [];
  const text = (row: number): boolean => scan.lines[row]?.kind === "para" && !other.has(row) && !inCode(scan, row);
  const marker = (row: number): boolean => opening.has(row) || (text(row) && DEFINITION_MARKER.test(lineText(scan, row)));
  const blank = (row: number): boolean => scan.lines[row]?.kind === "blank";
  /** A term is one line; the reference definitions above it are not part of its paragraph. */
  const term = (row: number): boolean => {
    if (!text(row) || /^ {0,3}[:~]/u.test(lineText(scan, row))) return false;
    for (let at = row - 1; text(at) && scan.lines[at]!.para === scan.lines[row]!.para; at -= 1) {
      if (!definitions.has(at)) return false;
    }
    return true;
  };
  const defines = (row: number): boolean => marker(row + 1) || (blank(row + 1) && marker(row + 2));
  let end = -1;
  for (let row = 0; row < scan.lines.length; row += 1) {
    if (row <= end || !marker(row)) continue;
    const first = blank(row - 1) ? row - 2 : row - 1;
    if (first < 0 || !term(first)) continue;
    end = row;
    for (let at = row + 1; at < scan.lines.length; at += 1) {
      if (blank(at)) continue;
      const lazy = text(at) && !blank(at - 1) && scan.lines[at]!.para === scan.lines[at - 1]!.para;
      // A new term of the same list.
      const next = blank(at - 1) && text(at) && defines(at);
      if (!(lazy || next || DEFINITION_INDENT.test(lineText(scan, at)) || marker(at))) break;
      end = at;
    }
    found.push({ first, last: end });
  }
  return found;
}

/** The lines the blocks of `others` hold. */
function linesOf(others: readonly LineRange[]): Set<number> {
  const found = new Set<number>();
  for (const { first, last } of others) for (let row = first; row <= last; row += 1) found.add(row);
  return found;
}

/**
 * The line scan of `value`, completed in two places. It reads no block after a definition marker,
 * so the closer of a fence opened there would open one: such a marker is scanned as `-`, a list
 * item, which holds its block as a definition does; `opening` holds those lines. And it reads a
 * target line under a table as a row: that line is scanned as blank, which ends the table, and
 * kept as a paragraph line.
 */
export function scanBlocks(value: string): { scan: RawScan; opening: ReadonlySet<number> } {
  let scan = scanSource(value);
  let scanned = value;
  const opening = new Set<number>();
  const ending: number[] = [];
  /** Scans `value` with `text` at `at`: the same length, so every line and offset holds for `value`. */
  const rescan = (at: number, text: string): void => {
    scanned = scanned.slice(0, at) + text + scanned.slice(at + text.length);
    scan = { ...scanSource(scanned), source: value };
    for (const row of ending) scan.lines[row]!.kind = "para";
  };
  for (let row = 0; row < scan.lines.length; row += 1) {
    const { kind, start, end, textFrom } = scan.lines[row]!;
    if (kind === "table" && isTargetLine(scan, row)) {
      ending.push(row);
      rescan(start + textFrom, " ".repeat(end - start - textFrom));
      continue;
    }
    const found = DEFINITION_BLOCK.exec(lineText(scan, row));
    if (!found) continue;
    // Only under a term or a definition is it a marker.
    const lists = definitionLists(scan, linesOf(otherBlocks(scan)), new Set([...opening, row]));
    if (!lists.some(({ first, last }) => first < row && row <= last)) continue;
    rescan(start + found[1]!.length, "-");
    opening.add(row);
  }
  return { scan, opening };
}

/**
 * The `<details>` elements the line `index` is a tag or summary line of, up to `</details>`: the
 * renderer ends an HTML block at a blank line, and the content between is Markdown of its own.
 */
function detailsRanges(scan: RawScan, html: readonly LineRange[], index: number): LineRange[] {
  const found: LineRange[] = [];
  const content = html.map(({ first, last }) =>
    scan.source.slice(scan.lines[first]!.start, scan.lines[last]!.end).replace(/<!--[\s\S]*?(?:-->|$)/gu, ""));
  const within = (block: LineRange): boolean => block.first <= index && index <= block.last;
  /** The last line of the opening tag and of the summary that goes with it. */
  const headEnd = (at: number): number => {
    let summary = at;
    if (!/<summary/iu.test(content[at]!) && /^\s*<summary/iu.test(content[at + 1] ?? "")) summary = at + 1;
    if (!/<summary/iu.test(content[summary]!)) return html[at]!.last;
    while (summary < html.length - 1 && !/<\/summary/iu.test(content[summary]!)) summary += 1;
    return html[summary]!.last;
  };
  const opened: number[] = [];
  for (let at = 0; at < html.length; at += 1) {
    for (const tag of content[at]!.matchAll(/<(\/?)details(?=[\s/>]|$)/gimu)) {
      if (tag[1] !== "/") {
        opened.push(at);
        continue;
      }
      const opening = opened.pop();
      if (opening === undefined) continue;
      const first = html[opening]!.first;
      if (within({ first, last: headEnd(opening) }) || within(html[at]!)) found.push({ first, last: html[at]!.last });
    }
  }
  return found;
}

/** True for a directive whose body is Markdown: a sample may be written inside it. */
function isMarkdownDirective(scan: RawScan, node: RawNode): boolean {
  const name = DIRECTIVE_NAME.exec(lineText(scan, node.firstLine))?.[1];
  // A colon fence with no directive name is a code block.
  return name !== undefined && !RAW_DIRECTIVES.has(name) && !DATA_DIRECTIVES.has(name)
    && diagramKindOfDirective(name) === undefined;
}

// @implements_req SwRS-MDOKFSTUDIO-EDIT-094
// @implements_req SwRS-MDOKFSTUDIO-TABLE-015
/**
 * The outermost block that holds the line `line` of `value`, if a sample must go after it rather
 * than inside it. A directive with a Markdown body is no such block from its content, only from its
 * opening, option and closing lines. `other` holds the lines that are no paragraph lines.
 *
 * A `(label)=` target line labels the block that follows it in the same list item, quote or
 * directive, past reference and footnote definitions: from the target, or such a line under it,
 * `index` is the first line of that block, and `labelled` adds its targets to a block.
 */
export function blockAround(value: string, line: number): {
  scan: RawScan; other: ReadonlySet<number>; definitions: ReadonlySet<number>; index: number; block: LineRange | undefined;
  labelled: (found: LineRange | undefined) => LineRange | undefined;
} {
  const { scan, opening } = scanBlocks(value);
  const others = otherBlocks(scan);
  const other = linesOf(others);
  const targets = new Set(others.filter(({ first }) => isTargetLine(scan, first)).map(({ first }) => first));
  const definitions = definitionRows(scan, other);
  /** A blank line, or a definition: the renderer puts neither between a label and its block. */
  const passed = (row: number): boolean => {
    const { kind, chain } = scan.lines[row]!;
    return kind === "blank" || chain.some(({ node }) => node.kind === "footnote") || definitions.has(row);
  };
  const skipped = (row: number): boolean => targets.has(row) || passed(row);
  /** True when every list item, quote and directive of the target line `target` holds `row`. */
  const reaches = (target: number, row: number): boolean =>
    scan.lines[target]!.chain.every(({ node }) => holds(scan, row, node));
  let index = line;
  let above = line;
  while (above >= 0 && !targets.has(above) && passed(above)) above -= 1;
  if (targets.has(above)) {
    let next = above;
    while (next < scan.lines.length && skipped(next)) next += 1;
    if (next < scan.lines.length && reaches(above, next)) index = next;
  }
  /** `found` from its first target line; with no block after it, a target stands alone. */
  const labelled = (found: LineRange | undefined): LineRange | undefined => {
    if (!found) return targets.has(index) ? { first: index, last: index } : undefined;
    let first = found.first;
    for (let row = first - 1; row >= 0 && skipped(row); row -= 1) {
      if (targets.has(row) && reaches(row, found.first)) first = row;
    }
    return { first, last: found.last };
  };
  const ranges: LineRange[] = others.filter(({ first }) => !targets.has(first));
  const frontmatter = frontmatterRange(value.split("\n"));
  if (frontmatter > 0) ranges.push({ first: 0, last: frontmatter - 1 });
  // What the scan reads inside a comment, a math block or code is no block of its own.
  const hidden = new Set<number>();
  for (const { first, last } of others) for (let row = first + 1; row <= last; row += 1) hidden.add(row);
  const items: Array<readonly [RawNode, LineRange]> = [];
  for (const node of scan.nodes) {
    let parent = node.parent;
    while (parent && parent.kind !== "code" && parent.kind !== "icode") parent = parent.parent;
    if (parent || hidden.has(node.firstLine)) continue;
    if (node.kind === "fence") {
      const tagLine = index < node.firstLine + node.openLines || index === node.closeLine;
      if (tagLine || !isMarkdownDirective(scan, node)) {
        ranges.push({ first: node.firstLine, last: node.closeLine ?? node.lastLine });
      }
    } else if (node.kind === "item") items.push([node, nodeRange(scan, other, node)]);
    else if (["quote", "alert", "footnote", "code", "icode", "table"].includes(node.kind)) {
      ranges.push(nodeRange(scan, other, node));
    }
  }
  scan.lines.forEach((line, row) => {
    if (line.kind === "rule" && !other.has(row)) ranges.push({ first: row, last: row });
  });
  const lists = listRanges(scan, items).map((list) => withFootnotes(scan, other, list));
  for (const list of [lists, definitionLists(scan, other, opening),
    detailsRanges(scan, others.filter(({ html }) => html), index)]) {
    for (const range of list) ranges.push(range);
  }
  // Blocks that share a line are one block: a list in a quote, a table in a list.
  ranges.sort((one, two) => one.first - two.first);
  let first = 0;
  let last = -1;
  for (const range of ranges) {
    if (range.first > last) {
      if (index <= last || range.first > index) break;
      first = range.first;
    }
    last = Math.max(last, range.last);
  }
  const block = first <= index && index <= last ? { first, last } : undefined;
  return { scan, other, definitions, index, block, labelled };
}
