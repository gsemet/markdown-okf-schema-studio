---
type: StRS
id: StRS-MDOKFSTUDIO-PREVIEW-018
uuid: b081c864-826c-41e6-bed1-6de93d57c508
title: A writer shares one page as a self-contained HTML file
description: When a writer exports a preview page, Markdown OKF Studio SHALL
  save that page as one self-contained HTML file that a reader with no editor
  opens in a browser.
project: markdown-okf-schema-studio
scope: preview
req_lifecycle: proposed
status: stable
origin: native
tier: StRS
derives_from: []
scenarios:
- id: S1
  title: Export the page to HTML
user_need: A writer needs to send a rendered page, with its theme, diagrams and
  properties, to a reader who has no editor, so that it comes as one file that
  needs nothing else to open.
derived_by:
- SwRS-MDOKFSTUDIO-DIAG-027
- SwRS-MDOKFSTUDIO-FM-020
- SwRS-MDOKFSTUDIO-PREVIEW-065
- SwRS-MDOKFSTUDIO-PREVIEW-066
- SwRS-MDOKFSTUDIO-PREVIEW-067
- SwRS-MDOKFSTUDIO-PREVIEW-068
default_owner_email: gaetan@xeberon.net
tested_in_files:
- test/walks/preview.test.ts
accepted_in_files:
- test/integration/acceptance/toolbar-navigation.acceptance.ts
---

## A writer shares one page as a self-contained HTML file

### Normative behavior

When a writer exports a preview page, Markdown OKF Studio SHALL save that page as one self-contained
HTML file that a reader with no editor opens in a browser.

### Preserved stakeholder intent

A writer needs to send a rendered page, with its theme, diagrams and properties, to a reader who has
no editor, so that it comes as one file that needs nothing else to open.

### Rationale and constraints

- The file keeps the preview's theme and width at 100 % zoom; the zoom is not kept.
- Review comments and editing controls are not part of the file.
- Links to other files cannot work for the reader, so they are removed after a warning.
- Export is available in Restricted Mode: it reads only what the preview already shows.

### Use case diagram

```mermaid
sequenceDiagram
    actor Writer
    participant Pre as Preview
    participant Host as Extension host
    participant File as HTML file
    Writer->>Pre: Export
    Pre->>Pre: diagrams awaited, snapshot taken
    Host-->>Writer: link warning, cancel stops here
    Host-->>Writer: save dialog, cancel stops here
    Host->>Host: styles, theme, images and math embedded, no script
    Host->>File: one file written
```

### Main paths

#### Path S1: Export the page to HTML

1. A preview page is shown
   - SwRS-MDOKFSTUDIO-PREVIEW-065: the writer presses Export, and the extension asks where to save the file
   - Option SwRS-MDOKFSTUDIO-PREVIEW-066 (nominal): a modal warning lists the relative, wiki or blocked links, which are written as plain text, before the save dialog
2. The place to save is chosen
   - SwRS-MDOKFSTUDIO-PREVIEW-067: the file is written with the styles, the theme and width and the local images, without any script
   - Option SwRS-MDOKFSTUDIO-PREVIEW-065 (boundary): the dialog is cancelled and nothing is written
3. The styles, the theme and the images are embedded
   - SwRS-MDOKFSTUDIO-PREVIEW-068: the content is written as the reader sees it, with every section unfolded and without review comments or editing controls
4. The HTML file is written

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derived by:
  - [SwRS-MDOKFSTUDIO-DIAG-027](../../swrs/diagrams/SwRS-MDOKFSTUDIO-DIAG-027.md): Exported diagrams are drawn in the theme of the file
  - [SwRS-MDOKFSTUDIO-FM-020](../../swrs/frontmatter/SwRS-MDOKFSTUDIO-FM-020.md): A reader opens the exported properties table with a click
  - [SwRS-MDOKFSTUDIO-PREVIEW-065](../../swrs/preview/SwRS-MDOKFSTUDIO-PREVIEW-065.md): Export to HTML is a command and a toolbar button that save one file
  - [SwRS-MDOKFSTUDIO-PREVIEW-066](../../swrs/preview/SwRS-MDOKFSTUDIO-PREVIEW-066.md): Export removes links to other files after a warning
  - [SwRS-MDOKFSTUDIO-PREVIEW-067](../../swrs/preview/SwRS-MDOKFSTUDIO-PREVIEW-067.md): The exported file is self-contained and needs no script
  - [SwRS-MDOKFSTUDIO-PREVIEW-068](../../swrs/preview/SwRS-MDOKFSTUDIO-PREVIEW-068.md): The exported page shows the content without comments or controls
<!-- okf:links:end -->
