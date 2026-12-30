/**
 * The elements of a Mermaid entity relationship diagram as its source writes them: the entities
 * (boxes), the relationships (arrows) and the subgraphs, each with the name Mermaid draws it with.
 * The source is read the way the ER lexer and grammar of Mermaid read it.
 *
 * Pure module with no host API, no DOM and no parser.
 */

import type { LabelPlace } from "./diagramLabel";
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

/* The rules of the lexer, in its order. */
const BLANKS = /[ \t\r]*/y;
const SPACES = /\s*/y;
const TOKEN =
  /\n\s*|"[^"%\r\n\v\b\\]+"|"[^"]*"|:::|\}o|\}\||[{},:#[\];]|(?:one or (?:zero|more|many)|zero or (?:one|more|many)|many\([01]\)|many|only one|one)(?!\w)|1\+|0\+|\|o|\d+\.\d+|1(?=\s+[\w"'])|1(?=--|\.\.|\.-|-\.)|1(?!\w)|\d+|\|\||o\||o\{|\|\{|u(?=[.\-|])|\.\.|--|(?:optionally to|to)(?!\w)|\.-|-\.|(?:erDiagram|classDef|class|style|subgraph|end)(?!\w)|[\w\-*.\u0080-\uffff]+|[\s\S]/iy;
const CARDINALITY =
  /^(?:one or (?:zero|more|many)|zero or (?:one|more|many)|many\([01]\)|many|only one|one|1\+|0\+|\|o|\}o|\}\||\|\||o\||o\{|\|\{)$/i;
const RELATION = /^(?:\.\.|--|\.-|-\.|to|optionally to)$/i;
const KEYWORD = /^(?:erDiagram|classDef|class|style|subgraph|end)$/i;
const NAME = /^[\w\-*.\u0080-\uffff]+$/;
const DIRECTION = /direction\s+(?:TB|BT|RL|LR)/gi;
const ACC = /(?:accTitle|accDescr)\s*:\s*[^\n]*|accDescr\s*\{[^}]*\}/iy;
/* The rules of the lexer inside the braces of an entity. */
const ATTRIBUTE = /\s+|"[^"]*"|`[^`]*`|[^\s"`}~]+(?!~)/y;
const GENERIC = /[^\s"`}~]*~/y;
const WORD_END = /\S*/y;

interface Token {
  /** `name`, `word`, `card`, `rel`, `eol`, or the keyword or sign in lower case. */
  kind: string;
  from: number;
  to: number;
}

/** An entity name: without its quotes, and where it stands. */
interface Name {
  id: string;
  span: Span;
  from: number;
  to: number;
}

interface Entity {
  first: Span;
  alias?: { span: Span; quoted: Span };
  /** Where the alias is written. */
  label?: LabelPlace;
  /** Where the name ends in its last statement of its own. */
  declared?: number;
  /** The name as first written, and the end of the statement that first names it. */
  name: Span;
  after?: number;
}

interface Group {
  name: Span;
  quoted: Span;
  title?: { span: Span; quoted: Span };
}

