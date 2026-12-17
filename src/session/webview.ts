import * as path from "../core/path/hostPath";

import type { AssetResolver } from "../host-api/assetResolver";
import { type FrontmatterResult } from "../core/frontmatter/okfFrontmatter";
import { renderPropertiesTable } from "../core/frontmatter/propertiesTable";
import { createContentSecurityPolicy, createNonce, createStandaloneContentSecurityPolicy } from "../core/security/csp";
import {
  PREVIEW_ACCESSIBILITY_CSS,
  PREVIEW_THEME_CSS,
  previewContentWidthCss,
} from "../core/preview/previewStyles";
import { assetPlaceholder } from "../core/preview/standalonePage";
import { withStandaloneTheme } from "../core/preview/standaloneTheme";
import { renderPreviewStickyHeadings, renderPreviewToolbar } from "../core/preview/previewToolbar";
import {
  injectContentSecurityPolicy,
  rewriteSphinxHtml,
  ResolvedResource,
} from "../core/security/html-sanitizer";
import {
  joinChunkedContent,
  rewriteSphinxHtmlChunks,
  type SanitizedChunkSummary,
} from "../core/security/incrementalSanitize";
import type { RenderedHtmlChunk } from "../core/render/incrementalRender";
import {
  createPreviewResourcePolicy,
  type PolicyFiles,
  type ResourceRequest,
  resourceReferenceSuffix,
  SecurityDiagnostic,
} from "../core/security/resource-policy";
import {
  injectPlantUmlDiagrams,
  PlantUmlDiagramRender,
} from "../core/render/plantUmlRenderer";
import {
  type PreviewRuntimeContext,
  RUNTIME_CONTEXT_ATTRIBUTE,
  serializeRuntimeContext,
} from "../core/protocol/bootContext";
import { mathHeadAssets, type MathTypesetting, typesetMathInTree } from "../core/render/mathRenderer";
import { shellKeyOf } from "../core/preview/pageDescription";
import { type PartedPage } from "../core/preview/pageParts";
import { classifyPreviewReference } from "../core/navigation/previewNavigation";
import { escapeHtml } from "../core/syntax/markdownSyntax";
import { injectDiagramRenderers, injectRuntimeTags } from "./webviewScripts";
import {
  type PreviewStatus,
  type PreviewStatusDiagnostic,
  statusMarkup,
} from "../core/preview/previewStatus";

export interface PreviewWebviewResult extends PartedPage {
  diagnostics: SecurityDiagnostic[];
  nonce: string;
  frontmatter?: FrontmatterResult;
  /**
   * The page, in parts (CR-632): the builder keeps the shell, the properties table, the chunks and
   * the blank runs apart, so an edit costs the host only what it changes. `html` and `description`
   * (where the content container's inner HTML is in `html`, and the key of its shell) are then the
   * memo of `pageText`: read the text through it. A record of a page the builder wrote whole (a
   * status page, a page with diagrams the JAR engine injected) holds `html` and no `parts`; a record
   * that edits `html` keeps its description true or drops it (see `src/core/preview/pageDescription.ts`).
   */
  /**
   * The local images the page shows: the URL of the `img` (as the page has it) to the file system
   * path it was made from. The HTML export embeds only these files.
   */
  resources?: ReadonlyMap<string, string>;
  /**
   * Set when the page took a thread-only change in place (CR 602): the content of `html` predates
   * it, while the loaded page is right. A patch is planned from the shell only, so the record still
   * serves the next patch; a load of the record as a new document renders the current text first
   * (`PageDocumentController.renderOutdatedRecord`). `asked`: that render was requested already.
   * Every record built by a render has none.
   */
  outdated?: { asked: boolean };
  /** Per-chunk summaries when incremental sanitization ran, used for surgical content-patch deltas. */
  sanitizedChunks?: readonly SanitizedChunkSummary[];
  /** Properties table HTML prepended inside `<main>`, paired with `sanitizedChunks`. */
  propertiesTableHtml?: string;
  /** Trailing blank-runs marker HTML, paired with `sanitizedChunks`. */
  blankRunsHtml?: string;
  /** Whether the sanitized content root has an aligned float (`data-okf-aligned-float`). */
  hasAlignedFloat?: boolean;
}

export {
  formatStatusDiagnostic,
  PREVIEW_STATUS_LABELS,
  setPreviewStatus,
  type PreviewStatus,
  type PreviewStatusDiagnostic,
  type PreviewStatusDiagnosticItem,
} from "../core/preview/previewStatus";

