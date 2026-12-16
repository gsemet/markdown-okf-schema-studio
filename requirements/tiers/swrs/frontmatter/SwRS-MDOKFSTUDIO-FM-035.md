---
type: SwRS
id: SwRS-MDOKFSTUDIO-FM-035
uuid: 1b631668-88d2-4fdc-bdf6-b645a8dc89d0
title: A writer sees the missing required fields named under the table
description: "When the frontmatter lacks a field its schema requires, Markdown OKF
  Studio SHALL show a red line under the table that names the missing required fields."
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
- SwRS-MDOKFSTUDIO-FM-010
scenarios:
- id: S1
  title: Missing required fields summary
- id: S2
  title: No required field missing
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/frontmatter/okfFrontmatter.ts
- src/core/frontmatter/propertiesTable.ts
tested_in_files:
- test/core/frontmatter/okfFrontmatter.test.ts
- test/visual/scenarioDefinitions2.ts
default_owner_email: gaetan@xeberon.net
---

## A writer sees the missing required fields named under the table

### Normative behavior

When the frontmatter lacks a field its schema requires, Markdown OKF Studio SHALL show a red line under the table that names the missing required fields.

### Scenario S1 (nominal): Missing required fields summary

- GIVEN a schema requiring title and owner and a document with neither
- WHEN the preview is rendered
- THEN a line under the table reads "Missing required fields: title, owner" and has role alert

### Scenario S2 (boundary): No required field missing

- GIVEN a document with both fields
- WHEN the preview is rendered
- THEN no "Missing required fields" line is shown

### Verification notes

- Method: test/core/frontmatter/propertiesTable.test.ts (missing required fields summary).
- Method: test/core/frontmatter/okfFrontmatter.test.ts (missing required fields summary, analysis part).
- Method: test/visual/scenarioDefinitions2.ts, visual scenario (missing required fields summary).
- Criteria: The line has the alert role; the missing names follow the order in which the effective schema collected its required lists.

### Related requirements

- SwRS-MDOKFSTUDIO-FM-010: the badge that counts the issues of the table.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-FM-003](../../strs/frontmatter/StRS-MDOKFSTUDIO-FM-003.md): A writer sees fields follow the schema and problems on their field
  - [StRS-MDOKFSTUDIO-FM-004](../../strs/frontmatter/StRS-MDOKFSTUDIO-FM-004.md): A writer sees link fields resolve, show their status and be followed
- Relates to:
  - [SwRS-MDOKFSTUDIO-FM-010](SwRS-MDOKFSTUDIO-FM-010.md): A reader sees a badge counting issues that jumps to the first one
<!-- okf:links:end -->
