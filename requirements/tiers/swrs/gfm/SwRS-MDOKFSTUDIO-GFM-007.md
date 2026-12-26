---
type: SwRS
id: SwRS-MDOKFSTUDIO-GFM-007
uuid: 04e0c14a-7c6b-46b8-ba68-bc39a96757d3
title: Fenced code is highlighted by its language and shown literally
description: When a document holds a fenced code block, Markdown OKF Studio
  SHALL highlight it with the grammar of the language its label names, and show
  a block of an unknown or absent language, and the text of every block,
  literally.
project: markdown-okf-schema-studio
scope: gfm
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-GFM-001
depends_on: []
scenarios:
- id: S1
  title: A supported language is highlighted by its grammar
- id: S2
  title: The fence label selects the grammar
- id: S3
  title: Unknown or absent language leaves the block as plain text
- id: S4
  title: Inline code is never highlighted
- id: S5
  title: Fenced code text is shown literally
- id: S6
  title: A shorter backtick line does not close the fence
- id: S7
  title: A failing grammar falls back to escaped text lines
- id: S8
  title: Special characters are shown once
- id: S9
  title: An unknown named reference is kept as written
- id: S10
  title: The colours do not depend on the time the machine takes
- id: S11
  title: A line over the coloured length is shown whole as plain text
- id: S12
  title: A Markdown or Haml line has a shorter coloured length
- id: S13
  title: A C# line of a hostile shape is coloured without holding up the preview
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- scripts/page-bundle.mjs
- src/core/render/boundedCache.ts
- src/core/render/csharpGrammar.ts
- src/core/render/highlight.ts
- src/core/render/mystRenderer.ts
tested_in_files:
- test/build/bundleSplit.test.ts
- test/core/preview/codeBlockStyles.test.ts
- test/core/render/cacheBound.test.ts
- test/core/render/cacheBoundMemory.test.ts
- test/core/render/contentCaches.test.ts
- test/core/render/csharpGrammar.test.ts
- test/core/render/highlight.test.ts
- test/core/render/renderReq.codeBlocks.requirements.test.ts
- test/visual/scenarioDefinitions1.ts
default_owner_email: gaetan@xeberon.net
supersedes: []
---

## Fenced code is highlighted by its language and shown literally

### Normative behavior

When a document holds a fenced code block, Markdown OKF Studio SHALL highlight it with the grammar of the language its label names, and show a block of an unknown or absent language, and the text of every block, literally.

### Scenario S1 (nominal): A supported language is highlighted by its grammar

- GIVEN a document with a fenced `rust` block and a `python` block
- WHEN the preview renders the document
- THEN the keywords, strings, numbers and comments of each block are split into token spans by the Shiki TextMate grammar of its language, and the block gets the `shiki` class; the colours of the tokens are those of SwRS-MDOKFSTUDIO-PREVIEW-077

### Scenario S2 (boundary): The fence label selects the grammar

| Fence label | Outcome |
| --- | --- |
| `py` (also the aliases `js`, `sh`, `rs` and `patch`) | The block is coloured with the grammar the alias names (`py`: the Python grammar) |
| `Python {linenos}` | The leading word, lower-cased, selects the Python grammar; the text after a space, a comma or `{` is ignored |
| `, python` | The leading word is empty: no grammar is selected and the block stays plain |
| `wobble` (an unlisted label) | The block stays plain text |
| `yaml`, `bash`, `json`, `sql`, `toml`, `c`, `cpp`, `go`, `java`, `html`, `css`, `diff`, `markdown`, `dockerfile` and the other bundled languages | The block is coloured by its grammar |
| `python` block with no content | An empty highlighted block is shown without error |

### Scenario S3 (refusal): Unknown or absent language leaves the block as plain text

- GIVEN a block fenced as `wobblescript`, and a block with no language label
- WHEN the preview renders them
- THEN each block is plain monospace text with no token spans, its text is unchanged and no `shiki` class is added; a block of two or more lines is still wrapped into numbered lines (SwRS-MDOKFSTUDIO-PREVIEW-015)

