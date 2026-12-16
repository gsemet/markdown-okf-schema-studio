---
type: SwRS
id: SwRS-MDOKFSTUDIO-TABLE-025
uuid: 91eef40b-4aeb-4051-929c-0a157f504266
title: "A cell the editor leaves shows the text just typed"
description: "When a writer leaves a cell of a pipe table whose text was changed,
  by Tab, Shift+Tab or an arrow key, Markdown OKF Studio SHALL show in that cell the
  text just typed, rendered as inline Markdown, without waiting for a re-render."
project: markdown-okf-schema-studio
scope: tables
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-TABLE-003
scenarios:
- id: S1
  title: The cell left shows its new text
annotation_exemption: false
exemption_reason:
derived_by: []
supersedes: []
implemented_in_files:
- src/page/features/tableCellEditor.ts
tested_in_files:
- test/integration/realInput/tableStaleRender.ts
- test/page/cellInlineMarkdown.test.ts
- test/page/runtimeTableCellEditor.test.ts
- test/page/runtimeTableCellStale.test.ts
default_owner_email: gaetan@xeberon.net
---

## A cell the editor leaves shows the text just typed

### Normative behavior

When a writer leaves a cell of a pipe table whose text was changed, by Tab, Shift+Tab or an arrow key, Markdown OKF Studio SHALL show in that cell the text just typed, rendered as inline Markdown, without waiting for a re-render.

### Scenario S1 (nominal): The cell left shows its new text

- GIVEN the editor in a cell whose text was typed or changed (the first cell of a row just added, or a cell with an older rendering), the cell holding no re-rendered content
- WHEN the writer presses Tab, Shift+Tab or an arrow key that moves the editor to another cell
- THEN the cell left shows the text just typed, with its inline Markdown (code, strong, emphasis, strikethrough, links, line breaks) rendered, and not the content it showed when the editor opened in it (empty for a new row); a cell whose text was not changed keeps its rendering; no render is requested and no final save is posted

### Verification notes

- Method: test/page/runtimeTableCellEditor.test.ts (the cell left shows its new text: a new row, a changed cell, each of the four arrow keys).
- Method: test/page/cellInlineMarkdown.test.ts (the inline Markdown the cell left shows: marks, link allowlist with `javascript:`, `data:` and protocol-relative `//host` targets left without href, backslash escapes, `<br>`, no emphasis inside a word such as `snake_case_name` or around spaces such as `2 * 3 * 4`, HTML never parsed).
- Criteria: the inline marks of the cell left, no render requested and no final save posted; a cell whose text was not changed keeps its rendering.

### Related requirements

- SwRS-MDOKFSTUDIO-TABLE-023: the moves that leave a cell.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-TABLE-003](../../strs/tables/StRS-MDOKFSTUDIO-TABLE-003.md): A writer moves through table cells and edits them with the keyboard
<!-- okf:links:end -->
