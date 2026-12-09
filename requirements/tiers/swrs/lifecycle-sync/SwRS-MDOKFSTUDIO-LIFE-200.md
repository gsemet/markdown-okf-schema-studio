---
type: SwRS
id: SwRS-MDOKFSTUDIO-LIFE-200
uuid: 3e8d6a85-8d82-444c-9969-c481bf3fb3a6
title: The linked pair follows any Markdown document that becomes active in
  either pane
description: While the source/Studio pair is linked, when a Markdown document
  other than the pair's becomes the active tab of one of its panes, the
  extension SHALL show that document in each pane in the pane's role, with the
  tab kind of the opening, and SHALL ignore non-Markdown documents, diffs and
  other groups.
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
  title: Both panes follow
- id: S2
  title: Ignored openings
annotation_exemption: false
exemption_reason:
derived_by: []
default_owner_email: gaetan@xeberon.net
implemented_in_files:
- src/core/navigation/sourceStudioPair.ts
- src/host-vscode/activation.ts
- src/host-vscode/sourceStudioPair.ts
- src/host-vscode/studioTabs.ts
tested_in_files:
- test/core/navigation/sourceStudioPair.test.ts
- test/host/sourceStudioPair.test.ts
- test/integration/realInput/sourceStudioPair.ts
- test/integration/sourceStudioPair.test.ts
---

## The linked pair follows any Markdown document that becomes active in either pane

### Normative behavior

While the source/Studio pair is linked, when a Markdown document other than the pair's becomes the active tab of one of its panes, the extension SHALL show that document in each pane in the pane's role, with the tab kind of the opening, and SHALL ignore non-Markdown documents, diffs and other groups.

### Scenario S1 (nominal): Both panes follow

- GIVEN a linked pair on a.md, a.md as text in group 1 and in Studio in group 2
- WHEN the reader opens b.md by a link in either pane, an Explorer click, Quick Open, search, Back or Next, or Go Back
- THEN group 1 shows the text editor of b.md, group 2 shows the Studio tab of b.md, each pane keeps its role, a preview tab opens as a preview tab in both panes and a kept tab as kept tabs, and a link followed in the Studio pane opens in the Studio pane at its line or heading even when a Studio tab of the target is open in a third group

### Scenario S2 (boundary): Ignored openings

| Input | Outcome |
| --- | --- |
| a non-Markdown document, a diff, the settings editor opens in a pane | the pair stays on its last Markdown document |
| a Markdown document opens in a group outside the pair | the pair is unchanged |
| the next Markdown document opens after a non-Markdown one | both panes follow it |
| Open as Text or Open in Studio on the pair's own document | no following |
| the pair is unlinked | only the pane the document opened in changes |
| any case | no tab of another document is closed; the only tab closed is one replaced by the other view of the same file |

### Verification notes

- Method: test/core/navigation/sourceStudioPair.test.ts and test/integration/sourceStudioPair.test.ts (a real VS Code window).
- Criteria: each outcome of the scenarios holds.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-LIFE-024](../../strs/lifecycle-sync/StRS-MDOKFSTUDIO-LIFE-024.md): A writer splits a Studio tab into source and Studio, and both panes follow the next Markdown document
<!-- okf:links:end -->
