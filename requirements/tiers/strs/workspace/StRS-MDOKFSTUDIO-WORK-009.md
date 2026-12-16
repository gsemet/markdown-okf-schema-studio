---
type: StRS
id: StRS-MDOKFSTUDIO-WORK-009
uuid: d69de1f3-13c3-4ce8-ad19-125933b2f53f
title: A reader sees the line of a jump marked in the side preview, opens Studio
  at a line, and gets the raw text on request
description: When a jump moves a Markdown text editor to a line while the side
  preview follows the editor, the Studio SHALL mark that line in the side
  preview, and when the reader asks for the raw text of a Markdown file, the
  Studio SHALL open the text editor and never replace it by a Studio tab, the
  reader SHALL be able to open a Studio tab at a line from the text editor and
  by a link, Back or Next inside a Studio tab, while the reader who wants every
  Markdown file in Studio uses the editor association of VS Code.
project: markdown-okf-schema-studio
scope: workspace
req_lifecycle: proposed
status: stable
origin: native
tier: StRS
derives_from: []
scenarios:
- id: S1
  title: Open Studio at a line
- id: S2
  title: Keep the raw text one command away
- id: S3
  title: Jump while the side preview is open
- id: S4
  title: Get the association back from the old setting
user_need: As a reader, I jump to a line of a Markdown file from a search, a
  problem or a link and see that line marked in the side preview; I can always
  ask for the raw text and it stays text; the editor association I set for
  Markdown keeps working, and an older setting of the Studio for it is turned
  into that association for me.
derived_by:
- SwRS-MDOKFSTUDIO-WORK-031
- SwRS-MDOKFSTUDIO-WORK-032
- SwRS-MDOKFSTUDIO-WORK-033
- SwRS-MDOKFSTUDIO-WORK-034
- SwRS-MDOKFSTUDIO-WORK-035
- SwRS-MDOKFSTUDIO-WORK-036
- SwRS-MDOKFSTUDIO-WORK-037
- SwRS-MDOKFSTUDIO-WORK-038
- SwRS-MDOKFSTUDIO-WORK-039
- SwRS-MDOKFSTUDIO-WORK-040
- SwRS-MDOKFSTUDIO-WORK-041
- SwRS-MDOKFSTUDIO-WORK-042
- SwRS-MDOKFSTUDIO-WORK-043
- SwRS-MDOKFSTUDIO-WORK-044
- SwRS-MDOKFSTUDIO-WORK-045
- SwRS-MDOKFSTUDIO-WORK-046
- SwRS-MDOKFSTUDIO-WORK-047
- SwRS-MDOKFSTUDIO-WORK-048
- SwRS-MDOKFSTUDIO-WORK-049
default_owner_email: gaetan@xeberon.net
---

## A reader sees the line of a jump marked in the side preview, opens Studio at a line, and gets the raw text on request

### Normative behavior

When a jump moves a Markdown text editor to a line while the side preview follows the editor, the Studio SHALL mark that line in the side preview, and when the reader asks for the raw text of a Markdown file, the Studio SHALL open the text editor and never replace it by a Studio tab, the reader SHALL be able to open a Studio tab at a line from the text editor (command Open in Studio at This Line) and by a link, Back or Next inside a Studio tab, while the reader who wants every Markdown file in Studio uses the editor association of VS Code.

### Preserved stakeholder intent

As a reader, I jump to a line of a Markdown file from a search, a problem or a link and see that line marked in the side preview; I can always ask for the raw text and it stays text; the editor association I set for Markdown keeps working, and an older setting of the Studio for it is turned into that association for me.

### Rationale and constraints

- The Studio never closes or replaces a text tab to put a Studio tab in its place. Opening every Markdown file in Studio is the job of the editor association `workbench.editorAssociations` of VS Code.
- Versions 1.11.0 and 1.12.0 had a setting Open Markdown files in Studio and a watcher that replaced text tabs; this version removes both and writes the `*.md` association back, once and silently, for a reader who had the setting on.
- Studio never writes a built-in `markdown.preview.*` setting; its only settings writes are the one-time restore of the `*.md` association and the removal of the retired Studio settings.
- A Markdown file alone activates the extension (activation event `onLanguage:markdown`), so the restore runs for a reader who has no association yet; the engine, the watchers and the diagnostics stay off until the first Studio preview.
- Open in Studio at This Line and a link, Back or Next in a Studio tab hand the line to the Studio tab of the target (a Studio tab open in any group is revealed, not duplicated); no tab is ever closed. A link opened as text in a Studio tab records no history.
- With the `*.md` association set, a jump opens a Studio tab at the top of the file, and the side preview marks nothing then; the marker works when the file opens in the text editor.

### Use case diagram

```mermaid
flowchart LR
    R([Reader]) -->|Open as Text on a Studio tab| T[Text editor of the file]
    R -->|jumps to a line while the side preview is open| P[Side preview with the line marked]
    O[Old Studio setting for Markdown files] -->|restored once, silently| A[Editor association of VS Code]
```

### Main paths

#### Path S1: Open Studio at a line

The reader runs Open in Studio at This Line on a Markdown text editor, or follows a link in a Studio tab; the Studio tab opens at the line and the text tab stays.

#### Path S2: Keep the raw text one command away

1. A Markdown file shows in a Studio tab
   - SwRS-MDOKFSTUDIO-WORK-032: the reader runs Open as Text and the text editor of the same file opens in the same group, at the line shown, and stays
   - Option SwRS-MDOKFSTUDIO-WORK-032 (refusal): when the active tab is not a Studio tab, a message says so and nothing opens
2. The reader reads and edits the raw text

#### Path S3: Jump while the side preview is open

