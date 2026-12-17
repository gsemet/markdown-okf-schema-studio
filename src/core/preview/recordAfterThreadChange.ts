/**
 * The host's record of a page after a comment action the page took in place (CR-632). The page
 * renumbers its line attributes, removes and adds the marker elements, takes the new blank runs and
 * the new revision (`applyThreadChange`); this applies the same update to the record's parts, so the
 * record is the page and the next edit plans its delta from it, with no render of the text. A pure
 * function of the record and the update: `undefined` when the record cannot follow exactly (no chunks,
 * a piece it does not read, a place it does not find), which a caller takes as "mark it outdated".
 * Pure module: no host API, no DOM.
 */

// @implements_req SwRS-MDOKFSTUDIO-WORK-015

import { renumberHtml } from "../comments/threadChangeLines";
import { applyPieceEdits, markerEdits, type PieceEdit } from "../comments/threadHtmlLocate";
import { mapLine, type ThreadChangeUpdate } from "../comments/threadChangeUpdate";
import { RUNTIME_CONTEXT_ATTRIBUTE, serializeRuntimeContext } from "../protocol/bootContext";
import type { PreviewRuntimeContext } from "../protocol/bootContext";
import { contentDigest } from "../render/incrementalRender";
import type { SanitizedChunkSummary } from "../security/incrementalSanitize";
import { type PartedPage } from "./pageParts";

/** What of a record the update changes. */
export interface ChunkedRecord extends PartedPage {
  sanitizedChunks?: readonly SanitizedChunkSummary[];
  propertiesTableHtml?: string;
  blankRunsHtml?: string;
  outdated?: { asked: boolean };
}

