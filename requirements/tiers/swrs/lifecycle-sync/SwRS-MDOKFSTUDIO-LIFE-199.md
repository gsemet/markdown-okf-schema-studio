---
type: SwRS
id: SwRS-MDOKFSTUDIO-LIFE-199
uuid: 755a36b5-3f57-4534-b596-47d13cec78ea
title: Splitting a Studio tab makes a source and Studio pair
description: When a new editor group opens whose only tab is a Studio tab of the
  Markdown document that the Studio tab active in the previously active group
  shows, and no source/Studio pair exists, the extension SHALL replace the
  Studio tab of the lower column by the text editor of the document and make the
  two groups the source/Studio pair.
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
  title: A split makes the pair
- id: S2
  title: Splits that make no pair
annotation_exemption: false
exemption_reason:
derived_by: []
default_owner_email: gaetan@xeberon.net
implemented_in_files:
- src/core/navigation/sourceStudioPair.ts
- src/host-vscode/activation.ts
- src/host-vscode/sourceStudioPair.ts
tested_in_files:
- test/core/navigation/sourceStudioPair.test.ts
- test/host/sourceStudioPair.test.ts
- test/integration/realInput/sourceStudioPair.ts
- test/integration/sourceStudioPair.test.ts
---

## Splitting a Studio tab makes a source and Studio pair

### Normative behavior

When a new editor group opens whose only tab is a Studio tab of the Markdown document that the Studio tab active in the previously active group shows, and no source/Studio pair exists, the extension SHALL replace the Studio tab of the lower column by the text editor of the document and make the two groups the source/Studio pair.

### Scenario S1 (nominal): A split makes the pair

- GIVEN a Studio tab of a.md is the active tab of group 1 and no source/Studio pair exists
- WHEN the reader splits it (Split Editor, Split Editor Down, Open to the Side or Open With beside on a.md)
- THEN group 1 (the lower column: left, or top) shows the text editor of a.md at the line shown in Studio, group 2 keeps its Studio tab of a.md, the focus does not move, and the two groups are the source/Studio pair

### Scenario S2 (boundary): Splits that make no pair

| Input | Outcome |
| --- | --- |
| a split of a text tab, Split in Group, a tab moved to another group | no pair; VS Code's own behavior |
| a split while a pair exists | two Studio tabs as VS Code makes them; the existing pair is unchanged |
| the groups restored by a window reload | not read as a split |
| the new group opens a Studio tab of another file than the active Studio tab's | no pair |
| the pair's own anchor mode | starts as every page's does: the saved panel state, else the setting `scrollPreviewWithEditor` |

### Verification notes

- Method: test/core/navigation/sourceStudioPair.test.ts, test/host/sourceStudioPair.test.ts and test/integration/sourceStudioPair.test.ts. The Q20 probe (work of CR-575, 16 cases, VS Code 1.149.0) found the title-bar button, the Split commands, Open to the Side and Open With beside give the same tab and group events and the same custom editor call, so they all make the pair.
- Criteria: each outcome of the scenarios holds.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-LIFE-024](../../strs/lifecycle-sync/StRS-MDOKFSTUDIO-LIFE-024.md): A writer splits a Studio tab into source and Studio, and both panes follow the next Markdown document
<!-- okf:links:end -->