/** The policy of a page: a standalone one names no host source. */
function pagePolicy(cspSource: string, nonce: string, standalone: boolean | undefined): string {
  return standalone ? createStandaloneContentSecurityPolicy(nonce, cspSource) : createContentSecurityPolicy(cspSource, nonce);
}

// @implements_req SwRS-MDOKFSTUDIO-WORK-013
// @implements_req SwRS-MDOKFSTUDIO-TRUST-006
// @implements_req SwRS-MDOKFSTUDIO-TRUST-018
export function buildStatusWebviewHtml(
  status: PreviewStatus,
  cspSource: string,
  message?: string,
  diagnostics: readonly PreviewStatusDiagnostic[] = [],
  /** The resolver's `inlineBundles`: the status page is a standalone one. */
  standalone?: boolean,
): string {
  const nonce = createNonce();
  const csp = pagePolicy(cspSource, nonce, standalone);
  const html = `<!doctype html><html><head><meta charset="UTF-8"><meta http-equiv="Content-Security-Policy" content="${csp}"><title>Markdown OKF-Schema Studio</title></head><body data-sphinx-preview-status-page>${statusMarkup(status, message, diagnostics)}</body></html>`;
  return injectAccessibilityStyles(html, PREVIEW_ACCESSIBILITY_CSS, nonce);
}

// @implements_req SwRS-MDOKFSTUDIO-TRUST-004
/**
 * The element that runs the runtime bundle (src/page/main.ts): the file by its URL (PERF-11), or its
 * placeholder in a standalone page. Without a bundle URL (a host that serves no bundle) there is
 * none: the runtime exists as the bundle file alone.
 */
// @implements_req SwRS-MDOKFSTUDIO-TRUST-018
function runtimeElement(assets: AssetResolver, nonce: string): string {
  if (assets.inlineBundles) return assetPlaceholder("runtime", nonce, "data-sphinx-preview-scroll-sync");
  const uri = assets.bundleUri("preview.js");
  return uri === undefined
    ? ""
    : `<script nonce="${escapeHtml(nonce)}" src="${escapeHtml(uri)}" data-sphinx-preview-scroll-sync></script>`;
}

/**
 * The boot context of this render in an inert JSON element, then the runtime, which reads it. Only
 * the JSON changes from one render to the next.
 */
function injectRuntimeFile(html: string, context: PreviewRuntimeContext, runtime: string): string {
  return injectRuntimeTags(
    html,
    `<script type="application/json" ${RUNTIME_CONTEXT_ATTRIBUTE}>${serializeRuntimeContext(context)}</script>${runtime}`,
  );
}

// @implements_req SwRS-MDOKFSTUDIO-TRUST-023
function injectAccessibilityStyles(html: string, css: string, nonce: string, before = ""): string {
  const style = `${before}<style nonce="${escapeHtml(nonce)}" data-sphinx-preview-accessibility>${css}</style>`;
  if (/<\/head>/iu.test(html)) {
    return html.replace(/<\/head>/iu, () => `${style}</head>`);
  }
  return html;
}

function injectPreviewThemeControl(html: string): string {
  const bodyOpening = /<body(?:\s[^>]*)?>/iu;
  if (!bodyOpening.test(html)) {
    return html;
  }
  return html.replace(
    bodyOpening,
    (opening) => `${opening}${renderPreviewToolbar()}${renderPreviewStickyHeadings()}`,
  );
}

/**
 * Inserts the OKF properties table as the first child of the preview content
 * container. Plain string splicing on the unique id anchor keeps this free of
 * a second parse/serialize pass.
 */
function injectPropertiesTable(html: string, markup: string): string {
  if (!markup) {
    return html;
  }
  const anchor = /<main\s+id="sphinx-myst-preview-content"[^>]*>/u;
  if (anchor.test(html)) {
    return html.replace(anchor, (opening) => `${opening}${markup}`);
  }
  return html;
}

/** Puts `assets` at the end of the page's head (the place of the math assets, after the page's own styles). */
function injectHeadAssets(html: string, assets: string): string {
  return /<\/head>/iu.test(html) ? html.replace(/<\/head>/iu, () => `${assets}</head>`) : html;
}

/** The most extra passes of the sanitizer after its first one (see {@link buildPreviewWebviewHtml}). */
const MAX_PRIMING_PASSES = 3;

