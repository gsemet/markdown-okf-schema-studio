---
type: SwRS
id: SwRS-MDOKFSTUDIO-EDIT-141
uuid: 6f5c5426-9311-409b-999f-bf60ca70341d
title: A drag out of the preview carries no local path
description: When the reader drags selected content, an image or a link out of
  the preview, Markdown OKF Studio SHALL give the drag, as HTML, the cleaned
  rendered content, and no address of a dragged image, of a file or of the editor's
  webview.
project: markdown-okf-schema-studio
scope: editing
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-EDIT-010
scenarios:
- id: S1
  title: A drag of selected text
- id: S2
  title: A drag of a local image
- id: S3
  title: A drag of a link that wraps content
- id: S4
  title: The drags the page leaves alone
- id: S5
  title: A drag of a text link
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/page/features/rawCopy.ts
tested_in_files:
- test/page/localPathsInChromium.test.ts
default_owner_email: gaetan@xeberon.net
---

## A drag out of the preview carries no local path

### Normative behavior

When the reader drags selected content, an image or a link out of the preview, Markdown OKF Studio SHALL give the drag, as HTML, the cleaned rendered content, and no address of a dragged image, of a file or of the editor's webview.

The cleaned rendered content is the HTML a copy puts on the clipboard (SwRS-MDOKFSTUDIO-EDIT-060).

### Scenario S1 (nominal): A drag of selected text

- GIVEN a native selection in the content of a page that holds the path of its document
- WHEN the reader drags it and drops it
- THEN the dropped HTML is the cleaned rendered selection, with no path of the document and no `data-*` attribute

### Scenario S2 (nominal): A drag of a local image

- GIVEN a local image, alone or in a link
- WHEN the reader drags it and drops it
- THEN the dropped HTML keeps the alternative text and no address of the image, and the drop receives no `text/uri-list`

### Scenario S3 (boundary): A drag of a link that wraps content

- GIVEN the link of a diagram file, whose diagram holds the path of the file
- WHEN the reader drags the link and drops it
- THEN the dropped HTML is the cleaned link and what it shows, with no path of the file, and the drop receives no `text/uri-list`

### Scenario S4 (boundary): The drags the page leaves alone

- GIVEN edit mode, with the handles of rows, columns and list items
- WHEN the writer drags a handle
- THEN the item moves as before, the live page keeps its attributes and a click on a block still opens its editor

### Scenario S5 (boundary): A drag of a text link

- GIVEN a link to a web page and a link to another document
- WHEN the reader drags one of them and drops it
- THEN the web link keeps its address in `text/uri-list` and `text/plain`; for the other link, whose address is that of the page, the drop receives no `text/uri-list` and `text/plain` holds what the link shows

### Verification notes

- Method: test/page/localPathsInChromium.test.ts, in Chromium on the built page, with real mouse drags.
- Detail: a drag from a text control, a drag of an element with `draggable="true"` and a drag another listener cancelled stay as they were. The `href` of a link stays in the dropped HTML. An address of a file or of the editor's webview (`file:`, `vscode-webview:` and the webview resource hosts) is the one not given.
- Criteria: what is dropped names no folder of the document and holds no `data-*` attribute.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-EDIT-010](../../strs/editing/StRS-MDOKFSTUDIO-EDIT-010.md): A reader copies a selection as the exact Markdown under it
<!-- okf:links:end -->
