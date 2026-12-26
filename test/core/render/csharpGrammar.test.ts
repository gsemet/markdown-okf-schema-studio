import * as assert from "node:assert/strict";
import { test } from "node:test";

import csharp from "@shikijs/langs/csharp";
import darkPlus from "@shikijs/themes/dark-plus";
import lightPlus from "@shikijs/themes/light-plus";
import { createHighlighterCoreSync, type LanguageRegistration } from "shiki/core";
import { createJavaScriptRegexEngine, defaultJavaScriptRegexConstructor } from "shiki/engine/javascript";

import { rewriteCsharpGrammar } from "../../../src/core/render/csharpGrammar";
import { highlightCodeBlocks } from "../../../src/core/render/highlight";

/**
 * The longest a hostile line may take. It takes milliseconds: the margin is for a loaded machine. With
 * the grammar as published, each of the lines below takes more than 10 seconds.
 */
const LIMIT_MS = 5_000;

const hostile = (start: string, piece: string, length: number): string => (start + piece.repeat(length)).slice(0, length);

const escape = (source: string): string => source.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

/** The markup of a block, and the time it took. The first block of the run also loads the grammars. */
function colour(label: string, source: string): { html: string; ms: number } {
  highlightCodeBlocks(`<pre><code class="language-${label}">int x;\n</code></pre>`);
  const start = performance.now();
  const html = highlightCodeBlocks(`<pre><code class="language-${label}">${escape(source)}\n</code></pre>`);
  return { html, ms: performance.now() - start };
}

