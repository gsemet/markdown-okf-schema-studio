/**
 * The elements of a Mermaid flowchart as its source writes them: the boxes, the arrows and the
 * subgraphs, each with the text that defines it, where that text stands and the name Mermaid draws it
 * with. The source is read the way the flowchart grammar of Mermaid reads it, without Mermaid: the
 * host finds the element of a review thread with it, and the page ties it to the drawing. A source
 * that cannot be read gives no element at all, never a guess. One pass: the work grows with the size
 * of the source, whatever it holds.
 *
 * Pure module with no host API, no DOM and no parser.
 */

import {
  MAX_ARROWS,
  SourceReader,
  UNREADABLE,
  listing,
  masked,
  type DiagramListing,
  type Found,
  type Kept,
  type Span,
} from "./diagramSource";
import { bareText, yamlValue, type LabelPlace } from "./diagramLabel";

export { SourceReader };
export type { DiagramElement as FlowElement } from "./diagramSource";

/** A reader that takes the link ids of a flowchart too. */
class LinkReader extends SourceReader {
  private stop: Kept = { from: 1, at: 0 };
  private sign: Kept = { from: 1, at: 0 };

  /**
   * The link id the lexer of Mermaid takes at `at`, its `@` included. The run is matched only when
   * it holds an `@`: a long run without spaces is not read again at each place in it.
   */
  linkId(at: number): string | undefined {
    const stop = this.next(this.stop, ID_STOP, at);
    return this.next(this.sign, ID_SIGN, at + 1) < stop ? this.match(LINK_ID, at) : undefined;
  }
}

