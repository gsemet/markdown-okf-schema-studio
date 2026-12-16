---
type: StRS
id: StRS-MDOKFSTUDIO-WORK-001
uuid: 92d5f773-779e-44b1-acad-85657c0e0dbc
title: A writer opens previews beside the editor or as tabs, beside the built-in
  preview
description: When a writer or reader asks for a preview of a Markdown file, the
  Studio SHALL show its rendered preview in the editor group beside the text
  editor, or as a tab that stays on the file for the Open With choice, while
  leaving the built-in Markdown preview, its commands and its settings
  untouched.
project: markdown-okf-schema-studio
scope: workspace
req_lifecycle: proposed
status: stable
origin: native
tier: StRS
derives_from: []
scenarios:
- id: S1
  title: Open a side preview
- id: S2
  title: Open as a tab
user_need: As a writer, I open a rendered preview of the Markdown file I am
  editing beside the editor, from the command palette, the Explorer, the editor
  title or a keyboard shortcut; as a reader, I open a Markdown file straight as
  a preview in its own tab, without changing the editor that Markdown files open
  in by default, and I keep the built-in Markdown preview next to it without
  either breaking the other.
derived_by:
- SwRS-MDOKFSTUDIO-WORK-001
- SwRS-MDOKFSTUDIO-WORK-003
- SwRS-MDOKFSTUDIO-WORK-005
- SwRS-MDOKFSTUDIO-WORK-009
- SwRS-MDOKFSTUDIO-WORK-022
- SwRS-MDOKFSTUDIO-WORK-024
- SwRS-MDOKFSTUDIO-WORK-025
default_owner_email: gaetan@xeberon.net
---

## A writer opens previews beside the editor or as tabs, beside the built-in preview

### Normative behavior

When a writer or reader asks for a preview of a Markdown file, the Studio SHALL show its rendered preview in the editor group beside the text editor, or as a tab that stays on the file for the Open With choice, while leaving the built-in Markdown preview, its commands and its settings untouched.

### Preserved stakeholder intent

As a writer, I open a rendered preview of the Markdown file I am editing beside the editor, from the command palette, the Explorer, the editor title or a keyboard shortcut; as a reader, I open a Markdown file straight as a preview in its own tab, without changing the editor that Markdown files open in by default, and I keep the built-in Markdown preview next to it without either breaking the other.

### Rationale and constraints

- Asking again for a preview reuses the preview that is already open instead of opening a second one.
- A file that is not a saved Markdown file gets an explanation instead of a preview.
- The Studio is not the default editor of Markdown files unless the reader makes it so with the editor association of VS Code (`workbench.editorAssociations`); by default the reader opts in for each file.
- The tab opens at once and fills in when the render ends.
- The Studio changes none of the built-in Markdown preview settings; its only write outside its own settings is the one-time restore of the `*.md` editor association, with the removal of the retired Studio settings.
- Files that a reader opens while the side preview has focus are shown in another editor group than the preview, so the preview is not replaced by them.
- Closing the preview releases the group it locked, but never a group that holds anything else.
- Several previews can be open at once, the side preview and one or more Open With tabs; each keeps its own state, render and file watching, and shows its own document and its own place.
- Splitting a Studio tab, with Split Editor, Open to the Side or Open With beside, makes a source/Studio pair: the text of the file on one side and Studio on the other (see StRS-MDOKFSTUDIO-WORK-010).
- Refresh Preview acts on one preview, the newest one still open.

### Use case diagram

```mermaid
flowchart LR
    W([Writer]) -->|Open Preview to Side: command, Explorer, title button, key| P[Preview panel]
    W -->|Open With: Markdown OKF Schema Studio tab| P
    R([Reader]) -->|opens several previews, one per file| P
    B[VS Code built-in preview] -.->|keeps working beside it| P
    P -->|file refused: message, no panel| W
```

### Main paths

#### Path S1: Open a side preview

1. A saved Markdown file is the active editor
   - SwRS-MDOKFSTUDIO-WORK-003: the reader runs Open Preview to Side and a preview opens beside the editor, or is revealed if one is open
   - Option SwRS-MDOKFSTUDIO-WORK-003 (refusal): a file that is not a saved .md file opens no preview and shows a message
2. A side preview is open beside the editor
   - SwRS-MDOKFSTUDIO-WORK-025: the preview locks its editor group, so the files the reader opens next are shown in another group
   - Option SwRS-MDOKFSTUDIO-WORK-024 (nominal): the built-in Markdown preview, its commands and its settings stay as they were, beside the Studio preview
   - Option SwRS-MDOKFSTUDIO-WORK-009 (nominal): several previews can be open, each with its own state and only the newest following the active editor
3. The side preview is open and the editor group is locked

#### Path S2: Open as a tab

1. A saved Markdown file is the active editor
   - SwRS-MDOKFSTUDIO-WORK-005: the reader opens it through Open With and the file shows in a tab that keeps showing it
   - Option SwRS-MDOKFSTUDIO-WORK-005 (refusal): a document that is not a saved Markdown file is not opened
2. The file is shown in a Studio tab

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derived by:
  - [SwRS-MDOKFSTUDIO-WORK-001](../../swrs/workspace/SwRS-MDOKFSTUDIO-WORK-001.md): The extension activates only on its own entry points
  - [SwRS-MDOKFSTUDIO-WORK-003](../../swrs/workspace/SwRS-MDOKFSTUDIO-WORK-003.md): Open Preview to Side opens or reveals a side preview
  - [SwRS-MDOKFSTUDIO-WORK-005](../../swrs/workspace/SwRS-MDOKFSTUDIO-WORK-005.md): The Open With editor shows its own Markdown file
  - [SwRS-MDOKFSTUDIO-WORK-009](../../swrs/workspace/SwRS-MDOKFSTUDIO-WORK-009.md): Each preview has its own state and only the newest follows
  - [SwRS-MDOKFSTUDIO-WORK-022](../../swrs/workspace/SwRS-MDOKFSTUDIO-WORK-022.md): A restored panel reopens its document or explains why it cannot
  - [SwRS-MDOKFSTUDIO-WORK-024](../../swrs/workspace/SwRS-MDOKFSTUDIO-WORK-024.md): The Studio runs beside the built-in Markdown preview
  - [SwRS-MDOKFSTUDIO-WORK-025](../../swrs/workspace/SwRS-MDOKFSTUDIO-WORK-025.md): A side preview locks its editor group
<!-- okf:links:end -->
