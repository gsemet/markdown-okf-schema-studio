---
type: SwRS
id: SwRS-MDOKFSTUDIO-BLOCK-109
uuid: b37c2b28-2c0c-498a-9746-1d0b6134d150
title: The up and down arrows of an insert point move its block
description: "While edit mode is on, the page SHALL give the insert point of every
  body block an up arrow labelled \"Move the block above up\" and a down arrow labelled
  \"Move the block above down\", and a click on an enabled arrow asks the host to
  swap the block with its neighbour; the page SHALL apply a previewBlockMoveResult
  only for the render it shows and ignore one that names another document, revision
  or request."
project: markdown-okf-schema-studio
scope: block-editing
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-BLOCK-014
depends_on:
- SwRS-MDOKFSTUDIO-BLOCK-041
- SwRS-MDOKFSTUDIO-TRUST-065
- SwRS-MDOKFSTUDIO-TRUST-090
relates_to:
- StRS-MDOKFSTUDIO-FMEDIT-008
scenarios:
- id: S1
  title: Every body bar holds the two arrows
- id: S2
  title: The arrows are disabled at the ends of the document
- id: S3
  title: The properties bar and Start writing have no arrows
- id: S4
  title: The Delete block button follows the arrows
- id: S5
  title: The arrows are hidden while a block editor is open
- id: S6
  title: A click on an enabled arrow asks the host for the swap
- id: S7
  title: A disabled arrow posts nothing and the arrows stand down during an edit
- id: S8
  title: A refused move says why next to the bar for six seconds
- id: S9
  title: The actions show on one block, the one that moved last
- id: S10
  title: A result for the render the page shows
- id: S11
  title: A result for another context
- id: S12
  title: A move refused as stale is sent once more
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/preview/styles/editModeStyles.ts
- src/core/protocol/hostToPage.ts
- src/page/features/blockMoves.ts
- src/page/features/blockSelectionView.ts
- src/page/features/editMode.ts
- src/page/features/insertPoints.ts
tested_in_files:
- test/core/preview/blockReq.requirements.test.ts
- test/core/protocol/pageToHost.test.ts
- test/integration/blockActionsFollowSelection.test.ts
- test/page/runtimeBlockMoves.test.ts
default_owner_email: gaetan@xeberon.net
supersedes:
- SwRS-MDOKFSTUDIO-BLOCK-129
- SwRS-MDOKFSTUDIO-FMEDIT-064
---

## The up and down arrows of an insert point move its block

### Normative behavior

While edit mode is on, the page SHALL give the insert point of every body block an up arrow labelled "Move the block above up" and a down arrow labelled "Move the block above down", and a click on an enabled arrow asks the host to swap the block with its neighbour.

### Scenario S1 (nominal): Every body bar holds the two arrows

- GIVEN a document with three body blocks in edit mode
- WHEN the bars are built
- THEN each bar holds a plus button, an up button and a down button with the labels above
- WHEN the bar is the one under the last block of a block selection and the labels are updated
- THEN they read "Move the selected blocks up" and "Move the selected blocks down" (see SwRS-MDOKFSTUDIO-BLOCK-156)

### Scenario S2 (boundary): The arrows are disabled at the ends of the document

| Input | Outcome |
| --- | --- |
| Three body blocks | The up arrow of the first bar and the down arrow of the last bar are disabled, the others are enabled |
| One body block | Both arrows are disabled |

### Scenario S3 (refusal): The properties bar and Start writing have no arrows

| Input | Outcome |
| --- | --- |
| A document with frontmatter in edit mode, the bar after the properties table | It holds only a plus button, a single control and no move buttons |
| An empty document, the Start writing bar | It holds only that button, a single control and no move buttons |
| A document with only frontmatter, the Start writing point | It holds a single control and no move buttons |

### Scenario S4 (boundary): The Delete block button follows the arrows

| Input | Outcome |
| --- | --- |
| The bar of a body block | A Delete block button sits right after the down arrow, touching it (SwRS-MDOKFSTUDIO-BLOCK-265) |
| The bar of an included block | No Delete block button |
| The move status of a refused move | It sits to the right of the Delete block button and never overlaps it |

