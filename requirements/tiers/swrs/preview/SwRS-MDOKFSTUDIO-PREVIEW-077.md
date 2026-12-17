---
type: SwRS
id: SwRS-MDOKFSTUDIO-PREVIEW-077
uuid: ccf0cc5b-548a-4d06-bf29-612335c80c79
title: A setting puts code blocks on a Dark+ background in any theme
description: When a code block is shown, Markdown OKF Studio SHALL draw it on
  the Dark+ background with the Dark+ token colours in every preview theme while
  the dark background setting is on, and keep the theme background with the
  Light+ colours while it is off.
project: markdown-okf-schema-studio
scope: preview
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-GFM-001
scenarios:
- id: S1
  title: The dark background is on by default
- id: S2
  title: Tokens of a supported language are coloured
- id: S3
  title: The colours do not depend on the VS Code theme
- id: S4
  title: The setting off keeps the theme background
- id: S5
  title: Token text stays readable
- id: S6
  title: Strict policy of the page
annotation_exemption: false
exemption_reason:
derived_by: []
supersedes:
- SwRS-MDOKFSTUDIO-GFM-012
implemented_in_files:
- src/core/configuration/settingsRegistry.ts
- src/core/preview/styles/codeBlockStyles.ts
- src/page/pageSettings.ts
tested_in_files:
- test/core/preview/codeBlockStyles.test.ts
- test/core/render/codeBlockComfort.requirements.test.ts
- test/page/pageSettings.test.ts
- test/security/package-contract.test.ts
- test/visual/codeBlockComfortScenarios.ts
default_owner_email: gaetan@xeberon.net
---

## A setting puts code blocks on a Dark+ background in any theme

### Normative behavior

When a code block is shown, Markdown OKF Studio SHALL draw it on the Dark+ background with the Dark+ token colours in every preview theme while the dark background setting is on, and keep the theme background with the Light+ colours while it is off.

### Scenario S1 (nominal): The dark background is on by default

- GIVEN a document with Python, YAML and shell blocks and the preview in the cream, the white or the dark theme
- WHEN the preview renders it with the setting on (the default)
- THEN each block has the Dark+ editor background (`#1e1e1e`) and default text colour (`#d4d4d4`) and its tokens use the Dark+ colours

### Scenario S2 (nominal): Tokens of a supported language are coloured

- GIVEN a document with a fenced `rust` block and a `python` block, in any VS Code theme
- WHEN the preview renders the document
- THEN keywords, strings, numbers, additions, titles, attributes, deletions and comments of each block get the token colours of the VS Code editor (comments in green with Dark+), written as colour classes (`sd-` followed by the hex colour) that a stylesheet rule defines, never as an inline style

### Scenario S3 (boundary): The colours do not depend on the VS Code theme

- GIVEN a VS Code theme that defines no chart colours
- WHEN the preview renders a highlighted block
- THEN the token colours are the same fixed colours, because the stylesheet carries them

### Scenario S4 (boundary): The setting off keeps the theme background

| Input | Outcome |
| --- | --- |
| setting off, cream or white theme | the block keeps the code-block background of the theme; tokens use the Light+ colours |
| setting off, VS Code light theme in the current theme mode | tokens use the Light+ colours |
| setting off, dark theme | tokens use the Dark+ colours on the dark code-block background |
| inline code, any setting | unchanged |

### Scenario S5 (nominal): Token text stays readable

- GIVEN every token colour the highlighter can write
- WHEN it is drawn on its background (Dark+ on `#1e1e1e`, Light+ on the cream, grey and white code backgrounds)
- THEN its contrast ratio is at least 4.5:1, a token colour of the Dark+ or Light+ theme below that is moved to the nearest tint that reaches it, and the line numbers on the dark background use `#9d9d9d`

### Scenario S6 (refusal): Strict policy of the page

- GIVEN the page content security policy, which allows no WebAssembly, no `eval` and no inline style
- WHEN a block is highlighted
- THEN the highlighter runs on the JavaScript regular expression engine and writes colour classes, never a `style` attribute

### Verification notes

- Setting: preview.codeBlocks.darkBackground (on by default); the Dark+ tokens and background apply while it is on, the Light+ tokens and the theme background while it is off.
- Method: test/core/render/highlight.test.ts (tokens of each bundled language written as colour classes, no inline style)
- Method: test/core/preview/codeBlockStyles.test.ts (background rules gated by the setting attribute, Light+ scopes, contrast of every palette colour, a colour rule for every class written)
- Method: test/core/render/codeBlockComfort.requirements.test.ts (no WebAssembly, no inline style, strict policy), test/page/pageSettings.test.ts (setting attribute) and test/security/package-contract.test.ts (setting schema)
- Method: visual capture of the code blocks in the cream, white and dark themes (reports of CR 131)
- Criteria: the rules use the Dark+ surface colours; every colour class has a rule; each contrast ratio is at least 4.5:1

### Related requirements

- SwRS-MDOKFSTUDIO-GFM-007: highlights fenced code with the grammar of its language
- SwRS-MDOKFSTUDIO-GFM-008: styles the block box, font scale and the forced themes
- SwRS-MDOKFSTUDIO-PREVIEW-015: numbers the lines of a block

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-GFM-001](../../strs/gfm/StRS-MDOKFSTUDIO-GFM-001.md): A reader reads highlighted and diff code
- Supersedes:
  - [SwRS-MDOKFSTUDIO-GFM-012](../gfm/SwRS-MDOKFSTUDIO-GFM-012.md): A setting puts code blocks on a Dark+ background in any theme
<!-- okf:links:end -->
