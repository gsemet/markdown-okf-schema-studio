/**
 * The elements of a PlantUML class, state, component, use case or deployment diagram as its source
 * writes them: what is declared or named without braces (boxes), what holds others between braces
 * (subgraphs) and the links (arrows). Notes, pseudo states, diamonds, ports and the circle a link
 * alone makes are not elements. An object diagram has none. A name is resolved as the engine does:
 * in the frame it is written in, then in those around it, then the only one of the diagram.
 *
 * Pure module with no host API, no DOM and no parser. Each line is read a bounded number of times.
 */

import { UNREADABLE, type Found, type Span } from "./diagramSource";
import { isComputed, type PlantUmlLine, type PlantUmlLines } from "./plantUmlLines";
import type { PlantUmlBox, PlantUmlLink, PlantUmlReading } from "./plantUmlShape";
import { Cursor, closing, note, skipped } from "./plantUmlStatements";
import { ARROW, HIDDEN, written, type Written } from "./plantUmlEnds";

/* Deeper or longer frame paths are not read: each name is looked up in every frame around it, which
   costs their lengths. */
const MAX_DEPTH = 32;
const MAX_PATH = 1000;

const KEYWORDS = "abstract|class|interface|enum|annotation|entity|protocol|struct|exception|metaclass|stereotype|dataclass|record|"
  + "circle|diamond|node|database|cloud|component|usecase|actor|agent|artifact|boundary|card|collections|control|file|folder|frame|"
  + "hexagon|label|package|namespace|person|portin|portout|port|queue|rectangle|stack|storage|object|map|json|state";
