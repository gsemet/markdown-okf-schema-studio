---
type: SwRS
id: SwRS-MDOKFSTUDIO-EDIT-017
uuid: 92c5788a-f831-4ee8-930b-420c74423fd8
title: Edit mode places a plus-button insert point after every body block
description: While edit mode is on, Markdown OKF Studio SHALL place an insert
  point with a plus button after every top-level body block and after the
  properties table, and open an empty insertion editor at that place on a click
  on the plus.
project: markdown-okf-schema-studio
scope: editing
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-EDIT-006
depends_on: []
scenarios:
- id: S1
  title: Three blocks
- id: S2
  title: Reading mode and rebuilds
- id: S3
  title: The properties table
- id: S4
  title: The plus button appears on hover and on keyboard focus
- id: S5
  title: Clicking the plus opens an empty insertion editor
- id: S6
  title: Other input on the bar
- id: S7
  title: The insertion editor text box shows a placeholder
- id: S8
  title: The insert point follows the whole rendered block
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/preview/styles/editModeStyles.ts
- src/page/features/blockSourceEditor.ts
- src/page/features/insertPoints.ts
tested_in_files:
- test/core/preview/blockReq.requirements.test.ts
- test/integration/realInput/renderPatching.ts
- test/page/blockEditorInChromium.test.ts
- test/page/contentPatchDeltaInChromium.test.ts
- test/page/runtimeBlockMoves.test.ts
- test/visual/scenarioDefinitions1.ts
default_owner_email: gaetan@xeberon.net
---

## Edit mode places a plus-button insert point after every body block

### Normative behavior

While edit mode is on, Markdown OKF Studio SHALL place an insert point with a plus button after
every top-level body block and after the properties table, and open an empty insertion editor at
that place on a click on the plus.

### Scenario S1 (nominal): Three blocks

- GIVEN a document with three body blocks and edit mode turned on
- WHEN the page builds the bars
- THEN three bars exist, one after each block, each with the source line the block ends at

### Scenario S2 (boundary): Reading mode and rebuilds

| Input | Outcome |
| --- | --- |
| The same document in reading mode | No insert point exists |
| Edit mode toggled off and on | The old bars are gone and new ones exist, one per current block |
| A patch in edit mode whose block and neighbouring blocks are unchanged | The bar of that block is the same element and only its line number moves (SwRS-MDOKFSTUDIO-WORK-015) |
| A page that starts or is patched in edit mode | The bars are built for the new content |

### Scenario S3 (boundary): The properties table

| Input | Outcome |
| --- | --- |
| A document with frontmatter and edit mode on | A bar after the properties table has data-sphinx-insert-after-line 0 and no move buttons, only the plus button |
| A document without frontmatter | No bar for line 0 exists |

### Scenario S4 (nominal): The plus button appears on hover and on keyboard focus

| Input | Outcome |
| --- | --- |
| Edit mode on and the pointer over a block or over the plus button | The plus button is visible (opacity 1) |
| The plus button has the keyboard focus (focus-visible) | The plus button is visible |
| No pointer and no focus on the bar | The plus button is transparent (opacity 0) but still reachable by keyboard |

### Scenario S5 (nominal): Clicking the plus opens an empty insertion editor

- GIVEN a bar after a block that ends at line 9
- WHEN the writer clicks the plus
- THEN previewEditOpen carries insertAfterLine 9 and line and endLine 9, the bar is replaced by the frame and the empty text box has the focus with the status New block

### Scenario S6 (refusal): Other input on the bar

- GIVEN an insert point
- WHEN a click or key reaches the document handlers of the page
- THEN no block editor of a rendered block opens

### Scenario S7 (boundary): The insertion editor text box shows a placeholder

| Input | Outcome |
| --- | --- |
| An insertion editor receiving its empty source from the host | The text box is empty and shows the placeholder `Type Markdown, for example "## Heading" or "- item"` |
| A block editor on existing text | The text box has no placeholder |

### Scenario S8 (boundary): The insert point follows the whole rendered block

| Input | Outcome |
| --- | --- |
| A document that ends with a figure, edit mode on | The bar follows the figure and its insertAfterLine is the line of the closing fence (9 in the scenario fixture) |
| A document that ends with a plain image, edit mode on | The bar follows the image and its insertAfterLine is the image line (5 in the scenario fixture) |
| A fenced code block whose mapped element is inside a pre element | The bar is the next sibling of the pre element |

### Verification notes

- Method: test/page/runtimeBlockMoves.test.ts (three blocks, reading mode, rebuild at init, properties table bar, click on the plus, other input on the bar, placeholder of the insertion editor); real-input scenario scenarioInsertBlocksFromPreview (screenshot block-editing/r16); visual scenario block-editing/v08 for the hover
- Method: test/core/preview/blockReq.requirements.test.ts (plus button transparent, opaque on the hover mark of its block (`data-sphinx-insert-hover`, set by the page: SwRS-MDOKFSTUDIO-EDIT-070), on hover of the button and on focus), and test/page/insertHoverInChromium.test.ts (the computed opacity of every bar under a real pointer, wheel, key and content patch)
- Method: test/integration/realInput/renderPatching.ts and test/visual/scenarioDefinitions1.ts (visual scenarios block-editing/v09, the message carries line 9, and block-editing/v10, line 5; real-input scenario scenarioInsertAfterFinalFigure, screenshots r17 and r18); the pre case is asserted by test/page/blockEditorInChromium.test.ts, `the plus after a figure, an image and a code block follows the whole block and opens an empty editor`
- Criteria: one bar per body block in edit mode and none outside it; refreshInsertPoints leaves exactly one bar per body block, keeping the bar of a block with unchanged neighbours and removing the others (the keep is asserted by the unit test `P-07: edit mode keeps the insertion point of a block that did not change and moves its line`); the properties bar carries line 0 and only the plus button; the open message names the line the bar sits after; the placeholder attribute exists only for an editor with insertAfterLine; the bar is placed with insertAdjacentElement after the pre when there is one, else after the block
- Accessible name: the plus button is labelled "Insert a block here"; the click posts previewEditOpen with insertAfterLine (scenario S5).

### Related requirements

- SwRS-MDOKFSTUDIO-EDIT-018: the host side of the insertion

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-EDIT-006](../../strs/editing/StRS-MDOKFSTUDIO-EDIT-006.md): A writer adds blocks and starts an empty document from the preview
<!-- okf:links:end -->
