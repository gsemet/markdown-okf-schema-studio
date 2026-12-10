---
type: StRS
id: StRS-MDOKFSTUDIO-REVIEW-015
uuid: 3016ea7c-45cb-4985-b22a-62c27fcd6351
title: A writer keeps a discussion in the Markdown source and answers it from
  the preview
description: "The Studio SHALL insert a thread in the COMMENT format around the block
  when a writer presses Thread in a block editor, show an existing inline thread comment
  as a thread chip that opens into its messages and lets the writer reply to it or
  delete it, and refuse a reply or a deletion while an edit is open, telling the writer
  to save or cancel the edit first."
project: markdown-okf-schema-studio
scope: review-annotations
req_lifecycle: approved
status: stable
approved_by: gaetan@xeberon.net
approved_at: '2026-12-03T18:35:16+01:00'
verified:
  by: human:gaetan@xeberon.net
  at: '2026-12-03T18:35:16+01:00'
origin: native
tier: StRS
derives_from: []
depends_on:
- SwRS-MDOKFSTUDIO-BLOCK-058
scenarios:
- id: S1
  title: Reply to an inline thread
- id: S2
  title: Delete an inline thread
- id: S3
  title: Start a discussion from a block editor
user_need: As a writer, I keep a discussion in the file itself and answer it
  where I read it, and I never have a thread change collide with the text I am
  typing.
derived_by:
- SwRS-MDOKFSTUDIO-PALETTE-114
- SwRS-MDOKFSTUDIO-REVIEW-167
- SwRS-MDOKFSTUDIO-REVIEW-171
- SwRS-MDOKFSTUDIO-REVIEW-178
- SwRS-MDOKFSTUDIO-REVIEW-186
- SwRS-MDOKFSTUDIO-REVIEW-190
- SwRS-MDOKFSTUDIO-REVIEW-192
- SwRS-MDOKFSTUDIO-REVIEW-225
- SwRS-MDOKFSTUDIO-REVIEW-226
- SwRS-MDOKFSTUDIO-REVIEW-230
- SwRS-MDOKFSTUDIO-REVIEW-235
- SwRS-MDOKFSTUDIO-REVIEW-237
- SwRS-MDOKFSTUDIO-REVIEW-238
default_owner_email: gaetan@xeberon.net
---

## A writer keeps a discussion in the Markdown source and answers it from the preview

### Normative behavior

The Studio SHALL insert a thread in the COMMENT format around the block when a writer presses Thread in a block editor, show an existing inline thread comment as a thread chip that opens into its messages and lets the writer reply to it or delete it, and refuse a reply or a deletion while an edit is open, telling the writer to save or cancel the edit first.

### Preserved stakeholder intent

As a writer, I keep a discussion in the file itself and answer it where I read it, and I never have a thread change collide with the text I am typing.

### Rationale and constraints

- Thread starts a discussion as hidden markers around the block and a hidden thread block; the discussion is then read and answered on the highlighted passage.
- Existing inline thread comments stay as they are: shown, answered and deleted, never converted.
- Only the lines of the thread change, in one undo step, and the line breaks of the document are kept.
- Every preview offers the thread controls, Restricted Mode and a file outside the workspace included; a file that VS Code holds read-only is not changed and the writer is told.
- The refusal under an open edit is made by the page first; the host refuses again when an edit of the Markdown is open on its side.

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
   - SwRS-MDOKFSTUDIO-REVIEW-167: the renderer writes a green chip with a label, and the open thread lists one entry for each message
2. The thread chip is open with its messages
   - SwRS-MDOKFSTUDIO-REVIEW-171: the reader types in the Reply area and presses Reply, and the trimmed text goes to the host with the source lines of the thread
   - Option SwRS-MDOKFSTUDIO-REVIEW-171 (refusal): the host refuses the change
3. The reply is sent with the lines of the thread
   - SwRS-MDOKFSTUDIO-REVIEW-186: the host appends the reply inside the thread comment under the author
   - Option SwRS-MDOKFSTUDIO-REVIEW-186 (refusal): lines that are not exactly one thread
