---
type: StRS
id: StRS-MDOKFSTUDIO-EDIT-013
uuid: 26f2fafa-d9a4-4e65-a469-ac1309c82ef7
title: "A writer inserts links, images, figures, tables and emoji with pickers"
description: "When a writer asks for a link, an image, a figure, a table, a colour
  or an emoji from the palette, Markdown OKF Studio SHALL open a picker for it and
  write the matching safe Markdown at the selection, replacing the selection or the
  existing link, and leave the rest of the source of an existing figure untouched."
project: markdown-okf-schema-studio
scope: editing
req_lifecycle: proposed
status: stable
origin: native
tier: StRS
derives_from: []
scenarios:
- id: S1
  title: Insert an image
- id: S2
  title: Colour a selection
user_need: "A writer needs to create or fix a link by filling two fields, add pictures
  from the file system, adjust a figure without hand-editing its options, highlight
  text with a colour, add emoji from a picker and create a table by pointing at a
  grid, so that no syntax has to be typed and no code looked up."
derived_by:
- SwRS-MDOKFSTUDIO-EDIT-078
- SwRS-MDOKFSTUDIO-EDIT-079
- SwRS-MDOKFSTUDIO-EDIT-084
- SwRS-MDOKFSTUDIO-EDIT-085
- SwRS-MDOKFSTUDIO-EDIT-086
- SwRS-MDOKFSTUDIO-EDIT-087
- SwRS-MDOKFSTUDIO-EDIT-089
- SwRS-MDOKFSTUDIO-EDIT-090
- SwRS-MDOKFSTUDIO-EDIT-091
- SwRS-MDOKFSTUDIO-EDIT-104
- SwRS-MDOKFSTUDIO-EDIT-105
- SwRS-MDOKFSTUDIO-EDIT-106
- SwRS-MDOKFSTUDIO-EDIT-109
- SwRS-MDOKFSTUDIO-EDIT-121
- SwRS-MDOKFSTUDIO-EDIT-137
default_owner_email: gaetan@xeberon.net
tested_in_files:
- test/walks/editing-palette.test.ts
accepted_in_files:
- test/integration/acceptance/palette-slash.acceptance.ts
---

## A writer inserts links, images, figures, tables and emoji with pickers

### Normative behavior

When a writer asks for a link, an image, a figure, a table, a colour or an emoji from the palette,
Markdown OKF Studio SHALL open a picker for it and write the matching safe Markdown at the
selection, replacing the selection or the existing link, and leave the rest of the source of an
existing figure untouched.

### Preserved stakeholder intent

Writers expect a picker to do the syntax work and to refuse what would not render.

A writer needs to create or fix a link by filling two fields, add pictures from the file system,
adjust a figure without hand-editing its options, highlight text with a colour, add emoji from a
picker and create a table by pointing at a grid, so that no syntax has to be typed and no code
looked up.

### Rationale and constraints

- The link panel starts from the selection or from the link around the caret, with the text and the address of the link.
- The written link is safe: brackets, angle brackets, spaces and parentheses cannot break it.
- The picked image must lie inside a workspace folder; the reference is relative to the document.
- A figure form refuses values the renderer would not accept and shows why, and edits the options of an existing figure in a form that leaves the rest of the source untouched.
- Colours are written as markup the preview keeps; nothing is written that the sanitizer would strip.
- A colour code in the text can be changed in place from a swatch.
- The table picker lets the writer choose the number of rows and columns on a grid; the table that is written, and the other table actions, are specified with the table editing requirements.

### Use case diagram

```mermaid
sequenceDiagram
    actor Writer
    participant Page as Preview page
    participant Host as Host
    participant Dialog as Native dialog
    participant Field as Text box
    Writer->>Page: press the Image button
    Page->>Host: ask for an image file
    Host->>Dialog: open the file dialog, the editor stays open
    alt the writer picks a file
        Dialog-->>Host: the file path
        Host-->>Page: the path relative to the document
        Page->>Field: insert or replace the image reference, one undo step
    else the writer cancels
        Dialog-->>Host: nothing
        Host-->>Page: no path
        Page-->>Writer: the text is unchanged
    end
```

The editor stays open while the native dialog is shown.

### Main paths

#### Path S1: Insert an image

1. The palette is shown above the text box
   - SwRS-MDOKFSTUDIO-EDIT-091: the writer presses Image, the host opens a native image file dialog and the editor stays open
   - Option SwRS-MDOKFSTUDIO-EDIT-091 (refusal): the dialog comes back without a path
2. The image dialog is open
   - SwRS-MDOKFSTUDIO-EDIT-109: the writer picks an image and the host answers a path relative to the document
   - Option SwRS-MDOKFSTUDIO-EDIT-109 (refusal): the writer cancels the dialog
3. A path relative to the document comes back
   - SwRS-MDOKFSTUDIO-EDIT-091: an image reference is inserted or replaces the one under the caret
4. An image reference is in the text

#### Path S2: Colour a selection

1. The palette is shown above the text box
   - SwRS-MDOKFSTUDIO-EDIT-084: the writer presses Colour and a picker opens with the tabs Text and Background, sixteen swatches, a colour code field and a Remove button
2. The colour picker is open
   - SwRS-MDOKFSTUDIO-EDIT-084: the writer picks a swatch or types a valid colour code and the selection is wrapped in a safe colour span
   - Option SwRS-MDOKFSTUDIO-EDIT-084 (refusal): an invalid colour code is typed in the field
3. The selection is wrapped in a colour span

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derived by:
  - [SwRS-MDOKFSTUDIO-EDIT-078](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-078.md): A palette popover opens in the frame and closes on Escape or typing
  - [SwRS-MDOKFSTUDIO-EDIT-079](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-079.md): A palette control press keeps the focus, leaving the frame saves once
  - [SwRS-MDOKFSTUDIO-EDIT-084](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-084.md): The Colour picker wraps the selection in a safe colour span
  - [SwRS-MDOKFSTUDIO-EDIT-085](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-085.md): The Colour code button edits a colour code at the caret
  - [SwRS-MDOKFSTUDIO-EDIT-086](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-086.md): The Emoji picker filters and inserts one pictograph
  - [SwRS-MDOKFSTUDIO-EDIT-087](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-087.md): The Table button opens a size grid and inserts a table of that size
  - [SwRS-MDOKFSTUDIO-EDIT-089](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-089.md): The Link button opens a link panel prefilled from the selection
  - [SwRS-MDOKFSTUDIO-EDIT-090](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-090.md): The link panel writes a safe inline Markdown link
  - [SwRS-MDOKFSTUDIO-EDIT-091](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-091.md): The Image button inserts or replaces an image reference
  - [SwRS-MDOKFSTUDIO-EDIT-104](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-104.md): The Figure button writes a figure for a picked image
  - [SwRS-MDOKFSTUDIO-EDIT-105](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-105.md): The figure form edits the options of a figure and checks them
  - [SwRS-MDOKFSTUDIO-EDIT-106](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-106.md): Applying the figure form rewrites the directive in one edit
  - [SwRS-MDOKFSTUDIO-EDIT-109](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-109.md): The host image picker answers a path relative to the document
  - [SwRS-MDOKFSTUDIO-EDIT-121](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-121.md): Slash commands have short alternative names
  - [SwRS-MDOKFSTUDIO-EDIT-137](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-137.md): The Edit figure button opens the form of a hovered figure
<!-- okf:links:end -->
