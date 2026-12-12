---
type: StRS
id: StRS-MDOKFSTUDIO-BLOCK-025
uuid: 996e4b9c-9d5e-48eb-9deb-05e7354863f8
title: Preview edits land exactly, in one undo step, keep line endings, or are
  refused with a reason
description: When a writer's edit, move, cut or paste reaches the file, the
  Studio SHALL change exactly the lines the writer meant as one undo step with
  the line endings of the document and of the block kept, or refuse it with a
  reason the writer can read and leave the file and the clipboard as they were.
project: markdown-okf-schema-studio
scope: block-editing
req_lifecycle: approved
status: stable
approved_by: gaetan@xeberon.net
approved_at: '2026-11-25T15:37:43+01:00'
verified:
  by: human:gaetan@xeberon.net
  at: '2026-11-25T15:37:43+01:00'
origin: native
tier: StRS
derives_from: []
depends_on:
- SwRS-MDOKFSTUDIO-BLOCK-041
scenarios:
- id: S1
  title: Edit a block and undo it
- id: S2
  title: Cut blocks and paste them
user_need: As a writer, I trust that every change I make from the preview lands
  on the lines I meant, reverts with one undo and keeps the line endings of my
  document, or is refused with a reason, never landing on the wrong text; I am
  told why when an edit, move or paste cannot be done, and my document and
  clipboard are left untouched.
derived_by:
- SwRS-MDOKFSTUDIO-BLOCK-042
- SwRS-MDOKFSTUDIO-BLOCK-058
- SwRS-MDOKFSTUDIO-BLOCK-094
- SwRS-MDOKFSTUDIO-BLOCK-117
- SwRS-MDOKFSTUDIO-BLOCK-124
- SwRS-MDOKFSTUDIO-BLOCK-127
- SwRS-MDOKFSTUDIO-BLOCK-129
- SwRS-MDOKFSTUDIO-BLOCK-169
- SwRS-MDOKFSTUDIO-BLOCK-174
- SwRS-MDOKFSTUDIO-BLOCK-216
- SwRS-MDOKFSTUDIO-BLOCK-227
- SwRS-MDOKFSTUDIO-BLOCK-232
- SwRS-MDOKFSTUDIO-BLOCK-233
- SwRS-MDOKFSTUDIO-BLOCK-234
- SwRS-MDOKFSTUDIO-BLOCK-235
- SwRS-MDOKFSTUDIO-BLOCK-236
- SwRS-MDOKFSTUDIO-BLOCK-237
- SwRS-MDOKFSTUDIO-BLOCK-238
- SwRS-MDOKFSTUDIO-BLOCK-239
- SwRS-MDOKFSTUDIO-BLOCK-240
- SwRS-MDOKFSTUDIO-BLOCK-241
- SwRS-MDOKFSTUDIO-BLOCK-242
- SwRS-MDOKFSTUDIO-BLOCK-243
- SwRS-MDOKFSTUDIO-BLOCK-244
- SwRS-MDOKFSTUDIO-BLOCK-245
- SwRS-MDOKFSTUDIO-BLOCK-252
- SwRS-MDOKFSTUDIO-BLOCK-259
- SwRS-MDOKFSTUDIO-BLOCK-264
- SwRS-MDOKFSTUDIO-BLOCK-265
- SwRS-MDOKFSTUDIO-BLOCK-266
- SwRS-MDOKFSTUDIO-BLOCK-267
- SwRS-MDOKFSTUDIO-BLOCK-268
- SwRS-MDOKFSTUDIO-BLOCK-269
- SwRS-MDOKFSTUDIO-BLOCK-291
- SwRS-MDOKFSTUDIO-TRUST-005
- SwRS-MDOKFSTUDIO-TRUST-059
- SwRS-MDOKFSTUDIO-TRUST-064
- SwRS-MDOKFSTUDIO-TRUST-065
default_owner_email: gaetan@xeberon.net
---

## Preview edits land exactly, in one undo step, keep line endings, or are refused with a reason

