/**
 * Tables of the MyST renderer: raw HTML tables rebuilt from an allow-list of tags and attributes,
 * and the alignment, header rows and column widths of directive tables, applied to the HTML the
 * writer emits.
 */

import { parseFragment, serialize } from "parse5";

import { sanitizeTableStyle } from "../security/html-sanitizer";
import { neutraliseDisallowedHtml } from "./disallowedHtml";
import {
  containsRawTable,
  markerLineProperties,
  mergeProperties,
  type MystNode,
  normalizeTableAlignment,
  type RawHtmlNode,
  setHast,
  sourcePositionProperties,
} from "./mystNode";

const SAFE_HTML_TABLE_TAGS = new Set([
  "b", "br", "caption", "code", "col", "colgroup", "div", "em", "i", "li", "ol", "p",
  "span", "strong", "sub", "sup", "table", "tbody", "td", "tfoot", "th", "thead", "tr", "ul",
]);
// `iframe`, `script` and `style` are among the nine tags shown as text (see disallowedHtml.ts): they never
// reach this list, because the value is neutralised before it is parsed.
const BLOCKED_HTML_TABLE_TAGS = new Set([
  "embed", "form", "iframe", "object", "script", "style", "svg",
]);

/**
 * The alignment and layout a table directive asks for, matched to its table in the written HTML.
 */
export interface TableAlignmentSpec {
  table?: string;
  columns: Array<string | undefined>;
  sourceLine?: number;
  sourceEndLine?: number;
  /** `{list-table}`: the `:widths:` as percentages, one per column. */
  widths?: number[];
  /** `{list-table}`: the number of leading header rows (`:header-rows:`). */
  headerRows?: number;
  /** `{list-table}`: the cell paragraphs carry no source line, so a click edits the whole table. */
  listTable?: boolean;
  /** A table of a raw HTML block: it exists only in the written HTML, not in the syntax tree. */
  raw?: boolean;
  /** A pipe table: the source line of each row (`data-okf-marker-line`), the header row first. */
  rowLines?: number[];
  /** A pipe table inside a container (quote, alert, directive body, list item): its own marker lines. */
  markerLine?: number;
  markerEndLine?: number;
}

function countRawTables(node: RawHtmlNode): number {
  let count = 0;
  const stack: RawHtmlNode[] = [node];
  for (let current = stack.pop(); current !== undefined; current = stack.pop()) {
    count += Number(current.tagName?.toLowerCase() === "table");
    stack.push(...(current.childNodes ?? []));
  }
  return count;
}

// @implements_req SwRS-MDOKFSTUDIO-GFM-017
function rawHtmlChildren(node: RawHtmlNode): unknown[] {
  if (node.nodeName === "#text") {
    return [{ type: "text", value: node.value ?? "" }];
  }
  if (node.nodeName === "#comment") {
    return [];
  }

  const tagName = node.tagName?.toLowerCase();
  if (!tagName) {
    return (node.childNodes ?? []).flatMap(rawHtmlChildren);
  }
  if (BLOCKED_HTML_TABLE_TAGS.has(tagName)) {
    return [];
  }

  const children = (node.childNodes ?? []).flatMap(rawHtmlChildren);
  if (!SAFE_HTML_TABLE_TAGS.has(tagName)) {
    return children;
  }

  const properties: Record<string, unknown> = {};
  for (const attribute of node.attrs ?? []) {
    const name = attribute.name.toLowerCase();
    const value = attribute.value.trim();
    if ((name === "rowspan" || name === "colspan") && /^[1-9]\d{0,2}$/u.test(value)) {
      properties[name === "rowspan" ? "rowSpan" : "colSpan"] = Number(value);
    } else if (name === "align" && normalizeTableAlignment(value)) {
      properties.align = value.toLowerCase();
    } else if (name === "scope" && /^(?:row|col|rowgroup|colgroup)$/u.test(value)) {
      properties.scope = value;
    } else if (name === "class") {
      const classNames = value.split(/\s+/u).filter((className) => /^[-_a-zA-Z][-_a-zA-Z0-9]*$/u.test(className));
      if (classNames.length > 0) {
        properties.className = classNames;
      }
    } else if (name === "title") {
      properties.title = attribute.value;
    } else if (name === "style" && tagName === "span") {
      // A colour span is validated by the sanitizer, with the same grammar as outside a table.
      properties.style = attribute.value;
    } else if (name === "style") {
      const safeStyle = sanitizeTableStyle(tagName, attribute.value);
      if (safeStyle) {
        properties["data-myst-table-style"] = safeStyle;
      }
    }
  }

  return [{ type: "element", tagName, properties, children }];
}

