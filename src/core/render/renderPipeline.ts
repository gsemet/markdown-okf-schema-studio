import * as path from "../path/hostPath";

import { shownBlankLines } from "../mapping/blankRuns";
import { wholeRenderedHtml } from "./chunkedContent";
import type { GlobFiles } from "./documentGlob";
import type { RenderedHtmlChunk } from "./incrementalRender";
import { loadEngine } from "./mystEngine";
import { renderMyst, RenderDiagnostic } from "./mystRenderer";
import {
  renderPlantUmlDiagrams,
  type PlantUmlRenderResult,
} from "./plantUmlRenderer";
import type { PlantUmlProcesses } from "./plantUmlHost";
import type { PlantUmlEngine } from "../configuration/plantUmlConfiguration";
import { enabledMystExtensionsFor, type ConfFiles } from "../myst/confLocator";
import type { PolicyFiles } from "../security/resource-policy";
import { createMystRenderContextWithPolicy } from "./mystRenderContext";

/** The file access of a render: the policy's real paths and reads, the glob's listings, the `conf.py` lookup. */
export type RenderFiles = PolicyFiles & GlobFiles & ConfFiles;

/** The document to render, as the host's text document gives it. */
export interface PreviewDocument {
  uri: { scheme: string; fsPath: string };
  languageId: string;
  version?: number;
  getText(): string;
}

/** A render diagnostic with its code and the file and column it points at. */
export interface PreviewDiagnostic extends RenderDiagnostic {
  code: string;
  file?: string;
  column?: number;
  value?: string;
}

/**
 * Describes the document a rendered result belongs to.
 *
 * Kept as a distinct object because scroll-sync messages are matched against the exact
 * document identity, version, and request that produced the HTML currently on screen.
 */
export interface RenderStage {
  activeDocumentPath: string;
  activeDocumentIdentity: string;
  /** The revision of the document text the stage was made from (see `RenderOptions.revision`). */
  activeDocumentRevision: number;
  requestId: number;
  /** Base directory for resolving relative assets; the document's own folder. */
  outputDirectory: string;
  /** Buffer text at render time, reused by frontmatter analysis. */
  sourceText: string;
  dependencies: readonly string[];
  /** The texts of the diagram files the render drew (see `SourceRenderOutput.diagramFiles`). */
  diagramFiles?: Readonly<Record<string, string>>;
  /** The PlantUML include bases the render wrote (see `MystRenderResult.plantUmlBases`). */
  plantUmlBases: readonly string[];
  /**
   * The MyST extensions the render of this stage used (see `SourceRenderInput.enabledMystExtensions`):
   * the placement check of a new comment renders with these, not with a `conf.py` read again.
   */
  enabledMystExtensions?: readonly string[];
  /**
   * The list of hidden comments the render of this stage used (see `SourceRenderInput.hiddenComments`):
   * the placement check of a new comment renders with it, not with the setting read again.
   */
  hiddenComments?: readonly string[];
  sourceOrigins: ReadonlyMap<string, string>;
  diagnostics: PreviewDiagnostic[];
  dispose(): void;
}

/** What one render produced: the stage, the HTML and the deferred PlantUML work. */
export interface RenderResult {
  stage: RenderStage;
  /**
   * The whole page HTML. For a chunked render it is joined on the first read: a keystroke reads
   * `htmlChunks`, and copies a result with {@link withStage}, never with an object spread.
   */
  readonly html: string;
  /** Optional rendered chunks (without blank-runs marker) for incremental sanitization. */
  htmlChunks?: readonly RenderedHtmlChunk[];
  /** Optional trailing blank-runs marker HTML paired with `htmlChunks`. */
  blankRunsHtml?: string;
  resolvePlantUml: () => Promise<PlantUmlRenderResult>;
  /** The engine this render was made for: `builtin` pages load the bundled engine. */
  plantUmlEngine: PlantUmlEngine;
  diagnostics: PreviewDiagnostic[];
  latencyMs: number;
  /**
   * How long the MyST render itself took (ms), as the source renderer measured it: without the
   * engine load or a worker start. Undefined for a render the test override made.
   */
  renderMs?: number;
}

