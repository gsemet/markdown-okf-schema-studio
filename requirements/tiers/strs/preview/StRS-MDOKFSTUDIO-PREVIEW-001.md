---
type: StRS
id: StRS-MDOKFSTUDIO-PREVIEW-001
uuid: 689c328e-435b-4127-b966-0216d0ce52fb
title: A reader reads a faithful rendering of any document
description: When a writer opens or edits a Markdown file, Markdown OKF Studio
  SHALL show a rendered preview of its content beside the editor that follows
  each edit and displays text in any script and direction readably inside the
  preview column.
project: markdown-okf-schema-studio
scope: preview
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
  title: Edit and see the preview follow
- id: S2
  title: Read text of any script
user_need: A writer needs to read their Markdown as formatted text, at any
  length and in any script and direction, while they type, so that they see the
  document as a reader will.
derived_by:
- SwRS-MDOKFSTUDIO-GFM-001
- SwRS-MDOKFSTUDIO-GFM-002
- SwRS-MDOKFSTUDIO-GFM-003
- SwRS-MDOKFSTUDIO-GFM-004
- SwRS-MDOKFSTUDIO-GFM-005
- SwRS-MDOKFSTUDIO-GFM-006
- SwRS-MDOKFSTUDIO-MYST-021
- SwRS-MDOKFSTUDIO-PREVIEW-001
- SwRS-MDOKFSTUDIO-PREVIEW-002
- SwRS-MDOKFSTUDIO-PREVIEW-003
- SwRS-MDOKFSTUDIO-PREVIEW-004
- SwRS-MDOKFSTUDIO-PREVIEW-009
- SwRS-MDOKFSTUDIO-PREVIEW-010
- SwRS-MDOKFSTUDIO-PREVIEW-011
- SwRS-MDOKFSTUDIO-PREVIEW-012
- SwRS-MDOKFSTUDIO-PREVIEW-013
- SwRS-MDOKFSTUDIO-PREVIEW-014
- SwRS-MDOKFSTUDIO-PREVIEW-070
- SwRS-MDOKFSTUDIO-PREVIEW-071
- SwRS-MDOKFSTUDIO-PREVIEW-076
- SwRS-MDOKFSTUDIO-WORK-017
default_owner_email: gaetan@xeberon.net
supersedes: []
tested_in_files:
- test/walks/preview.test.ts
accepted_in_files:
- test/integration/acceptance/rendering-core.acceptance.ts
---

## A reader reads a faithful rendering of any document

### Normative behavior

When a writer opens or edits a Markdown file, Markdown OKF Studio SHALL show a rendered preview of
its content beside the editor that follows each edit and displays text in any script and direction
readably inside the preview column.

### Preserved stakeholder intent

A writer needs to read their Markdown as formatted text, at any length and in any script and
direction, while they type, so that they see the document as a reader will.

### Rationale and constraints

- Covers headings, lists, quotes, inline code, images and long documents. The rendering is the same in every palette mode.
- Covers Japanese, Chinese, Korean, Hebrew and Arabic text and long unbreakable words such as long URLs, which wrap inside the preview column instead of scrolling sideways.

### Use case diagram

```mermaid
sequenceDiagram
    actor W as Writer
    participant E as VS Code editor
    participant H as Extension host
    participant P as Preview page
    W->>E: types in the Markdown file
    E->>H: the buffer changes
    H->>H: cancel the older render and render the unsaved text
    H->>P: sanitized update
    P->>P: patch the changed blocks
    P-->>W: the preview shows the blocks
    Note over E,P: another tool, an undo or a redo changes the text
    E->>H: the text changes
    H->>P: update
    P-->>W: the changed blocks glow briefly
```

### Main paths

#### Path S1: Edit and see the preview follow

1. A Markdown file is open beside its preview
   - SwRS-MDOKFSTUDIO-PREVIEW-001: the buffer changes and the extension renders the unsaved text completely
   - Option SwRS-MDOKFSTUDIO-PREVIEW-070 (nominal): an HTML block in edit mode shows its literal opening tag
   - Option SwRS-MDOKFSTUDIO-PREVIEW-071 (nominal): a table of contents block in edit mode shows its literal marker
2. The preview shows the unsaved text
   - SwRS-MDOKFSTUDIO-WORK-017: another tool, an undo or a redo changes the text and the updated blocks glow briefly
3. The updated blocks glow briefly

#### Path S2: Read text of any script

1. The preview shows the unsaved text
   - SwRS-MDOKFSTUDIO-GFM-003: a paragraph, heading, list item, quote or cell without a direction gets automatic direction, so right-to-left text aligns to the right
   - Option SwRS-MDOKFSTUDIO-GFM-002 (nominal): a long word, URL or Japanese, Chinese or Korean paragraph wraps in the column
