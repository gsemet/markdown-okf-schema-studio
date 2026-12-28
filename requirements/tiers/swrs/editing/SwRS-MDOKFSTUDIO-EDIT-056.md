---
type: SwRS
id: SwRS-MDOKFSTUDIO-EDIT-056
uuid: 80fce61e-a234-41d8-a649-8b9f6911b01c
title: A copied selection is the source cut verbatim between its two edges
description: When a reader copies a native selection, Markdown OKF Studio SHALL
  put on the clipboard the source verbatim from the character under the start
  edge to the character under the end edge, adding nothing at either edge while
  the setting that balances the edges is off.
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
  title: The cut runs from edge to edge
- id: S2
  title: An edge that cannot be aligned
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/mapping/rawCopy.ts
- src/core/mapping/rawCopyAlignment.ts
- src/core/mapping/rawCopyEdges.ts
tested_in_files:
- test/core/mapping/rawCopy.test.ts
- test/core/mapping/rawCopyBalanceBlocks.test.ts
- test/core/mapping/rawCopyBalanceInline.test.ts
- test/integration/realInput/rawCopy.ts
- test/visual/capture_raw_copy.py
- test/visual/rawCopyScenarios.ts
default_owner_email: gaetan@xeberon.net
---

## A copied selection is the source cut verbatim between its two edges

### Normative behavior

When a reader copies a native selection, Markdown OKF Studio SHALL put on the clipboard the source
verbatim from the character under the start edge to the character under the end edge, adding nothing
at either edge while the setting that balances the edges is off.

### Scenario S1 (nominal): The cut runs from edge to edge

- GIVEN a selection from a character of one block to a character of another
- WHEN the copy is taken
- THEN the clipboard text/plain is the source verbatim from the character under the start to the character under the end

### Scenario S2 (boundary): An edge that cannot be aligned

- GIVEN an edge that cannot be aligned with the source text
- WHEN the copy is taken
- THEN the edge snaps to its whole element (SwRS-MDOKFSTUDIO-EDIT-069)

### Verification notes

- Method: unit tests of the core on rendered pages
- Criteria: the cut equals the source slice, byte for byte, line breaks included
- Detail: the characters of a code block map exactly; an edge in the opening line of a container maps to the start or end of that line; a block under a tab item is read through the nearest mapped element; the current side of a card is read through the block it copies. The setting is markdownOkfSchemaStudio.preview.rawCopy.balanceEdges; when it is on, see SwRS-MDOKFSTUDIO-EDIT-061.
- The two known limits were checked with probes on rendered pages, with the setting off and on; no test covers them (see Known issues).

### Known issues

- Known issue: words under a heading that opens an item of a tight list (`- ## Title` then `  plain words`, a numbered item or a setext heading too), at top level, nested or in a quote but not in a note or an alert, are not aligned, with the balancing setting off or on: a selection that starts and ends in them copies the heading with its list marker (`- ## Title`), one from text before the item copies the whole item, and one that goes on into the next item starts at the heading.
- Known issue: in a definition list where display math (`$$`) follows the first paragraph of a definition with no blank line, a selection in that definition list, in another of its definitions too, can copy the whole definition list, every term included, with the setting off or on.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-EDIT-010](../../strs/editing/StRS-MDOKFSTUDIO-EDIT-010.md): A reader copies a selection as the exact Markdown under it
<!-- okf:links:end -->
