---
type: SwRS
id: SwRS-MDOKFSTUDIO-EDIT-143
uuid: 238ba616-786b-4193-aaa1-363fa75961d2
title: A double-click edits the text of a diagram kept in a .mmd file
description: When a reader of a preview that shows comments double-clicks a box
  or a labelled arrow of a Mermaid diagram kept in a .mmd file that the
  previewed document names, Markdown OKF Studio SHALL open a field holding its
  label and write the saved text in that file, changing the label alone, or
  refuse with a reason and change nothing.
project: markdown-okf-schema-studio
scope: editing
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-EDIT-009
depends_on:
- SwRS-MDOKFSTUDIO-EDIT-142
- SwRS-MDOKFSTUDIO-DIAG-036
- SwRS-MDOKFSTUDIO-REVIEW-091
annotation_exemption: false
exemption_reason:
scenarios:
- id: S1
  title: A double-click opens the field on the label
- id: S2
  title: A save writes the label alone in the file and saves it
- id: S3
  title: The threads of the element follow
- id: S4
  title: A text that is not written
- id: S5
  title: A file the preview does not read is never written
- id: S6
  title: Where no field opens
- id: S7
  title: After a save, until the page draws the new text
- id: S8
  title: A click keeps what it does
derived_by: []
implemented_in_files:
- src/core/comments/diagramTextEdit.ts
- src/page/modules/diagramTextEdit.ts
- src/page/runtime.ts
- src/session/features/diagramTextEdits.ts
- src/session/features/rendering.ts
tested_in_files:
- test/core/comments/diagramTextEdit.test.ts
- test/embed/copilotCanvas.test.ts
- test/integration/realInput/diagramTextEdit.ts
- test/page/diagramFileTextEditInChromium.test.ts
- test/page/diagramTextEditInChromium.test.ts
- test/session/diagramFileTextEdit.test.ts
default_owner_email: gaetan@xeberon.net
---

## A double-click edits the text of a diagram kept in a .mmd file

### Normative behavior

When a reader of a preview that shows comments double-clicks a box or a labelled arrow of a Mermaid diagram kept in a .mmd file that the previewed document names, Markdown OKF Studio SHALL open a field holding its label and write the saved text in that file, changing the label alone, or refuse with a reason and change nothing.

### Scenario S1 (nominal): A double-click opens the field on the label

- GIVEN a `.mmd` file that holds a diagram of one of the types of SwRS-MDOKFSTUDIO-EDIT-142 S1, named by the previewed document in a `{mermaid}` directive with a path, in an image link alone in its paragraph, or as the picture of a `{figure}` or an `{image}`, drawn in reading mode in VS Code with comments shown
- WHEN the reader double-clicks a box, or an arrow that has a label
- THEN the field of SwRS-MDOKFSTUDIO-EDIT-142 S1 opens over the label, with its keys, its place over the element and what it takes away (S1, S2 of that requirement)
- AND the file does not open, and the pick or the popover that the first click opened is replaced by the field
- AND **Edit** of a picked element opens that field too (SwRS-MDOKFSTUDIO-EDIT-142 S10), and the file does not open

### Scenario S2 (nominal): A save writes the label alone in the file and saves it

- GIVEN such a file, with LF or CRLF lines, with or without a byte order mark, with frontmatter, `%%{init}%%` directives and `%%` comments
- WHEN a changed text is saved
- THEN the edit changes the label alone in the file, as SwRS-MDOKFSTUDIO-EDIT-142 S5 and S6 write it, and keeps the rest of its text, its line endings and its byte order mark
- AND the file is saved at once, and the edit is its own undo step in the file
- AND the save applies the editor's save settings, such as trimming trailing spaces, adding a final newline or formatting on save, which can change other bytes of the file
- AND the preview draws the new text, in each place that shows the file
- AND an unchanged text writes nothing

### Scenario S3 (nominal): The threads of the element follow

- GIVEN threads of the previewed document on the edited element of the file, whatever path of the document names the file
- WHEN the text is saved
- THEN after the file is saved, one edit of the document, its own undo step, changes the stored target of each of them, and the document is not saved
- AND when that edit cannot be applied, or a Markdown edit of a block opened or the document changed while the file was saved, the file keeps the new text and a message says "The text of `<file>` was changed, but the comments of `<document>` could not be updated: `<reason>`"

### Scenario S4 (refusal): A text that is not written

