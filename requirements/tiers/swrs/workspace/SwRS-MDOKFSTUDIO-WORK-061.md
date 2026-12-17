---
type: SwRS
id: SwRS-MDOKFSTUDIO-WORK-061
uuid: bd72fe47-3883-4922-94a9-1e5df024381e
title: Markdown OKF Studio reads an unset setting as its default
description: When a setting has nothing stored, or a stored or boot value of the
  page is absent or of the wrong type, Markdown OKF Studio SHALL read the
  setting as its default.
project: markdown-okf-schema-studio
scope: workspace
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-WORK-007
annotation_exemption: false
exemption_reason:
relates_to:
- SwRS-MDOKFSTUDIO-WORK-026
scenarios:
- id: S1
  title: Setting read
derived_by: []
implemented_in_files:
- src/page/bootContext.ts
tested_in_files:
- test/core/configuration/settingsRegistry.test.ts
- test/page/pageSettings.test.ts
default_owner_email: gaetan@xeberon.net
---

## Markdown OKF Studio reads an unset setting as its default

### Normative behavior

When a setting has nothing stored, or a stored or boot value of the page is absent or of the wrong type, Markdown OKF Studio SHALL read the setting as its default.

### Scenario S1 (nominal): Setting read

| Stored value | Outcome |
| --- | --- |
| No value for scrollPreviewWithEditor | The value is true, the schema default |
| A stored value for the same setting | The stored value is read, normalized by the setting's own rule |

### Verification notes

- Method: test/core/configuration/settingsRegistry.test.ts "categories keep their titles and order, and settings are sorted by their order" (group order, sorting), "the generated settings schema is the package.json one, byte for byte" (generated schema; the hand-edit row follows from the same comparison, and the scripts are just generate-settings and just check-settings), "a setting with nothing stored reads as its schema default" (setting read), "the host writes the boot settings as configured, in table order" and "the page gets the scroll, reveal, sticky band and comment chip settings in its boot context" (boot context written), "the page reads missing or odd boot entries with the page defaults" (boot context read).
- Method: test/page/bootContext.test.ts "the boot context reads a JSON object and falls back to an empty one for anything else" (a boot element that is not a JSON object).
- Method: test/page/pageSettings.test.ts "page settings default to following both ways, and without selection marks" (boot context read).
- Criteria: the configuration array equals the registry's categories; no two orders are equal and each group is ascending; each markdownDescription has at most 700 characters; the two JSON texts are equal; readSetting returns the schema default for an unset key; previewBootSettings returns only the settings that have a boot entry; readPreviewBootSettings applies the flag rule of each setting.

### Related requirements

- SwRS-MDOKFSTUDIO-WORK-026: the settings editor lists the settings in titled groups

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-WORK-007](../../strs/workspace/StRS-MDOKFSTUDIO-WORK-007.md): A reader finds the Studio settings in clear groups
- Relates to:
  - [SwRS-MDOKFSTUDIO-WORK-026](SwRS-MDOKFSTUDIO-WORK-026.md): The settings editor lists the Studio settings in titled groups
<!-- okf:links:end -->
