---
type: SwRS
id: SwRS-MDOKFSTUDIO-EDIT-061
uuid: 23f17ccc-cf7b-4b5a-9f72-4d9d7023cee0
title: The raw copy balances its edges only when the opt-in setting is on
description: When the opt-in setting that balances the edges of a raw copy is
  on, Markdown OKF Studio SHALL balance the edges of a copied selection, and
  when it is off, unset or not a boolean, cut the source verbatim between the
  two edges.
project: markdown-okf-schema-studio
scope: editing
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-EDIT-010
scenarios:
- id: S1
  title: Setting off
- id: S2
  title: Setting on, inside one construct
- id: S3
  title: Setting on, boundary crossed at the start
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/configuration/settingsRegistry.ts
- src/page/features/rawCopy.ts
tested_in_files:
- test/core/configuration/previewConfiguration.test.ts
- test/core/configuration/settingsRegistry.test.ts
- test/integration/realInput/rawCopy.ts
- test/page/runtimeRawCopy.test.ts
- test/visual/capture_raw_copy_balanced.py
- test/visual/rawCopyScenarios.ts
default_owner_email: gaetan@xeberon.net
---

## The raw copy balances its edges only when the opt-in setting is on

### Normative behavior

When the opt-in setting that balances the edges of a raw copy is on, Markdown OKF Studio SHALL
balance the edges of a copied selection, and when it is off, unset or not a boolean, cut the source
verbatim between the two edges.

### Scenario S1 (nominal): Setting off

- GIVEN the setting is off, unset or not a boolean, and the text `Hello **world** again`
- WHEN the reader selects from the `r` of `world` to the end of the line and copies
- THEN the clipboard holds `rld** again`, the source verbatim

### Scenario S2 (nominal): Setting on, inside one construct

- GIVEN the setting is on in the boot context of the page
- WHEN the reader selects from the `o` to the `l` of `world` and copies
- THEN the clipboard holds `orl`

### Scenario S3 (nominal): Setting on, boundary crossed at the start

- GIVEN the setting is on
- WHEN the reader selects from the `r` of `world` to the end of the line and copies
- THEN the clipboard holds `**rld** again`

### Verification notes

- Method: unit tests of the core and of the page: test/core/configuration/previewConfiguration.test.ts and settingsRegistry.test.ts (the setting and its default), test/page/runtimeRawCopy.test.ts (the boot setting makes a copy that starts inside a bold word balanced; off, absent or false it is the exact cut; a copy of the whole document is the whole source either way); visual capture test/visual/capture_raw_copy_balanced.py; real VS Code input test test/integration/realInput/rawCopy.ts.
- Detail: the setting is markdownOkfSchemaStudio.preview.rawCopy.balanceEdges, off by default; the page reads it once at startup from the boot context.
- Criteria: the same selection copies verbatim with the setting off and balanced with it on

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-EDIT-010](../../strs/editing/StRS-MDOKFSTUDIO-EDIT-010.md): A reader copies a selection as the exact Markdown under it
<!-- okf:links:end -->