/** Rebuilds a raw HTML block that holds a table from the allowed tags and attributes only. */
export function normalizeRawHtmlTable(node: MystNode, line?: number): void {
  const value = node.value ?? "";
  // No `<table` in any case, no table element: skip the parse of a deep raw block.
  // parse5 makes a table element only from a literal `<table` start tag, so this never skips a table.
  if (!/<table/iu.test(value)) {
    return;
  }
  // The nine disallowed tags become text before the parse: parse5 reads some of them (`textarea`,
  // `title`, `xmp`, `plaintext`) in a special way that would swallow the rest of the table.
  const shown = neutraliseDisallowedHtml(value);
  const fragment = parseFragment(shown) as unknown as RawHtmlNode;
  if (!containsRawTable(fragment)) {
    return;
  }
  node.value = shown;
  setHast(node, "div", {
    class: "myst-raw-html-table",
    ...sourcePositionProperties(node, line),
  }, rawHtmlChildren(fragment));
  node.type = "rawHtmlTableBlock";
}

// @implements_req SwRS-MDOKFSTUDIO-WORK-043
/**
 * The marker lines of a pipe table: its rows' lines, and its own pair when it sits
 * in a container. None for a `{list-table}` and a table of a captioned `{table}` directive (the top
 * of the block stays the marker's place there).
 */
function markerSpec(node: MystNode, nested: boolean, captioned: boolean): Partial<TableAlignmentSpec> {
  if (node.data?.listTable === true || captioned) return {};
  const rowLines = (node.children ?? []).map((row) => row.position?.start?.line);
  const own = nested ? markerLineProperties(node) : {};
  return {
    ...(rowLines.length > 0 && rowLines.every((line): line is number => line !== undefined) ? { rowLines } : {}),
    ...(typeof own["data-okf-marker-line"] === "number" ? { markerLine: own["data-okf-marker-line"] } : {}),
    ...(typeof own["data-okf-marker-end-line"] === "number" ? { markerEndLine: own["data-okf-marker-end-line"] } : {}),
  };
}

function tableAlignmentSpec(node: MystNode, nested = false, captioned = false): TableAlignmentSpec {
  const headerCells = node.children?.[0]?.children ?? [];
  return {
    table: normalizeTableAlignment(node.align),
    columns: headerCells.map((cell) => normalizeTableAlignment(cell.align)),
    // A table under a tab item is edited with the item: no source line, so no row or column handles.
    ...(node.position?.start?.line === undefined || node.data?.noSourceLine === true
      ? {}
      : { sourceLine: node.position.start.line }),
    ...(node.position?.end?.line === undefined || node.data?.noSourceLine === true
      ? {}
      : { sourceEndLine: node.position.end.line }),
    ...(node.data?.listTable === true
      ? { listTable: true, widths: node.data.widths as number[] | undefined }
      : {}),
    ...(typeof node.data?.headerRows === "number" ? { headerRows: node.data.headerRows } : {}),
    ...markerSpec(node, nested, captioned),
  };
}

/** Records, in document order, the alignment spec of every table (undefined for a plain one). */
export function collectTableAlignments(
  node: MystNode,
  output: Array<TableAlignmentSpec | undefined>,
  nested = false,
  captioned = false,
): void {
  if (node.type === "rawHtmlTableBlock") {
    const fragment = parseFragment(node.value ?? "") as unknown as RawHtmlNode;
    const tableAlignment = normalizeTableAlignment(node.data?.mystTableAlignment);
    output.push(...Array.from(
      { length: countRawTables(fragment) },
      () => tableAlignment ? { table: tableAlignment, columns: [], raw: true } : undefined,
    ));
    return;
  }
  if (node.type === "table") {
    output.push(tableAlignmentSpec(node, nested, captioned));
  }
  const inCaption = captioned || (node.type === "container" && node.kind === "table");
  for (const child of node.children ?? []) {
    collectTableAlignments(child, output, nested || node.type !== "root", inCaption);
  }
}

function setHtmlAttribute(node: RawHtmlNode, name: string, value: string): void {
  const existing = node.attrs?.find((attribute) => attribute.name === name);
  if (existing) {
    existing.value = value;
    return;
  }
  node.attrs ??= [];
  node.attrs.push({ name, value });
}