function decodeHtmlAttribute(value: string): string {
  return value
    .replace(/&#x([\da-f]+);/giu, (_, hex: string) => String.fromCodePoint(Number.parseInt(hex, 16)))
    .replace(/&#(\d+);/gu, (_, decimal: string) => String.fromCodePoint(Number(decimal)))
    .replace(/&quot;/gu, '"').replace(/&apos;/gu, "'").replace(/&lt;/gu, "<").replace(/&gt;/gu, ">")
    .replace(/&amp;/gu, "&");
}

/**
 * The resource requests the sanitizer is likely to resolve (`src`, `srcset`, `poster`, `data` and the
 * `href` of a `<link>`), read off the HTML text (the quotes of the regular expressions are written as hexadecimal escapes) so the policy can ask the file system for them
 * before the synchronous sanitizer runs. A guess only: a request it misses is found by the
 * sanitizer itself and primed before a second pass.
 */
function likelyResourceRequests(html: string, baseDirectory: string): ResourceRequest[] {
  const requests: string[] = [];
  for (const match of html.matchAll(/\b(src|srcset|poster|data)\s*=\s*(?:\x22([^\x22]*)\x22|\x27([^\x27]*)\x27)/giu)) {
    const value = decodeHtmlAttribute(match[2] ?? match[3] ?? "");
    if (match[1].toLowerCase() === "srcset") {
      for (const candidate of value.split(",")) requests.push(candidate.trim().split(/\s+/u)[0]);
    } else {
      requests.push(value);
    }
  }
  for (const match of html.matchAll(/<link\b[^>]*?\bhref\s*=\s*(?:\x22([^\x22]*)\x22|\x27([^\x27]*)\x27)/giu)) {
    requests.push(decodeHtmlAttribute(match[1] ?? match[2] ?? ""));
  }
  return [...new Set(requests)]
    .filter((request) => request !== "" && !request.startsWith("#"))
    .map((request) => ({ request, baseDirectory, options: { image: true } }));
}

// @implements_req SwRS-MDOKFSTUDIO-DIAG-001
// @implements_req SwRS-MDOKFSTUDIO-DIAG-006
// @implements_req SwRS-MDOKFSTUDIO-PREVIEW-017
// @implements_req SwRS-MDOKFSTUDIO-TRUST-007
// @implements_req SwRS-MDOKFSTUDIO-TRUST-002
export async function buildPreviewWebviewHtml(
  files: PolicyFiles,
  sphinxHtml: string,
  outputDirectory: string,
  /** Where the page loads workspace files and the extension bundle from (see AssetResolver). */
  assets: AssetResolver,
  scrollContext?: PreviewRuntimeContext,
  workspaceRoot?: string,
  frontmatter?: { result: FrontmatterResult; tableEnabled: boolean },
  maxContentWidth?: number,
  plantUmlDiagrams: readonly PlantUmlDiagramRender[] = [],
  /** `builtin`: the page loads the bundled PlantUML engine; `host`: the diagrams come injected. */
  plantUmlRenderer: "builtin" | "host" = "host",
  /** Restricted reads: the resource policy is narrowed (TRUST-002). */
  restrictedReads = false,
  /** Optional incremental chunks from `renderMyst` for per-chunk sanitization caching. */
  renderedChunks?: { readonly chunks: readonly RenderedHtmlChunk[]; readonly blankRunsHtml: string },
): Promise<PreviewWebviewResult> {
  const policy = createPreviewResourcePolicy(files, outputDirectory, workspaceRoot, restrictedReads);
  const nonce = createNonce();
  const inline = assets.inlineBundles;
  const katexStylesheet = inline
    ? { element: assetPlaceholder("katex", nonce, "data-studio-math-stylesheet") }
    : assets.bundleUri("katex", "katex.min.css");
  // The sanitizer is synchronous and asks the policy about each local resource; the policy answers
  // from the file facts `prime` gathered. The likely requests are primed first; a request the guess
  // missed is refused in the pass, listed by the policy, primed, and the page sanitized again.
  const sanitizePass = (): {
    rewritten: ReturnType<typeof rewriteSphinxHtml>;
    typesetting: MathTypesetting | undefined;
    stylesheetDiagnostics: SecurityDiagnostic[];
    resources: Map<string, string>;
    sanitizedChunks: readonly SanitizedChunkSummary[] | undefined;
    contentPieces: { readonly chunks: readonly string[]; readonly tail: string } | undefined;
  } => {
    const resolvedStylesheets = new Set<string>();
    const stylesheetDiagnostics: SecurityDiagnostic[] = [];
    const resources = new Map<string, string>();
    const resolveResource = (request: string, baseDirectory: string): ResolvedResource | undefined => {
      const resourcePath = policy.resolvePrimed(request, baseDirectory, { image: true });
      if (!resourcePath) {
        return undefined;
      }
      const uri = `${assets.resourceUri(resourcePath)}${resourceReferenceSuffix(request)}`;
      resources.set(uri, resourcePath);
      return { path: resourcePath, uri };
    };
    // @implements_req SwRS-MDOKFSTUDIO-TRUST-010
    const resolveNavigation = (
      request: string,
      _baseDirectory: string,
    ): { kind: "anchor" | "external" | "deferred" | "blocked"; value?: string } | ResolvedResource => {
      const reference = classifyPreviewReference(request);
      return reference.kind === "relative" || reference.kind === "wiki"
        ? { kind: "deferred", value: reference.value }
        : reference;
    };
    /**
     * Refuses linked stylesheets outright.
     *
     * The preview renders a fragment from the buffer and supplies its own theme, so any
     * `<link rel="stylesheet">` can only come from raw HTML in the document. Sanitizing one
     * would mean rewriting a file that belongs to the user, which the preview must never do.
     */
    const processStylesheet = (stylesheetPath: string): void => {
      if (resolvedStylesheets.has(stylesheetPath)) {
        return;
      }
      resolvedStylesheets.add(stylesheetPath);
      stylesheetDiagnostics.push({
        code: "blocked-stylesheet",
        message: "Ignored a linked stylesheet; the preview supplies its own theme.",
        value: stylesheetPath,
      });
    };
    // The sanitizer's one parse also numbers the source blocks (`sourceMapping`) and gets the
    // formulas typeset, in its tree.
    let typesetting: MathTypesetting | undefined;
    let sanitizedChunks: readonly SanitizedChunkSummary[] | undefined;
    let contentPieces: { readonly chunks: readonly string[]; readonly tail: string } | undefined;
    const baseContext = {
      outputRoot: outputDirectory,
      policy,
      nonce,
      ...(scrollContext ? {
        sourceMapping: {
          sourceFile: scrollContext.activeSourceFile,
          documentId: scrollContext.documentId,
        },
      } : {}),
      resolveResource,
      resolveNavigation,
      processStylesheet,
      skipCombinedHtml: plantUmlDiagrams.length === 0,
    };
    const chunked = renderedChunks && plantUmlDiagrams.length === 0
      ? rewriteSphinxHtmlChunks(
        renderedChunks.chunks,
        renderedChunks.blankRunsHtml,
        baseContext,
        katexStylesheet !== undefined ? (fragment) => typesetMathInTree(fragment)?.styles : undefined,
      )
      : undefined;
    let rewritten: ReturnType<typeof rewriteSphinxHtml>;
    if (chunked) {
      rewritten = chunked;
      sanitizedChunks = chunked.sanitizedChunks;
      contentPieces = chunked.contentPieces;
      if (chunked.mathStyles !== undefined) {
        typesetting = { styles: chunked.mathStyles };
      }
    } else {
      rewritten = rewriteSphinxHtml(sphinxHtml, {
        ...baseContext,
        ...(katexStylesheet !== undefined ? {
          transformTree: (document, hints) => {
            if (hints?.hasMath !== false) typesetting = typesetMathInTree(document);
          },
        } : {}),
      });
    }
    return { rewritten, typesetting, stylesheetDiagnostics, resources, sanitizedChunks, contentPieces };
  };
  await policy.prime(likelyResourceRequests(sphinxHtml, outputDirectory));
  const diagnosticsBefore = policy.diagnostics.length;
  let pass = sanitizePass();
  for (let extra = 0; extra < MAX_PRIMING_PASSES; extra += 1) {
    const missed = policy.takeUnprimed();
    if (missed.length === 0) break;
    // The refusals of the first pass are recorded again by the next one.
    policy.diagnostics.length = diagnosticsBefore;
    await policy.prime(missed);
    pass = sanitizePass();
  }
  policy.takeUnprimed();
  const { rewritten, typesetting, stylesheetDiagnostics, resources, sanitizedChunks, contentPieces } = pass;
  // The page is built on its shell, with a token where the content goes, so that the splices below
  // never read the content. A page with diagrams injected by the host (the JAR engine) is built whole
  // and has no description: the injection parses it.
  const parts = plantUmlDiagrams.length === 0 ? rewritten.parts : undefined;
  const withPlantUml = parts ? parts.shell : injectPlantUmlDiagrams(rewritten.html, plantUmlDiagrams);
  const csp = pagePolicy(assets.cspSource, nonce, inline);
  // The static stylesheet is a bundled file (PERF-11), imported by the page's one nonce style
  // element, which keeps only the rule that depends on the settings. A standalone page takes the
  // file's text in an element of its own, before that one.
  const stylesheetUri = inline ? undefined : assets.bundleUri("preview.css");
  const accessibleHtml = injectAccessibilityStyles(
    scrollContext ? injectPreviewThemeControl(withPlantUml) : withPlantUml,
    inline
      ? previewContentWidthCss(maxContentWidth)
      : stylesheetUri
        ? `@import url("${stylesheetUri.replace(/["\\\n]/gu, encodeURIComponent)}");${previewContentWidthCss(maxContentWidth)}`
        : `${PREVIEW_ACCESSIBILITY_CSS}${PREVIEW_THEME_CSS}${previewContentWidthCss(maxContentWidth)}`,
    nonce,
    inline ? assetPlaceholder("styles", nonce) : "",
  );
  const withMath = katexStylesheet !== undefined && typesetting !== undefined
    ? injectHeadAssets(accessibleHtml, mathHeadAssets(typesetting, katexStylesheet, nonce))
    : accessibleHtml;
  const runtime = scrollContext ? runtimeElement(assets, nonce) : "";
  const withRuntime = (page: string): string =>
    scrollContext ? injectRuntimeFile(page, scrollContext, runtime) : page;
  // The content as the pieces it is kept in: a page rendered by chunks never joins them to be read.
  const scanned: string | readonly string[] = contentPieces ? [...contentPieces.chunks, contentPieces.tail] : parts ? parts.content : rewritten.html;
  const withEngines = (page: string): string =>
    injectDiagramRenderers(page, scanned, { plantUmlRenderer }, assets, nonce);
  // Inline scripts run in document order and nothing defers them: in a standalone page the runtime
  // comes first, so that it listens before an engine speaks to it. With URLs the engines are
  // deferred or modules, which run after the runtime wherever they are written.
  const html = inline ? withEngines(withRuntime(withMath)) : withRuntime(withEngines(withMath));
  const propertiesTable = frontmatter
    ? renderPropertiesTable(frontmatter.result, frontmatter.tableEnabled, scrollContext)
    : "";
  // The table is the first child of the content container: with a shell it joins the content.
  const withFrontmatter = parts ? html : injectPropertiesTable(html, propertiesTable);
  // A standalone page has no `--vscode-*` variable: it gets the token set of its host's theme kind.
  // @implements_req SwRS-MDOKFSTUDIO-PREVIEW-033
  const themed = inline ? withStandaloneTheme(withFrontmatter, scrollContext?.themeKind, nonce) : withFrontmatter;
  const shell = injectContentSecurityPolicy(themed, csp);
  const common = {
    diagnostics: [...policy.diagnostics, ...rewritten.diagnostics, ...stylesheetDiagnostics],
    nonce,
    frontmatter: frontmatter?.result,
    resources,
  };
  if (!parts) return { html: shell, ...common };
  const at = shell.indexOf(parts.token);
  if (at < 0) throw new Error("The preview page lost the place of its content.");
  const after = shell.slice(at + parts.token.length);
  const tagStart = at - parts.openingTag.length;
  // The shell is written around the container's opening tag by splices that leave it as it was; a
  // shell rewritten there (not expected) gives a page without a description, analyzed when planned.
  const described = tagStart >= 0 && shell.slice(tagStart, at) === parts.openingTag;
  const chunkSummary = sanitizedChunks ? {
    sanitizedChunks,
    propertiesTableHtml: propertiesTable,
    blankRunsHtml: renderedChunks?.blankRunsHtml ?? "",
    hasAlignedFloat: parts.openingTag.includes("data-okf-aligned-float"),
  } : {};
  const body = contentPieces ? contentPieces.chunks : parts.content;
  const tail = contentPieces ? contentPieces.tail : "";
  if (!described) {
    const content = `${propertiesTable}${contentPieces ? joinChunkedContent(contentPieces.chunks, tail) : parts.content}`;
    return { html: `${shell.slice(0, at)}${content}${after}`, ...chunkSummary, ...common };
  }
  // The page text is put together by `pageText` when something loads or exports the page.
  return {
    parts: {
      before: shell.slice(0, at),
      table: propertiesTable,
      body,
      tail,
      after,
      key: shellKeyOf(shell.slice(0, tagStart), parts.openingTag, after),
    },
    ...chunkSummary,
    ...common,
  };
}

export function buildErrorWebviewHtml(
  message: string,
  cspSource: string,
): string {
  return buildStatusWebviewHtml("error", cspSource, message);
}