const DECLARATION = new RegExp(
  `(?:(?:abstract|static)[ \\t]+(?=(?:class|interface)(?![\\p{L}\\p{N}_])))?(${KEYWORDS})\\/?(?![\\p{L}\\p{N}_])`,
  "iuy",
);
/* What holds members between braces, not other elements; each name of one is of its own frame. */
const MEMBERED = /^(?:abstract|class|interface|enum|annotation|entity|protocol|struct|exception|metaclass|stereotype|dataclass|record|circle)$/u;
const LOCAL = /^(?:abstract|class|interface|enum|annotation|entity|protocol|struct|exception|metaclass|stereotype|dataclass|record|package|namespace)$/u;
const NO_BOX = /^(?:diamond|port|portin|portout)$/u;
const OBJECTS = /^(?:object|map|json)$/u;
/* The frames the engine takes without a name: a brace, after a colour or a stereotype at most. */
const NAMELESS = /^(?:package|node|folder|frame|rectangle|component|database|cloud|storage|card|artifact|file|hexagon|queue|stack)$/u;
const BRACE_AHEAD = /(?:#[^\s{]+[ \t]*)?\{$/y;
const PSEUDO_STATE = /<<[ \t]*(?:choice|fork|join|end|start|entryPoint|exitPoint|inputPin|outputPin|expansionInput|expansionOutput)[ \t]*>>/iu;

const AS = /as(?![\p{L}\p{N}_])/iuy;
const OPEN_QUOTE = /"[^"]*$/y;
const GENERICS = /<(?!<)(?:[^<>]|<[^<>]*>)*>/y;
const STEREOTYPE = /<<.*?>>/y;
const TRAIT = /#{1,2}(?:\[[^\]]*\])?[^\s{[]*|\$[\p{L}\p{N}_]+|\[\[[^\]]*\]\]|order[ \t]+\d+/uy;
const RELATIVES = /(?:extends|implements)(?![\p{L}\p{N}_])/iuy;
const COMMA = /,/y;
const QUALIFIER = /\[(?![[*])[^\]]*\]/y;
const CARDINALITY = /"[^"]*"/y;
const EMPTY = /\{[ \t]*\}$/y;
const OPEN = /\{$/y;
const INLINE = /\{.*\}$/y;
const COLON = /:(?!:)/y;
const DESCRIPTION = /\[$/y;
const TOGETHER = /^together[ \t]*\{$/iu;
const REGION = /^(?:--+|\|\|+)$/u;
const SEPARATOR = /^set[ \t]+(?:separator|namespaceSeparator)[ \t]+::$/iu;
const NOTE_ON_LINK = /^[rh]?note[ \t]+(?:(?:left|right|top|bottom)[ \t]+)?on[ \t]+link/iu;

interface Node {
  path: string;
  id: string;
  /** Where it is first named, and where the first `state` statement of it stands. */
  row: number;
  stateRow?: number;
  first: Written;
  label?: { span: Span; quoted: Span };
  group?: { span: Span; quoted: Span };
  declared: boolean;
  circle: boolean;
  plain: boolean;
}

interface Link {
  from: { key: string; name: string };
  to: { key: string; name: string };
  label: string;
  noted: boolean;
  cards: string[];
  /** Where its arrow element stands; none when the source lists none for it. */
  span?: Span;
  quoted?: Span;
  row: number;
}

const join = (prefix: string, id: string): string => (prefix === "" ? id : `${prefix}.${id}`);

class Graph {
  readonly nodes = new Map<string, Node>();
  private readonly byId = new Map<string, Node[]>();
  readonly links: Link[] = [];
  readonly notes = new Set<string>();
  readonly cuts: Array<readonly [string, string]> = [];
  /** The paths of the frames around the line read. */
  readonly frames: string[] = [];
  state = false;
  doubleColon = false;
  /** How many frames without a name are read. */
  unnamed = 0;

  get prefix(): string {
    return this.frames[this.frames.length - 1] ?? "";
  }

  open(path: string): void {
    if (this.frames.length >= MAX_DEPTH || path.length > MAX_PATH) throw UNREADABLE;
    this.frames.push(path);
  }

  /** The node `name` names on the line `row`: a new one when none is found. */
  node(name: Written, row: number, local = false): Node {
    let id = name.text;
    let found = this.nodes.get(join(this.prefix, id));
    if (!found && !local) {
      for (let at = this.frames.length - 2; at >= -1 && !found; at -= 1) found = this.nodes.get(join(this.frames[at] ?? "", id));
      const same = this.byId.get(id);
      if (!found && same?.length === 1) found = same[0];
      // `A::member` names a member of `A`, unless `::` separates packages.
      const member = id.indexOf("::");
      if (!found && member > 0 && !this.doubleColon) {
        id = id.slice(0, member);
        return this.node({ ...name, text: id, span: [name.span[0], name.span[0] + id.length] }, row);
      }
    }
    if (found) return found;
    const node: Node = { path: join(this.prefix, id), id, row, first: name, declared: false, circle: false, plain: false };
    this.nodes.set(node.path, node);
    const same = this.byId.get(id);
    if (same) same.push(node);
    else this.byId.set(id, [node]);
    return node;
  }

  /** One end of a link: the key it joins and the name an arrow to it keeps. */
  end(name: Written, row: number, side: "from" | "to"): Link["from"] {
    if (name.form === "start") {
      this.state = true;
      return { key: `${side === "from" ? "start" : "end"}:${this.prefix}`, name: name.text };
    }
    if (name.form === "history") return { key: join(this.prefix, name.text), name: name.text };
    const node = this.node(name, row);
    return { key: node.path, name: node.id };
  }
}

/** The quoted cardinality where the cursor stands, when `then` follows it. */
function cardinality(cursor: Cursor, then: (cursor: Cursor) => boolean): { text: string; span: Span } | undefined {
  const at = cursor.at;
  const from = cursor.offset;
  const found = cursor.take(CARDINALITY);
  if (found === undefined) return undefined;
  const span: Span = [from, cursor.offset];
  cursor.blanks();
  if (then(cursor)) return { text: found.slice(1, -1), span };
  cursor.at = at;
  return undefined;
}

/** Goes past a `[qualifier]` only when an end follows it: else the brackets are the end, a component. */
function qualifier(cursor: Cursor): void {
  const at = cursor.at;
  if (cursor.take(QUALIFIER) === undefined) return;
  cursor.blanks();
  const then = cursor.at;
  cursor.at = written(cursor) ? then : at;
}

/** Whether the line is a link, which is then kept. */
function link(graph: Graph, line: PlantUmlLine): boolean {
  const cursor = new Cursor(line);
  const left = written(cursor);
  if (!left) return false;
  cursor.blanks();
  if (cursor.take(QUALIFIER) !== undefined) cursor.blanks();
  const before = cardinality(cursor, (at) => at.sees(ARROW) || at.sees(QUALIFIER));
  if (cursor.take(QUALIFIER) !== undefined) cursor.blanks();
  const from = cursor.offset;
  ARROW.lastIndex = cursor.at;
  const arrow = ARROW.exec(line.text);
  if (!arrow) return false;
  cursor.at += arrow[0].length;
  const to = cursor.offset;
  cursor.blanks();
  qualifier(cursor);
  const after = cardinality(cursor, (at) => !at.done && !at.sees(COLON));
  const right = written(cursor);
  if (!right) return false;
  for (cursor.blanks(); !cursor.done && !cursor.sees(COLON); cursor.blanks()) {
    const extra = cursor.take(STEREOTYPE) ?? cursor.take(TRAIT) ?? cursor.take(QUALIFIER) ?? cursor.take(GENERICS);
    if (extra === undefined) return false;
  }
  const colon = cursor.offset;
  const labelled = cursor.take(COLON) !== undefined;
  const label = labelled ? line.text.slice(cursor.at).trim() : "";
  if (left.pair || right.pair) {
    const [first, second] = (left.pair ?? right.pair)!;
    const name = (text: string): Written => ({ text, span: [line.from, line.from], whole: [line.from, line.from], form: "bare" });
    graph.cuts.push([graph.node(name(first), line.row).path, graph.node(name(second), line.row).path]);
    const other = left.pair ? right : left;
    if (!other.pair) graph.node(other, line.row);
    return true;
  }
  const noted = [left, right].some((one) => one.form === "bare" && graph.notes.has(one.text));
  if (noted) {
    for (const one of [left, right]) if (!graph.notes.has(one.text)) graph.node(one, line.row);
    return true;
  }
  const [head, tail] = [arrow[1], arrow[2]];
  const backwards = head !== undefined && tail === undefined;
  const ends = {
    from: graph.end(left, line.row, backwards ? "to" : "from"),
    to: graph.end(right, line.row, backwards ? "from" : "to"),
  };
  if (head === "()") circle(graph, ends.from.key);
  if (tail === "()") circle(graph, ends.to.key);
  if (HIDDEN.test(arrow[0])) return true;
  const span: Span = labelled ? [colon, line.to] : [before?.span[0] ?? from, after?.span[1] ?? to];
  const cards = [before, after].flatMap((card) => (card ? [card.text] : []));
  graph.links.push({ ...ends, label, noted: false, cards, span, quoted: [line.from, line.to], row: line.row });
  return true;
}

function circle(graph: Graph, key: string): void {
  const node = graph.nodes.get(key);
  if (node) node.circle = true;
}

/**
 * The links of `extends` and `implements`: the keyword, after which a parent is written, is their link.
 * The engine looks for a parent in the frame of the line only, and makes it there else.
 */
function relatives(graph: Graph, cursor: Cursor, node: Node, line: PlantUmlLine, keyword: string): void {
  const span: Span = [cursor.offset - keyword.length, cursor.offset];
  do {
    cursor.blanks();
    const other = written(cursor);
    if (!other) throw UNREADABLE;
    cursor.blanks();
    cursor.take(GENERICS);
    const parent = graph.node(other, line.row, true);
    graph.links.push({ from: { key: node.path, name: node.id }, to: { key: parent.path, name: parent.id }, label: "", noted: false, cards: [],
      span, quoted: [line.from, line.to], row: line.row });
    cursor.blanks();
  } while (cursor.take(COMMA) !== undefined);
}

/** The index of the last line of the body that the line at `index` opens with a brace. */
function body(lines: readonly PlantUmlLine[], index: number): number {
  let depth = 0;
  for (let at = index; at < lines.length; at += 1) {
    for (const one of lines[at]!.text) depth += one === "{" ? 1 : one === "}" ? -1 : 0;
    if (depth <= 0) return at;
  }
  throw UNREADABLE;
}

/**
 * The path segment of a frame without a name opened here, as the engine names it: its stereotype, else a
 * number. The frame is no element; what it holds is.
 */
function nameless(graph: Graph, cursor: Cursor): string | undefined {
  const at = cursor.at;
  const stereotype = cursor.take(STEREOTYPE);
  cursor.blanks();
  if (cursor.sees(BRACE_AHEAD)) return stereotype ?? `##${(graph.unnamed += 1)}`;
  cursor.at = at;
  return undefined;
}

/** The index of the last line of the declaration at `index`, else `undefined`. */
function declaration(graph: Graph, lines: readonly PlantUmlLine[], index: number): number | undefined {
  const line = lines[index]!;
  const cursor = new Cursor(line);
  DECLARATION.lastIndex = 0;
  const head = DECLARATION.exec(line.text);
  let keyword = "";
  if (head) {
    keyword = head[1]!.toLowerCase();
    cursor.at = head[0].length;
    if (OBJECTS.test(keyword)) throw UNREADABLE;
    cursor.blanks();
    const segment = NAMELESS.test(keyword) ? nameless(graph, cursor) : undefined;
    if (segment !== undefined) {
      graph.open(join(graph.prefix, segment));
      return index;
    }
  } else if (line.text.startsWith("<>")) {
    keyword = "diamond";
    cursor.at = 2;
    cursor.blanks();
  } else if (!/^[[(:]/u.test(line.text)) {
    return undefined;
  }
  const primary = written(cursor);
  if (!primary || primary.form === "association" || primary.form === "start") return undefined;
  let end = cursor.offset;
  cursor.blanks();
  let named = primary;
  let label: Span | undefined;
  let last = index;
  if (cursor.take(AS) !== undefined) {
    cursor.blanks();
    if (cursor.sees(OPEN_QUOTE)) {
      last = closing(lines, index + 1, /"/u);
      cursor.at = line.text.length;
    } else {
      const secondary = written(cursor);
      if (!secondary) return undefined;
      const first = secondary.form !== "quoted" && (primary.form === "quoted" || secondary.form !== "signed");
      named = first ? secondary : primary;
      label = (first ? primary : secondary).whole;
    }
    end = cursor.offset;
  }
  const statementHead: Span = [line.from, end];
  const node = graph.node(named, line.row, LOCAL.test(keyword));
  node.declared = true;
  if (label) node.label = { span: label, quoted: statementHead };
  if (keyword === "state") {
    graph.state = true;
    node.stateRow ??= line.row;
  }
  if (NO_BOX.test(keyword)) node.plain = true;
  for (cursor.blanks(); !cursor.done; cursor.blanks()) {
    const stereotype = cursor.take(STEREOTYPE);
    const relative = stereotype === undefined ? cursor.take(RELATIVES) : undefined;
    if (stereotype !== undefined) {
      if (PSEUDO_STATE.test(stereotype)) node.plain = true;
    } else if (relative !== undefined) {
      relatives(graph, cursor, node, line, relative);
    } else if (cursor.sees(EMPTY)) {
      if (!MEMBERED.test(keyword)) node.group = { span: named.whole, quoted: statementHead };
      return last;
    } else if (cursor.sees(OPEN)) {
      if (MEMBERED.test(keyword)) return body(lines, index);
      node.group = { span: named.whole, quoted: statementHead };
      graph.open(node.path);
      return last;
    } else if (MEMBERED.test(keyword) && cursor.sees(INLINE)) {
      return last;
    } else if (cursor.take(COLON) !== undefined) {
      return last;
    } else if (cursor.sees(DESCRIPTION)) {
      return closing(lines, index + 1, /\]$/u);
    } else if (cursor.take(GENERICS) === undefined && cursor.take(TRAIT) === undefined) {
      return undefined;
    }
  }
  return last;
}

/** Whether the line says something of a name: `A : member`. */
function member(graph: Graph, line: PlantUmlLine): boolean {
  const cursor = new Cursor(line);
  const name = written(cursor);
  if (!name || name.form === "association" || name.form === "start") return false;
  cursor.blanks();
  if (cursor.take(COLON) === undefined) return false;
  if (name.form !== "history") graph.node(name, line.row);
  return true;
}

/** The index of the last line of the statement at `index`; {@link UNREADABLE} when it is none. */
function statement(graph: Graph, lines: readonly PlantUmlLine[], index: number): number {
  const line = lines[index]!;
  const { text } = line;
  const noted = note(lines, index);
  if (noted) {
    if (noted.alias !== undefined) graph.notes.add(noted.alias);
    const linked = graph.links[graph.links.length - 1];
    if (linked && NOTE_ON_LINK.test(text)) linked.noted = true;
    return noted.end;
  }
  if (SEPARATOR.test(text)) graph.doubleColon = true;
  const past = skipped(lines, index);
  if (past !== undefined) return past;
  if (TOGETHER.test(text)) {
    graph.open(graph.prefix);
    return index;
  }
  if (text === "}") {
    if (graph.frames.pop() === undefined) throw UNREADABLE;
    return index;
  }
  if (REGION.test(text) && graph.frames.length > 0) return index;
  if (link(graph, line)) return index;
  const declared = declaration(graph, lines, index);
  if (declared !== undefined) return declared;
  if (member(graph, line)) return index;
  throw UNREADABLE;
}

/** The links without those an association class cuts in two. */
function uncut(links: readonly Link[], cuts: Graph["cuts"]): Link[] {
  if (cuts.length === 0) return [...links];
  const pair = (from: string, to: string): string => JSON.stringify(from < to ? [from, to] : [to, from]);
  const cut = new Map<string, number>();
  for (const [from, to] of cuts) cut.set(pair(from, to), (cut.get(pair(from, to)) ?? 0) + 1);
  return links.filter(({ from, to }) => {
    const key = pair(from.key, to.key);
    const left = cut.get(key) ?? 0;
    if (left > 0) cut.set(key, left - 1);
    return left === 0;
  });
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-088
/** The elements of a diagram of boxes and links; throws {@link UNREADABLE} when a line is no statement of one. */
export function readGraphLines(source: string, { lines, macros, includes, calls, loops, branched }: PlantUmlLines): PlantUmlReading {
  const graph = new Graph();
  for (let index = 0; index < lines.length; index += 1) index = statement(graph, lines, index);
  // A name is asked once: one declaration may give its name to every link of its parents.
  const known = new Map<string, boolean>();
  const computed = (...texts: string[]): boolean => texts.some((text) => {
    let is = known.get(text);
    if (is === undefined) known.set(text, (is = isComputed(text, macros)));
    return is;
  });
  const found: Found[] = [];
  const boxes: PlantUmlBox[] = [];
  const groups: PlantUmlBox[] = [];
  for (const node of graph.nodes.values()) {
    if (!node.group && (node.plain || (node.circle && !node.declared))) continue;
    const span = node.group ? node.label?.span ?? node.group.span : node.label?.span ?? node.first.span;
    if (computed(node.id, source.slice(...span))) continue;
    const quoted = node.group?.quoted ?? node.label?.quoted ?? node.first.whole;
    const element = `${node.group ? "group" : "box"}:${node.path}`;
    found.push({ element: node.group ? "subgraph" : "box", id: node.id, name: element, span, quoted });
    (node.group ? groups : boxes).push({ name: element, path: node.path, row: (graph.state ? node.stateRow : undefined) ?? node.row });
  }
  const links: PlantUmlLink[] = uncut(graph.links, graph.cuts).map(({ from, to, label, noted, cards, span, quoted, row }, index) => {
    const ends: PlantUmlLink["ends"] = [from.key, to.key];
    const drawn = noted || computed(label, ...cards) ? undefined : label;
    const shape = { ends, cards, row, ...(branched.has(row) ? { branch: true as const } : {}), ...(drawn === undefined ? {} : { label: drawn }) };
    if (!span || computed(from.name, to.name, label, ...cards)) return shape;
    const element = `link:${index}`;
    found.push({ element: "arrow", from: from.name, to: to.name, name: element, span, quoted: quoted! });
    return { name: element, ...shape };
  });
  const nodes = [...graph.nodes.keys()];
  // A cut takes the first link of its ends, whichever branch it stands in.
  const plain = !includes && !calls && !loops && graph.cuts.length === 0 && !lines.some((line) => computed(line.text));
  return { found, shape: { family: "graph", boxes, groups, messages: [], links, nodes, frames: [], plain } };
}
