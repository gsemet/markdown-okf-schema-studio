---
type: SwRS
id: SwRS-MDOKFSTUDIO-WORK-058
uuid: 9424351b-d023-446a-9881-dcba50f146f5
title: Markdown OKF Studio lets the newest restored panel follow the editor
description: When VS Code restores several panels, Markdown OKF Studio SHALL let
  only the newest follow the active editor, the older ones becoming fixed
  previews titled with the bare file name.
project: markdown-okf-schema-studio
scope: workspace
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-WORK-001
annotation_exemption: false
exemption_reason:
relates_to:
- SwRS-MDOKFSTUDIO-WORK-009
scenarios:
- id: S1
  title: Two restored panels
- id: S2
  title: One restored panel
derived_by: []
implemented_in_files:
- src/host-vscode/activation.ts
tested_in_files:
- test/host/lifeReq.scenarios.requirements.test.ts
- test/integration/serializer.test.ts
default_owner_email: gaetan@xeberon.net
---

## Markdown OKF Studio lets the newest restored panel follow the editor

### Normative behavior

When VS Code restores several panels, Markdown OKF Studio SHALL let only the newest follow the active editor, the older ones becoming fixed previews titled with the bare file name.

### Scenario S1 (nominal): Two restored panels

- GIVEN two saved panels of the same file
- WHEN VS Code restores both
- THEN two sessions are live, the roles are [fixed, following], and the older title does not start with Studio

### Scenario S2 (boundary): One restored panel

- GIVEN a single restored panel
- WHEN VS Code restores it
- THEN it follows the active editor

### Verification notes

- Method: test/integration/serializer.test.ts asserts, for two restored panels, the roles [false, true] (followsActiveEditor) and the older title.
- Criteria: getLivePreviewRolesForTests returns followsActiveEditor [false, true] for two restored panels.

### Related requirements

- SwRS-MDOKFSTUDIO-WORK-009: the own state and the independence of each preview

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-WORK-001](../../strs/workspace/StRS-MDOKFSTUDIO-WORK-001.md): A writer opens previews beside the editor or as tabs
- Relates to:
  - [SwRS-MDOKFSTUDIO-WORK-009](SwRS-MDOKFSTUDIO-WORK-009.md): Each preview has its own session and state
<!-- okf:links:end -->
