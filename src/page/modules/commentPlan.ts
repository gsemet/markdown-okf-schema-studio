import { GENERATED_TITLE } from "../../core/comments/inFileFormat";
import type { ElementKind } from "../../core/comments/diagramSource";
import type { ImageFrame } from "../../core/comments/imageTarget";
import { codesIn } from "./codeSelection";
import { codeTarget, locate, type PageCommentThread } from "./commentThreadData";
import { diagramsIn } from "./diagramElements";
import { isSvgPicture, onePerPicture } from "./imagePictures";

/**
 * Where each review thread belongs in the page. This module only reads: it answers for the content
 * as it is once every highlight is removed and its text merged back, badges aside, so that an
 * update over placed threads places them as removing everything and placing again would
 * (commentPlacements.ts changes the page). One plan reads the `[data-line]` blocks of the document
 * at most once (a plan that follows another one reads none: the `PlanSession` keeps them), and walks
 * the text of each block it searches once. A thread written in the document
 * takes the text between its two marker elements; a thread of a comments file is found by its
 * quote, and a marker element never cuts the text a quote is found in. A thread with a code target
 * takes the characters of its passage in the code block of its rank between its markers; a thread
 * with a picture target takes the picture of its rank there, and no text, and a thread with a
 * diagram target the element of the diagram of its rank there. A thread with no target
 * takes every code block between its markers whole (its `pre`), with its badge when the markers hold
 * nothing else to highlight; the first thread to hold a block (start marker first) takes it, and a
 * later one gets a badge beside it.
 */

/** The attributes of the elements the review comments add to the page. */
export const MARK = "data-okf-comment-thread";
export const BADGE = "data-okf-comment-badge";
export const ORPHAN = "data-okf-comment-orphan";
export const POPOVER = "data-okf-comment-popover";
/** The attributes of the hidden elements the render makes of the markers of a thread. */
export const MARKER_ATTRIBUTES = [["start", "data-okf-comment-start"], ["end", "data-okf-comment-end"]] as const;
/** Matches the hidden element of a marker. */
export const MARKER_ELEMENTS = MARKER_ATTRIBUTES.map(([, attribute]) => `[${attribute}]`).join(", ");

export const SKIP = "pre, code, script, style, textarea, svg, .katex, .math, .math-inline, .math-display, "
  + ".myst-mermaid-figure, .myst-plantuml-figure, .myst-vega-figure, .myst-diagram-figure, [data-diagram-refused], "
  + "[data-okf-properties], .okf-comment, .okf-chip, [data-sphinx-preview-block-editor], [data-sphinx-preview-editing], "
  // The bars of edit mode between blocks: their buttons are no text of the document.
  + "[data-sphinx-preview-included], .sphinx-preview-insert-point, "
  // A title the source does not write (an untitled admonition or alert) is never highlighted.
  + `[${GENERATED_TITLE}], [${MARK}], [${BADGE}], [${POPOVER}]`;
export const EDITING = "[data-sphinx-preview-block-editor], [data-sphinx-preview-editing]";

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-046
/**
 * Between the two markers of a thread of the document, inline code and inline math are highlighted
 * too: an end inside one is written outside the whole construct. Their hidden MathML is not.
 */
export const skippedBetweenMarkers = (element: Element): boolean => {
  if (element.matches(".katex-mathml")) return true;
  if (!element.matches(SKIP)) return false;
  if (element.matches("code") && !element.closest("pre")) return element.parentElement?.closest(SKIP) != null;
  if (element.matches(".math-inline, .katex")) return element.closest(".math-inline") === null || element.closest("pre, .math-display") !== null;
  return true;
};
/** `Node.DOCUMENT_POSITION_FOLLOWING`. */
const FOLLOWING = 4;
const NEXT_TO = new Set(["TABLE", "THEAD", "TBODY", "TR", "UL", "OL", "DL", "PRE", "DETAILS", "IMG", "HR", "SVG"]);
/** Elements whose white space between their children is layout, never highlighted. */
const LAYOUT = new Set(["MAIN", "BODY", "DIV", "SECTION", "ARTICLE", "ASIDE", "FIGURE", "DETAILS", "BLOCKQUOTE",
  "TABLE", "THEAD", "TBODY", "TFOOT", "TR", "UL", "OL", "DL", "LI"]);
