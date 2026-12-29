/**
 * The passage of a new comment made on an older text: where it is in the current one, and the edits
 * of the thread there. A comment job follows the passage of the four kinds of comment (text, whole block,
 * passage of code, picture), then runs the planner of the kind; today's rule for an older render
 * stays as the second chance. Nothing here writes.
 */

import { type CodeTarget, findCodeTarget } from "./codeTarget";
import { followDiagramPassage, followFileDiagram } from "./diagramPassage";
import type { DiagramTarget } from "./diagramTarget";
import { followCodeTarget, type FollowFailure, followLines, followRange, followSelection } from "./followPassage";
import type { CommentSelection, ThreadComment } from "./inFileFormat";
import { CANNOT_PLACE_COMMENT, onlyPassage, planNewThread, type SourceRange } from "./inFilePlacement";
import type { ImageTargetRequest } from "./imageTarget";
import { lineOf, type RawNode, type RawScan, scanSource } from "../mapping/rawCopyScan";
import { applyTextEdits } from "../edits/textEdit";
import {
  COMMENT_PASSAGE_CHANGED_ALERT,
  COMMENT_PASSAGE_UNSURE_ALERT,
  type CommentBoxPlace,
} from "../protocol/commentMessages";
import { type MystRenderContext, renderMyst } from "../render/mystRenderer";
import { DOCUMENT_CHANGED, type PlannedComment } from "./plannedComment";
import { drawnDiagramFiles } from "./shownCode";
import { placedDiagramRank, placedTargetBlock, standsOnElement } from "./targetPlans";
import { planImageThread, type ShownAddresses, type WrittenPicture, writtenPictures } from "./imageComments";

/** The passage a comment is about: what the page selected, and the code, the frames or the element inside it. */
export interface Passage {
  selection: CommentSelection | SourceRange;
  target?: CodeTarget | ImageTargetRequest | DiagramTarget;
}

/** A passage as the page sends it. */
export type PagePassage = Passage & { selection: CommentSelection };

/** What planning a thread on a passage needs from the preview. */
export interface PlanEnvironment {
  addresses: () => ShownAddresses;
  context: () => Promise<MystRenderContext | undefined>;
}

/** The new thread, without its target: the passage names it. */
export interface NewComment {
  id: string;
  resolved: boolean;
  comments: readonly ThreadComment[];
}

/** The text the passage was selected on, when the host holds it. */
export interface HeldPassageText {
  text?: string;
  /** The diagram files that render drew, by their path as written. */
  files?: Readonly<Record<string, string>>;
  /** Without that text: the page read the passage on another text, which today's rule must allow. */
  stale: boolean;
}

export type PassagePlan =
  | { planned: Exclude<PlannedComment, { refused: string }>; passage: Passage }
  | { refused: string; conflict?: true };

/** The code blocks of a scanned text, in order. */
const codeNodes = (scan: RawScan): RawNode[] => scan.nodes.filter((node) => ["fence", "code", "icode"].includes(node.kind));

/**
 * The source offsets of the passage `target` names in the code block `node`: undefined unless the
 * block holds it at its positions.
 */
