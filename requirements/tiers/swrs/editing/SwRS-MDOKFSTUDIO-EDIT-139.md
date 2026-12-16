---
type: SwRS
id: SwRS-MDOKFSTUDIO-EDIT-139
uuid: 79123fad-552a-4a1a-a003-010308c021d1
title: Turning edit mode on or off and opening a block read no more than what is
  near
description: When edit mode is turned on or off, and when a block editor opens,
  the page SHALL read and write only the blocks near the viewport and the block
  concerned, so the elements it adds or changes and the mapped blocks it reads
  do not grow with the number of blocks of the document.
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
  title: A toggle costs the same on a small and a large document
- id: S2
  title: A block open costs the same on a small and a large document
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/page/features/mappedBlocks.ts
tested_in_files:
- test/page/editHandlesNearViewportInChromium.test.ts
default_owner_email: gaetan@xeberon.net
---

## Turning edit mode on or off and opening a block read no more than what is near

### Normative behavior

When edit mode is turned on or off, and when a block editor opens, the page SHALL read and write only the blocks near the viewport and the block concerned, so the elements it adds or changes and the mapped blocks it reads do not grow with the number of blocks of the document.

### Scenario S1 (nominal): A toggle costs the same on a small and a large document

- GIVEN two documents of 250 and 1,000 blocks, edit mode off, scrolled to the top
- WHEN the writer turns edit mode on
- THEN the number of elements added or changed is the same within 10% on both

### Scenario S2 (nominal): A block open costs the same on a small and a large document

- GIVEN the same two documents in edit mode
- WHEN the writer opens a block near the top
- THEN the number of elements added or changed, and of reads that decide whether an element is a mapped block of the document, is the same within 10% on both

### Verification notes

- Method: test/page/editHandlesNearViewportInChromium.test.ts counts them with a MutationObserver and a counter of the reads of `data-sphinx-source-file` and `data-sphinx-preview-document` in Chromium. The page-wide work of an open was the calls of `topLevelMappedBlocks()` and `propertiesSection()` of `openBlockEditor`, `deletesWhenEmpty` and `topLevelBlockOf` in src/page/features/blockEditor.ts, each of which reads every mapped block (src/page/features/mappedBlocks.ts); they now start from the block.
- Criteria: the counts of the two documents differ by at most 10%.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-EDIT-007](../../strs/editing/StRS-MDOKFSTUDIO-EDIT-007.md): A writer reorders blocks with arrows, keys and selections
<!-- okf:links:end -->