### Scenario S4 (nominal): Inline code is never highlighted

- GIVEN a paragraph with inline `code` and a one-line fenced block
- WHEN the preview renders it
- THEN the inline code has no token spans and only the fenced block is highlighted

### Scenario S5 (nominal): Fenced code text is shown literally

- GIVEN a `markdown` fence containing a table, a link and an inner fence under a longer outer fence
- WHEN the preview renders the document
- THEN the table, link and inner fence appear as literal text and no table or anchor element is created inside the block

### Scenario S6 (boundary): A shorter backtick line does not close the fence

- GIVEN a fence whose content has a line of backticks shorter than the outer fence
- WHEN the preview renders the document
- THEN that line stays part of the code and does not close the block

### Scenario S7 (refusal): A failing grammar falls back to escaped text lines

- GIVEN a numbered, emphasized or diff block whose grammar throws while highlighting
- WHEN the preview renders it
- THEN a block that is wrapped into lines shows the escaped source text in wrapped lines, and an unwrapped block is returned unchanged

### Scenario S8 (nominal): Special characters are shown once

- GIVEN a highlighted block containing `a < b && c` and `&#60;`
- WHEN the preview renders it
- THEN the page shows `a < b && c` and `<` exactly once each, with no double escaping

### Scenario S9 (boundary): An unknown named reference is kept as written

- GIVEN a highlighted block containing an unknown named reference such as `&bogus;`
- WHEN the preview renders it
- THEN the text is shown as written, not altered

### Scenario S10 (boundary): The colours do not depend on the time the machine takes

- GIVEN a highlighted block, and a clock that runs past any time limit while a line is coloured
- WHEN the preview renders the document, then renders it again
- THEN every line of the block has all its colours, and the second render gives the same markup

### Scenario S11 (boundary): A line over the coloured length is shown whole as plain text

| Language of the block | Longest coloured line, in UTF-16 code units |
| --- | --- |
| JSON (`json`, `jsonc`) | 20,000 |
| Markdown and Haml | the length of S12 |
| every other highlighted language | 3,000, but see S12 for a `HAML` heredoc |

| Line length in a highlighted block | Outcome |
| --- | --- |
| up to the coloured length of its language | The line is coloured |
| over it, by one or more | The whole line is plain text, with its text unchanged; the lines before it keep their colours, and the lines after it are coloured as if it were not there |

### Scenario S12 (boundary): A Markdown or Haml line has a shorter coloured length

| Fence label | Line of 1,000 UTF-16 code units | Line of 1,001 or more |
| --- | --- | --- |
| `markdown`, `md`, `myst`, `haml` | coloured | plain text, as in S11 |

A block inside a Markdown block (a fence written in the Markdown text) has the length of the block that holds it.

A block of any language, JSON (`json`, `jsonc`) excepted, that holds the start of a Ruby `HAML` heredoc has this length too, for all its lines. The start is `<<`, an optional `-` or `~`, an optional quote, then a name of letters (of any script), marks, digits and `_` that ends in `HAML`: `<<~HAML`, `<<-'PAGE_HAML'`, `<<~é_HAML`. In a Ruby block, or a LaTeX block that holds Ruby, the text of the heredoc is coloured as Haml, which runs Markdown; the length does not depend on the language of the block.

### Scenario S13 (boundary): A C# line of a hostile shape is coloured without holding up the preview