### Scenario S5 (boundary): The arrows are hidden while a block editor is open

| Input | Outcome |
| --- | --- |
| A block editor is open | The move buttons and the Delete block button of all bars are not displayed |
| No editor is open | The arrows are displayed again |

### Scenario S6 (nominal): A click on an enabled arrow asks the host for the swap

- GIVEN a bar under a block at lines 7 to 8 and a neighbour at lines 10 to 12
- WHEN the writer clicks the down arrow
- THEN previewBlockMove carries line 7, endLine 8, neighbourLine 10, neighbourEndLine 12, direction down and pinViewportTop, one message per click
- AND the bar is marked data-sphinx-move-pending until a refusal clears the mark or the re-render rebuilds the bars

### Scenario S7 (refusal): A disabled arrow posts nothing and the arrows stand down during an edit

| Input | Outcome |
| --- | --- |
| A click on a disabled arrow at the end of the document | No message is posted |
| An arrow activated while a block editor or a field editor is open | No message is posted |

### Scenario S8 (refusal): A refused move says why next to the bar for six seconds

| Input | Outcome |
| --- | --- |
| The host answers ok false with a reason to a move requested from a bar | A status element with role status and the reason appears next to that bar and disappears after 6 s; the pending mark is cleared |
| The host refuses a move asked by the chord from the editor of a block inside an admonition or an alert | The reason appears next to the insert point bar of the admonition (of the top-level block that holds it, for a nested admonition), and disappears after 6 s |
| The host answers ok true | No status is shown; the page is re-rendered |

### Scenario S9 (nominal): The actions show on one block, the one that moved last

- GIVEN edit mode, the pointer resting on a block and a keyboard block selection on another
- WHEN the keyboard moves the selection (the page marks the root `data-sphinx-preview-actions-owner="keyboard"` and the bar under the last selected block `data-sphinx-actions-shown`)
- THEN the arrows and the plus of that bar are shown, those of the hovered block are not, and a click on an arrow acts on the block of the bar it is on
- WHEN the pointer then really moves (a move event at the same coordinates, such as the one a browser sends after a scroll, does not count)
- THEN the owner is "pointer", the hovered block shows its actions again, the bar of the selection hides and the selection outline is removed
- AND a selection that is cleared leaves the owner unset, so the hover alone shows the actions

### Scenario S10 (nominal): A result for the render the page shows

- GIVEN a previewBlockMoveResult whose documentId, revision and requestId are those of the page's render
- WHEN it arrives
- THEN it is handled, and a refusal reason is shown next to the insert point bar

### Scenario S11 (refusal): A result for another context

| Input | Outcome |
| --- | --- |
| a result whose requestId differs | ignored: no status is shown and no focus changes |
| a result that names another document | ignored |
| a result that names another revision | ignored |

### Scenario S12 (boundary): A move refused as stale is sent once more

| Input | Outcome |
| --- | --- |
| A move whose result says "The preview is out of date. Try again once it has refreshed." | No message is shown; once the next render is in, the page sends the same move again from the blocks of that render |
| The second answer is the same refusal | The reason is shown next to the bar; the move is not sent a third time |
| No render arrives within five seconds | The reason is shown next to the bar |

### Related requirements

- SwRS-MDOKFSTUDIO-BLOCK-259: the accepted shape of previewBlockMove.
- SwRS-MDOKFSTUDIO-BLOCK-117: what the host does with the swap.
- SwRS-MDOKFSTUDIO-BLOCK-124: the host refuses ranges that do not match the document.
- SwRS-MDOKFSTUDIO-BLOCK-127: an included block is never moved.
- SwRS-MDOKFSTUDIO-BLOCK-156: a block selection moves as a whole.

### Verification notes

