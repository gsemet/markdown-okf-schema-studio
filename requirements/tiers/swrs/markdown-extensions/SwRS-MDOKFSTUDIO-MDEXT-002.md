---
type: SwRS
id: SwRS-MDOKFSTUDIO-MDEXT-002
uuid: 2bbb5f29-bf5f-5170-b332-fcec8db5551c
title: Task list markers outside list items render as checkboxes
description: When a paragraph, table cell, directive body or admonition title
  contains [ ], [x] or [X], Markdown OKF Studio SHALL render a checkbox with its
  source line and column and keep the checkbox in the sanitized page.
project: markdown-okf-schema-studio
scope: markdown-extensions
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-EDIT-001
depends_on: []
scenarios:
- id: S1
  title: Markers become checkboxes
- id: S2
  title: Line and column counting
- id: S3
  title: Markers stay literal where they have another meaning
- id: S4
  title: Defined reference label
- id: S5
  title: The webview keeps checkbox inputs
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/render/checkboxMarkers.ts
- src/core/render/mystInlineTransforms.ts
- src/core/security/html-sanitizer.ts
tested_in_files:
- test/core/render/checkboxMarkers.test.ts
- test/core/render/checkboxRendering.test.ts
default_owner_email: gaetan@xeberon.net
supersedes: []
---

## Task list markers outside list items render as checkboxes

### Normative behavior

When a paragraph, table cell, directive body or admonition title contains [ ], [x] or [X], Markdown OKF Studio SHALL render a checkbox with its source line and column and keep the checkbox in the sanitized page.

### Scenario S1 (nominal): Markers become checkboxes

- GIVEN '- [ ] a' in a list, '[x]' in a table cell, and a document with frontmatter
- WHEN the preview is rendered
- THEN each marker is a checkbox whose line and column equal the marker position, frontmatter lines included

### Scenario S2 (boundary): Line and column counting

| Input | Outcome |
| --- | --- |
| a line with an astral character before '[ ]' | the column counts UTF-16 units |
| a CRLF task list | each checkbox column equals its marker column, the same line and column as in the LF document |
| a document mixing LF and CRLF lines | line numbers count each line break once |

### Scenario S3 (refusal): Markers stay literal where they have another meaning

| Input | Outcome |
| --- | --- |
| `` `[ ]` `` (inline code) | no checkbox |
| `\[ ]` (escape) | no checkbox |
| `[x](url)` (link text) | no checkbox |
| `## [ ] h` (ATX heading) | no checkbox |
| [ ] or [x] in code, math, diagrams, URLs, images, raw HTML, directive arguments, wikilink or reference syntax | literal text, no checkbox |

### Scenario S4 (boundary): Defined reference label

- GIVEN a document defining '[x]: url' and using '[x]' and '[ ]'
- WHEN the preview is rendered
- THEN [x] stays a link and [ ] is a checkbox

### Scenario S5 (nominal): The webview keeps checkbox inputs

- GIVEN rendered HTML with a checkbox input, and a checked checkbox input with line and column attributes
- WHEN it is sanitized for the webview
- THEN the input and its source attributes remain, the checked state, line and column attributes all kept

### Verification notes

- Method: test/core/render/checkboxRendering.test.ts (markers in paragraphs, table cells, directive bodies and admonition titles, line and column counting, literal contexts, defined reference label: unit and integration tests on the render pipeline output and DOM classes; sanitizer scenario: unit test on the sanitizer output).
- Method: test/core/render/checkboxMarkers.test.ts (line and column counting, literal contexts and defined reference label: unit tests on the marker preparation, before rendering).
- Criteria: Checkbox count and positions equal the source markers outside list items, in LF and CRLF; checkbox elements appear only in the allowed contexts; checkbox inputs keep their state and source attributes after sanitizing.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-EDIT-001](../../strs/editing/StRS-MDOKFSTUDIO-EDIT-001.md): A writer toggles task checkboxes from the preview
<!-- okf:links:end -->
