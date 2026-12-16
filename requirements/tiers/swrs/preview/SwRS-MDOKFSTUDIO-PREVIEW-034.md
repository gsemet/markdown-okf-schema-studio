---
type: SwRS
id: SwRS-MDOKFSTUDIO-PREVIEW-034
uuid: cc02b227-6a56-451b-9ba1-51a65e89703e
title: A standalone page follows a theme change with no reload
description: When the host of a standalone page sends a changed theme kind, the
  page SHALL switch to the matching light or dark theme at once, with no reload,
  while the forced Dark, White and Cream modes keep painting the page when one
  is chosen, and the current mode shows the host's theme.
project: markdown-okf-schema-studio
scope: preview
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-PREVIEW-007
scenarios:
- id: S1
  title: A theme change switches the page with no reload
- id: S2
  title: The theme change does not make the next render a full load
- id: S3
  title: A forced mode stays on after a theme change
- id: S4
  title: A page of VS Code only records the theme kind
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/preview/contentPatch.ts
- src/page/features/themeMode.ts
tested_in_files:
- test/page/standaloneThemeInChromium.test.ts
- test/page/themeMode.standalone.test.ts
- test/session/standaloneTheme.test.ts
default_owner_email: gaetan@xeberon.net
---

## A standalone page follows a theme change with no reload

### Normative behavior

When the host of a standalone page sends a changed theme kind, the page SHALL switch to the matching light or dark theme at once, with no reload, while the forced Dark, White and Cream modes keep painting the page when one is chosen, and the current mode shows the host's theme.

### Scenario S1 (nominal): A theme change switches the page with no reload

- GIVEN a standalone page in the light theme
- WHEN the host sends `themeChanged` with the dark theme kind
- THEN `body` takes the class `vscode-dark` and loses `vscode-light`, the colours of the dark theme apply at once, and the page is not loaded again

### Scenario S2 (boundary): The theme change does not make the next render a full load

- GIVEN a page whose theme was switched by `themeChanged`
- WHEN the next render of the same document is built for the new theme kind
- THEN its shell is the shell of the loaded page, so the render patches the page in place

### Scenario S3 (boundary): A forced mode stays on after a theme change

- GIVEN a standalone page in the Cream mode
- WHEN the host sends `themeChanged`
- THEN the page stays in the Cream colours, and the "Current" mode shows the new host theme

### Scenario S4 (boundary): A page of VS Code only records the theme kind

- GIVEN a page with no standalone theme element
- WHEN the host sends `themeChanged`
- THEN the page records the theme kind on its root element and does not touch the classes of `body`

### Verification notes

- Method: test/page/themeMode.standalone.test.ts (the switch), test/session/standaloneTheme.test.ts (the shell key), test/page/standaloneThemeInChromium.test.ts (one frame, light then dark with no reload, pixels, forced Cream)
- Criteria: one class change switches the page; the frame's document is the same before and after.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-PREVIEW-007](../../strs/preview/StRS-MDOKFSTUDIO-PREVIEW-007.md): A reader chooses a preview theme that paints the whole page readably
<!-- okf:links:end -->
