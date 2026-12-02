/**
 * The per-kind steps of the "includes" pass. They run after the shared file read
 * (`resolveDiagramFiles`) and read what it left on the node (`data.diagramFilePath`): PlantUML says
 * where its `!include` lines resolve, a chart reads its data files. Each step sets
 * `node.data.diagramAttributes`, the `data-*` attributes the "diagram figures" pass writes onto the
 * diagram element. Mermaid has no step.
 */
import {
  type ChartFiles,
  type ChartKind,
  chartDataUrls,
  chartKindOf,
  describeChartFileRefusal,
  isRemoteDataUrl,
  MAX_CHART_FILES,
  parseChartSource,
} from "./chartData";
import { type DiagramDirectiveParts, splitDiagramDirective } from "./diagramDirective";
import {
  type DiagramKindDescriptor,
  diagramKindOfDirective,
  diagramKindOfFence,
  diagramKindOfImageUrl,
} from "./diagramKinds";
import {
  INCLUDE_BUDGET_MAX_CHARS,
  INCLUDE_BUDGET_MAX_EXPANSIONS,
  type IncludeBudget,
  includeBudgetDiagnostic,
} from "./includeBudget";
import type { MystNode } from "./mystNode";
import type { MystRenderContext, RenderDiagnostic } from "./mystTypes";
import type { BoundedTextRead } from "../security/resource-policy";

/** The kind of a node that may be a diagram; an image only once its file was read (it is drawn). */
function kindOfNode(node: MystNode): DiagramKindDescriptor | undefined {
  if (node.type === "code") return diagramKindOfFence(node.lang);
  if (node.type === "mystDirective") return diagramKindOfDirective(node.name);
  return node.type === "image" && typeof node.data?.diagramFilePath === "string"
    ? diagramKindOfImageUrl(node.url)
    : undefined;
}

/** The text a diagram node draws: a fence's code, a directive's body or its file, an image's file. */
function diagramSourceOf(node: MystNode): string {
  if (node.type !== "mystDirective") return node.value ?? "";
  const parts = (node.data?.diagramDirective as DiagramDirectiveParts | undefined) ?? splitDiagramDirective(node);
  return parts.source || (typeof node.data?.diagramFilePath === "string" ? node.value ?? "" : "");
}

// @implements_req SwRS-MDOKFSTUDIO-DIAG-122
/**
 * Reads the relative data files of a chart under the rules of `{include}`, charged to the include
 * budget and recorded as dependencies. `sourcePath` is the file the relative paths are next to (the
 * chart's own file, or the document). The texts, and the reason of each refusal, go to the page
 * with the chart; a remote url is left for the page to refuse.
 */
async function readChartFiles(
  source: string,
  line: number | undefined,
  sourcePath: string,
  context: MystRenderContext,
  diagnostics: RenderDiagnostic[],
  dependencies: Set<string>,
  budget: IncludeBudget,
): Promise<ChartFiles | undefined> {
  const parsed = parseChartSource(source);
  if (!parsed.ok) return undefined;
  const chart: ChartFiles = { files: {}, errors: {} };
  for (const url of chartDataUrls(parsed.spec).filter((candidate) => !isRemoteDataUrl(candidate)).slice(0, MAX_CHART_FILES)) {
    if (budget.exhausted) {
      chart.errors[url] = `Chart data file ${url} was not read: the include budget of this render is exhausted.`;
      continue;
    }
    const read: BoundedTextRead = context.readDiagramFile
      ? await context.readDiagramFile(url, sourcePath)
      : { ok: false, refusal: "missing-resource" };
    if (!read.ok) {
      if (read.candidate) dependencies.add(read.candidate);
      chart.errors[url] = describeChartFileRefusal(url, read.refusal);
      diagnostics.push({ message: chart.errors[url], severity: "warning", ...(line === undefined ? {} : { line }) });
      continue;
    }
    dependencies.add(read.path);
    if (
      budget.expansions >= INCLUDE_BUDGET_MAX_EXPANSIONS
      || budget.bytes + read.source.length > INCLUDE_BUDGET_MAX_CHARS
    ) {
      budget.exhausted = true;
      diagnostics.push(includeBudgetDiagnostic(line));
      chart.errors[url] = `Chart data file ${url} was not read: the include budget of this render is exhausted.`;
      continue;
    }
    budget.expansions += 1;
    budget.bytes += read.source.length;
    chart.files[url] = read.source;
  }
  return chart;
}

