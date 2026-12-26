/**
 * The C# grammar of Shiki with the patterns rewritten that could read the same text in many ways.
 *
 * On a line that does not match in the end, the engine tries every way, so the published grammar takes a
 * minute or more on some lines of 140 characters or less, the time doubling with each repeat:
 *
 * - a space around a part of a type (`.`, `<`, `>`, `*`, `?`, `[`, `,`) had two readers
 *   (`f(` then `var .` repeated);
 * - a bracket at the fifth level of a nested tuple or type argument had two (see `NESTING`);
 * - a `_` of a binary literal had two.
 *
 * A long run of spaces inside a class also cost its cube, as did several runs split by a word, and a
 * long run after a name in a block that starts with U+200B, which the `hover` rules read.
 *
 * The rewritten patterns accept the same text and keep the numbers of the capture groups, by which the
 * grammar gives its colours. No loop of theirs reads one text in two ways, so none of them takes a time
 * that doubles; the time of a line still grows faster than its length, as in other grammars.
 */

import csharp from "@shikijs/langs/csharp";
import type { LanguageRegistration } from "shiki/core";

/**
 * The spaces that follow a type, which the published type read, stay in the type: the grammar colours
 * the type by its text, and two rules read nothing after it. They are read here, in one place, and
 * only after what took them before: not directly after a tuple. The lookahead lets the group take one
 * length only: when the rest of a pattern fails, the engine does not try each way to share the run
 * between the type and what follows, which would multiply the cost of the next run by its length.
 */
const SPACES_AFTER_TYPE = String.raw`(?:(?<!\))\s+(?!\s))?`;
/**
 * The same for a type that `\s+` follows: the last space is left to it, as the published patterns did
 * by going back one space. All are taken before the `.` of an interface name.
 */
const SPACES_BEFORE_A_SPACE = String.raw`(?:(?<!\))(?:\s+(?=\.)|\s+(?=\s(?!\s))))?`;
/** The same for the two rules where no space followed `?` or `]` either. */
const SPACES_AFTER_NAME = String.raw`(?:(?<![)\]?])\s+(?!\s))?`;
const SPACES_AFTER_NAME_BEFORE_A_SPACE = String.raw`(?:(?<![)\]?])\s+(?=\s(?!\s)))?`;

/**
 * How many levels of brackets a group that calls itself reads: the `recursionLimit` of Shiki's engine.
 * The engine writes such a group out that many times and, in place of the last call, leaves an empty
 * alternative: `(?:[^()]|(?:))+`. The content of a bracket of the last level can then be read two ways,
 * and a line that does not match tries both for each of them: the time doubled with each repeat of
 * `((a<(a)>v)x){} ` after `((`. Written out here to the same depth, without that alternative, a group
 * accepts the same text and reads each bracket one way.
 */
const NESTING = 5;

/** The two pairs of brackets that nest in a type, as the grammar writes them. */
const PARENTHESES = { open: String.raw`\(`, close: String.raw`\)`, content: "[^()]" };
const ANGLES = { open: "<", close: ">", content: "[^<>]" };

/** The call of the group `name` for a nested pair of `brackets`, and the levels written out in its place. */
function unrolled(name: string, brackets: typeof PARENTHESES, quantifier: "+" | "*"): readonly [string, string] {
  const { open, close, content } = brackets;
  let level = `${open}${content}*${close}`;
  for (let depth = NESTING - 1; depth > 1; depth--) level = `${open}(?:${content}|${level})${quantifier}${close}`;
  return [String.raw`${content}|\g<${name}>)${quantifier}`, `${content}|${level})${quantifier}`];
}

/**
 * Each faulty part as the grammar writes it, and as it is rewritten. They are applied in this order:
 * the last ones rewrite what the first ones have written.
 */
