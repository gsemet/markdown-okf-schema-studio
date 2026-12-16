---
type: SwRS
id: SwRS-MDOKFSTUDIO-MYST-027
uuid: c424d408-7b0f-41cd-a25b-e832095797f8
title: Dropdown admonitions collapse under their title
description: When a document holds a dropdown admonition or a dropdown
  directive, Markdown OKF Studio SHALL show it as a collapsible section with its
  title as summary, closed unless the source marks it open.
project: markdown-okf-schema-studio
scope: myst
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-MYST-007
relates_to:
- SwRS-MDOKFSTUDIO-MYST-004
scenarios:
- id: S1
  title: Dropdown admonitions collapse under their title
- id: S2
  title: The dropdown directive keeps its title and body
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/render/mystBlockTransforms.ts
- src/core/render/mystNormalize.ts
tested_in_files:
- test/core/render/mystFeatures.test.ts
- test/page/runtimeLineMarkerPlacement.test.ts
default_owner_email: gaetan@xeberon.net
---

## Dropdown admonitions collapse under their title

### Normative behavior

When a document holds a dropdown admonition or a dropdown directive, Markdown OKF Studio SHALL show it as a collapsible section with its title as summary, closed unless the source marks it open.

### Scenario S1 (boundary): Dropdown admonitions collapse under their title

- GIVEN an admonition with `:class: dropdown` or with an `:open:` option
- WHEN the preview renders
- THEN a collapsible section (the native details element) shows the title as its summary, as the table gives

| Options | State |
| --- | --- |
| `:class: dropdown` without `:open:` | closed |
| `:class: dropdown` with `:open: true` | open |
| `:open: true` without `:class: dropdown` | collapsible section, open |

### Scenario S2 (nominal): The dropdown directive keeps its title and body

- GIVEN `:::{dropdown} Title` and a backtick `{dropdown}` fence with `:open:`, each with a body, and one `{dropdown}` with no title
- WHEN the preview renders
- THEN each is a collapsible section (details element, classes admonition and dropdown) whose summary is the title (Details when none), whose body text shows, which is closed unless `:open:` is given, and which carries data-line and data-end-line from its opening to its closing fence

### Verification notes

- Method: test/core/render/mystFeatures.test.ts (dropdown admonition: "dropdown admonitions render as openable details with a summary"; dropdown directive: "the dropdown directive keeps its body in both fence styles")
- Method: test/page/runtimeLineMarkerPlacement.test.ts (the line marker of a dropdown directive)
- Method: test/visual/scenarioDefinitions2.ts (MyST gallery, visual scenario `myst/v${20 + index}-myst-gallery-full-${theme}-900`: in dark and light themes a closed dropdown is present and the page does not overflow horizontally)
- Criteria: The toggle is the native details element; the summary is the title, or Details when none; the section is closed unless the source marks it open; data-line and data-end-line match the directive's source lines.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-MYST-007](../../strs/myst/StRS-MDOKFSTUDIO-MYST-007.md): A writer reads admonitions and context tags as distinct callouts
- Relates to:
  - [SwRS-MDOKFSTUDIO-MYST-004](SwRS-MDOKFSTUDIO-MYST-004.md): Admonitions nest and map as one block
<!-- okf:links:end -->
