/**
 * Which drawn element of a PlantUML diagram is which element of its source (CR 733). The engine marks
 * no element with the name the source gives it, so each is tied by what it does mark: the name and
 * line of a box or a frame, the line and ends of a message, the ends of a link and its place among the
 * links of the same ends. An element is tied only when one drawn fits one written; in doubt it has no
 * drawing, so that a click never comments another element.
 *
 * Pure module with no host API and no DOM.
 */

import { doubtedByRows, doubtedByTexts, writtenName, type PlantUmlDoubt } from "../../core/comments/plantUmlDoubt";
import { unnumbered, type PlantUmlLink, type PlantUmlShape } from "../../core/comments/plantUmlShape";
import { type DrawingArea, type DrawnElement, labelled, union } from "./diagramLayout";
import type { DrawnLink, DrawnText, PlantUmlDrawn } from "./plantUmlDrawn";

/** What the drawing was made from. */
export interface PlantUmlDrawnFrom {
  builtin: boolean;
  /** Of the built-in engine: the texts it was given for the includes. */
  includedTexts?: readonly string[];
  /** Of a JAR or a command: the lines the host found in doubt. */
  doubtedRows?: string;
}

/** A name as the engine writes it in its drawing. */
const sanitised = (name: string): string => name.replace(/[^A-Za-z0-9_\-. ]/gu, ".");
/** The path of a box or a frame as a drawing of boxes and links names it. */
const drawnPath = (path: string): string => unnumbered(sanitised(path));
/** The key of the end of a link, or of a frame path, as a drawing names it. */
function drawnKey(key: string): string {
  const pseudo = /^(?:start|end):/u.exec(key)?.[0] ?? "";
  return pseudo + drawnPath(key.slice(pseudo.length));
}

