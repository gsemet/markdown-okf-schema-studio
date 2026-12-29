---
type: SwRS
id: SwRS-MDOKFSTUDIO-REVIEW-092
uuid: eeb0d115-0528-4699-a3ac-0bf4647751b8
title: Set target gives a thread the picked element of a diagram
description: When a reader picks an element of a diagram that has no thread
  while a thread popover is open or was just closed by that click, Markdown OKF
  Studio SHALL offer a Set target button where the thread can take that element,
  and on its press write the target of that thread alone.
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
  title: Set target moves the thread to the picked element
- id: S2
  title: Only the target is written
- id: S3
  title: What can take an element
- id: S4
  title: A refused retarget
- id: S5
  title: The answer of the editor
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/comments/inFileSource.ts
- src/core/comments/targetPlans.ts
- src/page/modules/diagramElements.ts
- src/page/modules/diagramPick.ts
- src/page/modules/diagramSetTarget.ts
tested_in_files:
- test/integration/realInput/diagramPick.ts
- test/page/diagramPickInChromium.test.ts
- test/session/diagramCreate.test.ts
- test/session/diagramFileComments.test.ts
- test/session/plantUmlComments.test.ts
- test/visual/diagramPickScenarios.ts
default_owner_email: gaetan@xeberon.net
---

## Set target gives a thread the picked element of a diagram

### Normative behavior

When a reader picks an element of a diagram that has no thread while a thread popover is open or was just closed by that click, Markdown OKF Studio SHALL offer a Set target button where the thread can take that element, and on its press write the target of that thread alone.

### Scenario S1 (nominal): Set target moves the thread to the picked element

- GIVEN the popover of a thread that can take an element is open, or was just closed by the click that picks
- WHEN the reader clicks an element of a diagram that has no thread
- THEN **Set target** shows beside **Comment**
- AND its press sends the thread and the element, and once the editor takes it the button and the pick go and the thread shows on the element

### Scenario S2 (nominal): Only the target is written

| Thread before | After **Set target** |
| --- | --- |
| a diagram target whose element is found | the target names the picked element |
| a diagram target whose element is not found | the target names the picked element |
| no target, markers around one diagram, written in the document or a diagram file, and nothing else | the thread block gets the target |
| a diagram target around a note that also holds code | the target names the picked element, and no code passage is offered |

In each case only the `<target>` element changes, as one undo step.

### Scenario S3 (boundary): What can take an element

| Thread | **Set target** |
| --- | --- |
| a diagram target, found or not | offered for an element of a diagram between its markers |
| no target, markers that wrap one diagram and nothing else | offered for an element of that diagram |
| no target, other content between the markers | not offered |
| a code, picture or text target | not offered |
| an element of a diagram outside the markers | not offered |
| a thread that is orphaned | not offered |
| a picked element that already has a thread | not offered: the click opens that thread |

The rank written counts the diagrams between the two markers.

### Scenario S4 (refusal): A refused retarget

| Retarget sent | Outcome |
| --- | --- |
| the element does not stand at its positions in a diagram between the markers, written there or read from the file it names | nothing is written, "The document changed meanwhile. Try again." |
| a thread with a code, picture or text target | nothing is written, the reason of SwRS-MDOKFSTUDIO-REVIEW-064 |
| any other state SwRS-MDOKFSTUDIO-REVIEW-064 refuses | nothing is written, its reason |

### Scenario S5 (boundary): The answer of the editor

- GIVEN **Set target** was pressed, with a reply typed in the popover
- WHEN the answer is awaited, refused, or not given within 15 seconds
- THEN the button is disabled while it is awaited, a refusal shows its reason and no answer shows "No answer from the editor. Nothing changed here: try again."
- AND the typed reply is kept
- AND the next press elsewhere takes the reason away

### Verification notes

- Method: test. `test/page/diagramPickInChromium.test.ts` (S1, S3, S5), `test/session/diagramCreate.test.ts` and `test/session/diagramFileComments.test.ts` (S2 to S4), `test/session/plantUmlComments.test.ts` (S2, S4), `test/page/plantUmlPickInChromium.test.ts` (S1),
  `test/visual/diagramPickScenarios.ts` (S1) and `test/integration/realInput/diagramPick.ts` (S1, in VS Code).
- Criteria: Each accepted **Set target** changes the `<target>` element alone, and each refused one leaves the
  document byte for byte.

### Related requirements

- SwRS-MDOKFSTUDIO-REVIEW-091: picking an element.
- SwRS-MDOKFSTUDIO-REVIEW-062 to SwRS-MDOKFSTUDIO-REVIEW-064: the same button and rules for a passage of code.
- SwRS-MDOKFSTUDIO-REVIEW-010: a click on an element that has a thread.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-REVIEW-002](../../strs/review/StRS-MDOKFSTUDIO-REVIEW-002.md): A reviewer comments, replies, resolves and deletes, losing no comment
<!-- okf:links:end -->
