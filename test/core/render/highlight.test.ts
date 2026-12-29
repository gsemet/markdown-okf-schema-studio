import * as assert from "node:assert/strict";
import { test } from "node:test";

import { clearHighlightCache, highlightCodeBlocks, highlightLanguageNames } from "../../../src/core/render/highlight";
import { loadEngine } from "../../../src/core/render/mystEngine";
import { renderSinglePass } from "../../../src/core/render/mystRenderer";

const renderedText = (html: string): string => html.replace(/<[^>]*>/gu, "");
const unescaped = (html: string): string =>
  renderedText(html).replaceAll("&lt;", "<").replaceAll("&gt;", ">").replaceAll("&amp;", "&");

// @tests_req SwRS-MDOKFSTUDIO-GFM-007#S1
test("colours tokens for a registered grammar", () => {
  const html = highlightCodeBlocks(
    '<pre><code class="language-rust">fn main() { let x = 1; }\n</code></pre>',
  );
  assert.match(html, /<code class="shiki language-rust">/u);
  // `fn` and `let` are keywords: the Dark+ keyword blue (#569cd6) with its Light+ twin.
  assert.match(html, /<span class="sd-569cd6 sl-0000ff">fn<\/span>/u);
  assert.match(html, /<span class="sd-b5cea8 sl-08764d">1<\/span>/u);
});

// @tests_req SwRS-MDOKFSTUDIO-GFM-007#S2
test("resolves the fence label through aliases", () => {
  const html = highlightCodeBlocks('<pre><code class="language-py">x = "value"\n</code></pre>');
  assert.match(html, /<span class="sd-ce9178 sl-a31515">"value"<\/span>/u);
});

// @tests_req SwRS-MDOKFSTUDIO-GFM-007#S2
test("every bundled language colours its tokens, and a token never carries an inline style", () => {
  const samples: Record<string, string> = {
    python: 'def f(x):\n    return "a"\n',
    typescript: "const a: number = 1;\n",
    javascript: "const a = () => 1;\n",
    json: '{"a": [1, true]}\n',
    yaml: "key: value\nlist:\n  - 1\n",
    bash: 'echo "hi" && ls -la\n',
    c: "int main(void) { return 0; }\n",
    cpp: "#include <vector>\nint main() { return 0; }\n",
    rust: "fn main() { let x = 1; }\n",
    go: "package main\nfunc main() {}\n",
    java: "class A { int x = 1; }\n",
    sql: "SELECT a FROM b WHERE c = 1;\n",
    toml: '[a]\nb = "c"\n',
    diff: "-old\n+new\n",
    markdown: "# Title\n\n**bold** text\n",
    html: '<div class="a">x</div>\n',
    css: "a { color: red; }\n",
    xml: '<a b="c"/>\n',
    ini: "[a]\nb=c\n",
    dockerfile: "FROM alpine\nRUN echo hi\n",
    powershell: 'Get-ChildItem -Path "x"\n',
  };
  for (const [language, code] of Object.entries(samples)) {
    const escaped = code.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
    const html = highlightCodeBlocks(`<pre><code class="language-${language}">${escaped}</code></pre>`);
    assert.match(html, /<span class="[^"]*\bs[dl]-[0-9a-f]{6}/u, `${language} has coloured tokens`);
    assert.doesNotMatch(html, /style=/u, `${language} has no inline style (CSP)`);
    assert.equal(unescaped(html), code, `${language} keeps its text`);
  }
});

test("the palette languages are the bundled grammars and their aliases", () => {
  const names = highlightLanguageNames();
  for (const name of ["python", "typescript", "yaml", "shellscript", "console", "sh", "py", "ipython3"]) {
    assert.ok(names.includes(name), `${name} is offered`);
  }
  assert.deepEqual(names, [...names].sort());
  assert.equal(new Set(names).size, names.length);
});