/** The inputs of one render. */
export interface RenderOptions {
  document: PreviewDocument;
  /**
   * The revision of the document text, as the host's document store gives it (see
   * `src/host-api/documentStore.ts`); the stage carries it as `activeDocumentRevision`. Callers
   * without a store may omit it (0).
   */
  revision?: number;
  workspaceRoot: string;
  /** Where the render reads files from (includes, diagram files, globs, `conf.py`, PlantUML includes). */
  files: RenderFiles;
  /**
   * Restricted reads (no workspace folder, or Restricted Mode; editing is not affected): includes and resources are
   * narrowed (no home folder or file-system root, no dot-directory). Omitted: full reads.
   */
  restrictedReads?: boolean;
  requestId: number;
  documentIdentity?: string;
  signal?: AbortSignal;
  isWorkspaceTrusted: () => boolean;
  allowUntrusted?: boolean;
  plantUmlJarPath?: string;
  /**
   * What the `jar` engine runs the jar or the executable with, and reads the jar through. Omitted
   * (a host without `capabilities.processes`): the diagrams are reported unavailable.
   */
  plantUmlProcesses?: PlantUmlProcesses;
  /** The prefixes of the HTML comments that get no chip (see `SourceRenderInput.hiddenComments`). */
  hiddenComments?: readonly string[];
  /**
   * `builtin`: the diagrams stay placeholders for the engine bundled into the webview, and
   * `resolvePlantUml` reports nothing (no process, no file read). `jar`: the host renders them
   * through `plantUmlJarPath` or `plantuml` on PATH, in a trusted workspace only. Omitted: `jar`,
   * the behaviour of callers that predate the built-in engine; the extension always passes it.
   */
  plantUmlEngine?: PlantUmlEngine;
  /**
   * Renders the source text to HTML: a host may run it off its main thread (a worker) and stop it
   * when `signal` aborts. Omitted: `renderPreviewSource`, in-process. The test override wins.
   */
  renderSource?: SourceRenderer;
}

/**
 * The inputs of the source render, plain data only: they cross a thread boundary as they are.
 */
export interface SourceRenderInput {
  text: string;
  /** The absolute path of the document. */
  documentPath: string;
  workspaceRoot: string;
  restrictedReads: boolean;
  /**
   * The MyST extensions the governing `conf.py` enables (see `enabledMystExtensionsFor`), looked
   * up by the caller so a worker never holds a stale `conf.py` cache. Undefined: unknown.
   */
  enabledMystExtensions?: readonly string[];
  /**
   * `preview.hiddenComments`, normalized: the prefixes of the HTML comments that stay hidden beside
   * the tool comments. Undefined: none. Every cache of rendered output keys on it.
   */
  hiddenComments?: readonly string[];
}

/** What the source render produced, plain data only. */
export interface SourceRenderOutput {
  /** The page HTML. Absent when `htmlChunks` is there: the chunks are not sent a second time. */
  html?: string;
  /** Optional rendered chunks (without blank-runs marker) for incremental sanitization. */
  htmlChunks?: readonly RenderedHtmlChunk[];
  /** Optional trailing blank-runs marker HTML paired with `htmlChunks`. */
  blankRunsHtml?: string;
  /** The security diagnostics of the resource policy, then the renderer's, with code and file. */
  diagnostics: PreviewDiagnostic[];
  /** The files the render read (includes, diagram files). */
  dependencies: string[];
  /** The texts of the files the previewed document itself names for a diagram or a chart, by path as written. */
  diagramFiles?: Readonly<Record<string, string>>;
  /** The PlantUML include bases the render wrote (see `MystRenderResult.plantUmlBases`). */
  plantUmlBases: string[];
  /** How long the MyST render took (ms), without loading the engine or starting a thread. */
  renderMs?: number;
}

