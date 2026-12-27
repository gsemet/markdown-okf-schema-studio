---
type: SwRS
id: SwRS-MDOKFSTUDIO-MYST-001
uuid: f44ed6b3-fbc4-4996-9ec8-5e4146b33b5d
title: A code directive shows its file name or caption above the code
description: When a MyST code directive sets a file name or a caption, Markdown
  OKF Studio SHALL show the file name above the code and the caption as a title
  bar joined to the block, with a reference target when the caption has a label.
project: markdown-okf-schema-studio
scope: myst
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-MYST-001
depends_on: []
scenarios:
- id: S1
  title: A file name is shown above the code
- id: S2
  title: No file name option, no file name line
- id: S3
  title: A captioned directive is a figure with a reference target
- id: S4
  title: A caption without a label has no reference id
- id: S5
  title: The caption is a title bar joined to the block
- id: S6
  title: The title bar matches the block in every theme
- id: S7
  title: A caption given as an inline option is shown once
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/preview/styles/contentBlockStyles.markers.ts
- src/core/render/highlight.ts
- src/core/render/mystNormalize.ts
tested_in_files:
- test/core/preview/previewStyles.test.ts
- test/core/render/codeCaptionInlineOption.test.ts
- test/core/render/mystFeatures.test.ts
- test/core/render/mystScenarios.test.ts
default_owner_email: gaetan@xeberon.net
supersedes: []
---

## A code directive shows its file name or caption above the code

### Normative behavior

When a MyST code directive sets a file name or a caption, Markdown OKF Studio SHALL show the file name above the code and the caption as a title bar joined to the block, with a reference target when the caption has a label.

### Scenario S1 (nominal): A file name is shown above the code

- GIVEN a `{code-block}` with `:filename: example.py`
- WHEN the preview renders it
- THEN `example.py` appears above the code in smaller muted text

### Scenario S2 (refusal): No file name option, no file name line

- GIVEN a code directive without `:filename:`
- WHEN the preview renders it
- THEN no file name line is present

### Scenario S3 (nominal): A captioned directive is a figure with a reference target

- GIVEN a `{code-block}` with `:caption: Demo` and `:label: code:numbered`
- WHEN the preview renders it
- THEN a figure with id `code:numbered` shows the caption `Demo`, usable as a `{ref}` target

### Scenario S4 (boundary): A caption without a label has no reference id

- GIVEN a code directive with a caption but no label
- WHEN the preview renders it
- THEN a captioned figure appears without a reference id

### Scenario S5 (nominal): The caption is a title bar joined to the block

- GIVEN a `{code-block}` with `:caption:`, line numbers and an emphasized line
- WHEN the preview renders it
- THEN the code stays left-aligned, the caption is a left-aligned monospace title bar joined to the block's top with the same width and border and a square joint, and the numbers and emphasis are intact

### Scenario S6 (boundary): The title bar matches the block in every theme

- GIVEN the light, dark and cream themes
- WHEN the same block is shown in each
- THEN the title bar matches the block's border and width in each theme

### Scenario S7 (boundary): A caption given as an inline option is shown once

- GIVEN a `{code-block caption="[A](a.md) **b**"}` whose caption is written as an inline option, next to a `{code-block}` with the same caption in a `:caption:` line
- WHEN the preview renders both
- THEN each caption holds the link `A` and the bold `b` once, and the two captions read the same

### Verification notes

- Method: test/core/render/mystFeatures.test.ts ("MyST code directives number and emphasize lines relative to their start": file name, caption, figure id equals the label)
- Method: test/core/render/mystScenarios.test.ts ("a code directive without a file name shows no file name line", "a captioned code block without a label is a figure with no reference id")
- Method: test/core/render/codeCaptionInlineOption.test.ts (a caption written as an inline option holds its link and bold text once, as the option-line form does)
- Method: test/core/preview/previewStyles.test.ts (title bar styles in all themes) and the three caption visual scenarios
- Criteria: the file-name element is present only when the option is set; figure id equals the label and the caption text is present; caption styles match the statement in all themes

### Related requirements

- SwRS-MDOKFSTUDIO-MYST-002: numbers and emphasizes the lines of a code directive

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-MYST-001](../../strs/myst/StRS-MDOKFSTUDIO-MYST-001.md): A reader reads a MyST code directive with its file name and caption
<!-- okf:links:end -->
