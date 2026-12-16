---
type: StRS
id: StRS-MDOKFSTUDIO-EDIT-008
uuid: c155d042-3898-449a-844a-1838e4290a95
title: A writer selects blocks and copies, cuts and pastes them as Markdown
description: When a writer Shift+clicks a block or presses Shift+Up or
  Shift+Down in edit mode, the Studio SHALL select the run of blocks between the
  anchor and that block and outline it, and when the writer presses Ctrl or Cmd
  with C, X or V on that selection, copy the exact Markdown, cut it with one
  blank separator, or paste the clipboard text as new blocks.
project: markdown-okf-schema-studio
scope: editing
req_lifecycle: proposed
status: stable
origin: native
tier: StRS
derives_from: []
scenarios:
- id: S1
  title: Select blocks, copy and paste them
user_need: "As a writer, I select a run of blocks with Shift+click or Shift+Arrow
  to treat them as one, and I copy, cut and paste whole blocks as their exact Markdown
  while the document stays tidy: no double blank lines, no glued blocks."
derived_by:
- SwRS-MDOKFSTUDIO-EDIT-022
- SwRS-MDOKFSTUDIO-EDIT-023
- SwRS-MDOKFSTUDIO-EDIT-025
- SwRS-MDOKFSTUDIO-EDIT-026
- SwRS-MDOKFSTUDIO-EDIT-028
- SwRS-MDOKFSTUDIO-EDIT-029
- SwRS-MDOKFSTUDIO-EDIT-030
- SwRS-MDOKFSTUDIO-TRUST-003
- SwRS-MDOKFSTUDIO-TRUST-013
depends_on:
- SwRS-MDOKFSTUDIO-EDIT-009
- SwRS-MDOKFSTUDIO-EDIT-013
default_owner_email: gaetan@xeberon.net
---

## A writer selects blocks and copies, cuts and pastes them as Markdown

### Normative behavior

When a writer Shift+clicks a block or presses Shift+Up or Shift+Down in edit mode, the Studio SHALL select the run of blocks between the anchor and that block and outline it, and when the writer presses Ctrl or Cmd with C, X or V on that selection, copy the exact Markdown, cut it with one blank separator, or paste the clipboard text as new blocks.

### Preserved stakeholder intent

Writers expect to select whole blocks, not characters, when they reorganise a document.

Writers expect cut and paste of blocks to keep the document well-formed.

As a writer, I select a run of blocks with Shift+click or Shift+Arrow to treat them as one, and I copy, cut and paste whole blocks as their exact Markdown while the document stays tidy: no double blank lines, no glued blocks.

### Rationale and constraints

- The selection is announced to screen readers and cleared by Escape, a plain click, a refresh of the preview or leaving edit mode.
- An included block stops the range, and the properties table is never selected.
- Copy never changes the document; cut and paste are one undo step each.
- The block selection does not take the clipboard keys in a text box, a field, the properties table or in reading mode (a native selection is copied by the raw copy, StRS-MDOKFSTUDIO-EDIT-010).

### Use case diagram

Selecting blocks, then copying, cutting and pasting them.

```mermaid
stateDiagram-v2
    [*] --> NoSelection: edit mode on, no editor open
    NoSelection --> Selected: Shift+click selects a run of blocks
    Selected --> Selected: Shift+Arrow grows or shrinks the run
    Selected --> Copied: Cmd or Ctrl+C puts the Markdown on the clipboard
    Selected --> Copied: cut also deletes the blocks
    Selected --> NoSelection: content patch clears the selection
    Copied --> Pasted: paste inserts new blocks after the selection
    Copied --> Copied: empty clipboard pastes nothing
    Pasted --> [*]
```

### Main paths

#### Path S1: Select blocks, copy and paste them

1. Edit mode is on and no editor is open
   - SwRS-MDOKFSTUDIO-EDIT-025: Shift+click selects the run of body blocks from the anchor and opens no editor
   - Option SwRS-MDOKFSTUDIO-EDIT-025 (nominal): Shift+Arrow grows and shrinks the selection
   - Option SwRS-MDOKFSTUDIO-EDIT-023 (boundary): a selection never reaches an included block
2. A run of blocks is selected
   - SwRS-MDOKFSTUDIO-EDIT-028: Cmd or Ctrl+C puts the exact Markdown of the selected blocks on the clipboard
   - Option SwRS-MDOKFSTUDIO-EDIT-029 (nominal): a cut also deletes the blocks with their blank separator
   - Option SwRS-MDOKFSTUDIO-EDIT-026 (nominal): a content patch clears the selection
3. The Markdown of the blocks is on the clipboard
   - SwRS-MDOKFSTUDIO-EDIT-030: paste inserts the clipboard text as new blocks after the selection or insert point
   - Option SwRS-MDOKFSTUDIO-EDIT-030 (refusal): an empty clipboard pastes nothing
4. The blocks are pasted as new blocks

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derived by:
  - [SwRS-MDOKFSTUDIO-EDIT-022](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-022.md): Moves and clipboard edits are refused for ranges that do not match the document
  - [SwRS-MDOKFSTUDIO-EDIT-023](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-023.md): An included block is never moved, cut, copied, selected or pasted after
  - [SwRS-MDOKFSTUDIO-EDIT-025](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-025.md): Shift+click and Shift+Arrow select a run of blocks
  - [SwRS-MDOKFSTUDIO-EDIT-026](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-026.md): A block selection survives saves and is cleared by patches
  - [SwRS-MDOKFSTUDIO-EDIT-028](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-028.md): Cmd/Ctrl+C copies the exact Markdown of the selected blocks
  - [SwRS-MDOKFSTUDIO-EDIT-029](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-029.md): Cut removes the selected blocks with one blank separator
  - [SwRS-MDOKFSTUDIO-EDIT-030](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-030.md): Paste inserts the clipboard as new blocks after the selection or insert point
  - [SwRS-MDOKFSTUDIO-TRUST-003](../../swrs/trust/SwRS-MDOKFSTUDIO-TRUST-003.md): The host handles the page messages of every preview, whatever the trust
  - [SwRS-MDOKFSTUDIO-TRUST-013](../../swrs/trust/SwRS-MDOKFSTUDIO-TRUST-013.md): A page message is matched to the shown render or document by the gate of its type
- Depends on:
  - [SwRS-MDOKFSTUDIO-EDIT-009](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-009.md): One edit at a time: an open editor blocks other edits, opens and refreshes
  - [SwRS-MDOKFSTUDIO-EDIT-013](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-013.md): Every host source edit is one undo step, renders once and reports a failed apply
<!-- okf:links:end -->
