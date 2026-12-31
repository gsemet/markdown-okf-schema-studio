---
type: SwRS
id: SwRS-MDOKFSTUDIO-REVIEW-090
uuid: bac6bec3-2cf2-4420-ae09-535173149085
title: A commented element that is not there is told, not lost
description: When the element of a diagram thread is not found or not drawn, the
  page SHALL keep the thread on its markers with a badge and tell in its popover
  that the commented element is no longer in this diagram, without listing the
  thread as orphaned.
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
  title: The element is not in the source
- id: S2
  title: The diagram fails to draw
- id: S3
  title: The drawing does not hold the element
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/page/modules/commentPlan.ts
- src/page/modules/commentPopoverView.ts
- src/page/modules/diagramOverlay.ts
- src/session/features/documentComments.ts
tested_in_files:
- test/page/diagramElementsInChromium.test.ts
- test/page/diagramPickInChromium.test.ts
- test/page/modules/commentDiagramTargets.test.ts
- test/page/plantUmlDrawnByHostInChromium.test.ts
- test/session/diagramComments.test.ts
default_owner_email: gaetan@xeberon.net
---

## A commented element that is not there is told, not lost

### Normative behavior

When the element of a diagram thread is not found or not drawn, the page SHALL keep the thread on its markers with a badge and tell in its popover that the commented element is no longer in this diagram, without listing the thread as orphaned.

### Scenario S1 (nominal): The element is not in the source

| Diagrams between the markers | Badge |
| --- | --- |
| one of the stored rank | below that diagram |
| none of the stored rank | below the first one |
| none | on the block of the thread |

A diagram file that cannot be read keeps its rank: the badge of a thread on one of its elements stands below the message shown in its place.

- AND the popover of the badge shows "Target not found: the commented element is no longer in this diagram." above the comments
- AND the thread is not listed in the Orphaned comments box

### Scenario S2 (failure): The diagram fails to draw

- GIVEN a thread whose element is in the source of a diagram that fails to draw, or that is not available (PlantUML where the settings or the host keep it from being drawn, a source too large, an include it cannot follow)
- WHEN the page shows it
- THEN the thread has a badge below the diagram and its popover shows the line; a diagram not drawn yet gets neither

### Scenario S3 (boundary): The drawing does not hold the element

- GIVEN a drawing that holds no element, or two elements, of the name of the commented one, or one that ties to none (SwRS-MDOKFSTUDIO-REVIEW-089 S5), as that of a PlantUML JAR without the element information; the two drawings of a sequence participant are one element
- WHEN the page shows the thread
- THEN there is no highlight, and the thread has a badge below the diagram whose popover shows the line

### Verification notes

- Method: test. `test/page/modules/commentDiagramTargets.test.ts` (S1, S2), `test/session/diagramComments.test.ts` (S1) and `test/page/diagramElementsInChromium.test.ts` (S1 to S3) and `test/page/plantUmlDrawnByHostInChromium.test.ts` (S2, S3) and `test/page/plantUmlFileInChromium.test.ts` (S2).
- Criteria: Each row gives its badge and line; no case lists the thread as orphaned or changes the document.

### Related requirements

- SwRS-MDOKFSTUDIO-REVIEW-047: the thread is posted anchored.
- SwRS-MDOKFSTUDIO-REVIEW-060 and SwRS-MDOKFSTUDIO-REVIEW-071: the same for a passage of code and a picture.
- SwRS-MDOKFSTUDIO-REVIEW-089: the highlight of a found element.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-REVIEW-002](../../strs/review/StRS-MDOKFSTUDIO-REVIEW-002.md): A reviewer comments, replies, resolves and deletes, losing no comment
<!-- okf:links:end -->
