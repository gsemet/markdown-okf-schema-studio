---
type: SwRS
id: SwRS-MDOKFSTUDIO-PREVIEW-033
uuid: 538b43d2-ab39-4b0b-9c3c-7023ddf4964b
title: A standalone page has the light and dark look of VS Code
description: When a host that sets no VS Code theme variable shows the preview
  page, the page SHALL carry a light or a dark theme with a value for every
  theme token, chosen by the host's theme kind, so that it looks as the page
  does in VS Code's default light or dark theme.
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
  title: Every token has a value in the light and in the dark theme
- id: S2
  title: The page takes the theme of the host's theme kind
- id: S3
  title: A forced mode keeps painting on top of the host's theme
- id: S4
  title: A page of VS Code is not given the themes
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/preview/standaloneTheme.ts
- src/core/preview/themeTokens.ts
- src/session/webview.ts
tested_in_files:
- test/core/preview/standaloneTheme.test.ts
- test/page/standaloneThemeInChromium.test.ts
- test/session/standaloneTheme.test.ts
default_owner_email: gaetan@xeberon.net
---

## A standalone page has the light and dark look of VS Code

### Normative behavior

When a host that sets no VS Code theme variable shows the preview page, the page SHALL carry a light or a dark theme with a value for every theme token, chosen by the host's theme kind, so that it looks as the page does in VS Code's default light or dark theme.

### Scenario S1 (nominal): Every token has a value in the light and in the dark theme

- GIVEN the standalone light and dark themes
- WHEN their tokens are read against the theme token names of the page
- THEN each theme has a non-empty value for every token name, and the colours are those of VS Code's Default Light Modern and Default Dark Modern themes

### Scenario S2 (nominal): The page takes the theme of the host's theme kind

- GIVEN a page built for a host that sets no VS Code theme variable, with theme kind 1 (light) or 2 (dark)
- WHEN the page is shown
- THEN `body` has the class `vscode-light` or `vscode-dark`, the page paints its background and text with that theme's editor colours, and the theme kind is on the page's root element

### Scenario S3 (boundary): A forced mode keeps painting on top of the host's theme

- GIVEN a standalone page in the dark theme
- WHEN the reader chooses the Cream mode
- THEN the page is painted in the Cream colours, and the "Current" mode paints the host's theme again

### Scenario S4 (boundary): A page of VS Code is not given the themes

- GIVEN a page built for a host that serves its bundles by URL
- WHEN the page is built
- THEN it holds no standalone theme element and its `body` has no theme class

### Verification notes

- Method: test/core/preview/standaloneTheme.test.ts (the token sets against the reference of test/visual/themes.ts, and the page text), test/session/standaloneTheme.test.ts (the builder, inline or by URL), test/page/standaloneThemeInChromium.test.ts (the colours read in pixels in a sandboxed frame)
- Criteria: no token of the page is without a value in either theme; the pixels of the page are those of the theme the host's kind names.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-PREVIEW-007](../../strs/preview/StRS-MDOKFSTUDIO-PREVIEW-007.md): A reader chooses a preview theme that paints the whole page readably
<!-- okf:links:end -->