/** What a token is. */
function kindOf(found: string, rest: string): string {
  if (found[0] === "\n") return "eol";
  if (found[0] === '"') return found.length > 2 && !/[%\r\n\v\b\\]/.test(found) ? "name" : "word";
  if (RELATION.test(found)) return "rel";
  // A lone `1` or `u` is a name where nothing a cardinality stands before follows it.
  if (found === "1") return /^(?:\s+[\w"']|--|\.\.|\.-|-\.)/.test(rest) ? "card" : "name";
  if (found === "u" || found === "U") return /^[.\-|]/.test(rest) ? "card" : "name";
  if (CARDINALITY.test(found)) return "card";
  if (KEYWORD.test(found)) return found.toLowerCase();
  return NAME.test(found) ? "name" : found;
}

/** The elements of an ER diagram, gathered statement by statement. */
class Lister {
  private at = 0;
  private peeked: Token | undefined;
  private readonly entities = new Map<string, Entity>();
  private readonly groups = new Map<string, Group>();
  private readonly relationships: Found[] = [];
  private depth = 0;
  /** The entities the statement being read names first. */
  private fresh: Entity[] = [];
  private direction: Kept = { from: 1, at: 0 };
  /** The last `~` of the line that ends at `end`. */
  private tilde = { end: -1, at: -1 };

  constructor(private readonly reader: SourceReader) {}

  private lex(): Token {
    const { reader } = this;
    const from = reader.after(BLANKS, this.at);
    if (from >= reader.text.length) return { kind: "eol", from, to: from };
    const found = reader.match(TOKEN, from)!;
    // A quote that nothing closes.
    if (found === '"') throw UNREADABLE;
    const to = from + found.length;
    const kind = kindOf(found, reader.text.slice(to, to + 80));
    return { kind, from, to };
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

  private name(): Name {
    const { from, to } = this.expect("name");
    const quoted = this.reader.text[from] === '"' ? 1 : 0;
    const span: Span = [from + quoted, to - quoted];
    return { id: this.text(span), span, from, to };
  }

  /** The entity of that name, added where it is first written. */
  private mention({ id, span, from, to }: Name): Entity {
    let found = this.entities.get(id);
    if (!found) {
      this.entities.set(id, (found = { first: span, name: [from, to] }));
      this.fresh.push(found);
    }
    return found;
  }

  /** `:::a,b`, which names no element. */
  private styled(): void {
    if (this.peek().kind !== ":::") return;
    do {
      this.take();
      this.expect("name");
    } while (this.peek().kind === ",");
  }

  /** Where the generic type that starts at `at` ends: after the last `~` of its line. */
  private generic(at: number): number {
    const { reader } = this;
    const first = reader.after(GENERIC, at);
    if (first === at) return at;
    const end = reader.lineEnd(at);
    if (this.tilde.end !== end) this.tilde = { end, at: reader.text.lastIndexOf("~", end - 1) };
    return this.tilde.at >= first ? reader.after(WORD_END, this.tilde.at + 1) : first;
  }

  /** The attributes between braces, which name no element. */
  private attributes(): void {
    this.take();
    const { reader } = this;
    for (;;) {
      if (reader.text[this.at] === "}") break;
      let next = this.generic(this.at);
      if (next === this.at) next = reader.after(ATTRIBUTE, this.at);
      if (next === this.at) throw UNREADABLE;
      this.at = next;
    }
    this.at += 1;
  }

  private relationship(first: Name): void {
    const cardinality = this.expect("card");
    this.expect("rel");
    const other = this.expect("card");
    const second = this.name();
    this.styled();
    const colon = this.expect(":");
    const role = this.take();
    if (role.kind !== "name" && role.kind !== "word") throw UNREADABLE;
    this.mention(first);
    this.mention(second);
    const written = this.text([role.from, role.to]);
    const bare = written[0] === '"' && !written.slice(1, -1).trim();
    const quoted = written[0] === '"' ? 1 : 0;
    const label: LabelPlace = { span: [role.from + quoted, role.to - quoted], syntax: "er" };
    this.relationships.push({
      element: "arrow",
      from: first.id,
      to: second.id,
      name: `id_${first.id}_${second.id}_${this.relationships.length}`,
      span: bare ? [cardinality.from, other.to] : [colon.from, role.to],
      quoted: [first.from, role.to],
      ...(bare ? {} : { label }),
    });
  }

  /** `A`, `A["text"]`, `A { … }`, or a relationship. */
  private entityStatement(): void {
    const name = this.name();
    let aliased = false;
    if (this.peek().kind === "[") {
      aliased = true;
      const open = this.take();
      const alias = this.name();
      const close = this.expect("]");
      const entity = this.mention(name);
      if (!entity.alias) {
        entity.alias = { span: [open.from, close.to], quoted: [name.from, close.to] };
        entity.label = { span: alias.span, syntax: "er" };
      }
    }
    this.styled();
    const { kind } = this.peek();
    if (kind === "card" && !aliased) this.relationship(name);
    else {
      const entity = this.mention(name);
      if (!aliased) entity.declared = name.to;
      if (kind === "{") this.attributes();
    }
  }

  /** Where an entity without an alias takes one: its statement, else one of its own. */
  private newLabel({ first, declared, name, after }: Entity): LabelPlace {
    if (declared !== undefined) return { span: [declared, declared], syntax: "er", around: ["[", "]"] };
    return { span: first, syntax: "er", around: [`${this.text(name)}[`, "]"], ownLine: { after: after! } };
  }

  /** `subgraph name`, `subgraph id [title]`. */
  private subgraph(keyword: Token): void {
    const name = this.name();
    const written = this.text(name.span);
    const id = written.trim();
    const from = name.span[0] + written.length - written.trimStart().length;
    const span: Span = [from, from + id.length];
    let title: Group["title"];
    if (this.peek().kind === "[") {
      const open = this.take();
      do this.name();
      while (this.peek().kind === "name");
      const close = this.expect("]");
      title = { span: [open.from, close.to], quoted: [keyword.from, close.to] };
    }
    let group = this.groups.get(id);
    if (!group) this.groups.set(id, (group = { name: span, quoted: [keyword.from, name.to] }));
    group.title ??= title;
    this.depth += 1;
    const next = this.peek().kind;
    if (next !== "eol" && next !== ";") throw UNREADABLE;
  }

  /** The rest of a statement that names no element. */
  private skipLine(): void {
    this.at = this.reader.lineEnd(this.at);
    this.peeked = undefined;
  }

  private statement(): void {
    const token = this.peek();
    switch (token.kind) {
      case "eol":
      case ";":
        this.take();
        break;
      case "name":
        this.entityStatement();
        break;
      case "subgraph":
        this.subgraph(this.take());
        break;
      case "end":
        if (this.depth === 0) throw UNREADABLE;
        this.take();
        this.depth -= 1;
        break;
      case "class":
      case "classdef":
      case "style":
        this.take();
        this.skipLine();
        break;
      default:
        throw UNREADABLE;
    }
  }

  /** Passes over the lines the lexer takes whole: a direction and the accessibility texts. */
  private skipped(): boolean {
    const { reader } = this;
    const from = reader.after(SPACES, this.at);
    let to = reader.after(ACC, from);
    if (to === from) to = reader.directionEnd(this.direction, DIRECTION, from) ?? from;
    if (to === from) return false;
    this.at = to;
    this.peeked = undefined;
    return true;
  }

  read(): Found[] {
    this.at = this.reader.after(SPACES, 0);
    this.expect("erdiagram");
    while (this.reader.after(SPACES, this.at) < this.reader.text.length) {
      if (!this.skipped()) this.statement();
      for (const entity of this.fresh.splice(0)) entity.after = this.at;
    }
    if (this.depth > 0) throw UNREADABLE;
    const boxes = [...this.entities]
      .filter(([id]) => !this.groups.has(id))
      .map(([id, entity]): Found => {
        const { first, alias } = entity;
        const label = entity.label ?? this.newLabel(entity);
        return { element: "box", id, name: id, span: alias?.span ?? first, quoted: alias?.quoted ?? first, label };
      });
    const groups = [...this.groups].map(
      ([id, { name, quoted, title }]): Found => ({
        element: "subgraph",
        id,
        name: id,
        span: title?.span ?? name,
        quoted: title?.quoted ?? quoted,
      }),
    );
    return [...boxes, ...this.relationships, ...groups];
  }
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-088
/** The ER diagram `source` writes (its lines separated by LF): `undefined` when it cannot be read. */
export function readErDiagram(source: string): DiagramListing | undefined {
  const reader = new SourceReader(maskedEntities(source));
  return listing(source, () => new Lister(reader).read(), colonLabel);
}
