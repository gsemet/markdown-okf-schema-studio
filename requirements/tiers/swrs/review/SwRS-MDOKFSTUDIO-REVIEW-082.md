---
type: SwRS
id: SwRS-MDOKFSTUDIO-REVIEW-082
uuid: 2feea59a-747e-4d60-a506-113c735da2dd
title: Grips at both ends of a text comment's highlight drag its edges
description: While the popover of a writable thread on text is open or the
  pointer is over its highlight, the page SHALL show a grip at each end of the
  highlight that moves that end to the character under the pointer within the
  same block of text and sends the new passage once on release.
project: markdown-okf-schema-studio
scope: review
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-REVIEW-002
scenarios:
- id: S1
  title: Dragging a grip moves one edge
- id: S2
  title: A drag outside the block or Escape sends nothing
- id: S3
  title: Only a thread on text has grips
- id: S4
  title: An edge stops at the limit of its block and moves by whole characters
- id: S5
  title: A release sends one message and a drag sends none
- id: S6
  title: A refused move puts the highlight back and shows the alert
- id: S7
  title: An accepted move keeps the dragged highlight until the threads arrive
- id: S8
  title: A read-only page shows no grip and cancels a running drag
- id: S9
  title: The highlight follows the pointer at every move of a drag
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/preview/styles/reviewCommentStyles.ts
- src/page/modules/commentPlan.ts
- src/page/modules/gripDrag.ts
- src/page/modules/textRetarget.ts
- src/page/modules/textUnits.ts
tested_in_files:
- test/integration/realInput/codeRetarget.ts
- test/page/commentInContainerInChromium.test.ts
- test/page/textGripDragInChromium.test.ts
- test/page/textGripDragSmoothInChromium.test.ts
- test/page/textGripsInChromium.test.ts
- test/visual/textGripScenarios.ts
default_owner_email: gaetan@xeberon.net
---

## Grips at both ends of a text comment's highlight drag its edges

### Normative behavior

While the popover of a writable thread on text is open or the pointer is over its highlight, the page SHALL show a grip at each end of the highlight that moves that end to the character under the pointer within the same block of text and sends the new passage once on release.

### Scenario S1 (nominal): Dragging a grip moves one edge

- GIVEN the popover of a writable thread on text is open
- WHEN the pointer drags the start grip to another character of the same block and is released
- THEN one retarget message with the new passage is sent

### Scenario S2 (boundary): A drag outside the block or Escape sends nothing

- GIVEN a grip is being dragged
- WHEN the pointer is released in another block, or Escape is pressed
- THEN nothing is sent and the highlight stays

### Scenario S3 (boundary): Only a thread on text has grips

- GIVEN threads written on text (the first word of a nested body, of an item, of a footnote, and a word of an admonition or card title included), on a code block and on a picture
- WHEN the pointer is over each highlight
- THEN only the thread on text shows the two text grips, wherever its start marker stands (SwRS-MDOKFSTUDIO-REVIEW-046, S1), a word of a title selected on the page included

### Scenario S4 (boundary): An edge stops at the limit of its block and moves by whole characters

- GIVEN a grip is being dragged
- WHEN the pointer goes beyond the block, into another cell, or over an image
- THEN the edge stops at the limit of its own block or cell, never crosses the other edge, and an image is taken or left whole

### Scenario S5 (nominal): A release sends one message and a drag sends none

- GIVEN a grip is being dragged
- WHEN the pointer is released
- THEN exactly one retarget message is sent, and none while the pointer moves

### Scenario S6 (error): A refused move puts the highlight back and shows the alert

- GIVEN a move was sent
- WHEN the host refuses it or does not answer within 15 seconds
- THEN the highlight shows the passage it had and the alert shows in the popover of the thread

### Scenario S7 (boundary): An accepted move keeps the dragged highlight until the threads arrive

- GIVEN a move was sent
- WHEN the host answers ok, with or without a change
- THEN the dragged highlight stays until the host posts the threads, and an answer with no change puts it back

### Scenario S8 (boundary): A read-only page shows no grip and cancels a running drag

- GIVEN a page whose preview mode becomes read-only
- WHEN a grip is shown or being dragged
- THEN the grips are removed, the drag is cancelled and nothing is sent; they come back with the writable mode

### Scenario S9 (nominal): The highlight follows the pointer at every move of a drag

- GIVEN a grip is being dragged outwards, on the first drag or on a later one, in a paragraph, a list item, a table cell or a nested admonition
- WHEN the pointer moves one pixel at a time
- THEN after every move the edge is at the character under the pointer, it never goes back and never passes that character, and the grip under the pointer never takes the place of the text under it

### Verification notes

- Method: test. The page tests drive the grips with real pointer events in Chromium; the real-input scenario drags a grip in a real window; the visual scenarios show the grips in both themes.
- Criteria: the scenarios above pass.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-REVIEW-002](../../strs/review/StRS-MDOKFSTUDIO-REVIEW-002.md): A reviewer comments, replies, resolves and deletes, losing no comment
<!-- okf:links:end -->
