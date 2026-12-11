---
type: SwRS
id: SwRS-MDOKFSTUDIO-BLOCK-273
uuid: 80fce61e-a234-41d8-a649-8b9f6911b01c
title: Each edge of a copied selection maps to a character of the source and the
  cut is verbatim
description: When the page copies a native selection, it SHALL cut the source
  verbatim from the character under the start edge to the character under the
  end edge, mapping a code block's characters exactly, an edge in a container's
  opening line to that line's start or end, a block under a tab item through the
  nearest mapped element and a card's current side through the block it copies,
  and adding nothing at either edge while preview.rawCopy.balanceEdges is off;
  on, see SwRS-MDOKFSTUDIO-BLOCK-278.
project: markdown-okf-schema-studio
scope: block-editing
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-BLOCK-027
scenarios:
- id: S1
  title: nominal
- id: S2
  title: boundary
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/mapping/rawCopy.ts
- src/core/mapping/rawCopyAlignment.ts
- src/core/mapping/rawCopyEdges.ts
tested_in_files:
- test/core/mapping/rawCopy.test.ts
- test/integration/realInput/rawCopy.ts
- test/visual/capture_raw_copy.py
- test/visual/rawCopyScenarios.ts
default_owner_email: gaetan@xeberon.net
---

## Each edge of a copied selection maps to a character of the source and the cut is verbatim

### Normative behavior

When the page copies a native selection, it SHALL cut the source verbatim from the character under the start edge to the character under the end edge, mapping a code block's characters exactly, an edge in a container's opening line to that line's start or end, a block under a tab item through the nearest mapped element and a card's current side through the block it copies, and adding nothing at either edge while preview.rawCopy.balanceEdges is off; on, see SwRS-MDOKFSTUDIO-BLOCK-278.

### Scenario S1: nominal

- GIVEN a selection from a character of one block to a character of another
- WHEN the copy is taken
- THEN the clipboard text/plain is the source verbatim from the character under the start to the character under the end

### Scenario S2: boundary

- GIVEN an edge that cannot be aligned with the source text
- WHEN the copy is taken
- THEN the edge snaps to its whole element (SwRS-MDOKFSTUDIO-BLOCK-286)
- AND words under a heading that opens an item of a tight list (`- ## Title` then `  plain words`, a numbered item or a setext heading too), at top level, nested or in a quote but not in a note or an alert, are not aligned, with preview.rawCopy.balanceEdges off or on: a selection that starts and ends in them copies the heading with its list marker (`- ## Title`), one from text before the item copies the whole item, and one that goes on into the next item starts at the heading (known limit)
- AND in a definition list where display math (`$$`) follows the first paragraph of a definition with no blank line, a selection in that definition list, in another of its definitions too, can copy the whole definition list, every term included, with the setting off or on (known limit)

### Verification notes

- Method: unit tests of the core on rendered pages
- Criteria: the cut equals the source slice, byte for byte, line breaks included
- The two known limits of S2 were checked with probes on rendered pages, with the setting off and on; no test covers them

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-BLOCK-027](../../strs/block-editing/StRS-MDOKFSTUDIO-BLOCK-027.md): A reader copies a selection as the exact Markdown under it
<!-- okf:links:end -->