// A block range of a thread is searched for a block to badge in at most this many lines.
const MAX_BADGE_LINES = 1000;
// A quote must have this many characters (whitespace collapsed) to be searched for elsewhere.
const MIN_MOVED_QUOTE = 12;

/** Sibling nodes that are one text node once the highlights among them are removed. */
export interface TextRun {
  /** The first node of the run in the page: a text node, or a highlight. */
  head: Node;
  readonly text: string;
  /** Where each node of the run starts in `text`. */
  readonly offsets: ReadonlyMap<Node, number>;
  /** The parts of `text` that no planned highlight takes yet, in order, as [from, to). */
  readonly free: Array<[number, number]>;
  /** The places of `text` where a marker element sits: a highlight does not cross one. */
  readonly breaks: readonly number[];
}

/** One highlight to make: a part of one text node of a run. */
export interface MarkPiece {
  run: TextRun;
  offset: number;
  length: number;
}

export type ThreadPlace =
  /**
   * `images` and `codes` (the `pre` of a code block) take the highlight themselves: they hold no text
   * to wrap. `badge`: the block the badge of a thread whose markers hold only code blocks goes below.
   */
  | { kind: "mark"; pieces: MarkPiece[]; images?: Element[]; codes?: Element[]; badge?: Element }
  /** The frames of a picture; without any, the pictures are only outlined. */
  | { kind: "frames"; pictures: Element[]; frames: readonly ImageFrame[] }
  /** An element of a diagram, by the name Mermaid draws it under. */
  | { kind: "element"; diagram: Element; element: ElementKind; name: string }
  | { kind: "badge"; block: Element; after: boolean }
  | { kind: "orphan" };

export const spanOf = (element: Element): [number, number] | undefined => {
  const start = Number(element.getAttribute("data-line"));
  if (!Number.isFinite(start)) return undefined;
  const endValue = Number(element.getAttribute("data-end-line"));
  return [start, Number.isFinite(endValue) && endValue >= start ? endValue : start];
};

// A block may carry a thread: not in an open editor or the properties table, not included content
// (it carries the lines of ANOTHER file), not under a skipped ancestor (diagram, chip, math, code).
export const eligible = (element: Element): boolean => {
  if (element.closest(EDITING) || element.closest("[data-okf-properties]")) return false;
  if (element.closest("[data-sphinx-preview-included]")) return false;
  const container = element.parentNode as Element | null;
  return !(container && container.nodeType === 1 && container.closest(SKIP));
};

const readBlocks = (document: Document): Element[] => {
  const blocks: Element[] = [];
  document.querySelectorAll("[data-line]").forEach((element) => {
    if (eligible(element)) blocks.push(element);
  });
  return blocks;
};

/** What the plan of a thread looked at, so that a later plan can tell whether a change concerns it. */
export type Consulted =
  /** The block that covers its lines (undefined: none did). */
  | { block: Element | undefined }
  /** The top-level elements of the content between the markers of a thread of the document. */
  | { window: { from: Element; to: Element } }
  /** Every block, or the whole content. */
  | { everywhere: true };

/**
 * What a plan that follows an earlier one may use instead of reading the whole document
 * (commentPlanMemory.ts): the eligible blocks it keeps up to date, the top-level elements a thread of
 * the document spans, and a place to say what each thread looked at.
 */
export interface PlanSession {
  blocks(): readonly Element[];
  window(thread: PageCommentThread): { from: Element; to: Element } | undefined;
  note(thread: PageCommentThread, consulted: Consulted): void;
  /** Hears that a thread is being planned (a test hook counts them). */
  visit?(id: string): void;
}

/** Which end of which thread the node marks, for the hidden element of a marker. */
const markerOf = (node: Node): { end: "start" | "end"; id: string } | undefined => {
  if (node.nodeType !== 1) return undefined;
  for (const [end, attribute] of MARKER_ATTRIBUTES) {
    const id = (node as Element).getAttribute(attribute);
    if (id !== null) return { end, id };
  }
  return undefined;
};

/** Where a marker sits in a walk: the run, the offset in its text, and its turn among markers and images. */
interface MarkerPosition {
  run: number;
  offset: number;
  order: number;
  /** The marker element, to tell which of two threads starts first in the document. */
  at: Element;
}
type Markers = Map<string, MarkerPosition>;