// @implements_req SwRS-MDOKFSTUDIO-MYST-015
/** Removes the source lines of everything inside a list-table: a click anywhere edits the table. */
function stripSourceLines(table: RawHtmlNode): void {
  for (const child of table.childNodes ?? []) {
    if (child.attrs) {
      child.attrs = child.attrs.filter((attribute) =>
        attribute.name !== "data-line" && attribute.name !== "data-end-line");
    }
    stripSourceLines(child);
  }
}

const HTML_NAMESPACE = "http://www.w3.org/1999/xhtml";

function rawElement(tagName: string, children: RawHtmlNode[]): RawHtmlNode {
  return { nodeName: tagName, tagName, namespaceURI: HTML_NAMESPACE, attrs: [], childNodes: children };
}

/**
 * The MyST HTML writer makes the first row the header, whatever `:header-rows:` says. This lays the
 * rows out again: the first `headerRows` rows in `<thead>` with `<th>` cells, the others in
 * `<tbody>` with `<td>` cells.
 */
function setHeaderRows(table: RawHtmlNode, headerRows: number): void {
  const rows: RawHtmlNode[] = [];
  for (const section of table.childNodes ?? []) {
    if (section.tagName === "tr") rows.push(section);
    for (const row of section.childNodes ?? []) {
      if (row.tagName === "tr") rows.push(row);
    }
  }
  if (rows.length === 0) return;
  rows.forEach((row, index) => {
    const tag = index < headerRows ? "th" : "td";
    for (const cell of row.childNodes ?? []) {
      if (cell.tagName === "th" || cell.tagName === "td") {
        cell.tagName = tag;
        cell.nodeName = tag;
      }
    }
  });
  const sections: RawHtmlNode[] = [];
  if (headerRows > 0) sections.push(rawElement("thead", rows.slice(0, headerRows)));
  if (rows.length > headerRows) sections.push(rawElement("tbody", rows.slice(headerRows)));
  table.childNodes = sections;
}

/** `:widths:` as a `<colgroup>`; the sanitizer turns each width into a stylesheet rule. */
function addColumnWidths(table: RawHtmlNode, widths: number[] | undefined): void {
  if (!widths || widths.length === 0) return;
  const firstRow = findRawRow(table);
  const columns = (firstRow?.childNodes ?? []).filter((child) =>
    ["th", "td"].includes(child.tagName?.toLowerCase() ?? "")).length;
  if (columns !== widths.length) return;
  const cols = widths.map((width): RawHtmlNode => ({
    nodeName: "col",
    tagName: "col",
    namespaceURI: HTML_NAMESPACE,
    attrs: [{ name: "data-myst-table-style", value: `width: ${width}%` }],
    childNodes: [],
  }));
  const colgroup: RawHtmlNode = {
    nodeName: "colgroup",
    tagName: "colgroup",
    namespaceURI: HTML_NAMESPACE,
    attrs: [],
    childNodes: cols,
  };
  table.childNodes = [colgroup, ...(table.childNodes ?? [])];
}

function findRawRow(node: RawHtmlNode): RawHtmlNode | undefined {
  for (const child of node.childNodes ?? []) {
    if (child.tagName?.toLowerCase() === "tr") return child;
    const nested = child.tagName?.toLowerCase() === "table" ? undefined : findRawRow(child);
    if (nested) return nested;
  }
  return undefined;
}

/**
 * True when the specs need the written HTML: a list-table is laid out again after the writer, a
 * raw HTML table exists only in the HTML, and the writer ignores the alignment of a table's
 * cells. Pipe tables without aligned columns are handled in the syntax tree.
 */
export function needsHtmlTablePass(alignments: ReadonlyArray<TableAlignmentSpec | undefined>): boolean {
  return alignments.some((alignment) =>
    alignment?.listTable === true || alignment?.headerRows !== undefined || alignment?.raw === true
    || alignment?.columns.some(Boolean) === true);
}

/**
 * Sets the alignment and the source lines of the pipe tables on the syntax tree, so the writer
 * emits them and the HTML needs no second parse. The writer's table handler replaces `data` of a
 * table node, so the properties are merged in when it does (the setter below).
 */
