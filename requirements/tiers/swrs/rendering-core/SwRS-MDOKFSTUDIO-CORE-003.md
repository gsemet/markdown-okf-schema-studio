---
type: SwRS
id: SwRS-MDOKFSTUDIO-CORE-003
uuid: 0cedfdb5-fd8e-4ff9-a6c2-fbcd688d2a55
title: Every rendered block maps to its absolute source lines
description: When a document is rendered, the extension SHALL give every
  paragraph, heading, block quote, list, list item, code block, table, math
  block, thematic break and definition list a one-based source line, with an end
  line for a multi-line block, counted in the whole file after a leading
  frontmatter block is left out of the body.
project: markdown-okf-schema-studio
scope: rendering-core
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-CORE-001
depends_on: []
scenarios:
- id: S1
  title: Map each block to its source line
- id: S2
  title: Map a multi-line block to its end line
- id: S3
  title: Map a one-line block and a directive child
- id: S4
  title: Hide leading frontmatter from the body
- id: S5
  title: Only the leading block is frontmatter
- id: S6
  title: Keep body lines absolute after frontmatter
- id: S7
  title: Map image-only blocks
- id: S8
  title: Drop a raw image without source
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/render/fastMystToHtml.ts
- src/core/render/mystBlockTransforms.ts
- src/core/render/mystNode.ts
- src/core/render/mystNormalize.ts
- src/core/render/mystRenderer.ts
tested_in_files:
- test/core/render/alertSourceLines.test.ts
- test/core/render/fastMystToHtml.test.ts
- test/core/render/mystFeatures.test.ts
- test/core/render/renderReq.coreRows.requirements.test.ts
default_owner_email: gaetan@xeberon.net
supersedes:
- SwRS-MDOKFSTUDIO-CORE-004
- SwRS-MDOKFSTUDIO-CORE-005
- SwRS-MDOKFSTUDIO-CORE-006
- SwRS-MDOKFSTUDIO-CORE-007
---

## Every rendered block maps to its absolute source lines

### Normative behavior

When a document is rendered, the extension SHALL give every paragraph, heading, block quote, list, list item, code block, table, math block, thematic break and definition list a one-based source line, with an end line for a multi-line block, counted in the whole file after a leading frontmatter block is left out of the body.

### Scenario S1 (nominal): Map each block to its source line

- GIVEN a document whose third line starts a paragraph
- WHEN it is rendered
- THEN that paragraph element carries source line 3

### Scenario S2 (nominal): Map a multi-line block to its end line

- GIVEN a code fence on lines 5 to 9
- WHEN it is rendered
- THEN the block carries start line 5 and end line 9

### Scenario S3 (boundary): Map a one-line block and a directive child

| Input | Outcome |
| --- | --- |
| a one-line paragraph | the block carries its start line and no larger end line |
| a directive whose children have no position of their own | each child carries the line of the directive |

### Scenario S4 (nominal): Hide leading frontmatter from the body

- GIVEN a document that starts with a YAML frontmatter block
- WHEN it is rendered
- THEN the body holds no code block for the frontmatter

### Scenario S5 (boundary): Only the leading block is frontmatter

- GIVEN a document with a thematic break `---` later in the text
- WHEN it is rendered
- THEN only the leading block is treated as frontmatter and the later `---` line is unchanged

### Scenario S6 (boundary): Keep body lines absolute after frontmatter

| Input | Outcome |
| --- | --- |
| a frontmatter block of four lines then a paragraph (LF) | the paragraph carries source line 5 |
| the same document saved with CRLF line breaks | the paragraph still carries source line 5 |
| the same document with CR line breaks | the body source lines equal the absolute file line |

### Scenario S7 (nominal): Map image-only blocks

- GIVEN a paragraph holding only an image, an `{image}` directive or a lone raw `<img>` element
- WHEN it is rendered
- THEN the image block is mapped with its source lines, so an insert point can follow it

### Scenario S8 (refusal): Drop a raw image without source

- GIVEN a raw `<img>` without a `src` attribute
- WHEN it is rendered
- THEN the element is dropped

### Verification notes

- Method: Unit test "block elements carry the source line the editor scrolls against" in test/core/render/mystFeatures.test.ts (nominal source line, boundary directive child)
- Method: Unit test "multiline blocks retain their full mapped source range" in test/core/render/mystFeatures.test.ts (nominal end line, boundary one-line block)
- Method: Unit test "block source ranges stay absolute when leading frontmatter is stripped" in test/core/render/mystFeatures.test.ts (nominal hide frontmatter, boundary leading block only, boundary absolute lines for the LF row, with a frontmatter of three lines)
- Method: Unit test "body source lines stay absolute after a four-line frontmatter with LF, CRLF and CR breaks" in test/core/render/renderReq.coreRows.requirements.test.ts (boundary absolute lines: the LF, CRLF and CR rows)
- Method: Unit test "a lone raw <img> block is a mapped block with a source line" in test/core/render/mystFeatures.test.ts (nominal image-only blocks, refusal raw image without source)
- Method: Unit tests in test/core/render/alertSourceLines.test.ts (nominal source and end lines of the blocks of a document with GitHub alerts, which are rewritten into longer admonitions before parsing, with and without frontmatter)
- Criteria: Every mapped block element carries a one-based source line attribute; multi-line blocks expose their full source range and single-line blocks do not exceed it. No frontmatter code block appears in the body and later `---` lines are unchanged. Body source lines equal the absolute file line for every line-break style. Image-only blocks carry source lines; a raw `<img>` without `src` is not rendered.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-CORE-001](../../strs/rendering-core/StRS-MDOKFSTUDIO-CORE-001.md): A reader reads a faithful rendering of any document
- Supersedes:
  - [SwRS-MDOKFSTUDIO-CORE-004](SwRS-MDOKFSTUDIO-CORE-004.md): Map a multi-line block to its end line
  - [SwRS-MDOKFSTUDIO-CORE-005](SwRS-MDOKFSTUDIO-CORE-005.md): Hide leading frontmatter from the body
  - [SwRS-MDOKFSTUDIO-CORE-006](SwRS-MDOKFSTUDIO-CORE-006.md): Keep body lines absolute after frontmatter
  - [SwRS-MDOKFSTUDIO-CORE-007](SwRS-MDOKFSTUDIO-CORE-007.md): Map image-only blocks
<!-- okf:links:end -->
