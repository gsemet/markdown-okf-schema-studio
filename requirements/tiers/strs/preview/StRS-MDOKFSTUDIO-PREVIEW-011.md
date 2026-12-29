---
type: StRS
id: StRS-MDOKFSTUDIO-PREVIEW-011
uuid: 40ef4790-5b7d-44de-aaa6-7c511ad22096
title: A reader folds and unfolds the sections of a document
description: When a reader folds a section under its heading, Markdown OKF
  Studio SHALL hide the content of that section and show it again when the
  reader unfolds it, one section at a time or all at once, without changing the
  document.
project: markdown-okf-schema-studio
scope: preview
req_lifecycle: proposed
status: stable
origin: native
tier: StRS
derives_from: []
scenarios:
- id: S1
  title: Fold sections and keep them folded
user_need: A reader needs to hide the sections of a long document that they are
  not reading, to see its outline and to come back to the same folded view
  later, so that the document is never modified.
derived_by:
- SwRS-MDOKFSTUDIO-PREVIEW-036
- SwRS-MDOKFSTUDIO-PREVIEW-037
- SwRS-MDOKFSTUDIO-PREVIEW-038
- SwRS-MDOKFSTUDIO-PREVIEW-040
- SwRS-MDOKFSTUDIO-PREVIEW-074
default_owner_email: gaetan@xeberon.net
tested_in_files:
- test/walks/preview.test.ts
accepted_in_files:
- test/integration/acceptance/toolbar-navigation.acceptance.ts
---

## A reader folds and unfolds the sections of a document

### Normative behavior

When a reader folds a section under its heading, Markdown OKF Studio SHALL hide the content of that
section and show it again when the reader unfolds it, one section at a time or all at once, without
changing the document.

### Preserved stakeholder intent

A reader needs to hide the sections of a long document that they are not reading, to see its outline
and to come back to the same folded view later, so that the document is never modified.

### Rationale and constraints

- The fold state is a view state of the reader. It is kept for the document across reloads and never written to the file.
- Folding works in read mode and in edit mode; a block inside a folded section cannot be edited until the section is unfolded.
- Search in the preview and navigation to an anchor open the folded section that holds their target.

### Use case diagram

```mermaid
stateDiagram-v2
    [*] --> Open
    Open --> Folded: fold a section, or Fold all
    Folded --> Open: unfold, or Unfold all
    Folded --> Open: find or navigation targets inside
    Open --> Open: kept across a patch and a reload
    Folded --> Folded: kept across a patch and a reload
```

### Main paths

#### Path S1: Fold sections and keep them folded

1. The document is shown with its sections open
   - SwRS-MDOKFSTUDIO-PREVIEW-036: the reader presses the chevron of a heading, which hides the blocks up to the next heading of the same or a higher level
   - Option SwRS-MDOKFSTUDIO-PREVIEW-074 (nominal): Fold all and Unfold all fold or open every section of the preview
2. A section is folded
   - SwRS-MDOKFSTUDIO-PREVIEW-037: the folded headings are kept in the webview state and applied again after every content update and reload
   - Option SwRS-MDOKFSTUDIO-PREVIEW-040 (boundary): a block inside the folded section stays mapped
3. The folds stay as the reader left them
   - SwRS-MDOKFSTUDIO-PREVIEW-036: the reader presses the chevron again and the blocks are shown again
   - Option SwRS-MDOKFSTUDIO-PREVIEW-038 (nominal): the browser find reaches text in the folded section, which unfolds
4. The section is unfolded

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derived by:
  - [SwRS-MDOKFSTUDIO-PREVIEW-036](../../swrs/preview/SwRS-MDOKFSTUDIO-PREVIEW-036.md): A chevron folds the section under a heading and unfolds it again
  - [SwRS-MDOKFSTUDIO-PREVIEW-037](../../swrs/preview/SwRS-MDOKFSTUDIO-PREVIEW-037.md): The folded sections are a view state kept per document
  - [SwRS-MDOKFSTUDIO-PREVIEW-038](../../swrs/preview/SwRS-MDOKFSTUDIO-PREVIEW-038.md): Search and navigation unfold the folded section of their target
  - [SwRS-MDOKFSTUDIO-PREVIEW-040](../../swrs/preview/SwRS-MDOKFSTUDIO-PREVIEW-040.md): Blocks in a folded section cannot be edited
  - [SwRS-MDOKFSTUDIO-PREVIEW-074](../../swrs/preview/SwRS-MDOKFSTUDIO-PREVIEW-074.md): Fold all and Unfold all fold every section of the preview
<!-- okf:links:end -->
