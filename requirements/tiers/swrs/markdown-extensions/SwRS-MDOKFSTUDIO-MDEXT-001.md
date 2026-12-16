---
type: SwRS
id: SwRS-MDOKFSTUDIO-MDEXT-001
uuid: 5a1f952a-2844-5a8f-9bcb-c0489b38bd76
title: Legacy bold markers render as admonitions
description: When a block quote starts with **Note**, **Important** or
  **Warning** in any case, alone on its line, the extension SHALL render it as
  an admonition of that type with the quoted lines as Markdown body, and keep
  the source lines of every block.
project: markdown-okf-schema-studio
scope: markdown-extensions
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-MDEXT-001
depends_on:
- SwRS-MDOKFSTUDIO-PREVIEW-002
scenarios:
- id: S1
  title: Legacy bold markers
- id: S2
  title: Bold marker with extra text
- id: S3
  title: The first body line never becomes the title
- id: S4
  title: Every block keeps the lines of the document
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/directives/admonition.ts
- src/core/render/mystGithubAlerts.ts
- src/core/render/mystNormalize.ts
- src/core/syntax/blockQuoteRange.ts
tested_in_files:
- test/core/render/alertSourceLines.test.ts
- test/core/render/alertTitle.test.ts
- test/core/render/mystFeatures.test.ts
default_owner_email: gaetan@xeberon.net
supersedes: []
---

## Legacy bold markers render as admonitions

### Normative behavior

When a block quote starts with **Note**, **Important** or **Warning** in any case, alone on its line, the extension SHALL render it as an admonition of that type with the quoted lines as Markdown body, and keep the source lines of every block.

### Scenario S1 (nominal): Legacy bold markers

- GIVEN a block quote whose first line is '> **Note**' (or **Important**, **Warning**, in any case) followed by text
- WHEN the preview is rendered
- THEN a simple admonition of the marker's type (Note, Important or Warning) contains the text

### Scenario S2 (refusal): Bold marker with extra text

- GIVEN a block quote line '> **Note** and more'
- WHEN the preview is rendered
- THEN it stays a plain block quote

### Scenario S3 (boundary): The first body line never becomes the title

| Input | Outcome |
| --- | --- |
| `> **Note**`, `> # h` | the title is Note; `h` is a heading in the body |

### Scenario S4 (boundary): Every block keeps the lines of the document

The marker is rewritten into an admonition of more lines before parsing; the source lines of the
blocks (`data-line`, `data-end-line`, which the block editor opens, saves, cuts and moves) are
still the lines of the file as written; the rule is that of SwRS-MDOKFSTUDIO-PREVIEW-002, and the
row below is its bold-marker case.

| Input | Outcome |
| --- | --- |
| a bold marker `> **Note**`, `> **Important**` or `> **Warning**`, alone or after another alert | the admonition starts on its marker line and ends on its last quoted line; every other block keeps its own lines |

### Verification notes

- Method: test/core/render/mystFeatures.test.ts (legacy bold markers: unit tests on the render pipeline output).
- Method: test/core/render/alertSourceLines.test.ts (the bold markers `> **Note**`, `> **Important**` and `> **Warning**` keep the lines of the document, as the GitHub markers do: unit test on the `data-line` and `data-end-line` of the rendered blocks).
- Method: test/core/render/alertTitle.test.ts (a legacy bold marker keeps its title and a heading in the body: unit test on the rendered admonition).
- Criteria: simple admonitions only for lone bold markers, of the type of the marker; a bold marker followed by more text stays a block quote; the first body line never becomes the title; every rendered block's `data-line` and `data-end-line` are the lines of the file as written.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-MDEXT-001](../../strs/markdown-extensions/StRS-MDOKFSTUDIO-MDEXT-001.md): The Studio's own Markdown additions render safely
- Depends on:
  - [SwRS-MDOKFSTUDIO-PREVIEW-002](../preview/SwRS-MDOKFSTUDIO-PREVIEW-002.md): Every rendered block maps to its absolute source lines
<!-- okf:links:end -->
