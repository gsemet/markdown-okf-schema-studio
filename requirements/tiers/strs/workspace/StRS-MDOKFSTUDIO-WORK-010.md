---
type: StRS
id: StRS-MDOKFSTUDIO-WORK-010
uuid: 1f571757-43c8-49ca-98e3-f46aecf3632e
title: "A writer splits a Studio tab into source and Studio panes"
description: "When a writer splits a Studio tab of a Markdown document, Markdown OKF
  Studio SHALL show the raw text beside Studio and, while the anchor button is on,
  scroll the panes together and follow the document opened in either."
project: markdown-okf-schema-studio
scope: workspace
req_lifecycle: proposed
status: stable
origin: native
tier: StRS
derives_from: []
scenarios:
- id: S1
  title: Split a Studio tab and read the text beside Studio
- id: S2
  title: Unlink, relink and end the pair
user_need: "A writer needs the raw text beside Studio, scrolling together and following
  the opened document until the panes are unlinked, so that source and rendering are
  read side by side."
default_owner_email: gaetan@xeberon.net
derived_by:
- SwRS-MDOKFSTUDIO-WORK-050
- SwRS-MDOKFSTUDIO-WORK-051
- SwRS-MDOKFSTUDIO-WORK-052
- SwRS-MDOKFSTUDIO-WORK-053
- SwRS-MDOKFSTUDIO-WORK-054
tested_in_files:
- test/walks/workspace.test.ts
accepted_in_files:
- test/integration/reloadPair.ts
---

## A writer splits a Studio tab into source and Studio panes

### Normative behavior

When a writer splits a Studio tab of a Markdown document, Markdown OKF Studio SHALL show the raw
text beside Studio and, while the anchor button is on, scroll the panes together and follow the
document opened in either.

### Preserved stakeholder intent

A writer needs the raw text beside Studio, scrolling together and following the opened document
until the panes are unlinked, so that source and rendering are read side by side.

### Rationale and constraints

- No new command, menu entry or button: VS Code's own split makes the pair, and so does any opening beside the active Studio tab of the same file (the extension cannot tell them apart).
- One link, the anchor button of the Studio pane, governs scrolling together and document following; the user setting `scrollPreviewWithEditor` is only the starting link of a new pair.
- At most one pair per window; a split while a pair exists is VS Code's own split.
- No step discards an unsaved change.

### Use case diagram

```mermaid
flowchart LR
    W([Writer]) -->|splits a Studio tab| P[Text on the left, Studio on the right]
    W -->|opens another Markdown file in either pane| F[Both panes follow]
    W -->|turns the Anchor button off| U[Panes scroll and navigate independently]
```

### Main paths

#### Path S1: Split a Studio tab and read the text beside Studio

1. The writer splits a Studio tab of a Markdown file
   - SwRS-MDOKFSTUDIO-WORK-050: the lower column shows the raw text, the other keeps Studio, and the two are the pair
2. The writer opens another Markdown file in either pane
   - SwRS-MDOKFSTUDIO-WORK-051: both panes show it, each in its role
3. The writer reloads the window
   - SwRS-MDOKFSTUDIO-WORK-053: the pair comes back

#### Path S2: Unlink, relink and end the pair

1. The writer turns the Anchor button of the Studio pane off, then on
   - SwRS-MDOKFSTUDIO-WORK-052: scrolling and following stop, then resume on the Studio pane's document
2. The writer closes a pane
   - SwRS-MDOKFSTUDIO-WORK-054: the pair ends and the other pane is an ordinary group

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derived by:
  - [SwRS-MDOKFSTUDIO-WORK-050](../../swrs/workspace/SwRS-MDOKFSTUDIO-WORK-050.md): Splitting a Studio tab makes a source and Studio pair
  - [SwRS-MDOKFSTUDIO-WORK-051](../../swrs/workspace/SwRS-MDOKFSTUDIO-WORK-051.md): The linked pair follows any Markdown document opened in either pane
  - [SwRS-MDOKFSTUDIO-WORK-052](../../swrs/workspace/SwRS-MDOKFSTUDIO-WORK-052.md): The Anchor button of the Studio pane links scrolling and following
  - [SwRS-MDOKFSTUDIO-WORK-053](../../swrs/workspace/SwRS-MDOKFSTUDIO-WORK-053.md): The source and Studio pair is restored after a window reload
  - [SwRS-MDOKFSTUDIO-WORK-054](../../swrs/workspace/SwRS-MDOKFSTUDIO-WORK-054.md): The pair ends when a group closes or a pane loses its role
<!-- okf:links:end -->
