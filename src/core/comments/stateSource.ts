/**
 * The elements of a Mermaid state diagram as its source writes them: the simple states (boxes), the
 * transitions (arrows) and the composite states (subgraphs), each with the name Mermaid draws it
 * with. The source is read the way the state lexer and grammar of Mermaid read it. Start and end
 * points, choices, forks, joins, concurrent regions and notes are not elements; a transition to or
 * from one of them is.
 *
 * Pure module with no host API, no DOM and no parser.
 */

import { bareText, trimmed, type LabelPlace } from "./diagramLabel";
import {
  SourceReader,
  UNREADABLE,
  colonLabel,
  listing,
  maskedEntities,
  type DiagramListing,
  type Found,
  type Kept,
  type Span,
} from "./diagramSource";

/* The rules of the lexer. */
const BLANKS = /[^\S\n]*/y;
const SPACES = /\s*/y;
const COMMENT = /(?:#(?!\w+;)|%%(?!\{))[^\n]*/y;
const HEADER = /stateDiagram(?:-v2)?(?=\s)/iy;
const DIRECTION = /direction\s+(?:tb|bt|rl|lr)/gi;
const ACC_BLOCK = /accDescr\s*\{[^}]*\}/iy;
/** The statements that name no element, and those only the top of the diagram has. */
const SKIPPED =
  /(?:classDef\s+(?:\w+\s+)?|style\s+(?:[\w,]+\s+)?|class\s+(?:\w+(?:,\s*\w+)*)?|accTitle\s*:\s*|accDescr\s*:\s*)[^\n]*/iy;
