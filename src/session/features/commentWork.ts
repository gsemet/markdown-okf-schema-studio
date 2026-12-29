/**
 * Where the comment work of a preview runs: in the render worker when the host has one, on this
 * thread otherwise (`runCommentJob`, the same function). The host keeps the thread reads the answers
 * bring, so a text read once is not read again, and a text without a thread comment is never asked.
 * An element of a diagram file is the exception: its file can change while the text does not, so such
 * threads are asked again, with what the job needs to read the file.
 */

import {
  type CommentJob,
  type CommentJobPriority,
  type CommentJobResult,
  type CommentJobResults,
  type CommentView,
  runCommentJob,
} from "../../core/comments/commentJobs";
import type { PagePassage } from "../../core/comments/commentPassage";
import { dependsOnFiles, withoutFileElements } from "../../core/comments/diagramFileElements";
import { keepThreadRead, knownThreadRead, type ThreadSource } from "../../core/comments/inFileSource";
import type { PlannedComment } from "../../core/comments/plannedComment";
import { applyTextEdits } from "../../core/edits/textEdit";
import type { PreviewManager } from "../previewManager";
import type { PreviewSession } from "../previewSession";
import { placementInputOf } from "./placementContext";

/** The comment work of one preview that is not finished. */
export interface CommentWork {
  /** Aborted when the preview closes: what still waits then ends without a message. */
  readonly closed: AbortController;
  /** The listing of the threads that is asked and not answered, with the text and the render it reads for. */
  listing?: { text: string; stage: unknown; read: Promise<ThreadSource>; controller: AbortController };
}

export const createCommentWork = (): CommentWork => ({ closed: new AbortController() });

// @implements_req SwRS-MDOKFSTUDIO-WORK-004
/** Drops the listing that reads another text than `text`: a waiting one never runs. */
export function dropStaleListing(work: CommentWork, text: string): void {
  const { listing } = work;
  if (!listing || listing.text === text) return;
  work.listing = undefined;
  listing.controller.abort();
}

// @implements_req SwRS-MDOKFSTUDIO-WORK-004
/** The preview closed: its waiting comment work ends. */
export function closeCommentWork(work: CommentWork): void {
  work.closed.abort();
  work.listing?.controller.abort();
  work.listing = undefined;
}

// @implements_req SwRS-MDOKFSTUDIO-WORK-004
/** Runs `job` where the renders of this host run. */
function run<Job extends CommentJob>(
  manager: PreviewManager,
  job: Job,
  priority: CommentJobPriority,
  signal: AbortSignal,
): Promise<CommentJobResult<Job>> {
  const worker = manager.host.previewRenderer?.comments;
  return worker ? worker(job, priority, signal) : runCommentJob(job, manager.host.files);
}

async function askThreads(
  manager: PreviewManager,
  preview: PreviewSession,
  source: string,
  priority: CommentJobPriority,
  signal: AbortSignal,
): Promise<ThreadSource> {
  const view = preview.stage ? { view: commentViewOf(preview) } : {};
  const read = await run(manager, { kind: "read", source, ...view }, priority, signal);
  keepThreadRead(source, withoutFileElements(read));
  return read;
}

/**
 * The threads of `source`, for an action of the reader: who they are and what they say. The elements
 * of diagram files may be missing: a page is told the threads by `toldThreads` or `listThreads`.
 */
export async function readThreads(manager: PreviewManager, preview: PreviewSession, source: string): Promise<ThreadSource> {
  return knownThreadRead(source) ?? askThreads(manager, preview, source, "action", preview.comments.work.closed.signal);
}

/** The kept read of `source`, when it says all there is to tell a page. */
function keptForTheReader(source: string): ThreadSource | undefined {
  const known = knownThreadRead(source);
  return known && !dependsOnFiles(known) ? known : undefined;
}

/** The threads of `source`, for the update that follows an action. */
export async function toldThreads(manager: PreviewManager, preview: PreviewSession, source: string): Promise<ThreadSource> {
  return keptForTheReader(source) ?? askThreads(manager, preview, source, "action", preview.comments.work.closed.signal);
}

/**
 * The threads of `source`, for a listing: it runs after a waiting render and after any action. A new
 * text drops the listing that waits for another one; the same text asked again joins it.
 */
export async function listThreads(manager: PreviewManager, preview: PreviewSession, source: string): Promise<ThreadSource> {
  const { work } = preview.comments;
  dropStaleListing(work, source);
  const known = keptForTheReader(source);
  if (known) return known;
  const { stage } = preview;
  if (work.listing) {
    const joined = work.listing;
    const read = await joined.read;
    // Read for an older render, a file it found an element in may have changed since.
    if (joined.stage === stage || !dependsOnFiles(read)) return read;
    return listThreads(manager, preview, source);
  }
  const controller = new AbortController();
  if (work.closed.signal.aborted) controller.abort();
  const read = askThreads(manager, preview, source, "listing", controller.signal);
  const listing = { text: source, stage, read, controller };
  work.listing = listing;
  try {
    return await read;
  } finally {
    if (work.listing === listing) work.listing = undefined;
  }
}

/** What a job that plans needs of the preview; the preview shows a page when an action is planned. */
function commentViewOf(preview: PreviewSession): CommentView {
  const render = placementInputOf(preview);
  return {
    ...(render ? { render } : {}),
    documentPath: preview.stage!.activeDocumentPath,
    resources: preview.webview?.resources ?? new Map<string, string>(),
  };
}

/** The jobs that plan, without what the preview adds to them. */
type PlanJob = Exclude<CommentJob, { kind: "read" | "locate" }>;
type Asked<Job> = Job extends CommentJob ? Omit<Job, "view"> : never;

/** Plans one comment action on the text `job.source`. */
export async function planComment(
  manager: PreviewManager,
  preview: PreviewSession,
  job: Asked<PlanJob>,
): Promise<PlannedComment> {
  const asked = { ...job, view: commentViewOf(preview) } as PlanJob;
  const result = await run(manager, asked, "action", preview.comments.work.closed.signal);
  if ("refused" in result) return result;
  const { after, ...planned } = result;
  // The listing that follows the write finds the read of the text it writes.
  if (after) keepThreadRead(applyTextEdits(job.source, planned.edits), after);
  return planned;
}

/** Where the passage of a comment box is in `source`, a text the box was not opened on. */
export function locateComment(
  manager: PreviewManager,
  preview: PreviewSession,
  source: string,
  box: { text?: string; files?: Readonly<Record<string, string>> } | undefined,
  passage: PagePassage,
): Promise<CommentJobResults["locate"]> {
  const job = {
    kind: "locate" as const,
    source,
    passage,
    ...(box?.text !== undefined ? { held: box.text } : {}),
    ...(box?.files ? { files: box.files } : {}),
    view: commentViewOf(preview),
  };
  return run(manager, job, "action", preview.comments.work.closed.signal);
}
