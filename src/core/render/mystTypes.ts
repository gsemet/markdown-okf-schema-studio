/**
 * The public types of the MyST renderer: its context (includes, diagrams, globs), result and
 * diagnostics.
 */

import type { BoundedTextRead } from "../security/resource-policy";
import type { RenderedHtmlChunk } from "./incrementalRender";

/** A problem the renderer reports for the preview's diagnostics. */
export interface RenderDiagnostic {
  /** Set for MyST extension warnings; every other diagnostic gets the pipeline's default code. */
  code?: string;
  message: string;
  line?: number;
  severity: "warning" | "error";
}

/**
 * The rendered HTML, the diagnostics, the files the render read (to re-render when they change),
 * and the PlantUML include bases it wrote.
 */
export interface MystRenderResult {
  html: string;
  /** Present when incremental chunked rendering ran; lets downstream stages sanitize per chunk. */
  htmlChunks?: readonly RenderedHtmlChunk[];
  diagnostics: RenderDiagnostic[];
  dependencies: string[];
  /**
   * The values of the `data-plantuml-base` attributes the renderer wrote: the files whose folder
   * the `!include` lines of a diagram resolve in. Raw HTML of the document adds none.
   */
  plantUmlBases: string[];
}

/** A value, or the promise of it: the file reads of a render are asynchronous (the `FileSystem` port). */
export type MaybePromise<T> = T | Promise<T>;

/** A file an `{include}` read: its path and text. */
export interface MystIncludeSource {
  path: string;
  source: string;
}

/** What a render may read besides the document: included files, diagram files, toctree globs. */
export interface MystRenderContext {
  sourcePath?: string;
  resolveInclude: (request: string, sourcePath: string) => MaybePromise<MystIncludeSource | undefined>;
  /**
   * Reads the diagram file of `{uml} path.puml` (and of `{plantuml} path.puml` without a body)
   * under the rules of `{include}`, with the reason of a refusal. Unset: `resolveInclude` is used
   * and every refusal reads as a missing file.
   */
  readDiagramFile?: (request: string, sourcePath: string) => MaybePromise<BoundedTextRead>;
  /**
   * Lists the documents a `{toctree}` glob entry matches, as requests relative to the source
   * document's folder (any order). Unset: glob entries show as missing.
   */
  listDocuments?: (pattern: string, sourcePath: string) => MaybePromise<string[]>;
  /**
   * MyST extensions the document's Sphinx project enables, when that is known for certain.
   * Set: syntax that needs a missing extension is reported as a warning (rendering is unchanged).
   * Unset: no check.
   */
  enabledMystExtensions?: ReadonlySet<string>;
  /**
   * The prefixes of the HTML comments that stay hidden beside the tool comments, normalized (see
   * `SourceRenderInput.hiddenComments`). Unset: none.
   */
  hiddenComments?: readonly string[];
}