/** Renders one source; rejects with `RenderCanceledError` when `signal` stopped it. */
export type SourceRenderer = (input: SourceRenderInput, signal?: AbortSignal) => Promise<SourceRenderOutput>;

/** Thrown when the workspace is untrusted and the render is not allowed there. */
export class WorkspaceTrustError extends Error {
  public constructor() {
    super("The MyST preview is disabled until the workspace is trusted.");
    this.name = "WorkspaceTrustError";
  }
}

/** Thrown when a newer edit cancelled the render. */
export class RenderCanceledError extends Error {
  public constructor() {
    super("The MyST render was canceled because a newer edit arrived.");
    this.name = "RenderCanceledError";
  }
}

/** A failed render, with the stage and the diagnostics that explain it. */
export class RenderError extends Error {
  public readonly diagnostics: PreviewDiagnostic[];
  public readonly stage: RenderStage;

  public constructor(message: string, stage: RenderStage, diagnostics: PreviewDiagnostic[]) {
    super(message);
    this.name = "RenderError";
    this.stage = stage;
    this.diagnostics = diagnostics;
  }
}

/** Test hook: replaces the MyST render of a source. */
export type RenderOverride = (source: string) => Promise<{ html: string; diagnostics?: PreviewDiagnostic[] }>;

let renderOverride: RenderOverride | undefined;
let testDelayMs = 0;

/** Test hook: sets or clears the render override. */
export function setRenderOverrideForTests(override: RenderOverride | undefined): void {
  renderOverride = override;
}

/** Test hook: delays every render by `delayMs` milliseconds. */
export function setRenderDelayForTests(delayMs: number): void {
  testDelayMs = Math.max(0, delayMs);
}

/** Test hook: removes the override and the delay. */
export function resetRenderHooksForTests(): void {
  renderOverride = undefined;
  testDelayMs = 0;
}

function createStage(options: RenderOptions, diagnostics: PreviewDiagnostic[]): RenderStage {
  const documentPath = path.resolve(options.document.uri.fsPath);
  return {
    activeDocumentPath: documentPath,
    activeDocumentIdentity: options.documentIdentity ?? documentPath,
    activeDocumentRevision: options.revision ?? 0,
    requestId: options.requestId,
    outputDirectory: path.dirname(documentPath),
    sourceText: options.document.getText(),
    dependencies: [],
    plantUmlBases: [],
    // @implements_req SwRS-MDOKFSTUDIO-REVIEW-024
    ...(options.hiddenComments?.length ? { hiddenComments: [...options.hiddenComments] } : {}),
    sourceOrigins: new Map([[documentPath, documentPath]]),
    diagnostics,
    // Nothing is written to disk, so there is nothing to clean up.
    dispose: () => undefined,
  };
}

// @implements_req SwRS-MDOKFSTUDIO-PREVIEW-006
/**
 * The source render, in-process: MyST to HTML under the preview's resource policy (includes,
 * diagram files and toctree globs are read through it). Plain data in and out, so a worker thread
 * runs the same function (`src/node-services/renderWorker.ts`).
 */