const SPACES = /[^\S\n]*/y;
const ANY_SPACE = /\s*/y;
const BLANK_STATEMENTS = /[\s;]*/y;
const STATEMENT_END = /[\n;]|$/y;
const HEADER = /(?:flowchart-elk|flowchart|graph)(?=[\s;]|$)/y;
const DIRECTION_WORD = /\s*(?:(?:LR|RL|TB|BT|TD|BR|v)(?!\w)|[<>^])/y;
const DIRECTION_STATEMENT = /direction\s+(?:TB|BT|RL|LR|TD)/g;
const END = /end(?=[\s;]|$)/y;
const SUBGRAPH = /subgraph(?=[\s;]|$)/y;
const STYLING = /(?:style|linkStyle|classDef|class|click)(?=\s)/y;
const STYLING_PART = /[^\n;"()]*/y;
const ACC_LINE = /(?:accTitle|accDescr)[^\S\n]*:[^\n]*/y;
const ACC_BLOCK = /accDescr\s*\{[^}]*\}/y;
/** The characters of an id, as the lexer of Mermaid takes them. */
const ID = /(?![&"])(?:[A-Za-z0-9!"#$%&'*+.`?\\_/,\p{L}\p{M}]|:(?!::)|-(?=[^>\-.\n])|=(?!=))+/uy;
const LINK_ID = /[^\s"[\](){}|]+@(?=[^{"])/y;
const ID_STOP = /[\s"[\](){}|]/g;
const ID_SIGN = /@(?=[^{"])/g;
const FULL_LINK = /[xo<]?--+[-xo>]|[xo<]?==+[=xo>]|[xo<]?-?\.+-[xo>]?|~~~+/y;
const LINK_OPENING = /[xo<]?(?:--|==|-\.)/y;
/* What closes a link with text: only where it ends counts. */
const NORMAL_END = /"|--+[-xo>]/g;
const THICK_END = /"|==+[=xo>]/g;
const DOTTED_END = /"|(?<!\.)\.+-[xo>]?/g;
const PLAIN_TEXT = /[^[\](){}|"]*/y;
const SLANTED_TEXT = /(?:[^\\/[\](){}|"]|[\\/](?!\]))*/y;
const ELLIPSE_TEXT = /(?:[^()[\]{}|"-]|-(?!\)))*/y;
const PROPERTIES = /[^|\]\n]*\|/y;
const ANNOTATION_PART = /[^"}]*/y;
const TITLE_WORDS = /[^\n;[\](){}|"]*/y;

/** The shapes of a box: what opens it, what may close it and what its unquoted text holds. */
const SHAPES: ReadonlyArray<readonly [string, readonly string[], RegExp]> = [
  ["(((", [")))"], PLAIN_TEXT],
  ["((", ["))"], PLAIN_TEXT],
  ["([", ["])"], PLAIN_TEXT],
  ["(-", ["-)"], ELLIPSE_TEXT],
  ["(", [")"], PLAIN_TEXT],
  ["[[", ["]]"], PLAIN_TEXT],
  ["[(", [")]"], PLAIN_TEXT],
  ["[/", ["/]", "\\]"], SLANTED_TEXT],
  ["[\\", ["\\]", "/]"], SLANTED_TEXT],
  ["[|", ["]"], PLAIN_TEXT],
  ["[", ["]"], PLAIN_TEXT],
  ["{{", ["}}"], PLAIN_TEXT],
  ["{", ["}"], PLAIN_TEXT],
  [">", ["]"], PLAIN_TEXT],
];

/** A link between two groups of boxes. */
interface Link {
  span: Span;
  id?: string;
  labelled: boolean;
  label?: LabelPlace;
}

interface Box {
  first: Span;
  /** The last place that gives the label. */
  labelled?: Span;
  /** The last `@{…}` block, for a box no place gives a label. */
  annotated?: Span;
  /** Where that label is written; none where it cannot be edited. */
  label?: LabelPlace;
}

/** An `@{…}` block that writes a label that is not empty. */
function annotationLabels(written: string): boolean {
  const bare = written.replace(/"[^"]*"/gu, (quoted) => quoted.length > 2 ? "x" : "\"\"");
  return /(?:\{|,|\n)[^\S\n]*label[^\S\n]*:(?![^\S\n]*(?:""|''|[,}\n]))/u.test(bare);
}

/** The label an `@{…}` block writes, or where one is written in a block without one. */
function annotationLabel(reader: SourceReader, block: Span): LabelPlace | undefined {
  const value = yamlValue(reader.text, block, "label");
  if (value) {
    const empty = /^(?:""|'')$/.test(reader.text.slice(...value));
    return { span: value, syntax: "yaml", ...(empty ? { around: ["", ""] } : {}) };
  }
  const written = reader.text.slice(...block);
  const bare = written.replace(/"[^"]*"/gu, "\"\"");
  // A `label:` whose value is not read, such as a block scalar: no second one is written.
  if (/(?:\{|,|\n)[^\S\n]*["']?label["']?[^\S\n]*:/u.test(bare)) return undefined;
  const lines = /^@\{[^\S\n]*\n\s*/.exec(written);
  if (lines) {
    const key = block[0] + lines[0].length;
    const comma = /,\s*$/.test(written.slice(0, lines[0].length));
    return { span: [key, key], syntax: "yaml", around: [comma ? "label: ," : "label: ", ""], ownLine: { after: block[0] + 2 } };
  }
  const to = block[1] - 1;
  const head = written.slice(2, -1).trimEnd();
  const at = head === "" ? to : block[0] + 2 + head.length;
  const before = head === "" || head.endsWith(",") ? " label: " : ", label: ";
  return { span: [at, at], syntax: "yaml", around: [before, ""] };
}

/** The offset after the quoted string that opens at `at` (a Markdown one holds quotes of its own). */
function quoted(reader: SourceReader, at: number): number {
  const markdown = reader.text[at + 1] === "`";
  const close = reader.search(markdown ? /`"/g : /"/g, at + (markdown ? 2 : 1));
  if (!close) throw UNREADABLE;
  return close.index + close.found.length;
}

/** The offset after the text at `at`, quoted or plain, which may not be empty. */
function textEnd(reader: SourceReader, at: number, plain: RegExp): number {
  const from = reader.after(SPACES, at);
  if (reader.text[from] === "\"") return reader.after(ANY_SPACE, quoted(reader, from));
  const to = reader.after(plain, at);
  if (to === at) throw UNREADABLE;
  return to;
}

/** The offset after the shape that opens at `at` and where its text stands, or `undefined` when none does. */
function shapeEnd(reader: SourceReader, at: number): { end: number; text: Span } | undefined {
  const shape = SHAPES.find(([opening]) => reader.text.startsWith(opening, at));
  if (!shape) return undefined;
  const [opening, closings, plain] = shape;
  let from = at + opening.length;
  if (opening === "[|") {
    const properties = reader.match(PROPERTIES, from);
    if (properties === undefined) throw UNREADABLE;
    from += properties.length;
  }
  const to = textEnd(reader, from, plain);
  const closing = closings.find((candidate) => reader.text.startsWith(candidate, to));
  if (!closing) throw UNREADABLE;
  return { end: to + closing.length, text: [from, to] };
}

/** The offset after the `@{…}` block that opens at `at`. */
function annotationEnd(reader: SourceReader, at: number): number {
  let index = at + 2;
  for (;;) {
    index = reader.after(ANNOTATION_PART, index);
    if (reader.text[index] === "}") return index + 1;
    if (reader.text[index] !== "\"") throw UNREADABLE;
    index = quoted(reader, index);
  }
}

/** Whether a link whose text reads `words` has a label, and where it stands. */
function linkLabel(reader: SourceReader, words: string, [from, to]: Span, syntax: "node" | "link"): Pick<Link, "labelled" | "label"> {
  return words === "" ? { labelled: false } : { labelled: true, label: { span: bareText(reader.text, from, to), syntax } };
}

/**
 * The link that starts at `at`, or `undefined` when none does. The link tokens of Mermaid take the
 * white space before them: after some (`spaced`), what opens a link is never read as a link id, so
 * `--e@f-->` is a link with the text `e@f`.
 */
function readLink(reader: LinkReader, at: number, spaced: boolean): Link | undefined {
  let from = at;
  const opens = spaced && (reader.match(FULL_LINK, from) ?? reader.match(LINK_OPENING, from)) !== undefined;
  const named = opens ? undefined : reader.linkId(from);
  if (named !== undefined) from = reader.after(ANY_SPACE, from + named.length);
  const id = named === undefined ? {} : { id: named.slice(0, -1) };
  const full = reader.match(FULL_LINK, from);
  if (full !== undefined) {
    const to = from + full.length;
    const pipe = reader.after(ANY_SPACE, to);
    if (reader.text[pipe] !== "|") return { span: [from, to], labelled: false, ...id };
    const close = textEnd(reader, pipe + 1, PLAIN_TEXT);
    if (reader.text[close] !== "|") throw UNREADABLE;
    const label = reader.text.slice(pipe + 1, close).replace(/["`]/gu, "").trim();
    return { span: [from, close + 1], ...linkLabel(reader, label, [pipe + 1, close], "node"), ...id };
  }
  const opening = reader.match(LINK_OPENING, from);
  if (opening === undefined) {
    if (named !== undefined) throw UNREADABLE;
    return undefined;
  }
  const ending = opening.endsWith("==") ? THICK_END : opening.endsWith("-.") ? DOTTED_END : NORMAL_END;
  const label = from + opening.length;
  let index = label;
  for (;;) {
    const next = reader.search(ending, index);
    if (!next) throw UNREADABLE;
    if (next.found !== "\"") {
      const written = reader.text.slice(label, next.index).replace(/["`]/gu, "").trim();
      return { span: [from, next.index + next.found.length], ...linkLabel(reader, written, [label, next.index], "link"), ...id };
    }
    index = quoted(reader, next.index);
  }
}

/** Whether `text`, the source of a link, carries a label: a bare link names no arrow. */
function linkHasLabel(text: string): boolean {
  try {
    const link = readLink(new LinkReader(text), 0, true);
    return link !== undefined && link.labelled && link.span[1] === text.length;
  } catch {
    return false;
  }
}

/** The elements of a flowchart, gathered while its statements are read. */
class Lister {
  private readonly boxes = new Map<string, Box>();
  private readonly arrows: Found[] = [];
  private readonly subgraphs: Found[] = [];
  private readonly open: Array<{ id?: string; span: Span }> = [];
  private readonly arrowNames = new Set<string>();
  private readonly linkIds = new Set<string>();
  private readonly subgraphNames = new Set<string>();
  private readonly between = new Map<string, number>();
  private linked = 0;
  /** Where the next `direction` statement stands; a line that holds one is one. */
  private direction = -1;

  constructor(private readonly reader: LinkReader) {}

  /** Reads every statement from `at` on. */
  read(at: number): Found[] {
    const { text } = this.reader;
    let index = this.reader.after(BLANK_STATEMENTS, at);
    while (index < text.length) index = this.reader.after(BLANK_STATEMENTS, this.statement(index));
    if (this.open.length > 0) throw UNREADABLE;
    const boxes = [...this.boxes].filter(([id]) => !this.subgraphNames.has(id))
      .map(([id, { first, labelled, annotated, label }]): Found => {
        const span = labelled ?? annotated ?? first;
        // A box no place labels takes one: in its `@{…}` block, else after the id where it is first written.
        const added = labelled ? undefined : annotated
          ? annotationLabel(this.reader, annotated)
          : { span: [first[1], first[1]] as const, syntax: "node" as const, around: ["[\"", "\"]"] as const };
        const place = label ?? added;
        return { element: "box", id, name: id, span, ...(place ? { label: place } : {}) };
      });
    return [...boxes, ...this.arrows, ...this.subgraphs];
  }

  private statement(at: number): number {
    const reader = this.reader;
    const end = reader.match(END, at);
    if (end !== undefined) return this.close(at + end.length);
    const subgraph = reader.match(SUBGRAPH, at);
    if (subgraph !== undefined) return this.subgraph(at + subgraph.length);
    if (this.direction < at) this.direction = reader.search(DIRECTION_STATEMENT, at)?.index ?? reader.text.length;
    const newline = this.lineEnd(at);
    // Mermaid takes that line whole, through the line the value stands on, which may be a later one.
    if (this.direction < newline) {
      const { index, found } = reader.search(DIRECTION_STATEMENT, this.direction)!;
      return this.lineEnd(index + found.length);
    }
    if (reader.match(STYLING, at) !== undefined) return this.skipStyling(at);
    const acc = reader.match(ACC_BLOCK, at) ?? reader.match(ACC_LINE, at);
    if (acc !== undefined) return at + acc.length;
    return this.links(at);
  }

  private nextBreak = -1;

  private lineEnd(at: number): number {
    if (this.nextBreak < at) this.nextBreak = this.reader.search(/\n|$/g, at)!.index;
    return this.nextBreak;
  }

  /** The offset of the end of a style or click statement, whose strings and calls may hold a `;`. */
  private skipStyling(at: number): number {
    let index = at;
    for (;;) {
      index = this.reader.after(STYLING_PART, index);
      const next = this.reader.text[index];
      if (next === "\"") index = quoted(this.reader, index);
      else if (next === "(") {
        const close = this.reader.search(/\)/g, index);
        if (!close) throw UNREADABLE;
        index = close.index + 1;
      } else if (next === ")") index += 1;
      else return index;
    }
  }

  private ended(at: number): number {
    const index = this.reader.after(SPACES, at);
    if (this.reader.match(STATEMENT_END, index) === undefined) throw UNREADABLE;
    return index;
  }

  private close(at: number): number {
    const subgraph = this.open.pop();
    if (!subgraph) throw UNREADABLE;
    // As Mermaid names one without an id: by how many subgraphs were closed before it.
    const name = subgraph.id ?? `subGraph${this.subgraphs.length}`;
    this.subgraphNames.add(name);
    const id = subgraph.id === undefined ? {} : { id: subgraph.id };
    this.subgraphs.push({ element: "subgraph", name, span: subgraph.span, ...id });
    return this.ended(at);
  }

  private subgraph(at: number): number {
    const reader = this.reader;
    const from = reader.after(SPACES, at);
    const isQuoted = reader.text[from] === "\"";
    let to = isQuoted ? quoted(reader, from) : reader.after(TITLE_WORDS, from);
    const words = reader.text.slice(from, to).trim();
    if (words === "") throw UNREADABLE;
    const written = isQuoted ? words.slice(1, -1) : words;
    let id: string | undefined = /\s/u.test(written) ? undefined : written;
    let span: Span = [from, from + words.length];
    const bracket = reader.after(SPACES, to);
    if (reader.text[bracket] === "[") {
      to = textEnd(reader, bracket + 1, PLAIN_TEXT);
      if (reader.text[to] !== "]") throw UNREADABLE;
      to += 1;
      id = written;
      span = [bracket, to];
    }
    this.open.push({ span, ...(id === undefined || id === "" ? {} : { id }) });
    return this.ended(to);
  }

  /** A statement of boxes and the links between them. */
  private links(at: number): number {
    let [group, index] = this.group(at);
    for (;;) {
      const from = this.reader.after(ANY_SPACE, index);
      const link = readLink(this.reader, from, from > index);
      if (!link) break;
      const [next, end] = this.group(this.reader.after(ANY_SPACE, link.span[1]));
      for (const start of group) {
        for (const stop of next) {
          this.arrow(start, stop, link, start === group[group.length - 1] && stop === next[0]);
        }
      }
      group = next;
      index = end;
    }
    return this.ended(index);
  }

  private arrow(from: string, to: string, link: Link, takesId: boolean): void {
    // `a & b --> c & d` links every pair: the count also bounds that work.
    this.linked += 1;
    if (this.linked > MAX_ARROWS) throw UNREADABLE;
    const pair = `${from}\n${to}`;
    const before = this.between.get(pair) ?? 0;
    this.between.set(pair, before + 1);
    const id = takesId && link.id !== undefined && !this.arrowNames.has(link.id) ? link.id : undefined;
    // The names Mermaid gives: 0 for the first link between two ends, then 2, 3 and so on.
    const name = id ?? `L_${from}_${to}_${before === 0 ? 0 : before + 1}`;
    this.arrowNames.add(name);
    if (id !== undefined) this.linkIds.add(id);
    // Mermaid draws no line for an invisible link.
    if (this.reader.text[link.span[0]] === "~") return;
    const label = link.label ? { label: link.label } : {};
    this.arrows.push({ element: "arrow", from, to, name, span: link.span, ...label, ...(id === undefined ? {} : { id }) });
  }

  /** The boxes joined by `&`, and the offset after the last. */
  private group(at: number): [string[], number] {
    const ids: string[] = [];
    let index = at;
    for (;;) {
      const [id, end] = this.box(this.reader.after(SPACES, index));
      ids.push(id);
      const next = this.reader.after(SPACES, end);
      if (this.reader.text[next] !== "&") return [ids, end];
      index = next + 1;
    }
  }

  private box(at: number): [string, number] {
    const reader = this.reader;
    const id = reader.match(ID, at);
    if (id === undefined || id === "end" || reader.linkId(at) !== undefined) throw UNREADABLE;
    let index = at + id.length;
    let shaped: { span: Span; text: Span } | undefined;
    let annotated: Span | undefined;
    const shape = shapeEnd(reader, index);
    if (shape !== undefined) {
      shaped = { span: [index, shape.end], text: shape.text };
      index = shape.end;
    }
    for (;;) {
      const next = reader.after(SPACES, index);
      if (reader.text.startsWith("@{", next)) {
        const end = annotationEnd(reader, next);
        annotated = [next, end];
        index = end;
      } else if (reader.text.startsWith(":::", next)) {
        const name = reader.match(ID, next + 3);
        if (name === undefined) throw UNREADABLE;
        index = next + 3 + name.length;
      } else break;
    }
    // An `@{…}` block on the id of a link or of a subgraph says something of that one: no box.
    if (annotated && (this.linkIds.has(id) || this.subgraphNames.has(id))) return [id, index];
    let box = this.boxes.get(id);
    if (!box) this.boxes.set(id, box = { first: [at, at + id.length] });
    if (shaped) {
      box.labelled = shaped.span;
      box.label = { span: bareText(reader.text, ...shaped.text), syntax: "node" };
    }
    if (annotated) {
      if (annotationLabels(reader.text.slice(...annotated))) {
        box.labelled = annotated;
        box.label = annotationLabel(reader, annotated);
      } else box.annotated = annotated;
    }
    return [id, index];
  }
}

/** The offset of the first statement of a flowchart, or `undefined` for another diagram. */
function headerEnd(reader: SourceReader): number | undefined {
  const at = reader.after(ANY_SPACE, 0);
  const header = reader.match(HEADER, at);
  if (header === undefined) return undefined;
  const to = reader.after(DIRECTION_WORD, at + header.length);
  const end = reader.after(SPACES, to);
  return reader.match(STATEMENT_END, end) === undefined ? undefined : end;
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-088
/**
 * The flowchart `source` writes (its lines separated by LF): `undefined` when it is another kind of
 * diagram, or when it cannot be read.
 */
export function readFlowchart(source: string): DiagramListing | undefined {
  const reader = new LinkReader(masked(source));
  const first = headerEnd(reader);
  return first === undefined ? undefined : listing(source, () => new Lister(reader).read(first), linkHasLabel);
}
