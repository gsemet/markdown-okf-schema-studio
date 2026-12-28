---
type: SwRS
id: SwRS-MDOKFSTUDIO-FM-010
uuid: fe2a1096-0c48-4140-95d7-f0464073fac5
title: A reader sees a badge counting issues that jumps to the first one
description: "When the frontmatter has errors or warnings, Markdown OKF Studio SHALL
  show in the table title a badge button with the count of errors then the count of
  warnings, which scrolls to the first row with an issue when pressed."
project: markdown-okf-schema-studio
scope: frontmatter
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-FM-003
- StRS-MDOKFSTUDIO-FM-004
relates_to:
- SwRS-MDOKFSTUDIO-FM-035
scenarios:
- id: S1
  title: Errors and warnings
- id: S2
  title: Counts of the badge
- id: S3
  title: Jump to the issue
- id: S4
  title: Info rows only
- id: S7
  title: Link problems count in the badge
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/frontmatter/okfFrontmatter.ts
- src/core/frontmatter/propertiesTable.ts
- src/page/features/pageInput.ts
tested_in_files:
- test/core/frontmatter/diagReq.frontmatter.requirements.test.ts
- test/core/frontmatter/propertiesTable.test.ts
- test/integration/previewEditingSchemaSteps.ts
- test/page/runtimeFrontmatterTooltips.test.ts
default_owner_email: gaetan@xeberon.net
supersedes: []
---

## A reader sees a badge counting issues that jumps to the first one

### Normative behavior

When the frontmatter has errors or warnings, Markdown OKF Studio SHALL show in the table title a badge button with the count of errors then the count of warnings, which scrolls to the first row with an issue when pressed.

### Scenario S1 (nominal): Errors and warnings

- GIVEN a document with 1 error and 2 warnings
- WHEN the preview is rendered
- THEN the badge, a button labelled "Go to the first frontmatter issue", reads ✖ 1 ⚠ 2

### Scenario S2 (boundary): Counts of the badge

| Input | Outcome |
| --- | --- |
| a document without any issue | no badge is shown |
| a document with only the no-schema info row | the badge reads ℹ 1 |
| a document with an error and an info row | the badge reads only the error count |

### Scenario S3 (nominal): Jump to the issue

- GIVEN a long table whose third row has an error
- WHEN the writer presses the badge
- THEN the row is scrolled to the centre, its value cell has focus and the highlight attribute is removed after 1.5 s

### Scenario S4 (refusal): Info rows only

- GIVEN a table whose only issue is the info row (no field row carries it)
- WHEN the writer presses the badge
- THEN nothing scrolls and nothing is highlighted

### Scenario S7 (nominal): Link problems count in the badge

| Input | Outcome |
| --- | --- |
| a link value nope.md that is not found | the field row carries the issue and the badge counts one error |
| a bundle-relative link without a bundle root | the badge counts one warning |

### Verification notes

- Method: test/core/frontmatter/propertiesTable.test.ts (errors and warnings, counts of the badge, link problems count in the badge).
- Method: test/core/frontmatter/diagReq.frontmatter.requirements.test.ts (counts of the badge: infos only, error and info).
- Method: test/page/runtimeFrontmatterTooltips.test.ts (jump to the issue, info rows only).
- Method: test/integration/realInput/frontmatterFields.ts, scenarioReadableLinkDiagnostics (link problems count in the badge, which jumps to the first problem row).
- Criteria: The info count is shown only when errors and warnings are both zero. The first row carrying an error, warning or info class is chosen, in table order; its value cell is focused when the row has an editable value cell, otherwise its name cell. Link issues carry the origin link, which the field editor ignores when saving, so a link problem does not block the saving of other fields.

### Known issues

- Known issue: when only info rows carry issues the badge does nothing.

### Related requirements

- SwRS-MDOKFSTUDIO-FM-035: the red line under the table that names the missing required fields.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-FM-003](../../strs/frontmatter/StRS-MDOKFSTUDIO-FM-003.md): A writer sees fields follow the schema and problems on their field
  - [StRS-MDOKFSTUDIO-FM-004](../../strs/frontmatter/StRS-MDOKFSTUDIO-FM-004.md): A writer sees link fields resolve, show their status and be followed
- Relates to:
  - [SwRS-MDOKFSTUDIO-FM-035](SwRS-MDOKFSTUDIO-FM-035.md): A writer sees the missing required fields named under the table
<!-- okf:links:end -->