export async function renderPreviewSource(
  input: SourceRenderInput,
  files: RenderFiles,
): Promise<SourceRenderOutput> {
  const { context, policy: resourcePolicy } = createMystRenderContextWithPolicy(input, files);
  // What the page is drawn from: an element of a diagram file is followed from it (REVIEW-084).
  const drawn = new Map<string, string>();
  const { readDiagramFile } = context;
  const recording: typeof context = readDiagramFile ? {
    ...context,
    readDiagramFile: async (request, sourcePath) => {
      const read = await readDiagramFile(request, sourcePath);
      if (read.ok && sourcePath === context.sourcePath) drawn.set(request, read.source);
      return read;
    },
  } : context;
  // The first render loads the engine; that time is not the render's.
  await loadEngine();
  const started = performance.now();
  const rendered = await renderMyst(input.text, recording);
  const diagnostics: PreviewDiagnostic[] = resourcePolicy.diagnostics.map((securityDiagnostic) => ({
    message: securityDiagnostic.message,
    severity: "warning",
    code: securityDiagnostic.code,
    file: input.documentPath,
    value: securityDiagnostic.value,
  }));
  for (const diagnostic of rendered.diagnostics) {
    diagnostics.push({ ...diagnostic, code: diagnostic.code === "myst-extension" ? diagnostic.code : "myst-diagnostic", file: input.documentPath });
  }
  const blankRunsHtml = blankRunsMarker(input.text);
  return {
    // @implements_req SwRS-MDOKFSTUDIO-WORK-015
    ...(rendered.htmlChunks
      ? { htmlChunks: rendered.htmlChunks, blankRunsHtml }
      : { html: rendered.html + blankRunsHtml }),
    diagnostics,
    dependencies: rendered.dependencies,
    ...(drawn.size > 0 ? { diagramFiles: Object.fromEntries(drawn) } : {}),
    plantUmlBases: rendered.plantUmlBases,
    renderMs: performance.now() - started,
  };
}

// @implements_req SwRS-MDOKFSTUDIO-EDIT-049
/**
 * The hidden element that tells the page where the shown blank lines of the document are (the ranges
 * of `shownBlankLines`, sorted by line), as `line-endLine` pairs, `L-L` for one line (empty when there
 * is none). It is the last element of the content: the page reads it only there,
 * so authored content cannot forge a run.
 */
export function blankRunsMarker(text: string): string {
  const value = shownBlankLines(text).map((run) => `${run.line}-${run.endLine}`).join(" ");
  return `<div hidden data-okf-blank-runs="${value}"></div>`;
}

// @implements_req SwRS-MDOKFSTUDIO-PREVIEW-001
// @implements_req SwRS-MDOKFSTUDIO-DIAG-007
// @implements_req SwRS-MDOKFSTUDIO-WORK-010
// @implements_req SwRS-MDOKFSTUDIO-TRUST-004
/**
 * Renders the active document to HTML in-process.
 *
 * No workspace staging, no subprocess, and no temporary files: the buffer text is the
 * only input, which is what lets the preview keep up with typing.
 */
