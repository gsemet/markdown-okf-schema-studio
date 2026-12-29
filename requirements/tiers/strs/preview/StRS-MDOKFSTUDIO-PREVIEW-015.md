---
type: StRS
id: StRS-MDOKFSTUDIO-PREVIEW-015
uuid: ef48de44-6610-4287-a7f7-92e86642971e
title: A reader goes Back and Next through links without losing typed text
description: When a reader follows links and anchors in the preview, Markdown
  OKF Studio SHALL let the reader return with Back and Next to the document and
  line they left, saving what was typed in an open block or properties editor
  before it navigates.
project: markdown-okf-schema-studio
scope: preview
req_lifecycle: proposed
status: stable
origin: native
tier: StRS
derives_from: []
scenarios:
- id: S1
  title: Follow a link and go Back
user_need: A reader needs to follow a link to another document or a heading and
  come back to the exact place with Back, then move forward again with Next, and
  a writer needs the text typed right before following a link or pressing Back
  to be saved, so that nothing typed is lost.
derived_by:
- SwRS-MDOKFSTUDIO-EDIT-033
- SwRS-MDOKFSTUDIO-PREVIEW-051
- SwRS-MDOKFSTUDIO-PREVIEW-052
- SwRS-MDOKFSTUDIO-TRUST-003
default_owner_email: gaetan@xeberon.net
tested_in_files:
- test/walks/preview.test.ts
accepted_in_files:
- test/integration/acceptance/toolbar-navigation.acceptance.ts
---

## A reader goes Back and Next through links without losing typed text

### Normative behavior

When a reader follows links and anchors in the preview, Markdown OKF Studio SHALL let the reader
return with Back and Next to the document and line they left, saving what was typed in an open block
or properties editor before it navigates.

### Preserved stakeholder intent

A reader needs to follow a link to another document or a heading and come back to the exact place
with Back, then move forward again with Next, and a writer needs the text typed right before
following a link or pressing Back to be saved, so that nothing typed is lost.

### Rationale and constraints

- Each preview panel has its own history, limited to the last 50 places.
- External links, blocked links and links to files that are not Markdown documents are not recorded.
- Back and Next work in Restricted Mode and for standalone files too.
- A link to a place of the same page keeps the editor open.
- An editor with nothing typed is closed without a save.
- The page half (the final save before the move) is specified in the block-editing and table-editing scopes (SwRS-MDOKFSTUDIO-EDIT-033).

### Use case diagram

```mermaid
sequenceDiagram
    actor Writer
    participant Pre as Preview
    participant Ext as Extension
    participant Src as Source file
    Writer->>Pre: types in a block editor
    Writer->>Pre: clicks a link
    Pre->>Ext: save flushed first
    Ext->>Src: change written
    Pre->>Ext: place recorded
    Ext->>Pre: target opened, history state pushed
    Writer->>Pre: Back or Next
    Pre-->>Writer: previous or next place
```

### Main paths

#### Path S1: Follow a link and go Back

1. The reader has typed in an open block editor and clicks a link
   - SwRS-MDOKFSTUDIO-EDIT-033: the text typed in every open editor is saved before the page goes away
   - Option SwRS-MDOKFSTUDIO-EDIT-033 (refusal): a save refused during the flush warns that the text was not saved
2. The typed text is saved
   - SwRS-MDOKFSTUDIO-PREVIEW-052: the link to another Markdown document, or an anchor that resolves to a source line, is recorded in the history of the panel
   - Option SwRS-MDOKFSTUDIO-PREVIEW-052 (boundary): an unknown line is not recorded as a place
3. The place is recorded
   - SwRS-MDOKFSTUDIO-PREVIEW-051: the Back button is enabled and a press posts one history move
   - Option SwRS-MDOKFSTUDIO-PREVIEW-051 (refusal): there is nowhere to go and the state is posted again
4. The reader has pressed Back
   - SwRS-MDOKFSTUDIO-PREVIEW-052: Back opens the stored document with the stored line selected, or scrolls the preview to the stored line
   - Option SwRS-MDOKFSTUDIO-PREVIEW-051 (refusal): a history move with an invalid direction is not accepted
5. The reader is back at the document and the line they left

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derived by:
  - [SwRS-MDOKFSTUDIO-EDIT-033](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-033.md): Open editors are saved before the page hides or leaves the document
  - [SwRS-MDOKFSTUDIO-PREVIEW-051](../../swrs/preview/SwRS-MDOKFSTUDIO-PREVIEW-051.md): Back and Next follow the history state of the host
  - [SwRS-MDOKFSTUDIO-PREVIEW-052](../../swrs/preview/SwRS-MDOKFSTUDIO-PREVIEW-052.md): Followed links and anchor jumps are recorded per panel and replayed
  - [SwRS-MDOKFSTUDIO-TRUST-003](../../swrs/trust/SwRS-MDOKFSTUDIO-TRUST-003.md): The host handles page messages the same whatever the trust
<!-- okf:links:end -->
