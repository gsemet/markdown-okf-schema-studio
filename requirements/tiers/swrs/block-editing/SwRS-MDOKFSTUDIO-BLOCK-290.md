---
type: SwRS
id: SwRS-MDOKFSTUDIO-BLOCK-290
uuid: 35a9e46a-9485-471d-9a3a-194be0fdfc7a
title: The block actions bar follows the pointer without a sibling hover rule
description: While edit mode is on, the page SHALL show the bar of the block
  under the pointer by marking that bar, and no style rule of the preview SHALL
  select through a :hover followed by a sibling combinator.
project: markdown-okf-schema-studio
scope: block-editing
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-BLOCK-011
scenarios:
- id: S1
  title: The bar of the hovered block is marked
- id: S2
  title: The mark follows a pointer that did not move
- id: S3
  title: No pointer and edit mode off
- id: S4
  title: No style rule selects through a hover and a sibling
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/preview/styles/editModeStyles.ts
- src/page/features/editMode.ts
- src/page/features/insertHover.ts
- src/page/features/insertPoints.ts
tested_in_files:
- test/core/preview/blockReq.requirements.test.ts
- test/page/insertHoverInChromium.test.ts
default_owner_email: gaetan@xeberon.net
---

## The block actions bar follows the pointer without a sibling hover rule

### Normative behavior

While edit mode is on, the page SHALL show the bar of the block under the pointer by marking that bar, and no style rule of the preview SHALL select through a :hover followed by a sibling combinator.

The mark is the attribute `data-sphinx-insert-hover="true"` on the insert point whose previous element sibling is a mapped block (`data-sphinx-source-file`) under the pointer, the pointer being over that block or over any of its descendants. At most one bar carries it. The style rules that show the plus and move buttons select the mark instead of the `:hover` of the block followed by `+`, so a content patch does not make the browser check the siblings of every mapped block.

### Scenario S1 (nominal): The bar of the hovered block is marked
| Input | Outcome |
| --- | --- |
| The pointer over a block | Only the bar after that block carries the mark and its buttons are opaque (opacity 1); the bar after the next block is transparent |
| The pointer over a descendant of the block | The same bar carries the mark |
| The pointer then over the next block | The mark and the opacity move to the bar after that block, and the first bar has none |
| The pointer over the plus button itself | The plus button is opaque (it is hovered); no bar carries the mark |
| The pointer over a block whose move arrow is disabled | The disabled arrow is dimmed (opacity 0.5) |
| The keyboard owns the block actions | The bar of the hovered block stays transparent and the bar of the selection is opaque, as before |

### Scenario S2 (boundary): The mark follows a pointer that did not move
| Input | Outcome |
| --- | --- |
| A content patch that changes another block, a render or a rebuild of the bars (`refreshInsertPoints`), the pointer still | The bar of the block under the pointer carries the mark again before the next pointer move, and no other does |
| A wheel scroll with the pointer still | The bar of the block now under the pointer carries the mark and is opaque; the block it was on before has none |
| Edit mode turned on (key E) with the pointer resting on a block and not moved | The bar of that block carries the mark and is opaque at once |

### Scenario S3 (boundary): No pointer and edit mode off
| Input | Outcome |
| --- | --- |
| The pointer leaves the window | No bar carries the mark and every bar is transparent |
| Edit mode turned off with the pointer on a block | No bar carries the mark |

### Scenario S4 (refusal): No style rule selects through a hover and a sibling
- GIVEN the stylesheet the core builds for the preview
- WHEN its selectors are read
- THEN none has a `:hover` followed by a `+` or `~` combinator

### Related requirements
- SwRS-MDOKFSTUDIO-BLOCK-087: the plus button of the insert point and when it shows
- SwRS-MDOKFSTUDIO-BLOCK-109: the move buttons of the bar and the owner of the block actions

### Verification notes
- Method: test/page/insertHoverInChromium.test.ts (the real preview in Chromium with real mouse moves and wheel: computed opacities and the one bar that carries the mark)
- Method: test/core/preview/blockReq.requirements.test.ts (the built stylesheet holds no `:hover` followed by `+` or `~`, and the three rules select the mark)
- Criteria: exactly the bar after the hovered top-level block, or none, carries `data-sphinx-insert-hover`; the shown states are those of the former `[data-sphinx-source-file]:hover + .sphinx-preview-insert-point` rules; the mark is cleared when the pointer leaves the window and when edit mode turns off
- Boundary: the figures of the restyle count with edit mode on are those of test/page/commentRestyle.test.ts (diagnostic, no limit)

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-BLOCK-011](../../strs/block-editing/StRS-MDOKFSTUDIO-BLOCK-011.md): A writer adds blocks and starts an empty document from the preview
<!-- okf:links:end -->