export function applyTableAlignmentsToTree(node: MystNode, nested = false, captioned = false): void {
  if (node.type === "table") {
    const spec = tableAlignmentSpec(node, nested, captioned);
    const properties: Record<string, unknown> = {
      ...(spec.table ? { align: spec.table } : {}),
      ...(spec.sourceLine !== undefined ? { "data-line": spec.sourceLine } : {}),
      ...(spec.sourceEndLine !== undefined ? { "data-end-line": spec.sourceEndLine } : {}),
      ...(spec.markerLine !== undefined ? { "data-okf-marker-line": spec.markerLine } : {}),
      ...(spec.markerEndLine !== undefined ? { "data-okf-marker-end-line": spec.markerEndLine } : {}),
    };
    if (Object.keys(properties).length > 0) {
      mergePropertiesAfterWriterReset(node, properties);
    }
    (node.children ?? []).forEach((row, index) => {
      const line = spec.rowLines?.[index];
      if (line !== undefined) mergeProperties(row, { "data-okf-marker-line": line });
    });
  }
  const inCaption = captioned || (node.type === "container" && node.kind === "table");
  for (const child of node.children ?? []) {
    applyTableAlignmentsToTree(child, nested || node.type !== "root", inCaption);
  }
}

function mergePropertiesAfterWriterReset(node: MystNode, properties: Record<string, unknown>): void {
  let data = node.data;
  Object.defineProperty(node, "data", {
    configurable: true,
    enumerable: true,
    get: () => data,
    set: (value: Record<string, unknown> | undefined) => {
      data = {
        ...(value ?? {}),
        hProperties: { ...(value?.hProperties as object ?? {}), ...properties },
      };
    },
  });
}

// @implements_req SwRS-MDOKFSTUDIO-GFM-014
// @implements_req SwRS-MDOKFSTUDIO-GFM-020
/** Applies the recorded specs to the tables of the written HTML, in the same order. */
export function applyTableAlignments(
  html: string,
  alignments: Array<TableAlignmentSpec | undefined>,
): string {
  if (!alignments.some((alignment) =>
    alignment && (alignment.table || alignment.columns.some(Boolean) || alignment.sourceLine !== undefined
      || alignment.listTable === true || alignment.headerRows !== undefined || alignment.rowLines !== undefined || alignment.markerLine !== undefined))) {
    return html;
  }

  const fragment = parseFragment(html);
  let tableIndex = 0;

  const visit = (node: RawHtmlNode): void => {
    if (node.tagName?.toLowerCase() === "table") {
      const alignment = alignments[tableIndex];
      tableIndex += 1;
      if (alignment?.table) {
        setHtmlAttribute(node, "align", alignment.table);
      }
      if (alignment?.sourceLine !== undefined) {
        setHtmlAttribute(node, "data-line", String(alignment.sourceLine));
      }
      if (alignment?.sourceEndLine !== undefined) {
        setHtmlAttribute(node, "data-end-line", String(alignment.sourceEndLine));
      }
      if (alignment?.markerLine !== undefined) {
        setHtmlAttribute(node, "data-okf-marker-line", String(alignment.markerLine));
      }
      if (alignment?.markerEndLine !== undefined) {
        setHtmlAttribute(node, "data-okf-marker-end-line", String(alignment.markerEndLine));
      }
      if (alignment?.listTable === true) {
        stripSourceLines(node);
      }
      if (alignment?.headerRows !== undefined) setHeaderRows(node, alignment.headerRows);
      if (alignment?.listTable === true) addColumnWidths(node, alignment.widths);

      const rows: RawHtmlNode[] = [];
      const collectRows = (parent: RawHtmlNode): void => {
        for (const child of parent.childNodes ?? []) {
          if (child.tagName?.toLowerCase() === "tr") {
            rows.push(child);
          } else if (child.tagName?.toLowerCase() !== "table") {
            collectRows(child);
          }
        }
      };
      collectRows(node);
      rows.forEach((row, index) => {
        const rowLine = alignment?.rowLines?.[index];
        if (rowLine !== undefined) setHtmlAttribute(row, "data-okf-marker-line", String(rowLine));
      });
      for (const row of rows) {
        const cells = (row.childNodes ?? []).filter((child) =>
          ["th", "td"].includes(child.tagName?.toLowerCase() ?? ""));
        cells.forEach((cell, index) => {
          const cellAlignment = alignment?.columns[index];
          if (cellAlignment) {
            setHtmlAttribute(cell, "align", cellAlignment);
          }
        });
      }
    }
    for (const child of node.childNodes ?? []) {
      visit(child);
    }
  };

  visit(fragment as unknown as RawHtmlNode);
  return serialize(fragment);
}