- Method: test/page/runtimeBlockMoves.test.ts: `T36: every body insertion point has up and down buttons, disabled at the ends` (scenarios 1 and 2), `T36: the properties point and the Start writing point have no move buttons` (scenario 3), `T36: a click posts the ranges of the block above the bar and of its neighbour` (scenario 5), `T36: a disabled button posts nothing, and the buttons stand down while an editor is open` (scenario 6), `T36: a refused move says why next to the bar; a result of another context is ignored` (scenario 7). The labels of a selection (scenario 1, second part) are checked by the tests of SwRS-MDOKFSTUDIO-BLOCK-156.
- Method: test/core/preview/blockReq.requirements.test.ts: `the move arrows are hidden only while a block editor is open` (scenario 4).
- Method: test/core/protocol/pageToHost.test.ts: `previewBlockMove validates both ranges, the direction and the optional pin` (scenario 5).
- Method: test/page/runtimeBlockMoves.test.ts: `the block actions follow whichever moved last: the keyboard selection or the pointer` (owner attribute and shown bar, scenario 8), and test/core/preview/blockReq.requirements.test.ts: `the block actions of a hovered block yield to the keyboard selection, which shows its own bar` (the style rules, which select the bar by its hover mark `data-sphinx-insert-hover` since SwRS-MDOKFSTUDIO-BLOCK-290; test/page/insertHoverInChromium.test.ts computes the opacities in Chromium with the keyboard as owner).
- Method: test/integration/blockActionsFollowSelection.test.ts (real window, cream and dark preview themes): the computed opacity of the bars and the outline after a keyboard move and after a pointer move.
- Method: Unit test `T36: a refused move says why next to the bar; a result of another context is ignored` in test/page/runtimeBlockMoves.test.ts (both scenarios; the differing requestId case is the one run, the document and revision rows follow from the same addressing rule); the addressing rule is `previewBlockMoveResult: render` in src/core/protocol/hostToPage.ts.
- Method: Unit test `T36: a move refused as stale is sent once more after the next render, before any message` in test/page/runtimeBlockMoves.test.ts (the stale scenario).
- Method: Unit test `a refused move inside an admonition says why next to the admonition's insert point` in test/page/runtimeBlockMoves.test.ts (the admonition row of the reason scenario, on a MyST admonition and a GitHub alert).
- Criteria: Two buttons with data-sphinx-move up and down per body bar. The disabled attribute is set when the neighbour is missing. addMoveButtons is called only for body bars. The stylesheet hides the buttons under the open-editor attribute. postBlockMove returns false when an editor is open. The status lives 6000 ms.
- Criteria: createHostMessageFilter accepts the message only for the render the page shows.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-BLOCK-014](../../strs/block-editing/StRS-MDOKFSTUDIO-BLOCK-014.md): A writer reorders blocks with arrows, keys and selections
- Depends on:
  - [SwRS-MDOKFSTUDIO-BLOCK-041](SwRS-MDOKFSTUDIO-BLOCK-041.md): One edit at a time: an open editor blocks other edits, opens and refreshes
  - [SwRS-MDOKFSTUDIO-TRUST-065](../trust-security/SwRS-MDOKFSTUDIO-TRUST-065.md): A page message is matched to the shown render or document by the gate of its type
  - [SwRS-MDOKFSTUDIO-TRUST-090](../trust-security/SwRS-MDOKFSTUDIO-TRUST-090.md): Every page request is answered once by its id and result type, or ends with a readable error
- Supersedes:
  - [SwRS-MDOKFSTUDIO-BLOCK-129](SwRS-MDOKFSTUDIO-BLOCK-129.md): The page applies a move result only for its own render
  - [SwRS-MDOKFSTUDIO-FMEDIT-064](../frontmatter-editing/SwRS-MDOKFSTUDIO-FMEDIT-064.md): The insert point after the table has no move buttons
- Relates to:
  - [StRS-MDOKFSTUDIO-FMEDIT-008](../../strs/frontmatter-editing/StRS-MDOKFSTUDIO-FMEDIT-008.md): Metadata edits keep the source intact, follow the schema and never lose text
<!-- okf:links:end -->