export async function renderPreviewDocument(options: RenderOptions): Promise<RenderResult> {
  if (!options.allowUntrusted && !options.isWorkspaceTrusted()) {
    throw new WorkspaceTrustError();
  }
  // The host-neutral clock (`globalThis.performance`): Node, browsers and webviews all provide it.
  const started = performance.now();
  const diagnostics: PreviewDiagnostic[] = [];
  const deferredController = new AbortController();
  const abortDeferred = (): void => deferredController.abort();
  options.signal?.addEventListener("abort", abortDeferred, { once: true });
  const stage = createStage(options, diagnostics);
  const originalDispose = stage.dispose;
  stage.dispose = (): void => {
    deferredController.abort();
    options.signal?.removeEventListener("abort", abortDeferred);
    originalDispose();
  };
  let html: string | undefined;
  let htmlChunks: readonly RenderedHtmlChunk[] | undefined;
  let blankRunsHtml: string | undefined;
  const wholeHtml = (): string => html ??= wholeRenderedHtml({ htmlChunks, blankRunsHtml });
  let renderMs: number | undefined;
  let resolvePlantUml: () => Promise<PlantUmlRenderResult> = () => Promise.resolve({
    diagrams: [],
    diagnostics: [],
  });
  // @implements_req SwRS-MDOKFSTUDIO-WORK-057
  // A render whose request was already given up never starts.
  if (options.signal?.aborted) {
    stage.dispose();
    throw new RenderCanceledError();
  }
  try {
    if (renderOverride) {
      const rendered = await renderOverride(options.document.getText());
      html = rendered.html;
      for (const diagnostic of rendered.diagnostics ?? []) {
        diagnostics.push({ ...diagnostic, code: diagnostic.code === "myst-extension" ? diagnostic.code : "myst-diagnostic", file: stage.activeDocumentPath });
      }
    } else {
      const enabled = await enabledMystExtensionsFor(options.files, stage.activeDocumentPath, options.workspaceRoot);
      if (enabled) stage.enabledMystExtensions = [...enabled];
      const rendered = await (options.renderSource ?? ((input) => renderPreviewSource(input, options.files)))({
        text: options.document.getText(),
        documentPath: stage.activeDocumentPath,
        workspaceRoot: options.workspaceRoot,
        restrictedReads: options.restrictedReads === true,
        ...(enabled ? { enabledMystExtensions: [...enabled] } : {}),
        ...(stage.hiddenComments ? { hiddenComments: stage.hiddenComments } : {}),
      }, options.signal);
      html = rendered.html;
      htmlChunks = rendered.htmlChunks;
      blankRunsHtml = rendered.blankRunsHtml;
      renderMs = rendered.renderMs;
      stage.dependencies = rendered.dependencies;
      if (rendered.diagramFiles) stage.diagramFiles = rendered.diagramFiles;
      stage.plantUmlBases = rendered.plantUmlBases;
      diagnostics.push(...rendered.diagnostics);
    }
    if (!renderOverride && options.plantUmlEngine !== "builtin") {
      let plantUmlPromise: Promise<PlantUmlRenderResult> | undefined;
      resolvePlantUml = (): Promise<PlantUmlRenderResult> => {
        plantUmlPromise ??= renderPlantUmlDiagrams(wholeHtml(), {
          jarPath: options.plantUmlJarPath,
          processes: options.plantUmlProcesses,
          environment: options.plantUmlProcesses?.environment,
          platform: options.plantUmlProcesses?.platform,
          workspaceRoot: options.workspaceRoot,
          trusted: options.isWorkspaceTrusted(),
          files: options.files,
          restrictedReads: options.restrictedReads === true,
          signal: deferredController.signal,
        }).catch((error: unknown) => ({
          diagrams: [],
          diagnostics: [{
            message: error instanceof Error ? error.message : String(error),
            severity: "warning" as const,
          }],
        }));
        return plantUmlPromise;
      };
    }
  } catch (error) {
    if (error instanceof RenderCanceledError || options.signal?.aborted) {
      stage.dispose();
      throw new RenderCanceledError();
    }
    // A thrown value with no message (undefined, null) gives an empty message, so the host shows its
    // fallback; a thrown string or object keeps its text.
    throw new RenderError(
      error instanceof Error ? error.message : error === undefined || error === null ? "" : String(error),
      stage,
      diagnostics,
    );
  }

  if (testDelayMs > 0) {
    await new Promise((resolve) => setTimeout(resolve, testDelayMs));
  }

  if (options.signal?.aborted) {
    throw new RenderCanceledError();
  }

  return {
    stage,
    get html(): string {
      return wholeHtml();
    },
    ...(htmlChunks ? { htmlChunks, blankRunsHtml } : {}),
    resolvePlantUml,
    plantUmlEngine: options.plantUmlEngine ?? "jar",
    diagnostics,
    latencyMs: performance.now() - started,
    ...(renderMs === undefined ? {} : { renderMs }),
  };
}

/**
 * A copy of `result` with another stage, `html` still unread: an object spread would call its getter
 * and join the chunks.
 */
export function withStage(result: RenderResult, stage: RenderStage): RenderResult {
  return Object.defineProperties({}, {
    ...Object.getOwnPropertyDescriptors(result),
    stage: { value: stage, enumerable: true, writable: true, configurable: true },
  }) as RenderResult;
}
