/**
 * The thread data the page receives from the host, and the check that keeps only well-formed
 * threads. Thread content comes from the document or from a file next to it and is untrusted.
 */
import { isImageTarget, type ImageTarget, MAX_IMAGE_FRAMES } from "../../core/comments/imageTarget";
import type { PostedDiagramTarget } from "../../core/comments/diagramTarget";

export interface PageCommentEntry {
  id: string;
  author: string;
  createdAt: string;
  body: string;
}

export interface PageCodeTarget {
  kind: "code";
  block: number;
  from?: number;
  to?: number;
}

/** The code target of a thread, when it has one. */
export const codeTarget = (thread: PageCommentThread): PageCodeTarget | undefined =>
  (thread.target?.kind === "code" ? thread.target : undefined);

export interface PageCommentThread {
  id: string;
  anchor: { line: number; endLine: number; quote: string; prefix: string; suffix: string };
  resolved: boolean;
  createdAt: string;
  comments: PageCommentEntry[];
  /**
   * T45: the host's verdict after re-anchoring. `true`: list in the Orphaned box without looking at
   * the page; `false`: the host placed the thread, so its lines are trusted and the page does not
   * search the quote elsewhere; absent: the page decides alone (T44 rules).
   */
  orphaned?: boolean;
  /** `document`: written in the Markdown file and placed between its markers, never by its quote. */
  source?: "document" | "json";
  /** Why a thread of the document is orphaned. */
  reason?: string;
  /**
   * The passage of a code block the thread comments on (its offsets in that block when it is found),
   * the frames of a picture, or an element of a diagram (its name in the drawing when it is found).
   */
  target?: PageCodeTarget | ImageTarget | PostedDiagramTarget;
  /** The passage or the element of the target is no longer there. */
  targetNotFound?: boolean;
  /** A thread without a target whose markers wrap one picture and nothing else: frames can narrow it. */
  wrapsOnePicture?: true;
  /** A thread without a target whose markers wrap one diagram and nothing else: it can take an element. */
  wrapsOneDiagram?: true;
  /** The target can be set; `codeBlock`: the markers wrap a code block no other block holds. */
  retarget?: "codeBlock" | "innerCodeBlock" | "content" | "text";
  /** The thread's ID as the host knows it, when the page keys it otherwise (an ID used twice). */
  hostId?: string;
  /**
   * Set by the page, never by the host: the passage of a text thread being dragged or waiting for the
   * host's answer, in the units of `textUnits.ts` of its block. The plan takes it instead of the markers.
   */
  textRange?: { block: Element; from: number; to: number };
}

export const MAX_TEXT = 10000;
const MAX_THREADS = 1000;
const MAX_COMMENTS = 200;
const RETARGETS: readonly unknown[] = ["codeBlock", "innerCodeBlock", "content", "text"];

const text = (value: unknown): string => (typeof value === "string" ? value.slice(0, MAX_TEXT) : "");

const codeTargetOf = (value: unknown): PageCodeTarget | undefined => {
  if (!value || typeof value !== "object") return undefined;
  const { kind, block, from, to } = value as { kind?: unknown; block: number; from: number; to: number };
  if (kind !== "code" || !Number.isSafeInteger(block) || block < 1) return undefined;
  const found = Number.isSafeInteger(from) && Number.isSafeInteger(to) && from >= 0 && to > from;
  return { kind, block, ...(found ? { from, to } : {}) };
};

// A copy with only the fields of a picture target, checked like the one of a thread block.
const imageTargetOf = (value: unknown): ImageTarget | undefined => {
  if (!value || typeof value !== "object") return undefined;
  const { kind, image, src, picture, frames } = value as Partial<Record<keyof ImageTarget, unknown>>;
  if (kind !== "image" || !Array.isArray(frames) || frames.length > MAX_IMAGE_FRAMES) return undefined;
  const target = {
    kind,
    image,
    ...(src === undefined ? {} : { src }),
    ...(picture === undefined ? {} : { picture }),
    frames: frames.map((frame) => {
      const { x, y, width, height } = (frame ?? {}) as Record<string, unknown>;
      return { x, y, width, height };
    }),
  };
  return isImageTarget(target) ? target : undefined;
};

