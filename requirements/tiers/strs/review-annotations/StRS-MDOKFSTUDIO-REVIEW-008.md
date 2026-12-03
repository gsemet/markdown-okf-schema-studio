---
type: StRS
id: StRS-MDOKFSTUDIO-REVIEW-008
uuid: a6b5f604-90b3-45a7-b1a7-fe6a936a0f05
title: Review threads follow edits and renames of the document
description: "When the text of a document changes or the document is renamed or moved,
  the Studio SHALL keep each review thread on its passage, a thread of the document
  through its markers and a thread of a comments file by following its quoted text,
  and move the comments file along with the document."
project: markdown-okf-schema-studio
scope: review-annotations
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
user_need: As a reviewer, I find a discussion on its text after the author
  edited the document around it, and I keep my comments when the author renames
  the document.
derived_by:
- SwRS-MDOKFSTUDIO-REVIEW-094
- SwRS-MDOKFSTUDIO-REVIEW-100
- SwRS-MDOKFSTUDIO-REVIEW-101
- SwRS-MDOKFSTUDIO-REVIEW-107
- SwRS-MDOKFSTUDIO-REVIEW-119
- SwRS-MDOKFSTUDIO-REVIEW-125
- SwRS-MDOKFSTUDIO-REVIEW-219
- SwRS-MDOKFSTUDIO-REVIEW-227
depends_on:
- SwRS-MDOKFSTUDIO-BLOCK-041
default_owner_email: gaetan@xeberon.net
---

## Review threads follow edits and renames of the document

### Normative behavior

When the text of a document changes or the document is renamed or moved, the Studio SHALL keep each review thread on its passage, a thread of the document through its markers and a thread of a comments file by following its quoted text, and move the comments file along with the document.

### Preserved stakeholder intent

As a reviewer, I find a discussion on its text after the author edited the document around it, and I keep my comments when the author renames the document.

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
   - SwRS-MDOKFSTUDIO-REVIEW-227: a thread of the document is read again between its markers
   - Option SwRS-MDOKFSTUDIO-REVIEW-094 (nominal): lines inserted or removed above a comments file thread move its stored lines in memory
   - Option SwRS-MDOKFSTUDIO-REVIEW-100 (nominal): a quote found at one other place is followed by its thread
   - Option SwRS-MDOKFSTUDIO-REVIEW-107 (nominal): a slightly changed quote is followed by a bounded fuzzy search
   - Option SwRS-MDOKFSTUDIO-REVIEW-100 (nominal): a deleted quote orphans the thread and it keeps its lines
2. The threads sit on their passages
   - SwRS-MDOKFSTUDIO-REVIEW-119: a save of the document writes no comments file
3. The comments file is unchanged

#### Path S2: Rename a document

1. A document is renamed or moved
   - SwRS-MDOKFSTUDIO-REVIEW-125: its comments file is renamed to the new name
   - Option SwRS-MDOKFSTUDIO-REVIEW-125 (refusal): a rename never overwrites a comments file
2. The comments file follows the document

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derived by:
  - [SwRS-MDOKFSTUDIO-REVIEW-094](../../swrs/review-annotations/SwRS-MDOKFSTUDIO-REVIEW-094.md): Edits move the stored lines of a thread in memory and write nothing to its file
  - [SwRS-MDOKFSTUDIO-REVIEW-100](../../swrs/review-annotations/SwRS-MDOKFSTUDIO-REVIEW-100.md): A thread follows its quote in the plain text, narrowed by its context, or is orphaned and keeps its lines
  - [SwRS-MDOKFSTUDIO-REVIEW-101](../../swrs/review-annotations/SwRS-MDOKFSTUDIO-REVIEW-101.md): A thread whose quote is gone or ambiguous is orphaned and keeps its lines
  - [SwRS-MDOKFSTUDIO-REVIEW-107](../../swrs/review-annotations/SwRS-MDOKFSTUDIO-REVIEW-107.md): A slightly changed quote is followed by a bounded fuzzy search
  - [SwRS-MDOKFSTUDIO-REVIEW-119](../../swrs/review-annotations/SwRS-MDOKFSTUDIO-REVIEW-119.md): A comments file is never written when the document is saved
  - [SwRS-MDOKFSTUDIO-REVIEW-125](../../swrs/review-annotations/SwRS-MDOKFSTUDIO-REVIEW-125.md): A renamed document takes its review comments file along
  - [SwRS-MDOKFSTUDIO-REVIEW-219](../../swrs/review-annotations/SwRS-MDOKFSTUDIO-REVIEW-219.md): An orphaned thread whose quote returns is placed again
  - [SwRS-MDOKFSTUDIO-REVIEW-227](../../swrs/review-annotations/SwRS-MDOKFSTUDIO-REVIEW-227.md): A thread of the document is posted anchored or orphaned with its reason
- Depends on:
  - [SwRS-MDOKFSTUDIO-BLOCK-041](../../swrs/block-editing/SwRS-MDOKFSTUDIO-BLOCK-041.md): One edit at a time: an open editor blocks other edits, opens and refreshes
<!-- okf:links:end -->
