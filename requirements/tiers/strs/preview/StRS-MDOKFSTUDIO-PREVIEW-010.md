---
type: StRS
id: StRS-MDOKFSTUDIO-PREVIEW-010
uuid: 4a5407ea-d383-42da-b785-a7d78937fb65
title: A reader finds the toolbar in four rows and keeps it collapsed
description: When a reader opens a preview, Markdown OKF Studio SHALL show its
  controls in four grouped rows that never overlap each other and let the reader
  collapse them to the first row, keeping the collapsed choice for the
  workspace, in Restricted Mode and for standalone files.
project: markdown-okf-schema-studio
scope: preview
req_lifecycle: proposed
status: stable
origin: native
tier: StRS
derives_from: []
scenarios:
- id: S1
  title: Collapse the toolbar and find it collapsed
user_need: A reader needs to find the preview controls in four clear rows, to
  fold the toolbar down to its first row and unfold it again, and to find it
  collapsed when reopening a preview of the same workspace, in Restricted Mode
  and for a standalone file too, so that the top of the pane stays free.
depends_on:
- SwRS-MDOKFSTUDIO-WORK-027
- SwRS-MDOKFSTUDIO-WORK-028
derived_by:
- SwRS-MDOKFSTUDIO-PREVIEW-035
- SwRS-MDOKFSTUDIO-PREVIEW-039
- SwRS-MDOKFSTUDIO-PREVIEW-063
- SwRS-MDOKFSTUDIO-PREVIEW-064
- SwRS-MDOKFSTUDIO-PREVIEW-075
- SwRS-MDOKFSTUDIO-TRUST-003
default_owner_email: gaetan@xeberon.net
tested_in_files:
- test/walks/preview.test.ts
accepted_in_files:
- test/integration/acceptance/toolbar-navigation.acceptance.ts
---

## A reader finds the toolbar in four rows and keeps it collapsed

### Normative behavior

When a reader opens a preview, Markdown OKF Studio SHALL show its controls in four grouped rows that
never overlap each other and let the reader collapse them to the first row, keeping the collapsed
choice for the workspace, in Restricted Mode and for standalone files.

### Preserved stakeholder intent

A reader needs to find the preview controls in four clear rows, to fold the toolbar down to its
first row and unfold it again, and to find it collapsed when reopening a preview of the same
workspace, in Restricted Mode and for a standalone file too, so that the top of the pane stays free.

### Rationale and constraints

- Row 1 holds Refresh, Edit, Export to HTML and the collapse button; row 2 holds Anchor, Theme, Back and Next; row 3 holds Width, Fold, Zoom out and Zoom in; row 4 holds Table of contents, Side-by-side, Diff and Comments. Every row holds four buttons, no wider than the first row, so the toolbar stays narrow and covers little of the page.
- A preview in Restricted Mode or of a standalone file shows the same rows, with the Edit button enabled.
- The rows stay inside the pane at narrow and wide widths, at the zoom limits, in the light, dark, white and cream themes, expanded or collapsed.
- Pressing the chevron of the toolbar hides or shows rows 2 to 4, and the choice is kept for the workspace.
- A workspace that has stored no choice opens with the toolbar collapsed.
- Hidden rows are skipped by the Tab key, so keyboard users reach only what is shown.
- The state of a restored panel wins over the workspace choice, which wins over the default.
- Only the collapsed toolbar is remembered here. The other view choices (zoom, width mode, table of contents, incoming-change marks, comments) are kept and read back by the rule of StRS-MDOKFSTUDIO-WORK-006, whatever the trust of the workspace; the meaning of zoom and width is described in the theme-zoom and layout-width scopes.
- Known issue: the toolbar floats over the page, so text that scrolls under it is covered; only the first element of a document gets room under it (see the first-element gap of the layout-width scope).
- When the workspace storage cannot be written, the choice is kept for the session and the reader gets one short warning that it will not survive a restart.
- The toolbar and its tooltips move softly, and not at all when the system asks for reduced motion; a newly opened collapsed toolbar shows briefly that it can expand.

### Use case diagram

```mermaid
stateDiagram-v2
    [*] --> Expanded: initial state is the panel choice, else the workspace choice, else collapsed
    Expanded --> Collapsed: collapse
    Collapsed --> Expanded: expand
    Collapsed --> Collapsed: load hint shown once
    Expanded --> Expanded: choice stored for the workspace
```

### Main paths

#### Path S1: Collapse the toolbar and find it collapsed

1. A preview page is built
   - SwRS-MDOKFSTUDIO-PREVIEW-035: the toolbar is drawn as four rows of titled buttons, inside the pane and without overlap
2. The toolbar is expanded
   - SwRS-MDOKFSTUDIO-PREVIEW-039: the reader presses the collapse button and the rows of navigation and view are hidden
   - Option SwRS-MDOKFSTUDIO-PREVIEW-039 (boundary): when collapsed, the hidden rows are out of the Tab order
3. The toolbar is collapsed
   - SwRS-MDOKFSTUDIO-PREVIEW-039: the collapsed choice is kept for the workspace and a new page starts from it
   - Option SwRS-MDOKFSTUDIO-WORK-027 (refusal): a message with a value that is not a boolean is dropped without an answer
   - Option SwRS-MDOKFSTUDIO-WORK-028 (boundary): a stored value that is not valid is skipped and the next source is used
4. A new preview of the workspace opens collapsed
   - SwRS-MDOKFSTUDIO-PREVIEW-064: the rows unroll once and roll up again, without changing the saved choice
   - SwRS-MDOKFSTUDIO-PREVIEW-075: a load hint shows that the toolbar can expand
5. The toolbar is collapsed and shows that it can expand

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derived by:
  - [SwRS-MDOKFSTUDIO-PREVIEW-035](../../swrs/preview/SwRS-MDOKFSTUDIO-PREVIEW-035.md): The toolbar floats over the page as four rows of four titled buttons
  - [SwRS-MDOKFSTUDIO-PREVIEW-039](../../swrs/preview/SwRS-MDOKFSTUDIO-PREVIEW-039.md): The chevron collapses the toolbar to its first row
  - [SwRS-MDOKFSTUDIO-PREVIEW-063](../../swrs/preview/SwRS-MDOKFSTUDIO-PREVIEW-063.md): Toolbar, edit bar and table menu tooltips slide in from the left
  - [SwRS-MDOKFSTUDIO-PREVIEW-064](../../swrs/preview/SwRS-MDOKFSTUDIO-PREVIEW-064.md): The toolbar rows unroll and roll up as one block
  - [SwRS-MDOKFSTUDIO-PREVIEW-075](../../swrs/preview/SwRS-MDOKFSTUDIO-PREVIEW-075.md): A collapsed toolbar unrolls once as a hint when a panel opens
  - [SwRS-MDOKFSTUDIO-TRUST-003](../../swrs/trust/SwRS-MDOKFSTUDIO-TRUST-003.md): The host handles page messages the same whatever the trust
- Depends on:
  - [SwRS-MDOKFSTUDIO-WORK-027](../../swrs/workspace/SwRS-MDOKFSTUDIO-WORK-027.md): A view choice made on the page is stored for the workspace
  - [SwRS-MDOKFSTUDIO-WORK-028](../../swrs/workspace/SwRS-MDOKFSTUDIO-WORK-028.md): A new page starts each view choice from its saved or default value
<!-- okf:links:end -->
