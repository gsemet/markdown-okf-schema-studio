/**
 * MyST `{grid}`, `{card}`, `{tab-set}` and `{toctree}` directives for the active-file preview.
 *
 * The parser leaves `{grid}` (and its `grid-item` / `grid-item-card` children), the standalone
 * `{card}` and `{tab-set}` (with its `{tab-item}` children) as unknown directives that only carry
 * their raw body, and gives `{toctree}` an empty project node. All are rewritten here into nodes
 * the HTML writer can emit, with classes only (the stylesheet owns every colour and size). Pure
 * apart from the callbacks it is given.
 */

import { stripThreadMarkers } from "../comments/inFileFormat";
import { advanceFence, frontmatterRange } from "../syntax/markdownSyntax";
import { BoundedCache } from "./boundedCache";
import { isCommentHtml } from "./commentMarkers";
import type { MaybePromise } from "./mystTypes";

export interface GridNode {
  type: string;
  children?: GridNode[];
  position?: { start?: { line?: number }; end?: { line?: number } };
  data?: Record<string, unknown>;
  name?: string;
  args?: string;
  value?: string;
  options?: Record<string, unknown>;
  url?: string;
}

/** Parses a MyST fragment with the renderer's parser options. */
export type GridParse = (source: string) => GridNode;

/** The breakpoint names of a `{grid}` argument, in order: extra small, small, medium, large. */
export const GRID_BREAKPOINTS = ["xs", "sm", "md", "lg"] as const;
/** Smallest container width in px at which each breakpoint applies (the pane, not the window). */
export const GRID_BREAKPOINT_WIDTHS: Readonly<Record<(typeof GRID_BREAKPOINTS)[number], number>> = {
  xs: 0,
  sm: 480,
  md: 640,
  lg: 800,
};
export const GRID_MAX_COLUMNS = 12;

const OPTION_LINE = /^:([\w-]+):[ \t]*(.*)$/u;
const FENCE_LINE = /^[ \t]*(`{3,}|~{3,}|:{3,})(.*)$/u;
const MAX_GRID_DEPTH = 8;

function lineOf(node: GridNode): number {
  return node.position?.start?.line ?? 0;
}

function setHast(node: GridNode, name: string, properties: Record<string, unknown>): void {
  node.data = {
    ...(node.data ?? {}),
    hName: name,
    hProperties: { ...(node.data?.hProperties as object ?? {}), ...properties },
  };
}

function sourceProperties(node: GridNode): Record<string, number> {
  const line = node.position?.start?.line;
  const end = node.position?.end?.line;
  if (line === undefined) return {};
  return { "data-line": line, ...(end !== undefined && end >= line ? { "data-end-line": end } : {}) };
}

/** The marker lines (`data-okf-marker-line`, `data-okf-marker-end-line`) of a node: the line marker's own source lines. */
function markerProperties(node: GridNode): Record<string, number> {
  const line = node.position?.start?.line;
  const end = node.position?.end?.line;
  if (line === undefined) return {};
  return { "data-okf-marker-line": line, ...(end !== undefined && end > line ? { "data-okf-marker-end-line": end } : {}) };
}

function element(
  tagName: string,
  className: string,
  children: unknown[] = [],
  properties: Record<string, unknown> = {},
): unknown {
  return { type: "element", tagName, properties: { className: [className], ...properties }, children };
}

function text(value: string): unknown {
  return { type: "text", value };
}

/** The source lines of a text and the number of its first line in the document. */
export interface GridSource {
  lines: string[];
  firstLine: number;
}

const CLOSING_FENCE = /^[ \t]*(?:`{3,}|~{3,}|:{3,})[ \t]*$/u;

/**
 * The raw lines between a directive's fences. The parser's own `value` collapses blank lines, which
 * would shift every line number inside the grid, so the body is cut from the source text; `value`
 * is only the fallback when the fences cannot be located.
 */
// @implements_req SwRS-MDOKFSTUDIO-EDIT-043
function directiveBody(node: GridNode, source: GridSource): GridSource {
  const start = node.position?.start?.line;
  const end = node.position?.end?.line;
  if (start !== undefined && end !== undefined) {
    const open = start - source.firstLine;
    const close = end - source.firstLine;
    if (open >= 0 && close > open && close < source.lines.length) {
      const lines = stripContainerPrefix(source.lines.slice(open, close + 1));
      if (FENCE_LINE.test(lines[0]) && CLOSING_FENCE.test(lines[lines.length - 1])) {
        return { lines: lines.slice(1, -1), firstLine: start + 1 };
      }
    }
  }
  return { lines: (node.value ?? "").split("\n"), firstLine: lineOf(node) + 1 };
}

