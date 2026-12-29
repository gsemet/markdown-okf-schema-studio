/**
 * The comment work that parses the whole document, as jobs of plain data: reading the threads of a
 * text, and planning a comment action with the check of where its markers go. A session runs them
 * where its source renders run (the render worker), so the host thread stays free, and in place where
 * no worker can run: the same function, the same answer. Nothing here writes.
 */

import { applyTextEdits, type TextEdit } from "../edits/textEdit";
import type { CommentBoxPlace } from "../protocol/commentMessages";
import type { PageMessageOf } from "../protocol/pageToHost";
import { createMystRenderContext } from "../render/mystRenderContext";
import type { RenderFiles, SourceRenderInput } from "../render/renderPipeline";
import { MAX_THREADS, type CommentThread } from "./commentModel";
import {
  type HeldPassageText,
  type NewComment,
  type PagePassage,
  placeOf,
  type PlanEnvironment,
  planPassage,
} from "./commentPassage";
import { findFileElements } from "./diagramFileElements";
import { planImageRetarget } from "./imageComments";
import { planJsonMove } from "./inFileMove";
import { readThreadSource, type ThreadSource } from "./inFileSource";
import type { PlannedComment } from "./plannedComment";
import { planCodeRetarget, planDiagramRetarget } from "./targetPlans";
import { planTextRetarget } from "./textComments";
import { classifyCreate } from "./threadCreateChange";
import { classifyMove } from "./threadMoveChange";
import type { ThreadChangeUpdate } from "./threadChangeUpdate";
import { classifyThreadChange } from "./threadOnlyChange";

/** What a job that plans needs of the preview. */
export interface CommentView {
  /** What the shown page was rendered with; absent: no page is shown. */
  render?: Omit<SourceRenderInput, "text">;
  documentPath: string;
  /** The file each address of the page loads. */
  resources: ReadonlyMap<string, string>;
}

export type CommentJob =
  /** The thread comments of a text and the threads they make; `view`: to find the elements in diagram files. */
  | { kind: "read"; source: string; view?: CommentView }
  /** A new thread on the passage the page selected. */
  | { kind: "create"; source: string; passage: PagePassage; thread: NewComment; held: HeldPassageText; view: CommentView }
  /**
   * Where the passage of a new-comment box is in the text shown; `held`: the text the box was opened
   * on, `files`: the diagram files drawn then.
   */
  | {
    kind: "locate";
    source: string;
    passage: PagePassage;
    held?: string;
    files?: Readonly<Record<string, string>>;
    view: CommentView;
  }
  /** Another target, or other ends, for a thread. */
  | {
    kind: "retarget";
    source: string;
    threadId: string;
    target: PageMessageOf<"previewCommentRetarget">["target"];
    /** The page asked on another text. */
    stale: boolean;
    view: CommentView;
  }
  /** A thread of the comments file, written into the document. */
  | { kind: "move"; source: string; thread: CommentThread; view: CommentView };

/**
 * The plan of a comment action: the edits, what the page applies in place when it can (`update`), and
 * the thread read of the text the edits write (`after`), so the host does not read it again.
 */
export type PlanJobResult =
  | { refused: string; conflict?: true }
  | { edits: readonly TextEdit[]; update?: ThreadChangeUpdate; after?: ThreadSource };

export interface CommentJobResults {
  read: ThreadSource;
  create: PlanJobResult;
  locate: { place: CommentBoxPlace } | { conflict: true; reason: string };
  retarget: PlanJobResult;
  move: PlanJobResult;
}

export type CommentJobResult<Job extends CommentJob = CommentJob> = CommentJobResults[Job["kind"]];

/** A person's action runs before a waiting render, a listing of the threads after it. */
export type CommentJobPriority = "action" | "listing";

/** The turn of a waiting job, lowest first: a person's action, then a render (no priority), then a listing. */
export function jobRank(priority?: CommentJobPriority): number {
  if (priority === undefined) return 1;
  return priority === "action" ? 0 : 2;
}

/**
 * Runs comment jobs where the renders run. An abort of `signal` rejects the job as canceled: a
 * waiting one never runs, and a running one ends in the worker, which is never stopped for it.
 */
