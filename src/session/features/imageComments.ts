/**
 * The frames of a review thread on a picture, on the host side: a new thread, and a change of the
 * frames of a thread. The page names the picture by its rank (in an element of the page, or between
 * the markers) and by the address it shows; the host finds that picture in the open text and writes
 * the address as the source writes it and the rank between the markers.
 */

import { type CommentSelection, planImageTarget, type ThreadComment } from "../../core/comments/inFileFormat";
import { isUnreadableFile } from "../../core/comments/commentFailures";
import { CANNOT_PLACE_COMMENT, planNewThread, type SourceRange } from "../../core/comments/inFilePlacement";
import { readShownPictures, readThreadSource, type TopBlock, topLevelBlocks } from "../../core/comments/inFileSource";
import { editableThread } from "../../core/comments/inFileThreads";
import { type ImageRetarget, type ImageTargetRequest, isInside, sameFrame } from "../../core/comments/imageTarget";
import { canonicalAddress, type ShownPicture, writtenAddress } from "../../core/comments/shownPictures";
import { applyTextEdits, sourceLines, type TextEdit } from "../../core/edits/textEdit";
import { definedReferences, imageOrAutolinkEnd } from "../../core/mapping/rawCopyInline";
import * as path from "../../core/path/hostPath";
import type { MystRenderContext } from "../../core/render/mystRenderer";
import { resourcePathPart, resourceReferenceSuffix } from "../../core/security/resource-policy";
import type { FileSystem } from "../../host-api/fileSystem";
import { DOCUMENT_CHANGED, type PlannedComment } from "./documentComments";

/** What the preview knows about the addresses its page shows. */
export interface ShownAddresses {
  files: Pick<FileSystem, "realpath">;
  documentPath: string;
  /** The file each address of the page loads (`webview.resources`). */
  resources: ReadonlyMap<string, string>;
}

/** Whether the page shows the address `src` for what the source writes as `url`. */
async function shows({ files, documentPath, resources }: ShownAddresses, src: string, url: string): Promise<boolean> {
  const file = resources.get(src);
  // An address the page keeps as written (data:) is compared as it is.
  if (file === undefined) return canonicalAddress(src) === canonicalAddress(url);
  if (!src.endsWith(resourceReferenceSuffix(url))) return false;
  try {
    return await files.realpath(path.resolve(path.dirname(documentPath), canonicalAddress(resourcePathPart(url)))) === file;
  } catch (error) {
    // A picture that may not be read is said as such; one that is not there is not the one asked for.
    if (isUnreadableFile(error)) throw error;
    return false;
  }
}

async function isRequested(
  addresses: ShownAddresses,
  request: Pick<ImageTargetRequest, "src" | "picture">,
  picture: Pick<ShownPicture, "url" | "others" | "svg">,
): Promise<boolean> {
  if (request.picture === "svg") return picture.svg === true;
  if (picture.svg) return false;
  let unreadable: { error: unknown } | undefined;
  for (const url of [picture.url!, ...(picture.others ?? [])]) {
    try {
      if (await shows(addresses, request.src!, url)) return true;
    } catch (error) {
      unreadable = { error };
    }
  }
  if (unreadable) throw unreadable.error;
  return false;
}

