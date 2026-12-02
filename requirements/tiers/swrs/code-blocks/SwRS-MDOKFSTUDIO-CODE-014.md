---
type: SwRS
id: SwRS-MDOKFSTUDIO-CODE-014
uuid: f44ed6b3-fbc4-4996-9ec8-5e4146b33b5d
title: A code directive shows its file name or caption above the code
description: When a MyST code directive sets `:filename:` or `:caption:`, the
  extension SHALL show the file name above the code in smaller muted text, and
  render a caption with a `:label:` as a figure whose id is the label, joined to
  the block's top as a left-aligned monospace title bar.
project: markdown-okf-schema-studio
scope: code-blocks
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-CODE-001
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
default_owner_email: gaetan@xeberon.net
supersedes:
- SwRS-MDOKFSTUDIO-CODE-015
- SwRS-MDOKFSTUDIO-CODE-028
---

## A code directive shows its file name or caption above the code

### Normative behavior

When a MyST code directive sets `:filename:` or `:caption:`, the extension SHALL show the file name above the code in smaller muted text, and render a caption with a `:label:` as a figure whose id is the label, joined to the block's top as a left-aligned monospace title bar.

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

### Related requirements

- SwRS-MDOKFSTUDIO-CODE-039: numbers and emphasizes the lines of a code directive

### Verification notes

- Method: test/core/render/mystFeatures.test.ts (file name present only when the option is set, figure id equals the label, caption without label)
- Method: test/core/render/codeCaptionInlineOption.test.ts (a caption written as an inline option holds its link and bold text once, as the option-line form does)
- Method: test/core/preview/previewStyles.test.ts (title bar styles in all themes) and the three caption visual scenarios
- Criteria: the file-name element is present only when the option is set; figure id equals the label and the caption text is present; caption styles match the statement in all themes

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-CODE-001](../../strs/code-blocks/StRS-MDOKFSTUDIO-CODE-001.md): A reader reads highlighted, numbered and diff code
- Supersedes:
  - [SwRS-MDOKFSTUDIO-CODE-015](SwRS-MDOKFSTUDIO-CODE-015.md): Render a captioned code directive as a figure with a reference target
  - [SwRS-MDOKFSTUDIO-CODE-028](SwRS-MDOKFSTUDIO-CODE-028.md): Join a code caption to its block as a title bar
<!-- okf:links:end -->