// @tests_req SwRS-MDOKFSTUDIO-GFM-009#S1
// @tests_req SwRS-MDOKFSTUDIO-GFM-009#S2
test("renders diff and patch fences with signed-line treatments", () => {
  const source = "diff --git a/settings.ini b/settings.ini\n--- a/settings.ini\n+++ b/settings.ini\n@@ -1 +1 @@\n value=true\n-old=true\n+old=false\n\n";

  for (const label of ["diff", "patch"]) {
    const html = highlightCodeBlocks(
      `<pre><code class="language-${label}">${source}</code></pre>`,
    );

    assert.match(html, /<pre class="myst-code-block-diff"><code/u);
    assert.match(html, new RegExp(`<code class="shiki language-${label}"`, "u"));
    const lines = Array.from(
      html.matchAll(/<span class="myst-code-line(?: myst-diff-line-(addition|deletion))?" data-line-number="\d+">([^\n]*)\n<\/span>/gu),
      (line) => [line[1] ?? "unmarked", unescaped(line[2]!)],
    );
    assert.deepEqual(lines, [
      ["unmarked", "diff --git a/settings.ini b/settings.ini"],
      ["deletion", "--- a/settings.ini"],
      ["addition", "+++ b/settings.ini"],
      ["unmarked", "@@ -1 +1 @@"],
      ["unmarked", " value=true"],
      ["deletion", "-old=true"],
      ["addition", "+old=false"],
      ["unmarked", ""],
    ]);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-PREVIEW-015#S1
// @tests_req SwRS-MDOKFSTUDIO-MYST-002#S2
test("wraps numbered lines without breaking multiline highlighted spans", () => {
  const html = highlightCodeBlocks(
    '<pre><code class="language-python" data-myst-line-numbers="true"'
    + ' data-myst-line-start="4" data-myst-emphasize-lines="4,5">value = """first\nsecond"""\n</code></pre>',
  );

  assert.match(html, /data-line-number="4"/u);
  assert.match(html, /data-line-number="5"/u);
  assert.equal((html.match(/myst-code-line-emphasized/gu) ?? []).length, 2);
  // The string token is split by the line wrapper, never carried across two lines.
  assert.equal((html.match(/<span class="sd-ce9178 sl-a31515">/gu) ?? []).length, 2);
  assert.equal((html.match(/<\/span>/gu) ?? []).length, (html.match(/<span\b/gu) ?? []).length);
});

// @tests_req SwRS-MDOKFSTUDIO-GFM-007#S3
test("leaves an unregistered grammar as plain text", () => {
  const source = '<pre><code class="language-wobblescript">depot :: promote\n</code></pre>';
  assert.equal(highlightCodeBlocks(source), source);
});

test("decodes numeric references before highlighting and does not double-escape", () => {
  const html = highlightCodeBlocks(
    '<pre><code class="language-rust">let a: Option&#x3C;&#x26;str> = None;\n</code></pre>',
  );
  assert.ok(!html.includes("&#x26;amp;"), "the ampersand was escaped twice");
  assert.match(html, /&lt;&amp;/u);
  assert.equal(renderedText(html), "let a: Option&lt;&amp;str&gt; = None;\n");
});

// @tests_req SwRS-MDOKFSTUDIO-GFM-007#S8
test("special characters of a highlighted block are shown once each", () => {
  const html = highlightCodeBlocks('<pre><code class="language-javascript">a &lt; b &amp;&amp; c\n&#60;\n</code></pre>');
  assert.match(html, /<code class="shiki language-javascript"/u);
  assert.equal(unescaped(html), "a < b && c\n<\n");
});

// @tests_req SwRS-MDOKFSTUDIO-GFM-007#S9
test("an unknown named reference is shown as written", () => {
  const html = highlightCodeBlocks('<pre><code class="language-javascript">const ref = "&bogus;";\n</code></pre>');
  assert.match(html, /<code class="shiki language-javascript"/u);
  assert.equal(unescaped(html), 'const ref = "&bogus;";\n');
});

// @tests_req SwRS-MDOKFSTUDIO-GFM-007#S10
test("a block keeps all its colours however long colouring it takes", (t) => {
  const block = '<pre><code class="language-rust">fn main() { let x = 1; let y = "two"; }\n</code></pre>';
  clearHighlightCache();
  const unhurried = highlightCodeBlocks(block);
  clearHighlightCache();
  // A clock that jumps at every reading: any time limit of the highlighter is passed within the line.
  let clock = Date.now();
  t.mock.method(Date, "now", () => (clock += 60_000));
  assert.equal(highlightCodeBlocks(block), unhurried);
  // What the next render takes from the cache is as complete.
  assert.equal(highlightCodeBlocks(block), unhurried);
});

/** The markup of each of the three lines of a block with `middle` between `first` and `last`. */
function threeLines(label: string, first: string, middle: string, last: string): string[] {
  const escaped = [first, middle, last].join("\n").replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
  const html = highlightCodeBlocks(`<pre><code class="language-${label}">${escaped}\n</code></pre>`);
  return [1, 2, 3].map((line) => new RegExp(`data-line-number="${line}">([^\\n]*)\\n</span>`, "u").exec(html)![1]!);
}

// @tests_req SwRS-MDOKFSTUDIO-GFM-007#S11
test("a line longer than the coloured length is plain between lines that keep their colours", () => {
  const string = (length: number): string => `let s = "${"x".repeat(length - 'let s = "";'.length)}";`;
  // Opens a comment and never closes it: coloured, it would turn what follows into a comment.
  const opening = (length: number): string => `/*${"x".repeat(length - 2)}`;
  const linesAround = (middle: string): string[] => threeLines("rust", "let a = 1;", middle, "let b = 2;");
  const keyword = /<span class="sd-569cd6 sl-0000ff">let<\/span>/u;

  const exact = string(3_000);
  assert.equal(exact.length, 3_000);
  const [, coloured] = linesAround(exact);
  assert.match(coloured!, keyword, "a line of exactly the length is coloured");
  assert.match(coloured!, /<span class="sd-ce9178 sl-a31515">"x+"<\/span>/u, "to its end");

  const longer = string(3_001);
  const [before, plain, after] = linesAround(longer);
  assert.equal(plain, longer, "one character more: the whole line is plain text");
  assert.match(before!, keyword);
  assert.match(after!, keyword);

  const [, comment, next] = linesAround(opening(3_001));
  assert.equal(comment, opening(3_001));
  assert.match(next!, keyword, "the lines after are coloured as if the long line were not there");
});

// @tests_req SwRS-MDOKFSTUDIO-GFM-007#S11
test("a JSON line is coloured up to 20,000 characters", () => {
  const line = (length: number): string => `["${"x".repeat(length - '[""]'.length)}"]`;
  for (const label of ["json", "jsonc"]) {
    const [, coloured] = threeLines(label, "[1,", line(20_000), "2]");
    assert.match(coloured!, /<span class="s[dl]-/u, `${label}: coloured at the length`);
    const [, plain] = threeLines(label, "[1,", line(20_001), "2]");
    assert.equal(plain, line(20_001), `${label}: plain one character over`);
  }
});

// @tests_req SwRS-MDOKFSTUDIO-GFM-007#S12
test("a Markdown or Haml line is coloured up to 1,000 characters, under every label", () => {
  const cases = [
    { labels: ["markdown", "md", "myst"], around: "# Title", line: (length: number) => `# ${"x".repeat(length - 2)}` },
    { labels: ["haml"], around: "%p text", line: (length: number) => `%p ${"x".repeat(length - 3)}` },
  ];
  for (const { labels, around, line } of cases) {
    for (const label of labels) {
      const [, coloured] = threeLines(label, around, line(1_000), around);
      assert.match(coloured!, /<span class="s[dl]-/u, `${label}: coloured at the length`);
      const [before, plain, after] = threeLines(label, around, line(1_001), around);
      assert.equal(plain, line(1_001), `${label}: plain one character over`);
      assert.match(before!, /<span class="s[dl]-/u, `${label}: the line before keeps its colours`);
      assert.match(after!, /<span class="s[dl]-/u, `${label}: the line after keeps its colours`);
    }
  }
  // A HAML heredoc of Ruby runs Haml, and Markdown through its filter: the block has their length, also
  // when the Ruby is inside a LaTeX block. The rule does not look at the language (JSON excepted), and the
  // name of the heredoc takes the letters of any script, as in the Ruby grammar.
  const openings = [
    "a = <<~HAML", "a = <<-'PAGE_HAML'", 'a = <<~"HAML"', "a = <<~é_HAML", 'a = <<-"ñ_HAML"',
    "a = <<e\u0301_HAML", "a = <<~`日本_HAML`",
  ];
  for (const label of ["ruby", "rb", "latex", "python"]) {
    const long = `x = 1 # ${"x".repeat(993)}`;
    for (const opening of openings) {
      assert.equal(threeLines(label, opening, long, "HAML")[1], long, `${label}, ${opening}: plain over 1,000`);
    }
  }
  assert.match(threeLines("ruby", "a = <<~HTML", `<p title="${"x".repeat(990)}">`, "HTML")[1]!, /<span class="s[dl]-/u, "another heredoc keeps the general length");
  // A Markdown block inside a Markdown block has the length of the block that holds it.
  const nested = `# ${"x".repeat(999)}`;
  assert.equal(threeLines("markdown", "```md", nested, "```")[1], nested);
});

// @tests_req SwRS-MDOKFSTUDIO-GFM-007#S1
test("a render highlights every code block, in a list or a panel too, whatever stands before it", async () => {
  const engine = await loadEngine();
  const block = (indent: string): string => [`${indent}\`\`\`python`, `${indent}x = 1`, `${indent}\`\`\``].join("\n");
  const plain = (await renderSinglePass("Only `x = 1` inline.\n", undefined, engine)).html;
  assert.doesNotMatch(plain, /<pre/u);
  for (const text of [
    block(""),
    `Some \`inline\` first.\n\n- item\n\n${block("  ")}\n`,
    `:::{note}\n${block("")}\n:::\n`,
    "```{code-block} python\n---\nlinenos: true\ncaption: Code\n---\nx = 1\n```\n",
  ]) {
    const { html } = await renderSinglePass(text, undefined, engine);
    assert.match(html, /<pre[^>]*><code class="shiki[^>]*>[\s\S]*<span/u, text);
  }
});
