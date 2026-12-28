---
type: SwRS
id: SwRS-MDOKFSTUDIO-MYST-002
uuid: 6db2b740-a463-51e0-b128-c54a5b05be52
title: Code directive lines are numbered and emphasized
description: When a MyST code block has a line-number or line-start option,
  Markdown OKF Studio SHALL number its lines from the start value whatever the
  setting says, and emphasize the lines its emphasis option lists.
project: markdown-okf-schema-studio
scope: myst
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-MYST-001
relates_to:
- SwRS-MDOKFSTUDIO-PREVIEW-015
scenarios:
- id: S1
  title: The MyST options win over the setting
- id: S2
  title: A MyST code directive numbers and emphasizes lines
- id: S3
  title: Invalid directive values fall back
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/preview/styles/codeBlockStyles.ts
- src/core/render/highlight.ts
- src/core/render/mystNormalize.ts
tested_in_files:
- test/core/preview/codeBlockStyles.test.ts
- test/core/preview/previewStyles.test.ts
- test/core/render/codeBlockComfort.requirements.test.ts
- test/core/render/highlight.test.ts
- test/core/render/mystFeatures.test.ts
- test/core/render/mystScenarios.test.ts
- test/core/render/renderReq.codeBlocks.requirements.test.ts
- test/page/pageSettings.test.ts
- test/visual/codeBlockComfortScenarios.ts
default_owner_email: gaetan@xeberon.net
supersedes: []
---

## Code directive lines are numbered and emphasized

### Normative behavior

When a MyST code block has a line-number or line-start option, Markdown OKF Studio SHALL number its lines from the start value whatever the setting says, and emphasize the lines its emphasis option lists.

### Scenario S1 (nominal): The MyST options win over the setting

- GIVEN a `{code-block}` with `:linenos:`, `:lineno-start: 10` and `:emphasize-lines: 11`
- WHEN the preview renders it with the setting off
- THEN its lines are numbered from 10 whatever the setting says and the second line is emphasized

### Scenario S2 (nominal): A MyST code directive numbers and emphasizes lines

- GIVEN a `{code}`, `{code-block}` or `{code-cell}` with `:linenos:`, `:lineno-start: 10` and `:emphasize-lines: 11`
- WHEN the preview renders it
- THEN lines are numbered from 10 and the second line, shown as line 11, is emphasized: the option lists the displayed numbers

### Scenario S3 (refusal): Invalid directive values fall back

- GIVEN a directive with `:lineno-start: abc` and `:emphasize-lines: 2,x`
- WHEN the preview renders it
- THEN numbering starts at 1 and the invalid emphasis entry is ignored

### Verification notes

- Internal: each line of a numbered or emphasized code directive is wrapped in its own line element that ends with its own newline, so the text of the block is the source text (test/core/render/renderReq.codeBlocks.requirements.test.ts, test/core/render/highlight.test.ts: numbered and emphasized lines without broken multiline spans).
- Method: test/core/render/mystFeatures.test.ts ("MyST code directives number and emphasize lines relative to their start": numbering, start value, emphasis)
- Method: test/core/render/mystScenarios.test.ts ("an invalid start line numbers from 1 and an invalid emphasis entry is ignored": invalid values)
- Method: test/core/render/codeBlockComfort.requirements.test.ts (MyST options in the markup)
- Method: test/core/preview/codeBlockStyles.test.ts (MyST option rules not gated by the setting attribute)
- Criteria: the markup carries one line element per line; the MyST options win over the setting; the emphasized lines carry the emphasis class; an invalid value falls back to the default

### Related requirements

- SwRS-MDOKFSTUDIO-GFM-007: highlights fenced code and shows its text literally
- SwRS-MDOKFSTUDIO-GFM-011: copies the raw code of a block
- SwRS-MDOKFSTUDIO-PREVIEW-077: draws code blocks on the dark background

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-MYST-001](../../strs/myst/StRS-MDOKFSTUDIO-MYST-001.md): A reader reads a MyST code directive with its file name and caption
- Relates to:
  - [SwRS-MDOKFSTUDIO-PREVIEW-015](../preview/SwRS-MDOKFSTUDIO-PREVIEW-015.md): Code lines are numbered
<!-- okf:links:end -->
