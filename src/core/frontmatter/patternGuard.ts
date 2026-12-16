/**
 * Bound on the regular expressions of workspace schemas.
 *
 * The schema validator runs the `pattern` and `patternProperties` of a schema with the native RegExp engine, which
 * has no time limit and backtracks exponentially on some patterns (`^(a+)+$`). A schema comes
 * from the workspace, so it is not trusted: the engine the validator is given here refuses, before any
 * match, the patterns whose shape can backtrack exponentially, and never matches a value longer
 * than {@link MAX_PATTERN_VALUE_LENGTH}. A refused pattern or value counts as matching and is
 * recorded, so the analysis can show the field as not checked instead of as an error.
 */

import type { FieldIssue } from "./frontmatterValidate";

/** A string longer than this is not matched against a schema pattern (polynomial patterns stay cheap). */
export const MAX_PATTERN_VALUE_LENGTH = 2048;
/** A pattern longer than this is not compiled. */
const MAX_PATTERN_LENGTH = 1024;

/** Patterns that were refused, or whose value was too long, since the last {@link takeUncheckedPatterns}. */
let unchecked = new Set<string>();

/** Returns the patterns left unchecked since the previous call, and forgets them. */
export function takeUncheckedPatterns(): string[] {
  const taken = [...unchecked];
  unchecked = new Set<string>();
  return taken;
}

interface Group {
  /** The group holds a quantifier of its own. */
  quantified: boolean;
  /** The group holds a top-level alternation. */
  alternation: boolean;
  /** First literal character of each alternative of the group, or null when it is not a plain literal. */
  firsts: (string | null)[];
  atBranchStart: boolean;
}

function newGroup(): Group {
  return { quantified: false, alternation: false, firsts: [], atBranchStart: true };
}

/** The reason a pattern is refused, or null when its shape is accepted. */
// @implements_req SwRS-MDOKFSTUDIO-FMSCHEMA-093
export function unsafePatternReason(pattern: string): string | null {
  if (pattern.length > MAX_PATTERN_LENGTH) return `longer than ${MAX_PATTERN_LENGTH} characters`;
  const stack: Group[] = [];
  let current = newGroup();
  let previousGroup: Group | null = null;
  let inClass = false;
  const noteChar = (literal: string | null): void => {
    if (current.atBranchStart) {
      current.firsts.push(literal);
      current.atBranchStart = false;
    }
  };
  for (let index = 0; index < pattern.length; index += 1) {
    const char = pattern[index] as string;
    if (char === "\\") {
      const next = pattern[index + 1] ?? "";
      if (/[1-9]/u.test(next) || next === "k") return "it holds a backreference";
      noteChar(null);
      previousGroup = null;
      index += 1;
      continue;
    }
    if (inClass) {
      if (char === "]") inClass = false;
      continue;
    }
    if (char === "[") {
      inClass = true;
      noteChar(null);
      previousGroup = null;
      continue;
    }
    if (char === "(") {
      stack.push(current);
      current = newGroup();
      previousGroup = null;
      if (pattern.startsWith("?", index + 1)) {
        // (?:  (?=  (?!  (?<=  (?<!  (?<name>: skip the group prefix.
        const prefix = /^\?(?::|=|!|<=|<!|<[^>]+>)/u.exec(pattern.slice(index + 1));
        if (prefix) index += prefix[0].length;
      }
      continue;
    }
    if (char === ")") {
      const closed = current;
      current = stack.pop() ?? newGroup();
      if (closed.quantified) current.quantified = true;
      noteChar(null);
      previousGroup = closed;
      continue;
    }
    if (char === "|") {
      current.alternation = true;
      current.atBranchStart = true;
      previousGroup = null;
      continue;
    }
    const quantifier = quantifierAt(pattern, index);
    if (quantifier) {
      current.quantified = true;
      if (previousGroup && quantifier.repeats) {
        if (previousGroup.quantified) return "a repeated group holds a quantifier";
        if (previousGroup.alternation && alternativesOverlap(previousGroup.firsts)) {
          return "a repeated group holds overlapping alternatives";
        }
      }
      index += quantifier.length - 1;
      previousGroup = null;
      continue;
    }
    noteChar(char === "." || char === "^" || char === "$" ? null : char);
    previousGroup = null;
  }
  return null;
}

function alternativesOverlap(firsts: (string | null)[]): boolean {
  const seen = new Set<string>();
  for (const first of firsts) {
    if (first === null || seen.has(first)) return true;
    seen.add(first);
  }
  return false;
}

/** The quantifier starting at `index` (its source length, and whether it can repeat more than once). */
function quantifierAt(pattern: string, index: number): { length: number; repeats: boolean } | null {
  const char = pattern[index];
  const lazy = pattern[index + 1] === "?" ? 1 : 0;
  if (char === "*" || char === "+") return { length: 1 + lazy, repeats: true };
  if (char === "?") return { length: 1 + lazy, repeats: false };
  if (char !== "{") return null;
  const match = /^\{(\d+)(?:(,)(\d*))?\}/u.exec(pattern.slice(index));
  if (!match) return null;
  const min = Number(match[1]);
  const max = match[2] ? (match[3] ? Number(match[3]) : Infinity) : min;
  return { length: match[0].length + lazy, repeats: max > 1 };
}

interface RegExpLike {
  test(value: string): boolean;
  toString(): string;
}

/** The `code.regExp` engine of the schema validator. */
// @implements_req SwRS-MDOKFSTUDIO-FMSCHEMA-093
export function boundedRegExp(pattern: string, flags: string): RegExpLike {
  const refused = unsafePatternReason(pattern) !== null;
  let compiled: RegExp | null = null;
  if (!refused) {
    // An invalid pattern throws here, as with the default engine: the schema fails to compile.
    compiled = new RegExp(pattern, flags);
  }
  return {
    test(value: string): boolean {
      if (compiled === null || value.length > MAX_PATTERN_VALUE_LENGTH) {
        unchecked.add(pattern);
        return true;
      }
      return compiled.test(value);
    },
    // The validator keys its compiled patterns by this text: distinct patterns must stay distinct.
    toString: () => `/${pattern}/${flags}${refused ? " (refused)" : ""}`,
  };
}

function schemaHoldsPattern(node: unknown, pattern: string, depth = 0): boolean {
  if (!node || typeof node !== "object" || depth > 12) return false;
  const record = node as Record<string, unknown>;
  if (record["pattern"] === pattern) return true;
  const byKey = record["patternProperties"];
  if (byKey && typeof byKey === "object" && Object.hasOwn(byKey, pattern)) return true;
  return Object.values(record).some((child) => schemaHoldsPattern(child, pattern, depth + 1));
}

/**
 * Adds the warning "pattern was not checked" on each field whose schema holds an unchecked
 * pattern, or in `info` when no field does (a pattern of the root schema).
 */
// @implements_req SwRS-MDOKFSTUDIO-FMSCHEMA-093
export function addUncheckedPatternWarnings(
  patterns: string[],
  properties: Record<string, unknown>,
  fieldIssues: Map<string, FieldIssue[]>,
  info: FieldIssue[],
): void {
  for (const pattern of patterns) {
    const issue: FieldIssue = {
      severity: "warning",
      message: `Pattern "${pattern}" was not checked: it could take too long to run on this value.`,
      origin: "schema",
    };
    const names = Object.keys(properties).filter((name) => schemaHoldsPattern(properties[name], pattern));
    if (names.length === 0) info.push(issue);
    for (const name of names) {
      const issues = fieldIssues.get(name) ?? [];
      issues.push({ ...issue });
      fieldIssues.set(name, issues);
    }
  }
}