const QUOTE_MARKER = /^[ \t]{0,3}>[ \t]?/u;
const LIST_MARKER = /^[ \t]*(?:[-*+]|\d{1,9}[.)])[ \t]+/u;

/** One container level of a directive's opening line: a quote marker or a list item marker. */
type ContainerLevel = { kind: "quote" } | { kind: "list"; contentColumn: number };

/** The column after `text`, which starts at `column`; a tab goes to the next multiple of 4. */
function advanceColumn(column: number, text: string): number {
  let result = column;
  for (const char of text) result += char === "\t" ? 4 - (result % 4) : 1;
  return result;
}

/**
 * The leading spaces and tabs of `text` (which starts at `column`) up to `target`, a column. A tab
 * that crosses `target` is replaced by the spaces it has left past it. When `target` is not a
 * multiple of 4 the remaining leading tabs are written as spaces, since the nested parse counts
 * its columns from 0.
 */
function stripToColumn(text: string, column: number, target: number): { text: string; column: number } {
  let index = 0;
  let col = column;
  while (col < target && index < text.length && (text[index] === " " || text[index] === "\t")) {
    const width = text[index] === "\t" ? 4 - (col % 4) : 1;
    if (col + width > target) {
      const left = col + width - target;
      return { text: " ".repeat(left) + text.slice(index + 1), column: col + width };
    }
    col += width;
    index += 1;
  }
  let rest = text.slice(index);
  if (target % 4 !== 0) {
    const lead = /^[ \t]*/u.exec(rest)?.[0] ?? "";
    if (lead.includes("\t")) {
      rest = " ".repeat(advanceColumn(col, lead) - col) + rest.slice(lead.length);
    }
  }
  return { text: rest, column: col };
}

/**
 * The lines of a directive without the container prefix of its opening line. The opening line is
 * read from the left as quote markers (`>` with its optional space or tab) and list item markers
 * (`-`, `*`, `+` or digits with `.` or `)`, then spaces or tabs). The opening line loses its
 * markers; each following line loses, level by level, one quote marker or the leading spaces and
 * tabs up to the item's content column, counted from the start of the original line with tabs at
 * multiples of 4 columns. A line without a level's prefix, such as a blank line or a lazy
 * continuation, loses only what it has. Lines whose opener has no container are returned unchanged.
 */
// @implements_req SwRS-MDOKFSTUDIO-EDIT-043
function stripContainerPrefix(lines: string[]): string[] {
  const levels: ContainerLevel[] = [];
  let rest = lines[0];
  let column = 0;
  for (;;) {
    const quote = QUOTE_MARKER.exec(rest);
    if (quote) {
      levels.push({ kind: "quote" });
      column = advanceColumn(column, quote[0]);
      rest = rest.slice(quote[0].length);
      continue;
    }
    const item = LIST_MARKER.exec(rest);
    if (!item) break;
    column = advanceColumn(column, item[0]);
    levels.push({ kind: "list", contentColumn: column });
    rest = rest.slice(item[0].length);
  }
  if (levels.length === 0) return lines;
  return lines.map((line, index) => {
    let text = line;
    let col = 0;
    for (const level of levels) {
      if (level.kind === "quote") {
        const match = QUOTE_MARKER.exec(text);
        if (match) {
          col = advanceColumn(col, match[0]);
          text = text.slice(match[0].length);
        }
      } else if (index === 0) {
        const match = LIST_MARKER.exec(text);
        if (match) {
          col = advanceColumn(col, match[0]);
          text = text.slice(match[0].length);
        }
      } else {
        ({ text, column: col } = stripToColumn(text, col, level.contentColumn));
      }
    }
    return text;
  });
}

