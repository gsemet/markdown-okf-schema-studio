---
type: StRS
id: StRS-MDOKFSTUDIO-PREVIEW-008
uuid: 44699f81-f877-4ace-8afa-6d681aafc289
title: A reader keeps the chosen theme for the whole workspace
description: When a reader picks a theme mode, Markdown OKF Studio SHALL
  remember it for the workspace and use it the next time the preview opens, and
  show Cream in a workspace where no theme was chosen.
project: markdown-okf-schema-studio
scope: preview
req_lifecycle: proposed
status: stable
origin: native
tier: StRS
derives_from: []
depends_on:
- SwRS-MDOKFSTUDIO-WORK-027
- SwRS-MDOKFSTUDIO-WORK-028
scenarios:
- id: S1
  title: Pick a theme and find it again
user_need: A reader needs to pick a theme once and find every preview of the
  workspace in it, also after a window reload, to see a calm warm paper page on
  the first opening whatever the VS Code theme is, and to see a preview opened
  or restored on a slow machine in the colours of the current VS Code theme, so
  that a damaged stored theme setting never breaks the preview.
derived_by:
- SwRS-MDOKFSTUDIO-PREVIEW-026
- SwRS-MDOKFSTUDIO-PREVIEW-027
default_owner_email: gaetan@xeberon.net
tested_in_files:
- test/walks/preview.test.ts
accepted_in_files:
- test/integration/acceptance/theme-zoom.acceptance.ts
---

## A reader keeps the chosen theme for the whole workspace

### Normative behavior

When a reader picks a theme mode, Markdown OKF Studio SHALL remember it for the workspace and use it
the next time the preview opens, and show Cream in a workspace where no theme was chosen.

### Preserved stakeholder intent

A reader needs to pick a theme once and find every preview of the workspace in it, also after a
window reload, to see a calm warm paper page on the first opening whatever the VS Code theme is, and
to see a preview opened or restored on a slow machine in the colours of the current VS Code theme,
so that a damaged stored theme setting never breaks the preview.

### Rationale and constraints

- The choice is per workspace, not per document; a restored panel also keeps its own last mode.
- Precedence at start: the mode stored for the workspace, then the mode saved with the panel, then Cream.
- If VS Code cannot save the choice, the choice still holds until the window closes and an error is written to the log; the reader sees no message.
- Cream is the built-in default, shown before any click on a light and on a dark VS Code theme; it is not stored as if the reader had chosen it, so a later change of the default reaches readers who never picked a theme.
- A theme the reader picked always wins over the default.
- VS Code can deliver the theme announcement before the page script listens; the page therefore reports that it is ready and the host answers with the live theme.
- The same answer carries the editor pairing, which belongs to the lifecycle-sync requirements.
- A value that is not one of Current, Dark, White and Cream is dropped without any message; the workspace then counts as having no stored choice.

### Use case diagram

```mermaid
sequenceDiagram
    actor Reader
    participant Page as Preview page
    participant Host as Host
    participant Store as Workspace state
    Reader->>Page: press the Theme button
    Page->>Host: the chosen mode
    alt a known mode
        Host->>Store: store the mode
    else an unknown mode
        Host-->>Page: dropped, the stored mode stays
    end
    Reader->>Page: reopen the preview
    Page->>Host: ready
    Host-->>Page: the stored workspace mode, else the saved panel mode, else Cream
```

An unknown mode is dropped and the stored mode stays.

### Main paths

#### Path S1: Pick a theme and find it again

1. The page is shown in one theme mode
   - SwRS-MDOKFSTUDIO-WORK-027: the reader picks a mode, and the host validates it and stores it for the workspace
   - Option SwRS-MDOKFSTUDIO-WORK-027 (refusal): a mode other than current, dark, white or cream is dropped and the stored mode does not change
2. The mode is stored for the workspace
   - SwRS-MDOKFSTUDIO-WORK-028: the preview opens again and starts from the stored workspace value
   - Option SwRS-MDOKFSTUDIO-WORK-028 (refusal): an invalid value is ignored and the next source is used
3. The page is shown in the mode the reader picked

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derived by:
  - [SwRS-MDOKFSTUDIO-PREVIEW-026](../../swrs/preview/SwRS-MDOKFSTUDIO-PREVIEW-026.md): The Theme button cycles Current, Dark, White and Cream
  - [SwRS-MDOKFSTUDIO-PREVIEW-027](../../swrs/preview/SwRS-MDOKFSTUDIO-PREVIEW-027.md): The Current mode follows the VS Code theme and redraws on change
- Depends on:
  - [SwRS-MDOKFSTUDIO-WORK-027](../../swrs/workspace/SwRS-MDOKFSTUDIO-WORK-027.md): A view choice made on the page is stored for the workspace
  - [SwRS-MDOKFSTUDIO-WORK-028](../../swrs/workspace/SwRS-MDOKFSTUDIO-WORK-028.md): A new page starts each view choice from its saved or default value
<!-- okf:links:end -->