const PICTURE_START = /!\[|<img(?=[\s/>])/giu;

/**
 * The source span of the Markdown or HTML that writes the picture of rank `rank` of the text from
 * `from` to `to`, when that text writes each of its `count` pictures once.
 */
function writtenSpan(source: string, from: number, to: number, rank: number, count: number): SourceRange | undefined {
  const defines = definedReferences(source);
  const spans: SourceRange[] = [];
  for (const { index } of source.slice(from, to).matchAll(PICTURE_START)) {
    const start = from + index;
    if (start < (spans.at(-1)?.end ?? 0)) continue;
    const length = imageOrAutolinkEnd(source.slice(start, to), 0, defines);
    if (length > 0) spans.push({ kind: "offsets", start, end: start + length });
  }
  return spans.length === count ? spans[rank] : undefined;
}

/** What two pictures with the same frames cannot be told apart by. */
const identity = (picture: ShownPicture): string => picture.svg ? "svg" : `url:${canonicalAddress(picture.url!)}`;

/**
 * The source span that writes `picture`, one of the `pictures` of `source`, by its block; none for a
 * directive and an SVG picture, which take no marker inside a line.
 */
function inlineSpan(
  source: string,
  blocks: readonly TopBlock[],
  pictures: readonly ShownPicture[],
  picture: ShownPicture,
): SourceRange | undefined {
  if (picture.svg || picture.directive) return undefined;
  const block = blocks.filter((one) => one.line <= picture.line).at(-1);
  if (!block) return undefined;
  const written = pictures
    .filter((one) => one.line >= block.line && one.line <= block.endLine)
    .sort((left, right) => left.line - right.line);
  const lines = sourceLines(source);
  return writtenSpan(
    source, lines.start(block.line), lines.end(Math.min(block.endLine, lines.count - 1)), written.indexOf(picture), written.length,
  );
}

/** What writes a shown picture: its own characters where they can be told, and the lines of its block. */
export interface WrittenPicture {
  picture: ShownPicture;
  span?: SourceRange;
  /** 1-based, inclusive. */
  lines: { start: number; end: number };
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-084
/** The pictures of `source` with what writes each, in the order the page counts them. */
export async function writtenPictures(source: string): Promise<WrittenPicture[]> {
  const pictures = await readShownPictures(source);
  const blocks = await topLevelBlocks(source);
  return pictures.map((picture) => {
    const block = blocks.filter((one) => one.line <= picture.line).at(-1);
    const span = inlineSpan(source, blocks, pictures, picture);
    const end = Math.max(picture.line, block?.endLine ?? picture.line);
    return { picture, ...(span ? { span } : {}), lines: { start: (block?.line ?? picture.line) + 1, end: end + 1 } };
  });
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-069
/**
 * The edits of a new thread on the picture `request` names in `source`: its markers around the
 * picture (around the whole block for an SVG picture, a directive or where no inline marker keeps
 * the page) and the target with the address
 * as written and the rank between those markers. `stale`: the page made the request on an older text;
 * it is then trusted only for an address the document shows once.
 */
export async function planImageThread(
  addresses: ShownAddresses,
  source: string,
  request: ImageTargetRequest,
  thread: { id: string; resolved: boolean; comments: readonly ThreadComment[] },
  stale: boolean,
  context?: MystRenderContext,
): Promise<PlannedComment> {
  const pictures = await readShownPictures(source);
  // The pictures of the lines of the page's element, in the order the page counts them.
  const inElement = pictures
    .map((picture, index) => ({ picture, index }))
    .filter(({ picture }) => picture.line >= request.line - 1 && picture.line <= request.endLine - 1)
    .sort((left, right) => left.picture.line - right.picture.line);
  const chosen = inElement[request.image - 1];
  if (!chosen || !await isRequested(addresses, request, chosen.picture)) return { refused: DOCUMENT_CHANGED };
  const { picture } = chosen;
  if (stale && pictures.filter((other) => identity(other) === identity(picture)).length > 1) {
    return { refused: DOCUMENT_CHANGED };
  }
  const lines = sourceLines(source);
  const at = (line: number): number => Math.min(line, lines.count - 1);
  const address = picture.svg
    ? { picture: "svg" as const }
    : { src: writtenAddress(source, picture.url!, lines.start(at(picture.line)), lines.end(at(request.endLine - 1))) };
  /** The thread with its markers at `placed`, when they hold the picture. */
  const around = async (placed: SourceRange | CommentSelection): Promise<PlannedComment> => {
    const plan = (image: number) => planNewThread(source, placed, {
      ...thread, target: { kind: "image", image, ...address, frames: request.frames },
    }, context);
    const read = async (edits: readonly TextEdit[]) =>
      (await readThreadSource(applyTextEdits(source, edits))).threads.find((one) => one.id === thread.id);
    const provisional = await plan(1);
    if ("refused" in provisional) return provisional;
    const before = (await read(provisional.edits))?.picturesBefore;
    const rank = before === undefined ? 0 : chosen.index - before + 1;
    if (rank < 1) return { refused: CANNOT_PLACE_COMMENT };
    const planned = rank === 1 ? provisional : await plan(rank);
    if ("refused" in planned) return planned;
    // The markers must hold the picture they name.
    return (await read(planned.edits))?.pictureFound ? planned : { refused: CANNOT_PLACE_COMMENT };
  };
  const span = inlineSpan(source, await topLevelBlocks(source), pictures, picture);
  const inLine = span && await around(span);
  if (inLine && !("refused" in inLine)) return inLine;
  return around({ kind: "block", line: picture.line + 1, endLine: picture.line + 1 });
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-075
/**
 * The edit that gives the thread `threadId` the frames of `sent`, written into its `<target>` alone:
 * on the picture of its found target, on a picture between its markers when that target is not found,
 * or, with no target, on the one picture its markers wrap. A frame the target holds is written as it
 * stands; another one must lie inside the picture. Else the refusal, and no edit.
 */
export async function planImageRetarget(
  addresses: ShownAddresses,
  source: string,
  threadId: string,
  sent: ImageRetarget,
): Promise<PlannedComment> {
  const changed = { refused: DOCUMENT_CHANGED };
  const thread = editableThread((await readThreadSource(source)).threads, threadId);
  if (thread === undefined) return changed;
  if ("refused" in thread) return thread;
  const stored = thread.target;
  // A thread on a code passage or on an element of a diagram never takes a frame.
  if (thread.reason || (stored && stored.kind !== "image")) return changed;
  const found = stored !== undefined && thread.pictureFound === true;
  // The frames of a found target never leave their picture.
  if (found && sent.image !== stored.image) return changed;
  const picture = stored ? thread.pictures?.[sent.image - 1] : sent.image === 1 ? thread.lonePicture : undefined;
  if (!picture || !await isRequested(addresses, sent, picture)) return changed;
  const kept = [...stored?.frames ?? []];
  for (const frame of sent.frames) {
    const at = kept.findIndex((one) => sameFrame(one, frame));
    if (at >= 0) kept.splice(at, 1);
    else if (!isInside(frame, sent)) return changed;
  }
  const address = picture.svg
    ? { picture: "svg" as const }
    : { src: found ? stored.src! : writtenAddress(source, picture.url!, thread.starts[0]!.start, thread.ends[0]!.start) };
  const edits = planImageTarget(source, thread.block, stored, {
    kind: "image", image: sent.image, ...address, frames: sent.frames,
  });
  const written = (await readThreadSource(applyTextEdits(source, edits))).threads.find((one) => one.id === threadId);
  return written?.pictureFound ? { edits, change: { thread, kind: "retarget" } } : changed;
}
