---
type: SwRS
id: SwRS-MDOKFSTUDIO-REVIEW-239
uuid: 8cf806ae-ee9c-441a-ae53-e763e43f301c
title: The passage of a code target is highlighted and opens its thread
description: When the preview shows a thread whose code target is found, it
  SHALL highlight exactly the characters of that passage in the code block,
  without changing the text of the block, and a click on the highlight SHALL
  open the thread.
project: markdown-okf-schema-studio
scope: review-annotations
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-REVIEW-003
scenarios:
- id: S1
  title: The exact characters are highlighted
- id: S2
  title: Only the code block of the target
- id: S3
  title: A passage already highlighted
annotation_exemption: false
exemption_reason:
default_owner_email: gaetan@xeberon.net
derived_by: []
implemented_in_files:
- src/core/preview/styles/codeBlockStyles.ts
- src/page/modules/commentPlan.ts
tested_in_files:
- test/core/preview/codeBlockStyles.test.ts
- test/page/modules/commentCodeTargets.test.ts
- test/visual/scenarioDefinitions2.ts
---

## The passage of a code target is highlighted and opens its thread

### Normative behavior

When the preview shows a thread whose code target is found, it SHALL highlight exactly the characters of that passage in the code block, without changing the text of the block, and a click on the highlight SHALL open the thread.

### Scenario S1 (nominal): The exact characters are highlighted

- GIVEN a highlighted code block and a thread whose passage runs over several tokens and lines
- WHEN the page shows the threads
- THEN exactly the characters of the passage are highlighted, the block shows no badge, and its text reads as before
- AND a click on the highlight opens the thread popover
- AND removing the thread removes the highlight and leaves the text as it was
- AND the highlighted characters keep a contrast of at least 4.5:1 with the highlight, on a dark and on a light code background

### Scenario S2 (boundary): Only the code block of the target

- GIVEN markers around a note that holds a paragraph and two code blocks with the same text
- WHEN a thread targets a passage of the second code block
- THEN only that passage of the second block is highlighted, no other text of the note

### Scenario S3 (boundary): A passage already highlighted

- GIVEN two threads on one code block, the passage of the second wholly inside the passage of the first
- WHEN the page shows the threads
- THEN the first is highlighted and the second shows a badge on the code block, with no "Target not found" line

### Verification notes

- Method: test. `test/page/modules/commentCodeTargets.test.ts`, `test/core/preview/codeBlockStyles.test.ts` (contrast); visual scenarios on `test/visual/fixtures/45-review-threads.md`.
- Criteria: The text of the highlighted elements is the passage, the text content of the code block is unchanged, and each code colour reaches 4.5:1 on the highlight tint.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-REVIEW-003](../../strs/review-annotations/StRS-MDOKFSTUDIO-REVIEW-003.md): A reviewer comments, replies, resolves and deletes, and no comment is lost
<!-- okf:links:end -->
