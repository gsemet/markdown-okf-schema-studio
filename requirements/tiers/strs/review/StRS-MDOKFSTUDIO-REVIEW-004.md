---
type: StRS
id: StRS-MDOKFSTUDIO-REVIEW-004
uuid: 90da3c53-c05a-4dff-a0d9-c77720c20296
title: A writer sees HTML comments and TODO notes as chips and toggles them
description: When a document holds an HTML comment or the word TODO, Markdown
  OKF Studio SHALL show it as a chip that opens into a box with the comment
  text, let the writer hide the gray comment chips while the TODO chips stay,
  turn review threads off with a setting, and toggle a TODO comment around the
  current or selected lines.
project: markdown-okf-schema-studio
scope: review
req_lifecycle: approved
status: stable
approved_by: gaetan@xeberon.net
approved_at: '2026-12-17T22:30:00+01:00'
verified:
  by: human:gaetan@xeberon.net
  at: '2026-12-17T22:30:00+01:00'
origin: native
tier: StRS
derives_from: []
scenarios:
- id: S1
  title: Open a comment chip
- id: S2
  title: Mark a line as TODO
user_need: A writer needs to see the notes left in the source without opening
  the source, to read the clean text when the notes are not needed, and to mark
  a line as a to-do and unmark it without typing the comment markers, so that
  notes stay visible and the text stays clean.
derived_by:
- SwRS-MDOKFSTUDIO-REVIEW-003
- SwRS-MDOKFSTUDIO-REVIEW-024
- SwRS-MDOKFSTUDIO-REVIEW-025
- SwRS-MDOKFSTUDIO-REVIEW-026
- SwRS-MDOKFSTUDIO-REVIEW-027
- SwRS-MDOKFSTUDIO-REVIEW-028
- SwRS-MDOKFSTUDIO-REVIEW-050
default_owner_email: gaetan@xeberon.net
tested_in_files:
- test/walks/review.test.ts
accepted_in_files:
- test/integration/commentTitleWindow.ts
- test/integration/realInput/blockKeys.ts
---

## A writer sees HTML comments and TODO notes as chips and toggles them

### Normative behavior

When a document holds an HTML comment or the word TODO, Markdown OKF Studio SHALL show it as a chip
that opens into a box with the comment text, let the writer hide the gray comment chips while the
TODO chips stay, turn review threads off with a setting, and toggle a TODO comment around the
current or selected lines.

### Preserved stakeholder intent

A writer needs to see the notes left in the source without opening the source, to read the clean
text when the notes are not needed, and to mark a line as a to-do and unmark it without typing the
comment markers, so that notes stay visible and the text stays clean.

### Rationale and constraints

- Comments used by tools such as linters stay hidden.
- What is open stays open while the writer types.
- Hiding the comments is done with the toolbar button or the setting; the setting is the master switch and removes the toolbar button, and the button choice is kept per workspace.
- With the setting off there is also no review thread highlight, popover, Orphaned comments box, Comment button or Thread action, and every comment action is refused; the toolbar button does not do that.
- The TODO action has no shortcut; Ctrl+/ toggles a plain comment.
- Each TODO toggle is one undo step.
- The setting that turns review threads off is preview.showComments: with it off nothing is shown, nothing is created, and the document and the comments file stay untouched.
- The TODO toggle of a block editor is offered in the edition palette and in the slash menu.

### Use case diagram

```mermaid
sequenceDiagram
    actor Writer
    participant Page as Preview
    participant Editor
    Page-->>Writer: gray chips for comments, green chips for threads
    Writer->>Page: click a chip
    Page-->>Writer: the comment box opens
    Writer->>Page: press the Comments button
    Page-->>Writer: gray and thread chips are hidden
    Writer->>Page: the setting turned off also turns review threads off
    Writer->>Editor: the TODO action from the palette or slash menu
    Editor-->>Writer: the line is wrapped, or unwrapped when it already is
```

### Main paths

#### Path S1: Open a comment chip

1. A document holds an HTML comment
   - SwRS-MDOKFSTUDIO-REVIEW-024: the renderer writes a gray chip labelled comment
   - Option SwRS-MDOKFSTUDIO-REVIEW-025 (nominal): the word TODO shows as a green chip
   - Option SwRS-MDOKFSTUDIO-REVIEW-024 (refusal): a tool comment gets no chip
2. A chip stands in the text
   - SwRS-MDOKFSTUDIO-REVIEW-026: the reader clicks the chip, or presses Enter or Space on it, and its comment box opens
   - Option SwRS-MDOKFSTUDIO-REVIEW-003 (nominal): in edit mode the opened block is titled with the literal tag
   - Option SwRS-MDOKFSTUDIO-REVIEW-027 (nominal): the Comments button hides the gray and thread chips
3. The comment box shows the comment text

#### Path S2: Mark a line as TODO

1. A block editor is open on a line
   - SwRS-MDOKFSTUDIO-REVIEW-028: the writer runs the TODO action from the edition palette or the slash menu and each touched line is wrapped in a TODO comment
   - Option SwRS-MDOKFSTUDIO-REVIEW-028 (nominal): lines that are all wrapped are unwrapped by the same action
   - Option SwRS-MDOKFSTUDIO-REVIEW-028 (refusal): a line that already holds a comment end is never wrapped
2. The touched lines are wrapped in a TODO comment, or unwrapped

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derived by:
  - [SwRS-MDOKFSTUDIO-REVIEW-003](../../swrs/review/SwRS-MDOKFSTUDIO-REVIEW-003.md): Edit mode titles an open comment with its literal tag
  - [SwRS-MDOKFSTUDIO-REVIEW-024](../../swrs/review/SwRS-MDOKFSTUDIO-REVIEW-024.md): HTML comments show as gray chips carried as data
  - [SwRS-MDOKFSTUDIO-REVIEW-025](../../swrs/review/SwRS-MDOKFSTUDIO-REVIEW-025.md): TODO words and TODO comments show as green chips
  - [SwRS-MDOKFSTUDIO-REVIEW-026](../../swrs/review/SwRS-MDOKFSTUDIO-REVIEW-026.md): A click or Enter on a chip toggles its comment box
  - [SwRS-MDOKFSTUDIO-REVIEW-027](../../swrs/review/SwRS-MDOKFSTUDIO-REVIEW-027.md): The Comments button and its setting hide and show every review mark
  - [SwRS-MDOKFSTUDIO-REVIEW-028](../../swrs/review/SwRS-MDOKFSTUDIO-REVIEW-028.md): The TODO action wraps or unwraps the touched lines in TODO comments
  - [SwRS-MDOKFSTUDIO-REVIEW-050](../../swrs/review/SwRS-MDOKFSTUDIO-REVIEW-050.md): With review comments off, no review comment is created or changed
<!-- okf:links:end -->
