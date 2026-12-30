/**
 * The elements of a Mermaid class diagram as its source writes them: the classes (boxes), the
 * relations, the link of an interface circle included (arrows), and the namespaces the source
 * opens (subgraphs), each with the name Mermaid draws it with. The source is read the way the class
 * lexer and grammar of Mermaid read it. Notes, their links and the interface circle are not
 * elements, nor is a namespace Mermaid only makes for a dotted name.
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
const COMMENT = /%%[^\n]*/y;
const TOKEN =
  /"[^"]*"|~[^~]*~|`[^`]+`|(?:classDiagram-v2|classDiagram|style|classDef|namespace|class|cssClass|callback|link|click|note for|note|href)(?!\w)|<<|>>|<\||\|>|>|<|\*|o(?!\w)|\(\)|--|\.\.|:[^:\n;]+|:::|[A-Za-z0-9_]+|\p{L}|\[\*\]|./uy;
const KEYWORDS = new Set("classDiagram-v2 classDiagram style classDef namespace class cssClass callback link click note href".split(" "));
const DIRECTION = /direction\s+(?:TB|BT|RL|LR)/g;
const ACC = /(?:accTitle|accDescr)\s*:\s*[^\n]*|accDescr\s*\{[^}]*\}/y;
const BODY = /[^{}]*\}/y;
/** The relation types written beside the line of a relation. */
const TYPES = new Set(["<|", "|>", ">", "<", "*", "o", "()"]);

interface Token {
  /** A keyword or a sign as written, or what the token is. */
  kind: string;
  from: number;
  to: number;
}

interface Name {
  id: string;
  /** Where the name starts, a backtick included. */
  from: number;
  /** Where the id stands. */
  span: Span;
  /** Where the name ends, its generic type included. */
  end: number;
}

interface ClassBox {
  first: Span;
  labelled?: { span: Span; quoted: Span };
  /** Where that label is written; for an empty one, where one is written. */
  label?: LabelPlace;
  /** Where the name ends in its last `class` statement. */
  declared?: number;
  /** The name as first written, and the end of the statement that first names it. */
  name: Span;
  after?: number;
}

interface Namespace {
  name: Span;
  quoted: Span;
  label?: { span: Span; quoted: Span };
}

/** A namespace path: its full name, built once from the one around it, and the paths inside it. */
interface Path {
  id: string;
  parts: Map<string, Path>;
  /** Where the source first opens it: the outer one of `namespace A.B` alone is not listed. */
  opened?: Namespace;
}

/** What a token is: the sign or keyword itself, or the sort of text it holds. */
function kindOf(found: string): string {
  if (found[0] === '"') return "string";
  if (found[0] === "~") return "generic";
  if (found[0] === "`") return "quoted";
  if (found.startsWith(":") && found.length > 1 && found !== ":::") return "label";
  if (found === "--" || found === "..") return "line";
  if (KEYWORDS.has(found) || found === "note for" || found === "o") return found;
  return /^[\p{L}\p{N}_]/u.test(found) ? "word" : found;
}

/** The elements of a class diagram, gathered statement by statement. */
class Lister {
  private at = 0;
  private peeked: Token | undefined;
  private readonly classes = new Map<string, ClassBox>();
  /** The namespaces the source opens, by their path. */
  private readonly namespaces: Path[] = [];
  private readonly paths: Path = { id: "", parts: new Map() };
  private readonly relations: Found[] = [];
  /** The namespaces left open. */
  private readonly open: Path[] = [];
  private interfaces = 0;
  /** The classes the statement being read names first. */
  private fresh: ClassBox[] = [];
  private direction: Kept = { from: 1, at: 0 };

  constructor(private readonly reader: SourceReader) {}

  private lex(): Token {
    const { reader } = this;
    let from = reader.after(COMMENT, reader.after(BLANKS, this.at));
    if (from >= reader.text.length) return { kind: "eol", from, to: from };
    if (reader.text[from] === "\n") return { kind: "eol", from, to: reader.after(SPACES, from) };
    const found = reader.match(TOKEN, from)!;
    // A quote, a tilde or a backtick that nothing closes.
    if (found === '"' || found === "~" || found === "`") throw UNREADABLE;
    return { kind: kindOf(found), from, to: from + found.length };
  }

  private peek(): Token {
    return (this.peeked ??= this.lex());
  }

  private take(): Token {
    const token = this.peek();
    this.peeked = undefined;
    this.at = token.to;
    return token;
  }

