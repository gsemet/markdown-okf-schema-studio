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
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/render/diagramFiles.ts
- src/core/render/diagramRefusal.ts
tested_in_files:
- test/core/render/diagramFigures.test.ts
- test/core/render/diagramFiles.test.ts
- test/core/render/drawioForms.test.ts
- test/core/render/excalidrawForms.test.ts
default_owner_email: gaetan@xeberon.net
---

## A diagram file is read under the include rules and a changed file redraws

### Normative behavior

When a diagram file is named, the extension SHALL read it under the include rules and size limits, SHALL show one text for each reason it is not read, and SHALL draw it again when the file is created or changed.

### Scenario S1 (nominal): A file is read under the include rules

| File | Text in place of the drawing (kind label "Excalidraw") |
| --- | --- |
| absolute path or URL | "Excalidraw file X must be a relative path to a local file." |
| outside the workspace (or the document's folder in Restricted Mode), or a symlink that leaves it | "Excalidraw file X is outside the folders the preview reads (the workspace, or only the document's folder in Restricted Mode)." |
| missing | "Excalidraw file not found: X." |
| over 5 MiB | "Excalidraw file X is larger than the 5 MiB preview limit." |
| the include budget of the render is spent | "Excalidraw file X was not read: the include budget of this render is exhausted." |
| unreadable for another reason | "Excalidraw file X could not be read." |
| a directive with no path and no body | "The {excalidraw} directive needs a diagram file path or a diagram body." |

The texts of a draw.io file are the same with the label "draw.io" and the directive "{drawio}".

Each text is the paragraph `p.myst-diagram-file-message`, with one diagnostic. A file form inside a block that is not part of the document's tree (a one-block raw HTML `details`, `{versionadded}`) is not read: the text is "Excalidraw file X could not be read."

### Scenario S2 (boundary): A created or changed file draws again

- GIVEN a figure whose file is missing, or drawn
- WHEN the file is created, or its text changes
- THEN the document is rendered again and the figure shows the new text

### Related requirements

- SwRS-MDOKFSTUDIO-DIAG-068: the same texts for PlantUML files
- SwRS-MDOKFSTUDIO-DIAG-134: the forms that name a file

### Verification notes

- Method: test/core/render/diagramFigures.test.ts, test/core/render/diagramFiles.test.ts (every row with a registered kind), test/core/render/excalidrawForms.test.ts (the rows with the Excalidraw label), test/core/render/drawioForms.test.ts (the rows with the draw.io label)
- Criteria: one text per reason, one diagnostic, no text for a read file.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-DIAG-017](../../strs/diagrams/StRS-MDOKFSTUDIO-DIAG-017.md): A writer shows a diagram kept in its own file
<!-- okf:links:end -->
