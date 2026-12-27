---
type: SwRS
id: SwRS-MDOKFSTUDIO-REVIEW-023
uuid: b16efe6d-5546-4bdc-b119-329ec6042883
title: A renamed document takes its comments file along
description: When a document is renamed or moved, Markdown OKF Studio SHALL
  rename its comments file to the new name and set the document name inside it,
  and leave every comments file where it is, never overwriting one, when the
  move is not safe.
project: markdown-okf-schema-studio
scope: review
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-REVIEW-003
depends_on: []
scenarios:
- id: S1
  title: Rename
- id: S2
  title: Move to another folder
- id: S3
  title: A rename never overwrites a comments file
- id: S4
  title: A comments file that names another document
- id: S5
  title: Own document
- id: S6
  title: Renames that move nothing
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/session/features/comments.ts
tested_in_files:
- test/integration/commentAnchors.test.ts
- test/session/reviewReqComments.requirements.test.ts
default_owner_email: gaetan@xeberon.net
---

## A renamed document takes its comments file along

### Normative behavior

When a document is renamed or moved, Markdown OKF Studio SHALL rename its comments file to the new
name and set the document name inside it, and leave every comments file where it is, never
overwriting one, when the move is not safe.

### Scenario S1 (nominal): Rename

- GIVEN move-me.md with move-me.comments.json holding thread m1
- WHEN the document is renamed to moved.md
- THEN moved.comments.json exists with the thread m1 and move-me.comments.json is gone

### Scenario S2 (nominal): Move to another folder

- GIVEN the same document moved to another folder
- WHEN the move happens
- THEN the comments file moves with it

### Scenario S3 (refusal): A rename never overwrites a comments file

| Input | Outcome |
| --- | --- |
| keep.md renamed to target2.md while target2.comments.json exists | Both comments files keep their content and the warning "The review comments of {old} stay in {file}: {reason}" says target2.comments.json already exists |
| The old comments file is not valid | The file stays under its old name and the same warning gives the reason |
| The old comments file is open with unsaved changes | The file stays under its old name and the same warning gives the reason |

### Scenario S4 (refusal): A comments file that names another document

- GIVEN move-me.comments.json whose document field says other.md
- WHEN move-me.md is renamed
- THEN the file stays and no warning is shown

### Scenario S5 (nominal): Own document

- GIVEN a comments file whose document field names the renamed document
- WHEN the document is renamed
- THEN the file moves

### Scenario S6 (boundary): Renames that move nothing

| Input | Outcome |
| --- | --- |
| A folder is renamed | No comments file is moved |
| A file named x.comments.json is renamed | Nothing is moved |
| A file that is not local is renamed | No comments file is moved |

### Verification notes

- Method: test/integration/commentAnchors.test.ts (rename moves the comments file and keeps thread m1; target exists: both files kept). The invalid and unsaved cases and the warning texts are untested.
- Method: test/session/reviewReqComments.requirements.test.ts: `a comments file that names another document stays where it is, without a warning` (names another document, and its own document); `a document moved to another folder takes its comments file there` (move to another folder); `a folder, a comments file itself and a file that is not local move no comments file` (renames that move nothing).
- Criteria: The new file names the new document and the old file does not exist; no comments file is overwritten and the old file stays under its name; moveSidecars continues silently when a valid file names another document, and continues without a rename for a folder, a comments file and a non-local file.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-REVIEW-003](../../strs/review/StRS-MDOKFSTUDIO-REVIEW-003.md): Review threads follow edits and renames of the document
<!-- okf:links:end -->