const REPLACEMENTS: ReadonlyArray<readonly [before: string, after: string]> = [
  // A name and its type arguments: the space before `<` belongs to the arguments.
  [
    String.raw`\g<identifier>\s*(?<type_args>\s*<(?:[^<>]|\g<type_args>)+>\s*)?`,
    String.raw`\g<identifier>(?:\s*(?<type_args><(?:[^<>]|\g<type_args>)+>))?`,
  ],
  [
    String.raw`\g<identifier>\s*(?<type_args><(?:[^<>]|\g<type_args>)*>\s*)?`,
    String.raw`\g<identifier>(?:\s*(?<type_args><(?:[^<>]|\g<type_args>)*>))?`,
  ],
  // A tuple: the space before `(` is outside the group that calls itself.
  [String.raw`|(?<tuple>\s*\((?:[^()]|\g<tuple>)+\))`, String.raw`|\s*(?<tuple>\((?:[^()]|\g<tuple>)+\))`],
  [String.raw`|(?<tuple>\s*\((?:[^()]|\g<tuple>)*\))`, String.raw`|\s*(?<tuple>\((?:[^()]|\g<tuple>)*\))`],
  // Pointer stars, the nullable mark and array brackets: only the space before each is theirs.
  [String.raw`(?:\s*\*\s*)*`, String.raw`(?:\s*\*)*`],
  [String.raw`(?:\s*\?\s*)?`, String.raw`(?:\s*\?)?`],
  // The brackets end a type: the spaces that follow it are read after them.
  [
    String.raw`(?:\s*\[(?:\s*,\s*)*]\s*\??\s*)*`,
    String.raw`(?:\s*\[(?:(?:\s*,)+\s*)?](?:\s*\?)?)*` + SPACES_AFTER_TYPE,
  ],
  // The end of a type in `local-function-declaration`, in `as-expression`, and in
  // `fixed-size-buffer-declaration`, whose type has no brackets.
  [
    String.raw`(?:\s*\[\s*(?:,\s*)*](?:\s*\?)?)*`,
    String.raw`(?:\s*\[\s*(?:,\s*)*](?:\s*\?)?)*` + SPACES_AFTER_NAME_BEFORE_A_SPACE,
  ],
  [
    String.raw`(?:\s*\[\s*(?:,\s*)*](?:\s*\?(?!\?))?)*`,
    String.raw`(?:\s*\[\s*(?:,\s*)*](?:\s*\?(?!\?))?)*` + SPACES_AFTER_NAME,
  ],
  [
    String.raw`\g<name_and_type_args>)*)\s+(\g<identifier>)\s*(?=\[)`,
    String.raw`\g<name_and_type_args>)*` + SPACES_AFTER_TYPE + String.raw`)\s+(\g<identifier>)\s*(?=\[)`,
  ],
  // A member of an interface: all the spaces before its name are read by the return type, none by the
  // tuple that the name of the interface could start with.
  [String.raw`)\s+)(?<interface_name>`, String.raw`)\s+(?!\s))(?<interface_name>`],
  [SPACES_AFTER_TYPE + String.raw`)\s+`, SPACES_BEFORE_A_SPACE + String.raw`)\s+`],
  [SPACES_AFTER_TYPE + String.raw`))\s+`, SPACES_BEFORE_A_SPACE + String.raw`))\s+`],
  [SPACES_AFTER_TYPE + String.raw`)?\s+`, SPACES_BEFORE_A_SPACE + String.raw`)?\s+`],
  // Before a type: what precedes it takes the whole run, else the run is shared with the `\s*` of a
  // tuple. Where the type is optional, its spaces are read with it, so that one `\s` follows without it.
  [String.raw`\b(new|stackalloc)\b\s*(?<type_name>`, String.raw`\b(new|stackalloc)\b(?:\s*(?!\s)(?<type_name>`],
  [String.raw`)?\s*(?=\[)`, String.raw`))?\s*(?=\[)`],
  [String.raw`\b(join)\b\s*(?<type_name>`, String.raw`\b(join)\b(?:\s*(?!\s)(?<type_name>`],
  [String.raw`\b(from)\b\s*(?<type_name>`, String.raw`\b(from)\b(?:\s*(?!\s)(?<type_name>`],
  [String.raw`)?\s+(\g<identifier>)\b\s*\b(in)\b`, String.raw`))?\s+(\g<identifier>)\b\s*\b(in)\b`],
  [String.raw`\s*(?<type_name>`, String.raw`\s*(?!\s)(?<type_name>`],
  [String.raw`\s+(?<type_name>`, String.raw`\s+(?!\s)(?<type_name>`],
  [String.raw`\s*(?<return_type>`, String.raw`\s*(?!\s)(?<return_type>`],
  [String.raw`\b\s*)?(?<type_name>`, String.raw`\b\s*(?!\s))?(?<type_name>`],
  [String.raw`\s+)?(?<type_name>`, String.raw`\s+(?!\s))?(?<type_name>`],
  [String.raw`\s+)*)(?<type_name>`, String.raw`\s+(?!\s))*)(?<type_name>`],
  [String.raw`ref\s+(?:readonly\s+)?`, String.raw`ref\s+(?!\s)(?:readonly\s+(?!\s))?`],
  [String.raw`(?:ref\s+)?`, String.raw`(?:ref\s+(?!\s))?`],
  // The type parameters of a declared method or delegate, absent most of the time: the spaces before
  // `(` then have one reader.
  [String.raw`\s*(<([^<>]+)>)?\s*(?=\()`, String.raw`\s*(?:(<([^<>]+)>)\s*)?(?=\()`],
  [String.raw`\s*(<[^<>]+>)?\s*(?=\()`, String.raw`\s*(?:(<[^<>]+>)\s*)?(?=\()`],
  // The tuple of `tuple-deconstruction-assignment`.
  [
    String.raw`(?<tuple>\s*\((?:[^()]|\g<tuple>)+\))\s*(?!=[=>])`,
    String.raw`\s*(?<tuple>\((?:[^()]|\g<tuple>)+\))\s*(?!=[=>])`,
  ],
  // The type arguments of `member-access-expression`: the run of spaces after them is taken whole.
  [
    String.raw`(?<type_params>\s*<([^<>]|\g<type_params>)+>\s*)`,
    String.raw`(?<type_params>\s*<([^<>]|\g<type_params>)+>\s*(?!\s))`,
  ],
  // The binary literal: `[01_]` and the separator both read `_`, so the time doubled with each of
  // them. `[01_]` is tried first and ends where the separator would: its group never took part in a
  // match, and it stays, empty, for the numbering.
  [String.raw`[01_](?:[01_]|((?<=\h)_(?=\h)))*`, String.raw`[01_](?:[01_]|((?!)))*`],
  // The `hover` rules, for a block that starts with U+200B: the type arguments may be absent between
  // two runs of spaces, which then had two readers, at the cube of the length.
  [
    String.raw`\s*(?<args><(?:[^<>]|\g<args>)*>)?\s*`,
    String.raw`\s*(?:(?<args><(?:[^<>]|\g<args>)*>)\s*)?`,
  ],
  [String.raw`\s*\g<args>?\s*\(`, String.raw`\s*(?:\g<args>\s*)?\(`],
  // Last: the calls left are those of a group by itself. These leave an empty alternative inside a
  // repeat; the other groups that call themselves call inside their own brackets, and have one reading.
  unrolled("tuple", PARENTHESES, "+"),
  unrolled("tuple", PARENTHESES, "*"),
  unrolled("type_args", ANGLES, "+"),
  unrolled("type_args", ANGLES, "*"),
  unrolled("type_params", ANGLES, "+"),
  unrolled("args", ANGLES, "*"),
];

function rewritePattern(pattern: string, found: number[]): string {
  return REPLACEMENTS.reduce((result, [before, after], index) => {
    const parts = result.split(before);
    found[index] = (found[index] ?? 0) + parts.length - 1;
    return parts.join(after);
  }, pattern);
}

// @implements_req SwRS-MDOKFSTUDIO-GFM-007
/**
 * A copy of `grammar` with every faulty part rewritten, in every pattern that holds one. `found` is
 * filled with the number of times each of the `REPLACEMENTS` was found.
 */
export function rewriteCsharpGrammar(grammar: LanguageRegistration[], found: number[] = []): LanguageRegistration[] {
  return JSON.parse(JSON.stringify(grammar), (_key, value: unknown) =>
    typeof value === "string" ? rewritePattern(value, found) : value,
  ) as LanguageRegistration[];
}

export default rewriteCsharpGrammar(csharp);