### Normative behavior

When a writer's edit, move, cut or paste reaches the file, the Studio SHALL change exactly the lines the writer meant as one undo step with the line endings of the document and of the block kept, or refuse it with a reason the writer can read and leave the file and the clipboard as they were.

### Preserved stakeholder intent

Writers expect the preview not to corrupt the file when the page and the file disagree.

Writers expect a refusal to be explained and harmless: a stale preview, a file that VS Code holds read-only, an included block, the frontmatter or another open edit.

Writers expect preview edits to join the undo history of the file in a few clear steps.

Writers expect the preview to leave line endings alone, so version control shows only the lines they changed.

As a writer, I trust that every change I make from the preview lands on the lines I meant, reverts with one undo and keeps the line endings of my document, or is refused with a reason, never landing on the wrong text; I am told why when an edit, move or paste cannot be done, and my document and clipboard are left untouched.

### Rationale and constraints

- A change that no longer fits the current text of the file is refused.
- A change is never half-applied.
- The text a writer typed stays in the editor when a save is refused.
- Autosaves of one session merge into one undo step in a text editor that shows the file; moves, cuts and pastes use explicit undo stops.

### Use case diagram

An edit from the preview reaching the file, or refused with a reason.

```mermaid
sequenceDiagram
    actor Writer
    participant Preview
    participant VSCode as VS Code
    participant File
    Writer->>Preview: saves a block, moves, cuts or pastes blocks
    Preview->>VSCode: change with the shown revision and line ranges
    alt stale revision, ranges off, included block or other edit open
        VSCode-->>Preview: refusal with a reason
        Preview-->>Writer: reason shown, typed text and clipboard kept
    else change fits the current text
        VSCode->>File: one edit, line endings kept, one undo step
        VSCode-->>Preview: one render of the changed file
    else VS Code does not apply the edit
        VSCode-->>Preview: VS Code could not apply, with the reason
        Preview-->>Writer: reason shown, file unchanged
    end
```

### Main paths

#### Path S1: Edit a block and undo it

1. A block editor is open
   - SwRS-MDOKFSTUDIO-BLOCK-042: the typed text is autosaved as the smallest single replacement
   - Option SwRS-MDOKFSTUDIO-BLOCK-216 (refusal): a refused save keeps the typed text and says why
2. The typed text is in the document
   - SwRS-MDOKFSTUDIO-BLOCK-058: the edit is one undo step and the preview renders once
   - Option SwRS-MDOKFSTUDIO-BLOCK-058 (refusal): an edit that VS Code does not apply or rejects is answered with a reason
   - Option SwRS-MDOKFSTUDIO-BLOCK-234: the line endings of the document are kept
3. The edit is one undo step with the line endings kept

#### Path S2: Cut blocks and paste them

1. A run of blocks is selected
   - SwRS-MDOKFSTUDIO-BLOCK-169: a cut puts their Markdown on the clipboard and deletes them with one blank separator
   - Option SwRS-MDOKFSTUDIO-BLOCK-124 (refusal): ranges that do not match the document are refused with a reason
   - Option SwRS-MDOKFSTUDIO-BLOCK-127 (refusal): copy and cut of an included block are refused
2. The blocks are on the clipboard and gone from the document
   - SwRS-MDOKFSTUDIO-BLOCK-174: paste inserts the clipboard text as new blocks after the insert point
   - Option SwRS-MDOKFSTUDIO-BLOCK-174 (refusal): the document changed while the clipboard was read
