---
type: StRS
id: StRS-MDOKFSTUDIO-WORK-002
uuid: 0e0f7e03-2869-48c9-beb3-e45588bf5fb2
title: "A writer follows the active file in the side preview and refreshes it"
description: "When a writer moves to another Markdown file or a reader asks for a
  refresh, Markdown OKF Studio SHALL show the active file in the side preview, name
  it in the panel title, and render it again from its current text at the reading
  position."
project: markdown-okf-schema-studio
scope: workspace
req_lifecycle: proposed
status: stable
origin: native
tier: StRS
derives_from: []
scenarios:
- id: S1
  title: Follow the active file
- id: S2
  title: Refresh on demand
user_need: "A writer needs one preview beside the editor that shows the Markdown file
  in use, and a reader needs to redraw it on demand, so that the preview is current
  without a new preview each time and without losing the place."
derived_by:
- SwRS-MDOKFSTUDIO-WORK-003
- SwRS-MDOKFSTUDIO-WORK-006
- SwRS-MDOKFSTUDIO-WORK-007
- SwRS-MDOKFSTUDIO-WORK-008
- SwRS-MDOKFSTUDIO-WORK-012
default_owner_email: gaetan@xeberon.net
tested_in_files:
- test/walks/workspace.test.ts
accepted_in_files:
- test/integration/acceptance/lifecycle-sync.acceptance.ts
---

## A writer follows the active file in the side preview and refreshes it

### Normative behavior

When a writer moves to another Markdown file or a reader asks for a refresh, Markdown OKF Studio
SHALL show the active file in the side preview, name it in the panel title, and render it again from
its current text at the reading position.

### Preserved stakeholder intent

A writer needs one preview beside the editor that shows the Markdown file in use, and a reader needs
to redraw it on demand, so that the preview is current without a new preview each time and without
losing the place.

### Rationale and constraints

- Moving to a file that is not Markdown leaves the preview as it was, like the built-in Markdown preview.
- Switching quickly between files ends on the last file the writer chose.
- Refresh is offered as a command and as a toolbar button.
- A refresh never discards text that is being typed in an open editor of the preview without being asked: the toolbar button refuses while an editor is open.

### Use case diagram

```mermaid
sequenceDiagram
    actor Writer
    participant VS as VS Code
    participant Ext as Extension
    participant Pre as Preview
    Writer->>VS: switches the active editor
    VS->>Ext: active editor changed
    Ext->>Ext: is the file eligible
    Ext->>Pre: newest following preview goes pending
    Ext->>Pre: renders the new file, sets the title
    Writer->>Pre: presses Refresh
    Ext->>Pre: renders again from the editor buffer
    Pre-->>Writer: reading place kept
```

### Main paths

#### Path S1: Follow the active file

1. A saved Markdown file is the active editor
   - SwRS-MDOKFSTUDIO-WORK-003: the reader runs Open Preview to Side and the side preview shows the file
   - Option SwRS-MDOKFSTUDIO-WORK-003 (refusal): no eligible file opens no preview
2. A side preview shows the file
   - SwRS-MDOKFSTUDIO-WORK-007: another saved Markdown file becomes active and the preview switches to it, with Preview pending until its render ends
   - Option SwRS-MDOKFSTUDIO-WORK-007 (boundary): quick switching renders only the last requested document
3. The preview shows the newly active file
   - SwRS-MDOKFSTUDIO-WORK-012: the status reads Preview ready after a good render
   - Option SwRS-MDOKFSTUDIO-WORK-012 (refusal): a failed render is labelled in the status
4. The status says the render is ready

#### Path S2: Refresh on demand

1. A side preview shows the file
   - SwRS-MDOKFSTUDIO-WORK-008: the reader runs Refresh Preview or presses the Refresh button and the document is rendered again from its buffer
   - Option SwRS-MDOKFSTUDIO-WORK-008 (refusal): the active text editor shows another document and nothing happens
2. The preview shows the text of the buffer, unsaved text included

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derived by:
  - [SwRS-MDOKFSTUDIO-WORK-003](../../swrs/workspace/SwRS-MDOKFSTUDIO-WORK-003.md): A reader opens or reveals a side preview of a saved Markdown file
  - [SwRS-MDOKFSTUDIO-WORK-006](../../swrs/workspace/SwRS-MDOKFSTUDIO-WORK-006.md): The panel title names the document and whether it follows
  - [SwRS-MDOKFSTUDIO-WORK-007](../../swrs/workspace/SwRS-MDOKFSTUDIO-WORK-007.md): The side preview follows the active Markdown editor
  - [SwRS-MDOKFSTUDIO-WORK-008](../../swrs/workspace/SwRS-MDOKFSTUDIO-WORK-008.md): A reader refreshes the shown document from its buffer
  - [SwRS-MDOKFSTUDIO-WORK-012](../../swrs/workspace/SwRS-MDOKFSTUDIO-WORK-012.md): The status names the render state and shows pending notices
<!-- okf:links:end -->
