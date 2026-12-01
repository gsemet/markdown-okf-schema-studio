/**
 * The files of the diagrams of a render: a PlantUML directive's file and the file of a diagram of a
 * registered kind are read under the rules of `{include}`, charged to the include budget and
 * recorded as dependencies. The text of a refusal stays on the node for the page's figure.
 */

import * as path from "../path/hostPath";

import { splitDiagramDirective } from "./diagramDirective";
import { budgetDiagramFileText, describeDiagramFileRefusal } from "./diagramRefusal";
import { diagramFileRequest } from "./diagramSites";
import {
  INCLUDE_BUDGET_MAX_CHARS,
  INCLUDE_BUDGET_MAX_EXPANSIONS,
  type IncludeBudget,
  includeBudgetDiagnostic,
} from "./includeBudget";
import type { MystNode } from "./mystNode";
import type { MystRenderContext, RenderDiagnostic } from "./mystTypes";
import type { BoundedTextRead } from "../security/resource-policy";

// @implements_req SwRS-MDOKFSTUDIO-DIAG-068
/**
 * Reads one diagram file under the rules of `{include}`, charged to the include budget and
 * recorded as a dependency (a missing file inside the roots too, so the preview renders again once
 * it appears). A refusal returns the text to show in place of the diagram, already reported.
 */
async function readBudgetedDiagramFile(
  label: string,
  request: string,
  line: number | undefined,
  sourcePath: string,
  context: MystRenderContext,
  diagnostics: RenderDiagnostic[],
  dependencies: Set<string>,
  budget: IncludeBudget,
): Promise<{ ok: true; path: string; source: string } | { ok: false; message: string }> {
  if (budget.exhausted) {
    return { ok: false, message: budgetDiagramFileText(label, request) };
  }
  const read: BoundedTextRead = context.readDiagramFile
    ? await context.readDiagramFile(request, sourcePath)
    : await (async () => {
      const included = await context.resolveInclude(request, sourcePath);
      return included
        ? { ok: true as const, path: included.path, source: included.source }
        : { ok: false as const, refusal: "missing-resource" as const };
    })();
  if (!read.ok) {
    if (read.candidate) {
      dependencies.add(read.candidate);
    }
    const message = describeDiagramFileRefusal(label, request, read.refusal);
    diagnostics.push({ message, severity: "warning", ...(line === undefined ? {} : { line }) });
    return { ok: false, message };
  }
  dependencies.add(read.path);
  if (
    budget.expansions >= INCLUDE_BUDGET_MAX_EXPANSIONS
    || budget.bytes + read.source.length > INCLUDE_BUDGET_MAX_CHARS
  ) {
    budget.exhausted = true;
    diagnostics.push(includeBudgetDiagnostic(line));
    return { ok: false, message: budgetDiagramFileText(label, request) };
  }
  budget.expansions += 1;
  budget.bytes += read.source.length;
  return { ok: true, path: read.path, source: read.source };
}

// @implements_req SwRS-MDOKFSTUDIO-DIAG-068
/**
 * Reads the diagram file of a `{uml}` / `{plantuml}` directive into its body. A refusal is kept
 * for `normalizeNode` to show.
 */
export async function resolvePlantUmlFile(
  node: MystNode,
  request: string,
  sourcePath: string,
  context: MystRenderContext,
  diagnostics: RenderDiagnostic[],
  dependencies: Set<string>,
  budget: IncludeBudget,
): Promise<void> {
  const read = await readBudgetedDiagramFile(
    "PlantUML", request, node.position?.start?.line, sourcePath, context, diagnostics, dependencies, budget,
  );
  if (!read.ok) {
    node.data = { ...node.data, plantUmlFileError: read.message };
    return;
  }
  node.value = read.source;
  node.data = { ...node.data, plantUmlFile: request, plantUmlBase: read.path };
}

/**
 * The link target of a diagram file named in an included document: the request is relative to that
 * document, the link is followed from the previewed one, so it is written relative to the latter.
 * `undefined` when the node is in the previewed document itself (the request is the target).
 */
function hrefFromDocument(request: string, sourcePath: string, context: MystRenderContext): string | undefined {
  const main = context.sourcePath;
  if (!main || main === sourcePath) return undefined;
  const target = path.resolve(path.dirname(sourcePath), request);
  const relative = path.relative(path.dirname(main), target);
  return relative === "" || path.isAbsolute(relative) ? undefined : relative.split(path.sep).join("/");
}

/**
 * The file of a diagram of a registered kind (a directive with a path, or a drawn image link):
 * its text becomes the node's source, its path as written and as resolved stay on the node, and a
 * refusal is kept for the "diagram figures" pass to show.
 */
// @implements_req SwRS-MDOKFSTUDIO-DIAG-136
export async function resolveDiagramFiles(
  node: MystNode,
  parent: MystNode,
  line: number | undefined,
  sourcePath: string,
  context: MystRenderContext,
  diagnostics: RenderDiagnostic[],
  dependencies: Set<string>,
  budget: IncludeBudget,
): Promise<void> {
  const file = diagramFileRequest(node, parent);
  if (!file) return;
  const read = await readBudgetedDiagramFile(
    file.kind.label, file.request, line, sourcePath, context, diagnostics, dependencies, budget,
  );
  if (!read.ok) {
    node.data = { ...node.data, diagramFileError: read.message };
    return;
  }
  node.data = {
    ...node.data,
    diagramFile: file.request,
    diagramFilePath: read.path,
    diagramFileHref: hrefFromDocument(file.request, sourcePath, context),
    // The directive's options leave its body with the file's text.
    ...(node.type === "mystDirective" ? { diagramDirective: splitDiagramDirective(node) } : {}),
  };
  node.value = read.source;
}
