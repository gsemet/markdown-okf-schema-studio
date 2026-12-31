/**
 * The elements of a Mermaid sequence diagram as its source writes them: the participants (boxes),
 * the messages (arrows) and the `box` frames with a title or a colour (subgraphs), each with the
 * name Mermaid draws it with. The source is read the way the sequence lexer and grammar of Mermaid
 * read it. Notes, `alt` and other frames, activation bars and titles are not elements.
 *
 * Pure module with no host API, no DOM and no parser.
 */

import { trimmed, yamlValue, type LabelPlace } from "./diagramLabel";
import { SourceReader, UNREADABLE, colonLabel, listing, masked, type DiagramListing, type Found, type Span } from "./diagramSource";

/* The rules of the lexer, in the order it tries them. A `#word;` entity never ends anything. */
const BLANKS = /[^\S\n]*/y;
const SPACES = /\s*/y;
const COMMENT = /(?:#(?!\w+;)|%(?!\{)|[^}\n]%%)[^\n]*/y;
const NUMBER = /(?:\d+(?:\.\d{1,2})?|\.\d{1,2})(?=[ \n]|$)/y;
const KEYWORD =
  /(?:box|participant|actor|create|destroy|loop|rect|opt|alt|else|par_over|par|and|critical|option|break|end|left of|right of|over|note|activate|deactivate)(?!\w)|(?:links|link|properties|details)(?=[ \t]+[^\s/\\+()<>:,;-])/iy;
const TITLE = /title:?\s(?:#\w+;|[^#\n;])+/iy;
const ACC_LINE = /(?:accTitle|accDescr)\s*:\s*[^\n]*/iy;
const ACC_BLOCK = /accDescr\s*\{[^}]*\}/iy;
const LATE_KEYWORD = /(?:sequencediagram|autonumber|off)(?!\w)/iy;
const ACTOR_HEAD = /(?:#\w+;|[^/\\()+<>:\n,;-])+/y;
const ACTOR_TAIL = /(?:#\w+;|[^+<>:\n,;-])+/y;
const ARROW_PREFIX = /-(?:[xX)\\/-]|\|[\\/])|\/[|/]-|\\[|\\]-|\(\)/y;
const DASHES = /-*/y;
const TAIL_STOP = /[+<>:\n,;-]|$/y;
const ARROW = /->>|<<->>|-->>|<<-->>|->|-->|-x|--x|-\)|--\)|--\|\\|--\|\/|--\\\\|--\/\/|\/\|--|\\\|--|\/\/--|\\\\--|-\|\\|-\|\/|-\\\\|-\/\/|\/\|-|\\\|-|\/\/-|\\\\-/y;
const TEXT = /:(?:#\w+;|[^#\n;])*/y;
const PUNCTUATION = /[,;+-]|\(\)/y;

/* After a participant keyword. */
const ID_WORD = /[^<>:\n,;@\s]*/y;
const ID_RUN = /(?:#\w+;|[^<>:\n,;@])*/y;
const AS_AHEAD = /as\s/y;
const CONFIG = /@\{[^}]*\}/y;
const CONFIG_ALIAS = /[{,\s]["']?alias["']?\s*:/;
const LINE_REST = /(?:#\w+;|[^#\n;])*/y;
/** A box that draws no frame of its own: no title, and no colour. */
const UNSEEN_BOX = /^(?:transparent)?\s*(?::?(?:no)?wrap:)?\s*$/i;
const NO_LABEL = /^:\s*(?::?(?:no)?wrap:)?\s*$/;
const AS_HEAD = /^as\s*(?::?(?:no)?wrap:)?/;
const COLON_HEAD = /^:\s*(?::?(?:no)?wrap:)?/;

interface Token {
  /** A keyword in lower case, or what the token is. */
  kind: string;
  from: number;
  to: number;
}

interface Participant {
  first: Span;
  /** The last declaration that gives the label: what gives it, and the source quoted. */
  labelled?: { span: Span; quoted: Span };
  /** Where that label is written; none where it cannot be edited. */
  label?: LabelPlace;
  /** Where its last declaration takes an `as`. */
  declared?: number;
  /** An `as` that names nothing. */
  unnamed?: number;
  /** The end of the statement that creates it. */
  after?: number;
}

/** The name in the `data-id` of a message, as Mermaid escapes it. */
const escaped = (name: string): string =>
  name.replace(/[%>@#]/g, (one) => `%${one.charCodeAt(0).toString(16).toUpperCase()}`);

/** The elements of a sequence diagram, gathered statement by statement. */
class Lister {
  private at = 0;
  private readonly participants = new Map<string, Participant>();
  private readonly messages: Found[] = [];
  private readonly boxes: Found[] = [];
  /** The frames left open, `true` for a `box`. */
  private readonly frames: boolean[] = [];
  private readonly pairs = new Map<string, number>();
  private boxCount = 0;
  /** The participants the statement being read names first. */
  private fresh: Participant[] = [];

  constructor(private readonly reader: SourceReader) {}

  /** Where the token after the blanks and comments at `from` starts. */
  private skip(from: number): number {
    let at = from;
    for (;;) {
      const next = this.reader.after(COMMENT, this.reader.after(BLANKS, at));
      if (next === at) return at;
      at = next;
    }
  }

  private token(): Token {
    const { reader } = this;
    const from = this.skip(this.at);
    const take = (kind: string, to: number): Token => {
      this.at = to;
      return { kind, from, to };
    };
    if (from >= reader.text.length) return take("eol", from);
    if (reader.text[from] === "\n") return take("eol", from + 1);
    const number = reader.match(NUMBER, from);
    if (number !== undefined) return take("number", from + number.length);
    const keyword = reader.match(KEYWORD, from);
    if (keyword !== undefined) return take(keyword.toLowerCase(), from + keyword.length);
    const skipped = reader.match(TITLE, from) ?? reader.match(ACC_BLOCK, from) ?? reader.match(ACC_LINE, from);
    if (skipped !== undefined) return take("title", from + skipped.length);
    const late = reader.match(LATE_KEYWORD, from);
    if (late !== undefined) return take(late.toLowerCase(), from + late.length);
    if (reader.text[from] === ";") return take("eol", from + 1);
    if (reader.text[from] !== ",") {
      const actor = this.actorEnd(from);
      if (actor !== undefined) {
        const name = reader.text.slice(from, actor).trimEnd();
        this.at = actor;
        return { kind: "name", from, to: from + name.length };
      }
      const arrow = reader.match(ARROW, from);
      if (arrow !== undefined) return take("arrow", from + arrow.length);
    }
    const text = reader.match(TEXT, from);
    if (text !== undefined) return take("text", from + text.trimEnd().length);
    const sign = reader.match(PUNCTUATION, from);
    if (sign !== undefined) return take(sign, from + sign.length);
    return take("invalid", from + 1);
  }

  /** Where the actor name that starts at `from` ends: it may hold a `-` that opens no arrow. */
  private actorEnd(from: number): number | undefined {
    const { reader } = this;
    let end = reader.after(ACTOR_HEAD, from);
    if (end === from) return undefined;
    while (reader.match(ARROW_PREFIX, end) === undefined) {
      const next = reader.after(DASHES, end);
      if (reader.match(TAIL_STOP, next) !== undefined) break;
      end = reader.after(ACTOR_TAIL, next);
    }
    return end;
  }

  private expect(...kinds: string[]): Token {
    const token = this.token();
    if (!kinds.includes(token.kind)) throw UNREADABLE;
    return token;
  }

  private name({ from, to }: Token): string {
    return this.reader.text.slice(from, to);
  }

  /** The participant of that name, added where a statement that creates it first names it. */
  private mention(span: Span): Participant {
    const name = this.reader.text.slice(...span);
    let participant = this.participants.get(name);
    if (!participant) {
      this.participants.set(name, (participant = { first: span }));
      this.fresh.push(participant);
    }
    return participant;
  }

  private mentioned(): string {
    const token = this.expect("name", "link");
    this.mention([token.from, token.to]);
    return this.name(token);
  }

  /** The name after `participant`, `destroy` or `activate`, and what may follow it. */
  private identifier(): { name: Span; config?: Span; alias?: Span } {
    const { reader } = this;
    const from = reader.after(BLANKS, this.at);
    let end = reader.after(ID_WORD, from);
    const next = reader.after(SPACES, end);
    const configured = reader.match(CONFIG, next) !== undefined;
    if (end === from) throw UNREADABLE;
    if (!configured && !(next > end && reader.match(AS_AHEAD, next) !== undefined)) {
      end = reader.after(ID_RUN, end);
      if (reader.match(/[\n;]|$/y, end) === undefined) {
        // The name stops at its last `#`, where a comment starts.
        const hash = reader.text.lastIndexOf("#", end - 1);
        if (hash <= from) throw UNREADABLE;
        end = hash;
      }
    }
    const name: Span = [from, from + reader.text.slice(from, end).trimEnd().length];
    this.at = end;
    const found: { name: Span; config?: Span; alias?: Span } = { name };
    if (configured) {
      this.at = reader.after(CONFIG, next);
      found.config = [next, this.at];
    }
    // On the line of the id, as Mermaid reads it: the next line may name a participant `as`.
    const as = reader.after(BLANKS, this.at);
    if (as > this.at && reader.match(AS_AHEAD, as) !== undefined) {
      const rest = reader.after(BLANKS, as + 2);
      this.at = reader.after(LINE_REST, rest);
      found.alias = [as, rest + reader.text.slice(rest, this.at).trimEnd().length];
    }
    return found;
  }

  private declare(): void {
    const { reader } = this;
    const { name, config, alias } = this.identifier();
    const participant = this.mention(name);
    const id = reader.text.slice(...name);
    const label = alias && reader.text.slice(...alias).replace(AS_HEAD, "").trim();
    participant.declared = config ? config[1] : name[1];
    // The alias of `@{ … }` takes the place of an `as` that says nothing but the id.
    if (config && CONFIG_ALIAS.test(reader.text.slice(...config)) && (label === undefined || label === id)) {
      participant.labelled = { span: config, quoted: [name[0], config[1]] };
      const value = yamlValue(reader.text, config, "alias");
      participant.label = value && { span: value, syntax: "yaml" };
    } else if (alias) {
      participant.labelled = label ? { span: alias, quoted: [name[0], alias[1]] } : undefined;
      const head = AS_HEAD.exec(reader.text.slice(...alias))![0];
      participant.label = label ? { span: trimmed(reader.text, alias[0] + head.length, alias[1]), syntax: "alias" } : undefined;
      participant.unnamed = label ? undefined : alias[1];
    }
  }

  /** Where a participant no place labels takes a label: its declaration, else one of its own. */
  private newLabel(name: string, { first, declared, unnamed, after }: Participant): LabelPlace {
    const at = unnamed ?? declared;
    if (at !== undefined) return { span: [at, at], syntax: "alias", around: [unnamed === undefined ? " as " : " ", ""] };
    return { span: first, syntax: "alias", around: [`participant ${name} as `, ""], ownLine: { after: after! } };
  }

  private message(first: Token): void {
    const { reader } = this;
    if (first.kind !== "name" && first.kind !== "link") throw UNREADABLE;
    let token = this.expect("arrow", "()");
    const linkFrom = token.from;
    if (token.kind === "()") token = this.expect("arrow");
    let linkTo = token.to;
    const sign = reader.after(BLANKS, this.at);
    if (reader.text[sign] === "-" || reader.text[sign] === "+") this.at = linkTo = sign + 1;
    let target = this.token();
    if (target.kind === "()") {
      linkTo = target.to;
      target = this.token();
    }
    if (target.kind !== "name" && target.kind !== "link") throw UNREADABLE;
    const text = this.expect("text");
    this.mention([first.from, first.to]);
    this.mention([target.from, target.to]);
    const from = this.name(first);
    const to = this.name(target);
    const ends = `${escaped(from)}>${escaped(to)}`;
    const rank = (this.pairs.get(ends) ?? 0) + 1;
    this.pairs.set(ends, rank);
    const bare = NO_LABEL.test(reader.text.slice(text.from, text.to));
    this.messages.push({
      element: "arrow",
      from,
      to,
      name: `m:${ends}${rank === 1 ? "" : `#${rank}`}`,
      span: bare ? [linkFrom, linkTo] : [text.from, text.to],
      quoted: [first.from, text.to],
      ...(bare ? {} : { label: this.messageLabel(text) }),
    });
  }

  private messageLabel({ from, to }: Token): LabelPlace {
    const head = COLON_HEAD.exec(this.reader.text.slice(from, to))![0];
    return { span: trimmed(this.reader.text, from + head.length, to), syntax: "message" };
  }

  /** The `box …`, `loop …` or `alt …` line: only a box is an element. */
  private open(token: Token): void {
    const { reader } = this;
    const from = reader.after(BLANKS, this.at);
    this.at = reader.after(LINE_REST, from);
    const rest = reader.text.slice(from, this.at).trimEnd();
    const box = token.kind === "box";
    this.frames.push(box);
    if (!box) return;
    this.boxCount += 1;
    if (UNSEEN_BOX.test(rest)) return;
    this.boxes.push({
      element: "subgraph",
      name: `box:${this.boxCount}`,
      span: [from, from + rest.length],
      quoted: [token.from, from + rest.length],
    });
  }

  private statement(token: Token): void {
    const inBox = this.frames[this.frames.length - 1] === true;
    if (inBox && !["participant", "actor", "destroy", "end"].includes(token.kind)) throw UNREADABLE;
    switch (token.kind) {
      case "title":
        return;
      case "participant":
      case "actor":
        this.declare();
        break;
      case "create":
        this.expect("participant", "actor");
        this.declare();
        break;
      case "destroy":
      case "activate":
      case "deactivate":
        // They name a participant, and create none: Mermaid places it where another statement names it.
        this.identifier();
        break;
      case "box":
      case "loop":
      case "rect":
      case "opt":
      case "alt":
      case "par":
      case "par_over":
      case "critical":
      case "break":
        this.open(token);
        break;
      case "else":
      case "and":
      case "option":
        if (!this.frames.length) throw UNREADABLE;
        this.at = this.reader.after(LINE_REST, this.reader.after(BLANKS, this.at));
        break;
      case "end":
        if (this.frames.pop() === undefined) throw UNREADABLE;
        break;
      case "note": {
        const placement = this.expect("left of", "right of", "over");
        this.mentioned();
        let next = this.expect(",", "text");
        if (next.kind === ",") {
          if (placement.kind !== "over") throw UNREADABLE;
          this.mentioned();
          next = this.expect("text");
        }
        break;
      }
      case "links":
      case "properties":
      case "details":
        this.mentioned();
        this.expect("text");
        break;
      case "autonumber": {
        const at = this.at;
        const next = this.token();
        if (next.kind === "number") {
          const after = this.at;
          if (this.token().kind !== "number") this.at = after;
        } else if (next.kind !== "off") this.at = at;
        break;
      }
      default: {
        // `link` is a keyword before a name, and a participant before an arrow.
        if (token.kind === "link") {
          this.mentioned();
          this.expect("text");
        } else this.message(token);
      }
    }
    for (const participant of this.fresh.splice(0)) participant.after = this.at;
    this.expect("eol");
  }

  read(): Found[] {
    let token = this.token();
    while (token.kind === "eol") token = this.token();
    if (token.kind !== "sequencediagram") throw UNREADABLE;
    for (token = this.token(); token.from < this.reader.text.length; token = this.token()) {
      if (token.kind !== "eol") this.statement(token);
    }
    if (this.frames.length) throw UNREADABLE;
    const participants = [...this.participants].map(([name, participant]): Found => {
      const { first, labelled } = participant;
      // A label that is written but not read, such as a YAML block, gets no second one.
      const label = labelled ? participant.label : this.newLabel(name, participant);
      const span = labelled?.span ?? first;
      return { element: "box", id: name, name, span, quoted: labelled?.quoted ?? first, ...(label ? { label } : {}) };
    });
    return [...participants, ...this.messages, ...this.boxes];
  }
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-088
/**
 * The sequence diagram `source` writes (its lines separated by LF): `undefined` when it cannot be
 * read.
 */
export function readSequence(source: string): DiagramListing | undefined {
  const reader = new SourceReader(masked(source));
  return listing(source, () => new Lister(reader).read(), colonLabel);
}
