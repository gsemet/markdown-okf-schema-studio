---
type: SwRS
id: SwRS-MDOKFSTUDIO-REVIEW-238
uuid: c54e7915-7f99-4c9b-a4af-1ff3d6142297
title: A code target is found again at its stored start, else at the nearest
  occurrence
description: When the extension reads an anchored review thread with a code
  target, it SHALL take as its passage the stored text at the stored start in
  the code block the target names, else the occurrence of that text nearest to
  the stored start in that block, else none, and SHALL leave the stored target
  unchanged.
project: markdown-okf-schema-studio
scope: review-annotations
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-REVIEW-003
- StRS-MDOKFSTUDIO-REVIEW-015
scenarios:
- id: S1
  title: The text at its stored start
- id: S2
  title: The text moved inside its block
- id: S3
  title: The text is not in its block
- id: S4
  title: The rank of the code block
- id: S5
  title: An orphaned thread
annotation_exemption: false
exemption_reason:
default_owner_email: gaetan@xeberon.net
derived_by: []
implemented_in_files:
- src/core/comments/codeTarget.ts
- src/core/comments/inFileSource.ts
tested_in_files:
- test/core/comments/codeTarget.test.ts
- test/integration/commentWrite.test.ts
- test/session/codeTargetComments.test.ts
---

## A code target is found again at its stored start, else at the nearest occurrence

### Normative behavior

When the extension reads an anchored review thread with a code target, it SHALL take as its passage the stored text at the stored start in the code block the target names, else the occurrence of that text nearest to the stored start in that block, else none, and SHALL leave the stored target unchanged.

### Scenario S1 (nominal): The text at its stored start

- GIVEN a thread with a code target whose text stands at the stored start of the named code block
- WHEN the document is read
- THEN that is its passage, even when the same text appears elsewhere in the block

### Scenario S2 (boundary): The text moved inside its block

| Occurrences in the named block | Passage taken |
| --- | --- |
| one, elsewhere than the stored start | that one |
| several | the nearest to the stored start, the distance counted in code points |
| two at the same distance | the one after the stored start |

### Scenario S3 (refusal): The text is not in its block

- GIVEN a thread whose target text is no longer in the named code block, or whose named code block is gone
- WHEN the document is read
- THEN the thread has no passage, stays anchored on its block, and its stored target is unchanged

### Scenario S4 (boundary): The rank of the code block

| Given | Outcome |
| --- | --- |
| fenced code, indented code, `{code}`, `{code-block}`, `{sourcecode}` and `{code-cell}` between the markers | each counts in the rank, in the order the page shows them, in a list, a quote, a note, a dropdown, tabs, a grid, a card, a table or a footnote too |
| a diagram, math or a `{literalinclude}` between the markers | it does not count |
| the same text in a code block outside the markers | never taken |
| a rank past the last code block between the markers | not found |

### Scenario S5 (boundary): An orphaned thread

- GIVEN a thread with a code target whose markers are missing or broken
- WHEN the document is read
- THEN it is orphaned with its reason and no passage is searched

### Verification notes

- Method: test. `test/core/comments/codeTarget.test.ts` (every scenario) and `test/session/codeTargetComments.test.ts` (a moved passage as posted to the page).
- Criteria: The passage of each row, and no read changes the document.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-REVIEW-003](../../strs/review-annotations/StRS-MDOKFSTUDIO-REVIEW-003.md): A reviewer comments, replies, resolves and deletes, and no comment is lost
  - [StRS-MDOKFSTUDIO-REVIEW-015](../../strs/review-annotations/StRS-MDOKFSTUDIO-REVIEW-015.md): A writer keeps a discussion in the Markdown source and answers it from the preview
<!-- okf:links:end -->
