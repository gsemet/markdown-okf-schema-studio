/**
 * The elements of a PlantUML sequence diagram as its source writes them: the participants (boxes),
 * declared or only named, the messages (arrows) and the `box` frames with a title or a colour
 * (subgraphs). Notes, `alt` and other frames, activation bars and `return` are not elements. Of the
 * pages after a `newpage`, the first page draws the participants and the frames: their participants
 * are elements too, their messages and frames are not.
 *
 * Pure module with no host API, no DOM and no parser. Each line is read a bounded number of times.
 */

import { UNREADABLE, type Found, type Span } from "./diagramSource";
import { isComputed, type PlantUmlLine, type PlantUmlLines } from "./plantUmlLines";
import type { PlantUmlBox, PlantUmlFrame, PlantUmlMessage, PlantUmlReading } from "./plantUmlShape";
import { Cursor, closing, listedNames, note, skipped, type Listed } from "./plantUmlStatements";

/* A name may hold a variable or be a call: what it makes is then not listed. */
const NAME = /%[\p{L}_][\p{L}\p{N}_]*\([^()]*\)|[\p{L}\p{N}_.@$]+/uy;
const QUOTED = /"[^"]*"/y;
const ARROW = /(?:[ox](?=[<\\/-]))?(?:<<|<|\\\\|\\|\/\/|\/)?-{1,2}(?:\[[^\]]*\]-?)?(?:>>|>|\\\\|\\|\/\/|\/)?(?:[ox](?![\p{L}\p{N}_]))?/uy;
const HEAD = /[<>\\/x]/u;
const ANCHOR = /\{[^}]*\}/y;
const AMPERSAND = /&/y;
const OUTSIDE = /[[\]?]/y;
const ACTIVATION = /(?:\+\+|--|\*\*|!!)+/y;
const COLOUR = /#[^\s:]+/y;
const LABEL = /:/y;

