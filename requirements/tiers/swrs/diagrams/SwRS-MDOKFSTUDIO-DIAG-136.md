---
type: SwRS
id: SwRS-MDOKFSTUDIO-DIAG-136
uuid: fa80ea86-7667-4c41-9e8f-002815d8bcd3
title: A diagram file is read under the include rules and a changed file redraws
description: When a diagram file is named, the extension SHALL read it under the
  include rules and size limits, SHALL show one text for each reason it is not
  read, and SHALL draw it again when the file is created or changed.
project: markdown-okf-schema-studio
scope: diagrams
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-DIAG-017
scenarios:
- id: S1
  title: A file is read under the include rules
- id: S2
  title: A created or changed file draws again
- id: S3
  title: A Mermaid text over its 50,000 characters draws Mermaid's own limit
    picture
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/render/diagramFiles.ts
- src/core/render/diagramRefusal.ts
tested_in_files:
- test/core/preview/diagramSourcePanelStyles.test.ts
- test/core/render/diagramFigures.test.ts
- test/core/render/diagramFileLimits.test.ts
- test/core/render/diagramFiles.test.ts
- test/core/render/diagramKindsNested.test.ts
- test/core/render/diagramKindsShipped.test.ts
- test/core/render/drawioForms.test.ts
- test/core/render/excalidrawForms.test.ts
- test/page/mermaidTextLimit.test.ts
- test/page/modules/chartError.test.ts
- test/visual/diagramFileScenarios.ts
default_owner_email: gaetan@xeberon.net
---

## A diagram file is read under the include rules and a changed file redraws

### Normative behavior

When a diagram file is named, the extension SHALL read it under the include rules and size limits, SHALL show one text for each reason it is not read, and SHALL draw it again when the file is created or changed.

### Scenario S1 (nominal): A file is read under the include rules

| File | Text in place of the drawing (kind label "Mermaid", "PlantUML", "Chart" for Vega-Lite and Vega, or "Excalidraw") |
| --- | --- |
| absolute path or URL | "Excalidraw file X must be a relative path to a local file." |
| outside the workspace (or the document's folder in Restricted Mode), or a symlink that leaves it | "Excalidraw file X is outside the folders the preview reads (the workspace, or only the document's folder in Restricted Mode)." |
| missing | "Excalidraw file not found: X." |
| over 5 MiB | "Excalidraw file X is larger than the 5 MiB preview limit." |
| the include budget of the render is spent | "Excalidraw file X was not read: the include budget of this render is exhausted." |
| unreadable for another reason | "Excalidraw file X could not be read." |
| a directive with no path and no body | "The {name} directive needs a diagram file path or a diagram body." (`{plantuml}` keeps its empty figure, SwRS-MDOKFSTUDIO-DIAG-068 S7) |

The texts of a draw.io file are the same with the label "draw.io" and the directive "{drawio}".

Each text is the paragraph `p.myst-diagram-file-message` inside `div.myst-diagram-file-error` (with the kind's class `myst-<kind>-file-error`), with one diagnostic; no diagram element is produced for a renderer to draw. The paragraph of PlantUML also has the class `myst-plantuml-error`. A file form inside a block that is not part of the document's tree (a one-block raw HTML `details`, `{versionadded}`) is not read: the text is "<label> file X could not be read."

### Scenario S2 (boundary): A created or changed file draws again

- GIVEN a figure whose file is missing, or drawn
- WHEN the file is created, or its text changes
- THEN the document is rendered again and the figure shows the new text

### Scenario S3 (boundary): A Mermaid text over its 50,000 characters draws Mermaid's own limit picture

- GIVEN a Mermaid diagram of more than 50,000 characters, written in a `.mmd` file under the 5 MiB limit or as a fence of the same text
- WHEN the preview draws it
- THEN the text reaches the page unchanged and no refusal text is shown, because the extension sets no text limit of its own; Mermaid applies its own limit and draws a picture whose one box says "Maximum text size in diagram exceeded", as a figure with no error box, for the file and for the fence alike; a small diagram beside it draws its own text

### Related requirements

- SwRS-MDOKFSTUDIO-DIAG-068: the texts of PlantUML files (the same module)
- SwRS-MDOKFSTUDIO-DIAG-134: the forms that name a file

### Verification notes

- Method: test/core/render/diagramFigures.test.ts, test/core/render/diagramFiles.test.ts (every row with a registered kind), test/core/render/excalidrawForms.test.ts (the rows with the Excalidraw label), test/core/render/drawioForms.test.ts (the rows with the draw.io label), test/core/render/diagramKindsShipped.test.ts (the rows with the three other labels, the created and changed file), test/core/render/diagramFileLimits.test.ts (a `.mmd` file over 50,000 characters reaches the page whole, as the fence does), test/page/mermaidTextLimit.test.ts (the real Mermaid in headless Chromium draws its limit picture for the file and the fence), test/page/modules/chartError.test.ts (the shared error colour and the source panel of a file diagram), test/visual/diagramFileScenarios.ts (three refusals drawn in one layout)
- Criteria: one text per reason, one diagnostic, no text for a read file; a Mermaid text over its own limit is not refused by the extension.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-DIAG-017](../../strs/diagrams/StRS-MDOKFSTUDIO-DIAG-017.md): A writer shows a diagram kept in its own file
<!-- okf:links:end -->