/** The blank runs element a page not rendered by chunks ends its content with. */
const RUNS_ELEMENT = /<div hidden="" data-okf-blank-runs="[^"]*"><\/div>$/u;
const RUNS_VALUE = /(data-okf-blank-runs=")[^"]*(")/u;
const CONTEXT_SCRIPT = new RegExp(`(<script type="application/json" ${RUNTIME_CONTEXT_ATTRIBUTE}>)([^<]*)(</script>)`, "u");

/** `after` (the page text from the content container's closing tag) with the revision of its boot context. */
function afterWithRevision(after: string, revision: number): string | undefined {
  const found = CONTEXT_SCRIPT.exec(after);
  if (!found) return undefined;
  let context: PreviewRuntimeContext;
  try {
    context = JSON.parse(found[2]!) as PreviewRuntimeContext;
  } catch {
    return undefined;
  }
  if (typeof context !== "object" || context === null || typeof context.revision !== "number") return undefined;
  const text = serializeRuntimeContext({ ...context, revision });
  return `${after.slice(0, found.index)}${found[1]}${text}${found[3]}${after.slice(found.index + found[0].length)}`;
}

/** `tail` (the blank runs element) with the runs of the update. */
function tailWithRuns(tail: string, blankRuns: string): string | undefined {
  if (tail === "") return blankRuns === "" ? "" : undefined;
  return RUNS_VALUE.test(tail) ? tail.replace(RUNS_VALUE, (_, open: string, close: string) => `${open}${blankRuns}${close}`) : undefined;
}

/**
 * Whether the update moves the lines of the chunk only by one amount (every line of it, and the end
 * of every element in it, moves alike): what a chunk of the new text has when it holds the same
 * source, and so the same key. `next`: the first line of the chunk after it, `Infinity` for the last.
 */
function movesAlike(update: ThreadChangeUpdate, startLine: number, next: number): boolean {
  return !update.lineMap.some((step) => (step.from > startLine && step.from <= next) || (step.from === startLine && step.sticky === true));
}

/**
 * The record as the page is after it took `update` and moved to `revision`, or `undefined` when the
 * record cannot follow it. The chunks the update changed (a marker added or removed, the lines moved
 * by more than one amount) get another key: their content is not the render of a source chunk.
 */
export function recordAfterThreadChange<T extends ChunkedRecord>(record: T, update: ThreadChangeUpdate, revision: number): T | undefined {
  const { parts, sanitizedChunks: chunks } = record;
  if (!parts || record.outdated) return undefined;
  const after = afterWithRevision(parts.after, revision);
  if (after === undefined) return undefined;
  // The body: the sanitized chunks and the blank runs that follow them, or (a page not rendered by
  // chunks) one text that ends with the blank runs element.
  let body: readonly string[];
  let runs: string;
  if (chunks) {
    if (typeof parts.body === "string" || parts.body.length !== chunks.length || chunks.length === 0) return undefined;
    if (parts.table !== (record.propertiesTableHtml ?? "") || (parts.tail === "") !== ((record.blankRunsHtml ?? "") === "")) return undefined;
    if (chunks.some((chunk, index) => chunk.html !== parts.body[index] || chunk.carriesNonceOrScript === true)) return undefined;
    body = parts.body;
    runs = parts.tail;
  } else {
    const found = typeof parts.body === "string" && parts.tail === "" ? RUNS_ELEMENT.exec(parts.body) : null;
    if (!found || typeof parts.body !== "string") return undefined;
    body = [parts.body.slice(0, found.index)];
    runs = found[0];
  }
  const tail = tailWithRuns(runs, update.blankRuns);
  if (tail === undefined || (runs === "" && update.add.some((one) => one.place === "last"))) return undefined;
  // The pieces of the content: the properties table, then the chunks.
  const pieces = [parts.table, ...body];
  const lastPiece = pieces.length - 1;
  const first = update.lineMap[0]?.from;
  if (first !== undefined) {
    for (let index = 0; index < pieces.length; index += 1) {
      // A chunk that ends before the first moved line holds nothing the update renumbers.
      const next = index === 0 || !chunks ? undefined : chunks[index]?.startLine;
      if (next !== undefined && next < first) continue;
      const moved = renumberHtml(pieces[index]!, update.lineMap);
      if (moved === undefined) return undefined;
      pieces[index] = moved;
    }
  }
  const edits = markerEdits(pieces, update.remove, update.add, lastPiece);
  if (!edits) return undefined;
  const byPiece = new Map<number, PieceEdit[]>();
  for (const edit of edits) byPiece.set(edit.piece, [...(byPiece.get(edit.piece) ?? []), edit]);
  if (byPiece.has(0)) return undefined;
  const touched = new Set<number>();
  const tops = new Map<number, number>();
  for (const [index, list] of byPiece) {
    const done = applyPieceEdits(pieces[index]!, list);
    if (done === undefined) return undefined;
    pieces[index] = done;
    touched.add(index);
    tops.set(index, list.reduce((sum, edit) => sum + edit.topElements, 0));
  }
  const table = pieces[0]!;
  if (!chunks) {
    return { ...record, parts: { ...parts, table, body: `${pieces[1]!}${tail}`, after }, html: undefined, description: undefined };
  }
  const summaries = chunks.map((chunk, index): SanitizedChunkSummary => {
    const html = pieces[index + 1]!;
    const alike = movesAlike(update, chunk.startLine, chunks[index + 1]?.startLine ?? Infinity);
    const unchanged = html === chunk.html;
    if (unchanged && alike) {
      const startLine = mapLine(update.lineMap, chunk.startLine);
      return startLine === chunk.startLine ? chunk : { ...chunk, startLine };
    }
    return {
      ...chunk,
      key: unchanged || (alike && !touched.has(index + 1)) ? chunk.key : contentDigest(html),
      startLine: mapLine(update.lineMap, chunk.startLine),
      topElementCount: chunk.topElementCount + (tops.get(index + 1) ?? 0),
      html,
    };
  });
  return {
    ...record,
    parts: { ...parts, table, body: summaries.map((chunk) => chunk.html), tail, after },
    html: undefined,
    description: undefined,
    sanitizedChunks: summaries,
    ...(record.propertiesTableHtml !== undefined ? { propertiesTableHtml: table } : {}),
    ...(record.blankRunsHtml !== undefined ? { blankRunsHtml: tailWithRuns(record.blankRunsHtml, update.blankRuns) ?? record.blankRunsHtml } : {}),
  };
}
