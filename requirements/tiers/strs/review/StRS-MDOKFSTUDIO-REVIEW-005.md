---
type: StRS
id: StRS-MDOKFSTUDIO-REVIEW-005
uuid: 3016ea7c-45cb-4985-b22a-62c27fcd6351
title: A writer keeps a discussion in the source and answers it on the page
description: When a writer presses Thread in a block editor, Markdown OKF Studio
  SHALL insert a thread around the block, show an existing inline thread comment
  as a chip that opens into its messages with Reply and Delete, and refuse a
  reply or a deletion while an edit is open, telling the writer to save or
  cancel first.
project: markdown-okf-schema-studio
scope: review
req_lifecycle: approved
status: stable
approved_by: gaetan@xeberon.net
approved_at: '2026-12-17T22:30:00+01:00'
verified:
  by: human:gaetan@xeberon.net
  at: '2026-12-17T22:30:00+01:00'
origin: native
tier: StRS
derives_from: []
depends_on:
- SwRS-MDOKFSTUDIO-EDIT-013
scenarios:
- id: S1
  title: Reply to an inline thread
- id: S2
  title: Delete an inline thread
- id: S3
  title: Start a discussion from a block editor
user_need: A writer needs to keep a discussion in the file itself and answer it
  where it is read, and never to have a thread change collide with the text
  being typed, so that a discussion stays with its document.
derived_by:
- SwRS-MDOKFSTUDIO-EDIT-092
- SwRS-MDOKFSTUDIO-REVIEW-029
- SwRS-MDOKFSTUDIO-REVIEW-030
- SwRS-MDOKFSTUDIO-REVIEW-031
- SwRS-MDOKFSTUDIO-REVIEW-032
- SwRS-MDOKFSTUDIO-REVIEW-045
- SwRS-MDOKFSTUDIO-REVIEW-046
- SwRS-MDOKFSTUDIO-REVIEW-050
- SwRS-MDOKFSTUDIO-REVIEW-055
- SwRS-MDOKFSTUDIO-REVIEW-057
- SwRS-MDOKFSTUDIO-REVIEW-058
- SwRS-MDOKFSTUDIO-REVIEW-087
- SwRS-MDOKFSTUDIO-REVIEW-088
default_owner_email: gaetan@xeberon.net
tested_in_files:
- test/walks/review.test.ts
accepted_in_files:
- test/integration/acceptance/review-annotations.acceptance.ts
---

## A writer keeps a discussion in the source and answers it on the page

### Normative behavior

When a writer presses Thread in a block editor, Markdown OKF Studio SHALL insert a thread around the
block, show an existing inline thread comment as a chip that opens into its messages with Reply and
Delete, and refuse a reply or a deletion while an edit is open, telling the writer to save or cancel
first.

### Preserved stakeholder intent

A writer needs to keep a discussion in the file itself and answer it where it is read, and never to
have a thread change collide with the text being typed, so that a discussion stays with its
document.

### Rationale and constraints

- Thread starts a discussion as hidden markers around the block and a hidden thread block; the discussion is then read and answered on the highlighted passage.
- Existing inline thread comments stay as they are: shown, answered and deleted, never converted.
- Only the lines of the thread change, in one undo step, and the line breaks of the document are kept.
- Every preview offers the thread controls, Restricted Mode and a file outside the workspace included; a file that VS Code holds read-only is not changed and the writer is told.
- The refusal under an open edit is made by the page first; the host refuses again when an edit of the Markdown is open on its side.
- The thread inserted by Thread is written in the COMMENT format, which the preview reads back; an existing inline thread comment keeps its own form.

### Use case diagram

```mermaid
sequenceDiagram
    actor Writer
    participant Page as Preview
    participant Host
    participant Doc as Document
    Writer->>Page: Thread in a block editor
    Page->>Doc: markers around the block and a thread block, on save
    Writer->>Page: click the thread chip
    Page-->>Writer: the thread opens
    Writer->>Page: Reply or Delete
    Page->>Host: the change
    alt an edit is open
        Host-->>Writer: save or cancel the edit first
    else
        Host->>Doc: change only the thread lines
    end
```

### Main paths

#### Path S1: Reply to an inline thread

1. A document holds an inline THREAD comment
   - SwRS-MDOKFSTUDIO-REVIEW-029: the renderer writes a green chip with a label, and the open thread lists one entry for each message
