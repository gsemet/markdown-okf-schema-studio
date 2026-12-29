/**
 * The MyST renderer: one Markdown buffer to HTML, in-process. `renderMyst` runs three ordered lists
 * of named passes: source passes on the text before parsing, tree passes on the parsed tree (the
 * include expansion of this file among them, then the node normalization of `mystNormalize.ts`),
 * and HTML passes on the writer's output. Each pass lives in the module of its subject.
 */

import * as path from "../path/hostPath";

import { matchFrontmatterBlock } from "../frontmatter/okfFrontmatter";
import { type CheckboxMarker, prepareCheckboxMarkers } from "./checkboxMarkers";
import { convertCommentMarkers, convertThreadMarkers } from "./commentMarkers";
import { resolveDiagramFiles } from "./diagramFiles";
import { prepareDiagramKind } from "./diagramKindSteps";
import { convertDiagrams } from "./diagramFigures";
import {
  createIncludeBudget,
  INCLUDE_BUDGET_MAX_CHARS,
  INCLUDE_BUDGET_MAX_EXPANSIONS,
  type IncludeBudget,
  includeBudgetDiagnostic,
} from "./includeBudget";
import {
  renderChunkedDocument,
  splitIntoRenderChunks,
  type TargetCountDelta,
  trackChunkContext,
} from "./incrementalRender";
import { loadedHighlighter, loadHighlighter } from "./lazyModules";
import { expandSvgPictures, prepareRawSvg, restoreRawSvgBlocks } from "./svgPictures";
import { convertRadioGroups } from "./radioGroups";
import {
  expandVersionAdmonitions,
  labelLinkRoles,
  markPictureLines,
  normalizeCaptionlessReferences,
  mapQuoteDirectives,
  normalizeFigureCaptions,
  normalizeRawDetailsAndKbd,
  shiftSourcePositions,
  wrapBareBlockImages,
} from "./mystBlockTransforms";
import { htmlTagLines, type Lines, mapBoxSourceLines } from "./mystBoxLines";
import {
  normalizeContextTagContainers,
  splitContextTagHtml,
} from "./mystContextTags";
import { addFootnoteLines, footnoteLabelLines } from "./mystFootnotes";
import { showFrontmatterValues } from "./frontmatterValues";
import { expandRawHtmlElements, positionHtmlParagraphs } from "./mystRawHtml";
import { expandTocMarkers } from "./mystToc";
import { loadEngine, MYST_PARSE_OPTIONS, type MystEngine } from "./mystEngine";
import { neutralizeDirectiveErrors } from "./mystDirectiveErrors";
import { textifyNestedBlockBreaks } from "./mystNestedBlockBreaks";
import { splitUnclosedFences } from "./mystUnclosedFences";
import {
  alertLineMapper,
  expandGithubAlerts,
  expandGithubAlertsWithLines,
  type ExpandedGithubAlerts,
  mapAlertSourceLines,
} from "./mystGithubAlerts";
import { expandGrids, expandToctrees } from "./mystGridToctree";
import {
  autolinkBareUrls,
  convertCheckboxPlaceholders,
  expandWikiLinks,
  prepareDollarAmounts,
  normalizeAnchors,
  resolveAnchorIds,
  restoreDollarPlaceholders,
  restoreDollarAmounts,
} from "./mystInlineTransforms";
import { capTreeDepth, findNode, type MystNode, sourcePositionProperties } from "./mystNode";
import { walk } from "./mystNormalize";
import { detectMystSyntax, MAX_EXTENSION_WARNINGS, mystExtensionWarning } from "./mystSyntaxDetect";
import {
  applyTableAlignments,
  applyTableAlignmentsToTree,
  collectTableAlignments,
  needsHtmlTablePass,
  type TableAlignmentSpec,
} from "./mystTables";
import type { MystIncludeSource, MystRenderContext, MystRenderResult, RenderDiagnostic } from "./mystTypes";

