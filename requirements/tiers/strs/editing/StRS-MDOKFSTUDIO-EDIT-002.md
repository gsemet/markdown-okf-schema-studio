---
type: StRS
id: StRS-MDOKFSTUDIO-EDIT-002
uuid: 7224caa2-5c79-4b5c-ac7d-077856f7b9d9
title: "A writer switches edit mode and finds it as left"
description: "When a writer clicks the Edit button of a preview, or opens a preview
  in a workspace where edit mode was last on, Markdown OKF Studio SHALL switch edit
  mode on or off, saving or closing what is open, and start that preview in edit mode
  when it was last in edit mode."
project: markdown-okf-schema-studio
scope: editing
req_lifecycle: proposed
status: stable
origin: native
tier: StRS
derives_from: []
scenarios:
- id: S1
  title: Turn edit mode on and off
- id: S2
  title: Reopen a document
user_need: "A writer needs to turn edit mode on to change a document in the preview,
  turn it off to read again, and find a reopened document in the edit mode last chosen,
  told when VS Code holds the file read-only, so that nothing typed is lost and editing
  is one click away."
derived_by:
- SwRS-MDOKFSTUDIO-EDIT-002
- SwRS-MDOKFSTUDIO-TRUST-001
- SwRS-MDOKFSTUDIO-WORK-027
- SwRS-MDOKFSTUDIO-WORK-028
- SwRS-MDOKFSTUDIO-WORK-029
- SwRS-MDOKFSTUDIO-WORK-062
default_owner_email: gaetan@xeberon.net
---

## A writer switches edit mode and finds it as left

### Normative behavior

When a writer clicks the Edit button of a preview, or opens a preview in a workspace where edit mode
was last on, Markdown OKF Studio SHALL switch edit mode on or off, saving or closing what is open,
and start that preview in edit mode when it was last in edit mode.

### Preserved stakeholder intent

Writers expect to change a document where they read it and to go back to plain reading with one
click.

Writers expect the preview to remember whether they were editing, and not to lose a write silently
on a file that VS Code holds read-only.

A writer needs to turn edit mode on to change a document in the preview, turn it off to read again,
and find a reopened document in the edit mode last chosen, told when VS Code holds the file
read-only, so that nothing typed is lost and editing is one click away.

### Rationale and constraints

- Turning edit mode off saves the text of an open block editor and clears the block selection, the hover outline and the insert points.
- Turning edit mode on does not reflow the reading layout: paragraphs keep their wrapping and the text does not move.
- The choice is remembered per workspace; a preview that was already open and reloaded keeps its own state first.
- Every preview has the Edit button, in Restricted Mode and for a file outside every workspace folder too; trust never takes it away. A file that VS Code holds read-only keeps its button, and a write to it is refused with the reason "This file is read-only in VS Code.".

### Use case diagram

The preview is in reading mode or in edit mode, and the writer or the saved choice moves it between them.

```mermaid
stateDiagram-v2
    [*] --> Reading: new preview, any edit mode last chosen
    [*] --> Editing: reload of the same document, edit mode on
    Reading --> Editing: writer clicks Edit, layout unchanged
    Editing --> Reading: writer clicks Edit, open editor saved
```

### Main paths

#### Path S1: Turn edit mode on and off

1. The preview shows the document in reading mode
   - SwRS-MDOKFSTUDIO-EDIT-002: the writer clicks Edit and the page turns edit mode on, shows it on the button and posts it to the host, with the reading layout unchanged
2. Edit mode is on
   - SwRS-MDOKFSTUDIO-EDIT-002: the writer clicks Edit again, the open block editor is saved and the selection and hover outline are cleared
   - Option SwRS-MDOKFSTUDIO-EDIT-002 (boundary): with nothing open there is nothing to tidy up
   - Option SwRS-MDOKFSTUDIO-WORK-027 (nominal): the host remembers the edit mode for the workspace
3. The preview is back in reading mode with the edit state removed

#### Path S2: Reopen a document

1. A document is opened in a new preview
   - SwRS-MDOKFSTUDIO-WORK-028: the edit mode starts from the saved panel state, else the stored workspace value, else its default
   - Option SwRS-MDOKFSTUDIO-WORK-028 (refusal): an invalid value is ignored and the next source is used
2. The preview opens in the edit mode last chosen

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derived by:
  - [SwRS-MDOKFSTUDIO-EDIT-002](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-002.md): The Edit button turns edit mode on and off and tidies up on exit
  - [SwRS-MDOKFSTUDIO-TRUST-001](../../swrs/trust/SwRS-MDOKFSTUDIO-TRUST-001.md): A document stays editable in any workspace; only its reads narrow
  - [SwRS-MDOKFSTUDIO-WORK-027](../../swrs/workspace/SwRS-MDOKFSTUDIO-WORK-027.md): A view choice made on the page is stored for the workspace
  - [SwRS-MDOKFSTUDIO-WORK-028](../../swrs/workspace/SwRS-MDOKFSTUDIO-WORK-028.md): A new page starts each view choice from its saved or default value
  - [SwRS-MDOKFSTUDIO-WORK-029](../../swrs/workspace/SwRS-MDOKFSTUDIO-WORK-029.md): A document opens in preview mode unless it was left in edit mode
  - [SwRS-MDOKFSTUDIO-WORK-062](../../swrs/workspace/SwRS-MDOKFSTUDIO-WORK-062.md): Markdown OKF Studio switches to edit mode when E is pressed
<!-- okf:links:end -->
