---
type: SwRS
id: SwRS-MDOKFSTUDIO-REVIEW-062
uuid: 3fa091b5-c657-475d-a402-2a5bf863d4a0
title: Set target gives a thread the selected code passage
description: When the reader selects a passage of one code block while a thread
  popover is open or was last open, the page SHALL offer a Set target button
  beside the Comment button where the thread can take that passage, and send the
  thread id and the target when it is pressed.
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
  title: Code inside another block
- id: S2
  title: The rank counts the code blocks between the markers
- id: S3
  title: What can take a passage
- id: S4
  title: A press outside keeps Set target offered
- id: S5
  title: A reply draft is kept
- id: S6
  title: The answer of the host
- id: S7
  title: A deleted passage is replaced in a real window
- id: S8
  title: A refusal after the selection collapsed
- id: S9
  title: A picked element of a flowchart takes Set target
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/page/modules/codeRetarget.ts
- src/page/modules/codeSelection.ts
tested_in_files:
- test/integration/realInput/codeRetarget.ts
- test/page/diagramPickInChromium.test.ts
- test/page/modules/codeRetarget.test.ts
- test/session/retargetComments.test.ts
- test/visual/scenarioDefinitions2.ts
default_owner_email: gaetan@xeberon.net
---

## Set target gives a thread the selected code passage

### Normative behavior

When the reader selects a passage of one code block while a thread popover is open or was last open,
the page SHALL offer a Set target button beside the Comment button where the thread can take that
passage, and send the thread id and the target when it is pressed.

### Scenario S1 (nominal): Code inside another block

- GIVEN markers around an admonition, a list item or a quote that holds a code block, a thread with a code target, and its popover open
- WHEN the reader selects a passage of that code block and presses Set target
- THEN Set target shows beside the Comment button, and one message holds the thread ID and the block rank, start, end and text of the passage

### Scenario S2 (boundary): The rank counts the code blocks between the markers

- GIVEN markers around an admonition with two code blocks and text
- WHEN the reader selects a passage of the second code block, then text of the admonition
- THEN the target sent for the passage names block 2, and the text offers no Set target

### Scenario S3 (boundary): What can take a passage

| Thread and selection | Set target |
| --- | --- |
| a thread without a target whose markers wrap a code block, also from inside a note, a list item (tight or not), a quote or a raw `<details>`, 10 000 code units selected | offered |
| the same, more than 10 000 code units | not offered |
| a selection in a diagram fence | not offered |
| a text thread, or a thread without a target around a block that holds code | not offered |

### Scenario S4 (nominal): A press outside keeps Set target offered

- GIVEN an open thread popover
- WHEN the reader presses on a code block outside the popover and selects a passage of it
- THEN the popover closes and Set target is offered for the thread that was open
- AND WHEN the selection collapses, or the reader presses elsewhere without selecting, THEN the thread is forgotten and a later selection offers no Set target

### Scenario S5 (boundary): A reply draft is kept

- GIVEN a thread popover with a reply draft
- WHEN the reader presses on the code, selects a passage and presses Set target
- THEN the popover asks Discard or Keep editing as before, Set target sends the passage, and the draft is unchanged

### Scenario S6 (refusal): The answer of the host

| After the press | Outcome |
| --- | --- |
| before the answer | the button is disabled, a second press sends nothing and the highlight does not move |
| refused | an alert beside the button shows the reason, and nothing moves |
| no answer within 15 seconds | the alert says the editor gave no answer, and the reader can press again |
| accepted | the button goes |

### Scenario S7 (nominal): A deleted passage is replaced in a real window

- GIVEN a real preview whose commented passage was replaced in the editor, so that the thread's target is not found
- WHEN the reader selects the new text in the code block and presses Set target
- THEN the document holds the new target, the badge goes and the new passage is highlighted

### Scenario S8 (refusal): A refusal after the selection collapsed

- GIVEN Set target pressed, and the selection collapsed before the answer
- WHEN the host refuses, or gives no answer within 15 seconds
- THEN the alert shows the reason beside the disabled button, also when the threads are posted again
- AND it goes at the next press elsewhere or when the popover closes

### Scenario S9 (boundary): A picked element of a flowchart takes Set target

| Thread | Passage of code | Picked element of a flowchart |
| --- | --- | --- |
| a diagram target around a note that also holds code | **Set target** is not offered | offered (SwRS-MDOKFSTUDIO-REVIEW-092) |
| a code, picture or text thread | as in S3 | not offered |

### Verification notes

- Method: test. `test/page/modules/codeRetarget.test.ts` (S1 to S6 and S8), `test/session/retargetComments.test.ts` (S3, what the host posts), `test/integration/realInput/codeRetarget.ts` (S7) and the visual scenario `review-annotations/v44-set-target-light-900` (the button beside Comment).
- Method: test/page/diagramPickInChromium.test.ts (S9).
- Criteria: The button exists exactly in the offered cases, and one message per accepted press names the thread and the selected passage.
- Detail: A thread can take a passage when its markers stand on lines of their own, the code block of the selection is between them, and the thread has a code target, found or not, or its markers wrap that code block itself.
- Detail: The passage holds 1 to 10 000 UTF-16 code units, both its ends in one code block.
- Detail: A preview that cannot write offers nothing.

### Related requirements

- SwRS-MDOKFSTUDIO-REVIEW-061: the grips move a found target.
- SwRS-MDOKFSTUDIO-REVIEW-064: what the host writes and refuses.
- SwRS-MDOKFSTUDIO-REVIEW-092: Set target on an element of a flowchart.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-REVIEW-002](../../strs/review/StRS-MDOKFSTUDIO-REVIEW-002.md): A reviewer comments, replies, resolves and deletes, losing no comment
<!-- okf:links:end -->