// Only fenced/directive code blocks (`<pre...><code...>`) are highlighted or line-numbered;
// inline `<code>` spans never need the 2.4 MB Shiki bundle.
const HAS_CODE_BLOCK = /<pre[^>]*><code/u;

function hasCodeBlock(html: string): boolean {
  return html.includes("<pre") && HAS_CODE_BLOCK.test(html);
}

// @implements_req SwRS-MDOKFSTUDIO-GFM-007
// The highlighter loads on the first document with a code block (see lazyModules.ts).
function highlightCodeBlocks(html: string): string {
  if (!hasCodeBlock(html)) return html;
  return loadHighlighter().highlightCodeBlocks(html);
}

/**
 * The highlighter as one `renderMyst` call uses it: its cache evicts nothing until `end`. The call
 * counts from its start when the highlighter is loaded (the cache may hold this document), else from
 * its first code block: a document without one does not load the highlighter.
 */
function highlightingOfRender(): { readonly highlight: (html: string) => string; readonly end: () => void } {
  let end = loadedHighlighter()?.startHighlightRender();
  return {
    highlight: (html) => {
      if (hasCodeBlock(html)) end ??= loadHighlighter().startHighlightRender();
      return highlightCodeBlocks(html);
    },
    end: () => end?.(),
  };
}

export { parseMystSource, preloadMystEngine } from "./mystEngine";
export type { MystIncludeSource, MystRenderContext, MystRenderResult, RenderDiagnostic } from "./mystTypes";

const MAX_INCLUDE_DEPTH = 8;
export { INCLUDE_BUDGET_MAX_CHARS, INCLUDE_BUDGET_MAX_EXPANSIONS } from "./includeBudget";

// @implements_req SwRS-MDOKFSTUDIO-EDIT-005
/**
 * Maps every node of an included tree to the `{include}` directive's own lines in the host
 * document and flags it as included, so the editor never targets unrelated host lines.
 */
function setIncludedSourceLine(node: MystNode, line: number, endLine: number): void {
  node.position = {
    ...(node.position ?? {}),
    start: { ...(node.position?.start ?? {}), line },
    end: { ...(node.position?.end ?? {}), line: endLine },
  };
  node.data = { ...(node.data ?? {}), included: true };
  for (const child of node.children ?? []) {
    setIncludedSourceLine(child, line, endLine);
  }
}

async function resolveIncludeOnce(
  budget: IncludeBudget,
  context: MystRenderContext,
  request: string,
  sourcePath: string,
): Promise<MystIncludeSource | undefined> {
  const key = `${path.dirname(sourcePath)}\0${request}`;
  let entry = budget.resolved.get(key);
  if (entry === undefined) {
    entry = (await context.resolveInclude(request, sourcePath)) ?? null;
    budget.resolved.set(key, entry);
  }
  return entry ?? undefined;
}

