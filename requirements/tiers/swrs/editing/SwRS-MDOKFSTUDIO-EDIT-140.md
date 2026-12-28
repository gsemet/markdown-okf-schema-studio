---
type: SwRS
id: SwRS-MDOKFSTUDIO-EDIT-140
uuid: 3c3a2040-29a9-4601-a09c-71abc04c632c
title: Edit handles are gone, unreachable and left out of the export with edit
  mode off
description: While edit mode is off, the page SHALL show no row or column handle
  of a table, no handle of a list item and no insert point, reach none by Tab
  and leave them and their marks out of the exported HTML and the raw copy.
project: markdown-okf-schema-studio
scope: editing
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-EDIT-007
scenarios:
- id: S1
  title: Edit mode off leaves no handle to see, reach or export
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/export/exportContent.ts
tested_in_files:
- test/page/editHandlesNearViewportInChromium.test.ts
default_owner_email: gaetan@xeberon.net
---

## Edit handles are gone, unreachable and left out of the export with edit mode off

### Normative behavior

While edit mode is off, the page SHALL show no row or column handle of a table, no handle of a list item and no insert point, reach none by Tab and leave them and their marks out of the exported HTML and the raw copy.

The page drops the handles it built when edit mode goes off, and builds those near the view again when it comes on; it does not keep them hidden by CSS (a recorded deviation from the first design of CR 619, which kept them hidden: dropping them leaves the page with nothing to hide, to reach or to export).

### Scenario S1 (nominal): Edit mode off leaves no handle to see, reach or export

- GIVEN edit mode was on and the handles of every block were built
- WHEN the writer turns edit mode off
- THEN no insert point, row or column handle or list item handle is visible, none is reached by Tab, and the exported HTML holds none of them nor their marks

### Verification notes

- Method: test/page/editHandlesNearViewportInChromium.test.ts, in Chromium, with the export of the page built by `buildHtmlExport`.
- Criteria: handles of each kind were built before the mode goes off; then none passes `checkVisibility()`, the Tab list holds none, and the export holds no insert point nor `data-okf-row-handle`, `data-okf-col-handle`, `data-okf-row-shift`, `data-okf-list-handle`, `data-okf-list-item-handle` or `data-okf-list-shift` mark.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-EDIT-007](../../strs/editing/StRS-MDOKFSTUDIO-EDIT-007.md): A writer reorders blocks with arrows, keys and selections
<!-- okf:links:end -->
