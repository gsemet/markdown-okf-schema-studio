---
type: SwRS
id: SwRS-MDOKFSTUDIO-PREVIEW-030
uuid: 257662c7-ec3e-46eb-b159-757fb3e22a20
title: "A host colour that is set is used, an unset one keeps the fallback"
description: "When the host sets a colour the page uses, the extension SHALL paint
  the page with that colour, and when the host does not set it, the page SHALL keep
  the fallback colour written in its rule; the --vscode- variables are read through
  one token map and every token the page reads is in it."
project: markdown-okf-schema-studio
scope: preview
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-PREVIEW-007
depends_on: []
scenarios:
- id: S1
  title: Token map
- id: S2
  title: Variable not set by the host
- id: S3
  title: Stylesheet without the map
- id: S4
  title: Map first
- id: S5
  title: Every token read is in the map
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/preview/themeTokens.ts
tested_in_files:
- test/core/preview/themeTokens.test.ts
default_owner_email: gaetan@xeberon.net
---

## A host colour that is set is used, an unset one keeps the fallback

### Normative behavior

When the host sets a colour the page uses, the extension SHALL paint the page with that colour, and when the host does not set it, the page SHALL keep the fallback colour written in its rule. The page reads the host variables through one token map: each neutral --studio- token is declared on the root and on body as the VS Code variable of the same name, the --vscode- prefix appears only inside that map, and every --studio- token the stylesheet or the Mermaid theme reads is in it.

### Scenario S1 (nominal): Token map

- GIVEN the token name list
- WHEN the VS Code mapping block is read
- THEN it starts with `:root, body` and holds one declaration `--studio-{name}: var(--vscode-{name})` for each name of the token list (57 names at the time of writing, not asserted), with no duplicate name

### Scenario S2 (boundary): Variable not set by the host

- GIVEN a host that does not set one of the mapped --vscode- variables
- WHEN a rule reads var(--studio-{name}, {fallback})
- THEN the token is unset, so the fallback written in the rule applies exactly as it did for the host variable

### Scenario S3 (nominal): Stylesheet without the map

- GIVEN the accessibility and theme stylesheets
- WHEN the token map block is removed
- THEN no text --vscode- remains

### Scenario S4 (nominal): Map first

- GIVEN the accessibility stylesheet
- WHEN its start is read
- THEN it starts with the token map

### Scenario S5 (boundary): Every token read is in the map

- GIVEN the tokens read by the page, as in the table
- WHEN the names are checked against the token list
- THEN each name is in the list

| Input | Outcome |
| --- | --- |
| Every --studio-{name} used by the accessibility and theme stylesheets | Each name is in the token list |
| The four tokens read by the Mermaid theme (textCodeBlock-background, editor-foreground, textBlockQuote-background, editor-background) | Each name is in the token list |

### Related requirements

- SwRS-MDOKFSTUDIO-PREVIEW-028: the forced modes set the --studio- tokens directly with literal hex values and never read the map.
- SwRS-MDOKFSTUDIO-PREVIEW-027: Current mode, which reads the VS Code variables through this map.

### Verification notes

- Method: test/core/preview/themeTokens.test.ts, unit tests `every theme token maps to the VS Code variable of the same name, on the root and on body` (token map; the fallback behaviour follows from CSS and is not asserted), `the page stylesheet reads VS Code variables only through the token map` (stylesheet without the map, map first) and `every token the stylesheet or the Mermaid theme reads is in the token map` (both rows of the table; the list of Mermaid tokens is written in the test, not derived from src/page/modules/mermaidPreview.ts).
- Criteria: Each token has its declaration on the root and on body and the names are unique. No occurrence of --vscode- outside the map. The set of used names is a subset of the token list.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-PREVIEW-007](../../strs/preview/StRS-MDOKFSTUDIO-PREVIEW-007.md): A reader chooses a preview theme that paints the whole page readably
<!-- okf:links:end -->
