---
type: SwRS
id: SwRS-MDOKFSTUDIO-PREVIEW-011
uuid: 286ca83a-9254-4659-83d8-a75f973da50b
title: Directives, footnotes and long lines are parsed fast, same result
description: When a document is parsed, Markdown OKF Studio SHALL take a
  directive time that does not grow with their number times the document size, a
  footnote time proportional to their number and a citation time proportional to
  a long line, with directive blank lines, footnotes and citations unchanged.
project: markdown-okf-schema-studio
scope: preview
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-PREVIEW-001
scenarios:
- id: S1
  title: The parse time does not grow with the directives
- id: S2
  title: The packages on disk stay untouched
- id: S3
  title: An unknown package version
- id: S4
  title: A long line read by the citations rule
- id: S5
  title: A document with many footnotes
- id: S6
  title: A document nested deeper than the renderer keeps
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- scripts/myst-patches.mjs
tested_in_files:
- test/build/mystSourcePatches.test.ts
- test/core/render/footnoteCost.test.ts
- test/core/render/mystTreeBound.test.ts
- test/core/render/scanEquivalence.test.ts
- test/core/render/wikiCitationCost.test.ts
default_owner_email: gaetan@xeberon.net
---

## Directives, footnotes and long lines are parsed fast, same result

### Normative behavior

When a document is parsed, Markdown OKF Studio SHALL take a time for its directives that does not
grow with their number times the size of the document, for its footnotes a time that grows in
proportion to their number, and for its citations a time that grows in proportion to the length of a
long line, with the blank lines around each directive, the footnotes and the citations unchanged.

Before the parser reads the tree it built, the depth of that tree is bounded to the depth the renderer
keeps (SwRS-MDOKFSTUDIO-TRUST-009), so a deeply nested document is parsed without error.

### Scenario S1 (nominal): The parse time does not grow with the directives

- GIVEN a document with five directive fences, some with a blank line before, after, both or neither, and a long document with many directive fences
- WHEN it is parsed with markdown-it-myst patched in memory (the esbuild bundle plugin, or the Node load hook of Node-run code)
- THEN each directive reports the same tightness as the unpatched package: false, "before", "after" or true
- AND the parse cost does not grow with the number of directives times the size of the document: the test counts the splits of the source into lines, which is one for the parse instead of one per directive fence

### Scenario S2 (boundary): The packages on disk stay untouched

- GIVEN an install of the pristine MyST packages
- WHEN the bundle is built or Node-run code parses a document
- THEN the patches are applied to the source in memory, no file of node_modules is written, and the install has no postinstall script

### Scenario S3 (refusal): An unknown package version

- GIVEN a version of a patched package other than the reviewed one (markdown-it-myst 1.1.0, markdown-it-footnote 4.0.0, myst-parser 1.8.1), or a file that does not match the expected code
- WHEN the bundle is built or the package is loaded
- THEN it fails with a message asking for a review of the patch, instead of patching blindly

### Scenario S4 (boundary): A long line read by the citations rule

- GIVEN a very long line of `[^` or of `[`, or a long citation key followed by a line break between brackets
- WHEN the document is parsed with markdown-it-myst patched in memory
- THEN the work of the citations rule grows in proportion to the line
- AND the citations are those of the unpatched package

### Scenario S5 (boundary): A document with many footnotes

- GIVEN a document with thousands of footnotes
- WHEN it is parsed with markdown-it-footnote patched in memory
- THEN the number of tokens copied for each note does not grow with the number of notes
- AND the tokens are those of the unpatched package

### Scenario S6 (boundary): A document nested deeper than the renderer keeps

- GIVEN a document whose tree is deeper than the renderer keeps
- WHEN it is parsed with myst-parser patched in memory
- THEN the parse returns a tree no deeper than the renderer keeps, without recursion on the depth of the document

### Verification notes

- Method: test/core/render/mystTreeBound.test.ts gives the patched parser tokens built in code and checks the depth of the tree against the constant of the renderer; test/build/mystSourcePatches.test.ts covers the bound in the bundle and the load hook, and the refusal of another version or content of myst-parser (S6).
- Method: Unit tests in test/build/mystSourcePatches.test.ts build a scratch install under os.tmpdir() with pristine copies of the patched packages, bundle a probe with the esbuild plugin and run it with the Node load hook, then count the line splits of a parse; a changed version or content must fail the build.
- Method: Unit tests in test/core/render/wikiCitationCost.test.ts count, without a clock, the characters that the address check and the citation expression read, at two sizes of line, and the count for each character stays the same when the line doubles; a comparison test in test/core/render/scanEquivalence.test.ts gives the tokens of the unpatched package file on generated texts (S4).
- Method: test/core/render/footnoteCost.test.ts counts the tokens copied for each note at two numbers of notes and gives the tokens of the unpatched package file on generated texts; test/build/mystSourcePatches.test.ts covers the patch in the bundle and the load hook, and the refusal of another version or content (S5).
- Criteria: Without the plugin the package splits the source once per directive fence (5) and cannot resolve markdown-it/lib/common/utils.js; with it the source is split once, the tightness values are identical, the imports resolve to utils.mjs, and neither the scratch copy nor the real node_modules is written. The parse time at 55k lines (bench-render.mjs) fell from 2.5 s to 0.46 s.

### Known issues

- Known issue: the in-memory patches of markdown-it-myst (scripts/myst-patches.mjs) are needed until the upstream package splits the source once per parse (directives), reads each word once and no longer reads the rest of a citation again (citations). The pull request text for the split is prepared and not yet sent.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-PREVIEW-001](../../strs/preview/StRS-MDOKFSTUDIO-PREVIEW-001.md): A reader reads a faithful rendering of any document
<!-- okf:links:end -->
