---
type: SwRS
id: SwRS-MDOKFSTUDIO-PREVIEW-076
uuid: c76b9840-85d7-49dd-865f-ba2e3188fbf6
title: A table tints its heading, its even rows and the hovered row
description: When the page shows a table other than the frontmatter properties
  table, Markdown OKF Studio SHALL tint its heading, its even body rows and the
  body row under the pointer with translucent colours of the theme.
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
  title: A table in the page
- id: S2
  title: The pointer on a row
- id: S3
  title: Tables that keep their own look
annotation_exemption: false
exemption_reason:
derived_by: []
supersedes:
- SwRS-MDOKFSTUDIO-GFM-004
implemented_in_files:
- src/core/preview/styles/tableStyles.markers.ts
tested_in_files:
- test/visual/capture_table_row_colours.py
- test/visual/tableRowColourScenarios.ts
default_owner_email: gaetan@xeberon.net
---

## A table tints its heading, its even rows and the hovered row

### Normative behavior

When the page shows a table other than the frontmatter properties table, Markdown OKF Studio SHALL tint its heading, its even body rows and the body row under the pointer with translucent colours of the theme.

### Scenario S1 (nominal): A table in the page

- GIVEN a page with a table of five body rows, in the Cream, White or Dark theme
- WHEN the pointer is away from the table
- THEN the heading cells have the focus border colour at 24%, the even body rows the editor foreground at 3%, the odd body rows no background, and the heading text keeps a contrast of at least 4.5 with the tinted heading on the page background

### Scenario S2 (nominal): The pointer on a row

- GIVEN the same table
- WHEN the pointer moves over an odd or an even body row
- THEN that row has the focus border colour at 12%, in place of its even tint

### Scenario S3 (boundary): Tables that keep their own look

| Input | Outcome |
| --- | --- |
| the frontmatter properties table, with the pointer on a row | its body rows and cells keep no background |
| a table that scrolls sideways | its overflow shading stays, and the translucent tints let it show through |
| edit mode, the pointer on a row | the row handles stay above the tint and still take the press |

### Verification notes

- Method: visual scenarios with a real pointer, `test/visual/capture_table_row_colours.py`.
- Method: the tints are translucent, so they stay below the table handles and let the overflow shading show through.
- Criteria: the computed colours equal the theme tokens at the stated percentages, within 0.01 per channel.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-PREVIEW-001](../../strs/preview/StRS-MDOKFSTUDIO-PREVIEW-001.md): A reader reads a faithful rendering of any document
- Supersedes:
  - [SwRS-MDOKFSTUDIO-GFM-004](../gfm/SwRS-MDOKFSTUDIO-GFM-004.md): A table tints its heading, its even rows and the hovered row
<!-- okf:links:end -->
