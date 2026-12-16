---
type: SwRS
id: SwRS-MDOKFSTUDIO-PREVIEW-073
uuid: edb5d096-fde9-4338-8954-49fb74000fa8
title: A content table cell keeps a minimum width of a few letters
description: Markdown OKF Studio SHALL give every cell of a content table a
  minimum width of a few letters, so that columns never wrap words letter by
  letter and a table that no longer fits scrolls.
project: markdown-okf-schema-studio
scope: preview
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-PREVIEW-004
relates_to:
- SwRS-MDOKFSTUDIO-PREVIEW-023
scenarios:
- id: S1
  title: Table with many columns
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/preview/styles/tableStyles.ts
tested_in_files:
- test/core/preview/previewStyles.test.ts
- test/visual/scenarioAssertions.ts
- test/visual/scenarioDefinitions1.ts
default_owner_email: gaetan@xeberon.net
---

## A content table cell keeps a minimum width of a few letters

### Normative behavior

Markdown OKF Studio SHALL give every cell of a content table a minimum width of a few letters, so that columns never wrap words letter by letter and a table that no longer fits scrolls.

### Scenario S1 (nominal): Table with many columns
- GIVEN a seven-column table whose header words "document" and "parse" would otherwise be squeezed to one or two letters per line, in Margin mode
- WHEN it is shown
- THEN every cell has a computed minimum width of at least a few letters, the words stay whole, and the table scrolls sideways when the columns no longer fit

### Verification notes

- The minimum width is 5em, the width of about five letters of the body text.
- The minimum width applies to every cell of a content table, not the frontmatter properties table, and a table that no longer fits uses the wide-table behaviour of the requirement it was split from.
- Method: test/core/preview unit tests of the table styles and the visual checks of tables.
- Criteria: every cell has a computed minimum width of at least 5em and the words stay whole.

### Related requirements

- SwRS-MDOKFSTUDIO-PREVIEW-023: the minimum cell width that makes a table scroll, which stays in the requirement it was split from.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-PREVIEW-004](../../strs/preview/StRS-MDOKFSTUDIO-PREVIEW-004.md): A reader never scrolls the preview page sideways
- Relates to:
  - [SwRS-MDOKFSTUDIO-PREVIEW-023](SwRS-MDOKFSTUDIO-PREVIEW-023.md): A wide table scrolls inside its own box with shaded edges
<!-- okf:links:end -->
