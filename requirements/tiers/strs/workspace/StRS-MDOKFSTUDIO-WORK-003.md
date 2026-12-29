---
type: StRS
id: StRS-MDOKFSTUDIO-WORK-003
uuid: 2e0d4e60-56ea-4e2e-a300-5295d68861ca
title: "A writer sees the preview update in place as the text changes"
description: "When a writer changes a Markdown file, saved or not, or a file or setting
  that an open preview depends on changes, Markdown OKF Studio SHALL update that preview
  in place, changing only what changed, without saving the file or reopening the preview."
project: markdown-okf-schema-studio
scope: workspace
req_lifecycle: proposed
status: stable
origin: native
tier: StRS
derives_from: []
scenarios:
- id: S1
  title: Typing updates the preview
- id: S2
  title: A dependency changes
user_need: "A writer needs the preview to follow unsaved typing, included files and
  settings without flicker or a reload, so that the preview is always current and
  the page keeps its place."
derived_by:
- SwRS-MDOKFSTUDIO-WORK-004
- SwRS-MDOKFSTUDIO-WORK-008
- SwRS-MDOKFSTUDIO-WORK-010
- SwRS-MDOKFSTUDIO-WORK-011
- SwRS-MDOKFSTUDIO-WORK-012
- SwRS-MDOKFSTUDIO-WORK-013
- SwRS-MDOKFSTUDIO-WORK-015
- SwRS-MDOKFSTUDIO-WORK-016
- SwRS-MDOKFSTUDIO-WORK-017
- SwRS-MDOKFSTUDIO-WORK-055
- SwRS-MDOKFSTUDIO-WORK-057
- SwRS-MDOKFSTUDIO-WORK-059
default_owner_email: gaetan@xeberon.net
tested_in_files:
- test/walks/workspace.test.ts
accepted_in_files:
- test/integration/acceptance/lifecycle-sync.acceptance.ts
---

## A writer sees the preview update in place as the text changes

### Normative behavior

When a writer changes a Markdown file, saved or not, or a file or setting that an open preview
depends on changes, Markdown OKF Studio SHALL update that preview in place, changing only what
changed, without saving the file or reopening the preview.

### Preserved stakeholder intent

A writer needs the preview to follow unsaved typing, included files and settings without flicker or
a reload, so that the preview is always current and the page keeps its place.

### Rationale and constraints

- The preview never writes to the file it shows.
- A burst of typing reaches the preview once, as the last text.
- Saving a file that the preview already shows changes nothing on the screen.
- Folders that churn during builds do not trigger a render.
- The colour theme follows the theme-zoom requirements and the incoming-change marks follow the review requirements.
- Only the changed blocks are replaced and the unchanged blocks and the open sections are kept; a setting can turn the in-place update off and reload the whole page on every change.
- When another tool, a file change on disk or an undo changes the previewed document, the changed blocks glow once so that the reader notices what changed; typing in the text editor, the preview's own edits, a change spread over too many places and a system that asks for reduced motion never make a block glow.
- A preview that cannot be updated in place loads the page again and keeps the reading place.
- A page that does not answer an update in time gets the whole page.
- A page that VS Code created again is given the current document.

### Use case diagram

```mermaid
sequenceDiagram
    actor Writer
    participant VS as VS Code
    participant Ext as Extension
    participant Wk as Render worker
    participant Pre as Preview
    Writer->>VS: edits, or the file changes outside
    VS->>Ext: change event
    Ext->>Ext: waits for the debounce
    Ext->>Wk: render the document
    Wk-->>Ext: result, or stopped if a newer edit supersedes it
    Ext->>Pre: patch in place with a glow, or a new page
    Pre-->>Writer: ready
    Note over Ext,Pre: after the timeout the full document is rendered
```

### Main paths

#### Path S1: Typing updates the preview

1. A preview shows a document
   - SwRS-MDOKFSTUDIO-WORK-010: the text changes, saved or not, and a render of it is queued after a short pause
   - Option SwRS-MDOKFSTUDIO-WORK-010 (boundary): edits made during a render wait for it
2. A new render is done
   - SwRS-MDOKFSTUDIO-WORK-015: the page receives only the new content as a patch and applies it in place
   - Option SwRS-MDOKFSTUDIO-WORK-016 (nominal): a change of the page shell loads a new page document instead
   - Option SwRS-MDOKFSTUDIO-WORK-017 (nominal): an agent edit makes the updated blocks glow once
3. The page shows the new content in place

#### Path S2: A dependency changes

1. A preview shows a document
   - SwRS-MDOKFSTUDIO-WORK-011: a file the render depends on changes, or a Studio, plantuml or frontmatter setting changes, and the page renders again or is brought up to date
   - Option SwRS-MDOKFSTUDIO-WORK-011 (refusal): events below build and tool folders are ignored
2. A new render is done

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derived by:
  - [SwRS-MDOKFSTUDIO-WORK-004](../../swrs/workspace/SwRS-MDOKFSTUDIO-WORK-004.md): A long render or comment work never blocks the text editor
  - [SwRS-MDOKFSTUDIO-WORK-008](../../swrs/workspace/SwRS-MDOKFSTUDIO-WORK-008.md): A reader refreshes the shown document from its buffer
  - [SwRS-MDOKFSTUDIO-WORK-010](../../swrs/workspace/SwRS-MDOKFSTUDIO-WORK-010.md): Typing queues a render after a short pause and writes no file
  - [SwRS-MDOKFSTUDIO-WORK-011](../../swrs/workspace/SwRS-MDOKFSTUDIO-WORK-011.md): A change to a file or setting the render depends on renders again
  - [SwRS-MDOKFSTUDIO-WORK-012](../../swrs/workspace/SwRS-MDOKFSTUDIO-WORK-012.md): The status names the render state and shows pending notices
  - [SwRS-MDOKFSTUDIO-WORK-013](../../swrs/workspace/SwRS-MDOKFSTUDIO-WORK-013.md): The status region is a polite live region of plain text
  - [SwRS-MDOKFSTUDIO-WORK-015](../../swrs/workspace/SwRS-MDOKFSTUDIO-WORK-015.md): A render of the loaded document updates the page in place
  - [SwRS-MDOKFSTUDIO-WORK-016](../../swrs/workspace/SwRS-MDOKFSTUDIO-WORK-016.md): A render that cannot patch loads a new page document
  - [SwRS-MDOKFSTUDIO-WORK-017](../../swrs/workspace/SwRS-MDOKFSTUDIO-WORK-017.md): Blocks changed by another tool glow briefly
  - [SwRS-MDOKFSTUDIO-WORK-055](../../swrs/workspace/SwRS-MDOKFSTUDIO-WORK-055.md): A preview watches the folders its render reads, never a whole tree
  - [SwRS-MDOKFSTUDIO-WORK-057](../../swrs/workspace/SwRS-MDOKFSTUDIO-WORK-057.md): Markdown OKF Studio stops a render that a newer edit supersedes
  - [SwRS-MDOKFSTUDIO-WORK-059](../../swrs/workspace/SwRS-MDOKFSTUDIO-WORK-059.md): Markdown OKF Studio shares one render between previews of a document
<!-- okf:links:end -->
