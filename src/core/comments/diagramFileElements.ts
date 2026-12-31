/**
 * The elements of the threads on a diagram file. The text of a thread read never reads a file: the
 * element is found in a render of the document, which reads diagram files under its own rules
 * (folders, size, include budget). Nothing here writes.
 */

import { renderMyst, type MystRenderContext } from "../render/mystRenderer";
import { findDiagramTarget } from "./diagramTarget";
import type { DiagramListing } from "./diagramSource";
import type { ThreadSource } from "./inFileSource";
import { listsElements, readDiagram } from "./readDiagram";
import { diagramsByThread } from "./shownCode";

/** Whether an element a thread is about stands in a file: such a read is only good while the file is. */
export const dependsOnFiles = (read: ThreadSource): boolean => read.threads.some((thread) => thread.fileDiagram);

/** `read` without the elements found in files: what a kept read can hold. */
export const withoutFileElements = (read: ThreadSource): ThreadSource => !dependsOnFiles(read) ? read : {
  ...read,
  threads: read.threads.map((thread) => {
    if (!thread.fileDiagram) return thread;
    const { element: _element, ...kept } = thread;
    return kept;
  }),
};

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-088
/**
 * Gives each thread of `read` (the read of `source`, which the caller owns) on a diagram file the
 * element it names in that file today. A file that is not read leaves the thread without one.
 */
export async function findFileElements(source: string, read: ThreadSource, context: MystRenderContext | undefined): Promise<ThreadSource> {
  if (!context || !dependsOnFiles(read)) return read;
  const shown = diagramsByThread((await renderMyst(source, context)).html);
  const charts = new Map<string, DiagramListing | undefined>();
  for (const thread of read.threads) {
    if (!thread.fileDiagram || thread.target?.kind !== "diagram") continue;
    const diagram = shown.get(thread.id)?.[thread.target.diagram - 1];
    if (!diagram || !listsElements(diagram.kind)) continue;
    const text = diagram.source!;
    // The same text read in two languages lists different elements.
    const key = `${diagram.kind}\n${text}`;
    if (!charts.has(key)) charts.set(key, readDiagram(text, diagram.kind));
    const chart = charts.get(key);
    const element = chart && findDiagramTarget(chart, thread.target);
    if (element) thread.element = element;
  }
  return read;
}