/** The attributes of a chart: its kind, and its data files and their refusals when it has any. */
function chartAttributes(kind: ChartKind, chart: ChartFiles | undefined): Record<string, string> {
  const attributes: Record<string, string> = { "data-myst-chart-kind": kind };
  if (chart && Object.keys(chart.files).length > 0) attributes["data-myst-chart-files"] = JSON.stringify(chart.files);
  if (chart && Object.keys(chart.errors).length > 0) attributes["data-myst-chart-errors"] = JSON.stringify(chart.errors);
  return attributes;
}

/** Where the render stands for the step of one node. */
export interface DiagramKindStepEnvironment {
  /** The document the node is in (the included one for a node pulled in by `{include}`). */
  readonly sourcePath: string;
  /** True for a node of a document pulled in by `{include}`. */
  readonly included: boolean;
  readonly context: MystRenderContext;
  readonly diagnostics: RenderDiagnostic[];
  readonly dependencies: Set<string>;
  readonly budget: IncludeBudget;
}

// @implements_req SwRS-MDOKFSTUDIO-DIAG-053
// @implements_req SwRS-MDOKFSTUDIO-DIAG-068
/**
 * The step of the kind of `node`, if it has one: sets `node.data.diagramAttributes`.
 *
 * PlantUML: a diagram read from a file (a directive or an image link) keeps its file and takes the
 * file's path as the base of its `!include` lines; a diagram of an included document takes that
 * document's path. Charts: the data files are read for every form, next to the chart's file when it
 * was read from one, next to the document otherwise.
 */
export async function prepareDiagramKind(node: MystNode, environment: DiagramKindStepEnvironment): Promise<void> {
  const kind = kindOfNode(node);
  if (!kind) return;
  const filePath = typeof node.data?.diagramFilePath === "string" ? node.data.diagramFilePath : undefined;
  let attributes: Record<string, string> | undefined;
  if (kind.id === "plantuml") {
    if (filePath !== undefined) {
      attributes = { "data-plantuml-file": String(node.data?.diagramFile), "data-plantuml-base": filePath };
    } else if (environment.included && node.type !== "image") {
      // `!include` lines resolve next to the included document instead of the previewed one.
      attributes = { "data-plantuml-base": environment.sourcePath };
    }
  }
  const chartKind = chartKindOf(node);
  if (chartKind && typeof node.data?.diagramFileError !== "string") {
    const { context, diagnostics, dependencies, budget } = environment;
    const chart = await readChartFiles(
      diagramSourceOf(node), node.position?.start?.line, filePath ?? environment.sourcePath,
      context, diagnostics, dependencies, budget,
    );
    attributes = chartAttributes(chartKind, chart);
  }
  if (attributes) node.data = { ...node.data, diagramAttributes: attributes };
}

/**
 * The `data-*` attributes of a diagram node's element: those its step set, or, for a node no step
 * reached (a chart in a body parsed after "includes", a render with no document path), what needs
 * no file: a chart names its kind.
 */
export function diagramAttributesOf(kind: DiagramKindDescriptor, node: MystNode): Readonly<Record<string, string>> | undefined {
  const set = node.data?.diagramAttributes as Record<string, string> | undefined;
  if (set) return set;
  return kind.id === "vega-lite" || kind.id === "vega" ? chartAttributes(kind.id, undefined) : undefined;
}