  private expect(kind: string): Token {
    const token = this.take();
    if (token.kind !== kind) throw UNREADABLE;
    return token;
  }

  private text(span: Span): string {
    return this.reader.text.slice(...span);
  }

  /** Whether a token may be a part of a name. */
  private namePart({ kind }: Token): boolean {
    return kind === "word" || kind === "quoted" || kind === "-";
  }

  /** A class or namespace name: its parts, the blanks between them left out, and its generic. */
  private name(): Name {
    const first = this.peek();
    if (!this.namePart(first)) throw UNREADABLE;
    const parts: string[] = [];
    let to = first.from;
    for (;;) {
      const token = this.peek();
      if (this.namePart(token) || token.kind === ".") {
        const part = this.text([token.from, token.to]);
        parts.push(token.kind === "quoted" ? part.slice(1, -1) : part);
      } else break;
      to = this.take().to;
      if (token.kind === "quoted") break;
    }
    const id = parts.join("");
    const span: Span = first.kind === "quoted" ? [first.from + 1, first.from + 1 + id.length] : [first.from, to];
    if (this.peek().kind === "generic") to = this.take().to;
    return { id, from: first.from, span, end: to };
  }

  /** The class of that name, added where it is first written. */
  private mention({ id, span, from, end }: Name): ClassBox {
    let found = this.classes.get(id);
    if (!found) {
      this.classes.set(id, (found = { first: span, name: [from, end] }));
      this.fresh.push(found);
    }
    return found;
  }

  /** `["text"]` after a name. */
  private label(): Span | undefined {
    if (this.peek().kind !== "[") return undefined;
    const from = this.take().from;
    this.expect("string");
    return [from, this.expect("]").to];
  }

  private body(): void {
    this.take();
    const to = this.reader.after(BODY, this.at);
    if (to === this.at) throw UNREADABLE;
    this.at = to;
  }

  private classStatement(): void {
    this.take();
    const name = this.name();
    const found = this.mention(name);
    const label = this.label();
    found.declared = name.end;
    if (label) {
      const span = bareText(this.reader.text, label[0] + 1, label[1] - 1);
      const empty = label[1] - label[0] <= 4;
      found.labelled = empty ? undefined : { span: label, quoted: [name.from, label[1]] };
      found.label = { span, syntax: "string", ...(empty ? { around: ["", ""] } : {}) };
    }
    if (this.peek().kind === ":::") {
      this.take();
      this.expect("word");
    } else if (this.peek().kind === "<<") {
      this.take();
      this.expect("word");
      this.expect(">>");
    }
    if (this.peek().kind === "{") this.body();
  }

  /**
   * The path of the namespace `name` written inside `outer`, found part by part: a full name is never
   * read again, so the cost does not grow with the depth.
   */
  private path(outer: Path, name: string): Path {
    let found = outer;
    for (const part of name.split(".")) {
      let next = found.parts.get(part);
      if (!next) found.parts.set(part, (next = { id: found === this.paths ? part : `${found.id}.${part}`, parts: new Map() }));
      found = next;
    }
    return found;
  }

  /** Where a class no place labels takes a label: its `class` statement, else one of its own. */
  private newLabel({ first, declared, name, after }: ClassBox): LabelPlace {
    const around = ["[\"", "\"]"] as const;
    if (declared !== undefined) return { span: [declared, declared], syntax: "string", around };
    return { span: first, syntax: "string", around: [`class ${this.text(name)}${around[0]}`, around[1]], ownLine: { after: after! } };
  }

  private namespaceStatement(): void {
    const keyword = this.take();
    const name = this.name();
    const label = this.label();
    this.expect("{");
    const path = this.path(this.open[this.open.length - 1] ?? this.paths, name.id);
    this.open.push(path);
    if (!path.opened) {
      path.opened = { name: name.span, quoted: [keyword.from, name.span[1]] };
      this.namespaces.push(path);
    }
    if (label && label[1] - label[0] > 4) path.opened.label = { span: label, quoted: [keyword.from, label[1]] };
  }

  private note(): void {
    if (this.take().kind === "note for") this.name();
    this.expect("string");
  }