// @tests_req SwRS-MDOKFSTUDIO-GFM-007#S13
for (const [start, piece, length] of [
  ["f(", "var .", 140],
  ["(", ".end ", 140],
  ["class A : B { public ", "[] ", 64],
  ["f(int[", ", ", 64],
  ["x = (", " (a)", 100],
  ["a.b<", " <a>", 66],
  ["class A : B { public ", " ", 1_500],
] as const) {
  test(`a hostile C# line is coloured without holding up the preview: ${start}${piece}${piece}`, () => {
    const line = hostile(start, piece, length);
    assert.equal(line.length, length);
    const { html, ms } = colour("csharp", line);
    assert.ok(ms < LIMIT_MS, `${length} characters took ${ms.toFixed(0)} ms`);
    assert.match(html, /<span class="s[dl]-/u, "the line has colours");
  });
}

const run = (length: number): string => " ".repeat(length);

/** Lines of 3,000 characters at most with several long runs of spaces: each run had two readers. */
for (const [name, line] of [
  ["delegate twice", `class C { delegate${run(1_400)}delegate${run(1_400)}x`],
  ["int twice", `class C { int${run(1_400)}int${run(1_400)}x`],
  ["three runs", `class C { ref${run(990)}(a, b)${run(990)}ref${run(990)},`],
] as const) {
  // @tests_req SwRS-MDOKFSTUDIO-GFM-007#S13
  test(`a C# line with several long runs of spaces is coloured without holding up the preview: ${name}`, () => {
    const { html, ms } = colour("csharp", line);
    assert.ok(ms < LIMIT_MS, `${line.length} characters took ${ms.toFixed(0)} ms`);
    assert.match(html, /<span class="s[dl]-/u, "the line has colours");
  });
}

/** The first character of a block that the `hover` rules of the grammar read. */
const HOVER = "\u200B";

// A name, then a long run of spaces: each start in the name tried each way to share the run.
// @tests_req SwRS-MDOKFSTUDIO-GFM-007#S13
test("a C# block that starts with U+200B and holds a long run of spaces is coloured without holding up the preview", () => {
  const line = `${HOVER}a.${"b".repeat(1_000)}${run(1_996)}x`;
  assert.equal(line.length, 3_000);
  const { html, ms } = colour("csharp", line);
  assert.ok(ms < LIMIT_MS, `${line.length} characters took ${ms.toFixed(0)} ms`);
  assert.match(html, /<span class="s[dl]-/u, "the line has colours");
});

/**
 * Lines that repeat tuples and type arguments nested as deep as the engine reads, 5 levels, after
 * brackets that are never closed, and a binary literal with many `_` that ends on a letter: each
 * repeat doubled the time.
 */
const NESTED = [
  ["((a<(a)>v)x){}", hostile("((", "((a<(a)>v)x){} ", 420)],
  ["((k,(a,b)v)x){}", hostile("((", "((k,(a,b)v)x){} ", 420)],
  ["((int k,List<(a,b)>v)in x){}", hostile("foreach ((int k, List<(", "((int k,List<(a,b)>v)in x){} ", 800)],
  ["0b1_1_", `x = 0b${"1_".repeat(30)}z;`],
] as const;

for (const [name, line] of NESTED) {
  // @tests_req SwRS-MDOKFSTUDIO-GFM-007#S13
  test(`a C# line that repeats nested brackets or digit separators is coloured without holding up the preview: ${name}`, () => {
    const { html, ms } = colour("csharp", line);
    assert.ok(ms < LIMIT_MS, `${line.length} characters took ${ms.toFixed(0)} ms`);
    assert.match(html, /<span class="s[dl]-/u, "the line has colours");
  });
}

// @tests_req SwRS-MDOKFSTUDIO-GFM-007#S13
test("a C# line of nested brackets in a fence inside a Markdown block is coloured within the same time", () => {
  const { html, ms } = colour("markdown", `\`\`\`csharp\n${NESTED[0][1]}\n\`\`\``);
  assert.ok(ms < LIMIT_MS, `took ${ms.toFixed(0)} ms`);
  assert.match(html, /<span class="s[dl]-/u, "the line has colours");
});

// @tests_req SwRS-MDOKFSTUDIO-GFM-007#S13
test("a hostile line of a C# fence inside a Markdown block is coloured within the same time", () => {
  const line = hostile("f(", "var .", 140);
  const { html, ms } = colour("markdown", `\`\`\`csharp\n${line}\n\`\`\``);
  assert.ok(ms < LIMIT_MS, `took ${ms.toFixed(0)} ms`);
  assert.match(html, /<span class="sd-dcdcaa sl-795e26">f<\/span>/u, "the line is coloured as C#");
});

const highlighter = (grammar: LanguageRegistration[]) =>
  createHighlighterCoreSync({
    themes: [darkPlus, lightPlus],
    langs: grammar,
    engine: createJavaScriptRegexEngine({ forgiving: true }),
  });
const published = highlighter(csharp);
const rewritten = highlighter(rewriteCsharpGrammar(csharp));

/** Every token of `source` with its colours in both themes: what the markup of a block is made of. */
function tokens(engine: ReturnType<typeof highlighter>, source: string): string[] {
  return engine
    .codeToTokensWithThemes(source, { lang: "csharp", themes: { dark: "dark-plus", light: "light-plus" }, tokenizeTimeLimit: 0 })
    .map((line) =>
      JSON.stringify(line.map(({ content, variants }) => [content, variants.dark!.color, variants.light!.color, variants.dark!.fontStyle])),
    );
}

const ORDINARY = String.raw`using System;
using System.Collections.Generic;
using System.Linq;
using Alias = global::System.Text.StringBuilder;

namespace Demo.Shapes;

/// <summary>Shapes and their <see cref="Area"/>.</summary>
[Serializable]
[Obsolete("old", false), System.Diagnostics.DebuggerDisplay("{Name}")]
public sealed class Shape<TKey, TValue> : Base<TKey>, IEnumerable<TValue> where TKey : notnull, new()
{
    private readonly Dictionary<TKey, List<(int Id, string? Name)>> _items = new();
    public const int Max = 100;
    public static readonly global::System.String Empty = "";
    public int[,] Grid = new int[3, 4];
    public int[][] Jagged = new int[2][];
    public int [ ] Spaced;
    public int [ , ] SpacedGrid;
    public int? Count, Total;
    public double?[]? Samples;
    public (int X, int Y) Origin { get; set; }
    public ((int, string) Pair, List<int> Rest) Nested;
    public Dictionary < string , List < int [] > > Loose ;
    public unsafe int* Pointer;
    public unsafe char ** Pointers;
    public unsafe fixed byte Buffer[16];
    public event EventHandler<EventArgs>? Changed;
    public event Action<int, int> Moved, Resized;
    public delegate TResult Map<in T, out TResult>(T value, params object[] rest);
    public string Name => $"{Origin.X}:{Origin.Y,3:N0}";
    public TValue this[TKey key] => default!;
    public int this [ int row , int column ] { get { return Grid[row, column]; } }
    IEnumerator<TValue> IEnumerable<TValue>.GetEnumerator() => Enumerate().GetEnumerator();
    public static Shape<TKey, TValue> operator +(Shape<TKey, TValue> a, Shape<TKey, TValue> b) => a;
    public static implicit operator string(Shape<TKey, TValue> shape) => shape.Name;
    public static explicit operator int?(Shape<TKey, TValue> shape) => null;

    public Shape(IDictionary<TKey, TValue> source = null) : base(source?.Count ?? 0) { }

    public async Task<IReadOnlyList<TValue>> LoadAsync<TOther>(ref int count, out TOther? other, in bool flag)
    {
        const string prefix = "a", suffix = @"b\c";
        var (left, right) = (1, 2);
        (int a, int b) = Split(Origin);
        (left, right) = (right, left);
        int [] values = new [] { 1, 2, 3 };
        var span = stackalloc int[8];
        List<int> numbers = new List<int> { 1 }, more = new();
        object boxed = (object)numbers;
        var casted = (IList<int>)(boxed);
        var text = boxed as string ?? "none";
        var list = boxed as List<int> ;
        var array = boxed as int[] ?? Array.Empty<int>();
        var maybe = boxed as int? ?? 0;
        var spaced = boxed as System . Collections . Generic . List < int > ? [ ] ;
        if (boxed is IList<int> { Count: > 0 } items && items is not null) { }
        foreach (var item in items) Console.WriteLine(item);
        foreach ((int key, string value) in Pairs()) { }
        foreach (KeyValuePair<TKey, List<(int, string)>> pair in _items) { }
        var query = from int n in numbers
                    join string s in names on n equals s.Length into joined
                    where n % 2 == 0
                    orderby n descending
                    select new { n, joined };
        int Local(int x) => x * 2;
        static async ValueTask<(int, int)> Both<T>(T value) where T : struct { return (1, 1); }
        ref readonly int First(int[] all) => ref all[0];
        Func<int, int> twice = x => x * 2;
        Action<int, string> act = delegate (int i, string s) { };
        var sum = numbers.Where(n => n > 1).Select((int n, int i) => n + i).Sum<int>();
        System.Linq.Enumerable.Range(0, 3).ToList<int>().ForEach(Console.WriteLine);
        try { await Task.Delay(1); }
        catch (OperationCanceledException ex) when (ex.InnerException is null) { throw; }
        catch (System.IO.IOException) { }
        return values.Select(v => default(TValue)).ToList();
    }
}

public record struct Point(int X, int Y);
public interface IArea<out T> { T Area { get; } double Perimeter(); }
enum Kind : byte { None, Round = 1 << 0 }
`;

// @tests_req SwRS-MDOKFSTUDIO-GFM-007#S13
test("the rewritten grammar gives ordinary C# the colours of the published one, in both themes", () => {
  const before = tokens(published, ORDINARY);
  const after = tokens(rewritten, ORDINARY);
  const source = ORDINARY.split("\n");
  for (const [index, line] of before.entries()) assert.equal(after[index], line, source[index]);
  assert.equal(after.length, before.length);
});

// Nonsense lines whose colours depend on where the spaces after a type are read: a comment inside type
// arguments runs to the end of the type, and a tuple element or an `as` may end with spaces.
const SPACES_AFTER_A_TYPE = [
  "catch (a\t<  1 // b > ",
  "x as List < 1 // } >  | y",
  "x = ]  ref string  T <  // b >\tint  ",
  "fixed a<//> [4];",
  "A<//>  .B  F() {",
  "a<b // c>  .d",
  "((a) x, List<int>  y, int[]  z, int?  w) = v;",
  "var q = x as int [] ?? y as List<int>  ?? z as (int, int)  ?? w as int ?  ;",
];

// @tests_req SwRS-MDOKFSTUDIO-GFM-007#S13
test("the spaces after a type are coloured as with the published grammar", () => {
  for (const line of SPACES_AFTER_A_TYPE) {
    assert.deepEqual(tokens(rewritten, line), tokens(published, line), JSON.stringify(line));
  }
});

/**
 * Tuples and type arguments nested from 1 to 8 deep, where the engine reads 5, and binary literals
 * with separators: what the rewrite writes out or empties.
 */
function nestedAndBinaryLines(): string[] {
  const lines = ["x = 0b1_0_1u;", "x = 0B_1__0UL;", "x = 0b1_1_", "x = 0b1_z;", "x = 0b1_1.ToString();"];
  let tuple = "int";
  let generic = "int";
  let mixed = "int";
  for (let depth = 1; depth <= 8; depth++) {
    tuple = `(${tuple} a, int b)`;
    generic = `List<${generic} >`;
    mixed = depth % 2 === 0 ? `Dictionary<T, ${mixed}>` : `(${mixed} a, T b)`;
    for (const type of [tuple, generic, mixed]) {
      lines.push(`${type} x;`, `x as ${type};`, `public ${type} F() {`, `foreach (${type} y in z)`, `((${type}) v, w) = z;`, `a.${type}.b`);
    }
  }
  return lines;
}

// @tests_req SwRS-MDOKFSTUDIO-GFM-007#S13
test("nested brackets and binary literals keep the colours of the published grammar", () => {
  for (const line of nestedAndBinaryLines()) {
    assert.deepEqual(tokens(rewritten, line), tokens(published, line), JSON.stringify(line));
  }
});

/** Random short lines built around types with random spaces, from a fixed seed. */
function randomLines(count: number): string[] {
  let state = 684;
  const next = (bound: number): number => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>>= 0) % bound;
  };
  const pick = (list: readonly string[]): string => list[next(list.length)]!;
  const names = ["a", "Foo", "List", "int", "var", "global"];
  const marks = ["*", "?", "??", "[", "]", "[]", "[,]", "[ ]", "[ , ]", ",", ".", "::", "<", ">", "(", ")", ";", "=", "=>", "{"];
  const gap = (): string => pick(["", "", " ", " ", "  "]);
  const type = (depth: number): string => {
    const tuple = depth < 2 && next(8) === 0;
    let text = tuple ? `(${gap()}${type(depth + 1)}${gap()}a${gap()},${gap()}${type(depth + 1)}${gap()})` : pick(names);
    if (!tuple && depth < 2 && next(3) === 0) text += `${gap()}<${gap()}${type(depth + 1)}${gap()}>`;
    if (next(5) === 0) text += `${gap()}.${gap()}${pick(names)}`;
    for (let extra = next(8); extra < 3; extra++) text += gap() + pick(marks);
    return text;
  };
  const starts = ["", "class A { ", "void M() { ", "x = "];
  const frames = [
    "@ x", "x as @", "x is @", "(@)x", "(@ x, @ y)", "(@, @) = z;", "@ x = 1;", "const @ x;", "new @()", "new @[2]",
    "out @ x)", "foreach (@ x in y)", "from @ x in y", "catch (@ e)", "event @ E;", "delegate @ D(@ a);",
    "public @ P {", "public @ M(@ a) {", "public @ this[@ i]", "public static @ operator +(@ a)",
    "fixed @ b[4];", "(@ a, @ b) => a", "class C : @ {", "x as @ ?? y", "@.M()", "public @ I<T>.M()",
  ];
  return Array.from({ length: count }, () => (pick(starts) + pick(frames).replaceAll("@", () => type(0))).slice(0, 50));
}

// @tests_req SwRS-MDOKFSTUDIO-GFM-007#S13
test("random short C# lines keep the colours of the published grammar", () => {
  for (const line of randomLines(4_000)) {
    assert.deepEqual(tokens(rewritten, line), tokens(published, line), JSON.stringify(line));
  }
});

/** Lines of a block that starts with `HOVER`, with type arguments nested from 1 to 8 deep. */
function hoverLines(): string[] {
  const lines = ["a .b (", "a <b> .c <d> (", "a.b  c", "a ::b", "x (+ 1 overload)", "(a, b) c.d e", "A.B (int x = 1)"];
  let args = "<T>";
  for (let depth = 1; depth <= 8; depth++) {
    lines.push(`A${args}(int x)`, `A.B${args}.C${args} (int x)`, `q.F${args} (a, b)`, `a ${args} . b ${args} (`, `x F${args} (y)`);
    lines.push(`(int, int) a.B${args}[] c`, `q ${args} ::r`, `q${args}.r s`, `A<<>${args}> x`);
    args = depth % 2 === 0 ? `<a${args}, b>` : `<c ${args} >`;
  }
  return [...lines, ...nestedAndBinaryLines(), ...randomLines(1_000)].map((line) => HOVER + line);
}

// @tests_req SwRS-MDOKFSTUDIO-GFM-007#S13
test("a block that starts with U+200B keeps the colours of the published grammar", () => {
  for (const line of hoverLines()) {
    assert.deepEqual(tokens(rewritten, line), tokens(published, line), JSON.stringify(line));
  }
});

/** The regular expressions of a grammar, in the order they are written. */
function patterns(node: unknown, found: string[] = []): string[] {
  if (typeof node === "string") found.push(node);
  else if (node && typeof node === "object") for (const value of Object.values(node)) patterns(value, found);
  return found;
}

/** The parts of the published grammar where a space has two places. */
const AMBIGUOUS = [
  String.raw`\g<identifier>\s*(?<type_args>`,
  String.raw`(?<type_args>\s*<`,
  String.raw`(?<tuple>\s*\(`,
  String.raw`(?:\s*\*\s*)`,
  String.raw`(?:\s*\?\s*)`,
  String.raw`(?:\s*,\s*)*]\s*`,
  String.raw`)\s+)(?<interface_name>`,
  String.raw`[^()]|\g<tuple>)`,
  String.raw`[^<>]|\g<type_args>)`,
  String.raw`[^<>]|\g<type_params>)`,
  String.raw`[^<>]|\g<args>)`,
  String.raw`\s*(?<args>`,
  String.raw`\s*\g<args>?\s*\(`,
  String.raw`[01_]|((?<=\h)`,
];

/** How many times each replacement of `csharpGrammar.ts` is found, in the order they are applied. */
const FOUND = [25, 1, 24, 1, 2, 23, 23, 1, 1, 1, 4, 9, 4, 2, 1, 1, 1, 1, 2, 4, 4, 1, 1, 1, 1, 8, 2, 2, 1, 1, 1, 1, 2, 1, 28, 1, 25, 1, 1, 5];

// Fails after an upgrade of Shiki that changes the grammar: the rewrite must then be checked again.
// @tests_req SwRS-MDOKFSTUDIO-GFM-007#S13
test("the rewrite leaves no ambiguous part in the grammar of the installed package", () => {
  const before = patterns(csharp);
  const found: number[] = [];
  const copy = rewriteCsharpGrammar(csharp, found);
  assert.deepEqual(found, FOUND, "a replacement no longer applies where it did");
  const after = patterns(copy);
  assert.deepEqual(patterns(csharp), before, "the imported grammar is not changed");
  for (const part of AMBIGUOUS) {
    assert.deepEqual(after.filter((pattern) => pattern.includes(part)), [], `left in the grammar: ${part}`);
  }
  const changed = after.filter((pattern, index) => pattern !== before[index]);
  assert.equal(changed.length, 37, "patterns rewritten");
  // A pattern the engine cannot read would be skipped without a word.
  const engine = createJavaScriptRegexEngine({ forgiving: false });
  for (const pattern of changed) engine.createScanner([pattern]);
});

/** The patterns of `grammar` whose regular expression has a bracket content that can also be empty. */
function emptyAlternatives(grammar: LanguageRegistration[]): string[] {
  return patterns(grammar)
    .filter((pattern) => pattern.includes(String.raw`\g<`))
    .filter((pattern) => defaultJavaScriptRegexConstructor(pattern).source.includes("|(?:))"));
}

// What a group that calls itself leaves at the last level it reads, whatever its name.
// @tests_req SwRS-MDOKFSTUDIO-GFM-007#S13
test("the engine writes no bracket content that can be read in two ways", () => {
  assert.notDeepEqual(emptyAlternatives(csharp), [], "the published grammar has some, so the check sees them");
  assert.deepEqual(emptyAlternatives(rewriteCsharpGrammar(csharp)), []);
});
