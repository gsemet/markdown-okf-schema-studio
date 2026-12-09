---
type: SwRS
id: SwRS-MDOKFSTUDIO-LIFE-202
uuid: b5797403-577f-4b75-928a-426de637dc7a
title: The source and Studio pair is restored after a window reload
description: After a window reload, when the group at the stored source column
  holds a Markdown text tab and the group at the stored Studio column holds a
  Studio tab, the extension SHALL restore the source/Studio pair without
  opening, moving or closing a tab, and SHALL otherwise drop the stored record.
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
  title: The pair comes back
- id: S2
  title: No pair to restore
annotation_exemption: false
exemption_reason:
derived_by: []
default_owner_email: gaetan@xeberon.net
implemented_in_files:
- src/core/navigation/sourceStudioPair.ts
- src/host-vscode/sourceStudioPair.ts
tested_in_files:
- test/core/navigation/sourceStudioPair.test.ts
- test/host/sourceStudioPair.test.ts
- test/integration/reloadPair.ts
---

## The source and Studio pair is restored after a window reload

### Normative behavior

After a window reload, when the group at the stored source column holds a Markdown text tab and the group at the stored Studio column holds a Studio tab, the extension SHALL restore the source/Studio pair without opening, moving or closing a tab, and SHALL otherwise drop the stored record.

### Scenario S1 (nominal): The pair comes back

- GIVEN a pair made by a split, with the Studio pane's anchor off or on
- WHEN the window reloads and both groups hold their roles
- THEN the pair is back on the same groups with the same link, no tab is opened, moved or closed, the restored groups are not read as a split, and opening another Markdown file makes both panes follow when linked

### Scenario S2 (boundary): No pair to restore

| Input | Outcome |
| --- | --- |
| a group is gone, or a tab was not restored | the record is removed; no pair |
| the record is malformed or cannot be read | the record is removed; no pair |
| the pair ends | the record is removed |
| any case | no message is shown and no tab is opened, moved or closed |

### Verification notes

- Method: test/core/navigation/sourceStudioPair.test.ts and test/integration/reloadPair.ts, run by test/integration/reload-suite.ts (a real window that reloads), and test/host/sourceStudioPair.test.ts.
- Criteria: each outcome of the scenarios holds.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-LIFE-024](../../strs/lifecycle-sync/StRS-MDOKFSTUDIO-LIFE-024.md): A writer splits a Studio tab into source and Studio, and both panes follow the next Markdown document
<!-- okf:links:end -->
