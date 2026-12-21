---
type: SwRS
id: SwRS-MDOKFSTUDIO-REVIEW-061
uuid: 48f6311c-2432-4871-a41c-afd73db7f336
title: Grips at both ends of a code target's highlight drag its ends
description: While the popover of a writable thread with a found code target is
  open and its markers wrap the code block itself, the page SHALL show a grip at
  each end of the highlight that moves that end by code point within the block
  and sends the new target on release.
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
  title: Grips only while the popover of a found target is open
- id: S2
  title: A dragged end is sent on release
- id: S3
  title: Where a grip stops
- id: S4
  title: Escape and a release where the drag started
- id: S5
  title: A refused or unanswered drag
- id: S6
  title: Code inside another block has no grips
- id: S7
  title: No grips while comments are hidden
- id: S8
  title: A drag in a real window is one undo step
- id: S9
  title: Under the highlight of an earlier thread
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/page/modules/codeRetarget.ts
- src/page/modules/commentPlan.ts
tested_in_files:
- test/integration/realInput/codeRetarget.ts
- test/page/modules/codeRetarget.test.ts
- test/page/textGripDragSmoothInChromium.test.ts
- test/session/retargetComments.test.ts
- test/visual/scenarioDefinitions2.ts
default_owner_email: gaetan@xeberon.net
---

## Grips at both ends of a code target's highlight drag its ends

### Normative behavior

While the popover of a writable thread with a found code target is open and its markers wrap the
code block itself, the page SHALL show a grip at each end of the highlight that moves that end by
code point within the block and sends the new target on release.

### Scenario S1 (nominal): Grips only while the popover of a found target is open

- GIVEN markers around a code block and a thread whose code target is found
- WHEN its popover is closed, then opened
- THEN no grip shows, then one grip at the start of the highlight and one at its end
- AND the text of the code block is unchanged and the threads posted again keep one grip at each end
- AND a thread whose target is not found shows no grip

### Scenario S2 (nominal): A dragged end is sent on release

- GIVEN an open popover with its grips
- WHEN the reader presses a grip, drags it across highlighted tokens and a line break, and releases it
- THEN the highlight follows the pointer during the drag, and the release sends the thread ID and the new target (block rank, start, end and text) once
- AND the popover stays open, but is hidden while the grip is dragged, so that the code under it is seen and read by the pointer, and shows again on release
- AND the highlight stays at the new place until the host answers
- AND the press on the grip starts no text selection, and the click that follows the release is not a click on the highlight

### Scenario S3 (boundary): Where a grip stops

| The pointer is | The dragged end |
| --- | --- |
| above or before the first character of the block | stops at the first character |
| below or past the last character of the block | stops at the last character |
| past the other end of the passage | stops one character short of it |
| further than 10 000 UTF-16 code units from the other end | stops at 10 000 |
| on a line break | does not rest on the line break |
| between the two halves of a character outside the BMP | does not split it |

### Scenario S4 (boundary): Escape and a release where the drag started

| Input during a drag | Outcome |
| --- | --- |
| Escape | the highlight goes back, nothing is sent and the popover stays open |
| a release at the place the drag started | nothing is sent |

### Scenario S5 (refusal): A refused or unanswered drag

- GIVEN a dragged end sent to the host
- WHEN the host refuses it, or gives no answer within 15 seconds
- THEN the highlight and the grips go back to the stored passage and an alert in the popover shows the reason, or that the editor gave no answer
- AND until the answer, Reply, Resolve and Delete are disabled

### Scenario S6 (refusal): Code inside another block has no grips

- GIVEN markers around an admonition, a list item, a quote or a raw `<details>` that holds a code block, or markers inside it around the code block (in a tight list item too), and a thread whose target is found
- WHEN its popover opens
- THEN no grip shows (the target is moved with Set target, SwRS-MDOKFSTUDIO-REVIEW-062)

### Scenario S7 (refusal): No grips while comments are hidden

- GIVEN an open popover with its grips
- WHEN the comments are hidden by the Comments button or by the setting
- THEN the grips are gone

### Scenario S8 (nominal): A drag in a real window is one undo step

- GIVEN a real preview of a saved document with a thread on a passage of a code block
- WHEN the reader drags the end grip with the mouse
- THEN the thread block of the open document holds the new target element, the code is unchanged, and one undo restores the former target

### Scenario S9 (boundary): Under the highlight of an earlier thread

- GIVEN two threads on one code block, where the passage of the earlier one covers a part or all of the passage of the later one
- WHEN the popover of the later thread opens
- THEN its grips stand at the two ends of its own passage
- AND WHEN a grip is dragged, THEN that end alone moves, the other end stays, and the whole dragged passage is highlighted as the later thread's during the drag
- AND the earlier thread takes its highlight first again once the threads are posted again or the drag is dropped or refused

### Verification notes

- Method: test. `test/page/modules/codeRetarget.test.ts` (S1 to S7 and S9), `test/session/retargetComments.test.ts` (S6, what the host posts), `test/integration/realInput/codeRetarget.ts` (S8) and the visual scenarios `review-annotations/v42-code-target-grips-light-900` and `v43-code-target-grips-dark-900` (the look of the grips).
- Criteria: One grip at each end exactly under the stated condition; one message per release that moved an end, with the passage between the grips; the code block's text content is the same before, during and after.

### Related requirements

- SwRS-MDOKFSTUDIO-REVIEW-062: Set target gives a thread the selected passage.
- SwRS-MDOKFSTUDIO-REVIEW-064: what the host writes and refuses.
- SwRS-MDOKFSTUDIO-REVIEW-082: the grips of a thread on text, which are not these.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-REVIEW-002](../../strs/review/StRS-MDOKFSTUDIO-REVIEW-002.md): A reviewer comments, replies, resolves and deletes, losing no comment
<!-- okf:links:end -->