  private relation(first: Name): void {
    let token = this.take();
    const linkFrom = token.from;
    if (token.kind === "string") token = this.take();
    let start = false;
    let lollipopStart = false;
    if (TYPES.has(token.kind)) {
      start = true;
      lollipopStart = token.kind === "()";
      token = this.take();
    }
    if (token.kind !== "line") throw UNREADABLE;
    let linkTo = token.to;
    let end = false;
    let lollipopEnd = false;
    if (TYPES.has(this.peek().kind)) {
      end = true;
      lollipopEnd = this.peek().kind === "()";
      linkTo = this.take().to;
    }
    if (this.peek().kind === "string") linkTo = this.take().to;
    const second = this.name();
    const label = this.peek().kind === "label" ? this.take() : undefined;
    const labelTo = label && label.from + this.text([label.from, label.to]).trimEnd().length;
    // The end of an interface circle is a circle Mermaid numbers, not a class.
    let from = first.id;
    let to = second.id;
    if (lollipopStart && !end) {
      this.mention(second);
      from = `interface${this.interfaces++}`;
    } else if (lollipopEnd && !start) {
      this.mention(first);
      to = `interface${this.interfaces++}`;
    } else {
      this.mention(first);
      this.mention(second);
    }
    const bare = label === undefined || !this.text([label.from + 1, label.to]).trim();
    this.relations.push({
      element: "arrow",
      from: first.id,
      to: second.id,
      name: `id_${from}_${to}_${this.relations.length + 1}`,
      span: bare ? [linkFrom, linkTo] : [label.from, labelTo!],
      quoted: [first.from, labelTo ?? second.end],
      ...(bare ? {} : { label: { span: trimmed(this.reader.text, label.from + 1, labelTo!), syntax: "relation" } }),
    });
  }

  /** A statement led by a class name: a relation, `Name : member`, or a name alone. */
  private nameStatement(): void {
    const first = this.name();
    const { kind } = this.peek();
    if (kind === "string" || kind === "line" || TYPES.has(kind)) this.relation(first);
    else if (kind === "label") {
      this.take();
      this.mention(first);
    }
  }

  /** The rest of a statement that names no element. */
  private skipLine(): void {
    while (this.peek().kind !== "eol") this.take();
  }

  private statement(token: Token): void {
    switch (token.kind) {
      case "class":
        this.classStatement();
        break;
      case "note":
      case "note for":
        this.note();
        break;
      case "namespace":
        this.namespaceStatement();
        return;
      default:
        if (this.open.length) throw UNREADABLE;
        if (token.kind === "<<") {
          this.take();
          this.expect("word");
          this.expect(">>");
          this.name();
        } else if (["style", "classDef", "cssClass", "callback", "link", "click"].includes(token.kind)) this.skipLine();
        else this.nameStatement();
    }
    for (const found of this.fresh.splice(0)) found.after = this.at;
    const next = this.peek().kind;
    if (next !== "eol" && !(next === "}" && this.open.length)) throw UNREADABLE;
  }

  /** Passes over the lines the lexer takes whole: a direction and the accessibility texts. */
  private skipped(): boolean {
    const { reader } = this;
    if (this.open.length) return false;
    const from = reader.after(SPACES, this.at);
    let to = reader.after(ACC, from);
    if (to === from) to = reader.directionEnd(this.direction, DIRECTION, from) ?? from;
    if (to === from) return false;
    this.at = to;
    this.peeked = undefined;
    return true;
  }

  private header(): void {
    this.at = this.reader.after(SPACES, 0);
    const token = this.take();
    if (token.kind !== "classDiagram" && token.kind !== "classDiagram-v2") throw UNREADABLE;
    this.expect("eol");
  }

  read(): Found[] {
    this.header();
    for (;;) {
      if (this.skipped()) continue;
      const token = this.peek();
      if (token.from >= this.reader.text.length) break;
      if (token.kind === "eol") this.take();
      else if (token.kind === "}" && this.open.length) {
        this.take();
        this.open.pop();
      } else this.statement(token);
    }
    if (this.open.length) throw UNREADABLE;
    const boxes = [...this.classes].map(([id, found]): Found => {
      const { first, labelled } = found;
      const label = found.label ?? this.newLabel(found);
      return { element: "box", id, name: id, span: labelled?.span ?? first, quoted: labelled?.quoted ?? first, label };
    });
    const groups = this.namespaces.map(({ id, opened }): Found => {
      const { name, quoted, label } = opened!;
      return { element: "subgraph", id, name: id, span: label?.span ?? name, quoted: label?.quoted ?? quoted };
    });
    return [...boxes, ...this.relations, ...groups];
  }
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-088
/** The class diagram `source` writes (its lines separated by LF): `undefined` when it cannot be read. */
export function readClassDiagram(source: string): DiagramListing | undefined {
  const reader = new SourceReader(maskedEntities(source));
  return listing(source, () => new Lister(reader).read(), colonLabel);
}
