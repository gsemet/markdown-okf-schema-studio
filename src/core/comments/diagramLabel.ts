/**
 * The label of an element of a Mermaid diagram (CR 753): where its source writes it, the text a
 * reader edits there, and how a typed text is written so that Mermaid draws it as typed. The listers
 * of the elements say where each label stands; nothing here reads a diagram.
 *
 * Pure module with no host API, no DOM and no parser.
 */

import type { Span } from "./diagramSource";

/** The longest new label the page sends (CR 753). */
export const MAX_DIAGRAM_TEXT_LENGTH = 2000;

/**
 * The grammar position of a label. `node`: the text of a flowchart shape or between the bars of a
 * link; `link`: the text inside a link; `yaml`: a value of an `@{…}` block, its quotes included;
 * `message` and `alias`: of a sequence diagram; `relation`: after the colon of a class relation;
 * `state`: after the colon of a state diagram; `title`: inside the `"…"` of a state declaration;
 * `string`: inside another `"…"`; `er`: an ER name or role.
 */
export type LabelSyntax = "node" | "link" | "yaml" | "message" | "alias" | "relation" | "state" | "title" | "string" | "er";

/** Where a label is written, or where one is written for a box that shows its id. */
export interface LabelPlace {
  /** The label without its syntax, as offsets of the source; where a new label goes, when `around` is set. */
  span: Span;
  syntax: LabelSyntax;
  /** A label the source does not write yet: what it is written between. */
  around?: readonly [before: string, after: string];
  /**
   * A new label on a line of its own, after the statement that ends at `after`, indented as the line
   * of `span`.
   */
  ownLine?: { after: number };
}

/** The `#…;` entities the planner writes, which a reader sees as their character. */
const ENTITY = /#(\d{1,7}|quot|amp|lt|gt);/g;
const NAMED: Readonly<Record<string, string>> = { quot: "\"", amp: "&", lt: "<", gt: ">" };

const decoded = (text: string): string => text.replace(ENTITY, (found, name: string) => {
  const code = Number(name);
  return NAMED[name] ?? (code <= 0x10ffff ? String.fromCodePoint(code) : found);
});

