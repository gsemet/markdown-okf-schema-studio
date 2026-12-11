---
type: SwRS
id: SwRS-MDOKFSTUDIO-TOOLBAR-139
uuid: 2118fe2a-2453-44d1-9d57-e137cb673997
title: The host names the controls the page hides
description: When the host names controls to hide, the page SHALL not show the
  toolbar buttons, the Problems link and the paste of an image that those
  controls stand for, and SHALL show every other control as before.
project: markdown-okf-schema-studio
scope: toolbar-navigation
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-LIFE-025
scenarios:
- id: S1
  title: The controls the host hides are not shown
- id: S2
  title: A page that names no hidden control shows everything
- id: S3
  title: The hidden controls are a list of known, distinct names
- id: S4
  title: A hidden image paste is left to the browser
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/protocol/bootContext.ts
- src/page/features/blockSourceEditor.ts
- src/page/features/studioMode.ts
tested_in_files:
- test/core/protocol/studioMessages.test.ts
- test/page/studioMode.test.ts
- test/session/studioBoot.test.ts
default_owner_email: gaetan@xeberon.net
---

## The host names the controls the page hides

### Normative behavior

When the host names controls to hide, the page SHALL not show the toolbar buttons, the Problems link and the paste of an image that those controls stand for, and SHALL show every other control as before.

### Scenario S1 (nominal): The controls the host hides are not shown

- GIVEN a boot context whose hiddenControls lists export, anchor, diff and side-by-side
- WHEN the page starts
- THEN the Export, anchor, Diff and side-by-side buttons are hidden and the other toolbar buttons are not; hiding problems also sets warningsInProblems to false in the boot context so the banner builds no Problems link

### Scenario S2 (boundary): A page that names no hidden control shows everything

- GIVEN a boot context with no hiddenControls, or one with a name that is not a known control
- WHEN the page starts
- THEN no toolbar button is hidden; a read-write session with no hidden control adds no field to the boot context

### Scenario S3 (boundary): The hidden controls are a list of known, distinct names

| Input | Outcome |
| --- | --- |
| an empty list, or all six names once | accepted |
| a value that is no list, a number, an unknown name, a repeated name or a list longer than the six names | refused |

### Scenario S4 (nominal): A hidden image paste is left to the browser

- GIVEN a page whose hiddenControls lists paste-image, and an open block editor
- WHEN the reader pastes an image
- THEN the page does not take the paste and posts no previewPasteImage; without the control hidden it does

### Verification notes

- Method: automated tests of the page runtime (`test/page/studioMode.test.ts`), of the boot fields (`test/session/studioBoot.test.ts`) and of the list check (`test/core/protocol/studioMessages.test.ts`).
- Criteria: the observable outcomes of the scenarios above.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-LIFE-025](../../strs/lifecycle-sync/StRS-MDOKFSTUDIO-LIFE-025.md): Embed the Studio in a web application
<!-- okf:links:end -->
