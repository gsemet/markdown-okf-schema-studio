---
type: SwRS
id: SwRS-MDOKFSTUDIO-WORK-024
uuid: 42644ca2-4555-4d4c-b932-d21aa5be55a7
title: "Markdown OKF Studio runs beside the built-in Markdown preview"
description: "While the extension runs, Markdown OKF Studio SHALL open its side preview
  beside an open built-in Markdown preview and leave that preview, its commands, the
  native text diff and its settings as they were."
project: markdown-okf-schema-studio
scope: workspace
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-WORK-001
depends_on: []
scenarios:
- id: S1
  title: Both open
- id: S2
  title: Stock settings snapshot
- id: S3
  title: Studio settings
- id: S4
  title: Native diff
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/host-vscode/activation.ts
tested_in_files:
- test/core/configuration/settingsRegistry.test.ts
- test/host/openAtLine.test.ts
- test/integration/stockCoexistence.test.ts
default_owner_email: gaetan@xeberon.net
---

## Markdown OKF Studio runs beside the built-in Markdown preview

### Normative behavior

While the extension runs, Markdown OKF Studio SHALL open its side preview beside an open built-in
Markdown preview and leave that preview, its commands, the native text diff and its settings as they
were.

### Scenario S1 (nominal): Both open

- GIVEN the built-in preview of preview.md open
- WHEN the reader runs Open Preview to Side
- THEN both previews are open and the built-in commands such as markdown.showPreviewToSide and markdown.preview.refresh still exist

### Scenario S2 (nominal): Stock settings snapshot

- GIVEN a snapshot of the built-in preview settings
- WHEN the Studio side preview opens beside the built-in preview
- THEN the snapshot is equal

### Scenario S3 (boundary): Studio settings

- GIVEN a change of a Studio setting
- WHEN it is saved
- THEN no markdown.* key is written

### Scenario S4 (boundary): Native diff

- GIVEN a text diff of two Markdown files while the Studio is installed
- WHEN the reader opens it
- THEN the native text diff opens as usual (the test opens the diff before it runs a Studio command, so the extension is not yet active at that moment)

### Verification notes

- Method: test/integration/stockCoexistence.test.ts (both open, stock settings snapshot by snapshotStockSettings before and after, native diff). The Studio settings scenario is checked in test/core/configuration/settingsRegistry.test.ts (own prefix, no write to a markdown.* setting, one reader); it is checked by reading the code, where no write to a markdown.* key exists; since CR-445 the one source that writes a setting is src/host-vscode/vscodeHost.ts, for the Studio settings and workbench.editorAssociations only (test/core/configuration/settingsRegistry.test.ts, writers assertion; test/host/openAtLine.test.ts, the writer refuses a markdown.preview key).
- Criteria: the two snapshots are equal, the stock custom editor tab count does not drop and the diff tab opens.
- Statement detail (scenario S2): the settings left as they were are every markdown.preview setting and every style setting of the built-in Markdown preview.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-WORK-001](../../strs/workspace/StRS-MDOKFSTUDIO-WORK-001.md): A writer opens previews beside the editor or as tabs
<!-- okf:links:end -->
