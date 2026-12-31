/**
 * The one reading of the elements of a diagram, by the language it is written in: of a Mermaid one,
 * its first statement says which lister reads it. The host and the page both start here.
 *
 * Pure module with no host API, no DOM and no parser.
 */

import { readClassDiagram } from "./classSource";
import { masked, type DiagramListing } from "./diagramSource";
import { readErDiagram } from "./erSource";
import { readFlowchart } from "./flowchartSource";
import { readPlantUml } from "./plantUmlSource";
import { readSequence } from "./sequenceSource";
import { readStateDiagram } from "./stateSource";

/* Mermaid tells the types apart by these words, whatever follows them on the line. */
const READERS: ReadonlyArray<readonly [RegExp, (source: string) => DiagramListing | undefined]> = [
  [/^\s*sequenceDiagram/u, readSequence],
  [/^\s*classDiagram/u, readClassDiagram],
  [/^\s*stateDiagram/u, readStateDiagram],
  [/^\s*erDiagram/u, readErDiagram],
];

/** Whether the elements of a diagram of the language `kind` are listed, written or kept in a file. */
export const listsElements = (kind: string | undefined): kind is "mermaid" | "plantuml" =>
  kind === "mermaid" || kind === "plantuml";

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-088
/**
 * The elements `source` (its lines separated by LF), a diagram of the language `kind`, writes:
 * `undefined` when it is a diagram of a language or a type whose elements are not listed, or when it
 * cannot be read.
 */
export function readDiagram(source: string, kind = "mermaid"): DiagramListing | undefined {
  if (kind === "plantuml") return readPlantUml(source);
  if (kind !== "mermaid") return undefined;
  const text = masked(source);
  const reader = READERS.find(([header]) => header.test(text));
  return reader ? reader[1](source) : readFlowchart(source);
}