- GIVEN a `csharp`, `cs` or `c#` block, or a C# fence inside a `markdown` block, with a line of one of these shapes: a part of a type repeated with spaces and never completed (`f(` then `var .`, `(` then `.end `, `class A : B { public ` then `[] ` or spaces only, `f(int[` then `, `, `x = (` then ` (a)`, `a.b<` then ` <a>`); several long runs of spaces split by words (`class C { delegate`, spaces, `delegate`, spaces, `x`; the same with `int`; `class C { ref`, spaces, `(a, b)`, spaces, `ref`, spaces, `,`); nested tuples and type arguments repeated after brackets never closed (`((` then `((a<(a)>v)x){} ` or `((k,(a,b)v)x){} `, `foreach ((int k, List<(` then `((int k,List<(a,b)>v)in x){} `); a binary literal with many `_` that ends on another character (`x = 0b1_1_1_…z;`); in a block that starts with U+200B, a long name then a long run of spaces (`a.bbb…`, spaces, `x`)
- WHEN the preview renders the document
- THEN the line is coloured like any other line, in seconds at most up to the coloured length of its language, and its colours are those the C# grammar of Shiki gives

### Verification notes

- Method: test/core/render/highlight.test.ts (tokens of each bundled language, alias `py`, unknown language left unchanged, plain output equals the input block, special characters shown once, unknown named reference, colours under a clock that runs past any limit, a line at and just over the coloured length of Rust, JSON, Markdown under each of its labels, Haml, and a Ruby `HAML` heredoc, with an ASCII or a non-ASCII name, in Ruby, LaTeX and Python blocks)
- Method: test/core/render/renderReq.codeBlocks.requirements.test.ts (label case and leading word, inline code not highlighted, literal fence text, shorter backtick line, failing grammar fallback with a throwing grammar stub, special characters shown once)
- Method: test/core/render/csharpGrammar.test.ts (the time of each line of S13, in a C# block and in a C# fence inside Markdown; the colours of ordinary C#, of lines where the place of a space changes a colour and of random short lines, compared with the published grammar in both themes; nested tuples and type arguments from 1 to 8 deep and binary literals, compared the same way; blocks that start with U+200B, which rules of their own colour, compared the same way; every replacement of the rewrite found the expected number of times in the grammar of the installed package, no ambiguous part left in it, no empty alternative in the regular expression of a group that calls itself, and every rewritten pattern read by the engine)
- Method: test/visual/scenarioDefinitions1.ts (highlighting family, unknown-language scenario, source-fragment scenarios)
- Internal (cache): a block that did not change is not highlighted again; the unchanged block gets the same markup without a new grammar run, the edited block is highlighted again, and nothing is evicted while a render runs: at its end every block it highlighted or read stays, and the other blocks are cut to 400 blocks and about 4 million characters: test/core/render/contentCaches.test.ts, test/core/render/cacheBound.test.ts and test/core/render/cacheBoundMemory.test.ts.
- Internal (bundle): Shiki and its grammars are a separate file, `lazy/highlight.js`, read on the first code block, and `extension.js` holds no grammar: test/build/bundleSplit.test.ts (the split bundle highlights a block).
- Criteria: token spans exist for each token class of the supported grammars; an empty block yields an empty block; an unlisted label, an empty leading word and an absent label yield none and no `shiki` class; only pre/code pairs are processed; rendered code text equals the source text; no `&amp;amp;` appears in the output; the fallback output is escaped wrapped text for wrapped blocks and the original block otherwise; no time limit cuts a line; the only bound on one line is its length: 3,000 (`MAX_COLOURED_LINE_LENGTH`), the lengths by grammar of `GRAMMAR_LINE_LENGTHS`, and Haml's for a block with a `HAML` heredoc (`HAML_HEREDOC`) whose grammar has no length of its own
- Known issue: a very long name in a non-Latin script can still make a C# line take several seconds: `struct S { catch (` then `ж` repeated, 3,000 characters in all, takes 4.1 to 7.2 s on a loaded machine, as with the published grammar of Shiki. S13 does not cover this shape.

### Related requirements

- SwRS-MDOKFSTUDIO-GFM-009: marks the lines of `diff` and `patch` blocks
- SwRS-MDOKFSTUDIO-PREVIEW-015: numbers the lines of a block
- SwRS-MDOKFSTUDIO-PREVIEW-077: sets the token colours

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-GFM-001](../../strs/gfm/StRS-MDOKFSTUDIO-GFM-001.md): A reader reads highlighted and diff code
<!-- okf:links:end -->
