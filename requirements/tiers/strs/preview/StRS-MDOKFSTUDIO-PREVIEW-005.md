---
type: StRS
id: StRS-MDOKFSTUDIO-PREVIEW-005
uuid: 9806c49c-5f3c-41ac-a8af-165b5cae728f
title: A reader chooses how wide the text column is
description: When a writer sets the maximum width of the text column or a reader
  presses the Width button, Markdown OKF Studio SHALL limit and centre the
  column of every preview to that width, cycle between Margin, Auto and Full
  width modes, remember the mode for the workspace, and follow later changes of
  the setting.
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
depends_on:
- SwRS-MDOKFSTUDIO-WORK-027
- SwRS-MDOKFSTUDIO-WORK-028
scenarios:
- id: S1
  title: Change the width mode
- id: S2
  title: Set the width in the settings
user_need: A reader needs to switch with one button between a narrow reading
  column, a column that lets wide content out and the full pane, to find the
  choice again on coming back, to see wide tables, pictures and diagrams in full
  in Auto when the pane has room, and to rely on Margin for a readable column
  and on Full width for the whole pane, and a writer needs to choose how wide
  the text column is, from a narrow measure to the whole pane, so that every
  open preview follows.
derived_by:
- SwRS-MDOKFSTUDIO-PREVIEW-017
- SwRS-MDOKFSTUDIO-PREVIEW-020
- SwRS-MDOKFSTUDIO-PREVIEW-021
- SwRS-MDOKFSTUDIO-PREVIEW-022
- SwRS-MDOKFSTUDIO-PREVIEW-025
default_owner_email: gaetan@xeberon.net
supersedes: []
tested_in_files:
- test/walks/preview.test.ts
accepted_in_files:
- test/integration/acceptance/layout-width.acceptance.ts
---

## A reader chooses how wide the text column is

### Normative behavior

When a writer sets the maximum width of the text column or a reader presses the Width
button, Markdown OKF Studio SHALL limit and centre the column of every preview to that width, cycle
between Margin, Auto and Full width modes, remember the mode for the workspace, and follow later
changes of the setting.

### Preserved stakeholder intent

A reader needs to switch with one button between a narrow reading column, a column that lets wide
content out and the full pane, to find the choice again on coming back, to see wide tables, pictures
and diagrams in full in Auto when the pane has room, and to rely on Margin for a readable column and
on Full width for the whole pane, and a writer needs to choose how wide the text column is,
from a narrow measure to the whole pane, so that every open preview follows.

### Rationale and constraints

- The setting maxContentWidth limits and centres the column, 0 lifts the limit, an invalid value falls back to the default, and open previews follow a change without reloading the editor.
- The Width button goes Margin, Auto, Full width, then Margin again, and its icon, label and tooltip say which mode is active.
- The choice is kept for the workspace; at start the saved page state wins over the stored workspace preference, which wins over Margin.
- Margin keeps tables, code blocks and figures inside the text column; they scroll or wrap instead of leaving it.
- In Auto, a table, figure, image, code block or Mermaid diagram wider than the column uses the available width, centred and clear of the pane edges; elements that are not wider are left alone, and an element being edited keeps the column width.
- Full width removes the column limit and keeps a small gutter on each side.
- In every mode, content narrower than the column is centred at its own width and the page stays readable beside the open table of contents.

### Use case diagram

```mermaid
stateDiagram-v2
    [*] --> Margin: nothing stored
    Margin --> Auto: the Width button
    Auto --> Full: the Width button
    Full --> Margin: the Width button
    Margin: Blocks stay in the text column
    Auto: Wide blocks break out of the column
    Full: No column limit and a small gutter
    Margin --> Margin: the maxContentWidth setting changed
    Auto --> Auto: the maxContentWidth setting changed
    Full --> Full: the maxContentWidth setting changed
    note right of Margin: reopening the preview starts from the stored mode
```

The Width button cycles the three modes, and the setting applies in each of them.

### Main paths

#### Path S1: Change the width mode

1. The text column is as wide as the setting says
   - SwRS-MDOKFSTUDIO-PREVIEW-020: the reader presses the Width button and the mode goes Margin, Auto, Full width, back to Margin, keeping the reading line
   - Option SwRS-MDOKFSTUDIO-PREVIEW-020 (boundary): no reading position is known yet
2. The width mode has changed
   - SwRS-MDOKFSTUDIO-PREVIEW-022: in Auto, a table, figure, image, code block or Mermaid diagram wider than the column is widened up to the available area
   - Option SwRS-MDOKFSTUDIO-PREVIEW-021 (nominal): in Full width the column limit is lifted and the page keeps a 16 px gutter
   - Option SwRS-MDOKFSTUDIO-PREVIEW-025 (nominal): in Auto, a table whose column minimums fit stays inside the text column
3. Wide content is drawn at the width it needs
   - SwRS-MDOKFSTUDIO-WORK-027: the page keeps the choice in the saved panel state and the host stores it for the workspace
   - Option SwRS-MDOKFSTUDIO-WORK-027 (refusal): the host refuses a value outside the table
4. The width choice is kept for the workspace

#### Path S2: Set the width in the settings

1. The setting maxContentWidth is changed
   - SwRS-MDOKFSTUDIO-PREVIEW-017: the page shows a text column exactly that wide, centred in a wider pane
   - Option SwRS-MDOKFSTUDIO-PREVIEW-017 (boundary): a value of 0 lifts the limit
2. The text column is as wide as the setting says

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derived by:
  - [SwRS-MDOKFSTUDIO-PREVIEW-017](../../swrs/preview/SwRS-MDOKFSTUDIO-PREVIEW-017.md): The text column width follows the maximum content width setting
  - [SwRS-MDOKFSTUDIO-PREVIEW-020](../../swrs/preview/SwRS-MDOKFSTUDIO-PREVIEW-020.md): The Width button cycles Margin, Auto and Full width, keeping the line
  - [SwRS-MDOKFSTUDIO-PREVIEW-021](../../swrs/preview/SwRS-MDOKFSTUDIO-PREVIEW-021.md): Margin keeps blocks in the column and Full removes the limit
  - [SwRS-MDOKFSTUDIO-PREVIEW-022](../../swrs/preview/SwRS-MDOKFSTUDIO-PREVIEW-022.md): Auto width lets wide blocks break out of the column
  - [SwRS-MDOKFSTUDIO-PREVIEW-025](../../swrs/preview/SwRS-MDOKFSTUDIO-PREVIEW-025.md): Auto keeps a table in the column when its minimum widths fit
- Depends on:
  - [SwRS-MDOKFSTUDIO-WORK-027](../../swrs/workspace/SwRS-MDOKFSTUDIO-WORK-027.md): A view choice made on the page is stored for the workspace
  - [SwRS-MDOKFSTUDIO-WORK-028](../../swrs/workspace/SwRS-MDOKFSTUDIO-WORK-028.md): A new page starts each view choice from its saved or default value
<!-- okf:links:end -->
