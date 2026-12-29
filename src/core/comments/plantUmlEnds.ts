/**
 * The ends and the arrow of a link of a PlantUML class, state, component, use case or deployment
 * diagram, and the names such a diagram declares.
 *
 * Pure module with no host API, no DOM and no parser.
 */

import type { Span } from "./diagramSource";
import type { Cursor } from "./plantUmlStatements";

/** A name as written: what it names and how. */
export interface Written {
  /** Without the signs that say its kind. */
  text: string;
  /** Of `text` in the source. */
  span: Span;
  /** As written, signs included. */
  whole: Span;
  form: "bare" | "quoted" | "signed" | "start" | "history" | "association";
  /** The two names of an association class end. */
  pair?: readonly [string, string];
}

const QUOTED = /"[^"]*"/y;
const START = /\[\*\]/y;
const HISTORY = /\[H\*?\]/y;
const COMPONENT = /\[(?![[*])[^\]]*\]/y;
const INTERFACE = /\(\)[ \t]+/y;
const PAIR = /\(([^(),]*),([^(),]*)\)/uy;
/* `(*)` is an end of an activity diagram, which is not read. */
const USECASE = /\((?![()0*])[^()]*\)\/?/y;
const ACTOR = /:(?!:)[^:]+:\/?/y;
/* A name may hold a variable or be a call: what it makes is then not listed. */
const BARE = /(?:%[\p{L}_][\p{L}\p{N}_]*\([^()]*\)|[\p{L}\p{N}_$]+)(?:(?:\.|::|-(?=[\p{L}\p{N}_]+[\s:]))[\p{L}\p{N}_$]+)*/uy;
const HISTORY_OF = /\[H\*?\]/y;

/** The name where the cursor stands, gone past; else `undefined`. */
export function written(cursor: Cursor): Written | undefined {
  // One interface sign is read, not a run of them: the engine takes no more.
  if (cursor.take(INTERFACE) === undefined) return unprefixed(cursor);
  const named = unprefixed(cursor);
  return named && { ...named, form: "signed" };
}

function unprefixed(cursor: Cursor): Written | undefined {
  const from = cursor.offset;
  const whole = (): Span => [from, cursor.offset];
  const inside = (found: string, form: Written["form"], signs = 1): Written => {
    const end = found.endsWith("/") ? signs + 1 : signs;
    const raw = found.slice(signs, -end);
    const lead = raw.length - raw.trimStart().length;
    const text = raw.trim();
    return { text, span: [from + signs + lead, from + signs + lead + text.length], whole: whole(), form };
  };
  let found = cursor.take(QUOTED);
  if (found !== undefined) return inside(found, "quoted");
  if (cursor.take(START) !== undefined) return { text: "[*]", span: whole(), whole: whole(), form: "start" };
  found = cursor.take(HISTORY);
  if (found !== undefined) return { text: found, span: whole(), whole: whole(), form: "history" };
  found = cursor.take(COMPONENT);
  if (found !== undefined) return inside(found, "signed");
  PAIR.lastIndex = cursor.at;
  const pair = PAIR.exec(cursor.line.text);
  if (pair) {
    cursor.at += pair[0].length;
    return { text: pair[0], span: whole(), whole: whole(), form: "association", pair: [pair[1]!.trim(), pair[2]!.trim()] };
  }
  found = cursor.take(USECASE) ?? cursor.take(ACTOR);
  if (found !== undefined) return inside(found, "signed");
  found = cursor.take(BARE);
  if (found === undefined) return undefined;
  const history = cursor.take(HISTORY_OF);
  if (history !== undefined) return { text: found + history, span: whole(), whole: whole(), form: "history" };
  return { text: found, span: whole(), whole: whole(), form: "bare" };
}

const LEFT = "<\\||<<|<_|<|\\*|o(?=[-.=~\\[])|\\+|#|x(?=[-.=~\\[])|\\}o|\\}\\||\\}|\\|o|\\|\\||\\|>|\\^|0\\)|0|\\(0\\)|\\(0|\\(\\)|\\)|@|\\\\\\\\|//|\\\\|/";
const STYLE = "(?:\\[[^\\]]*\\])?";
const BODY = `[-.=~]+${STYLE}[-.=~]*(?:[udlr][a-z]*(?=[-.=~\\[]))?${STYLE}[-.=~]*(?:0\\)|\\(0\\)|\\(0|0)?[-.=~]*${STYLE}[-.=~]*`;
const RIGHT = "\\|>|>>|_>|>|\\*|o\\{|o\\||o(?![\\p{L}\\p{N}_])|\\+|#|x(?![\\p{L}\\p{N}_])|\\|\\{|\\|\\||\\{|\\^|\\(\\)|\\(0\\)|\\(0|\\(|0\\)|0(?![\\p{L}\\p{N}_])|@|\\\\\\\\|//|\\\\|/";
/** The first group is the head on the left, the second the one on the right. */
export const ARROW = new RegExp(`(${LEFT})?${BODY}(${RIGHT})?`, "uy");
/** Tested on a matched arrow, whose only word of this spelling stands in its style. */
export const HIDDEN = /(?<![\p{L}\p{N}_])hidden(?![\p{L}\p{N}_])/iu;
