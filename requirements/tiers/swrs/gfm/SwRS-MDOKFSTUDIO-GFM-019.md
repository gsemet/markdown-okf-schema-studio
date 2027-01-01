---
type: SwRS
id: SwRS-MDOKFSTUDIO-GFM-019
uuid: b718834b-4ba2-4f35-ba19-839880b34885
title: A footnote renders as a reference and a footnote text
description: When prose holds a footnote reference with its definition, Markdown
  OKF Studio SHALL render the reference and the footnote text.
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
- SwRS-MDOKFSTUDIO-GFM-020
scenarios:
- id: S1
  title: Footnote renders
- id: S2
  title: Reference without definition
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/render/fastMystToHtml.ts
- src/core/render/mystEngine.ts
tested_in_files:
- test/core/render/mystFeatures.test.ts
- test/core/render/mystPaletteRendering.test.ts
- test/core/render/nestedTargets.test.ts
- test/visual/scenarioAssertions.ts
default_owner_email: gaetan@xeberon.net
---

## A footnote renders as a reference and a footnote text

### Normative behavior

When prose holds a footnote reference with its definition, Markdown OKF Studio SHALL render the reference and the footnote text.

### Scenario S1 (nominal): Footnote renders

- GIVEN a paragraph with [^1] and a definition [^1]: Text
- WHEN the preview is rendered
- THEN a reference and the footnote text are present

### Scenario S2 (boundary): Reference without definition

- GIVEN a [^2] reference with no definition
- WHEN the preview is rendered
- THEN no footnote text is invented and rendering succeeds

### Verification notes

- Method: test/core/render/mystFeatures.test.ts ("a footnote reference with no definition invents no footnote text and the render succeeds": unit test on the render pipeline output).
- Method: test/core/render/mystPaletteRendering.test.ts (a footnote inserted by the edition palette renders a reference and a definition: unit test on the render pipeline output).
- Method: test/core/render/nestedTargets.test.ts (a label in a footnote never hides the footnote).
- Details: a `(label)=` line inside a footnote never hides the footnote or its text, whatever follows it.
- Criteria: Footnote reference and definition elements are present for defined notes and none is invented for an undefined reference.

### Related requirements

- SwRS-MDOKFSTUDIO-GFM-020: aligns the columns of a pipe table
- SwRS-MDOKFSTUDIO-GFM-014: renders text between double tildes struck through

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-GFM-003](../../strs/gfm/StRS-MDOKFSTUDIO-GFM-003.md): A reader reads GitHub Flavored Markdown as on GitHub, safely
- Relates to:
  - [SwRS-MDOKFSTUDIO-GFM-014](SwRS-MDOKFSTUDIO-GFM-014.md): One or two matching tildes render as struck-through text
  - [SwRS-MDOKFSTUDIO-GFM-020](SwRS-MDOKFSTUDIO-GFM-020.md): A pipe table aligns its columns as the delimiter row says
<!-- okf:links:end -->
