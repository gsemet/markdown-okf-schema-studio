---
type: SwRS
id: SwRS-MDOKFSTUDIO-PREVIEW-070
uuid: ebaf5182-d78f-41a7-a612-86d9ea0be9bb
title: An HTML block shows its literal opening tag in edit mode
description: When edit mode is on, Markdown OKF Studio SHALL show a div, p or
  picture HTML block as a framed block titled with its literal opening tag, and
  let a click edit the source lines of that block only.
project: markdown-okf-schema-studio
scope: preview
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-PREVIEW-001
relates_to:
- SwRS-MDOKFSTUDIO-PREVIEW-012
scenarios:
- id: S1
  title: Edit mode
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/render/blockTagTitle.ts
tested_in_files:
- test/core/preview/previewStylesGutter.test.ts
- test/core/render/blockTagTitle.test.ts
- test/core/render/mystRawHtml.test.ts
default_owner_email: gaetan@xeberon.net
---

## An HTML block shows its literal opening tag in edit mode

### Normative behavior

When edit mode is on, Markdown OKF Studio SHALL show a div, p or picture HTML block as a framed block titled with its literal opening tag, and let a click edit the source lines of that block only.

### Scenario S1 (nominal): Edit mode

- GIVEN edit mode is on
- WHEN a `div`, `p` or `picture` block is rendered
- THEN it is shown as an admonition-like block titled with its literal opening tag in code font, for example &lt;div align="center"&gt; (shortened with an ellipsis when long), and a click on it edits the raw source lines of the block only; read mode shows no frame and no title

### Verification notes

- Method: test/core/preview/previewStylesGutter.test.ts and test/core/render/mystRawHtml.test.ts (the title and the edit-mode frame rules), test/integration/readmeHtmlWindow.ts (the titles in edit mode and a click that edits the block source).
- Criteria: the block is shown as an admonition-like block titled with its literal opening tag in code font, shortened with an ellipsis when long, and read mode shows no frame and no title.

### Related requirements

- SwRS-MDOKFSTUDIO-PREVIEW-012: the HTML elements this block title belongs to, the rendering of which stays in the requirement it was split from.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-PREVIEW-001](../../strs/preview/StRS-MDOKFSTUDIO-PREVIEW-001.md): A reader reads a faithful rendering of any document
- Relates to:
  - [SwRS-MDOKFSTUDIO-PREVIEW-012](SwRS-MDOKFSTUDIO-PREVIEW-012.md): README-style HTML renders like GitHub and drops what is unsafe
<!-- okf:links:end -->
