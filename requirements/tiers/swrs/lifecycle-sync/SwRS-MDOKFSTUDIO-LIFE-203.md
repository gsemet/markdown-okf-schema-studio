---
type: SwRS
id: SwRS-MDOKFSTUDIO-LIFE-203
uuid: 6b444cd6-1498-443b-9cbd-6d26760880b4
title: The source and Studio pair ends when a group closes or a pane loses its
  role
description: When one group of the source/Studio pair closes or a pane has no
  tab left in its role, the extension SHALL end the pair without closing or
  opening a tab, and SHALL keep the pair while Open as Text or Open in Studio
  leaves a tab of the role in the pane.
project: markdown-okf-schema-studio
scope: lifecycle-sync
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-LIFE-024
scenarios:
- id: S1
  title: Closing a pane ends the pair
- id: S2
  title: Open as Text and Open in Studio
annotation_exemption: false
exemption_reason:
derived_by: []
default_owner_email: gaetan@xeberon.net
implemented_in_files:
- src/core/navigation/sourceStudioPair.ts
- src/host-vscode/sourceStudioPair.ts
tested_in_files:
- test/core/navigation/sourceStudioPair.test.ts
- test/integration/sourceStudioPair.test.ts
---

## The source and Studio pair ends when a group closes or a pane loses its role

### Normative behavior

When one group of the source/Studio pair closes or a pane has no tab left in its role, the extension SHALL end the pair without closing or opening a tab, and SHALL keep the pair while Open as Text or Open in Studio leaves a tab of the role in the pane.

### Scenario S1 (nominal): Closing a pane ends the pair

- GIVEN a pair
- WHEN the reader closes the Studio pane's group, or the last Markdown text tab of the source pane
- THEN the pair ends, no tab is closed or opened by the extension, the remaining pane is an ordinary group, opening another file changes only the active group, and a new split of a Studio tab makes a new pair

### Scenario S2 (boundary): Open as Text and Open in Studio

| Input | Outcome |
| --- | --- |
| Open as Text in the Studio pane while it holds another Studio tab | the pair stays |
| Open as Text in the Studio pane while it holds no other Studio tab | the pair ends |
| Open in Studio in the source pane while it holds another Markdown text tab | the pair stays |
| Open in Studio in the source pane while it holds no other Markdown text tab | the pair ends |
| a third group | never joins the pair and is never touched |
| a non-Markdown tab in a pane | does not end the pair |

### Verification notes

- Method: test/core/navigation/sourceStudioPair.test.ts and test/integration/sourceStudioPair.test.ts.
- Criteria: each outcome of the scenarios holds.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-LIFE-024](../../strs/lifecycle-sync/StRS-MDOKFSTUDIO-LIFE-024.md): A writer splits a Studio tab into source and Studio, and both panes follow the next Markdown document
<!-- okf:links:end -->