2. The thread chip is open with its messages
   - SwRS-MDOKFSTUDIO-REVIEW-030: the reader types in the Reply area and presses Reply, and the trimmed text goes to the host with the source lines of the thread
   - Option SwRS-MDOKFSTUDIO-REVIEW-030 (refusal): the host refuses the change
3. The reply is sent with the lines of the thread
   - SwRS-MDOKFSTUDIO-REVIEW-031: the host appends the reply inside the thread comment under the author
   - Option SwRS-MDOKFSTUDIO-REVIEW-031 (refusal): lines that are not exactly one thread
4. The reply is in the thread comment

#### Path S2: Delete an inline thread

1. The thread chip is open with its messages
   - SwRS-MDOKFSTUDIO-REVIEW-030: the reader presses Delete thread, which asks no confirmation, and the delete goes to the host
2. The delete is sent with the lines of the thread
   - SwRS-MDOKFSTUDIO-REVIEW-032: the host removes the lines of the thread and one surrounding blank line
3. The thread is gone from the document

#### Path S3: Start a discussion from a block editor

1. A block editor is open
   - SwRS-MDOKFSTUDIO-EDIT-092: Thread surrounds the block with markers and writes a thread block with the author
   - Option SwRS-MDOKFSTUDIO-REVIEW-050 (refusal): Thread is not offered with the setting off
2. The editor holds the markers and the thread block
   - SwRS-MDOKFSTUDIO-REVIEW-045: the saved text reads back as one thread
3. The discussion is in the document

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derived by:
  - [SwRS-MDOKFSTUDIO-EDIT-092](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-092.md): The Thread button starts a comment thread around a block
  - [SwRS-MDOKFSTUDIO-REVIEW-029](../../swrs/review/SwRS-MDOKFSTUDIO-REVIEW-029.md): An inline thread comment shows as a thread chip with its messages
  - [SwRS-MDOKFSTUDIO-REVIEW-030](../../swrs/review/SwRS-MDOKFSTUDIO-REVIEW-030.md): An open inline thread offers Reply and Delete thread
  - [SwRS-MDOKFSTUDIO-REVIEW-031](../../swrs/review/SwRS-MDOKFSTUDIO-REVIEW-031.md): The host appends a valid reply inside the thread comment
  - [SwRS-MDOKFSTUDIO-REVIEW-032](../../swrs/review/SwRS-MDOKFSTUDIO-REVIEW-032.md): Deleting an inline thread removes whole lines
  - [SwRS-MDOKFSTUDIO-REVIEW-045](../../swrs/review/SwRS-MDOKFSTUDIO-REVIEW-045.md): Review threads of a Markdown source are markers and a thread block
  - [SwRS-MDOKFSTUDIO-REVIEW-046](../../swrs/review/SwRS-MDOKFSTUDIO-REVIEW-046.md): A new thread is written around its passage without changing the page
  - [SwRS-MDOKFSTUDIO-REVIEW-050](../../swrs/review/SwRS-MDOKFSTUDIO-REVIEW-050.md): With review comments off, no review comment is created or changed
  - [SwRS-MDOKFSTUDIO-REVIEW-055](../../swrs/review/SwRS-MDOKFSTUDIO-REVIEW-055.md): A start marker written in an old form moves to its place on save
  - [SwRS-MDOKFSTUDIO-REVIEW-057](../../swrs/review/SwRS-MDOKFSTUDIO-REVIEW-057.md): A thread block targets a passage of a code block
  - [SwRS-MDOKFSTUDIO-REVIEW-058](../../swrs/review/SwRS-MDOKFSTUDIO-REVIEW-058.md): A code target is found at its stored start, else at the nearest copy
  - [SwRS-MDOKFSTUDIO-REVIEW-087](../../swrs/review/SwRS-MDOKFSTUDIO-REVIEW-087.md): A thread can name an element of a diagram
  - [SwRS-MDOKFSTUDIO-REVIEW-088](../../swrs/review/SwRS-MDOKFSTUDIO-REVIEW-088.md): A commented element of a diagram is found again
- Depends on:
  - [SwRS-MDOKFSTUDIO-EDIT-013](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-013.md): A source edit made for the preview is one undo step and renders once
<!-- okf:links:end -->
