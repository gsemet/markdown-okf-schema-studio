---
type: StRS
id: StRS-MDOKFSTUDIO-EDIT-006
uuid: bc2f36af-c3a3-45a9-b0d4-f36307664d3c
title: "A writer adds blocks and starts an empty document from the preview"
description: "When a writer types text at an insert point, in an empty document or
  on a blank-line block in edit mode, Markdown OKF Studio SHALL write it as a new
  block with one blank line on each side, or in place of that one blank line, adding
  a blank line only where Markdown needs one to separate it."
project: markdown-okf-schema-studio
scope: editing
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
scenarios:
- id: S1
  title: Add a block between two blocks
- id: S2
  title: Start an empty document
- id: S3
  title: Write on a blank line
user_need: "A writer needs to add a paragraph, a list or a heading between two blocks
  or after the last one, and to open an empty file, or a file with only metadata,
  and start writing from the preview, so that the text editor is never needed."
derived_by:
- SwRS-MDOKFSTUDIO-EDIT-017
- SwRS-MDOKFSTUDIO-EDIT-018
- SwRS-MDOKFSTUDIO-EDIT-019
- SwRS-MDOKFSTUDIO-EDIT-037
- SwRS-MDOKFSTUDIO-EDIT-047
- SwRS-MDOKFSTUDIO-EDIT-048
- SwRS-MDOKFSTUDIO-EDIT-049
- SwRS-MDOKFSTUDIO-EDIT-050
- SwRS-MDOKFSTUDIO-EDIT-051
- SwRS-MDOKFSTUDIO-EDIT-052
- SwRS-MDOKFSTUDIO-EDIT-070
default_owner_email: gaetan@xeberon.net
tested_in_files:
- test/walks/editing.test.ts
accepted_in_files:
- test/integration/acceptance/block-editing.acceptance.ts
- test/integration/realInput/renderPatching.ts
---

## A writer adds blocks and starts an empty document from the preview

### Normative behavior

When a writer types text at an insert point, in an empty document or on a blank-line block in edit
mode, Markdown OKF Studio SHALL write it as a new block with one blank line on each side, or in
place of that one blank line, adding a blank line only where Markdown needs one to separate it.

### Preserved stakeholder intent

Writers expect to extend a document from the preview, also after a figure or an image that ends the
file.

Writers expect an empty document to be as easy to start as any other.

A writer needs to add a paragraph, a list or a heading between two blocks or after the last one, and
to open an empty file, or a file with only metadata, and start writing from the preview, so that the
text editor is never needed.

### Rationale and constraints

- Whitespace-only text inserts nothing and cancelling an inserted block removes it.
- A document with Windows line endings gets Windows line endings in the inserted text.
- The Start writing button is not offered when the render failed.
- Escape in the first editor brings the button back.
- A click on the insert point after a block opens an empty editor at that place; on a document with no body in edit mode the Start writing button or the Enter key opens it.
- Typing in a blank-line block writes the text in place of that one blank line and keeps the other blank lines around it.

### Use case diagram

Adding a block between two blocks and starting an empty document.

```mermaid
sequenceDiagram
    actor Writer
    participant Preview
    participant VSCode as VS Code
    participant File
    Writer->>Preview: clicks the plus button of an insert point
    Preview-->>Writer: empty insertion editor
    Writer->>Preview: types the new block
    Preview->>VSCode: insert the block
    VSCode->>File: block with one blank line before and after
    Writer->>Preview: clicks Start writing on an empty document
    Preview-->>Writer: editor of the first block
```

### Main paths

#### Path S1: Add a block between two blocks

1. Edit mode is on
   - SwRS-MDOKFSTUDIO-EDIT-017: the writer clicks the plus button of an insert point and an empty insertion editor opens
   - Option SwRS-MDOKFSTUDIO-EDIT-017 (boundary): the properties table has an insert point too
2. An empty insertion editor is open
   - SwRS-MDOKFSTUDIO-EDIT-018: the host writes the new block with one blank line before it and one after it
   - Option SwRS-MDOKFSTUDIO-EDIT-018 (refusal): a whitespace-only new block writes nothing
3. The new block is in the document between its neighbours

#### Path S2: Start an empty document

1. Edit mode is on and the body of the document is empty
   - SwRS-MDOKFSTUDIO-EDIT-019: the writer clicks Start writing and the editor of the first block opens
   - Option SwRS-MDOKFSTUDIO-EDIT-037 (nominal): Enter on the selected Start writing button opens the same editor
2. The editor of the first block is open

#### Path S3: Write on a blank line

1. Edit mode is on and the document has extra blank lines
   - SwRS-MDOKFSTUDIO-EDIT-049: each extra blank line shows as a blank-line block
2. A blank-line block is shown
   - SwRS-MDOKFSTUDIO-EDIT-051: the writer types in it and the host writes the text in place of that one blank line, keeping the other blank lines
   - Option SwRS-MDOKFSTUDIO-EDIT-052 (nominal): Delete removes that one blank line
3. The typed text is in the document where the blank line was

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derived by:
  - [SwRS-MDOKFSTUDIO-EDIT-017](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-017.md): Edit mode places a plus-button insert point after every body block
  - [SwRS-MDOKFSTUDIO-EDIT-018](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-018.md): The host inserts a new block with clean blank lines
  - [SwRS-MDOKFSTUDIO-EDIT-019](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-019.md): An empty body offers one Start writing button
  - [SwRS-MDOKFSTUDIO-EDIT-037](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-037.md): Start writing is the keyboard selection of an empty document
  - [SwRS-MDOKFSTUDIO-EDIT-047](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-047.md): An emptied block or list item is deleted with its separator
  - [SwRS-MDOKFSTUDIO-EDIT-048](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-048.md): A block selection is deleted with one separator in one undo step
  - [SwRS-MDOKFSTUDIO-EDIT-049](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-049.md): Edit mode shows each blank line as a blank-line block
  - [SwRS-MDOKFSTUDIO-EDIT-050](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-050.md): A blank-line block takes the arrows, Enter and a click
  - [SwRS-MDOKFSTUDIO-EDIT-051](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-051.md): Typing or pasting in a blank-line block replaces that blank line
  - [SwRS-MDOKFSTUDIO-EDIT-052](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-052.md): Removing a blank-line block removes that one blank line
  - [SwRS-MDOKFSTUDIO-EDIT-070](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-070.md): The actions bar of the block under the pointer is shown
<!-- okf:links:end -->