/** What a walk of the content hears of besides its text. */
interface Found {
  starts: Markers;
  ends: Markers;
  /** The images, and the inline SVG pictures (`svg`); `run` is the run that follows the image. */
  images: Array<{ element: Element; order: number; run: number; svg?: true }>;
  /** The code blocks, collected only when a thread of the document can take one. */
  codes?: Array<{ element: Element; order: number }>;
  /** The diagrams, collected only when a thread names an element of one. */
  diagrams?: Array<{ element: Element; order: number }>;
}

const runOf = (members: Node[], breaks: number[]): TextRun => {
  const offsets = new Map<Node, number>();
  let text = "";
  for (const node of members) {
    offsets.set(node, text.length);
    text += node.textContent ?? "";
  }
  return { head: members[0]!, text, offsets, free: text === "" ? [] : [[0, text.length]], breaks };
};

/** Takes [from, to) out of the free parts of a run. */
const claim = (run: TextRun, from: number, to: number): void => {
  const index = run.free.findIndex(([start, end]) => start <= from && to <= end);
  if (index < 0) return;
  const [start, end] = run.free[index]!;
  const rest: Array<[number, number]> = [[start, from], [to, end]];
  run.free.splice(index, 1, ...rest.filter(([a, b]) => b > a));
};

/** [from, to) of a run cut where marker elements sit: each piece lies in one text node. */
const piecesOf = (run: TextRun, from: number, to: number): MarkPiece[] => {
  const cuts = [from, ...run.breaks.filter((at) => at > from && at < to), to];
  return cuts.slice(1).map((end, index) => ({ run, offset: cuts[index]!, length: end - cuts[index]! }));
};

/**
 * The place of every thread, in the order of the threads: an earlier thread takes its text first,
 * after the thread `first` when one is named (the passage being dragged).
 * `marks` are the highlights now in the page, read as the plain text they wrap.
 */
