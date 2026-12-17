---
type: SwRS
id: SwRS-MDOKFSTUDIO-PREVIEW-015
uuid: aec194c7-4660-4df1-a161-b71c787d1eef
title: Code lines are numbered
description: When a code block of two lines or more is shown and the line
  numbers setting is on, Markdown OKF Studio SHALL number its lines with
  generated content that neither the copy button nor a selection picks up.
project: markdown-okf-schema-studio
scope: preview
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-GFM-001
relates_to:
- SwRS-MDOKFSTUDIO-MYST-002
scenarios:
- id: S1
  title: A block of two lines or more is numbered
- id: S2
  title: A single line is never numbered
- id: S3
  title: The numbers are never copied
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/configuration/settingsRegistry.ts
- src/core/preview/styles/codeBlockStyles.ts
- src/core/render/highlight.ts
- src/core/render/mystNormalize.ts
- src/page/pageSettings.ts
tested_in_files:
- test/core/preview/codeBlockStyles.test.ts
- test/core/render/codeBlockComfort.requirements.test.ts
- test/core/render/highlight.test.ts
- test/core/render/renderReq.codeBlocks.requirements.test.ts
- test/page/modules/codeCopy.test.ts
- test/page/pageSettings.test.ts
- test/visual/codeBlockComfortScenarios.ts
default_owner_email: gaetan@xeberon.net
supersedes: []
---

## Code lines are numbered

### Normative behavior

When a code block of two lines or more is shown and the line numbers setting is on, Markdown OKF
Studio SHALL number its lines with generated content that neither the copy button nor a selection
picks up.

### Scenario S1 (nominal): A block of two lines or more is numbered

- GIVEN a fenced `python` block of three lines and a block of two lines in a language that is not bundled
- WHEN the preview renders them with the setting on (the default)
- THEN each line is its own line element numbered from 1 by generated content, and the line numbers are not part of the text of the block

### Scenario S2 (boundary): A single line is never numbered

| Input | Outcome |
| --- | --- |
| a one-line fenced block | no line element and no number |
| a block of two or more lines, setting off | no number is shown, the lines keep their text |
| a block of two or more lines with no language label | numbered like the others |

### Scenario S3 (nominal): The numbers are never copied

- GIVEN a numbered block with an empty line in the middle
- WHEN the reader presses the copy button or selects the block with the mouse
- THEN the copied text equals the source text, empty line included, and holds no line number

### Verification notes

- Internal: each line of a block of two lines or more, a diff block included, is wrapped in its own line element that ends with its own newline, so the text of the block is the source text; a block in an unknown language is wrapped too and keeps no `shiki` class (test/core/render/renderReq.codeBlocks.requirements.test.ts, test/core/render/highlight.test.ts: numbered lines without broken multiline spans).
- Method: test/core/render/codeBlockComfort.requirements.test.ts (wrapping and automatic marker by block size and language, text of a wrapped block)
- Method: test/core/preview/codeBlockStyles.test.ts (numbers as generated, unselectable content, gated by the setting attribute)
- Method: test/page/modules/codeCopy.test.ts (copied text of automatically numbered blocks), test/page/pageSettings.test.ts (setting attribute) and test/security/package-contract.test.ts (setting schema)
- Criteria: the markup carries one line element per line; the number is a CSS pseudo-element, shown only when the setting is on; the copied and the DOM text equal the source text
- The setting is markdownOkfSchemaStudio.preview.codeBlocks.lineNumbers.

### Related requirements

- SwRS-MDOKFSTUDIO-GFM-007: highlights fenced code and shows its text literally
- SwRS-MDOKFSTUDIO-GFM-011: copies the raw code of a block
- SwRS-MDOKFSTUDIO-PREVIEW-077: draws code blocks on the dark background

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-GFM-001](../../strs/gfm/StRS-MDOKFSTUDIO-GFM-001.md): A reader reads highlighted and diff code
- Relates to:
  - [SwRS-MDOKFSTUDIO-MYST-002](../myst/SwRS-MDOKFSTUDIO-MYST-002.md): Code directive lines are numbered and emphasized
<!-- okf:links:end -->
