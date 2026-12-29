/**
 * The preview renderer port: where a host runs the source render of a preview (MyST to HTML), and
 * the comment work that parses the whole document. The VS Code host runs both in a worker thread
 * (`src/node-services/renderWorker.ts`), so a long parse leaves the extension host free, and an
 * aborted render stops at once. A host without one does the work in-process (`renderPreviewSource`,
 * `runCommentJob`).
 */

import type { CommentJobRunner } from "../core/comments/commentJobs";
import type { SourceRenderer } from "../core/render/renderPipeline";

/** Runs source renders for the previews of one activation. */
export interface PreviewRenderer {
  /** Renders one source; an abort of `signal` stops the render and rejects it as canceled. */
  readonly render: SourceRenderer;
  /**
   * Runs comment jobs on the thread that renders, a person's action before a waiting render and a
   * listing after it; absent: the session runs them on its own thread.
   */
  readonly comments?: CommentJobRunner;
  /** Gets ready for the first render (a thread with its engine loaded) without rendering. */
  warm(): void;
  /**
   * Says whether at least one preview is visible, at each change. A renderer that releases an idle
   * thread keeps it while one is.
   */
  setAnyPreviewVisible?(visible: boolean): void;
  /** Stops the renders and the comment jobs in flight and releases the threads. */
  dispose(): void;
}
