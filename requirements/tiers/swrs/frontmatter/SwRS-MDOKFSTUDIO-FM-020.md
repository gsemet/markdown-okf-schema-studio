---
type: SwRS
id: SwRS-MDOKFSTUDIO-FM-020
uuid: 0e330ac5-633d-4d79-a084-3bfcec9a7f51
title: A reader opens the exported properties table with a click
description: "When the exported page has frontmatter properties, Markdown OKF Studio
  SHALL write the properties table as a section closed at first that opens on a click
  and shows the Description column when the schema was found."
project: markdown-okf-schema-studio
scope: frontmatter
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-PREVIEW-018
relates_to:
- StRS-MDOKFSTUDIO-FM-001
scenarios:
- id: S1
  title: A closed properties details
- id: S2
  title: No schema
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/export/exportContent.ts
tested_in_files:
- test/core/export/htmlExport.test.ts
- test/visual/capture_export_html.py
- test/visual/exportHtmlScenarios.ts
default_owner_email: gaetan@xeberon.net
---

## A reader opens the exported properties table with a click

### Normative behavior

When the exported page has frontmatter properties, Markdown OKF Studio SHALL write the properties table as a section closed at first that opens on a click and shows the Description column when the schema was found.

### Scenario S1 (nominal): A closed properties details

- GIVEN a page whose frontmatter has `type: swrs` and the schema is found
- WHEN the exported file is opened with JavaScript off
- THEN the properties are a `details` element that is closed, a click on its summary opens it, and the table shows a Description column

### Scenario S2 (boundary): No schema

| Input | Outcome |
| --- | --- |
| The schema was not found | The table has no Description column |
| The properties table setting is off | The file has no properties element |

### Verification notes

- Method: test/core/export/htmlExport.test.ts (the details and its summary), test/visual/capture_export_html.py (the click opens the table and shows the Description column, scenarios toolbar-navigation/v41 and v42).
- Criteria: `details[data-okf-properties]` is not open on load and is open after one click on its summary.
- Detail: the section is a `details` element.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-PREVIEW-018](../../strs/preview/StRS-MDOKFSTUDIO-PREVIEW-018.md): A writer shares one page as a self-contained HTML file
- Relates to:
  - [StRS-MDOKFSTUDIO-FM-001](../../strs/frontmatter/StRS-MDOKFSTUDIO-FM-001.md): A writer reads document metadata as a table above the text
<!-- okf:links:end -->
