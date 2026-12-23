---
type: SwRS
id: SwRS-MDOKFSTUDIO-REVIEW-060
uuid: b976c012-e3ad-44a0-a4fb-97a726098c35
title: A thread whose code target is not found badges its code block
description: When the preview shows an anchored thread whose code target is not
  found, the page SHALL badge the code block the target names, else the whole
  commented block, and show above the messages of its popover that the commented
  passage is no longer in this code block.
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
  title: The page is told where the passage is
- id: S2
  title: A passage that is not found
- id: S3
  title: The code block is gone
- id: S4
  title: A new target ends the report
annotation_exemption: false
exemption_reason:
default_owner_email: gaetan@xeberon.net
derived_by: []
implemented_in_files:
- src/page/modules/commentPlan.ts
- src/page/modules/commentPopoverView.ts
- src/session/features/documentComments.ts
tested_in_files:
- test/integration/commentWrite.test.ts
- test/page/commentHighlightBlocksInChromium.test.ts
- test/page/modules/commentCodeTargets.test.ts
- test/page/modules/commentDocumentThreads.test.ts
- test/session/codeTargetComments.test.ts
- test/session/retargetComments.test.ts
- test/visual/scenarioDefinitions2.ts
---

## A thread whose code target is not found badges its code block

### Normative behavior

When the preview shows an anchored thread whose code target is not found, the page SHALL badge the
code block the target names, else the whole commented block, and show above the messages of its
popover that the commented passage is no longer in this code block.

### Scenario S1 (nominal): The page is told where the passage is

| Thread with a code target | Posted to the page |
| --- | --- |
| the passage is found, at its stored start or elsewhere in its block | the block rank and the range of the passage in the block |
| the passage is not found | the block rank and `targetNotFound`, the thread anchored |

### Scenario S2 (nominal): A passage that is not found

- GIVEN markers around a note that holds a code block whose commented passage is gone
- WHEN the page shows the threads
- THEN the badge stands beside that code block, not on the note, and no Orphaned comments entry shows
- AND the popover shows "Target not found: the commented passage is no longer in this code block." above the messages

### Scenario S3 (boundary): The code block is gone

- GIVEN a thread with a code target whose markers surround no code block any more
- WHEN the page shows the threads
- THEN the whole block between the markers shows the badge, and its popover shows the same line
- GIVEN a thread with a code target whose markers surround code blocks, none of the rank the target names
- WHEN the page shows the threads
- THEN the badge stands beside the first of those code blocks, the block is not highlighted, and its popover shows the same line

### Scenario S4 (nominal): A new target ends the report

- GIVEN a thread whose code target is not found
- WHEN the reader gives it a new passage with Set target and the host writes it
- THEN the threads posted again hold the new passage with no missing target, and the badge and the line are gone

### Verification notes

- Method: test. `test/page/modules/commentCodeTargets.test.ts` (the badge and the popover) and `test/session/codeTargetComments.test.ts` (the posted threads); visual scenarios on `test/visual/fixtures/45-review-threads.md`.
- Method: test. `test/session/retargetComments.test.ts` and `test/integration/realInput/codeRetarget.ts` (a new target ends the report).
- Criteria: One badge at the stated place, the stated line in the popover, and no orphan entry.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-REVIEW-002](../../strs/review/StRS-MDOKFSTUDIO-REVIEW-002.md): A reviewer comments, replies, resolves and deletes, losing no comment
<!-- okf:links:end -->