// @implements_req SwRS-MDOKFSTUDIO-PREVIEW-005
// @implements_req SwRS-MDOKFSTUDIO-PREVIEW-006
async function expandIncludes(
  node: MystNode,
  sourcePath: string,
  context: MystRenderContext,
  mystParse: MystEngine["mystParse"],
  diagnostics: RenderDiagnostic[],
  dependencies: Set<string>,
  includeStack: Set<string>,
  budget: IncludeBudget,
): Promise<void> {
  if (!node.children) {
    return;
  }

  const expandedChildren: MystNode[] = [];
  for (const child of node.children) {
    await resolveDiagramFiles(
      child, node, child.position?.start?.line ?? node.position?.start?.line,
      sourcePath, context, diagnostics, dependencies, budget,
    );
    await prepareDiagramKind(child, {
      sourcePath, included: includeStack.size > 1, context, diagnostics, dependencies, budget,
    });
    if (child.type === "mystDirective" && child.name === "include") {
      const includeNode = findNode(child, "include");
      const request = child.args?.trim() ?? includeNode?.file ?? "";
      const unsupportedOptions = Object.keys(child.options ?? {})
        .some((name) => name !== "class" && name !== "label");
      const expandable = !includeNode?.literal
        && !unsupportedOptions
        && includeStack.size < MAX_INCLUDE_DEPTH
        && Boolean(request);
      if (expandable && budget.exhausted) {
        child.data = { ...child.data, includeBudgetExhausted: true };
        expandedChildren.push(child);
        continue;
      }
      const included = expandable ? await resolveIncludeOnce(budget, context, request, sourcePath) : undefined;

      if (!included || includeStack.has(included.path)) {
        expandedChildren.push(child);
        continue;
      }

      if (
        budget.expansions >= INCLUDE_BUDGET_MAX_EXPANSIONS
        || budget.bytes + included.source.length > INCLUDE_BUDGET_MAX_CHARS
      ) {
        budget.exhausted = true;
        diagnostics.push(includeBudgetDiagnostic(child.position?.start?.line));
        child.data = { ...child.data, includeBudgetExhausted: true };
        expandedChildren.push(child);
        continue;
      }
      budget.expansions += 1;
      budget.bytes += included.source.length;

      dependencies.add(included.path);
      let parsedAst = budget.parsed.get(included.path);
      if (!parsedAst) {
        parsedAst = mystParse(
          prepareDollarAmounts(expandGithubAlerts(stripFrontmatter(included.source))),
          MYST_PARSE_OPTIONS,
        );
        textifyNestedBlockBreaks(parsedAst);
        if (included.source.includes("<")) splitContextTagHtml(parsedAst, mystParse);
        restoreDollarPlaceholders(parsedAst);
        budget.parsed.set(included.path, parsedAst);
      }
      // The expansion below mutates the tree, so every use works on its own copy.
      const includedAst = structuredClone(parsedAst);
      const includeLine = child.position?.start?.line;
      if (includeLine !== undefined) {
        setIncludedSourceLine(includedAst, includeLine, child.position?.end?.line ?? includeLine);
      }
      const nestedStack = new Set(includeStack);
      nestedStack.add(included.path);
      await expandIncludes(
        includedAst,
        included.path,
        context,
        mystParse,
        diagnostics,
        dependencies,
        nestedStack,
        budget,
      );
      expandedChildren.push(...(includedAst.children ?? []));
      continue;
    }

    await expandIncludes(
      child,
      sourcePath,
      context,
      mystParse,
      diagnostics,
      dependencies,
      includeStack,
      budget,
    );
    expandedChildren.push(child);
  }
  node.children = expandedChildren;
}

/** What the passes of one render share: the inputs, the parsed tree and what the passes collect. */
interface RenderState {
  readonly source: string;
  readonly context: MystRenderContext | undefined;
  readonly mystParse: MystEngine["mystParse"];
  readonly diagnostics: RenderDiagnostic[];
  readonly dependencies: Set<string>;
  readonly includeBudget: IncludeBudget;
  /** The PlantUML include bases written to the HTML (`data-plantuml-base`). */
  readonly plantUmlBases: Set<string>;
  /**
   * Lines of frontmatter removed before parsing: the tree's lines are shifted back by this much.
   */
  readonly lineOffset: number;
  /** The text the parser read (after the source passes). */
  readonly parsedText: string;
  /** The GitHub alert rewrite: the parsed text's lines mapped to the document's. */
  readonly alerts: ExpandedGithubAlerts;
  readonly checkboxMarkers: readonly CheckboxMarker[];
  /** The raw `<svg>` blocks the source pass set aside (see `svgPictures.ts`). */
  readonly rawSvgBlocks: readonly string[];
  readonly rawSvgToken: string;
  readonly ast: MystNode;
  anchorLabels: ReadonlySet<string>;
  /** The two tag lines of every HTML element written on several lines (see `mystBoxLines.ts`). */
  htmlTagLines: readonly Lines[];
  readonly tableAlignments: Array<TableAlignmentSpec | undefined>;
  /** Highlights the code blocks of the written HTML. */
  readonly highlight: (html: string) => string;
  /** Lazily split lines of `source` and `parsedText`, shared across every pass that needs them. */
  readonly sourceLines: () => string[];
  readonly parsedLines: () => string[];
  /** True when `prepareDollarAmounts` actually inserted a placeholder into `parsedText`. */
  readonly hasDollarPlaceholder: boolean;
}

