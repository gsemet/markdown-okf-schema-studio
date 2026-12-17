---
type: SwRS
id: SwRS-MDOKFSTUDIO-GFM-016
uuid: d811b979-2c9b-409b-a238-db546a61e8e3
title: A task list item renders as a checkbox with its source position
description: When a list item starts with [ ], [x] or [X], Markdown OKF Studio
  SHALL render a checkbox with its source line and column in place of the
  bullet, and keep the checkbox in the sanitized page.
project: markdown-okf-schema-studio
scope: gfm
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-GFM-003
depends_on: []
relates_to:
- SwRS-MDOKFSTUDIO-EDIT-001
- SwRS-MDOKFSTUDIO-MDEXT-003
scenarios:
- id: S1
  title: Markers become checkboxes
- id: S2
  title: Line and column counting
- id: S3
  title: Task-list checkboxes sit in the bullet gutter
- id: S4
  title: Markers stay literal where they have another meaning
- id: S6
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
- test/core/render/gfmSpecExamples.test.ts
default_owner_email: gaetan@xeberon.net
supersedes: []
---

## A task list item renders as a checkbox with its source position

### Normative behavior

When a list item starts with [ ], [x] or [X], Markdown OKF Studio SHALL render a checkbox with its source line and column in place of the bullet, and keep the checkbox in the sanitized page.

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

### Scenario S3 (nominal): Task-list checkboxes sit in the bullet gutter

| Input | Outcome |
| --- | --- |
| '- [ ] a' and '- [x] b' | the items have task-list-item and the list has contains-task-list |
| '- a' without a marker | no task-list class is added |

### Scenario S4 (refusal): Markers stay literal where they have another meaning

| Input | Outcome |
| --- | --- |
| `` `[ ]` `` (inline code) | no checkbox |
| `\[ ]` (escape) | no checkbox |
| `[x](url)` (link text) | no checkbox |
| `## [ ] h` (ATX heading) | no checkbox |
| [ ] or [x] in code, math, diagrams, URLs, images, raw HTML, directive arguments, wikilink or reference syntax | literal text, no checkbox |

### Scenario S6 (nominal): The webview keeps checkbox inputs

- GIVEN rendered HTML with a checkbox input, and a checked checkbox input with line and column attributes
- WHEN it is sanitized for the webview
- THEN the input and its source attributes remain, the checked state, line and column attributes all kept

### Verification notes

- Method: test/core/render/checkboxRendering.test.ts (markers of list items, line and column counting, gutter classes, literal contexts: unit and integration tests on the render pipeline output and DOM classes; sanitizer scenario: unit test on the sanitizer output).
- Method: test/core/render/checkboxMarkers.test.ts (literal contexts: unit tests on the render pipeline output).
- Method: test/core/render/gfmSpecExamples.test.ts (examples of the GFM spec 0.29-gfm task list items section rendered and compared by structure: scenario S1; the known deviations are listed in test/core/render/gfm-spec-examples/deviations.json).
- Criteria: Checkbox count and positions equal the source markers of the list items, in LF and CRLF; the bullet-gutter class names are present only for task lists; checkbox inputs keep their state and source attributes after sanitizing.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-GFM-003](../../strs/gfm/StRS-MDOKFSTUDIO-GFM-003.md): A reader reads GitHub Flavored Markdown as on GitHub, safely
- Relates to:
  - [SwRS-MDOKFSTUDIO-EDIT-001](../editing/SwRS-MDOKFSTUDIO-EDIT-001.md): Clicking a checkbox toggles one source character
  - [SwRS-MDOKFSTUDIO-MDEXT-003](../markdown-extensions/SwRS-MDOKFSTUDIO-MDEXT-003.md): Clicking a checkbox in a table cell toggles one source character
<!-- okf:links:end -->