2. Right-to-left text is aligned to the right

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derived by:
  - [SwRS-MDOKFSTUDIO-GFM-001](../../swrs/gfm/SwRS-MDOKFSTUDIO-GFM-001.md): Body text, headings, lists and block quotes are typeset readably
  - [SwRS-MDOKFSTUDIO-GFM-002](../../swrs/gfm/SwRS-MDOKFSTUDIO-GFM-002.md): Long words, URLs, identifiers and CJK text wrap in the column
  - [SwRS-MDOKFSTUDIO-GFM-003](../../swrs/gfm/SwRS-MDOKFSTUDIO-GFM-003.md): Right-to-left text aligns to the right edge of the column
  - [SwRS-MDOKFSTUDIO-GFM-004](../../swrs/gfm/SwRS-MDOKFSTUDIO-GFM-004.md): A table tints its heading, its even rows and the hovered row
  - [SwRS-MDOKFSTUDIO-GFM-005](../../swrs/gfm/SwRS-MDOKFSTUDIO-GFM-005.md): CommonMark constructs render as their HTML elements in every mode
  - [SwRS-MDOKFSTUDIO-GFM-006](../../swrs/gfm/SwRS-MDOKFSTUDIO-GFM-006.md): Inline code is a readable tinted pill in every context
  - [SwRS-MDOKFSTUDIO-MYST-021](../../swrs/myst/SwRS-MDOKFSTUDIO-MYST-021.md): Code fences and front matter are read the same way everywhere
  - [SwRS-MDOKFSTUDIO-PREVIEW-001](../../swrs/preview/SwRS-MDOKFSTUDIO-PREVIEW-001.md): The preview renders the unsaved buffer and keeps the newest edit
  - [SwRS-MDOKFSTUDIO-PREVIEW-002](../../swrs/preview/SwRS-MDOKFSTUDIO-PREVIEW-002.md): Every rendered block maps to its absolute source lines
  - [SwRS-MDOKFSTUDIO-PREVIEW-003](../../swrs/preview/SwRS-MDOKFSTUDIO-PREVIEW-003.md): Images fit the column, sit on the line and survive a missing file
  - [SwRS-MDOKFSTUDIO-PREVIEW-004](../../swrs/preview/SwRS-MDOKFSTUDIO-PREVIEW-004.md): Wikilinks render as links where they are text
  - [SwRS-MDOKFSTUDIO-PREVIEW-009](../../swrs/preview/SwRS-MDOKFSTUDIO-PREVIEW-009.md): Find works in the preview
  - [SwRS-MDOKFSTUDIO-PREVIEW-010](../../swrs/preview/SwRS-MDOKFSTUDIO-PREVIEW-010.md): Soft appearance and colour transitions honour reduced motion
  - [SwRS-MDOKFSTUDIO-PREVIEW-011](../../swrs/preview/SwRS-MDOKFSTUDIO-PREVIEW-011.md): Directives, footnotes and long lines are parsed fast, same result
  - [SwRS-MDOKFSTUDIO-PREVIEW-012](../../swrs/preview/SwRS-MDOKFSTUDIO-PREVIEW-012.md): README-style HTML renders like GitHub and drops what is unsafe
  - [SwRS-MDOKFSTUDIO-PREVIEW-013](../../swrs/preview/SwRS-MDOKFSTUDIO-PREVIEW-013.md): A \[TOC\] marker or a contents directive renders the table of contents
  - [SwRS-MDOKFSTUDIO-PREVIEW-014](../../swrs/preview/SwRS-MDOKFSTUDIO-PREVIEW-014.md): Inline code shows a front matter value of the document
  - [SwRS-MDOKFSTUDIO-PREVIEW-070](../../swrs/preview/SwRS-MDOKFSTUDIO-PREVIEW-070.md): An HTML block shows its literal opening tag in edit mode
  - [SwRS-MDOKFSTUDIO-PREVIEW-071](../../swrs/preview/SwRS-MDOKFSTUDIO-PREVIEW-071.md): A table of contents block shows its literal marker in edit mode
  - [SwRS-MDOKFSTUDIO-PREVIEW-076](../../swrs/preview/SwRS-MDOKFSTUDIO-PREVIEW-076.md): A table tints its heading, its even rows and the hovered row
  - [SwRS-MDOKFSTUDIO-WORK-017](../../swrs/workspace/SwRS-MDOKFSTUDIO-WORK-017.md): Blocks changed by another tool glow briefly
<!-- okf:links:end -->