/** Leading `:name: value` lines of a directive body; the lines are blanked so line numbers hold. */
function splitOptions(lines: readonly string[]): {
  options: Map<string, string>;
  /** The index in `lines` of each option, to map an option text to its own source line. */
  indexes: Map<string, number>;
  body: string[];
} {
  const options = new Map<string, string>();
  const indexes = new Map<string, number>();
  const body = [...lines];
  for (let index = 0; index < body.length; index += 1) {
    const match = OPTION_LINE.exec(body[index]);
    if (!match) break;
    options.set(match[1], match[2].trim());
    indexes.set(match[1], index);
    body[index] = "";
  }
  return { options, indexes, body };
}

interface CardSection {
  kind: "header" | "body" | "footer";
  start: number;
  lines: string[];
}

/** Splits a card body at its top-level `^^^` (header end) and `+++` (footer start) lines. */
function splitCardSections(lines: readonly string[]): CardSection[] {
  const stack: Array<{ char: string; length: number }> = [];
  const cuts: Array<{ index: number; marker: "^^^" | "+++" }> = [];
  lines.forEach((line, index) => {
    const fence = FENCE_LINE.exec(line);
    if (fence) {
      const char = fence[1][0];
      const open = stack[stack.length - 1];
      if (open && open.char === char && fence[1].length >= open.length && fence[2].trim() === "") {
        stack.pop();
      } else if (char !== ":" || /^\s*\{/u.test(fence[2]) || !open) {
        stack.push({ char, length: fence[1].length });
      }
      return;
    }
    if (stack.length > 0) return;
    if (/^\^\^\^\s*$/u.test(line)) cuts.push({ index, marker: "^^^" });
    else if (/^\+\+\+\s*$/u.test(line)) cuts.push({ index, marker: "+++" });
  });
  const headerCut = cuts.find((cut) => cut.marker === "^^^");
  const footerCut = cuts.find((cut) => cut.marker === "+++" && (!headerCut || cut.index > headerCut.index));
  const sections: CardSection[] = [];
  let cursor = 0;
  if (headerCut) {
    sections.push({ kind: "header", start: 0, lines: lines.slice(0, headerCut.index) });
    cursor = headerCut.index + 1;
  }
  const bodyEnd = footerCut ? footerCut.index : lines.length;
  sections.push({ kind: "body", start: cursor, lines: lines.slice(cursor, bodyEnd) });
  if (footerCut) {
    sections.push({ kind: "footer", start: footerCut.index + 1, lines: lines.slice(footerCut.index + 1) });
  }
  return sections;
}

function offsetLines(node: GridNode, offset: number): void {
  if (node.position?.start?.line !== undefined) node.position.start.line += offset;
  if (node.position?.end?.line !== undefined) node.position.end.line += offset;
  for (const child of node.children ?? []) offsetLines(child, offset);
}

/** Parses a body whose first line is source line `firstLine`, expanding nested grids inside it. */
function parseBody(lines: readonly string[], firstLine: number, parse: GridParse, depth: number): GridNode[] {
  if (lines.every((line) => line.trim() === "")) return [];
  const parsed = parse(lines.join("\n"));
  offsetLines(parsed, firstLine - 1);
  expandGrids(parsed, parse, { lines: [...lines], firstLine }, depth + 1);
  return parsed.children ?? [];
}

// @implements_req SwRS-MDOKFSTUDIO-MYST-013
/** The per-breakpoint column counts of a `{grid}` argument; missing breakpoints inherit. */
export function gridColumns(args: string | undefined): string[] {
  const given = (args ?? "").trim().split(/\s+/u).filter(Boolean).slice(0, GRID_BREAKPOINTS.length);
  const valid = given.map((value) => {
    if (value === "auto") return "auto";
    const count = Number.parseInt(value, 10);
    return /^\d+$/u.test(value) && count >= 1 && count <= GRID_MAX_COLUMNS ? String(count) : "1";
  });
  const columns: string[] = [];
  for (let index = 0; index < GRID_BREAKPOINTS.length; index += 1) {
    columns.push(valid[index] ?? columns[index - 1] ?? valid[0] ?? "1");
  }
  return columns;
}

function cardLinkTarget(options: Map<string, string>): string | undefined {
  const link = options.get("link");
  if (!link) return undefined;
  const type = options.get("link-type") ?? "url";
  if (type === "ref") return `#${link}`;
  if (type === "doc") return /\.[A-Za-z0-9]+$/u.test(link) ? link : `${link}.md`;
  return link;
}

function plainText(nodes: readonly GridNode[]): string {
  return nodes.map((node) => node.value ?? plainText(node.children ?? [])).join("");
}

/** Class names a document may add to a card: plain names, none of the preview's own prefixes. */
const RESERVED_CLASS_PREFIX = /^(?:okf|sphinx|myst|vscode|studio)-/iu;
const SAFE_CLASS_NAME = /^[A-Za-z_][\w-]{0,63}$/u;

function userClasses(value: string | undefined): string[] {
  return (value ?? "").split(/\s+/u)
    .filter((name) => SAFE_CLASS_NAME.test(name) && !RESERVED_CLASS_PREFIX.test(name))
    .slice(0, 8);
}

/** Drops the positions of a snippet parsed on its own: they are relative to the snippet, not the page. */
function stripPositions(node: GridNode): GridNode {
  delete node.position;
  node.children?.forEach(stripPositions);
  return node;
}

const PLAIN_INLINE_TEXT = /^[^`*_~\\<&$[\]{}!"'.-]+$/u;

/**
 * A one-line text (card title, `:header:` option) as inline content only. A block construct such as
 * "2. Status projection" would become a list that loses its number, so only a paragraph is taken and
 * anything else stays literal text. Positions are dropped: the caller maps the whole text to its line.
 */
function inlineContent(text: string, parse: GridParse): GridNode[] {
  if (PLAIN_INLINE_TEXT.test(text)) return [{ type: "text", value: text }];
  const first = parse(THREAD_MARKER_LEAD.test(text) ? `${LEAD_LETTER}${text}` : text).children?.[0];
  if (first?.type !== "paragraph" || !first.children) return [{ type: "text", value: text }];
  const children = first.children.map(stripPositions);
  // A comment marker opening the title would make an HTML block: the title was read after a letter, dropped here.
  if (THREAD_MARKER_LEAD.test(text) && children[0]?.type === "text" && children[0].value?.startsWith(LEAD_LETTER)) {
    const rest = children[0].value.slice(LEAD_LETTER.length);
    return rest ? [{ ...children[0], value: rest }, ...children.slice(1)] : children.slice(1);
  }
  return children;
}

/** A title that opens with a comment marker, which would make an HTML block of its line. */
const THREAD_MARKER_LEAD = /^<!-- COMMENT:/u;
const THREAD_MARKER = /<!-- COMMENT:/u;
const LEAD_LETTER = "x";

// @implements_req SwRS-MDOKFSTUDIO-EDIT-043
/**
 * The properties that map a click on a one-line card part (the title, a `:header:` or `:footer:`
 * option) to its own source line, the editor's range. `data-single-line` tells the editor the line
 * must stay one line: a blank line after it would end the card's options.
 */
function lineProperties(line: number | undefined): Record<string, number | string> {
  return line === undefined ? {} : { "data-line": line, "data-end-line": line, "data-single-line": "true" };
}

/**
 * An option text as inline content in a plain `div` mapped to the option's own source line (the
 * `:header:` line), so a click opens the editor on that line and not on a paragraph it is not in.
 */
function optionLine(text: string, parse: GridParse, line: number | undefined): GridNode {
  const option: GridNode = { type: "mystGridCardOption", children: inlineContent(text, parse) };
  setHast(option, "div", { class: "myst-grid-card-option", ...lineProperties(line) });
  return option;
}

// @implements_req SwRS-MDOKFSTUDIO-MYST-024
// @implements_req SwRS-MDOKFSTUDIO-EDIT-043
function buildCard(node: GridNode, source: GridSource, parse: GridParse, depth: number, standalone = false): void {
  const raw = directiveBody(node, source);
  const { options, indexes, body } = splitOptions(raw.lines);
  const parts: GridNode[] = [];
  const addPart = (kind: string, children: GridNode[], properties: Record<string, unknown> = {}): void => {
    const part: GridNode = { type: "mystGridCardPart", children };
    setHast(part, "div", { class: `myst-grid-card-${kind}`, ...properties });
    parts.push(part);
  };

  const title = (node.args ?? "").trim();
  const target = cardLinkTarget(options);
  const alt = options.get("link-alt");
  const titleChildren = title ? inlineContent(title, parse) : [];
  if (title || target) {
    const inner: GridNode[] = target
      ? [{
        type: "mystGridCardLink",
        // A link cannot contain a link: the title is flattened to text inside the card link.
        children: [{ type: "text", value: plainText(titleChildren) || target }],
        data: {
          hName: "a",
          hProperties: { class: "myst-grid-card-link", href: target, ...(alt ? { title: alt } : {}) },
        },
      }]
      : titleChildren;
    // The title is one line, the directive line: a click opens the editor on it, linked or not. In
    // edit mode a plain click on a linked title edits it too; Cmd/Ctrl+click follows (CR 217).
    addPart("title", inner, lineProperties(node.position?.start?.line));
  }

  // The `:header:` and `:footer:` options come before the blocks the `^^^` and `+++` separators cut.
  const optionHeader = standalone ? options.get("header") : undefined;
  const optionFooter = standalone ? options.get("footer") : undefined;
  const optionSourceLine = (name: string): number | undefined => {
    const index = indexes.get(name);
    return index === undefined ? undefined : raw.firstLine + index;
  };
  const extra: Record<string, GridNode[]> = {
    header: optionHeader ? [optionLine(optionHeader, parse, optionSourceLine("header"))] : [],
    footer: optionFooter ? [optionLine(optionFooter, parse, optionSourceLine("footer"))] : [],
  };
  for (const section of splitCardSections(body)) {
    const children = parseBody(section.lines, raw.firstLine + section.start, parse, depth);
    if (section.kind === "body") {
      if (children.length > 0 || parts.length === 0) addPart("body", children);
    } else {
      extra[section.kind].push(...children);
    }
  }
  for (const kind of ["header", "footer"] as const) {
    if (extra[kind].length > 0) addPart(kind, extra[kind]);
  }
  // A standalone card leads with its header, like MyST; the title leads a grid card.
  const order = standalone ? ["header", "title", "body", "footer"] : ["title", "header", "body", "footer"];
  const rank = (part: GridNode): number => order.findIndex((kind) =>
    (part.data?.hProperties as { class?: string } | undefined)?.class === `myst-grid-card-${kind}`);
  parts.sort((a, b) => rank(a) - rank(b));

  node.type = "mystGridCard";
  node.children = parts;
  const classes = [standalone ? "myst-card" : "myst-grid-item", "myst-grid-card", ...userClasses(options.get("class-card"))];
  setHast(node, "div", { class: classes.join(" "), ...sourceProperties(node) });
}

function buildItem(node: GridNode, source: GridSource, parse: GridParse, depth: number): void {
  const raw = directiveBody(node, source);
  const { body } = splitOptions(raw.lines);
  node.type = "mystGridItem";
  node.children = parseBody(body, raw.firstLine, parse, depth);
  setHast(node, "div", { class: "myst-grid-item", ...sourceProperties(node) });
}

function buildGrid(node: GridNode, source: GridSource, parse: GridParse, depth: number): void {
  const raw = directiveBody(node, source);
  const { body } = splitOptions(raw.lines);
  const bodySource = { lines: body, firstLine: raw.firstLine };
  const content = parseBody(body, raw.firstLine, parse, depth);
  for (const child of content) {
    if (child.type !== "mystDirective") continue;
    const name = child.name?.toLowerCase();
    if (name === "grid-item-card") buildCard(child, bodySource, parse, depth);
    else if (name === "grid-item") buildItem(child, bodySource, parse, depth);
  }
  const columns = gridColumns(node.args);
  const row: GridNode = { type: "mystGridRow", children: content };
  setHast(row, "div", {
    class: ["myst-grid-row", ...GRID_BREAKPOINTS.map((bp, index) => `myst-grid-${bp}-${columns[index]}`)].join(" "),
  });
  node.type = "mystGrid";
  node.children = [row];
  setHast(node, "div", { class: "myst-grid", ...sourceProperties(node) });
}

/** A tab set keeps its tabs in `data-myst-tab-group`; the group of sets that follow each other. */
const DEFAULT_TAB_GROUP = "tab";

function tabLabel(node: GridNode, parse: GridParse, index: number): string {
  const title = (node.args ?? "").trim();
  if (!title) return `Tab ${index + 1}`;
  if (PLAIN_INLINE_TEXT.test(title)) return title;
  return plainText(parse(title).children?.[0]?.children ?? [{ type: "text", value: title }]).trim() || title;
}

// @implements_req SwRS-MDOKFSTUDIO-MYST-022
// @implements_req SwRS-MDOKFSTUDIO-WORK-033
/**
 * Drops the source line attributes under a tab item (and writes their marker lines), so that only the item itself is a mapped block
 * (a table, code block, grid, card or nested tab set in the item is no block of its own). The node
 * positions stay, for the stages that read them. A comment or thread keeps its own lines, as the
 * review actions (reply, delete) and the comment anchors need them.
 */
function unmapPlainBlocks(nodes: readonly GridNode[]): void {
  for (const node of nodes) {
    // @implements_req SwRS-MDOKFSTUDIO-REVIEW-024
    // @implements_req SwRS-MDOKFSTUDIO-REVIEW-029
    if (node.type === "html" && isCommentHtml(node.value)) continue;
    const properties = node.data?.hProperties as Record<string, unknown> | undefined;
    if (properties) {
      delete properties["data-line"];
      delete properties["data-end-line"];
      delete properties["data-single-line"];
      // The line marker still needs the lines (whole-file positions, offset by parseBody).
      Object.assign(properties, markerProperties(node));
    }
    node.data = { ...(node.data ?? {}), noSourceLine: true };
    unmapPlainBlocks(node.children ?? []);
  }
}

// @implements_req SwRS-MDOKFSTUDIO-MYST-022
function buildTabSet(node: GridNode, source: GridSource, parse: GridParse, depth: number): void {
  const raw = directiveBody(node, source);
  const { options, body } = splitOptions(raw.lines);
  const bodySource = { lines: body, firstLine: raw.firstLine };
  const content = parseBody(body, raw.firstLine, parse, depth);
  const setLine = lineOf(node);
  const items = content.filter((child) => child.type === "mystDirective" && child.name?.toLowerCase() === "tab-item");
  const raws = items.map((item) => {
    const itemRaw = directiveBody(item, bodySource);
    return { firstLine: itemRaw.firstLine, ...splitOptions(itemRaw.lines) };
  });
  // The first `:selected:` item shows; without one, the first item.
  const selected = Math.max(0, raws.findIndex((entry) => entry.options.has("selected")));

  const buttons: GridNode[] = [];
  items.forEach((item, index) => {
    const itemOptions = raws[index];
    const tabId = `myst-tab-${setLine}-${index}`;
    const panelId = `myst-tabpanel-${setLine}-${index}`;
    const sync = itemOptions.options.get("sync");
    const title = (item.args ?? "").trim();
    // A comment marker in the title stays an element of the button (hidden), the rest of it its plain label.
    const label: GridNode[] = THREAD_MARKER.test(title) ? inlineContent(title, parse) : [{ type: "text", value: tabLabel(item, parse, index) }];
    const button: GridNode = { type: "mystTab", children: label };
    setHast(button, "button", {
      class: "myst-tab",
      type: "button",
      role: "tab",
      id: tabId,
      "aria-controls": panelId,
      "aria-selected": index === selected ? "true" : "false",
      tabindex: index === selected ? "0" : "-1",
      ...(sync ? { "data-myst-tab-sync": sync } : {}),
    });
    buttons.push(button);

    item.type = "mystTabPanel";
    item.children = parseBody(itemOptions.body, itemOptions.firstLine, parse, depth);
    // A tab item is one block: a click in its panel edits the whole item, not the paragraph inside.
    unmapPlainBlocks(item.children);
    setHast(item, "div", {
      class: "myst-tab-panel",
      role: "tabpanel",
      id: panelId,
      "aria-labelledby": tabId,
      ...(index === selected ? {} : { hidden: true }),
      ...sourceProperties(item),
    });
  });

  const list: GridNode = { type: "mystTabList", children: buttons };
  setHast(list, "div", { class: "myst-tab-list", role: "tablist" });
  node.type = "mystTabSet";
  node.children = [list, ...content];
  const group = (options.get("sync-group") ?? "").trim() || DEFAULT_TAB_GROUP;
  const classes = ["myst-tab-set", ...userClasses(options.get("class"))];
  setHast(node, "div", {
    class: classes.join(" "),
    "data-myst-tab-group": group,
    ...sourceProperties(node),
  });
}

/** Rewrites every `{grid}`, `{card}` and `{tab-set}` directive under `node` (recursively, nested ones included). */
export function expandGrids(node: GridNode, parse: GridParse, source: GridSource, depth = 0): void {
  for (const child of node.children ?? []) {
    const name = child.type === "mystDirective" && depth < MAX_GRID_DEPTH ? child.name?.toLowerCase() : undefined;
    if (name === "grid") {
      buildGrid(child, source, parse, depth);
    } else if (name === "card") {
      buildCard(child, source, parse, depth, true);
    } else if (name === "tab-set") {
      buildTabSet(child, source, parse, depth);
    } else {
      expandGrids(child, parse, source, depth);
    }
  }
}

/* ---- toctree ---- */

export interface ToctreeContext {
  sourcePath: string;
  /** Reads a target document, as an include does; undefined when it is missing or unreadable. */
  read: (request: string) => MaybePromise<{ path: string; source: string } | undefined>;
  /** Relative requests of the documents matching a glob pattern; undefined: globs are unsupported. */
  list?: (pattern: string) => MaybePromise<string[]>;
  dependencies: Set<string>;
}

const MAX_TOCTREE_ENTRIES = 500;
const DOCUMENT_EXTENSIONS = /\.(?:md|markdown|myst|rst)$/iu;
const EXPLICIT_TITLE = /^(.+?)\s*<([^<>]+)>$/u;
const EXTERNAL_URL = /^[a-z][a-z0-9+.-]*:\/\//iu;

function cleanHeading(raw: string): string {
  return raw
    .replace(/\s+\{#[^}]*\}\s*$/u, "")
    .replace(/\[([^\]]*)\]\([^)]*\)/gu, "$1")
    .replace(/`([^`]*)`/gu, "$1")
    .replace(/[*_~]/gu, "")
    .trim();
}

// The first heading depends only on the text of the document. A target that did not change
// between two renders is served from here. Bounded: 500 documents and about 2 M characters.
const headingCache = new BoundedCache<string | null>(500, 2_000_000, (key, heading) => key.length + (heading?.length ?? 0));

/** Empties the first-heading cache (the tests count scans). */
export function clearHeadingCache(): void {
  headingCache.clear();
}

/** The text of the first level-1 heading (ATX or setext) outside code fences, else undefined. */
export function firstHeading(source: string): string | undefined {
  const cached = headingCache.get(source);
  if (cached !== undefined) return cached ?? undefined;
  const heading = scanFirstHeading(source);
  headingCache.set(source, heading ?? null);
  return heading;
}

function scanFirstHeading(source: string): string | undefined {
  const lines = source.replace(/\r\n?/gu, "\n").split("\n");
  let fence: string | undefined;
  for (let index = frontmatterRange(lines); index < lines.length; index += 1) {
    const line = stripThreadMarkers(lines[index]);
    // Colon fences (MyST directives) hide their content too, like code fences.
    const wasInFence = fence !== undefined;
    fence = advanceFence(line, fence, true);
    if (wasInFence || fence !== undefined) continue;
    const atx = /^ {0,3}#[ \t]+(.*?)(?:[ \t]+#+)?[ \t]*$/u.exec(line);
    if (atx) {
      const heading = cleanHeading(atx[1]);
      if (heading) return heading;
      continue;
    }
    if (line.trim() !== "" && /^ {0,3}=+[ \t]*$/u.test(lines[index + 1] ?? "")) {
      const heading = cleanHeading(line);
      if (heading) return heading;
    }
  }
  return undefined;
}

function baseName(request: string): string {
  const name = request.split("/").pop() ?? request;
  return name.replace(DOCUMENT_EXTENSIONS, "");
}

function candidatesFor(name: string): string[] {
  return DOCUMENT_EXTENSIONS.test(name) ? [name] : [`${name}.md`, `${name}.myst`, `${name}.markdown`, name];
}

function link(href: string, label: string, extra = ""): unknown {
  return element("a", `myst-toctree-link${extra}`, [text(label)], { href });
}

// @implements_req SwRS-MDOKFSTUDIO-MYST-014
async function toctreeEntry(name: string, title: string | undefined, context: ToctreeContext): Promise<unknown> {
  if (EXTERNAL_URL.test(name)) {
    return element("li", "myst-toctree-entry", [link(name, title ?? name, " myst-toctree-external")]);
  }
  for (const candidate of candidatesFor(name)) {
    const target = await context.read(candidate);
    if (!target) continue;
    context.dependencies.add(target.path);
    const label = title ?? firstHeading(target.source) ?? baseName(candidate);
    return element("li", "myst-toctree-entry", [link(encodeURI(candidate), label)]);
  }
  return element("li", "myst-toctree-entry", [
    element("span", "myst-toctree-missing", [text(title ?? name)], { title: `Document not found: ${name}` }),
  ]);
}

async function toctreeEntries(node: GridNode, context: ToctreeContext): Promise<unknown[]> {
  const glob = node.options?.glob === true || node.options?.glob === "";
  const names = (node.value ?? "").split(/\r?\n/u).map((line) => line.trim()).filter((line) => line && !line.startsWith(":"));
  const entries: unknown[] = [];
  for (const raw of names) {
    if (entries.length >= MAX_TOCTREE_ENTRIES) break;
    const explicit = EXPLICIT_TITLE.exec(raw);
    const name = explicit ? explicit[2].trim() : raw;
    const title = explicit ? explicit[1].trim() : undefined;
    if (glob && /[*?[]/u.test(name) && !EXTERNAL_URL.test(name)) {
      const matches = [...new Set((await context.list?.(name)) ?? [])].sort();
      if (matches.length === 0) {
        entries.push(await toctreeEntry(name, title, { ...context, read: () => undefined }));
      }
      for (const match of matches.slice(0, MAX_TOCTREE_ENTRIES - entries.length)) {
        entries.push(await toctreeEntry(match, undefined, context));
      }
      continue;
    }
    entries.push(await toctreeEntry(name, title, context));
  }
  return node.options?.reversed === true ? entries.reverse() : entries;
}

/** Rewrites every `{toctree}` directive under `node` into a list of links to its documents. */
export async function expandToctrees(node: GridNode, context: ToctreeContext): Promise<void> {
  // A target listed by several toctrees (or twice) is read once per render.
  const reads = new Map<string, ReturnType<ToctreeContext["read"]>>();
  const read = context.read;
  await expandToctreesOnce(node, {
    ...context,
    read: (request) => {
      if (!reads.has(request)) reads.set(request, Promise.resolve(read(request)));
      return reads.get(request);
    },
  });
}

async function expandToctreesOnce(node: GridNode, context: ToctreeContext): Promise<void> {
  for (const child of node.children ?? []) {
    if (child.type === "mystDirective" && child.name?.toLowerCase() === "toctree") {
      const hidden = child.options?.hidden === true || child.options?.hidden === "";
      const caption = typeof child.options?.caption === "string" ? child.options.caption.trim() : "";
      const hChildren: unknown[] = [];
      if (!hidden) {
        if (caption) {
          hChildren.push(element("p", "myst-toctree-caption", [text(caption)], { role: "heading", ariaLevel: "2" }));
        }
        hChildren.push(element("ul", "myst-toctree-list", await toctreeEntries(child, context)));
      }
      child.type = "mystToctree";
      child.children = [];
      setHast(child, "div", {
        class: hidden ? "myst-toctree myst-toctree-hidden" : "myst-toctree",
        ...sourceProperties(child),
      });
      child.data = { ...child.data, hChildren };
    } else {
      await expandToctreesOnce(child, context);
    }
  }
}

// @implements_req SwRS-MDOKFSTUDIO-EDIT-041
/**
 * The stylesheet rules that choose the column count of each `{grid}` breakpoint. The tracks read
 * `--myst-grid-track-min` (0 by default; `auto` while a card of the row is edited) so the card
 * being edited keeps its minimum width and pushes the others aside.
 */
export function gridColumnCss(): string {
  const track = (columns: string): string =>
    columns === "auto"
      ? "repeat(auto-fit, minmax(14em, 1fr))"
      : `repeat(${columns}, minmax(var(--myst-grid-track-min, 0px), 1fr))`;
  const counts = [...Array.from({ length: GRID_MAX_COLUMNS }, (_, index) => String(index + 1)), "auto"];
  return GRID_BREAKPOINTS.map((bp) => {
    const rules = counts.map((count) =>
      `  #sphinx-myst-preview-content .myst-grid-row.myst-grid-${bp}-${count} {\n    grid-template-columns: ${track(count)};\n  }`)
      .join("\n");
    const width = GRID_BREAKPOINT_WIDTHS[bp];
    return width === 0
      ? rules.replace(/^ {2}/gmu, "")
      : `@container (min-width: ${width}px) {\n${rules}\n}`;
  }).join("\n");
}