/** A named step of a render, run in list order. */
interface RenderPass<Input> {
  readonly name: string;
  readonly run: (input: Input) => void | Promise<void>;
}

/** The diagrams of a parsed tree (the document's, or one a later pass parsed) as figures. */
function convertDiagramFigures(state: RenderState, root: MystNode): void {
  convertDiagrams(root, {
    diagnostics: state.diagnostics,
    parse: (source) => state.mystParse(source, MYST_PARSE_OPTIONS),
    plantUmlBases: state.plantUmlBases,
  });
}

/** The tree passes, in order, from the parsed tree to the tree the HTML writer reads. */
const TREE_PASSES: ReadonlyArray<RenderPass<RenderState>> = [
  { name: "shift source lines", run: (state) => { if (state.lineOffset > 0) shiftSourcePositions(state.ast, state.lineOffset); } },
  { name: "wrapped html lines", run: (state) => positionHtmlParagraphs(state.ast) },
  { name: "raw svg blocks", run: (state) => { if (state.rawSvgBlocks.length > 0) restoreRawSvgBlocks(state.ast, state.rawSvgBlocks, state.rawSvgToken); } },
  {
    name: "unclosed fences",
    run: (state) => splitUnclosedFences(state.ast, {
      sourceLines: state.sourceLines(),
      parsedLines: state.parsedLines(),
      lineOffset: state.lineOffset,
      parse: (fragment) => state.mystParse(fragment, MYST_PARSE_OPTIONS),
      diagnostics: state.diagnostics,
      sourceLine: alertLineMapper(state.alerts, state.lineOffset + 1),
    }),
  },
  {
    name: "grids",
    run: (state) => {
      if (!state.parsedText.includes("{")) return;
      expandGrids(
        state.ast,
        (fragment) => state.mystParse(fragment, MYST_PARSE_OPTIONS),
        { lines: state.parsedLines(), firstLine: state.lineOffset + 1 },
      );
    },
  },
  { name: "nested block breaks", run: (state) => textifyNestedBlockBreaks(state.ast) },
  {
    name: "context tags",
    run: (state) => { if (state.parsedText.includes("<")) splitContextTagHtml(state.ast, state.mystParse); },
  },
  // The passes above read the parsed text line for line; from here on, every line is the document's.
  { name: "alert source lines", run: (state) => { if (state.alerts.sourceLines !== undefined) mapAlertSourceLines(state.ast, state.alerts, state.lineOffset + 1); } },
  {
    // @implements_req SwRS-MDOKFSTUDIO-MYST-017
    name: "MyST extension check",
    run: (state) => {
      if (!state.context?.enabledMystExtensions) return;
      const enabled = state.context.enabledMystExtensions;
      detectMystSyntax(state.ast, state.source)
        .filter((use) => !enabled.has(use.ext))
        .slice(0, MAX_EXTENSION_WARNINGS)
        .forEach((use) => state.diagnostics.push({
          code: "myst-extension",
          severity: "warning",
          line: use.line,
          message: mystExtensionWarning(use),
        }));
    },
  },
  {
    name: "includes",
    run: async (state) => {
      const { context } = state;
      if (!context?.sourcePath) return;
      await expandIncludes(
        state.ast,
        context.sourcePath,
        context,
        state.mystParse,
        state.diagnostics,
        state.dependencies,
        new Set([context.sourcePath]),
        state.includeBudget,
      );
    },
  },
  // Included documents hang under their directives: their levels add to those of this document.
  { name: "included depth", run: (state) => { capTreeDepth(state.ast); } },
  // Before the toctrees and every pass that reads a heading: a marker is no part of its text.
  { name: "comment thread markers", run: (state) => convertThreadMarkers(state.ast) },
  {
    name: "toctrees",
    run: async (state) => {
      const { context } = state;
      const sourcePath = context?.sourcePath ?? "";
      await expandToctrees(state.ast, {
        sourcePath,
        read: (request) => (context && sourcePath ? context.resolveInclude(request, sourcePath) : undefined),
        ...(context?.listDocuments ? { list: async (pattern) => (await context.listDocuments?.(pattern, sourcePath)) ?? [] } : {}),
        dependencies: state.dependencies,
      });
    },
  },
  // Before the passes that read figures: a diagram is one, like a `{figure}`.
  { name: "diagram figures", run: (state) => convertDiagramFigures(state, state.ast) },
  { name: "figure captions", run: (state) => normalizeFigureCaptions(state.ast) },
  { name: "quote directive lines", run: (state) => mapQuoteDirectives(state.ast) },
  { name: "caption-less references", run: (state) => normalizeCaptionlessReferences(state.ast) },
  { name: "doc and download labels", run: (state) => labelLinkRoles(state.ast) },
  {
    name: "version admonitions",
    run: (state) => expandVersionAdmonitions(
      state.ast,
      state.mystParse,
      state.sourceLines(),
      (body) => convertDiagramFigures(state, body),
    ),
  },
  { name: "dollar placeholders", run: (state) => { if (state.hasDollarPlaceholder) restoreDollarPlaceholders(state.ast); } },
  { name: "dollar amounts", run: (state) => { if (state.parsedText.includes("$")) restoreDollarAmounts(state.ast); } },
  // Before the toc markers: a heading entry of the table of contents shows the value, not the code.
  { name: "front matter values", run: (state) => showFrontmatterValues(state.ast, state.source, state.diagnostics) },
  { name: "toc markers", run: (state) => expandTocMarkers(state.ast) },
  { name: "wiki links", run: (state) => { if (state.source.includes("[[") || state.dependencies.size > 0) expandWikiLinks(state.ast); } },
  {
    // Before the checkboxes: a radio marker left out of every group is restored there as text.
    name: "radio groups",
    run: (state) => {
      if (state.checkboxMarkers.some((marker) => marker.kind === "radio")) {
        convertRadioGroups(state.ast, state.checkboxMarkers, state.sourceLines());
      }
    },
  },
  {
    name: "checkboxes",
    run: (state) => {
      if (state.checkboxMarkers.length > 0) {
        convertCheckboxPlaceholders(state.ast, state.checkboxMarkers);
      }
    },
  },
  { name: "bare URLs", run: (state) => { if (state.dependencies.size > 0 || /:\/\/|www\.|@|mailto:|xmpp:/iu.test(state.source)) autolinkBareUrls(state.ast); } },
  {
    name: "comment markers",
    run: (state) => convertCommentMarkers(
      state.ast,
      (comment) => sourcePositionProperties(comment, comment.position?.start?.line),
      state.context?.hiddenComments,
    ),
  },
  // Before the HTML passes replace the HTML the parser found.
  { name: "html tag lines", run: (state) => { state.htmlTagLines = htmlTagLines(state.ast); } },
  {
    name: "raw details and kbd",
    run: (state) => normalizeRawDetailsAndKbd(state.ast, state.mystParse, (body) => convertDiagramFigures(state, body)),
  },
  // `<details>` and `<kbd>` pairs across siblings have just been nested.
  { name: "raw details depth", run: (state) => { capTreeDepth(state.ast); } },
  { name: "raw html elements", run: (state) => expandRawHtmlElements(state.ast) },
  // The elements rebuilt from raw HTML nest as deep as their tags: cut again before the tree is walked.
  { name: "raw html depth", run: (state) => { capTreeDepth(state.ast); } },
  { name: "context tag containers", run: (state) => normalizeContextTagContainers(state.ast) },
  // Grouped tag pairs nest too: cut again before the passes that follow and the HTML writer.
  { name: "context tag depth", run: (state) => { capTreeDepth(state.ast); } },
  { name: "bare block images", run: (state) => wrapBareBlockImages(state.ast) },
  { name: "anchors", run: (state) => { state.anchorLabels = normalizeAnchors(state.ast); } },
  {
    name: "directive errors",
    run: (state) => neutralizeDirectiveErrors(state.ast, state.sourceLines()),
  },
  { name: "svg pictures", run: (state) => expandSvgPictures(state.ast, state.diagnostics) },
  {
    name: "box source lines",
    run: (state) => mapBoxSourceLines(state.ast, state.sourceLines(), state.htmlTagLines),
  },
  {
    // @implements_req SwRS-MDOKFSTUDIO-DIAG-012
    name: "normalize nodes",
    run: (state) => walk(state.ast, state.diagnostics),
  },
  // After the source lines are set: it marks what holds an image and got none.
  { name: "picture lines", run: (state) => markPictureLines(state.ast) },
  {
    name: "table alignments",
    run: (state) => {
      collectTableAlignments(state.ast, state.tableAlignments);
      if (!needsHtmlTablePass(state.tableAlignments)) {
        // Pipe tables only: the writer emits the attributes, and the HTML needs no second parse.
        applyTableAlignmentsToTree(state.ast);
        state.tableAlignments.length = 0;
      }
    },
  },
];