/** A quoted YAML value without its quotes; any other value as written. */
function unquotedYaml(value: string): string {
  if (value.length >= 2 && value.startsWith("\"") && value.endsWith("\"")) return value.slice(1, -1).replace(/\\(["\\/])/g, "$1");
  if (value.length >= 2 && value.startsWith("'") && value.endsWith("'")) return value.slice(1, -1).replace(/''/g, "'");
  return value;
}

// @implements_req SwRS-MDOKFSTUDIO-EDIT-142
/** The text a reader edits at `place`: the label as it is drawn, `<br/>` as written; the id where none is written. */
export function shownLabel(source: string, place: LabelPlace, id: string): string {
  if (place.around) return id;
  const written = source.slice(...place.span);
  return decoded(place.syntax === "yaml" ? unquotedYaml(written) : written);
}

/**
 * The value of `key` in the `@{…}` block at `block` of `source`, its quotes included: undefined when
 * the block does not write it, or writes it as a YAML block scalar.
 */
export function yamlValue(source: string, block: Span, key: string): Span | undefined {
  const written = source.slice(...block);
  // The strings are blanked, so that no `key:` written inside one is found; a quoted key is kept.
  const bare = written.replace(/"[^"]*"|'[^']*'/g, (quoted, at: number) =>
    quoted.slice(1, -1) === key && /^\s*:/.test(written.slice(at + quoted.length)) ? quoted : `"${"x".repeat(quoted.length - 2)}"`);
  const found = new RegExp(`[{,\\n][^\\S\\n]*(?:${key}|"${key}"|'${key}')[^\\S\\n]*:[^\\S\\n]*`).exec(bare);
  if (!found) return undefined;
  const from = found.index + found[0].length;
  const value = /^(?:"[^"]*"|'(?:[^']|'')*'|[^,}\n"'|>][^,}\n]*)/.exec(written.slice(from))?.[0].trimEnd();
  return value === undefined ? undefined : [block[0] + from, block[0] + from + value.length];
}

/** The part of `from`…`to` without the white space around it. */
export function trimmed(source: string, from: number, to: number): Span {
  let start = from;
  let end = to;
  while (start < end && /\s/.test(source[start]!)) start += 1;
  while (end > start && /\s/.test(source[end - 1]!)) end -= 1;
  return [start, end];
}

/** {@link trimmed}, then without the quotes around it, and the backticks of a Markdown string in them. */
export function bareText(source: string, from: number, to: number): Span {
  let [start, end] = trimmed(source, from, to);
  for (const mark of ["\"", "`"]) {
    if (end - start < 2 || source[start] !== mark || source[end - 1] !== mark) break;
    start += 1;
    end -= 1;
  }
  return [start, end];
}

const BREAK = /<br[^\S\n]*\/?>/gi;
/**
 * The diagrams of state and ER read these labels as Markdown: every `*`, a `_` that does not join two
 * words, a `-` that would open a list or underline a heading, and the `[` of a link.
 */
const MARKDOWN_SYNTAX: ReadonlySet<LabelSyntax> = new Set(["state", "title", "er"]);
const MARKDOWN = /\*|(?<![\p{L}\p{N}])_|_(?![\p{L}\p{N}])|(?<=(?:^|<br[^\S\n]*\/?>)[^\S\n]*)-(?=\s|-|<br|$)|\[(?=.*\][([])/giu;
/** Two `$$` are a formula, drawn by the math plugin, in every diagram type. */
const FORMULA = /\$\$.*\$\$/;

/** The offsets of `text` whose character would be read as Markdown or as a formula. */
function marks(text: string, markdown: boolean): ReadonlySet<number> {
  const found = new Set<number>();
  if (markdown) for (const match of text.matchAll(MARKDOWN)) found.add(match.index);
  if (FORMULA.test(text)) for (const match of text.matchAll(/\$/g)) found.add(match.index);
  return found;
}

/** What is read as a whole: a line break, an entity, then one character. */
const PIECE = /<br[^\S\n]*\/?>|#\w+;|&(?=#?\w+;)|<(?=[A-Za-z/!?])|\\(?=n)|%(?=%)|[\s\S]/giu;

/**
 * `text` with what Mermaid would not draw as typed written as `#…;` entities: the characters of
 * `forbidden`, those of {@link marks}, and what reads as HTML, as an entity, as an escaped line break
 * or as a directive. A `<br/>` stays a line break, and a named entity that `old` wrote already stays one.
 */
function entities(text: string, forbidden: RegExp, old: string, markdown = false): string {
  const marked = marks(text, markdown);
  return text.replace(PIECE, (piece, at: number): string => {
    if (marked.has(at)) return `#${piece.codePointAt(0)!};`;
    if (piece.length > 1 && piece.startsWith("<")) return piece;
    if (piece.length > 1 && piece.startsWith("#")) {
      // An entity the reader saw as written stays; a new one is the text typed.
      return old.includes(piece) && decoded(piece) === piece ? piece : `#35;${entities(piece.slice(1), forbidden, old, markdown)}`;
    }
    if (piece === "&") return "#amp;";
    if (piece === "<") return "#lt;";
    if (piece === "\"") return forbidden.test(piece) ? "#quot;" : piece;
    return piece === "\\" || piece === "%" || forbidden.test(piece) ? `#${piece.codePointAt(0)!};` : piece;
  });
}

/** The characters Mermaid would not draw as typed; a backtick is where it would open a Markdown text. */
const FORBIDDEN: Readonly<Record<LabelSyntax, RegExp>> = {
  node: /"/, link: /"/, yaml: /["\\}`]/, message: /[#;]/, alias: /[#;]/, relation: /[:;]/, state: /[#;`]/,
  title: /["~`]/, string: /["~`]/, er: /["%\\`]/,
};

/** What an unquoted text of a flowchart shape or of the bars of a link cannot hold. */
const NODE_QUOTED = /^[\\/>\-"`]|["[\](){}|@`]|-\)|~~~|[\\/]$/;
/** The only characters written unquoted inside a link: any other could end it. */
const LINK_PLAIN = /^[\p{L}\p{M}\p{N} ,!?']*$/u;
/** A name the ER grammar reads as a name, and no keyword or cardinality. */
const ER_PLAIN = /^[\p{L}_][\p{L}\p{M}\p{N}_-]*$/u;
const ER_WORDS = /^(?:erDiagram|classDef|class|style|subgraph|end|one|many|only|zero|optionally|to|u)$/i;

/** `text` of a flowchart, written where `from` of `source` stands: in the quotes it has, or in new ones. */
function flowText(source: string, [from, to]: Span, syntax: "node" | "link", text: string): string {
  const old = source.slice(from, to);
  if (source[from - 1] === "`" && source[from - 2] === "\"") return entities(text, /["`]/, old);
  const written = entities(text, FORBIDDEN[syntax], old);
  // A backtick after the quote would make a Markdown string.
  if (source[from - 1] === "\"") return written.replace(/^`/, "#96;");
  const bare = text.replace(BREAK, "");
  // Right after the dashes of a link, an `x` or an `o` would be its head.
  const quoted = syntax === "node"
    ? NODE_QUOTED.test(bare)
    : !LINK_PLAIN.test(bare) || (/[-=.]/.test(source[from - 1] ?? "") && /^[xo]/.test(bare));
  return quoted ? `"${written.replace(/^`/, "#96;")}"` : written;
}

/** `text`, an ER name or role: unquoted where the grammar reads it whole. */
function erText(source: string, place: LabelPlace, text: string): string {
  const old = source.slice(...place.span);
  const written = entities(text, FORBIDDEN.er, old, true);
  if (!place.around && source[place.span[0] - 1] === "\"") return written;
  // An entity is read only in quotes.
  return !place.around && written === text && ER_PLAIN.test(text) && !ER_WORDS.test(text) ? text : `"${written}"`;
}

/** A sequence text that starts as a wrapping mark is one: its colon is written as an entity. */
const unwrapped = (text: string): string => text.replace(/^(:?(?:no)?wrap):/i, "$1#58;").replace(/^:((?:no)?wrap)/i, "#58;$1");

/** An unquoted text that starts as a Markdown string is one, whose quotes are not drawn. */
const unmarkdown = (text: string): string => text.replace(/^"(?=`)/, "#quot;");

// @implements_req SwRS-MDOKFSTUDIO-EDIT-142
/** What is written over the span of `place` so that Mermaid draws `text` there. */
export function writtenLabel(source: string, place: LabelPlace, text: string): string {
  const { syntax, around } = place;
  const old = source.slice(...place.span);
  let written: string;
  switch (syntax) {
    case "node":
    case "link":
      // A label the source does not write yet is written in quotes, which `around` holds.
      written = around ? entities(text, FORBIDDEN[syntax], old).replace(/^`/, "#96;") : flowText(source, place.span, syntax, text);
      break;
    case "er":
      written = erText(source, place, text);
      break;
    case "yaml":
      written = `"${entities(text, FORBIDDEN.yaml, old)}"`;
      break;
    case "message":
    case "alias":
      written = unmarkdown(unwrapped(entities(text, FORBIDDEN[syntax], old)));
      break;
    case "relation":
      written = unmarkdown(entities(text, FORBIDDEN.relation, old));
      break;
    default:
      // In a state diagram two colons, or one at an end, would not be read as text.
      written = entities(text, syntax === "state" && /::|^:|:$/.test(text) ? /[#;`:]/ : FORBIDDEN[syntax], old,
        MARKDOWN_SYNTAX.has(syntax));
  }
  return around ? `${around[0]}${written}${around[1]}` : written;
}
