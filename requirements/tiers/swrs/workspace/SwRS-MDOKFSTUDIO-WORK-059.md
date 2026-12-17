---
type: SwRS
id: SwRS-MDOKFSTUDIO-WORK-059
uuid: f2572682-cf79-476a-93f5-fdb8173ec7f9
title: Markdown OKF Studio shares one render between previews of a document
description: Markdown OKF Studio SHALL share one render between previews of the
  same document, revision and render options, and defer the render of a hidden
  panel until it is shown.
project: markdown-okf-schema-studio
scope: workspace
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-WORK-003
annotation_exemption: false
exemption_reason:
relates_to:
- SwRS-MDOKFSTUDIO-WORK-010
scenarios:
- id: S1
  title: Hidden panels and shared renders
derived_by: []
implemented_in_files:
- src/session/sharedRenders.ts
tested_in_files:
- test/session/previewManager.test.ts
- test/session/sharedRenders.test.ts
default_owner_email: gaetan@xeberon.net
---

## Markdown OKF Studio shares one render between previews of a document

### Normative behavior

Markdown OKF Studio SHALL share one render between previews of the same document, revision and render options, and defer the render of a hidden panel until it is shown.

### Scenario S1 (boundary): Hidden panels and shared renders

| Input | Outcome |
| --- | --- |
| a preview whose panel is hidden and a change, a refresh or a document switch | no render starts; the preview is marked dirty |
| the dirty panel is shown | one render starts, and the mark is cleared |
| two previews of the same document at the same revision, workspace root, trust state, restricted-reads state and PlantUML engine | one render serves both; each receives its own stage with its own request id |
| a file the render may have read changes, a setting changes, files are renamed or a refresh is requested | the next request renders again instead of joining a finished render |

### Verification notes

- Method: test/session/previewManager.test.ts "two previews of one document and revision share one render, each with its own request id" and "a hidden panel does not render until it is shown, then renders once" (renders counted through the render override: 2 before the change for two previews and 2 for a hidden panel, 1 and 0 after); test/session/sharedRenders.test.ts (join, release with the last copy, new revision, invalidation).
- Criteria: two previews of one document and revision cost one render each with its own request id; a hidden panel renders once when it is shown.

### Related requirements

- SwRS-MDOKFSTUDIO-WORK-010: the render queued after a short pause when the text changes

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-WORK-003](../../strs/workspace/StRS-MDOKFSTUDIO-WORK-003.md): A writer sees the preview update in place as the text changes
- Relates to:
  - [SwRS-MDOKFSTUDIO-WORK-010](SwRS-MDOKFSTUDIO-WORK-010.md): Typing queues a render after a short pause and writes no file
<!-- okf:links:end -->
