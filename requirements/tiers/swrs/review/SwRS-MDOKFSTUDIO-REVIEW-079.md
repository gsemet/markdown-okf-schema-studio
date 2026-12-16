---
type: SwRS
id: SwRS-MDOKFSTUDIO-REVIEW-079
uuid: b0f873b3-e9a7-4c53-9a70-6c6f0f4c8f0f
title: Changes of one comments file run in turn and are written in one step
description: When the host changes a review comments file, Markdown OKF Studio
  SHALL run the changes of that file one after another on its latest content,
  write each through a temporary file renamed onto it, and never write into a
  comments file that is a symbolic link.
project: markdown-okf-schema-studio
scope: review
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-REVIEW-002
relates_to:
- SwRS-MDOKFSTUDIO-REVIEW-015
scenarios:
- id: S1
  title: Changes of one file run one after another
- id: S2
  title: A refused change does not stop the queue
- id: S3
  title: A write replaces the file in one step
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/comments/commentStore.ts
tested_in_files:
- test/core/comments/commentEditing.test.ts
- test/core/comments/reviewReq.requirements.test.ts
- test/host-vscode/fileRename.test.ts
- test/integration/commentWrite.test.ts
- test/node-services/nodeServices.test.ts
- test/session/documentComments.requirements.test.ts
default_owner_email: gaetan@xeberon.net
---

## Changes of one comments file run in turn and are written in one step

### Normative behavior

When the host changes a review comments file, Markdown OKF Studio SHALL run the changes of that file
one after another on its latest content, write each through a temporary file renamed onto it, and
never write into a comments file that is a symbolic link.

### Scenario S1 (nominal): Changes of one file run one after another

| Input | Outcome |
| --- | --- |
| Two changes of one comments file queued at the same moment | The file holds the result of both |
| A removal and a rename of the file queued together | The same per-file queue runs them, each on the latest file |

### Scenario S2 (refusal): A refused change does not stop the queue

- GIVEN a refused change followed by a valid one for the same comments file
- WHEN both are handled
- THEN the valid change is written

### Scenario S3 (nominal): A write replaces the file in one step

- GIVEN a valid change to a comments file that is not a symbolic link
- WHEN the host writes it
- THEN the text is written to a temporary file in the same folder and renamed onto the comments file
- AND a failed write or rename removes the temporary file and leaves the comments file as it was

### Verification notes

- Method: test/node-services/nodeServices.test.ts, `the Node file system reports a link itself, a dangling one included, and not a missing path`.
- Method: test/core/comments/commentEditing.test.ts, unit tests `T43: two quick creates never lose one (per-file queue: read latest, apply, write)`, `T43: a create and a reply queued together both land` and `T44: resolve and delete go through the same per-file queue as create` (Changes of one file run one after another), `T43: an invalid existing file is never overwritten, and a refusal does not stop the queue` (A refused change does not stop the queue), `S-04: a write goes to a temporary file and is renamed onto the comments file; a failed rename leaves no temporary file` (A write replaces the file in one step).
- Criteria: Two changes queued together both land, a refused change does not stop the next one, a failed write leaves no temporary file and the comments file as it was, and a comments file that is a symbolic link is never written.
- Detail: The refusal reasons of a change are in SwRS-MDOKFSTUDIO-REVIEW-015.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-REVIEW-002](../../strs/review/StRS-MDOKFSTUDIO-REVIEW-002.md): A reviewer comments, replies, resolves and deletes, losing no comment
- Relates to:
  - [SwRS-MDOKFSTUDIO-REVIEW-015](SwRS-MDOKFSTUDIO-REVIEW-015.md): The host writes a new comment into the document
<!-- okf:links:end -->