function codeSpan(source: string, scan: RawScan, node: RawNode, target: CodeTarget): SourceRange | undefined {
  const first = node.firstLine + node.openLines;
  const last = node.closeLine === undefined ? node.lastLine : node.closeLine - 1;
  const text = (line: number): string => {
    const info = scan.lines[line]!;
    return source.slice(info.start + info.textFrom, info.end);
  };
  const content = Array.from({ length: Math.max(0, last - first + 1) }, (_, index) => text(first + index));
  if (!findCodeTarget(content.join("\n"), target)?.exact) return undefined;
  const offset = (line: number, characters: number): number => {
    const info = scan.lines[line]!;
    return info.start + info.textFrom + [...text(line)].slice(0, characters).join("").length;
  };
  return {
    kind: "offsets",
    start: offset(first + target.start.line - 1, target.start.column - 1),
    end: offset(first + target.end.line - 1, target.end.column),
  };
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-084
/**
 * A passage of code, whose selection is the whole blocks around it: the passage itself is followed,
 * so that another line of its block may change, then its positions in the block are counted again.
 */
function followCodePassage(
  oldText: string,
  newText: string,
  selection: Extract<CommentSelection, { kind: "block" }>,
  target: CodeTarget,
): Passage | FollowFailure {
  const scan = scanSource(oldText);
  const inside = codeNodes(scan).filter((node) => node.firstLine >= selection.line - 1 && node.firstLine < selection.endLine);
  const spans = inside.map((node) => codeSpan(oldText, scan, node, target));
  const found = spans.flatMap((span, index) => span ? [index] : []);
  const rank = spans[target.block - 1] ? target.block - 1 : found.length === 1 ? found[0]! : -1;
  const from = spans[rank];
  if (!from) return "doubtful";
  const to = followRange(oldText, newText, from);
  if (typeof to === "string") return to;
  const moved = followCodeTarget(oldText, newText, from, to, target);
  const current = scanSource(newText);
  const line = lineOf(current, to.start);
  const node = codeNodes(current).filter((one) => one.firstLine <= line && line <= one.lastLine).at(-1);
  if (!moved || !node) return "doubtful";
  return {
    selection: {
      kind: "block",
      line: selection.line + node.firstLine - inside[rank]!.firstLine,
      endLine: selection.endLine + node.lastLine - inside[rank]!.lastLine,
    },
    target: moved,
  };
}

/** The pictures of the lines `line..endLine` (1-based), in the order the page counts them. */
const picturesIn = (pictures: readonly WrittenPicture[], line: number, endLine: number): WrittenPicture[] => pictures
  .filter(({ picture }) => picture.line >= line - 1 && picture.line <= endLine - 1)
  .sort((left, right) => left.picture.line - right.picture.line);

/** A picture: what writes it, its address included, is followed, then its lines and rank are read again. */
async function followPicture(oldText: string, newText: string, request: ImageTargetRequest): Promise<Passage | FollowFailure> {
  const before = await writtenPictures(oldText);
  const chosen = picturesIn(before, request.line, request.endLine)[request.image - 1];
  if (!chosen) return "doubtful";
  const after = await writtenPictures(newText);
  let found: WrittenPicture | undefined;
  if (chosen.span) {
    const moved = followRange(oldText, newText, chosen.span);
    if (typeof moved === "string") return moved;
    found = after.find(({ span }) => span?.start === moved.start && span.end === moved.end);
  } else {
    const moved = followLines(oldText, newText, chosen.lines);
    if (typeof moved === "string") return moved;
    const peers = (all: readonly WrittenPicture[], start: number) => all.filter((one) => !one.span && one.lines.start === start);
    found = peers(after, moved.start)[peers(before, chosen.lines.start).indexOf(chosen)];
  }
  if (!found) return "doubtful";
  const at = found.picture.line + 1;
  const shift = found.picture.line - chosen.picture.line;
  const line = Math.max(1, Math.min(request.line + shift, at));
  const endLine = Math.max(request.endLine + shift, at);
  const image = picturesIn(after, line, endLine).indexOf(found) + 1;
  return { selection: { kind: "block", line, endLine }, target: { ...request, line, endLine, image } };
}

/** Where the passage selected on `oldText` is in `newText`. */
async function follow(oldText: string, newText: string, passage: PagePassage): Promise<Passage | FollowFailure> {
  const { selection, target } = passage;
  if (target?.kind === "image") return followPicture(oldText, newText, target);
  if (target?.kind === "diagram") {
    return selection.kind === "block" ? followDiagramPassage(oldText, newText, selection, target) : "doubtful";
  }
  if (target && selection.kind === "block") return followCodePassage(oldText, newText, selection, target);
  const moved = followSelection(oldText, newText, selection);
  if (typeof moved === "string") return moved;
  if (!target) return { selection: moved.selection };
  const code = moved.passage && followCodeTarget(oldText, newText, moved.passage.old, moved.passage.new, target);
  return code ? { selection: moved.selection, target: code } : "doubtful";
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-015
/**
 * A new thread on an element of a diagram: the markers go around the blocks of the selection, and
 * the element must stand at its positions in the diagram of that rank between them.
 */
async function planElementThread(
  source: string,
  selection: CommentSelection | SourceRange,
  comment: NewComment,
  target: DiagramTarget,
  context: MystRenderContext | undefined,
): Promise<PlannedComment> {
  let placed = await planNewThread(source, selection, { ...comment, target }, context);
  if (!("edits" in placed)) return placed;
  const diagram = await placedDiagramRank(source, placed.edits, comment.id, target, context);
  if (diagram < 1) return { refused: DOCUMENT_CHANGED };
  if (diagram !== target.diagram) {
    placed = await planNewThread(source, selection, { ...comment, target: { ...target, diagram } }, context);
    if (!("edits" in placed)) return placed;
  }
  const written = applyTextEdits(source, placed.edits);
  return await standsOnElement(written, comment.id, { ...target, diagram }, context) ? placed : { refused: DOCUMENT_CHANGED };
}

/** Where the passage of an element of a diagram file is, when the file or the document changed. */
async function followFile(
  env: PlanEnvironment,
  held: HeldPassageText,
  source: string,
  { selection, target }: PagePassage,
): Promise<Passage | FollowFailure | undefined> {
  if (held.text === undefined || target?.kind !== "diagram" || selection.kind !== "block") return undefined;
  return followFileDiagram(held.text, source, selection, target, {
    ...(held.files ? { held: held.files } : {}),
    // Taken from a render of the document: its folders, size and include budget, and no other way.
    read: async (path) => {
      const context = await env.context();
      return context ? drawnDiagramFiles((await renderMyst(source, context)).html).get(path) : undefined;
    },
  });
}

/**
 * The planner of the kind of comment, on a passage given as it stands in `source`. `stale`: the
 * passage was read on another text, so it is only trusted where its exact text is still found at its
 * lines and nowhere else; it never moves to another passage.
 */
async function planAt(
  env: PlanEnvironment,
  source: string,
  { selection, target }: Passage,
  comment: NewComment,
  stale: boolean,
): Promise<PlannedComment> {
  const context = await env.context();
  if (target?.kind === "image") return planImageThread(env.addresses(), source, target, comment, stale, context);
  // A selection of whole blocks read on another text is not trusted, as for a passage of code.
  if (target?.kind === "diagram") {
    return stale ? { refused: DOCUMENT_CHANGED } : planElementThread(source, selection, comment, target, context);
  }
  const thread = { ...comment, target };
  let placed = await planNewThread(source, selection, thread, context);
  if (stale && selection.kind !== "offsets" && !(placed.exact && onlyPassage(source, selection))) {
    return { refused: DOCUMENT_CHANGED };
  }
  // The text of a code target must be at its positions in that block of the document today.
  if (thread.target && "edits" in placed) {
    const block = await placedTargetBlock(source, placed.edits, thread.id, context);
    if (block === undefined) return { refused: DOCUMENT_CHANGED };
    if (block !== thread.target.block) {
      placed = await planNewThread(source, selection, { ...thread, target: { ...thread.target, block } }, context);
    }
  }
  return placed;
}

/** A refusal of a planner: what the document's content causes is a conflict, with its own alert. */
function refusal(reason: string): PassagePlan {
  if (reason === DOCUMENT_CHANGED) return { refused: COMMENT_PASSAGE_UNSURE_ALERT, conflict: true };
  return { refused: reason, ...(reason === CANNOT_PLACE_COMMENT ? { conflict: true as const } : {}) };
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-084
/**
 * The edits of a new thread on the passage the page selected, as it stands in `source` today. The
 * texts are compared only when the document, or the diagram file of the element, changed since the
 * passage was selected. Refused, the answer says why: the passage changed, or its place is in doubt.
 */
export async function planPassage(
  env: PlanEnvironment,
  source: string,
  passage: PagePassage,
  comment: NewComment,
  held: HeldPassageText,
): Promise<PassagePlan> {
  const answer = (planned: PlannedComment, at: Passage): PassagePlan =>
    "refused" in planned ? refusal(planned.refused) : { planned, passage: at };
  const ofFile = await followFile(env, held, source, passage);
  if (held.text === undefined || (ofFile === undefined && held.text === source)) {
    return answer(await planAt(env, source, passage, comment, held.text === undefined && held.stale), passage);
  }
  const followed = ofFile ?? await follow(held.text, source, passage);
  let first: PlannedComment | undefined;
  if (typeof followed !== "string") {
    first = await planAt(env, source, followed, comment, false);
    if (!("refused" in first)) return { planned: first, passage: followed };
  }
  // What today's rule accepts stays accepted.
  const today = await planAt(env, source, passage, comment, true);
  if (!("refused" in today)) return { planned: today, passage };
  if (first && "refused" in first) return refusal(first.refused);
  return {
    refused: followed === "changed" ? COMMENT_PASSAGE_CHANGED_ALERT : COMMENT_PASSAGE_UNSURE_ALERT,
    conflict: true,
  };
}

/** Where `passage` is in `source`, for the page to anchor and draw its box. */
export function placeOf(source: string, { selection, target }: Passage): CommentBoxPlace {
  if (selection.kind === "offsets") {
    const scan = scanSource(source);
    return {
      line: lineOf(scan, selection.start) + 1,
      endLine: lineOf(scan, Math.max(selection.start, selection.end - 1)) + 1,
      ...(target ? { target } : {}),
    };
  }
  const [line, endLine] = target?.kind === "image" ? [target.line, target.endLine]
    : selection.kind === "block" ? [selection.line, selection.endLine]
      : [selection.start.line, Math.max(selection.end.line, selection.end.endLine)];
  return { line, endLine: Math.max(line, endLine), selection, ...(target ? { target } : {}) };
}
