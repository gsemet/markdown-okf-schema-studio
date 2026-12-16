---
type: SwRS
id: SwRS-MDOKFSTUDIO-DIAG-046
uuid: 936a75a5-c2ea-4120-97d7-2d9ef777c991
title: "A Mermaid diagram under edit is hidden until its editor closes"
description: "While a block editor is open on a Mermaid diagram in edit mode, Markdown
  OKF Studio SHALL hide that diagram and show it again when the editor closes."
project: markdown-okf-schema-studio
scope: diagrams
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-DIAG-001
relates_to:
- SwRS-MDOKFSTUDIO-DIAG-001
scenarios:
- id: S1
  title: A diagram under edit is hidden
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/preview/styles/editModeStyles.markers.ts
tested_in_files:
- test/build/bundleSplit.test.ts
- test/page/diagReq.diagramEdit.requirements.test.ts
- test/visual/scenarioDefinitions2.ts
default_owner_email: gaetan@xeberon.net
---

## A Mermaid diagram under edit is hidden until its editor closes

### Normative behavior

While a block editor is open on a Mermaid diagram in edit mode, Markdown OKF Studio SHALL hide that diagram and show it again when the editor closes.

### Scenario S1 (nominal): A diagram under edit is hidden

| Event | Outcome |
| --- | --- |
| A block editor opens on the diagram block of a Mermaid figure in edit mode | The figure carries data-sphinx-preview-editing true and is not displayed (display none), with the editor placed right after it |
| The editor closes | The attribute is removed and the diagram is displayed again |

### Verification notes

- Method: test/page/diagReq.diagramEdit.requirements.test.ts (a diagram block is hidden while its editor is open and shown again when it closes)
- Method: test/build/bundleSplit.test.ts and test/visual/scenarioDefinitions2.ts (the diagram block is hidden while its editor is open)
- Criteria: the block is hidden only while its editor is open, and displayed again when the editor closes.

### Known issues

- Known issue: There is no live preview of the diagram while it is edited (absent from docs/known-limitations.md).
- Known issue: A theme change still redraws a hidden Mermaid diagram because the theme observer draws every diagram.

### Related requirements

- SwRS-MDOKFSTUDIO-DIAG-001: the Mermaid figure that is hidden

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-DIAG-001](../../strs/diagrams/StRS-MDOKFSTUDIO-DIAG-001.md): A writer reads and inserts Mermaid diagrams that follow the theme
- Relates to:
  - [SwRS-MDOKFSTUDIO-DIAG-001](SwRS-MDOKFSTUDIO-DIAG-001.md): Mermaid fences become inert diagram pictures
<!-- okf:links:end -->