export type CommentJobRunner = <Job extends CommentJob>(
  job: Job,
  priority: CommentJobPriority,
  signal?: AbortSignal,
) => Promise<CommentJobResult<Job>>;

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-076
/**
 * What tells the page to show the change of `planned` on `source` without a render: undefined when
 * only a render shows it.
 */
export function threadUpdate(source: string, planned: Extract<PlannedComment, { edits: unknown }>): ThreadChangeUpdate | undefined {
  const { edits, change, rendered, moved } = planned;
  if (change) return classifyThreadChange({ before: source, edits, thread: change.thread, kind: change.kind });
  if (!rendered) return planned.update;
  return moved ? classifyMove({ before: source, edits, rendered }) : classifyCreate({ before: source, edits, rendered });
}

/** The answer of a planner of `source`, without the pages its check rendered. */
async function answerOf(source: string, planned: PlannedComment): Promise<PlanJobResult> {
  if ("refused" in planned) return planned;
  const { edits } = planned;
  const update = threadUpdate(source, planned);
  return {
    edits,
    ...(update ? { update } : {}),
    ...(edits.length > 0 ? { after: await readThreadSource(applyTextEdits(source, edits)) } : {}),
  };
}

function environmentOf(view: CommentView, files: RenderFiles): PlanEnvironment {
  return {
    addresses: () => ({ files, documentPath: view.documentPath, resources: view.resources }),
    context: () => Promise.resolve(view.render ? createMystRenderContext(view.render, files) : undefined),
  };
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-015
async function create(job: Extract<CommentJob, { kind: "create" }>, files: RenderFiles): Promise<PlanJobResult> {
  const { source, passage, thread, held } = job;
  if ((await readThreadSource(source)).threads.length >= MAX_THREADS) return { refused: "the document holds too many threads." };
  const planned = await planPassage(environmentOf(job.view, files), source, passage, thread, held);
  return "planned" in planned ? answerOf(source, planned.planned) : planned;
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-085
async function locate(
  job: Extract<CommentJob, { kind: "locate" }>,
  files: RenderFiles,
): Promise<CommentJobResults["locate"]> {
  const { source, passage, held, files: drawn } = job;
  // The plan a Save would make, on a thread that is never written.
  const planned = await planPassage(environmentOf(job.view, files), source, passage, { id: "t_00000000", resolved: false, comments: [] }, {
    ...(held !== undefined ? { text: held } : {}),
    ...(drawn ? { files: drawn } : {}),
    stale: true,
  });
  return "planned" in planned ? { place: placeOf(source, planned.passage) } : { conflict: true, reason: planned.refused };
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-064
// @implements_req SwRS-MDOKFSTUDIO-REVIEW-075
async function retarget(job: Extract<CommentJob, { kind: "retarget" }>, files: RenderFiles): Promise<PlanJobResult> {
  const { source, threadId, target, stale } = job;
  const env = environmentOf(job.view, files);
  if (target.kind === "image") return answerOf(source, await planImageRetarget(env.addresses(), source, threadId, target));
  if (target.kind === "text") {
    return answerOf(source, await planTextRetarget(source, threadId, target, stale, await env.context()));
  }
  if (target.kind === "diagram") {
    return answerOf(source, await planDiagramRetarget(source, threadId, target, await env.context()));
  }
  return answerOf(source, await planCodeRetarget(source, threadId, target));
}

async function read(job: Extract<CommentJob, { kind: "read" }>, files: RenderFiles): Promise<ThreadSource> {
  const threads = await readThreadSource(job.source);
  return job.view ? findFileElements(job.source, threads, await environmentOf(job.view, files).context()) : threads;
}

async function run(job: CommentJob, files: RenderFiles): Promise<CommentJobResult> {
  switch (job.kind) {
    case "read": return read(job, files);
    case "create": return create(job, files);
    case "locate": return locate(job, files);
    case "retarget": return retarget(job, files);
    case "move": return answerOf(job.source, await planJsonMove(job.source, job.thread, await environmentOf(job.view, files).context()));
  }
}

/** Runs one comment job on this thread, reading files from `files`. */
export function runCommentJob<Job extends CommentJob>(job: Job, files: RenderFiles): Promise<CommentJobResult<Job>> {
  return run(job, files) as Promise<CommentJobResult<Job>>;
}
