---
type: SwRS
id: SwRS-MDOKFSTUDIO-PREVIEW-004
uuid: ae60e227-e117-4230-8302-2d63c436cacc
title: Wikilinks render as links where they are text
description: "When a document holds a wikilink in plain text, Markdown OKF Studio
  SHALL render a link, to a note or to a heading of the same page, and leave the wikilink
  syntax unconverted where it is not text: in code, an existing link, an image, math,
  raw HTML or an embed."
project: markdown-okf-schema-studio
scope: preview
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-PREVIEW-001
depends_on: []
scenarios:
- id: S1
  title: Render wikilinks as links
- id: S2
  title: A label is the link text
- id: S3
  title: Leave wikilink syntax untouched where it is not text
- id: S4
  title: A long line that closes no wikilink
- id: S5
  title: A document with wikilinks renders without an error
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/render/mystInlineTransforms.ts
tested_in_files:
- test/core/render/mystFeatures.test.ts
- test/core/render/renderReq.coreRows.requirements.test.ts
- test/core/render/scanEquivalence.test.ts
- test/core/render/wikiCitationCost.test.ts
default_owner_email: gaetan@xeberon.net
supersedes: []
---

## Wikilinks render as links where they are text

### Normative behavior

When a document holds a wikilink in plain text, Markdown OKF Studio SHALL render a link, to a note
or to a heading of the same page, and leave the wikilink syntax unconverted where it is not text: in
code, an existing link, an image, math, raw HTML or an embed.

### Scenario S1 (nominal): Render wikilinks as links

- GIVEN a paragraph with `[[Note]]` and `[[#Section]]`
- WHEN it is rendered
- THEN the first is a link with a `wiki:` URL and the second an in-page `#section` anchor

### Scenario S2 (boundary): A label is the link text

- GIVEN a wikilink with a `|Label`, as in `[[Folder/Note#Heading|Label]]`
- WHEN it is rendered
- THEN the link text is the label

### Scenario S3 (refusal): Leave wikilink syntax untouched where it is not text

| Input | Outcome |
| --- | --- |
| `[[Note]]` inside inline code | the text stays literal code |
| `[[Note]]` inside an existing link, an image, math, an HTML block or an HTML tag itself | it is not converted to a wikilink |
| `[[Note]]` as the text between two inline HTML tags, as in `<span>[[Note]]</span>` | it is converted like any text ("raw HTML" is the block or the tag, not the text it wraps) |
| an `![[Note]]` embed | it is not converted to a link |

### Scenario S4 (boundary): A long line that closes no wikilink

- GIVEN a very long line of `[` that closes no wikilink
- WHEN it is rendered
- THEN the work to find the wikilinks grows in proportion to the line
- AND the text stays as written

### Scenario S5 (boundary): A document with wikilinks renders without an error

- GIVEN a document that holds a wikilink in plain text
- WHEN it is rendered
- THEN the render ends without an error and the wikilink is a link

### Verification notes

- Method: Unit test "wikilinks render as lazy note targets without changing code or existing links" in test/core/render/mystFeatures.test.ts (nominal, boundary label, refusal inline code and embed)
- Method: Unit test "wikilink syntax inside a link, an image, math, raw HTML or an embed is not converted" in test/core/render/renderReq.coreRows.requirements.test.ts (refusal: existing link, image, math, an HTML block and an embed; the text between two inline HTML tags is converted)
- Method: Unit test in test/core/render/wikiCitationCost.test.ts counts, without a clock, the characters that the search for wikilinks reads for each character of a line of `[`, at two sizes, and that count stays the same when the line doubles; a comparison test in test/core/render/scanEquivalence.test.ts gives the wikilinks of the former search on generated texts (S4).
- Method: Unit tests "wikilink document B renders without an error" and "wikilink document B2 renders without an error" in test/core/render/mystFeatures.test.ts (S5).
- Criteria: Each wikilink form yields the expected link target and text. Wikilinks are converted only in plain text.
- Forms: [[Note]], [[Folder/Note#Heading|Label]] and [[#Section]]; a note target is a wiki: URL and a heading-only target is an in-page slug anchor; an embed is written ![[...]].

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-PREVIEW-001](../../strs/preview/StRS-MDOKFSTUDIO-PREVIEW-001.md): A reader reads a faithful rendering of any document
<!-- okf:links:end -->
