---
type: StRS
id: StRS-MDOKFSTUDIO-REVIEW-003
uuid: a6b5f604-90b3-45a7-b1a7-fe6a936a0f05
title: Review threads follow edits and renames of the document
description: When the text of a document changes or the document is renamed or
  moved, Markdown OKF Studio SHALL keep each review thread on its passage, a
  thread of the document through its markers and a thread of a comments file
  through its quoted text, and move the comments file along with the document.
project: markdown-okf-schema-studio
scope: review
req_lifecycle: proposed
status: stable
origin: native
tier: StRS
derives_from: []
scenarios:
- id: S1
  title: Keep a thread on its text while the document changes
- id: S2
  title: Rename a document
user_need: A reviewer needs to find a discussion on its text after the author
  edited the document around it, and to keep the comments when the author
  renames the document, so that ordinary edits never detach a discussion.
derived_by:
- SwRS-MDOKFSTUDIO-REVIEW-019
- SwRS-MDOKFSTUDIO-REVIEW-020
- SwRS-MDOKFSTUDIO-REVIEW-021
- SwRS-MDOKFSTUDIO-REVIEW-022
- SwRS-MDOKFSTUDIO-REVIEW-023
- SwRS-MDOKFSTUDIO-REVIEW-039
- SwRS-MDOKFSTUDIO-REVIEW-047
depends_on:
- SwRS-MDOKFSTUDIO-EDIT-009
default_owner_email: gaetan@xeberon.net
tested_in_files:
- test/walks/review.test.ts
accepted_in_files:
- test/integration/commentAnchors.test.ts
---

## Review threads follow edits and renames of the document

### Normative behavior

When the text of a document changes or the document is renamed or moved, Markdown OKF Studio SHALL
keep each review thread on its passage, a thread of the document through its markers and a thread of
a comments file through its quoted text, and move the comments file along with the document.

### Preserved stakeholder intent

A reviewer needs to find a discussion on its text after the author edited the document around it,
and to keep the comments when the author renames the document, so that ordinary edits never detach a
discussion.

### Rationale and constraints

- A thread of the document travels with its markers: nothing about it is recorded elsewhere.
- A thread of a comments file follows typing at once in memory; neither typing nor a save writes the comments file.
- The comments file is never created by this follow-up.
- Nothing is overwritten on a rename: when a comments file already exists under the new name, the old one stays and a warning says so.

### Use case diagram

```mermaid
stateDiagram-v2
    [*] --> Anchored: the thread sits on its passage
    Anchored --> Anchored: edits keep the markers around the passage
    Anchored --> Shifted: edits move the lines of a comments file thread in memory
    Shifted --> Anchored: the quote is found at another place
    Anchored --> Orphaned: the markers or the quote are gone
    Orphaned --> Anchored: they come back
    Anchored --> Renamed: the document is renamed or moved
    Renamed --> Anchored: the comments file follows unless the new name is taken
```

### Main paths

#### Path S1: Keep a thread on its text while the document changes

1. The text of a document with review threads changes
   - SwRS-MDOKFSTUDIO-REVIEW-047: a thread of the document is read again between its markers
   - Option SwRS-MDOKFSTUDIO-REVIEW-019 (nominal): lines inserted or removed above a comments file thread move its stored lines in memory
   - Option SwRS-MDOKFSTUDIO-REVIEW-020 (nominal): a quote found at one other place is followed by its thread
   - Option SwRS-MDOKFSTUDIO-REVIEW-021 (nominal): a slightly changed quote is followed by a bounded fuzzy search
   - Option SwRS-MDOKFSTUDIO-REVIEW-020 (nominal): a deleted quote orphans the thread and it keeps its lines
2. The threads sit on their passages
   - SwRS-MDOKFSTUDIO-REVIEW-022: a save of the document writes no comments file
3. The comments file is unchanged

#### Path S2: Rename a document

1. A document is renamed or moved
   - SwRS-MDOKFSTUDIO-REVIEW-023: its comments file is renamed to the new name
   - Option SwRS-MDOKFSTUDIO-REVIEW-023 (refusal): a rename never overwrites a comments file
2. The comments file follows the document

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derived by:
  - [SwRS-MDOKFSTUDIO-REVIEW-019](../../swrs/review/SwRS-MDOKFSTUDIO-REVIEW-019.md): Edits move the stored lines of a thread in memory only
  - [SwRS-MDOKFSTUDIO-REVIEW-020](../../swrs/review/SwRS-MDOKFSTUDIO-REVIEW-020.md): A thread follows its quote in the plain text or is orphaned
  - [SwRS-MDOKFSTUDIO-REVIEW-021](../../swrs/review/SwRS-MDOKFSTUDIO-REVIEW-021.md): A slightly changed quote is followed by a bounded fuzzy search
  - [SwRS-MDOKFSTUDIO-REVIEW-022](../../swrs/review/SwRS-MDOKFSTUDIO-REVIEW-022.md): A comments file is never written when the document is saved
  - [SwRS-MDOKFSTUDIO-REVIEW-023](../../swrs/review/SwRS-MDOKFSTUDIO-REVIEW-023.md): A renamed document takes its comments file along
  - [SwRS-MDOKFSTUDIO-REVIEW-039](../../swrs/review/SwRS-MDOKFSTUDIO-REVIEW-039.md): An orphaned thread whose quote returns is placed again
  - [SwRS-MDOKFSTUDIO-REVIEW-047](../../swrs/review/SwRS-MDOKFSTUDIO-REVIEW-047.md): A document thread is posted anchored or orphaned with its reason
- Depends on:
  - [SwRS-MDOKFSTUDIO-EDIT-009](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-009.md): One edit at a time: an open editor blocks competing actions
<!-- okf:links:end -->
