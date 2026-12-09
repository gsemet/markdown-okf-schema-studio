---
type: SwRS
id: SwRS-MDOKFSTUDIO-FMSCHEMA-090
uuid: 98c5c8e9-1476-4e47-8778-90ca952de5c8
title: The frontmatter properties table collapses under its header and keeps its
  state across the page loads of a panel
description: When a writer presses the toggle next to the Frontmatter properties
  title, the extension SHALL hide the table below the header, show it again on
  the next press, keep the state across content patches and edits of the open
  document, start every page loaded in the same panel in the state the panel
  last showed, and show the table expanded in a new preview.
project: markdown-okf-schema-studio
scope: frontmatter-schema
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-FMSCHEMA-001
scenarios:
- id: S1
  title: Collapse and expand
- id: S2
  title: The state holds while the document stays open
- id: S3
  title: Page load and newly opened document
- id: S4
  title: Keyboard and the Description column
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/frontmatter/propertiesTable.ts
- src/page/features/pageInput.ts
tested_in_files:
- test/core/frontmatter/propertiesTable.test.ts
- test/host/lifeReq.requirements.test.ts
- test/page/runtimeFrontmatterFields.test.ts
- test/page/runtimeLineMarkerPlacement.test.ts
- test/page/runtimeScroll.test.ts
- test/visual/frontmatterCollapseScenarios.ts
default_owner_email: gaetan@xeberon.net
---

## The frontmatter properties table collapses under its header and keeps its state across the page loads of a panel

### Normative behavior

When a writer presses the toggle next to the Frontmatter properties title, the extension SHALL hide the table below the header, show it again on the next press, keep the state across content patches and edits of the open document, start every page loaded in the same panel in the state the panel last showed, and show the table expanded in a new preview.

### Scenario S1 (nominal): Collapse and expand

- GIVEN a document with a frontmatter properties table shown
- WHEN the writer presses the toggle next to the title Frontmatter properties
- THEN the table is hidden while the title and the toggle stay, the toggle reports aria-expanded false and is labelled Expand frontmatter properties, and a second press shows the table again with aria-expanded true

### Scenario S2 (nominal): The state holds while the document stays open

- GIVEN the table collapsed
- WHEN the properties section is replaced by a content patch or an edit
- THEN the table stays collapsed and the toggle keeps reporting aria-expanded false

### Scenario S3 (boundary): Page load and newly opened document

| Input | Outcome |
| --- | --- |
| A page loads in a panel where the table was collapsed in the previous page | The table starts collapsed and aria-expanded is false (SwRS-MDOKFSTUDIO-FMSCHEMA-092); the state is kept in the panel's memory, never stored in the panel state or the workspace |
| A document is opened in a new preview | The table is shown (a new panel carries nothing) |
| The issue badge is pressed while the table is collapsed | The table is shown first, then the focus goes to the first row with an issue; the page reports the shown state |
| The line marker is requested on a property line while the table is collapsed | The table is expanded first and the row is marked (SwRS-MDOKFSTUDIO-LIFE-194), even when the table started collapsed from the carried state; the page reports the shown state |
| The line marker is requested on any other front matter line (a fence, a comment) | The table stays collapsed; a later placement of the marker never expands it |

### Scenario S4 (boundary): Keyboard and the Description column

| Input | Outcome |
| --- | --- |
| Enter or Space on the focused toggle | The toggle is a button, so it collapses or expands the table and opens no editor |
| The Description column collapsed or expanded | Independent of the table state; the table keeps its state |

### Verification notes

- Method: `test/core/frontmatter/propertiesTable.test.ts` (one toggle in the title, expanded by default, button markup with aria-expanded, aria-label and title).
- Method: `test/page/runtimeFrontmatterFields.test.ts` (click collapses and expands and reports `viewToggle: "frontmatter"`, a content patch keeps the state, a fresh page starts expanded, a page booted with a carried collapsed state starts collapsed).
- Method: visual scenarios `frontmatter-schema/v28` to `v31` in `test/visual/frontmatterCollapseScenarios.ts` (table hidden and shown, light and dark).
- Method: the toggle icon is a down-pointing triangle while expanded and a right-pointing triangle while collapsed, unlike the Description column toggle (checked in `test/core/frontmatter/propertiesTable.test.ts`).
- Criteria: html carries data-okf-frontmatter-collapsed true only after a press or when the page booted with the carried collapsed state; the table computed display is none while collapsed; the toggle aria-expanded is the inverse of the collapsed state.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-FMSCHEMA-001](../../strs/frontmatter-schema/StRS-MDOKFSTUDIO-FMSCHEMA-001.md): Frontmatter appears as a readable, configurable properties table
<!-- okf:links:end -->