// @implements_req SwRS-MDOKFSTUDIO-REVIEW-061
export function planThreads(
  document: Document,
  threads: readonly PageCommentThread[],
  marks: ReadonlySet<Node>,
  first?: string,
  session?: PlanSession,
): ThreadPlace[] {
  let read: readonly Element[] | undefined;
  const blocks = (): readonly Element[] => read ??= session ? session.blocks() : readBlocks(document);
  let current: PageCommentThread | undefined;
  const note = (consulted: Consulted): void => {
    if (session && current) session.note(current, consulted);
  };

  const spans = new Map<Element, [number, number] | undefined>();
  const spanFor = (element: Element): [number, number] | undefined => {
    if (!spans.has(element)) spans.set(element, spanOf(element));
    return spans.get(element);
  };
  // The innermost mapped block that covers the line (smallest span; the deeper one on a tie).
  const blockFor = (line: number): Element | undefined => {
    let best: Element | undefined;
    let bestSize = Infinity;
    for (const element of blocks()) {
      const span = spanFor(element);
      if (!span || line < span[0] || line > span[1]) continue;
      const size = span[1] - span[0];
      if (size <= bestSize) {
        best = element;
        bestSize = size;
      }
    }
    return best;
  };

  const known = new Map<Node, TextRun>(); // by first node: nested blocks share their runs
  const walked = new Map<Element, TextRun[]>();
  /** The runs of a block in document order; `markers` also hears where each marker and image sits. */
  const walkRuns = (block: Element, markers?: Found,
    skipped = (element: Element): boolean => markers ? skippedBetweenMarkers(element) : element.matches(SKIP),
    /** Walks only the children of `block` from `from` to `to`, both included. */
    bounds?: { from: Node; to: Node }): TextRun[] => {
    const found: TextRun[] = [];
    let order = 0;
    const walk = (node: Node): void => {
      let members: Node[] = [];
      let length = 0;
      let breaks: number[] = [];
      let bridged = false;
      const end = (): void => {
        if (members.length === 0) return;
        const run = known.get(members[0]!) ?? runOf(members, breaks);
        known.set(run.head, run);
        found.push(run);
        members = [];
        length = 0;
        breaks = [];
      };
      const limit = node === block ? bounds : undefined;
      for (let child: Node | null = limit ? limit.from : node.firstChild; child;
        child = child === limit?.to ? null : child.nextSibling) {
        const mark = marks.has(child);
        const marker = mark ? undefined : markerOf(child);
        if (marker) {
          const positions = marker.end === "start" ? markers?.starts : markers?.ends;
          if (positions && !positions.has(marker.id) && !(child as Element).closest("[data-okf-sbs-card]")) {
            positions.set(marker.id, { run: found.length, offset: length, order: order++, at: child as Element });
          }
          if (members.length > 0) breaks.push(length);
          bridged = members.length > 0;
        } else if (mark || child.nodeType === 3) {
          // Two text nodes side by side stay two: only a highlight or a marker joins its neighbours.
          const last = members[members.length - 1];
          if (last && !mark && !marks.has(last) && !bridged) end();
          bridged = false;
          members.push(child);
          length += (child.textContent ?? "").length;
        } else {
          end();
          bridged = false;
          if (child.nodeType !== 1) continue;
          if (markers && (child as Element).tagName.toUpperCase() === "IMG") {
            markers.images.push({ element: child as Element, order: order++, run: found.length });
          } else if (markers && isSvgPicture(child as Element)) {
            markers.images.push({ element: child as Element, order: order++, run: found.length, svg: true });
          } else if (!skipped(child as Element)) walk(child);
          else {
            if (markers?.codes) for (const element of codesIn(child as Element)) markers.codes.push({ element, order: order++ });
            if (markers?.diagrams) {
              for (const element of diagramsIn(child as Element)) markers.diagrams.push({ element, order: order++ });
            }
          }
        }
      }
      end();
    };
    if (!skipped(block)) walk(block);
    return found;
  };
  const runsOf = (block: Element): TextRun[] => {
    const cached = walked.get(block);
    if (cached) return cached;
    const found = walkRuns(block);
    walked.set(block, found);
    return found;
  };

  let content: (Found & { runs: TextRun[] }) | undefined;
  // The code blocks are collected only when a thread of the document that is placed here can hold one:
  // not an orphan, not a picture target, not markers the host says wrap one picture and nothing else.
  // Markers that hold text and a code block cannot be told from text alone before the walk.
  const withCodes = threads.some((thread) => thread.source === "document" && thread.orphaned !== true
    && thread.target?.kind !== "image" && !thread.wrapsOnePicture);
  const withDiagrams = threads.some((thread) => thread.target?.kind === "diagram");
  const noMarkers = (): Found => ({ starts: new Map(), ends: new Map(), images: [],
    ...(withCodes ? { codes: [] } : {}), ...(withDiagrams ? { diagrams: [] } : {}) });
  const contentRoot = (): Element => document.getElementById?.("sphinx-myst-preview-content") ?? document.body;
  const readContent = (): NonNullable<typeof content> => {
    if (content) return content;
    const markers = noMarkers();
    content = { runs: walkRuns(contentRoot(), markers), ...markers };
    return content;
  };
  // What a thread of the document reads: the content between the top-level elements its markers sit
  // in when the session knows them and the walk finds both markers there, the whole content otherwise.
  const windows = new Map<Element, Map<Element, NonNullable<typeof content>>>();
  const contentOf = (thread: PageCommentThread): NonNullable<typeof content> => {
    const range = session?.window(thread);
    if (range) {
      let found = windows.get(range.from)?.get(range.to);
      if (!found) {
        const markers = noMarkers();
        found = { runs: walkRuns(contentRoot(), markers, undefined, { from: range.from, to: range.to }), ...markers };
        if (!windows.has(range.from)) windows.set(range.from, new Map());
        windows.get(range.from)!.set(range.to, found);
      }
      if (found.starts.has(thread.id) && found.ends.has(thread.id)) {
        note({ window: range });
        return found;
      }
    }
    note({ everywhere: true });
    return readContent();
  };

  const isLayout = (run: TextRun, text: string): boolean => text.trim() === ""
    && (text.includes("\n") || LAYOUT.has((run.head.parentNode as Element).tagName.toUpperCase()));

  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-046
  /**
   * The pieces without the white space at both ends of the passage: a start marker written at the end
   * of the line before (the start of a line takes none) leaves the line break inside the passage.
   */
  const trimmed = (pieces: MarkPiece[]): MarkPiece[] => {
    const text = (piece: MarkPiece): string => piece.run.text.slice(piece.offset, piece.offset + piece.length);
    const out = [...pieces];
    while (out.length > 0) {
      const first = out[0]!;
      const lead = text(first).length - text(first).trimStart().length;
      if (lead < first.length) {
        out[0] = { ...first, offset: first.offset + lead, length: first.length - lead };
        break;
      }
      out.shift();
    }
    while (out.length > 0) {
      const last = out[out.length - 1]!;
      const trail = text(last).length - text(last).trimEnd().length;
      if (trail < last.length) {
        out[out.length - 1] = { ...last, length: last.length - trail };
        break;
      }
      out.pop();
    }
    return out;
  };

  const taken = new Set<Element>(); // images an earlier thread highlights

  /** Whether `first` stands before `second` in the document; false when the document cannot tell. */
  const standsBefore = (first: Element, second: Element): boolean =>
    typeof first.compareDocumentPosition === "function" && first !== second
    && (first.compareDocumentPosition(second) & FOLLOWING) !== 0;

  /** The `pre` of each code block between the two markers of a thread of the document, with its start marker. */
  const codeBlocksOf = (thread: PageCommentThread): { blocks: Element[]; at?: Element } => {
    const { starts, ends, codes } = contentOf(thread);
    const start = starts.get(thread.id);
    const stop = ends.get(thread.id);
    if (!start || !stop || !codes) return { blocks: [] };
    const blocks = codes.filter(({ order }) => order > start.order && order < stop.order)
      .map(({ element }) => element.parentNode as Element);
    return { blocks, at: start.at };
  };

  // The thread that takes each code block that threads with no target wrap: the one whose start marker
  // comes first in the document (the first of the list when the document cannot tell).
  let owners: Map<Element, { id: string; at?: Element }> | undefined;
  const ownerOf = (block: Element): string | undefined => {
    if (!owners) {
      owners = new Map();
      const asking = current;
      for (const thread of threads) {
        if (thread.source !== "document" || thread.orphaned === true || thread.target) continue;
        current = thread;
        const { blocks, at } = codeBlocksOf(thread);
        for (const pre of blocks) {
          const held = owners.get(pre);
          if (!held || (at && held.at && standsBefore(at, held.at))) owners.set(pre, { id: thread.id, ...(at ? { at } : {}) });
        }
      }
      current = asking;
    }
    return owners.get(block)?.id;
  };

  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-047
  /**
   * The text, the images and the code blocks between the two marker elements of a thread of the
   * document. A code block that an earlier thread takes is not taken again: when nothing else is
   * between the markers, the later thread gets the badge beside it.
   */
  const between = (thread: PageCommentThread): ThreadPlace | undefined => {
    const { runs, starts, ends, images } = contentOf(thread);
    const start = starts.get(thread.id);
    const stop = ends.get(thread.id);
    if (!start || !stop) return undefined;
    let pieces: MarkPiece[] = [];
    for (let index = start.run; index <= stop.run && index < runs.length; index += 1) {
      const run = runs[index]!;
      const low = index === start.run ? start.offset : 0;
      const high = index === stop.run ? stop.offset : run.text.length;
      for (const [from, to] of run.free) {
        const left = Math.max(from, low);
        const right = Math.min(to, high);
        if (right <= left) continue;
        for (const piece of piecesOf(run, left, right)) {
          if (!isLayout(run, run.text.slice(piece.offset, piece.offset + piece.length))) pieces.push(piece);
        }
      }
    }
    pieces = trimmed(pieces);
    for (const piece of pieces) claim(piece.run, piece.offset, piece.offset + piece.length);
    // @implements_req SwRS-MDOKFSTUDIO-REVIEW-046
    const pictures = images
      .filter(({ element, order, svg }) => !svg && order > start.order && order < stop.order && !taken.has(element))
      .map(({ element }) => element);
    for (const picture of pictures) taken.add(picture);
    const wrapped = codeBlocksOf(thread).blocks;
    const mine = wrapped.filter((block) => ownerOf(block) === thread.id);
    const text = pieces.length + pictures.length;
    if (text + mine.length > 0) {
      return { kind: "mark", pieces, images: pictures, ...(mine.length > 0 ? { codes: mine } : {}),
        ...(text === 0 ? { badge: mine[0]! } : {}) };
    }
    return wrapped.length > 0 ? { kind: "badge", block: wrapped[0]!, after: true } : undefined;
  };

  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-082
  /**
   * The passage of a text thread being dragged: [from, to) of the units of its block (a character is
   * one unit, a picture is one, see textUnits.ts), where the markers would be. Cut and trimmed as the
   * text between two markers is.
   */
  const dragged = (thread: PageCommentThread): ThreadPlace | undefined => {
    const { block, from, to } = thread.textRange!;
    note({ block });
    const found: Found = { starts: new Map(), ends: new Map(), images: [] };
    const runs = walkRuns(block, found);
    const pictures = found.images.filter(({ svg }) => !svg);
    // The units before each run: the characters of the runs before it and the pictures up to it.
    let pieces: MarkPiece[] = [];
    let before = 0;
    runs.forEach((run, index) => {
      const lead = pictures.filter(({ run: after }) => after <= index).length;
      const base = before + lead;
      before += run.text.length;
      const low = Math.max(from, base) - base;
      const high = Math.min(to, base + run.text.length) - base;
      if (high <= low) return;
      for (const [start, stop] of run.free) {
        const left = Math.max(start, low);
        const right = Math.min(stop, high);
        if (right <= left) continue;
        for (const piece of piecesOf(run, left, right)) {
          if (!isLayout(run, run.text.slice(piece.offset, piece.offset + piece.length))) pieces.push(piece);
        }
      }
    });
    pieces = trimmed(pieces);
    for (const piece of pieces) claim(piece.run, piece.offset, piece.offset + piece.length);
    const chosen = pictures.filter(({ element, run }, rank) => {
      const at = runs.slice(0, run).reduce((sum, one) => sum + one.text.length, 0) + rank;
      return at >= from && at < to && !taken.has(element);
    }).map(({ element }) => element);
    for (const picture of chosen) taken.add(picture);
    return pieces.length + chosen.length > 0 ? { kind: "mark", pieces, images: chosen } : undefined;
  };

  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-059
  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-060
  /**
   * The passage of a thread with a code target, in the code block of its rank between its markers;
   * the badge on that block when the passage is not found there (or an earlier thread took its text);
   * the badge beside the first code block between the markers when none has its rank; nothing when
   * there is no code block there.
   */
  const targeted = (thread: PageCommentThread): ThreadPlace | undefined => {
    const { starts, ends, codes } = contentOf(thread);
    const start = starts.get(thread.id);
    const stop = ends.get(thread.id);
    const target = codeTarget(thread);
    if (!start || !stop || !target || !codes) return undefined;
    const { block, from, to } = target;
    const code = codes.filter(({ order }) => order > start.order && order < stop.order)[block - 1]?.element;
    // No block of that rank any more: the badge goes beside the first code block there is, if any.
    if (!code) {
      const [first] = codeBlocksOf(thread).blocks;
      return first ? { kind: "badge", block: first, after: true } : undefined;
    }
    const pieces: MarkPiece[] = [];
    if (from !== undefined && to !== undefined && !thread.targetNotFound) {
      let at = 0;
      for (const run of walkRuns(code, undefined, (element) => element.matches(`[${BADGE}]`))) {
        for (const [low, high] of run.free) {
          const left = Math.max(low, from - at);
          const right = Math.min(high, to - at);
          if (right > left) pieces.push(...piecesOf(run, left, right));
        }
        at += run.text.length;
      }
      for (const piece of pieces) claim(piece.run, piece.offset, piece.offset + piece.length);
    }
    return pieces.length > 0 ? { kind: "mark", pieces }
      : { kind: "badge", block: code.parentNode as Element, after: true };
  };

  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-070
  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-071
  /**
   * The picture of the rank of a picture target between the markers of its thread, with its frames;
   * outlined only when the target is not found, and every picture there when that rank is empty;
   * nothing when no picture is left, so the thread gets the badge of its block.
   */
  const framed = (thread: PageCommentThread): ThreadPlace | undefined => {
    const { starts, ends, images } = contentOf(thread);
    const start = starts.get(thread.id);
    const stop = ends.get(thread.id);
    if (!start || !stop || thread.target?.kind !== "image") return undefined;
    const between = onePerPicture(images.filter(({ order }) => order > start.order && order < stop.order)
      .map(({ element }) => element));
    const ranked = between[thread.target.image - 1];
    if (ranked && !thread.targetNotFound) return { kind: "frames", pictures: [ranked], frames: thread.target.frames };
    const pictures = ranked ? [ranked] : between;
    return pictures.length > 0 ? { kind: "frames", pictures, frames: [] } : undefined;
  };

  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-089
  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-090
  /**
   * The element of a diagram target, in the diagram of its rank between the markers of its thread; a
   * badge below that diagram, else below the first one there, when the element is not in the source;
   * nothing when there is no diagram there, so the thread gets the badge of its block.
   */
  const pointed = (thread: PageCommentThread): ThreadPlace | undefined => {
    const { starts, ends, diagrams } = contentOf(thread);
    const start = starts.get(thread.id);
    const stop = ends.get(thread.id);
    const target = thread.target;
    if (!start || !stop || !diagrams || target?.kind !== "diagram") return undefined;
    const between = diagrams.filter(({ order }) => order > start.order && order < stop.order);
    const ranked = between[target.diagram - 1]?.element;
    if (ranked && target.name !== undefined && !thread.targetNotFound) {
      return { kind: "element", diagram: ranked, element: target.element, name: target.name };
    }
    const beside = ranked ?? between[0]?.element;
    return beside ? { kind: "badge", block: beside.closest(".myst-diagram-figure") ?? beside, after: true } : undefined;
  };

  // @implements_req SwRS-MDOKFSTUDIO-REVIEW-009
  const highlight = (thread: PageCommentThread): ThreadPlace | undefined => {
    const quote = thread.anchor.quote;
    if (quote === "") return undefined;
    const block = blockFor(thread.anchor.line);
    note({ block });
    // The host re-anchored this thread to a line no block of the page covers: do not guess a place.
    if (!block && thread.orphaned === false) return undefined;
    // No block at the line (the text moved): look for the quote in every eligible block, in order.
    if (!block) note({ everywhere: true });
    const searched = block ? [block] : blocks();
    const runs = new Set(searched.flatMap(runsOf));
    const variants = [quote];
    const collapsed = quote.replace(/\s+/gu, " ");
    if (collapsed !== quote) variants.push(collapsed);
    if (!block) {
      // The text moved: place the thread only when the quote is long enough to be meaningful and
      // occurs exactly once; a short or repeated quote would land on an unrelated place.
      if (collapsed.trim().length < MIN_MOVED_QUOTE) return undefined;
      let total = 0;
      for (const run of runs) {
        for (const [from, to] of run.free) {
          const value = run.text.slice(from, to);
          for (const variant of variants) {
            let found = locate(value, variant, 0);
            if (!found) continue;
            while (found) {
              total += 1;
              found = locate(value, variant, found.index + found.length);
            }
            break;
          }
        }
      }
      if (total !== 1) return undefined;
    }
    for (const run of runs) {
      for (const [from, to] of run.free) {
        const value = run.text.slice(from, to);
        for (const variant of variants) {
          const found = locate(value, variant, 0);
          if (!found) continue;
          const offset = from + found.index;
          claim(run, offset, offset + found.length);
          return { kind: "mark", pieces: piecesOf(run, offset, offset + found.length) };
        }
      }
    }
    return undefined;
  };

  // A badge sits inside the block, or after it for the blocks that take none inside: skipped
  // content (code, diagrams, math, ...), tables, lists, details, images and rules. A thread of the
  // document names a range of lines: its first line that a block covers takes the badge.
  const badge = (thread: PageCommentThread): ThreadPlace | undefined => {
    const { line, endLine } = thread.anchor;
    let block = blockFor(line);
    for (let next = line + 1; !block && thread.source === "document"
      && next <= Math.min(endLine, line + MAX_BADGE_LINES); next += 1) block = blockFor(next);
    note({ block });
    if (!block) return undefined;
    return { kind: "badge", block, after: block.matches(SKIP) || NEXT_TO.has(block.tagName.toUpperCase()) };
  };

  // The threads of the document take their text first: their markers say exactly which.
  const ofTarget = { code: targeted, image: framed, diagram: pointed };
  const place = (thread: PageCommentThread): ThreadPlace | undefined => {
    current = thread;
    return thread.source === "document" && thread.orphaned !== true
      ? (thread.textRange ? dragged : thread.target ? ofTarget[thread.target.kind] : between)(thread) : undefined;
  };
  const ahead = threads.findIndex((thread) => thread.id === first);
  const claimed = ahead < 0 ? undefined : place(threads[ahead]!);
  const exact = threads.map((thread, index) => (index === ahead ? claimed : place(thread)));
  return threads.map((thread, index) => {
    current = thread;
    session?.visit?.(thread.id);
    return (thread.orphaned === true ? undefined
      : exact[index] ?? (thread.source === "document" ? undefined : highlight(thread)) ?? badge(thread))
      ?? { kind: "orphan" };
  });
}
