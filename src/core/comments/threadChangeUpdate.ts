/**
 * What the page is told when a comment action changes nothing of its content but the comments: the
 * update of a thread-only change. Only types, the shape check the page's filter runs, and the two
 * functions both sides share (the line map). Pure module: no host API, no DOM.
 */

/** One step of the line map: every old source line `from` and after moves by `delta` lines. */
export interface LineShift {
  /** The first old line (1-based) that moves. */
  from: number;
  /** How many lines it moves: negative when the action removed lines above it. */
  delta: number;
  /**
   * Set for lines added at the end of a line: an end-line attribute with the value `from` (the end of
   * an element that stops at the line after its content) now stops at the first added line, and stays.
   */
  sticky?: boolean;
}

/**
 * A thread marker element the page adds, named in the page's terms: the element that holds the
 * place, and where the marker goes in it or beside it. The marker is given the way the renderer
 * writes it, so the page ends up with what a render of the new text would have.
 */
interface MarkerAdditionBase {
  id: string;
  side: "start" | "end";
  /** The element the renderer makes of it. */
  tag: "span" | "div";
  /**
   * The mapped element that holds the place: the `ordinal`-th (from 0, in document order, after the
   * line numbers moved) of the elements whose `data-line` is `line`.
   */
  line: number;
  ordinal: number;
  /** Whether the renderer writes a line break (a text node) right after the marker. */
  gap: boolean;
}

/**
 * Where a marker goes: in the text of its element (`text`), right before the element (`before`), right
 * after the element and the line break the renderer writes after it (`after`), or after the last element
 * of the content, where the renderer writes the line break before the marker (`last`: the page adds
 * the line break, and the element must be followed by nothing but the page's own blank-runs element).
 */
export type MarkerAddition = MarkerAdditionBase & (
  | { place: "before" | "after" | "last" }
  | {
    place: "text";
    /** Where it goes in the text content of the element (UTF-16 units, hidden text included). */
    offset: number;
    /** At an offset between two text nodes: after the one that ends there (`prev`) or before the one that starts there. */
    lean: "prev" | "next";
    /** The tag name (lower case) of the element that holds the text node it goes in. */
    parent: string;
    /** The characters of the text content that stand on each side of the offset (at most {@link NEAR_LENGTH}). */
    near: { before: string; after: string };
  }
);

/** The most characters of text content an addition names on each side of its offset. */
export const NEAR_LENGTH = 12;

/**
 * A thread marker element the page removes. A block marker (a comment on a line of its own, the `div`
 * the renderer writes with a line break beside it) names that line break: `after` it, the one the
 * renderer writes after every block marker, or `before` it for the marker that ends the page.
 */
export interface MarkerRemoval {
  id: string;
  side: "start" | "end";
  lineBreak?: "after" | "before";
}

/** The difference between the page shown and the page of the new text. */
export interface ThreadChangeUpdate {
  /** The ascending steps of the line map; the lines of the text before are renumbered by them. */
  lineMap: readonly LineShift[];
  /** The new value of the `data-okf-blank-runs` element of the page (empty: no blank line is shown). */
  blankRuns: string;
  remove: readonly MarkerRemoval[];
  add: readonly MarkerAddition[];
}

/** A line of the status region whose text moves with the lines of the document (CR 617): the text it has, the text it gets. */
export interface MovedStatusDiagnostic {
  from: string;
  text: string;
}

const MAX_MOVED_DIAGNOSTICS = 500;
const MAX_MOVED_TEXT = 20_000;

/** Whether a value is a list of {@link MovedStatusDiagnostic} within the limits of a status region. */
export function isMovedStatusDiagnostics(value: unknown): value is readonly MovedStatusDiagnostic[] {
  return Array.isArray(value) && value.length <= MAX_MOVED_DIAGNOSTICS
    && value.every((entry: Record<string, unknown> | null) => !!entry && typeof entry.from === "string"
      && entry.from.length <= MAX_MOVED_TEXT && typeof entry.text === "string" && entry.text.length <= MAX_MOVED_TEXT);
}

/** The most steps, markers and characters of blank runs an update carries. */
export const MAX_UPDATE_ENTRIES = 1000;
const MAX_BLANK_RUNS_LENGTH = 4 * 1024 * 1024;
const THREAD_ID = /^[A-Za-z0-9_-]{1,64}$/u;
const ELEMENT_NAME = /^[a-z][a-z0-9-]{0,31}$/u;
const BLANK_RUNS = /^(?:\d+-\d+(?: \d+-\d+)*)?$/u;

/**
 * The line `line` of the text before, as the text after numbers it. `end`: the value is the end line
 * of an element, which a sticky step does not move when it names the step's first line.
 */
export function mapLine(lineMap: readonly LineShift[], line: number, end = false): number {
  let moved = line;
  for (const step of lineMap) {
    if (step.from > line) break;
    if (end && step.sticky === true && step.from === line) continue;
    moved += step.delta;
  }
  return moved;
}

const isSide = (value: unknown): boolean => value === "start" || value === "end";

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-076
/** Whether a value has the shape of {@link ThreadChangeUpdate}. */
export function isThreadChangeUpdate(value: unknown): value is ThreadChangeUpdate {
  if (!value || typeof value !== "object") return false;
  const update = value as Record<string, unknown>;
  const { lineMap, blankRuns, remove, add } = update;
  if (!Array.isArray(lineMap) || lineMap.length > MAX_UPDATE_ENTRIES) return false;
  let previous = 0;
  for (const step of lineMap as Array<Record<string, unknown>>) {
    if (!step || typeof step !== "object" || !Number.isSafeInteger(step.from) || (step.from as number) <= previous
      || !Number.isSafeInteger(step.delta) || (step.sticky !== undefined && typeof step.sticky !== "boolean")) return false;
    previous = step.from as number;
  }
  if (typeof blankRuns !== "string" || blankRuns.length > MAX_BLANK_RUNS_LENGTH || !BLANK_RUNS.test(blankRuns)) return false;
  if (!Array.isArray(remove) || remove.length > MAX_UPDATE_ENTRIES) return false;
  if (!(remove as Array<Record<string, unknown>>).every((entry) => entry && typeof entry === "object"
    && typeof entry.id === "string" && THREAD_ID.test(entry.id) && isSide(entry.side)
    && (entry.lineBreak === undefined || entry.lineBreak === "after" || entry.lineBreak === "before"))) return false;
  if (!Array.isArray(add) || add.length > MAX_UPDATE_ENTRIES) return false;
  return (add as Array<Record<string, unknown>>).every(isMarkerAddition);
}

const isCount = (value: unknown, least: number): boolean => Number.isSafeInteger(value) && (value as number) >= least;
const isNear = (value: unknown): boolean => typeof value === "string" && value.length <= NEAR_LENGTH;

function isMarkerAddition(entry: Record<string, unknown>): boolean {
  if (!entry || typeof entry !== "object" || typeof entry.id !== "string" || !THREAD_ID.test(entry.id) || !isSide(entry.side)
    || (entry.tag !== "span" && entry.tag !== "div") || !isCount(entry.line, 1) || !isCount(entry.ordinal, 0)
    || typeof entry.gap !== "boolean") return false;
  if (entry.place === "before" || entry.place === "after" || entry.place === "last") return true;
  const { near } = entry as { near?: Record<string, unknown> };
  return entry.place === "text" && isCount(entry.offset, 0) && (entry.lean === "prev" || entry.lean === "next")
    && typeof entry.parent === "string" && ELEMENT_NAME.test(entry.parent)
    && !!near && typeof near === "object" && isNear(near.before) && isNear(near.after);
}