/** The HTML passes, in order, on the writer's output. */
const HTML_PASSES: ReadonlyArray<{ readonly name: string; readonly run: (html: string, state: RenderState) => string }> = [
  { name: "table alignments", run: (html, state) => applyTableAlignments(html, state.tableAlignments) },
  { name: "code highlighting", run: (html, state) => state.highlight(html) },
  { name: "anchor ids", run: (html, state) => resolveAnchorIds(html, state.anchorLabels) },
  {
    // @implements_req SwRS-MDOKFSTUDIO-EDIT-049
    name: "footnote lines",
    run: (html, state) => {
      if (!html.includes("footnotes")) return html;
      return addFootnoteLines(html, footnoteLabelLines(state.ast, state.sourceLines()));
    },
  },
];

/**
 * Renders one Markdown text to HTML in a single pass (no chunks). Exported for the chunked render,
 * which renders each chunk with it, and for the tests that compare a chunked render with the whole one.
 */
export async function renderSinglePass(
  source: string,
  context: MystRenderContext | undefined,
  engine: MystEngine,
  startCounts: TargetCountDelta = {},
  highlight: (html: string) => string = highlightCodeBlocks,
): Promise<MystRenderResult & { includeExpansions: number; includeBytes: number; targetCounts: TargetCountDelta }> {
  const { mystToHtml } = engine;
  // Every tree a pass reads is cut first, the fragments that passes parse included.
  const mystParse: MystEngine["mystParse"] = (text, options) => capTreeDepth(engine.mystParse(text, options));
  // The source passes: frontmatter removed, checkbox markers set aside, GitHub alerts rewritten.
  const markdown = stripFrontmatter(source);
  const removedPrefix = source.slice(0, source.length - markdown.length);
  const lineOffset = removedPrefix.match(/\r\n|\r|\n/gu)?.length ?? 0;
  const rawSvg = prepareRawSvg(markdown);
  const checkboxes = prepareCheckboxMarkers(rawSvg.text, lineOffset + 1);
  const alerts = expandGithubAlertsWithLines(checkboxes.text);
  const parsedText = prepareDollarAmounts(alerts.text);
  let cachedSourceLines: string[] | undefined;
  let cachedParsedLines: string[] | undefined;
  const includeBudget = createIncludeBudget();
  const state: RenderState = {
    source,
    context,
    mystParse,
    diagnostics: [],
    dependencies: new Set<string>(),
    includeBudget,
    plantUmlBases: new Set<string>(),
    lineOffset,
    parsedText,
    alerts,
    checkboxMarkers: checkboxes.markers,
    rawSvgBlocks: rawSvg.sources,
    rawSvgToken: rawSvg.token,
    ast: mystParse(parsedText, MYST_PARSE_OPTIONS),
    anchorLabels: new Set<string>(),
    htmlTagLines: [],
    tableAlignments: [],
    highlight,
    sourceLines: () => (cachedSourceLines ??= source.split(/\r\n|\r|\n/u)),
    parsedLines: () => (cachedParsedLines ??= parsedText.split(/\r\n|\r|\n/u)),
    hasDollarPlaceholder: parsedText !== alerts.text,
  };
  for (const pass of TREE_PASSES) {
    await pass.run(state);
  }
  // The writer numbers the figures, tables and equations from the counts it is given, and adds to them.
  const counts: Record<string, number> = { ...startCounts };
  let html = mystToHtml(state.ast, counts);
  for (const pass of HTML_PASSES) {
    html = pass.run(html, state);
  }
  const targetCounts: Record<string, number> = {};
  for (const kind of Object.keys(counts)) {
    if (kind !== "heading" && counts[kind] !== (startCounts[kind] ?? 0)) targetCounts[kind] = counts[kind]! - (startCounts[kind] ?? 0);
  }
  return {
    html,
    targetCounts,
    diagnostics: state.diagnostics,
    dependencies: [...state.dependencies],
    plantUmlBases: [...state.plantUmlBases],
    includeExpansions: includeBudget.expansions,
    includeBytes: includeBudget.bytes,
  };
}

