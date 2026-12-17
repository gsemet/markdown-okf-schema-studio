---
type: SwRS
id: SwRS-MDOKFSTUDIO-WORK-026
uuid: 31d75948-1869-435a-bacd-2922a051d51c
title: "The settings editor lists the Studio settings in titled groups"
description: "When the settings editor lists the Studio settings, Markdown OKF Studio
  SHALL contribute exactly the settings of its settings registry, in the groups Preview,
  Editing, Frontmatter, Comments and PlantUML in that order, each with a unique order
  and a description."
project: markdown-okf-schema-studio
scope: workspace
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-WORK-007
depends_on: []
relates_to:
- SwRS-MDOKFSTUDIO-WORK-061
scenarios:
- id: S1
  title: Group order and key prefix
- id: S2
  title: Descriptions, order and sorting
- id: S3
  title: Description limit
- id: S4
  title: Generated schema
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/configuration/previewConfiguration.ts
- src/core/configuration/settingsRegistry.ts
tested_in_files:
- test/core/configuration/settingsRegistry.test.ts
- test/security/package-contract.test.ts
default_owner_email: gaetan@xeberon.net
---

## The settings editor lists the Studio settings in titled groups

### Normative behavior

When the settings editor lists the Studio settings, Markdown OKF Studio SHALL contribute exactly the
settings of its settings registry, in the groups Preview, Editing, Frontmatter, Comments and
PlantUML in that order, each with a unique order and a description.

### Scenario S1 (nominal): Group order and key prefix

- GIVEN the package manifest
- WHEN the configuration is read
- THEN the groups are Preview 1, Editing 2, Frontmatter 3, Comments 4 and PlantUML 5, and no group Opening Files nor any setting whose key starts with markdownOkfSchemaStudio.open.
- AND a setting named markdownOkfSchemaStudio.comments.authorName sits in the Comments group, because every setting is in the group of its key prefix

### Scenario S2 (nominal): Descriptions, order and sorting

- GIVEN the package manifest
- WHEN each setting is read
- THEN it has a non-empty markdownDescription and an order no other setting has
- AND the settings of one group are listed following their order values

### Scenario S3 (boundary): Description limit

| Setting description | Outcome |
| --- | --- |
| A markdownDescription of at most 700 characters and no description key | Accepted |
| A markdownDescription of 701 characters | The contract test fails |

### Scenario S4 (refusal): Generated schema

| Registry and package.json | Outcome |
| --- | --- |
| In sync | The generated schema equals the contributed one byte for byte |
| A setting edited by hand in package.json | The check fails, because the schema differs from the generated one |

### Verification notes

- Internal scenarios (moved from the scenarios, not observable by the reader): (a) Boot context written by the host: for a configuration with the scroll, reveal and sticky band settings, the host writes the boot context with the entries under their own names, in table order; the maxContentWidth and incrementalUpdates settings are not part of it, because the host applies them itself. (b) Boot context read by the page: missing entries, and a string where a boolean is expected, give each setting its page default (scroll and reveal on, selection mark off); a default-on flag with a value other than false reads as on; a boot element that is empty, is not valid JSON, or holds null, an array or a primitive gives an empty boot context, every entry reads as its page default, and no error is thrown.
- Method: test/security/package-contract.test.ts "contributes only opt-in Markdown OKF-Schema Studio commands" (key prefix) and "every contributed setting is explained with a markdownDescription and a unique order" (descriptions and order, description limit).
- Statement details (scenarios S2, S3, S4): the schema text and the defaults are generated into package.json; each description is a markdownDescription of at most 700 characters.
- Statement detail moved out: reading a setting with nothing stored as its default is the behaviour of its own SwRS (see SwRS-MDOKFSTUDIO-WORK-061).

### Related requirements

- SwRS-MDOKFSTUDIO-WORK-061: a setting with nothing stored reads as its default

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-WORK-007](../../strs/workspace/StRS-MDOKFSTUDIO-WORK-007.md): A reader finds the Studio settings in clear groups
- Relates to:
  - [SwRS-MDOKFSTUDIO-WORK-061](SwRS-MDOKFSTUDIO-WORK-061.md): Markdown OKF Studio reads an unset setting as its default
<!-- okf:links:end -->
