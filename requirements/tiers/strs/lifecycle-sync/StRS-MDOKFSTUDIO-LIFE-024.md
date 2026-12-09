---
type: StRS
id: StRS-MDOKFSTUDIO-LIFE-024
uuid: 1f571757-43c8-49ca-98e3-f46aecf3632e
title: A writer splits a Studio tab into source and Studio, and both panes
  follow the next Markdown document
description: When the writer splits a Studio tab of a Markdown document, the
  Studio SHALL show the raw text beside Studio, scroll and follow the Markdown
  document opened in either pane together while the anchor button is on, and
  keep each pane to its role.
project: markdown-okf-schema-studio
scope: lifecycle-sync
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
user_need: As a writer, I split a Studio tab and get the raw text on the left
  and Studio on the right, scrolling together and following the Markdown
  document I open in either pane, until I unlink them or close a pane.
default_owner_email: gaetan@xeberon.net
derived_by:
- SwRS-MDOKFSTUDIO-LIFE-199
- SwRS-MDOKFSTUDIO-LIFE-200
- SwRS-MDOKFSTUDIO-LIFE-201
- SwRS-MDOKFSTUDIO-LIFE-202
- SwRS-MDOKFSTUDIO-LIFE-203
---

## A writer splits a Studio tab into source and Studio, and both panes follow the next Markdown document

### Normative behavior

When the writer splits a Studio tab of a Markdown document, the Studio SHALL show the raw text beside Studio, scroll and follow the Markdown document opened in either pane together while the anchor button is on, and keep each pane to its role.

### Preserved stakeholder intent

As a writer, I split a Studio tab and get the raw text on the left and Studio on the right, scrolling together and following the Markdown document I open in either pane, until I unlink them or close a pane.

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
   - SwRS-MDOKFSTUDIO-LIFE-199: the lower column shows the raw text, the other keeps Studio, and the two are the pair
2. The writer opens another Markdown file in either pane
   - SwRS-MDOKFSTUDIO-LIFE-200: both panes show it, each in its role
3. The writer reloads the window
   - SwRS-MDOKFSTUDIO-LIFE-202: the pair comes back

#### Path S2: Unlink, relink and end the pair

1. The writer turns the Anchor button of the Studio pane off, then on
   - SwRS-MDOKFSTUDIO-LIFE-201: scrolling and following stop, then resume on the Studio pane's document
2. The writer closes a pane
   - SwRS-MDOKFSTUDIO-LIFE-203: the pair ends and the other pane is an ordinary group

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derived by:
  - [SwRS-MDOKFSTUDIO-LIFE-199](../../swrs/lifecycle-sync/SwRS-MDOKFSTUDIO-LIFE-199.md): Splitting a Studio tab makes a source and Studio pair
  - [SwRS-MDOKFSTUDIO-LIFE-200](../../swrs/lifecycle-sync/SwRS-MDOKFSTUDIO-LIFE-200.md): The linked pair follows any Markdown document that becomes active in either pane
  - [SwRS-MDOKFSTUDIO-LIFE-201](../../swrs/lifecycle-sync/SwRS-MDOKFSTUDIO-LIFE-201.md): The Anchor button of the Studio pane links scrolling and document following
  - [SwRS-MDOKFSTUDIO-LIFE-202](../../swrs/lifecycle-sync/SwRS-MDOKFSTUDIO-LIFE-202.md): The source and Studio pair is restored after a window reload
  - [SwRS-MDOKFSTUDIO-LIFE-203](../../swrs/lifecycle-sync/SwRS-MDOKFSTUDIO-LIFE-203.md): The source and Studio pair ends when a group closes or a pane loses its role
<!-- okf:links:end -->
