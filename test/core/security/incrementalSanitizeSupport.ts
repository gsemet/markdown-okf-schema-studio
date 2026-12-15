/**
 * Shared harness of the incremental sanitization tests: the same rendered chunks go through
 * `rewriteSphinxHtmlChunks` (the per-chunk path, with its cache) and through `rewriteSphinxHtml` (the
 * full path, one parse of the whole page), under the same context, and everything the two return is
 * compared: the page, the opening tag of the content container, the diagnostics, the resources the
 * sanitizer asked for and the math styles.
 */

import * as assert from "node:assert/strict";

import { classifyPreviewReference } from "../../../src/core/navigation/previewNavigation";
import type { RenderedHtmlChunk } from "../../../src/core/render/incrementalRender";
import { typesetMathInTree } from "../../../src/core/render/mathRenderer";
import {
  type HtmlRewriteContext,
  type HtmlRewriteResult,
  type ResolvedResource,
  rewriteSphinxHtml,
} from "../../../src/core/security/html-sanitizer";
import {
  type ChunkedRewriteResult,
  rewriteSphinxHtmlChunks,
} from "../../../src/core/security/incrementalSanitize";
import { createPreviewResourcePolicy, type PolicyFiles, type ResourcePolicy } from "../../../src/core/security/resource-policy";

const EMPTY_FILES: PolicyFiles = {
  realpath: async (target) => target,
  stat: async () => ({ kind: "other", size: 0 }),
  readFile: async () => new Uint8Array(),
  caseInsensitivePaths: false,
};

/** True when the caller is the sanitizer working on a chunk, false when the cache checks a stored answer. */
function askedBySanitizer(): boolean {
  const limit = Error.stackTraceLimit;
  Error.stackTraceLimit = 60;
  const stack = new Error().stack ?? "";
  Error.stackTraceLimit = limit;
  return stack.includes("sanitizeHtmlFragment");
}

type Navigation = ReturnType<HtmlRewriteContext["resolveNavigation"]>;

/** What a run of the sanitizer may depend on, and what a test may change between two runs. */
export interface RunOptions {
  /** The images the policy lets through, by request. */
  images?: ReadonlyMap<string, ResolvedResource>;
  /** The nonce of the page. */
  nonce?: string;
  /** The resource policy object of the context (restricted reads or not). */
  policy?: ResourcePolicy;
  /** The answer to a link; the preview's own classification by default. */
  navigation?: (request: string) => Navigation;
  /** The source file and document id the blocks are numbered for. */
  source?: { readonly sourceFile: string; readonly documentId: string };
  /** The root the resources are resolved against. */
  outputRoot?: string;
}

/** What one run asked of its context. */
interface RunSpies {
  /** The links the sanitizer resolved, in order: a cached chunk resolves none. */
  readonly navigations: string[];
  /** The resources it resolved, as the page builder records them (uri to path). */
  readonly resources: Map<string, string>;
}

export function createPolicy(restricted = false): ResourcePolicy {
  return createPreviewResourcePolicy(EMPTY_FILES, "/workspace", "/workspace", restricted);
}

function createRun(options: RunOptions): { context: HtmlRewriteContext; spies: RunSpies } {
  const spies: RunSpies = { navigations: [], resources: new Map() };
  const context: HtmlRewriteContext = {
    outputRoot: options.outputRoot ?? "/workspace",
    policy: options.policy ?? createPolicy(),
    nonce: options.nonce ?? "test-nonce",
    sourceMapping: options.source ?? { sourceFile: "/workspace/doc.md", documentId: "doc-1" },
    resolveResource: (request) => {
      const resolved = options.images?.get(request);
      if (resolved) spies.resources.set(resolved.uri, resolved.path);
      return resolved;
    },
    resolveNavigation: (request) => {
      // A cache hit asks again to check the answer; only a chunk that is sanitized asks from the sanitizer.
      if (askedBySanitizer()) spies.navigations.push(request);
      if (options.navigation) return options.navigation(request);
      const reference = classifyPreviewReference(request);
      return reference.kind === "relative" || reference.kind === "wiki"
        ? { kind: "deferred", value: reference.value }
        : reference;
    },
    skipCombinedHtml: false,
  };
  return { context, spies };
}

/** An image the policy lets through. */
export function image(request: string): [string, ResolvedResource] {
  return [request, { path: `/workspace/${request}`, uri: `webview://${request}` }];
}

/** The two results of one pair of runs, and what each asked of its context. */
export interface Outcome {
  readonly chunked: ChunkedRewriteResult | undefined;
  readonly full: HtmlRewriteResult;
  readonly fullMathStyles: ReadonlyMap<string, string> | undefined;
  readonly chunkedSpies: RunSpies;
  readonly fullSpies: RunSpies;
}

/**
 * Sanitizes the chunks both ways. The per-chunk path keeps its cache between two calls (a test
 * clears it when it wants a cold run); the full path has none.
 */
export function sanitizeBothWays(
  chunks: readonly RenderedHtmlChunk[],
  blankRunsHtml: string,
  options: RunOptions = {},
): Outcome {
  const chunkedRun = createRun(options);
  const chunked = rewriteSphinxHtmlChunks(
    chunks,
    blankRunsHtml,
    chunkedRun.context,
    (fragment) => typesetMathInTree(fragment)?.styles,
  );
  const fullRun = createRun(options);
  let fullMath: ReadonlyMap<string, string> | undefined;
  const whole = chunks.map((chunk) => chunk.html).join("\n") + blankRunsHtml;
  const full = rewriteSphinxHtml(whole, {
    ...fullRun.context,
    transformTree: (document, hints) => {
      if (hints?.hasMath !== false) fullMath = typesetMathInTree(document)?.styles;
    },
  });
  return { chunked, full, fullMathStyles: fullMath, chunkedSpies: chunkedRun.spies, fullSpies: fullRun.spies };
}

function sorted(map: ReadonlyMap<string, string>): Array<[string, string]> {
  return [...map.entries()].sort(([a], [b]) => a.localeCompare(b));
}

/** Fails unless the per-chunk result is the full result in everything a page is made of. */
export function assertSamePage(outcome: Outcome, label: string): void {
  const { chunked, full } = outcome;
  assert.ok(chunked, `${label}: the incremental path was taken`);
  assert.ok(chunked.parts && full.parts, `${label}: both results describe a content container`);
  assert.equal(chunked.parts.content, full.parts.content, `${label}: page content`);
  assert.equal(chunked.parts.openingTag, full.parts.openingTag, `${label}: opening tag`);
  assert.equal(
    chunked.parts.shell.replace(chunked.parts.token, "@TOKEN@"),
    full.parts.shell.replace(full.parts.token, "@TOKEN@"),
    `${label}: shell`,
  );
  assert.equal(chunked.html, full.html, `${label}: whole page`);
  assert.deepEqual(chunked.diagnostics, full.diagnostics, `${label}: security diagnostics`);
  assert.deepEqual(sorted(outcome.chunkedSpies.resources), sorted(outcome.fullSpies.resources), `${label}: resources`);
  assert.deepEqual(
    sorted(chunked.mathStyles ?? new Map()),
    sorted(outcome.fullMathStyles ?? new Map()),
    `${label}: math styles`,
  );
}

/** The numbers of the sections whose link the incremental run resolved (the chunks it sanitized again). */
export function sanitizedSections(outcome: Outcome): number[] {
  const numbers = new Set<number>();
  for (const request of outcome.chunkedSpies.navigations) {
    const match = /^#heading-(\d+)$/u.exec(request);
    if (match) numbers.add(Number(match[1]));
  }
  return [...numbers].sort((a, b) => a - b);
}
