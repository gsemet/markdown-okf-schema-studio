---
type: SwRS
id: SwRS-MDOKFSTUDIO-DIAG-047
uuid: ecf48fb2-5f91-499e-9c33-4f0ae34e1435
title: "The JAR pipeline reuses the picture of an identical earlier render"
description: "When the JAR pipeline renders a diagram text that an earlier successful
  render drew with the same JAR and settings, Markdown OKF Studio SHALL reuse that
  picture without starting a process."
project: markdown-okf-schema-studio
scope: diagrams
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-DIAG-003
relates_to:
- SwRS-MDOKFSTUDIO-DIAG-003
scenarios:
- id: S1
  title: The JAR pipeline reuses an earlier render
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/render/plantUmlRenderer.ts
tested_in_files:
- test/core/render/plantUmlCache.test.ts
default_owner_email: gaetan@xeberon.net
---

## The JAR pipeline reuses the picture of an identical earlier render

### Normative behavior

When the JAR pipeline renders a diagram text that an earlier successful render drew with the same JAR and settings, Markdown OKF Studio SHALL reuse that picture without starting a process.

### Scenario S1 (nominal): The JAR pipeline reuses an earlier render

| Input | Outcome |
| --- | --- |
| the same diagram text rendered twice under one JAR, with the same command, arguments, workspace root, security profile and JAR size and modification time | one process starts; the second render returns the same SVG |
| another diagram text, a replaced JAR, or an earlier failure | a process starts (a failed render is never kept) |
| a diagram text with an include, import, theme, pragma or environment-reading directive | it is never reused: a process starts each time |

### Verification notes

- Method: test/core/render/plantUmlCache.test.ts `a second render of the same source starts no process` (the JAR pipeline reuses an earlier render)
- Criteria: the JAR pipeline starts no process for an unchanged diagram text; another text, a replaced JAR or an earlier failure starts one.

### Known issues

- Known issue: The JAR cache holds up to 64 diagrams in memory and is not cleared when a file read by an include directive changes, so such diagrams are simply never cached.

### Related requirements

- SwRS-MDOKFSTUDIO-DIAG-003: the drawing of diagrams once per source and theme
- SwRS-MDOKFSTUDIO-DIAG-016: the JAR pipeline that this render belongs to

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-DIAG-003](../../strs/diagrams/StRS-MDOKFSTUDIO-DIAG-003.md): A writer renders PlantUML with an own JAR or command, safely bounded
- Relates to:
  - [SwRS-MDOKFSTUDIO-DIAG-003](SwRS-MDOKFSTUDIO-DIAG-003.md): Diagrams are drawn once per source and theme, late results dropped
<!-- okf:links:end -->