const TOP_SKIPPED = /(?:scale\s|click(?!\w))[^\n]*/iy;
const HIDE = /hide empty description(?!\w)/iy;
/** A block of another diagram inside this one: not read. */
const EMBED = /mermaid[^\S\n][^\n]*\{[^\S\n]*(?=\n|$)/iy;
const STATE = /state\s+/iy;
const NOTE = /note\s+/iy;
const POINT = /\[\*\]/y;
const ID = /(?:[^:\s\-{@%]|@(?!\{)|%(?!%))+/y;
const DESCRIPTION = /:(?:#\w+;|[^:\n;]|:(?:#\w+;|[^:\n;]))+/y;
const PSEUDO = /<<(?:fork|join|choice)>>|\[\[(?:fork|join|choice)\]\]/gi;
const STRING = /"[^"]*"/y;
const AS = /\s*as\s+/iy;
const ALIAS = /[^\n{]+/y;
const NAME = /[^\s{]+/y;
const NOTE_SIDE = /(?:left|right) of(?!\w)/iy;
const NOTE_TARGET = /[^:\s-]+/y;
const NOTE_LINE = /:(?:#\w+;|[^:\n;])+/y;
const NOTE_END = /\n[^\S\n]*end note(?!\w)/gi;
const FLOATING = /"[^"]*"[^\S\n]*as\s[^\n]*/iy;

interface State {
  /** The id at its first mention. */
  first: Span;
  drawn: boolean;
  /** A choice, fork or join: not an element. */
  pseudo: boolean;
  /** Its first description, which Mermaid draws as its label. */
  title?: { span: Span; quoted: Span };
  /** Where that description is written; for a blank `state "…" as`, where one is written. */
  label?: LabelPlace;
  /** The end of the statement that first names it. */
  after?: number;
  /** Its first body: a composite state. */
  group?: { name: Span; quoted: Span };
}

/** The elements of a state diagram, gathered statement by statement. */
class Lister {
  private at = 0;
  private depth = 0;
  private readonly states = new Map<string, State>();
  private readonly transitions: Found[] = [];
  /** The edges Mermaid numbers: the transitions, and the links of the notes. */
  private edges = 0;
  /** The states the statement being read names first. */
  private fresh: State[] = [];
  private direction: Kept = { from: 1, at: 0 };
  /** The last pseudo-state marker of the line that ends at `end`. */
  private marker = { end: -1, from: -1, to: -1 };

  constructor(private readonly reader: SourceReader) {}

  private text(span: Span): string {
    return this.reader.text.slice(...span);
  }

  /** What the sticky `pattern` matches here, which it passes. */
  private take(pattern: RegExp): Span | undefined {
    const found = this.reader.match(pattern, this.at);
    if (found === undefined) return undefined;
    const from = this.at;
    this.at += found.length;
    return [from, this.at];
  }

  private expect(pattern: RegExp): Span {
    const found = this.take(pattern);
    if (!found) throw UNREADABLE;
    return found;
  }

  /** Passes the blanks and the comment of the line. */
  private blanks(): void {
    this.take(BLANKS);
    this.take(COMMENT);
  }

  /** The state of that id, added where it is first written. */
  private mention(id: string, span: Span): State {
    let found = this.states.get(id);
    if (!found) {
      this.states.set(id, (found = { first: span, drawn: false, pseudo: false }));
      this.fresh.push(found);
    }
    return found;
  }

  private draw(state: State, pseudo = false): void {
    if (!state.drawn) state.pseudo = pseudo;
    state.drawn = true;
  }

  private describe(state: State, span: Span, quoted: Span, label: LabelPlace): void {
    state.pseudo = false;
    if (state.title) return;
    state.title = { span, quoted };
    state.label = label;
  }

  /** The label of the `: text` at `span`. */
  private afterColon([from, to]: Span): LabelPlace {
    return { span: trimmed(this.reader.text, from + 1, to), syntax: "state" };
  }

  /** `:::class`, which names no element. */
  private styled(): void {
    this.blanks();
    if (this.reader.text.startsWith(":::", this.at)) {
      this.at += 3;
      this.blanks();
      this.expect(ID);
    }
    this.blanks();
  }

  /** The `: text` here, if any: the whole of it, and whether it says something. */
  private description(): { span: Span; blank: boolean } | undefined {
    const found = this.take(DESCRIPTION);
    if (!found) return undefined;
    const written = this.text(found).trimEnd();
    return { span: [found[0], found[0] + written.length], blank: !written.slice(1).trim() };
  }

  /** A state at an end of a transition or on its own: its id, as written. */
  private end(): { id: string; span: Span; state?: State } {
    const point = this.take(POINT);
    if (point) return { id: "[*]", span: point };
    const span = this.expect(ID);
    const id = this.text(span);
    return { id, span, state: this.mention(id, span) };
  }

  /** `A`, `A : text`, `A --> B : text`. */
  private stateStatement(): void {
    const first = this.end();
    if (first.state) this.draw(first.state);
    this.styled();
    // Inside a composite state the lexer passes over line ends: the arrow may stand on a later line.
    if (this.depth > 0) {
      const next = this.reader.after(SPACES, this.at);
      if (this.reader.text.startsWith("-->", next)) this.at = next;
    }
    if (!this.reader.text.startsWith("-->", this.at)) {
      const found = this.description();
      if (found && !found.blank && first.state)
        this.describe(first.state, found.span, [first.span[0], found.span[1]], this.afterColon(found.span));
      return;
    }
    const arrow: Span = [this.at, (this.at += 3)];
    this.blanks();
    const second = this.end();
    if (second.state) this.draw(second.state);
    this.styled();
    const label = this.description();
    this.transitions.push({
      element: "arrow",
      from: first.id,
      to: second.id,
      name: `edge${this.edges++}`,
      span: label && !label.blank ? label.span : arrow,
      quoted: [first.span[0], label ? label.span[1] : second.span[1]],
      ...(label && !label.blank ? { label: this.afterColon(label.span) } : {}),
    });
  }

  /** `{` after the name of a state: its body begins. */
  private body(state: State, name: Span, quoted: Span): void {
    this.draw(state);
    state.group ??= { name, quoted };
    this.depth += 1;
  }

  /** Where the last pseudo-state marker of the line that ends at `end` stands, looked for once. */
  private markerOf(end: number): { from: number; to: number } {
    if (this.marker.end !== end) {
      const found = [...this.reader.text.slice(this.at, end).matchAll(PSEUDO)].pop();
      const from = found ? this.at + found.index : -1;
      this.marker = { end, from, to: found ? from + found[0].length : -1 };
    }
    return this.marker;
  }

  /** `state "text" as A`, `state A {`, `state A <<choice>>`; `state A` alone draws nothing. */
  private declaration(keyword: number): void {
    const { reader } = this;
    this.blanks();
    const lineEnd = reader.lineEnd(this.at);
    const marker = this.markerOf(lineEnd);
    if (marker.from >= this.at) {
      const id = reader.text.slice(this.at, marker.from).trim();
      this.draw(this.mention(id, [this.at, this.at + id.length]), true);
      this.at = marker.to;
      return;
    }
    const title = this.take(STRING);
    if (title) {
      this.expect(AS);
      const written = this.expect(ALIAS);
      const alias = this.text(written).replace(/%%.*/, "").trimEnd();
      const id = alias.split(":")[0]!.trim();
      if (!id) throw UNREADABLE;
      const name: Span = [written[0], written[0] + id.length];
      const quoted: Span = [keyword, written[0] + alias.length];
      const state = this.mention(id, name);
      this.draw(state);
      const words = bareText(reader.text, ...title);
      if (this.text(title).slice(1, -1).trim()) this.describe(state, title, quoted, { span: words, syntax: "title" });
      else state.label ??= { span: [title[0] + 1, title[1] - 1], syntax: "title", around: ["", ""] };
      this.blanks();
      if (reader.text[this.at] !== "{") return;
      this.at += 1;
      this.body(state, name, quoted);
      return;
    }
    const name = this.expect(NAME);
    const state = this.mention(this.text(name), name);
    this.blanks();
    if (reader.text[this.at] === "{") {
      this.at += 1;
      this.body(state, name, [keyword, name[1]]);
      return;
    }
    // The words after a name are declarations too, which draw nothing.
    if (reader.text.slice(this.at, lineEnd).includes("{")) throw UNREADABLE;
    this.at = lineEnd;
  }

  /** `note left of A : text`, `… end note`; a note with `as` is not drawn. */
  private note(): void {
    this.blanks();
    if (this.take(FLOATING)) return;
    this.expect(NOTE_SIDE);
    this.take(SPACES);
    const target = this.expect(NOTE_TARGET);
    this.draw(this.mention(this.text(target), target));
    this.edges += 1;
    // The colon of a one-line note may stand on a later line.
    const colon = this.reader.after(SPACES, this.at);
    const written = this.reader.match(NOTE_LINE, colon);
    if (written !== undefined) {
      this.at = colon + written.length;
      return;
    }
    const end = this.reader.search(NOTE_END, this.at);
    if (!end) throw UNREADABLE;
    this.at = end.index + end.found.length;
  }

  /** One statement, from its first character. */
  private statement(): void {
    const { reader } = this;
    const from = this.at;
    const top = this.depth === 0;
    const direction = reader.directionEnd(this.direction, DIRECTION, from);
    if (direction !== undefined) {
      this.at = direction;
      return;
    }
    if (this.take(EMBED)) throw UNREADABLE;
    if (this.take(SKIPPED) || this.take(ACC_BLOCK) || this.take(HIDE) || (top && this.take(TOP_SKIPPED))) return;
    if (this.take(STATE)) this.declaration(from);
    else if (this.take(NOTE)) this.note();
    else if (!top && reader.text.startsWith("--", from) && reader.text[from + 2] !== ">") this.at = from + 2;
    else this.stateStatement();
  }

  read(): Found[] {
    this.take(SPACES);
    this.expect(HEADER);
    const { length } = this.reader.text;
    for (;;) {
      this.take(SPACES);
      while (this.take(COMMENT)) this.take(SPACES);
      if (this.at >= length) break;
      if (this.reader.text[this.at] !== "}") {
        this.statement();
        for (const state of this.fresh.splice(0)) state.after = this.at;
      } else if (this.depth > 0) {
        this.at += 1;
        this.depth -= 1;
      } else throw UNREADABLE;
    }
    if (this.depth > 0) throw UNREADABLE;
    const found: Found[] = [];
    for (const [id, { first, drawn, pseudo, title, label, after, group }] of this.states) {
      if (group)
        found.push({
          element: "subgraph",
          id,
          name: id,
          span: title?.span ?? group.name,
          quoted: title?.quoted ?? group.quoted,
        });
      else if (drawn && !pseudo) {
        // A state no place describes takes a declaration of its own.
        const added: LabelPlace = { span: first, syntax: "title", around: ["state \"", `" as ${id}`], ownLine: { after: after! } };
        found.push({ element: "box", id, name: id, span: title?.span ?? first, quoted: title?.quoted ?? first, label: label ?? added });
      }
    }
    return [...found, ...this.transitions];
  }
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-088
/** The state diagram `source` writes (its lines separated by LF): `undefined` when it cannot be read. */
export function readStateDiagram(source: string): DiagramListing | undefined {
  const reader = new SourceReader(maskedEntities(source));
  return listing(source, () => new Lister(reader).read(), colonLabel);
}
