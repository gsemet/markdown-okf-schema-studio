---
type: StRS
id: StRS-MDOKFSTUDIO-EDIT-002
uuid: 7224caa2-5c79-4b5c-ac7d-077856f7b9d9
title: "A writer switches edit mode and keeps it through a reload"
description: "When a writer clicks the Edit button of a preview, opens a document
  in a new preview, or reloads the page of a document, Markdown OKF Studio SHALL
  switch edit mode on or off, saving or closing what is open, open the new preview
  in reading mode, and keep the edit mode of the document that reloads."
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
  title: Reload a document, then open it again
user_need: "A writer needs to turn edit mode on to change a document in the preview,
  turn it off to read again, find every new preview ready to read, and stay in edit
  mode when the page of the same document reloads, told when VS Code holds the file
  read-only, so that nothing typed is lost and editing is one click away."
derived_by:
- SwRS-MDOKFSTUDIO-EDIT-002
- SwRS-MDOKFSTUDIO-TRUST-001
- SwRS-MDOKFSTUDIO-WORK-027
- SwRS-MDOKFSTUDIO-WORK-028
- SwRS-MDOKFSTUDIO-WORK-029
- SwRS-MDOKFSTUDIO-WORK-062
default_owner_email: gaetan@xeberon.net
tested_in_files:
- test/walks/editing.test.ts
accepted_in_files:
- test/integration/realInput/editorWidgets.ts
---

## A writer switches edit mode and keeps it through a reload

### Normative behavior

When a writer clicks the Edit button of a preview, opens a document in a new preview, or reloads the
page of a document, Markdown OKF Studio SHALL switch edit mode on or off, saving or closing what is
open, open the new preview in reading mode, and keep the edit mode of the document that reloads.

### Preserved stakeholder intent

Writers expect to change a document where they read it and to go back to plain reading with one
click.

Writers expect a preview that reloads to remember whether they were editing, and not to lose a write silently
on a file that VS Code holds read-only.

A writer needs to turn edit mode on to change a document in the preview, turn it off to read again,
find every new preview ready to read, and stay in edit mode when the page of the same document
reloads, told when VS Code holds the file read-only, so that nothing typed is lost and editing is one
click away.

### Rationale and constraints

- Turning edit mode off saves the text of an open block editor and clears the block selection, the hover outline and the insert points.
- Turning edit mode on does not reflow the reading layout: paragraphs keep their wrapping and the text does not move.
- A new preview opens in reading mode, whatever mode was last chosen. Only a reload of the same document keeps edit mode.
- Every preview has the Edit button, in Restricted Mode and for a file outside every workspace folder too; trust never takes it away. A file that VS Code holds read-only keeps its button, and a write to it is refused with the reason "This file is read-only in VS Code.".

### Use case diagram

The preview is in reading mode or in edit mode. The writer moves it between them, and a reload of the same document keeps it.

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

#### Path S2: Reload a document, then open it again

1. The preview shows the document in edit mode
   - SwRS-MDOKFSTUDIO-WORK-029: the page of the same document reloads and starts in edit mode
   - Option SwRS-MDOKFSTUDIO-WORK-028 (refusal): a saved value that is not true, or one saved by another document, gives reading mode
2. The page has reloaded, still in edit mode
   - SwRS-MDOKFSTUDIO-WORK-029: the document is opened in a new preview, which starts in reading mode
3. The new preview is in reading mode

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
