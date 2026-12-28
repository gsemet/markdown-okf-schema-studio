---
type: SwRS
id: SwRS-MDOKFSTUDIO-GFM-020
uuid: a0742963-49ad-432b-afe3-d1856622c2a4
title: A pipe table aligns its columns as the delimiter row says
description: When a pipe table has a delimiter row, Markdown OKF Studio SHALL
  align every cell of each column as that row says, and apply no alignment to a
  plain column.
project: markdown-okf-schema-studio
scope: gfm
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-GFM-003
depends_on: []
relates_to:
- SwRS-MDOKFSTUDIO-GFM-014
- SwRS-MDOKFSTUDIO-GFM-019
scenarios:
- id: S1
  title: Aligned column
- id: S2
  title: Unaligned columns
- id: S3
  title: A table inside a disallowed tag
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/render/mystTables.ts
tested_in_files:
- test/core/render/disallowedHtml.test.ts
- test/core/render/gfmSpecExamples.test.ts
- test/visual/scenarioAssertions.ts
default_owner_email: gaetan@xeberon.net
---

## A pipe table aligns its columns as the delimiter row says

### Normative behavior

When a pipe table has a delimiter row, Markdown OKF Studio SHALL align every cell of each column as that row says, and apply no alignment to a plain column.

### Scenario S1 (nominal): Aligned column

- GIVEN a pipe table with a '---:' column
- WHEN the preview is rendered
- THEN each cell of that column is right-aligned and the header row is a header

### Scenario S2 (boundary): Unaligned columns

- GIVEN a pipe table with plain '---' columns
- WHEN the preview is rendered
- THEN no alignment is applied

### Scenario S3 (boundary): A table inside a disallowed tag

- GIVEN a pipe table written inside a `textarea`, `xmp`, `plaintext` or `script` element, followed by an aligned pipe table
- WHEN the preview is rendered
- THEN the aligned table keeps its own alignments: the table inside the tag does not shift them

### Verification notes

- Method: test/core/render/mystFeatures.test.ts and test/core/render/mystPaletteRendering.test.ts (both scenarios: unit tests on the render pipeline output).
- Internal (tables): a pipe table with plain '---' columns gets its data-line and data-end-line from the syntax tree, with no second parse of the HTML, and a paragraph 'a --> b' next to it reaches the page as written; only aligned columns, list-tables and raw HTML tables are completed on the written HTML: test/core/render/mystTablesTree.test.ts.
- Method: test/core/render/gfmSpecExamples.test.ts (examples of the GFM spec 0.29-gfm tables section rendered and compared by structure: scenarios S1 and S2).
- Method: test/core/render/disallowedHtml.test.ts (scenario S3: the alignment of the tables that follow a table written inside one of the four tags).
- Criteria: Alignment appears on all cells of aligned columns only.

### Related requirements

- SwRS-MDOKFSTUDIO-GFM-019: renders a footnote reference and its footnote text
- SwRS-MDOKFSTUDIO-GFM-014: renders text between double tildes struck through

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-GFM-003](../../strs/gfm/StRS-MDOKFSTUDIO-GFM-003.md): A reader reads GitHub Flavored Markdown as on GitHub, safely
- Relates to:
  - [SwRS-MDOKFSTUDIO-GFM-014](SwRS-MDOKFSTUDIO-GFM-014.md): One or two matching tildes render as struck-through text
  - [SwRS-MDOKFSTUDIO-GFM-019](SwRS-MDOKFSTUDIO-GFM-019.md): A footnote renders as a reference and a footnote text
<!-- okf:links:end -->