3. The blocks are in their new place

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derived by:
  - [SwRS-MDOKFSTUDIO-BLOCK-042](../../swrs/block-editing/SwRS-MDOKFSTUDIO-BLOCK-042.md): Typing is autosaved as the smallest single replacement
  - [SwRS-MDOKFSTUDIO-BLOCK-058](../../swrs/block-editing/SwRS-MDOKFSTUDIO-BLOCK-058.md): Every host source edit is one undo step, renders once and reports a failed apply
  - [SwRS-MDOKFSTUDIO-BLOCK-094](../../swrs/block-editing/SwRS-MDOKFSTUDIO-BLOCK-094.md): The host inserts a new block with clean blank lines
  - [SwRS-MDOKFSTUDIO-BLOCK-117](../../swrs/block-editing/SwRS-MDOKFSTUDIO-BLOCK-117.md): The host swaps two blocks in one edit and keeps their separators
  - [SwRS-MDOKFSTUDIO-BLOCK-124](../../swrs/block-editing/SwRS-MDOKFSTUDIO-BLOCK-124.md): Moves and clipboard edits are refused for ranges that do not match the document
  - [SwRS-MDOKFSTUDIO-BLOCK-127](../../swrs/block-editing/SwRS-MDOKFSTUDIO-BLOCK-127.md): An included block is never moved, cut, copied, selected or pasted after
  - [SwRS-MDOKFSTUDIO-BLOCK-129](../../swrs/block-editing/SwRS-MDOKFSTUDIO-BLOCK-129.md): The page applies a move result only for its own render
  - [SwRS-MDOKFSTUDIO-BLOCK-169](../../swrs/block-editing/SwRS-MDOKFSTUDIO-BLOCK-169.md): Cut removes the selected blocks with one blank separator
  - [SwRS-MDOKFSTUDIO-BLOCK-174](../../swrs/block-editing/SwRS-MDOKFSTUDIO-BLOCK-174.md): Paste inserts the clipboard as new blocks after the selection or insert point
  - [SwRS-MDOKFSTUDIO-BLOCK-216](../../swrs/block-editing/SwRS-MDOKFSTUDIO-BLOCK-216.md): A refused open or save keeps the typed text and says why
  - [SwRS-MDOKFSTUDIO-BLOCK-227](../../swrs/block-editing/SwRS-MDOKFSTUDIO-BLOCK-227.md): A thread reply or delete is refused while a block edit is open
  - [SwRS-MDOKFSTUDIO-BLOCK-232](../../swrs/block-editing/SwRS-MDOKFSTUDIO-BLOCK-232.md): Text edits apply in offset order
  - [SwRS-MDOKFSTUDIO-BLOCK-233](../../swrs/block-editing/SwRS-MDOKFSTUDIO-BLOCK-233.md): Overlapping or out-of-range text edits are refused
  - [SwRS-MDOKFSTUDIO-BLOCK-234](../../swrs/block-editing/SwRS-MDOKFSTUDIO-BLOCK-234.md): Preview edits keep the line endings of the document
  - [SwRS-MDOKFSTUDIO-BLOCK-235](../../swrs/block-editing/SwRS-MDOKFSTUDIO-BLOCK-235.md): A refusal is told apart from a plan
  - [SwRS-MDOKFSTUDIO-BLOCK-236](../../swrs/block-editing/SwRS-MDOKFSTUDIO-BLOCK-236.md): previewEditModeChanged carries a boolean edit mode
  - [SwRS-MDOKFSTUDIO-BLOCK-237](../../swrs/block-editing/SwRS-MDOKFSTUDIO-BLOCK-237.md): previewEditOpen needs an edit id and a line range
  - [SwRS-MDOKFSTUDIO-BLOCK-238](../../swrs/block-editing/SwRS-MDOKFSTUDIO-BLOCK-238.md): previewEditSave needs both texts and valid optional fields
  - [SwRS-MDOKFSTUDIO-BLOCK-239](../../swrs/block-editing/SwRS-MDOKFSTUDIO-BLOCK-239.md): previewEditCancel needs an edit id and a line range
  - [SwRS-MDOKFSTUDIO-BLOCK-240](../../swrs/block-editing/SwRS-MDOKFSTUDIO-BLOCK-240.md): previewBlockMove needs both ranges and a direction
  - [SwRS-MDOKFSTUDIO-BLOCK-241](../../swrs/block-editing/SwRS-MDOKFSTUDIO-BLOCK-241.md): previewBlocksCopy needs a line range
  - [SwRS-MDOKFSTUDIO-BLOCK-242](../../swrs/block-editing/SwRS-MDOKFSTUDIO-BLOCK-242.md): previewBlocksCut needs a line range and an optional pin
  - [SwRS-MDOKFSTUDIO-BLOCK-243](../../swrs/block-editing/SwRS-MDOKFSTUDIO-BLOCK-243.md): previewBlocksPaste needs a line to paste after
  - [SwRS-MDOKFSTUDIO-BLOCK-244](../../swrs/block-editing/SwRS-MDOKFSTUDIO-BLOCK-244.md): previewEditClosed carries the id of the closed editor
  - [SwRS-MDOKFSTUDIO-BLOCK-245](../../swrs/block-editing/SwRS-MDOKFSTUDIO-BLOCK-245.md): previewEditFlushed carries the flush id and a flag
  - [SwRS-MDOKFSTUDIO-BLOCK-252](../../swrs/block-editing/SwRS-MDOKFSTUDIO-BLOCK-252.md): Overlapping or out-of-range planned edits leave the document unchanged
  - [SwRS-MDOKFSTUDIO-BLOCK-259](../../swrs/block-editing/SwRS-MDOKFSTUDIO-BLOCK-259.md): The host ignores a malformed block-editing message and changes nothing
  - [SwRS-MDOKFSTUDIO-BLOCK-264](../../swrs/block-editing/SwRS-MDOKFSTUDIO-BLOCK-264.md): An emptied top-level block or list item is deleted with its separator when the writer commits it
  - [SwRS-MDOKFSTUDIO-BLOCK-265](../../swrs/block-editing/SwRS-MDOKFSTUDIO-BLOCK-265.md): Delete block deletes the blocks of a selection with one separator in one undo step
  - [SwRS-MDOKFSTUDIO-BLOCK-266](../../swrs/block-editing/SwRS-MDOKFSTUDIO-BLOCK-266.md): Edit mode shows each shown blank line as a blank-line block
  - [SwRS-MDOKFSTUDIO-BLOCK-267](../../swrs/block-editing/SwRS-MDOKFSTUDIO-BLOCK-267.md): A blank-line block takes the arrows, Enter and a click
  - [SwRS-MDOKFSTUDIO-BLOCK-268](../../swrs/block-editing/SwRS-MDOKFSTUDIO-BLOCK-268.md): Typing or pasting in a blank-line block writes the text in place of that blank line
  - [SwRS-MDOKFSTUDIO-BLOCK-269](../../swrs/block-editing/SwRS-MDOKFSTUDIO-BLOCK-269.md): Removing a blank-line block removes that one blank line
  - [SwRS-MDOKFSTUDIO-BLOCK-291](../../swrs/block-editing/SwRS-MDOKFSTUDIO-BLOCK-291.md): An edit too big to save from the preview is refused with a message
  - [SwRS-MDOKFSTUDIO-TRUST-005](../../swrs/trust-security/SwRS-MDOKFSTUDIO-TRUST-005.md): The host handles the page messages of every preview, whatever the trust
  - [SwRS-MDOKFSTUDIO-TRUST-059](../../swrs/trust-security/SwRS-MDOKFSTUDIO-TRUST-059.md): The page accepts only registered host messages addressed to its render
  - [SwRS-MDOKFSTUDIO-TRUST-064](../../swrs/trust-security/SwRS-MDOKFSTUDIO-TRUST-064.md): Flush and editor watch messages are addressed by their own id
  - [SwRS-MDOKFSTUDIO-TRUST-065](../../swrs/trust-security/SwRS-MDOKFSTUDIO-TRUST-065.md): A page message is matched to the shown render or document by the gate of its type
- Depends on:
  - [SwRS-MDOKFSTUDIO-BLOCK-041](../../swrs/block-editing/SwRS-MDOKFSTUDIO-BLOCK-041.md): One edit at a time: an open editor blocks other edits, opens and refreshes
<!-- okf:links:end -->