// @implements_req SwRS-MDOKFSTUDIO-PREVIEW-001
// @implements_req SwRS-MDOKFSTUDIO-PREVIEW-012
/**
 * Renders one Markdown buffer to HTML entirely in-process.
 *
 * Block elements carry `data-line` so the webview can align scrolling with the editor.
 */
export async function renderMyst(
  source: string,
  context?: MystRenderContext,
): Promise<MystRenderResult> {
  const engine = await loadEngine();
  const markdown = stripFrontmatter(source);
  const removedPrefix = source.slice(0, source.length - markdown.length);
  const lineOffset = removedPrefix.match(/\r\n|\r|\n/gu)?.length ?? 0;
  const chunks = splitIntoRenderChunks(markdown, lineOffset + 1);
  const highlighting = highlightingOfRender();
  try {
    if (chunks) {
      const chunked = await renderChunkedDocument(chunks, removedPrefix, lineOffset + 1, context, {
        renderSingleChunk: async (chunkSource, chunkContext, startCounts) => {
          const tracked = trackChunkContext(chunkContext);
          const rendered = await renderSinglePass(chunkSource, tracked.context, engine, startCounts, highlighting.highlight);
          return {
            html: rendered.html,
            targetCounts: rendered.targetCounts,
            diagnostics: rendered.diagnostics,
            dependencies: rendered.dependencies,
            plantUmlBases: rendered.plantUmlBases,
            includeExpansions: rendered.includeExpansions,
            includeBytes: rendered.includeBytes,
            verifications: tracked.verifications,
          };
        },
        maxIncludeExpansions: INCLUDE_BUDGET_MAX_EXPANSIONS,
        maxIncludeChars: INCLUDE_BUDGET_MAX_CHARS,
        maxExtensionWarnings: MAX_EXTENSION_WARNINGS,
      });
      if (chunked) {
        return chunked;
      }
    }
    const single = await renderSinglePass(source, context, engine, {}, highlighting.highlight);
    return {
      html: single.html,
      diagnostics: single.diagnostics,
      dependencies: single.dependencies,
      plantUmlBases: single.plantUmlBases,
    };
  } finally {
    highlighting.end();
  }
}

// @implements_req SwRS-MDOKFSTUDIO-PREVIEW-002
// @implements_req SwRS-MDOKFSTUDIO-FM-001
/**
 * Removes a leading YAML frontmatter block; MyST would otherwise emit it as a
 * `language-yaml` code block, duplicating the properties table above the body.
 */
function stripFrontmatter(source: string): string {
  // The fence alone decides: no YAML parse here (the analysis parses the block once).
  const match = matchFrontmatterBlock(source);
  return match?.body ? source.slice(match.length) : source;
}