4. The reply is in the thread comment

#### Path S2: Delete an inline thread

1. The thread chip is open with its messages
   - SwRS-MDOKFSTUDIO-REVIEW-171: the reader presses Delete thread, which asks no confirmation, and the delete goes to the host
2. The delete is sent with the lines of the thread
   - SwRS-MDOKFSTUDIO-REVIEW-192: the host removes the lines of the thread and one surrounding blank line
3. The thread is gone from the document

#### Path S3: Start a discussion from a block editor

1. A block editor is open
   - SwRS-MDOKFSTUDIO-PALETTE-114: Thread surrounds the block with markers and writes a thread block with the author
   - Option SwRS-MDOKFSTUDIO-REVIEW-230 (refusal): Thread is not offered with the setting off
2. The editor holds the markers and the thread block
   - SwRS-MDOKFSTUDIO-REVIEW-225: the saved text reads back as one thread
3. The discussion is in the document

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derived by:
  - [SwRS-MDOKFSTUDIO-PALETTE-114](../../swrs/palette-slash/SwRS-MDOKFSTUDIO-PALETTE-114.md): Thread surrounds the block with thread markers and writes a thread block below it
  - [SwRS-MDOKFSTUDIO-REVIEW-167](../../swrs/review-annotations/SwRS-MDOKFSTUDIO-REVIEW-167.md): An inline THREAD comment shows as a thread chip with its messages
  - [SwRS-MDOKFSTUDIO-REVIEW-171](../../swrs/review-annotations/SwRS-MDOKFSTUDIO-REVIEW-171.md): An open inline thread offers Reply and Delete thread
  - [SwRS-MDOKFSTUDIO-REVIEW-178](../../swrs/review-annotations/SwRS-MDOKFSTUDIO-REVIEW-178.md): An inline thread change message carries valid lines and a non-blank text
  - [SwRS-MDOKFSTUDIO-REVIEW-186](../../swrs/review-annotations/SwRS-MDOKFSTUDIO-REVIEW-186.md): The host appends a valid reply inside the thread comment under the author
  - [SwRS-MDOKFSTUDIO-REVIEW-190](../../swrs/review-annotations/SwRS-MDOKFSTUDIO-REVIEW-190.md): An empty or too long reply is refused by the host
  - [SwRS-MDOKFSTUDIO-REVIEW-192](../../swrs/review-annotations/SwRS-MDOKFSTUDIO-REVIEW-192.md): Deleting an inline thread removes whole lines, and a malformed delete message changes nothing
  - [SwRS-MDOKFSTUDIO-REVIEW-225](../../swrs/review-annotations/SwRS-MDOKFSTUDIO-REVIEW-225.md): Review threads in a Markdown source are read from markers and a thread block
  - [SwRS-MDOKFSTUDIO-REVIEW-226](../../swrs/review-annotations/SwRS-MDOKFSTUDIO-REVIEW-226.md): A new thread is written around its passage without changing the rendered page
  - [SwRS-MDOKFSTUDIO-REVIEW-230](../../swrs/review-annotations/SwRS-MDOKFSTUDIO-REVIEW-230.md): With review comments turned off no review comment is created or changed
  - [SwRS-MDOKFSTUDIO-REVIEW-235](../../swrs/review-annotations/SwRS-MDOKFSTUDIO-REVIEW-235.md): A start marker written before a heading is moved after its # marks when the document is saved
  - [SwRS-MDOKFSTUDIO-REVIEW-237](../../swrs/review-annotations/SwRS-MDOKFSTUDIO-REVIEW-237.md): A thread block targets a passage of a code block with a target element
  - [SwRS-MDOKFSTUDIO-REVIEW-238](../../swrs/review-annotations/SwRS-MDOKFSTUDIO-REVIEW-238.md): A code target is found again at its stored start, else at the nearest occurrence
- Depends on:
  - [SwRS-MDOKFSTUDIO-BLOCK-058](../../swrs/block-editing/SwRS-MDOKFSTUDIO-BLOCK-058.md): Every host source edit is one undo step, renders once and reports a failed apply
<!-- okf:links:end -->