1. A search result, a problem or a link takes a text editor to a line while the side preview follows the editor
   - SwRS-MDOKFSTUDIO-WORK-037: the host tells the jump from a cursor move
   - SwRS-MDOKFSTUDIO-WORK-038: the side preview that follows the editor marks the line, switching to the file first when it is another one
   - Option SwRS-MDOKFSTUDIO-WORK-041 (refusal): a cursor move of the keyboard or the mouse marks nothing
2. The side preview places the line
   - SwRS-MDOKFSTUDIO-WORK-036: the line reaches the page once it is ready, and only once
   - SwRS-MDOKFSTUDIO-WORK-039: the page scrolls as the anchor setting says
   - SwRS-MDOKFSTUDIO-WORK-033: the page unfolds what hides the line, scrolls to it silently and draws an arrow and a band on it
   - Option SwRS-MDOKFSTUDIO-WORK-035 (boundary): in edit mode the marker covers no handle or action
3. The reader reads and edits on
   - SwRS-MDOKFSTUDIO-WORK-040: the marker stays through scrolls and goes on an edit of the document or a switch of file
   - Option SwRS-MDOKFSTUDIO-WORK-034 (nominal): the marker stays through layout changes and goes on a pointer press or a new line
   - Option SwRS-MDOKFSTUDIO-WORK-042 (nominal): a link or Back or Next followed in the side preview marks its target line the same way

#### Path S4: Get the association back from the old setting

1. The reader's user or workspace settings hold the retired setting Open Markdown files in Studio, on
   - SwRS-MDOKFSTUDIO-WORK-046: the extension writes the `*.md` association in that scope, then removes the retired settings, and shows nothing
   - Option SwRS-MDOKFSTUDIO-WORK-046 (refusal): a write that fails keeps the retired setting and tries again at the next start
2. The reader's Markdown files open in Studio through the association of VS Code

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derived by:
  - [SwRS-MDOKFSTUDIO-WORK-031](../../swrs/workspace/SwRS-MDOKFSTUDIO-WORK-031.md): Feature introductions show once and can be shown again
  - [SwRS-MDOKFSTUDIO-WORK-032](../../swrs/workspace/SwRS-MDOKFSTUDIO-WORK-032.md): Open as Text replaces a Studio tab by the text editor of the same file
  - [SwRS-MDOKFSTUDIO-WORK-033](../../swrs/workspace/SwRS-MDOKFSTUDIO-WORK-033.md): The page marks a requested line with an arrow and a band at the line's place
  - [SwRS-MDOKFSTUDIO-WORK-034](../../swrs/workspace/SwRS-MDOKFSTUDIO-WORK-034.md): The line marker stays through scrolls and layout changes and goes on a pointer press, an edit or a new line
  - [SwRS-MDOKFSTUDIO-WORK-035](../../swrs/workspace/SwRS-MDOKFSTUDIO-WORK-035.md): The line marker in edit mode covers no handle or action and opens no editor
  - [SwRS-MDOKFSTUDIO-WORK-036](../../swrs/workspace/SwRS-MDOKFSTUDIO-WORK-036.md): A requested line reaches the page once it is ready and wins over the restored reading place
  - [SwRS-MDOKFSTUDIO-WORK-037](../../swrs/workspace/SwRS-MDOKFSTUDIO-WORK-037.md): The host tells a jump from a cursor move
  - [SwRS-MDOKFSTUDIO-WORK-038](../../swrs/workspace/SwRS-MDOKFSTUDIO-WORK-038.md): The side preview that follows the editor marks the line of a jump
  - [SwRS-MDOKFSTUDIO-WORK-039](../../swrs/workspace/SwRS-MDOKFSTUDIO-WORK-039.md): The side preview's scroll on a jump follows the anchor setting
  - [SwRS-MDOKFSTUDIO-WORK-040](../../swrs/workspace/SwRS-MDOKFSTUDIO-WORK-040.md): The line marker of the side preview goes on an edit of the document or a switch of file
  - [SwRS-MDOKFSTUDIO-WORK-041](../../swrs/workspace/SwRS-MDOKFSTUDIO-WORK-041.md): A cursor move never marks the side preview
  - [SwRS-MDOKFSTUDIO-WORK-042](../../swrs/workspace/SwRS-MDOKFSTUDIO-WORK-042.md): Links and Back and Next followed in the side preview mark their target line
  - [SwRS-MDOKFSTUDIO-WORK-043](../../swrs/workspace/SwRS-MDOKFSTUDIO-WORK-043.md): The line marker marks the table row of the line
  - [SwRS-MDOKFSTUDIO-WORK-044](../../swrs/workspace/SwRS-MDOKFSTUDIO-WORK-044.md): The line marker shows the hidden tabs that hold the line and marks its exact line
  - [SwRS-MDOKFSTUDIO-WORK-045](../../swrs/workspace/SwRS-MDOKFSTUDIO-WORK-045.md): The line marker marks the front matter property row of the line
  - [SwRS-MDOKFSTUDIO-WORK-046](../../swrs/workspace/SwRS-MDOKFSTUDIO-WORK-046.md): The editor association of Markdown files is restored once from the retired Studio setting
  - [SwRS-MDOKFSTUDIO-WORK-047](../../swrs/workspace/SwRS-MDOKFSTUDIO-WORK-047.md): A link, Back or Next from a Studio tab opens the target at its line or anchor
  - [SwRS-MDOKFSTUDIO-WORK-048](../../swrs/workspace/SwRS-MDOKFSTUDIO-WORK-048.md): The history of a link followed from a Studio tab
  - [SwRS-MDOKFSTUDIO-WORK-049](../../swrs/workspace/SwRS-MDOKFSTUDIO-WORK-049.md): Open in Studio at This Line opens a Studio tab at the caret's line and keeps the text tab
<!-- okf:links:end -->