const DIAGRAM_ELEMENTS: readonly unknown[] = ["box", "arrow", "subgraph"];

// A copy with only the fields of a diagram target.
const diagramTargetOf = (value: unknown): PostedDiagramTarget | undefined => {
  if (!value || typeof value !== "object") return undefined;
  const { kind, diagram, element, name } = value as Partial<PostedDiagramTarget>;
  if (kind !== "diagram" || !Number.isSafeInteger(diagram) || diagram! < 1 || !DIAGRAM_ELEMENTS.includes(element)) return undefined;
  const found = typeof name === "string" && name !== "" && name.length <= MAX_TEXT;
  return { kind, diagram: diagram!, element: element!, ...(found ? { name } : {}) };
};

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-001
// Keeps only well-formed threads, as fresh objects (the host validated them already).
export const sanitize = (value: unknown): PageCommentThread[] => {
  if (!Array.isArray(value)) return [];
  const result: PageCommentThread[] = [];
  const keys = new Set<string>();
  for (const raw of value.slice(0, MAX_THREADS)) {
    if (!raw || typeof raw !== "object" || typeof raw.id !== "string" || raw.id === "") continue;
    const anchor = raw.anchor;
    if (!anchor || !Number.isSafeInteger(anchor.line) || anchor.line < 1) continue;
    if (!Array.isArray(raw.comments)) continue;
    const comments: PageCommentEntry[] = [];
    for (const comment of raw.comments.slice(0, MAX_COMMENTS)) {
      if (!comment || typeof comment !== "object") continue;
      comments.push({
        id: text(comment.id),
        author: text(comment.author),
        createdAt: text(comment.createdAt),
        body: text(comment.body),
      });
    }
    const id = text(raw.id);
    // Two thread blocks can carry one ID: each gets its own entry, and both name the ID they have.
    let key = id;
    for (let copy = 2; keys.has(key); copy += 1) key = `${id}#${copy}`;
    keys.add(key);
    const target = codeTargetOf(raw.target) ?? imageTargetOf(raw.target) ?? diagramTargetOf(raw.target);
    result.push({
      id: key,
      ...(key === id ? {} : { hostId: id }),
      ...(raw.source === "document" || raw.source === "json" ? { source: raw.source } : {}),
      ...(typeof raw.reason === "string" && raw.reason !== "" ? { reason: text(raw.reason) } : {}),
      anchor: {
        line: anchor.line,
        endLine: Number.isSafeInteger(anchor.endLine) && anchor.endLine >= anchor.line ? anchor.endLine : anchor.line,
        quote: text(anchor.quote),
        prefix: text(anchor.prefix),
        suffix: text(anchor.suffix),
      },
      resolved: raw.resolved === true,
      createdAt: text(raw.createdAt),
      comments,
      ...(typeof raw.orphaned === "boolean" ? { orphaned: raw.orphaned } : {}),
      ...(target ? { target } : {}),
      ...(target && raw.targetNotFound === true ? { targetNotFound: true } : {}),
      ...(RETARGETS.includes(raw.retarget) ? { retarget: raw.retarget } : {}),
      ...(!target && raw.wrapsOnePicture === true ? { wrapsOnePicture: true as const } : {}),
      ...(!target && raw.wrapsOneDiagram === true ? { wrapsOneDiagram: true as const } : {}),
    });
  }
  return result;
};

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-009
// Where a quote sits in a text node. The quote has its whitespace collapsed, the node keeps the line
// breaks of a wrapped source paragraph: a whitespace run of the quote matches any run of the node.
export const locate = (value: string, variant: string, from: number): { index: number; length: number } | undefined => {
  const words = variant.split(/\s+/u).filter((word) => word !== "");
  const source = words.map((word) => word.replace(/[\\^$.*+?()[\]{}|]/gu, "\\$&")).join("\\s+");
  const pattern = new RegExp(source, "gu");
  pattern.lastIndex = from;
  const match = words.length > 0 ? pattern.exec(value) : null;
  return match ? { index: match.index, length: match[0].length } : undefined;
};
