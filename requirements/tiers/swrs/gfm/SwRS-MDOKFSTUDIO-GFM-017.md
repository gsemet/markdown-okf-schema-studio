---
type: SwRS
id: SwRS-MDOKFSTUDIO-GFM-017
uuid: 613ef830-cae4-48be-9f33-636d3747085f
title: Raw HTML tables are rebuilt from an allow-list
description: When a document holds a raw HTML table, Markdown OKF Studio SHALL
  rebuild it from an allow-list of tags and attributes, keeping spans, alignment
  and safe colours, showing the title, textarea, style, xmp, iframe, noembed,
  noframes, script and plaintext tags as text, and removing other active content
  and comments.
project: markdown-okf-schema-studio
scope: gfm
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-GFM-003
- StRS-MDOKFSTUDIO-MYST-009
depends_on: []
scenarios:
- id: S1
  title: Spans preserved
- id: S2
  title: Span limits
- id: S3
  title: Safe colours kept
- id: S4
  title: Unsafe style removed
- id: S5
  title: Active content removed
- id: S6
  title: Unknown tag and comment
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/render/disallowedHtml.ts
- src/core/render/mystTables.ts
- src/core/security/html-sanitizer.ts
tested_in_files:
- test/core/render/disallowedHtml.test.ts
- test/core/render/mystFeatures.test.ts
- test/core/render/rawHtmlTables.test.ts
- test/security/html-policy.test.ts
- test/visual/gfmClosedGapsScenarios.ts
default_owner_email: gaetan@xeberon.net
supersedes: []
---

## Raw HTML tables are rebuilt from an allow-list

### Normative behavior

When a document holds a raw HTML table, Markdown OKF Studio SHALL rebuild it from an allow-list of tags and attributes, keeping spans, alignment and safe colours, showing the title, textarea, style, xmp, iframe, noembed, noframes, script and plaintext tags as text, and removing other active content and comments.

### Scenario S1 (nominal): Spans preserved

- GIVEN a raw table with colspan=2 and rowspan=2 cells
- WHEN the preview is rendered
- THEN the cells span as written

### Scenario S2 (boundary): Span limits

- GIVEN cells with colspan=999, colspan=1000 and rowspan=0
- WHEN the preview is rendered
- THEN 999 is kept and the out-of-range values 1000 and 0 are not applied

### Scenario S3 (nominal): Safe colours kept

- GIVEN a cell style 'color: red; background-color: #fff' or 'color: hsl(0,0%,0%)'
- WHEN the preview is rendered
- THEN both declarations are kept (the style keeps only text and background colours, text-fill, background-clip text and linear gradients; every colour follows the colour grammar of SwRS-MDOKFSTUDIO-MDEXT-004, so var(), url(), !important, comments, escapes and names outside the closed list and the keywords currentcolor, inherit, initial and unset are removed; the space form rgb(0 0 0 / 50%) is kept)

### Scenario S4 (refusal): Unsafe style removed

- GIVEN a cell style 'position: fixed; background: url(x)'
- WHEN the preview is rendered
- THEN declarations are removed and a diagnostic is recorded

### Scenario S5 (refusal): Active content removed

| Input | Outcome |
| --- | --- |
| a raw table cell containing a script element and an iframe element with text inside | both tags are shown as text in the cell, no such element exists and the rest of the table stays |
| a table cell with a textarea, title, style, xmp, noembed, noframes or plaintext element | its tags are shown as text in the cell |
| svg, form, embed or object elements in a cell | removed with their content |
| one of the nine tags inside an object, form or svg element of a cell | goes with that element |
| one of the nine tags directly in a raw table, outside any cell | its text is shown above the table, as text, and no such element exists |

### Scenario S6 (boundary): Unknown tag and comment

- GIVEN a cell with an unknown tag around text and an HTML comment
- WHEN the preview is rendered
- THEN the tag is unwrapped, its text is kept and the comment is dropped

### Verification notes

- Method: test/core/render/mystFeatures.test.ts (spans, safe colours, active content: unit tests on the render pipeline output, including the unit test "raw HTML tables preserve complex cell spans without active content").
- Method: test/core/render/rawHtmlTables.test.ts (span limits, unknown tag and comment: unit tests on the render pipeline output).
- Method: test/security/html-policy.test.ts (the colour grammar of table styles and the refused styles).
- Method: test/core/render/disallowedHtml.test.ts (the nine tags in a raw table cell, inside a removed element of a cell and directly in the table).
- Criteria: Spans 1 to 999 kept and others refused; only allow-listed tags, attributes and whitelisted style declarations remain; no active element or comment in the output.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-GFM-003](../../strs/gfm/StRS-MDOKFSTUDIO-GFM-003.md): A reader reads GitHub Flavored Markdown as on GitHub, safely
  - [StRS-MDOKFSTUDIO-MYST-009](../../strs/myst/StRS-MDOKFSTUDIO-MYST-009.md): A writer sees figures and tables as the source sizes and shapes them
<!-- okf:links:end -->
