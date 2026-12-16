---
type: SwRS
id: SwRS-MDOKFSTUDIO-PREVIEW-071
uuid: b08d0895-e6ee-4ea5-9c24-ef8334b2f4d8
title: A table of contents block shows its literal marker in edit mode
description: When edit mode is on, Markdown OKF Studio SHALL show a table of
  contents marker or contents directive as a framed block titled with the
  literal marker, hide the generated list, and let a click edit the marker line
  only.
project: markdown-okf-schema-studio
scope: preview
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-PREVIEW-001
relates_to:
- SwRS-MDOKFSTUDIO-PREVIEW-013
scenarios:
- id: S1
  title: Edit mode
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/render/blockTagTitle.ts
tested_in_files:
- test/core/render/blockTagTitle.test.ts
- test/core/render/mystToc.test.ts
- test/integration/tocWindow.ts
default_owner_email: gaetan@xeberon.net
---

## A table of contents block shows its literal marker in edit mode

### Normative behavior

When edit mode is on, Markdown OKF Studio SHALL show a table of contents marker or contents directive as a framed block titled with the literal marker, hide the generated list, and let a click edit the marker line only.

### Scenario S1 (nominal): Edit mode

- GIVEN edit mode is on
- WHEN a `[TOC]`, `[[_TOC_]]` or `{contents}` block is rendered
- THEN it is shown as an admonition-like block titled with the literal marker in code font, the generated list is hidden, a click edits the marker line only, and read mode shows the list without any frame or title

### Verification notes

- Method: test/core/render/mystToc.test.ts (the edit-mode style rules and source lines), test/core/render/blockTagTitle.test.ts (the title), test/integration/tocWindow.ts (the titled block in edit mode and a click that edits the marker line).
- Criteria: the block is shown as an admonition-like block titled with the literal marker in code font, the generated list is hidden, and read mode shows the list without any frame or title.

### Related requirements

- SwRS-MDOKFSTUDIO-PREVIEW-013: the table of contents block this edit-mode title belongs to, the generation of which stays in the requirement it was split from.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-PREVIEW-001](../../strs/preview/StRS-MDOKFSTUDIO-PREVIEW-001.md): A reader reads a faithful rendering of any document
- Relates to:
  - [SwRS-MDOKFSTUDIO-PREVIEW-013](SwRS-MDOKFSTUDIO-PREVIEW-013.md): A \[TOC\] marker or a contents directive renders the table of contents
<!-- okf:links:end -->