| State at the save | Message shown beside the field, which keeps the typed text |
| --- | --- |
| the text is empty or only spaces | "The text cannot be empty." |
| the file has unsaved changes | "Save or revert the changes of `<file>` before editing its text here." |
| the document or the file changed since the page drew it, the file is gone or cannot be read, or the element is no longer at its positions | "The preview is out of date. Try again once it has refreshed." |
| a Markdown edit of a block is open | "Save or cancel the open Markdown edit before editing a diagram text." |
| the diagram with the new text would not have the same elements or would not draw the typed text | "This text cannot be written without changing the diagram. Nothing was changed." |
| VS Code did not apply the edit | "VS Code could not apply the diagram edit.", or the reason of a read-only file |

In each case nothing is written in either file. When the edit is applied and VS Code then cannot save the file, the message is "VS Code could not save `<file>`: the new text is in its unsaved changes.", and the document is not changed.

### Scenario S5 (refusal): A file the preview does not read is never written

| The path the document names | Outcome of a save |
| --- | --- |
| outside the document folder and the workspace folder, with restricted reads on or off | out of date, nothing written |
| refused by the restricted reads, such as a folder whose name starts with a dot | out of date, nothing written |
| a file larger than the size limit of an included file | out of date, nothing written |
| a file that is not a `.mmd` file | out of date, nothing written |
| any, on a host that saves no file | out of date, nothing written |

The page sends the lines of the block, the target and the text, never a path: the host takes the path from the document.

### Scenario S6 (boundary): Where no field opens

| Case | On a double-click |
| --- | --- |
| comments hidden or turned off (`preview.showComments`), or a comment box open | no field; a click opens the file (SwRS-MDOKFSTUDIO-DIAG-036) |
| the Studio embedded in a web application, and the Copilot canvas | no field |
| a file named by included content, the old side of a comparison card, a `.puml` file or a file of another kind | no field |
| a Ctrl, Cmd or Shift double-click, or one whose first click moved the pointer as a drag does | no field; a click opens the file |
| edit mode, a Studio that cannot write, and every other case of SwRS-MDOKFSTUDIO-EDIT-142 S4 | no field |

Where no field opens, the tooltip of a picked element has no **Edit** and no hint.

### Scenario S7 (boundary): After a save, until the page draws the new text

- GIVEN a text just saved in a file
- WHEN the reader double-clicks a diagram of that file that still shows the old text, or a diagram of another `.mmd` file whose text is identical to that old text
- THEN no field opens
- AND once the page draws the new text of the written file, a field opens again: on that file it holds the new text, on the other file its own text

### Scenario S8 (boundary): A click keeps what it does

- GIVEN a diagram of a file on which the field can open
- WHEN the reader clicks, once
- THEN a click beside every element opens the file, a Ctrl or Cmd click opens the file, and a click on an element picks it or opens its thread, as SwRS-MDOKFSTUDIO-DIAG-036 S3 says

### Verification notes

- Method: test. `test/page/diagramFileTextEditInChromium.test.ts` (S1, S6, S7, S8), `test/core/comments/diagramTextEdit.test.ts` (S2, S3), `test/session/diagramFileTextEdit.test.ts` (S2 to S5), `test/page/diagramTextEditInChromium.test.ts` and `test/embed/copilotCanvas.test.ts` (S6, the web Studio and the Copilot canvas) and `test/integration/realInput/diagramTextEdit.ts` (S1, S2, in VS Code).
- Criteria: With no save setting of the editor that rewrites a file, a saved file differs from the file before in the label alone, byte for byte; each row of S4 and S5 gives the outcome written and leaves both files byte for byte; no case of S6 opens a field.
- Detail: A comment never writes the diagram file (SwRS-MDOKFSTUDIO-REVIEW-091). The threads of other documents that show the same file are not updated. The reader takes an edit back by undoing in the `.mmd` file. There is no keyboard way to open the field.

### Related requirements

- SwRS-MDOKFSTUDIO-EDIT-142: the edit of a diagram written in the document.
- SwRS-MDOKFSTUDIO-DIAG-036: the click on a diagram read from a file.
- SwRS-MDOKFSTUDIO-EDIT-009: one edit at a time.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-EDIT-009](../../strs/editing/StRS-MDOKFSTUDIO-EDIT-009.md): A writer's preview edits land exactly or are refused with a reason
- Depends on:
  - [SwRS-MDOKFSTUDIO-EDIT-142](SwRS-MDOKFSTUDIO-EDIT-142.md): A double-click edits the text of a Mermaid box or arrow
  - [SwRS-MDOKFSTUDIO-DIAG-036](../diagrams/SwRS-MDOKFSTUDIO-DIAG-036.md): A click on a diagram read from a file opens the file
  - [SwRS-MDOKFSTUDIO-REVIEW-091](../review/SwRS-MDOKFSTUDIO-REVIEW-091.md): A reader picks an element of a diagram and comments it
<!-- okf:links:end -->