const DECLARATION = /(?:create[ \t]+)?(?:participant|actor|boundary|control|entity|database|collections|queue)(?![\p{L}\p{N}_])/iuy;
const AS = /as(?![\p{L}\p{N}_])/iuy;
const EXTRAS = /<<.*?>>|order[ \t]+-?\d+|#[^\s[]+|\[\[[^\]]*\]\]/iy;
const MULTILINE = /\[$/y;
const MENTION = /(?:activate|deactivate|destroy|create)(?=[ \t])/iuy;
const OWN_LINE = /^(?:==.*==|\.\.\..*|\|\|.*|(?:alt|else|opt|loop|par|par2|break|critical|group|also|autonumber|autoactivate|return|footbox|delay|space|newpage)(?![\p{L}\p{N}_]).*|end(?:[ \t]?(?:alt|opt|loop|par|break|critical|group))?|\{[^}]*\}[ \t]*<->[ \t]*\{[^}]*\}.*)$/iu;
const REF = /^ref(?:#\S+)?[ \t]+over(?=[ \t])/iu;
const REF_END = /^end[ \t]?ref$/iu;
const BOX = /^box(?![\p{L}\p{N}_])/iu;
const BOX_END = /^end[ \t]?box$/iu;
const BOX_TITLE = /[^"#<]*/y;
const BOX_STEREOTYPE = /<<.*?>>/y;
const BOX_COLOUR = /#\S+/y;

interface Written {
  /** Without quotes. */
  text: string;
  span: Span;
  /** As written, quotes included. */
  whole: Span;
}

interface Participant {
  id: string;
  row: number;
  first: Written;
  label?: { span: Span; quoted: Span };
  /** First written on a page after the first. */
  later: boolean;
}

interface Box {
  row: number;
  title: string;
  span?: Span;
  quoted: Span;
  participants: string[];
  later: boolean;
}

interface Sent {
  row: number;
  from: string;
  to: string;
  span: Span;
  quoted: Span;
  ends: readonly [string, string];
  label: string;
}

/** A name, quoted or not, where the cursor stands. */
function name(cursor: Cursor): Written | undefined {
  const from = cursor.offset;
  const quoted = cursor.take(QUOTED);
  if (quoted !== undefined) {
    return { text: quoted.slice(1, -1), span: [from + 1, cursor.offset - 1], whole: [from, cursor.offset] };
  }
  const bare = cursor.take(NAME);
  return bare === undefined ? undefined : { text: bare, span: [from, cursor.offset], whole: [from, cursor.offset] };
}

/** One end of a message: a participant, or the outside (`[`, `]` or `?`). */
function end(cursor: Cursor): { outside: string } | Written | undefined {
  const outside = cursor.take(OUTSIDE);
  return outside === undefined ? name(cursor) : { outside };
}

/** The title after `box` and what its element is written as, else `undefined`: no `box` line. */
function boxRest(cursor: Cursor): { title: string; written?: { text: string; at: number } } | undefined {
  cursor.blanks();
  let at = cursor.at;
  const quoted = cursor.take(QUOTED);
  const bare = quoted === undefined ? cursor.take(BOX_TITLE)! : "";
  // `trim` also takes what `blanks` leaves, an ideographic space or a form feed: the title starts after it.
  at += bare.length - bare.trimStart().length;
  const title = quoted === undefined ? bare.trim() : quoted.slice(1, -1);
  let written =title === "" ? undefined : quoted ?? title;
  // Each part is read once: a pattern of the whole rest would go back over its blanks.
  for (cursor.blanks(); cursor.take(BOX_STEREOTYPE) !== undefined; cursor.blanks());
  const colourAt = cursor.at;
  const colour = cursor.take(BOX_COLOUR);
  cursor.blanks();
  if (!cursor.done) return undefined;
  if (written === undefined && colour !== undefined) [written, at] = [colour, colourAt];
  return { title, ...(written === undefined ? {} : { written: { text: written, at } }) };
}

class Sequence {
  readonly participants = new Map<string, Participant>();
  readonly messages: Sent[] = [];
  readonly boxes: Box[] = [];
  private readonly open: Box[] = [];
  /** Whether the line read stands after the first page. */
  private later = false;

  mention(written: Written, row: number): Participant {
    let participant = this.participants.get(written.text);
    if (!participant) {
      participant = { id: written.text, row, first: written, later: this.later };
      this.participants.set(written.text, participant);
    }
    return participant;
  }

  /** Whether the line is a message, which is then kept. */
  message(line: PlantUmlLine): boolean {
    const cursor = new Cursor(line);
    if (cursor.take(AMPERSAND) !== undefined) cursor.blanks();
    if (cursor.take(ANCHOR) !== undefined) cursor.blanks();
    const left = end(cursor);
    cursor.blanks();
    const from = cursor.offset;
    const arrow = cursor.take(ARROW);
    if (arrow === undefined || !HEAD.test(arrow.replace(/\[[^\]]*\]/u, ""))) return false;
    const to = cursor.offset;
    cursor.blanks();
    const right = end(cursor);
    if (!left || !right) return false;
    cursor.blanks();
    cursor.take(ACTIVATION);
    cursor.blanks();
    while (cursor.take(COLOUR) !== undefined) cursor.blanks();
    let span: Span = [from, to];
    let label = "";
    const colon = cursor.offset;
    if (cursor.take(LABEL) !== undefined) {
      span = [colon, line.to];
      label = line.text.slice(cursor.at).trim();
    } else if (!cursor.done) {
      return false;
    }
    const inner = "outside" in left ? ("outside" in right ? undefined : right) : left;
    if (!inner) return true;
    const names: string[] = [left, right].map((one) => ("outside" in one ? one.outside : this.mention(one, line.row).id));
    const other = "outside" in left || "outside" in right ? inner.text : names[1]!;
    this.messages.push({ row: line.row, from: names[0]!, to: names[1]!, span, quoted: [line.from, line.to], ends: [inner.text, other], label });
    return true;
  }

  /** The index of the last line of a participant declaration, else `undefined`. */
  declaration(lines: readonly PlantUmlLine[], index: number): number | undefined {
    const line = lines[index]!;
    const cursor = new Cursor(line);
    if (cursor.take(DECLARATION) === undefined) return undefined;
    cursor.blanks();
    const one = name(cursor);
    if (!one) return undefined;
    cursor.blanks();
    let id = one;
    let label: Span | undefined;
    if (cursor.take(AS) !== undefined) {
      cursor.blanks();
      const other = name(cursor);
      if (!other) return undefined;
      const quotedSecond = other.whole[0] !== other.span[0];
      id = quotedSecond ? one : other;
      label = (quotedSecond ? other : one).whole;
    }
    const quoted: Span = [line.from, cursor.offset];
    let multiline = false;
    for (cursor.blanks(); !cursor.done; cursor.blanks()) {
      if (cursor.take(MULTILINE) !== undefined) multiline = true;
      else if (cursor.take(EXTRAS) === undefined) return undefined;
    }
    const known = this.participants.has(id.text);
    const participant = this.mention(id, line.row);
    // A later page changes nothing of a participant the first page writes.
    if (label && (participant.later || !this.later)) participant.label = { span: label, quoted };
    if (!known) this.open[this.open.length - 1]?.participants.push(participant.id);
    return multiline ? closing(lines, index + 1, /\]$/u) : index;
  }

  /** Whether the line opens or closes a `box`. */
  box(line: PlantUmlLine): boolean {
    if (BOX_END.test(line.text)) {
      if (!this.open.pop()) throw UNREADABLE;
      return true;
    }
    const head = BOX.exec(line.text)?.[0];
    if (head === undefined) return false;
    const cursor = new Cursor(line);
    cursor.at = head.length;
    const rest = boxRest(cursor);
    if (!rest) return false;
    const { title, written } = rest;
    const span: Span | undefined = written && [line.from + written.at, line.from + written.at + written.text.length];
    const box: Box = { row: line.row, title, ...(span ? { span } : {}), quoted: [line.from, line.to], participants: [], later: this.later };
    this.boxes.push(box);
    this.open.push(box);
    return true;
  }

  /** Whether the line names participants without declaring them or sending a message. */
  named(line: PlantUmlLine): boolean {
    const cursor = new Cursor(line);
    if (cursor.take(MENTION) === undefined) return false;
    cursor.blanks();
    const written = name(cursor);
    if (written) this.mention(written, line.row);
    return written !== undefined;
  }

  /** `row` is the line the engine draws them from, when they are named here first. */
  overNames(names: readonly Listed[], line: PlantUmlLine, row = line.row): void {
    for (const { text, at, quoted } of names) {
      const from = line.from + at;
      const span: Span = [from, from + text.length];
      this.mention({ text, span, whole: quoted ? [from - 1, from + text.length + 1] : span }, row);
    }
  }

  /** Whether every line is a sequence statement, each then kept. */
  read(lines: readonly PlantUmlLine[]): boolean {
    for (let index = 0; index < lines.length; index += 1) {
      const last = statement(this, lines, index);
      if (last === undefined) return false;
      index = last;
    }
    return true;
  }

  /** Reads the pages after the first, which add nothing when one of their lines cannot be read. */
  readLater(lines: readonly PlantUmlLine[]): void {
    const [participants, messages, boxes] = [this.participants.size, this.messages.length, this.boxes.length];
    const members = this.boxes.map((box) => box.participants.length);
    this.later = true;
    let read = false;
    try {
      read = this.read(lines);
    } catch (error) {
      if (error !== UNREADABLE) throw error;
    }
    // The first page does not draw the messages of the others.
    this.messages.length = messages;
    if (read) return;
    for (const id of [...this.participants.keys()].slice(participants)) this.participants.delete(id);
    this.boxes.length = boxes;
    members.forEach((length, index) => { this.boxes[index]!.participants.length = length; });
  }
}

