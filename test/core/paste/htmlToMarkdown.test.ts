import assert from "node:assert/strict";
import test from "node:test";
import { htmlToMarkdown } from "../../../src/core/paste/htmlToMarkdown";

// T1 (CR 036): rich clipboard HTML becomes Markdown. Each row is a clipboard seen in the wild.
const CASES: Array<{ name: string; html: string; markdown: string }> = [
  // @tests_req SwRS-MDOKFSTUDIO-EDIT-113#S1
  // @tests_req SwRS-MDOKFSTUDIO-EDIT-113#S3
  {
    name: "Google Docs: wrapper bold at normal weight, styled spans, heading, nested lists in the parent list",
    html: '<meta charset="utf-8"><b style="font-weight:normal;" id="docs-internal-guid-1">'
      + '<h2 dir="ltr"><span style="font-size:17pt;font-weight:700;">Plan</span></h2>'
      + '<p dir="ltr"><span style="font-weight:400;">Some </span><span style="font-weight:700;">bold</span>'
      + '<span style="font-style:italic;"> and italic</span><span style="text-decoration:line-through;"> gone</span></p>'
      + '<ul><li dir="ltr"><p><span>One</span></p></li><ul><li><p><span>Nested</span></p></li></ul><li><p><span>Two</span></p></li></ul>'
      + '</b>',
    markdown: "## Plan\n\nSome **bold** *and italic* ~~gone~~\n\n- One\n  - Nested\n- Two",
  },
  // @tests_req SwRS-MDOKFSTUDIO-EDIT-113#S4
  {
    name: "Word: comments and o:p dropped, list paragraphs through mso-list",
    html: '<html><head><style>p.MsoNormal{margin:0}</style></head><body><!--StartFragment-->'
      + '<p class="MsoNormal">Intro <b>text</b><o:p></o:p></p>'
      + '<p class="MsoListParagraph" style="mso-list:l0 level1 lfo1"><!--[if !supportLists]--><span>·<span>&nbsp;&nbsp;</span></span><!--[endif]-->First</p>'
      + '<p class="MsoListParagraph" style="mso-list:l0 level2 lfo1"><!--[if !supportLists]--><span>o<span>&nbsp;&nbsp;</span></span><!--[endif]-->Second</p>'
      + '<!--EndFragment--></body></html>',
    markdown: "Intro **text**\n\n- First\n   - Second",
  },
  // @tests_req SwRS-MDOKFSTUDIO-EDIT-113#S2
  // @tests_req SwRS-MDOKFSTUDIO-EDIT-113#S6
  // @tests_req SwRS-MDOKFSTUDIO-EDIT-114#S2
  {
    name: "web page: link, inline code, image as link, blockquote, script and onclick dropped",
    html: '<div><script>alert(1)</script><style>.a{}</style><p onclick="x()">See <a href="https://example.com/a(b)" title="t">the <em>docs</em></a> and <code>npm i</code>.</p>'
      + '<blockquote><p>Quoted</p><p>Twice</p></blockquote><p><img src="https://example.com/i.png" alt="Logo"></p></div>',
    markdown: "See [the *docs*](https://example.com/a%28b%29) and `npm i`.\n\n> Quoted\n>\n> Twice\n\n[Logo](https://example.com/i.png)",
  },
  // @tests_req SwRS-MDOKFSTUDIO-EDIT-113#S5
  {
    name: "web page: code block with the language from its class",
    html: '<pre class="lang"><code class="language-ts">const a = 1;\nconst b = `x`;\n</code></pre>',
    markdown: "```ts\nconst a = 1;\nconst b = `x`;\n```",
  },
  // @tests_req SwRS-MDOKFSTUDIO-EDIT-113#S7
  {
    name: "web page: simple table becomes a GFM table, a pipe in a cell is escaped",
    html: "<table><thead><tr><th>Name</th><th>Note</th></tr></thead><tbody><tr><td>a|b</td><td><b>x</b></td></tr><tr><td>c</td></tr></tbody></table>",
    markdown: "| Name | Note |\n| --- | --- |\n| a\\|b | **x** |\n| c |  |",
  },
  // @tests_req SwRS-MDOKFSTUDIO-EDIT-113#S7
  {
    name: "web page: a table with a colspan is not a table, only its text stays",
    html: '<table><tr><td colspan="2">Wide</td></tr><tr><td>a</td><td>b</td></tr></table>',
    markdown: "Wide\n\na b",
  },
  // @tests_req SwRS-MDOKFSTUDIO-EDIT-113#S5
  {
    name: "VS Code copy: several lines stay raw text, never wrapped in a fence",
    html: '<meta charset="utf-8"><div style="color: #ccc;font-family: Menlo, monospace;white-space: pre;">'
      + "<div><span>function f() {</span></div><div><span>  return 1;</span></div><div><span>}</span></div></div>",
    markdown: "function f() {\n  return 1;\n}",
  },
  // @tests_req SwRS-MDOKFSTUDIO-EDIT-113#S5
  {
    name: "VS Code copy of a document with code fences and blank lines is returned as copied",
    html: '<meta charset="utf-8"><div style="font-family: Menlo, monospace;white-space: pre;">'
      + "<div><span>---</span></div><div><span>title: T</span></div><div><span>---</span></div><div><span></span></div>"
      + "<div><span></span></div><div><span>```ts</span></div><div><span>const a = 1;</span></div><div><span>```</span></div></div>",
    markdown: "---\ntitle: T\n---\n\n\n```ts\nconst a = 1;\n```",
  },
  // @tests_req SwRS-MDOKFSTUDIO-EDIT-113#S5
  {
    name: "VS Code copy: one line stays plain text",
    html: '<meta charset="utf-8"><div style="font-family: Menlo, monospace;white-space: pre;"><div><span>const a_b = 1;</span></div></div>',
    markdown: "const a_b = 1;",
  },
  // @tests_req SwRS-MDOKFSTUDIO-EDIT-113#S3
  {
    name: "ordered list, task item and horizontal rule",
    html: '<ol start="3"><li>Three</li><li>Four<ol><li>Inner</li></ol></li></ol><hr><ul><li><input type="checkbox" checked> Done</li></ul>',
    markdown: "3. Three\n4. Four\n   1. Inner\n\n---\n\n- [x] Done",
  },
  // @tests_req SwRS-MDOKFSTUDIO-EDIT-114#S1
  // @tests_req SwRS-MDOKFSTUDIO-EDIT-114#S3
  {
    name: "unsafe link and data image keep only their text, hidden content is dropped",
    html: '<p><a href="javascript:alert(1)">click</a> <img src="data:image/png;base64,AAAA" alt="pic"><span style="display:none">secret</span></p>',
    markdown: "click pic",
  },
  // @tests_req SwRS-MDOKFSTUDIO-EDIT-113#S8
  {
    name: "text that looks like Markdown is escaped",
    html: "<p>2 * 3 [x] `y`</p><p># not a heading</p>",
    markdown: "2 \\* 3 \\[x\\] \\`y\\`\n\n\\# not a heading",
  },
  // @tests_req SwRS-MDOKFSTUDIO-EDIT-113#S9
  { name: "nothing readable", html: "<style>p{}</style><!-- c --><script>x</script>", markdown: "" },
  // @tests_req SwRS-MDOKFSTUDIO-EDIT-113#S1
  {
    name: "headings of every level; markers are left out inside a heading and an empty heading gives no line",
    html: '<h1>a</h1><h2><b>bold</b> <span style="font-style:italic">slanted</span></h2><h3>c</h3><h4>d</h4>'
      + "<h5>e</h5><h6>f</h6><h2> </h2><p>end</p>",
    markdown: "# a\n\n## bold slanted\n\n### c\n\n#### d\n\n##### e\n\n###### f\n\nend",
  },
  // @tests_req SwRS-MDOKFSTUDIO-EDIT-113#S2
  {
    name: "an image without alternative text is named image, a link without text is left out",
    html: '<p>a <img src="https://example.com/i.png"> <a href="https://example.com/"> </a>b</p>'
      + '<p><a href="my file.md">there</a></p>',
    markdown: "a [image](https://example.com/i.png) b\n\n[there](<my%20file.md>)",
  },
  // @tests_req SwRS-MDOKFSTUDIO-EDIT-113#S3
  {
    name: "an unchecked task box, and an unordered list inside an ordered one",
    html: '<ul><li><input type="checkbox"> Open</li></ul><ol><li>One<ul><li>Sub</li></ul></li></ol>',
    markdown: "- [ ] Open\n\n1. One\n   - Sub",
  },
  // @tests_req SwRS-MDOKFSTUDIO-EDIT-113#S4
  {
    name: "Word numbered and lettered paragraphs are numbered lines, each level indented by three blanks",
    html: '<p style="mso-list:l0 level1 lfo1"><span>1.&nbsp;</span>one</p>'
      + '<p style="mso-list:l0 level2 lfo1"><span>a)&nbsp;</span>two</p>'
      + '<p style="mso-list:l0 level3 lfo1"><span>•&nbsp;</span>three</p>',
    markdown: "1. one\n   1. two\n      - three",
  },
  // @tests_req SwRS-MDOKFSTUDIO-EDIT-113#S7
  {
    name: "the first row of a table of td cells is its header",
    html: "<table><tr><td>Head</td><td>Other</td></tr><tr><td>a</td><td>b</td></tr></table>",
    markdown: "| Head | Other |\n| --- | --- |\n| a | b |",
  },
  // @tests_req SwRS-MDOKFSTUDIO-EDIT-113#S7
  {
    name: "a table with a rowspan is not a table",
    html: '<table><tr><td rowspan="2">Tall</td><td>a</td></tr><tr><td>b</td></tr></table>',
    markdown: "Tall a\n\nb",
  },
  // @tests_req SwRS-MDOKFSTUDIO-EDIT-113#S7
  {
    name: "a table that holds a table is not a table",
    html: "<table><tr><td>Outer</td><td><table><tr><td>Inner</td></tr></table></td></tr><tr><td>c</td><td>d</td></tr></table>",
    markdown: "Outer Inner\n\nc d",
  },
  // @tests_req SwRS-MDOKFSTUDIO-EDIT-113#S6
  { name: "an empty quote gives no line", html: "<blockquote></blockquote><p>x</p>", markdown: "x" },
  // @tests_req SwRS-MDOKFSTUDIO-EDIT-113#S8
  {
    name: "angle brackets, an underscore at a word edge and a quote or list marker at a line start are escaped",
    html: "<p>&lt;tag&gt; _edge_ in_side</p><p>&gt; quoted</p><p>- item</p><p>+ plus</p><p>3) three</p>",
    markdown: "\\<tag> \\_edge\\_ in_side\n\n\\> quoted\n\n\\- item\n\n\\+ plus\n\n3\\) three",
  },
  // @tests_req SwRS-MDOKFSTUDIO-EDIT-114#S2
  {
    name: "no attribute but the few that are read changes the Markdown",
    html: '<h2 id="x" title="y" onclick="z()" data-k="v" lang="fr">Head</h2>'
      + '<p onmouseover="z()" title="t" aria-label="l">body <a href="https://example.com/" title="T" target="_blank" rel="r" onclick="z()">go</a>'
      + ' <img src="https://example.com/i.png" alt="i" title="T" width="10" onerror="z()"></p>',
    markdown: "## Head\n\nbody [go](https://example.com/) [i](https://example.com/i.png)",
  },
  // @tests_req SwRS-MDOKFSTUDIO-EDIT-113#S1
  {
    name: "bold, italic and struck-through text set by an element",
    html: "<p><strong>a</strong> <i>b</i> <s>c</s> <del>d</del> <strike>e</strike></p>",
    markdown: "**a** *b* ~~c~~ ~~d~~ ~~e~~",
  },
  // @tests_req SwRS-MDOKFSTUDIO-EDIT-113#S5
  {
    name: "a pre without a code child, and the language from the other class prefixes",
    html: '<pre class="lang-js">a</pre><pre class="highlight-source-shell">b</pre><pre><code class="highlight-text-html">c</code></pre>',
    markdown: "```js\na\n```\n\n```shell\nb\n```\n\n```html\nc\n```",
  },
  // @tests_req SwRS-MDOKFSTUDIO-EDIT-113#S5
  // @tests_req SwRS-MDOKFSTUDIO-EDIT-113#S9
  {
    name: "a fence longer than the backtick run inside, and the blank lines of the code are kept",
    html: "<p>x</p><pre>````\n\n\ny</pre><p>z</p>",
    markdown: "x\n\n`````\n````\n\n\ny\n`````\n\nz",
  },
  // @tests_req SwRS-MDOKFSTUDIO-EDIT-113#S5
  {
    name: "code, kbd, samp and tt are spans with a longer backtick run than any inside",
    html: "<p><code>a`b</code> <kbd>c</kbd> <samp>d</samp> <tt>e``f</tt></p>",
    markdown: "``a`b`` `c` `d` ```e``f```",
  },
  // @tests_req SwRS-MDOKFSTUDIO-EDIT-113#S5
  {
    name: "Consolas and Courier blocks among other text are raw, with their blank lines",
    html: '<p>x</p><div style="white-space: pre; font-family: Consolas"><div>a</div><div></div><div></div><div>b</div></div>'
      + '<div style="white-space: pre-wrap; font-family: \'Courier New\'">c</div>',
    markdown: "x\n\na\n\n\nb\n\nc",
  },
  // @tests_req SwRS-MDOKFSTUDIO-EDIT-113#S6
  {
    name: "the blocks of a quote are converted as anywhere else",
    html: "<blockquote><p>q</p><ul><li>a</li></ul></blockquote>",
    markdown: "> q\n>\n> - a",
  },
  // @tests_req SwRS-MDOKFSTUDIO-EDIT-114#S2
  {
    name: "href, src, alt, class, style, start, type, checked, colspan and rowspan are read",
    html: '<pre class="language-c">x</pre>'
      + '<ol start="4"><li><input type="checkbox" checked> <a href="a.md">h</a> <img src="b.png" alt="s">'
      + ' <span style="font-weight:700">w</span></li></ol>'
      + '<table><tr><td colspan="2">c</td></tr></table><table><tr><td rowspan="2">r</td></tr></table>',
    markdown: "```c\nx\n```\n\n4. [x] [h](a.md) [s](b.png) **w**\n\nc\n\nr",
  },
];

for (const { name, html, markdown } of CASES) {
  test("T1: htmlToMarkdown, " + name, () => {
    assert.equal(htmlToMarkdown(html), markdown);
  });
}
