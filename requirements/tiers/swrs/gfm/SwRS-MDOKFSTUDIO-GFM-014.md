---
type: SwRS
id: SwRS-MDOKFSTUDIO-GFM-014
uuid: fae00a2f-255b-46fc-b3da-95c9708eb762
title: Double tilde pairs render as struck-through text
description: When prose, a list item or a table cell holds text between double
  tildes, Markdown OKF Studio SHALL render it struck through, and leave a single
  tilde pair and tildes in code as literal text.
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
- SwRS-MDOKFSTUDIO-GFM-019
- SwRS-MDOKFSTUDIO-GFM-020
scenarios:
- id: S1
  title: Struck text in prose and tables
- id: S2
  title: Single tildes and code
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/render/mystEngine.ts
- src/core/render/mystTables.ts
tested_in_files:
- test/core/render/gfmSpecExamples.test.ts
- test/core/render/mystFeatures.test.ts
default_owner_email: gaetan@xeberon.net
supersedes: []
---

## Double tilde pairs render as struck-through text

### Normative behavior

When prose, a list item or a table cell holds text between double tildes, Markdown OKF Studio SHALL render it struck through, and leave a single tilde pair and tildes in code as literal text.

### Scenario S1 (nominal): Struck text in prose and tables

- GIVEN ~~old~~ in a paragraph, a list item and a table cell
- WHEN the preview is rendered
- THEN each is rendered struck through

### Scenario S2 (boundary): Single tildes and code

- GIVEN '~x~' in prose and '~~x~~' in inline code
- WHEN the preview is rendered
- THEN both stay literal text

### Verification notes

- Method: test/core/render/mystFeatures.test.ts (both scenarios: unit tests on the render pipeline output).
- Method: test/core/render/gfmSpecExamples.test.ts (examples of the GFM spec 0.29-gfm strikethrough section rendered and compared by structure: scenarios S1 and S2; the known deviations are listed in test/core/render/gfm-spec-examples/deviations.json).
- Criteria: Strikethrough elements exist only for double-tilde prose pairs.

### Related requirements

- SwRS-MDOKFSTUDIO-GFM-019: renders a footnote reference and its footnote text
- SwRS-MDOKFSTUDIO-GFM-020: aligns the columns of a pipe table

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-GFM-003](../../strs/gfm/StRS-MDOKFSTUDIO-GFM-003.md): A reader reads GitHub Flavored Markdown as on GitHub, safely
- Relates to:
  - [SwRS-MDOKFSTUDIO-GFM-019](SwRS-MDOKFSTUDIO-GFM-019.md): A footnote renders as a reference and a footnote text
  - [SwRS-MDOKFSTUDIO-GFM-020](SwRS-MDOKFSTUDIO-GFM-020.md): A pipe table aligns its columns as the delimiter row says
<!-- okf:links:end -->