/** The index of the last line of the statement at `index`, else `undefined`: no sequence statement. */
function statement(sequence: Sequence, lines: readonly PlantUmlLine[], index: number): number | undefined {
  const line = lines[index]!;
  const noted = note(lines, index);
  if (noted) {
    if (noted.alias !== undefined) return undefined;
    // Of a note on several lines, the engine draws them from the line after the one that opens it.
    sequence.overNames(noted.over, line, noted.end === index ? line.row : line.row + 1);
    return noted.end;
  }
  if (sequence.message(line)) return index;
  const past = sequence.declaration(lines, index) ?? skipped(lines, index);
  if (past !== undefined) return past;
  const ref = REF.exec(line.text)?.[0];
  if (ref !== undefined) {
    const colon = line.text.indexOf(":", ref.length);
    sequence.overNames(listedNames(line.text.slice(ref.length, colon < 0 ? undefined : colon), ref.length), line);
    return colon < 0 ? closing(lines, index + 1, REF_END) : index;
  }
  return sequence.box(line) || sequence.named(line) || OWN_LINE.test(line.text) ? index : undefined;
}

// @implements_req SwRS-MDOKFSTUDIO-REVIEW-088
/** The elements of a sequence diagram, else `undefined` when a line is no sequence statement. */
export function readSequenceLines(source: string, { lines, macros, branched, later }: PlantUmlLines): PlantUmlReading | undefined {
  const sequence = new Sequence();
  if (!sequence.read(lines)) return undefined;
  if (later) sequence.readLater(later.lines);
  const computed = (texts: string[], defined = macros): boolean => texts.some((text) => isComputed(text, defined));
  const found: Found[] = [];
  const boxes: PlantUmlBox[] = [];
  for (const participant of sequence.participants.values()) {
    const { id, row, first, label } = participant;
    const span = label?.span ?? first.span;
    if (computed([id, source.slice(...span)], participant.later ? later!.macros : macros)) continue;
    const element = `box:${id}`;
    found.push({ element: "box", id, name: element, span, quoted: label?.quoted ?? first.whole });
    boxes.push({ name: element, path: id, row, ...(participant.later ? { later: true as const } : {}) });
  }
  const messages: PlantUmlMessage[] = sequence.messages.map(({ row, from, to, span, quoted, ends, label }, index) => {
    const drawn = { row, ends, ...(branched.has(row) ? { branch: true as const } : {}) };
    if (computed([label])) return drawn;
    if (computed([from, to])) return { ...drawn, label };
    const element = `message:${index}`;
    found.push({ element: "arrow", from, to, name: element, span, quoted });
    return { name: element, ...drawn, label };
  });
  const frames: PlantUmlFrame[] = [];
  sequence.boxes.forEach(({ title, span, quoted, participants, later: unlisted }, index) => {
    const element = span && !unlisted && !computed([source.slice(...span)]) ? `frame:${index}` : undefined;
    if (element !== undefined) found.push({ element: "subgraph", name: element, span: span!, quoted });
    if (participants.length > 0) frames.push({ ...(element === undefined ? {} : { name: element }), title, participants });
  });
  return { found, shape: { family: "sequence", boxes, groups: [], messages, links: [], nodes: [], frames } };
}
