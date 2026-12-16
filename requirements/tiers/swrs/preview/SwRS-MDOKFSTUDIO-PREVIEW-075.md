---
type: SwRS
id: SwRS-MDOKFSTUDIO-PREVIEW-075
uuid: ddf48cd5-d0e7-4a72-a957-ac20d496935e
title: A collapsed toolbar unrolls once as a hint when a panel opens
description: When a panel opens its preview with the toolbar saved as collapsed,
  Markdown OKF Studio SHALL unroll the rows once and roll them up again, without
  changing the saved choice, and stop at any pointer or key press.
project: markdown-okf-schema-studio
scope: preview
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-PREVIEW-010
relates_to:
- SwRS-MDOKFSTUDIO-PREVIEW-064
scenarios:
- id: S1
  title: Load hint
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/page/features/scrollCore.ts
- src/page/modules/toolbarCollapse.ts
tested_in_files:
- test/page/modules/toolbarCollapse.test.ts
- test/page/runtimeToolbarHint.test.ts
default_owner_email: gaetan@xeberon.net
---

## A collapsed toolbar unrolls once as a hint when a panel opens

### Normative behavior

When a panel opens its preview with the toolbar saved as collapsed, Markdown OKF Studio SHALL unroll the rows once and roll them up again, without changing the saved choice, and stop at any pointer or key press.

### Scenario S1 (nominal): Load hint
| Input | Outcome |
| --- | --- |
| a panel opens its preview, the saved choice is collapsed, no hint was shown yet for this panel | two frames after the page starts (the collapsed toolbar is painted first) the rows unroll, stay open 700 ms, and roll up; the root carries data-sphinx-preview-toolbar-hint meanwhile |
| a pointer press or key press (not on the chevron) while the hint runs | the hint stops and the rows are hidden at once; a press or key on the chevron is left to its click, which keeps the open rows as they are (no new animation) |
| the hint ends or is cancelled | the saved choice, the toolbar state attribute, aria-expanded and the posted preferences are unchanged |
| a refresh, a reload, a content patch, or the panel following another document | no hint (a boolean in the webview state, carried by every state snapshot, records that the panel showed it) |
| the pending overlay while the hint runs | it stays below the four open rows |
| the toolbar is saved as expanded | no hint and no animation at page start |

### Verification notes

- The hint unrolls the rows two frames after the page starts, keeps them open 700 ms and rolls them up; the root carries data-sphinx-preview-toolbar-hint meanwhile.
- Method: unit tests of the toolbar animation and its real-window checks.
- Criteria: the saved choice, the toolbar state attribute, aria-expanded and the posted preferences are unchanged, and no hint shows on a refresh, a reload or a content patch.

### Related requirements

- SwRS-MDOKFSTUDIO-PREVIEW-064: the one-time unroll hint of the load, which stays in the requirement it was split from.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-PREVIEW-010](../../strs/preview/StRS-MDOKFSTUDIO-PREVIEW-010.md): A reader finds the toolbar in four rows and keeps it collapsed
- Relates to:
  - [SwRS-MDOKFSTUDIO-PREVIEW-064](SwRS-MDOKFSTUDIO-PREVIEW-064.md): The toolbar rows unroll and roll up as one block
<!-- okf:links:end -->
