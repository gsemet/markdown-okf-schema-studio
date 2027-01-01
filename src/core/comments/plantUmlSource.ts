/**
 * The one reading of the elements of a PlantUML diagram: a sequence diagram when every statement is
 * one of those, else a diagram of boxes and links, as the engine tries the types. The host and the
 * page both start here.
 *
 * Pure module with no host API, no DOM and no parser.
 */

import { colonLabel, listing, UNREADABLE, type DiagramListing, type Found } from "./diagramSource";
import { readGraphLines } from "./plantUmlGraph";
import { plantUmlLines, type PlantUmlLines } from "./plantUmlLines";
import { readSequenceLines } from "./plantUmlSequence";
import type { PlantUmlReading, PlantUmlShape } from "./plantUmlShape";

export interface PlantUmlListing extends DiagramListing {
  shape: PlantUmlShape;
}

/** What one element is, whichever reader found it. */
const sameAs = ({ element, id, from, to, span }: Found): string => JSON.stringify([element, id, from, to, span]);

/**
 * The boxes and links of a source that also reads as a sequence diagram: an included file can make the
 * engine draw them so. An element the sequence reading does not list the same way has no name.
 */
function asGraph(source: string, lines: PlantUmlLines, listed: PlantUmlReading): PlantUmlShape | undefined {
  let graph: PlantUmlReading;
  try {
    graph = readGraphLines(source, lines);
  } catch (error) {
    if (error === UNREADABLE) return undefined;
    throw error;
  }
  const names = new Map(listed.found.map((one) => [sameAs(one), one.name]));
  const renamed = new Map(graph.found.map((one) => [one.name, names.get(sameAs(one))]));
  const kept = (boxes: PlantUmlShape["boxes"]): PlantUmlShape["boxes"] => boxes.flatMap((box) => {
    const name = renamed.get(box.name);
    return name === undefined ? [] : [{ ...box, name }];
  });
  const links = graph.shape.links.map(({ name, ...link }) => {
    const known = name === undefined ? undefined : renamed.get(name);
    return known === undefined ? link : { ...link, name: known };
  });
  const { shape } = graph;
  return { ...shape, boxes: kept(shape.boxes), groups: kept(shape.groups), links, includes: true, plain: false, macros: lines.macros };
}

/** `text` without a leading byte order mark: it is no part of the first line, whose columns count without it. */
export const withoutByteOrderMark = (text: string): string => text.replace(/^\uFEFF/u, "");

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-088
/**
 * The elements `text` (its lines separated by LF) writes: `undefined` when it cannot be read in
 * full, or is of a type whose elements are not listed.
 */
export function readPlantUml(text: string): PlantUmlListing | undefined {
  const source = withoutByteOrderMark(text);
  let shape: PlantUmlShape | undefined;
  const chart = listing(source, () => {
    const lines = plantUmlLines(source);
    const sequence = readSequenceLines(source, lines);
    const reading = sequence ?? readGraphLines(source, lines);
    const graph = sequence && (lines.includes || lines.later?.includes) ? asGraph(source, lines, sequence) : undefined;
    const includedLater = sequence !== undefined && lines.later?.includes === true;
    shape = {
      ...reading.shape, includes: lines.includes, macros: (sequence && lines.later?.macros) || lines.macros,
      ...(includedLater ? { includedLater } : {}), ...(graph ? { asGraph: graph } : {}),
    };
    return reading.found;
  }, colonLabel);
  return chart && { ...chart, shape: shape! };
}
