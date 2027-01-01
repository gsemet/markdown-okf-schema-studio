/**
 * What the source of a PlantUML diagram says the engine draws: what the page needs to tie each
 * drawn element to one element of the listing, or to none.
 *
 * Pure module with no host API, no DOM and no parser.
 */

import type { Found } from "./diagramSource";

/** A participant, a box or a group. */
export interface PlantUmlBox {
  /** The name of its element in the listing. */
  name: string;
  /** What the engine names it: the ids of the frames around it and its own, joined by dots. */
  path: string;
  /** The line it is drawn from, as the engine counts it. */
  row: number;
  /** A participant that a page after the first is the first to write. */
  later?: true;
}

export interface PlantUmlMessage {
  /** The name of its element in the listing; none when the source does not list it. */
  name?: string;
  row: number;
  /** The participants it joins; a message from or to the outside names its one participant twice. */
  ends: readonly [string, string];
  /** As the source writes it, without its colon; none when the source does not say what is drawn. */
  label?: string;
  /** Written between `!if`, `!ifdef` or `!ifndef` and its `!endif`. */
  branch?: true;
}

export interface PlantUmlLink {
  name?: string;
  /** The paths of the two ends, in the order the source writes them. */
  ends: readonly [string, string];
  label?: string;
  /** The cardinalities beside the ends. */
  cards: readonly string[];
  row: number;
  branch?: true;
}

/** A `box` of a sequence diagram that holds a participant, listed or not. */
export interface PlantUmlFrame {
  name?: string;
  /** Empty when it has none. */
  title: string;
  participants: readonly string[];
}

export interface PlantUmlShape {
  /** Whether it is drawn as a sequence diagram, or as boxes and the links between them. */
  family: "sequence" | "graph";
  boxes: readonly PlantUmlBox[];
  groups: readonly PlantUmlBox[];
  messages: readonly PlantUmlMessage[];
  /** Every link drawn, in the order the source writes them. */
  links: readonly PlantUmlLink[];
  /** The paths of all a link may join, listed or not. */
  nodes: readonly string[];
  frames: readonly PlantUmlFrame[];
  /** Whether the first page includes another text. */
  includes: boolean;
  /** Whether a later page includes another text, of a sequence diagram. */
  includedLater?: boolean;
  /** The names the source defines. */
  macros: ReadonlySet<string>;
  /** Whether no include, call, loop, variable or defined name can draw a link the lines do not write. */
  plain?: boolean;
  /**
   * Of a diagram listed as a sequence one that includes a file: how it stands when the file makes the
   * engine draw boxes and links, under the names of the elements listed.
   */
  asGraph?: PlantUmlShape;
}

/**
 * A path or qualified name without the numbers of the frames that have no name: the engine counts them in a
 * way the source does not tell.
 */
export const unnumbered = (name: string): string => name.replace(/(^|\.|:)\.\.\d+(?=\.|$)/gu, "$1..");

/** What one reader of a diagram type finds. */
export interface PlantUmlReading {
  found: Found[];
  shape: Omit<PlantUmlShape, "includes" | "includedLater" | "macros" | "asGraph">;
}
