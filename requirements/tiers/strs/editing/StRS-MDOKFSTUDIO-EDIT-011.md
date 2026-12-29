---
type: StRS
id: StRS-MDOKFSTUDIO-EDIT-011
uuid: 2c3728e5-9234-40d1-a054-256e10cbf1a7
title: "A writer chooses which palette buttons are offered"
description: "When a writer works in a workspace, Markdown OKF Studio SHALL let the
  writer choose a Strict, GFM, MyST or Full set of palette buttons, show only the
  buttons of the chosen set, keep the choice for the workspace, start a workspace
  without a choice in the mode of the settings and make the choice reachable from
  the keyboard."
project: markdown-okf-schema-studio
scope: editing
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
  title: Switch the palette mode and find it again
user_need: "A writer needs to pick the set of palette buttons that matches the Markdown
  flavour of the project, so that the next preview remembers it and the mode changes
  without taking hands off the keyboard; a maintainer needs to set the palette mode
  that all writers of the workspace start with, so that they find the same buttons."
derived_by:
- SwRS-MDOKFSTUDIO-EDIT-072
- SwRS-MDOKFSTUDIO-EDIT-076
- SwRS-MDOKFSTUDIO-EDIT-079
default_owner_email: gaetan@xeberon.net
tested_in_files:
- test/walks/editing-palette.test.ts
accepted_in_files:
- test/integration/acceptance/palette-slash.acceptance.ts
---

## A writer chooses which palette buttons are offered

### Normative behavior

When a writer works in a workspace, Markdown OKF Studio SHALL let the writer choose a Strict, GFM,
MyST or Full set of palette buttons, show only the buttons of the chosen set, keep the choice for
the workspace, start a workspace without a choice in the mode of the settings and make the choice
reachable from the keyboard.

### Preserved stakeholder intent

Writers expect the palette to match the flavour of their project and to remember their choice.

A writer needs to pick the set of palette buttons that matches the Markdown flavour of the project,
so that the next preview remembers it and the mode changes without taking hands off the keyboard; a
maintainer needs to set the palette mode that all writers of the workspace start with, so that they
find the same buttons.

### Rationale and constraints

- The four sets are nested: GFM holds the Strict buttons, MyST holds the GFM buttons and Full holds the MyST buttons and adds charts and diagrams.
- The mode changes the buttons and the slash menu only, never how the preview renders a document.
- A table cell editor offers the inline buttons of the chosen set that make sense in a cell, and has no mode choice.
- When a workspace has not chosen a palette mode yet, its palettes start in the mode given by the settings, and in the GitHub Flavored Markdown mode when the settings give none.
- A mode the writer chose in the workspace always wins over the setting.
- The documented key combination in a block editor moves the focus to the palette mode choice and lets the writer come back to the text from the keyboard; it uses the command key of the platform.

### Use case diagram

```mermaid
stateDiagram-v2
    direction LR
    state "Full: Strict, GFM, MyST buttons and charts and diagrams" as Full
    state "MyST: Strict and GFM buttons and MyST constructs" as MyST
    state "GFM: Strict buttons and GFM constructs" as GFM
    state "Strict: Markdown buttons" as Strict
    [*] --> GFM: no choice yet and no setting
    Strict --> GFM: the next set adds buttons
    GFM --> MyST: the next set adds buttons
    MyST --> Full: the next set adds buttons
    Full --> MyST: the writer picks a smaller set
    MyST --> GFM: the writer picks a smaller set
    GFM --> Strict: the writer picks a smaller set
    state "Stored for the workspace" as Stored
    Strict --> Stored: the writer picks a mode, the host validates and stores it
    GFM --> Stored: the writer picks a mode, the host validates and stores it
    MyST --> Stored: the writer picks a mode, the host validates and stores it
    Full --> Stored: the writer picks a mode, the host validates and stores it
    Stored --> [*]: the next preview starts in the stored mode
```

The sets are nested, and a writer moves between them with the mode select or from the keyboard; the choice is validated, stored for the workspace and used by the next preview.

### Main paths

#### Path S1: Switch the palette mode and find it again

1. A block text box is open in edit mode
   - SwRS-MDOKFSTUDIO-EDIT-076: the writer presses Cmd+Shift+M, or Ctrl+Shift+M elsewhere, and the focus moves to the mode select
2. The focus is in the mode select
   - SwRS-MDOKFSTUDIO-EDIT-072: the writer chooses another mode and the palette lists the buttons of that mode
   - Option SwRS-MDOKFSTUDIO-WORK-027 (refusal): a mode other than strict, gfm, myst or full is refused and the stored mode stays
3. The palette shows the buttons of the chosen mode
   - SwRS-MDOKFSTUDIO-WORK-027: the choice is kept in the saved state of the panel and stored for the workspace
4. The mode is stored for the workspace
   - SwRS-MDOKFSTUDIO-WORK-028: a new page starts in the stored mode, else in the mode given by the setting
5. A new preview opens with the same palette mode

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derived by:
  - [SwRS-MDOKFSTUDIO-EDIT-072](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-072.md): The palette mode decides the button sets, in registry order
  - [SwRS-MDOKFSTUDIO-EDIT-076](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-076.md): A key chord moves focus to the palette mode select and back
  - [SwRS-MDOKFSTUDIO-EDIT-079](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-079.md): A palette control press keeps the focus, leaving the frame saves once
- Depends on:
  - [SwRS-MDOKFSTUDIO-WORK-027](../../swrs/workspace/SwRS-MDOKFSTUDIO-WORK-027.md): A view choice made on the page is stored for the workspace
  - [SwRS-MDOKFSTUDIO-WORK-028](../../swrs/workspace/SwRS-MDOKFSTUDIO-WORK-028.md): A new page starts each view choice from its saved or default value
<!-- okf:links:end -->