const CODE_POINT = /<U\+([0-9A-F]{4,5})>|&#(\d{1,6});/giu;
const URL = /^[^\s{}|]*/u;
const CREOLE = /<\/?(?:b|i|u|s|w|color|back|size|font|strike|del|sub|sup|plain|mono)(?:[ :][^<>]*)?>|<(?:[&$#][^<>]*|img[ :][^<>]*|:[^<>]*:)>/giu;

/** Each `[[url {tooltip} shown]]` as it is drawn: what it shows, else its url. Read once, left to right. */
function unlinked(text: string): string {
  let out = "";
  let at = 0;
  for (let open = text.indexOf("[["); open >= 0; open = text.indexOf("[[", at)) {
    const close = text.indexOf("]]", open + 2);
    if (close < 0) break;
    const inner = text.slice(open + 2, close);
    const url = URL.exec(inner)![0];
    let rest = inner.slice(url.length).trimStart();
    const tip = rest.startsWith("{") ? rest.indexOf("}") : -1;
    if (tip >= 0) rest = rest.slice(tip + 1).trimStart();
    out += text.slice(at, open) + (rest || url);
    at = close + 2;
  }
  return out + text.slice(at);
}

/** What is left of a text once drawn: its letters and digits. */
const letters = (text: string): string => text.replace(/[^\p{L}\p{N}]/gu, "");
/** The letters and digits a source text is drawn with: without its creole marks and escapes. */
const written = (text: string): string => letters(unlinked(text
  .replace(CODE_POINT, (_all, hex: string | undefined, decimal: string | undefined) =>
    String.fromCodePoint(hex === undefined ? Number(decimal) : Number.parseInt(hex, 16))))
  .replace(CREOLE, "")
  .replace(/\\[nlrt]/gu, ""));
const shown = (texts: readonly DrawnText[]): string => letters(texts.map((text) => text.text).join(""));

/** The drawn value of each element: none when two drawn fit it, or when it fits two written. */
function single<K, V>(candidates: ReadonlyArray<readonly [K, readonly V[]]>): Array<[K, V]> {
  const claims = new Map<V, number>();
  for (const [, values] of candidates) for (const value of values) claims.set(value, (claims.get(value) ?? 0) + 1);
  return candidates.flatMap(([key, values]) => (values.length === 1 && claims.get(values[0]!) === 1 ? [[key, values[0]!] as [K, V]] : []));
}

const grouped = <T>(all: readonly T[], keyOf: (one: T) => string | undefined): Map<string, T[]> => {
  const groups = new Map<string, T[]>();
  for (const one of all) {
    const key = keyOf(one);
    if (key === undefined) continue;
    const group = groups.get(key);
    if (group) group.push(one);
    else groups.set(key, [one]);
  }
  return groups;
};

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-089
/** Whether an included text can have drawn what the source writes on a line. */
function doubts(shape: PlantUmlShape, from: PlantUmlDrawnFrom): PlantUmlDoubt {
  if (!shape.includes && !shape.includedLater) return () => false;
  // Of a JAR or a command, the host read the included texts: without its answer, all is in doubt.
  if (!from.builtin) return from.doubtedRows === undefined ? () => true : doubtedByRows(shape, from.doubtedRows);
  return from.includedTexts?.length ? doubtedByTexts(shape.macros, from.includedTexts) : () => true;
}

/** How many of the ascending `all` are under `limit`, or also at it with `at`. */
function countUnder(all: ReadonlyArray<{ centre: number }>, limit: number, at: boolean): number {
  let [low, high] = [0, all.length];
  while (low < high) {
    const middle = (low + high) >> 1;
    const { centre } = all[middle]!;
    if (centre < limit || (at && centre === limit)) low = middle + 1;
    else high = middle;
  }
  return low;
}

const tiedKey = (kind: "box" | "arrow" | "subgraph", name: string): string => `${kind}\n${name}`;

/** The participants, messages and `box` frames of a sequence diagram. */
function tieSequence(drawn: PlantUmlDrawn, shape: PlantUmlShape, doubted: PlantUmlDoubt, unread: boolean): Map<string, DrawnElement> {
  const tied = new Map<string, DrawnElement>();
  const heads = drawn.heads.filter((head) => !head.tail);
  const tails = new Map(drawn.heads.filter((head) => head.tail).map((head) => [head.uid, head.area]));
  const at = (row: number, name: string): string => `${row}\n${name}`;
  const headsAt = grouped(heads, (head) => at(head.row, head.name));
  const boxes = shape.boxes.map((box) => [box, headsAt.get(at(box.row, sanitised(box.path))) ?? []] as const);
  for (const [box, head] of single(boxes)) {
    // The first page draws the participants of the later ones, an include of theirs too.
    if ((shape.includes || box.later) && doubted(box.row, [writtenName(box.path)])) continue;
    const twin = tails.get(head.uid);
    tied.set(tiedKey("box", box.name), { area: head.area, ...(twin ? { twin } : {}) });
  }

  const names = new Map(drawn.heads.map((head) => [head.uid, head.name]));
  const pair = (row: number, ends: readonly string[]): string => JSON.stringify([row, ...[...ends].sort()]);
  const messages = grouped(drawn.messages, (message) => pair(message.row, message.ends.map((uid) => names.get(uid) ?? uid)));
  for (const message of shape.messages) {
    if (message.name === undefined) continue;
    if (message.branch && shape.includes && doubted(message.row, message.ends.map(writtenName))) continue;
    const same = messages.get(pair(message.row, message.ends.map(sanitised))) ?? [];
    const label = message.label === undefined ? undefined : written(message.label);
    // An automatic number is a bold text before the label.
    const fitting = label === undefined ? same : same.filter(({ texts }) =>
      shown(texts) === label || (texts[0]?.bold === true && shown(texts.slice(1)) === label));
    if (fitting.length !== 1) continue;
    const { arrow, texts } = fitting[0]!;
    tied.set(tiedKey("arrow", message.name), labelled(arrow, texts.map((text) => text.area).reduce<DrawingArea | undefined>(
      (all, area) => (all ? union(all, area) : area), undefined)));
  }

  // The frames are drawn in the order the source opens them, those without a participant not at all.
  // Sorted once: a frame reads the heads inside it, not every head of a source of many pages.
  const standing = heads.map((head) => ({ name: head.name, centre: head.area.x + head.area.width / 2 }))
    .sort((one, other) => one.centre - other.centre);
  const holds = !unread && shape.frames.length === drawn.frames.length && shape.frames.every((frame, index) => {
    const { area, title } = drawn.frames[index]!;
    const inside = new Set(standing.slice(countUnder(standing, area.x, true), countUnder(standing, area.x + area.width, false))
      .map((head) => head.name));
    return inside.size === frame.participants.length && frame.participants.every((id) => inside.has(sanitised(id)))
      && written(frame.title) === letters(title);
  });
  if (holds) {
    shape.frames.forEach((frame, index) => {
      if (frame.name !== undefined) tied.set(tiedKey("subgraph", frame.name), { area: drawn.frames[index]!.area });
    });
  }
  return tied;
}

/**
 * The end each drawn link id stands for. A node the drawing names is that node. The others (a fork, an
 * interface circle) are told by the links they have with a named node, in their order.
 */
function endsOf(drawn: PlantUmlDrawn, shape: PlantUmlShape): Map<string, string | null> {
  const nodes = new Set(shape.nodes.map(drawnPath));
  const ends = new Map<string, string | null>();
  for (const node of drawn.nodes) {
    if (nodes.has(node.name) || /^(?:start|end):/u.test(node.name)) ends.set(node.id, node.name);
  }
  const named = new Set(ends.values());
  // For each named node, the unnamed ends it is linked with: as drawn and as written, each in order.
  const there = new Map<string | null | undefined, string[]>();
  const said = new Map<string | null | undefined, string[]>();
  const add = (to: typeof there, node: string, end: string): void => {
    const known = to.get(node);
    if (known) known.push(end);
    else to.set(node, [end]);
  };
  for (const { ends: [one, other] } of drawn.links) {
    const [first, second] = [ends.get(one), ends.get(other)];
    if (first && !ends.has(other)) add(there, first, other);
    else if (second && !ends.has(one)) add(there, second, one);
  }
  for (const link of shape.links) {
    const [one, other] = link.ends.map(drawnKey) as [string, string];
    if (named.has(one) && !named.has(other)) add(said, one, other);
    else if (named.has(other) && !named.has(one)) add(said, other, one);
  }
  const learned = new Map<string, string | null>();
  for (const [node, drawnEnds] of there) {
    const writtenEnds = said.get(node) ?? [];
    drawnEnds.forEach((id, index) => {
      const key = drawnEnds.length === writtenEnds.length ? writtenEnds[index]! : null;
      const before = learned.get(id);
      learned.set(id, before === undefined || before === key ? key : null);
    });
  }
  for (const [id, key] of learned) ends.set(id, key);
  return ends;
}

/** The boxes, frames and links of the other types. */
function tieGraph(drawn: PlantUmlDrawn, shape: PlantUmlShape, doubted: PlantUmlDoubt): Map<string, DrawnElement> {
  const tied = new Map<string, DrawnElement>();
  const listed = [...shape.boxes.map((box) => ["box", box] as const), ...shape.groups.map((group) => ["subgraph", group] as const)];
  const named = grouped(drawn.nodes, (node) => node.name);
  const candidates = listed.map((entry) => [entry,
    (named.get(drawnPath(entry[1].path)) ?? []).filter((node) => node.row === entry[1].row)] as const);
  for (const [[kind, box], node] of single(candidates)) {
    if (!shape.includes || !doubted(box.row, [writtenName(box.path)])) tied.set(tiedKey(kind, box.name), { area: node.area });
  }

  const ends = endsOf(drawn, shape);
  const pair = (keys: readonly string[]): string => JSON.stringify([...keys].sort());
  const there = grouped<DrawnLink>(drawn.links, (link) => {
    const keys = link.ends.map((id) => ends.get(id));
    return keys.every((key) => typeof key === "string") ? pair(keys as string[]) : undefined;
  });
  const links = grouped<PlantUmlLink>(shape.links, (link) => pair(link.ends.map(drawnKey)));
  for (const [key, same] of links) {
    const drawnSame = there.get(key) ?? [];
    if (drawnSame.length !== same.length) continue;
    const read = same.map((link, index) => labelOf(link, drawnSame[index]!));
    if (read.some((one) => one === null)) continue;
    // With a link of a branch among them, their order does not say which is drawn: its line does, and
    // without one nothing but the lines may draw a link.
    const branched = same.some((link) => link.branch);
    same.forEach((link, index) => {
      const { arrow, row } = drawnSame[index]!;
      if (link.name === undefined || (branched && !(Number.isNaN(row) ? shape.plain : row === link.row))) return;
      if (link.branch && shape.includes && doubted(link.row, link.ends.map(writtenName))) return;
      tied.set(tiedKey("arrow", link.name), labelled(arrow, read[index]!.area));
    });
  }
  return tied;
}

/** The area of the label of the drawn link, when its texts are those the source writes; else `null`. */
function labelOf({ label, cards }: PlantUmlLink, { texts }: DrawnLink): { area: DrawingArea | undefined } | null {
  const rest = [...texts];
  for (const card of cards) {
    // Cleaned once: the source may be long, and so may the texts beside the link.
    const wanted = written(card);
    const at = rest.findIndex((text) => letters(text.text) === wanted);
    if (at >= 0) rest.splice(at, 1);
  }
  if (label !== undefined && shown(rest) !== written(label)) return null;
  return { area: rest.map((text) => text.area).reduce<DrawingArea | undefined>((all, area) => (all ? union(all, area) : area), undefined) };
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-089
/** Where each element of `shape` stands in the drawing, by its kind and name; those in doubt are left out. */
export function tiePlantUml(drawn: PlantUmlDrawn, shape: PlantUmlShape, from: PlantUmlDrawnFrom): Map<string, DrawnElement> {
  // The engine chooses the type of a diagram itself: a drawing of another one ties nothing, but that
  // an included file makes.
  const doubted = doubts(shape, from);
  if (drawn.family === shape.family) {
    // A JAR or command whose includes the host could not all read: no group either, of any kind.
    const unread = shape.includes && !from.builtin && from.doubtedRows === undefined;
    return shape.family === "sequence" ? tieSequence(drawn, shape, doubted, unread) : tieGraph(drawn, shape, doubted);
  }
  return drawn.family === "graph" && shape.asGraph ? tieGraph(drawn, shape.asGraph, doubted) : new Map();
}
