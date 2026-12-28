---
type: SwRS
id: SwRS-MDOKFSTUDIO-EDIT-059
uuid: 513f8612-01c8-4456-92bf-33ffcfec6c2d
title: A copied selection leaves out interface chrome and old-side cards
description: When a reader copies a native selection, Markdown OKF Studio SHALL
  leave out of the Markdown and of the HTML it puts on the clipboard the text of
  interface chrome and of an old-side card.
project: markdown-okf-schema-studio
scope: editing
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-EDIT-010
scenarios:
- id: S1
  title: Chrome is not copied
- id: S2
  title: The old side of a card gives no Markdown
- id: S3
  title: A selection wholly inside chrome gives no HTML
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/mapping/rawCopyTree.ts
- src/page/features/rawCopy.ts
tested_in_files:
- test/core/mapping/rawCopy.test.ts
- test/core/mapping/rawCopyTreeCost.test.ts
- test/core/mapping/rawCopyTreeEquality.test.ts
- test/page/localPathsInChromium.test.ts
- test/page/rawCopyChromeInChromium.test.ts
- test/page/runtimeRawCopy.test.ts
- test/visual/capture_raw_copy.py
default_owner_email: gaetan@xeberon.net
---

## A copied selection leaves out interface chrome and old-side cards

### Normative behavior

When a reader copies a native selection, Markdown OKF Studio SHALL leave out of the Markdown and
of the HTML it puts on the clipboard the text of interface chrome and of an old-side card.

### Scenario S1 (nominal): Chrome is not copied

- GIVEN a selection spanning line numbers, the copy button of a code block, the side-by-side cards or hidden math
- WHEN the copy is taken
- THEN none of that chrome appears in the text/plain or in the text/html

### Scenario S2 (boundary): The old side of a card gives no Markdown

- GIVEN a selection with an edge in the old side of a side-by-side card
- WHEN the copy is taken
- THEN text/plain holds the shown text, not Markdown, and text/html nothing of the old side

### Scenario S3 (boundary): A selection wholly inside chrome gives no HTML

- GIVEN a selection that starts and ends inside one element of interface chrome
- WHEN the copy is taken
- THEN text/plain holds the shown text, not Markdown, and no text/html is put on the clipboard

### Verification notes

- Method: unit tests of the core and the page: test/core/mapping/rawCopy.test.ts (interface chrome inside a block is not part of the text an edge is placed in); test/page/runtimeRawCopy.test.ts (a selection in the old side of a card, or wholly inside chrome, holds the shown text and gives no HTML); test/page/localPathsInChromium.test.ts (S3, in Chromium on the built page).
- Detail: the interface chrome is comment chips and threads, buttons, handles, toggles, line numbers, toolbars and the find bar.
- Criteria: the chrome is not in either format

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-EDIT-010](../../strs/editing/StRS-MDOKFSTUDIO-EDIT-010.md): A reader copies a selection as the exact Markdown under it
<!-- okf:links:end -->
