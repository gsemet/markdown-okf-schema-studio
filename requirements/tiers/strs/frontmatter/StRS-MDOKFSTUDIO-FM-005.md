---
type: StRS
id: StRS-MDOKFSTUDIO-FM-005
uuid: 73bd36ca-d387-4cac-96ca-fb4f85e6705a
title: A writer edits metadata values in place with fitting controls
description: "When a writer clicks, or presses Enter or Space on, a field name or
  value of the properties table in edit mode, Markdown OKF Studio SHALL open an editor
  inside that cell, one at a time, with a control that fits the field type, and leave
  the table inert in reading mode."
project: markdown-okf-schema-studio
scope: frontmatter
req_lifecycle: proposed
status: stable
origin: native
tier: StRS
derives_from: []
scenarios:
- id: S1
  title: Edit a field in place
user_need: "A writer needs to edit the metadata of a document directly in the properties
  table, one field at a time, with a control that fits the field type, and to know
  whether an edit was saved, refused or cancelled, so that valid values are entered
  without knowing YAML or leaving the preview."
derived_by:
- SwRS-MDOKFSTUDIO-EDIT-035
- SwRS-MDOKFSTUDIO-FM-023
- SwRS-MDOKFSTUDIO-FM-024
- SwRS-MDOKFSTUDIO-FM-025
- SwRS-MDOKFSTUDIO-FM-026
- SwRS-MDOKFSTUDIO-FM-027
- SwRS-MDOKFSTUDIO-FM-028
- SwRS-MDOKFSTUDIO-FM-036
depends_on:
- SwRS-MDOKFSTUDIO-EDIT-009
- SwRS-MDOKFSTUDIO-EDIT-013
default_owner_email: gaetan@xeberon.net
supersedes: []
tested_in_files:
- test/walks/frontmatter.test.ts
accepted_in_files:
- test/integration/realInput/textEditing.ts
---

## A writer edits metadata values in place with fitting controls

### Normative behavior

When a writer clicks, or presses Enter or Space on, a field name or value of the properties table in edit mode, Markdown OKF Studio SHALL open an editor inside that cell, one at a time, with a control that fits the field type, and leave the table inert in reading mode.

### Preserved stakeholder intent

A writer needs to edit the metadata of a document directly in the properties table, one field at a time, with a control that fits the field type, and to know whether an edit was saved, refused or cancelled, so that valid values are entered without knowing YAML or leaving the preview.

### Rationale and constraints

- Only one editor is open at a time; a field editor does not open while a block editor is open.
- Plain clicks on a link inside a field value open the editor in edit mode; Cmd/Ctrl+click still follows the link.
- Field and key editors have no edition palette or slash menu.
- The control fits the field type: a choice list for enums, a text box, number, date and time inputs, a checkbox, an item list or a YAML text box; the schema is not applied to the controls, so out-of-range values are caught only at save time.
- Only a changed value is saved; Escape cancels unless a save is in flight; turning edit mode off closes the editor without saving.
- A refusal keeps the editor open with the host message shown and the controls enabled again.
- Each save is one edit of the document, so one Undo reverts it; undo keys typed in a field editor act on the field text only.

### Use case diagram

```mermaid
sequenceDiagram
    actor Writer
    participant Page as Preview (properties table)
    participant Editor as Field editor
    participant Host
    participant Doc as VS Code document
    Writer->>Page: click a name or value cell in edit mode
    Page->>Editor: open the editor of the field type in that cell
    Writer->>Editor: type a value and press Enter
    Editor->>Host: save the field
    Host->>Host: plan the edit and check YAML, type and schema
    alt the value is accepted
        Host->>Doc: change only the lines of the field
        Doc-->>Page: the table is re-rendered in place
    else the value is refused
        Host-->>Editor: the reason is shown and the editor stays open
    end
```

### Main paths

#### Path S1: Edit a field in place

1. The properties table is shown in edit mode
   - SwRS-MDOKFSTUDIO-FM-023: a click on a name or value cell opens a field editor inside that cell
   - Option SwRS-MDOKFSTUDIO-FM-023 (refusal): reading mode opens no editor
2. A field editor is open
   - SwRS-MDOKFSTUDIO-FM-025: Enter saves a one-line text value
   - Option SwRS-MDOKFSTUDIO-FM-024 (nominal): a boolean field toggles with one click
   - Option SwRS-MDOKFSTUDIO-FM-028 (nominal): Escape cancels the editor
   - Option SwRS-MDOKFSTUDIO-FM-027 (refusal): a YAML value that does not parse is refused
3. The new value is saved
   - SwRS-MDOKFSTUDIO-EDIT-035: the final save keeps the properties table at its screen position
4. The table shows the new value where it was

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derived by:
  - [SwRS-MDOKFSTUDIO-EDIT-035](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-035.md): Opening, saving and closing an editor keep the reading position
  - [SwRS-MDOKFSTUDIO-FM-023](../../swrs/frontmatter/SwRS-MDOKFSTUDIO-FM-023.md): A writer opens a field editor in place with a click
  - [SwRS-MDOKFSTUDIO-FM-024](../../swrs/frontmatter/SwRS-MDOKFSTUDIO-FM-024.md): A writer edits typed fields with a fitting control
  - [SwRS-MDOKFSTUDIO-FM-025](../../swrs/frontmatter/SwRS-MDOKFSTUDIO-FM-025.md): A writer edits a text value as one or several lines
  - [SwRS-MDOKFSTUDIO-FM-026](../../swrs/frontmatter/SwRS-MDOKFSTUDIO-FM-026.md): A writer edits a list field item by item
  - [SwRS-MDOKFSTUDIO-FM-027](../../swrs/frontmatter/SwRS-MDOKFSTUDIO-FM-027.md): A writer sees an invalid value refused and nothing changed
  - [SwRS-MDOKFSTUDIO-FM-028](../../swrs/frontmatter/SwRS-MDOKFSTUDIO-FM-028.md): A writer saves a changed value and cancels with Escape
  - [SwRS-MDOKFSTUDIO-FM-036](../../swrs/frontmatter/SwRS-MDOKFSTUDIO-FM-036.md): The host ignores a malformed frontmatter save message
- Depends on:
  - [SwRS-MDOKFSTUDIO-EDIT-009](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-009.md): One edit at a time: an open editor blocks competing actions
  - [SwRS-MDOKFSTUDIO-EDIT-013](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-013.md): A source edit made for the preview is one undo step and renders once
<!-- okf:links:end -->
