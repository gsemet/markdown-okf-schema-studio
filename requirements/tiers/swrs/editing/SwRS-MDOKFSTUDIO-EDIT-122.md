---
type: SwRS
id: SwRS-MDOKFSTUDIO-EDIT-122
uuid: 7062ad3e-5926-4afe-a2dd-6aa6b6671cfe
title: "A pasted URL becomes a link, an autolink or an image"
description: "When the writer pastes a single web or mail address into the block text
  box, Markdown OKF Studio SHALL replace the selection of the paste with a link when
  text is selected, an autolink when nothing is selected, or an image for an image
  address, in one undo step."
project: MDOKFSTUDIO
scope: editing
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-EDIT-016
scenarios:
- id: S1
  title: The URL over selected text makes a link
- id: S2
  title: The URL alone makes an autolink or an image
- id: S3
  title: The paste stays with the browser
- id: S4
  title: The image extension
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/page/features/blockSourceEditor.ts
- src/page/modules/pasteUrl.ts
tested_in_files:
- test/integration/pasteUrl.test.ts
- test/page/blockEditorInChromium.test.ts
- test/page/modules/pasteUrl.test.ts
- test/page/runtimePaletteActions.test.ts
default_owner_email: gaetan@xeberon.net
---

## A pasted URL becomes a link, an autolink or an image

### Normative behavior

When the writer pastes a single web or mail address into the block text box, Markdown OKF Studio SHALL replace the selection of the paste with a link when text is selected, an autolink when nothing is selected, or an image for an image address, in one undo step.

### Scenario S1 (nominal): The URL over selected text makes a link
- GIVEN a block editor with the text "see the docs" selected and a clipboard whose plain text is "https://example.com/docs" with no text/html
- WHEN the writer pastes
- THEN the default paste is prevented and the selection becomes "[see the docs](https://example.com/docs)" in one native edit with the caret after it, autosaved; one undo restores the text

### Scenario S2 (nominal): The URL alone makes an autolink or an image
- GIVEN a block editor with a collapsed caret and a clipboard whose plain text is "https://example.com/docs"
- WHEN the writer pastes
- THEN the URL wrapped in angle brackets (an autolink) is inserted at the caret
- GIVEN the same editor and a clipboard whose plain text is "https://example.com/logo.png"
- WHEN the writer pastes
- THEN "![](https://example.com/logo.png)" is inserted with the caret in the empty alt text; with text selected the selection becomes the alt text, "![text](url)"

### Scenario S3 (boundary): The paste stays with the browser
| Case | Outcome |
| --- | --- |
| Cmd+Shift+V or Ctrl+Shift+V pressed just before the paste (paste as plain text) | the raw text is pasted; the mark is cleared by the next key that is not a modifier |
| clipboard that also holds text/html | rich text paste of SwRS-MDOKFSTUDIO-EDIT-112 |
| scheme other than http, https or mailto (javascript:, data:, file:, ftp:) | native paste |
| text that is more than one address, holds a space or a line break, or is longer than 2048 characters | native paste |
| caret in a fenced code block, an inline code span or the target of a link, or a selection that holds a line break, [ or ] | native paste |
| text box of a table cell editor | native paste (it installs no paste hook) |

### Scenario S4 (boundary): The image extension
| Address | Outcome |
| --- | --- |
| http or https, path ends in .png, .jpg, .jpeg, .gif, .svg or .webp (case-insensitive, query and hash ignored) | image `![alt](url)` |
| mailto address, or any other path | link or autolink |
| destination with ( or ) | written in angle brackets, `[text](<url>)` |

### Verification notes
- Method: test/page/modules/pasteUrl.test.ts (the edit for each case of the tables, the scheme rule and the plain text mark)
- Method: test/page/runtimePaletteActions.test.ts (a URL pasted into the text box of a block editor makes a link, an autolink or an image; Cmd+Shift+V, rich text and other schemes stay untouched)
- Method: test/integration/pasteUrl.test.ts (real VS Code window: real clipboard paste, the autosave writes only the pasted spans; the scenario turns edit mode off again, CR 152, checked by test/build/integrationEditModeRestore.test.ts)
- Criteria: the text outside `[start, end)` of the text box is identical before and after the paste.
- Details: the clipboard holds a single http, https or mailto address as plain text and no text/html, and the paste is not a paste as plain text; the forms written are [selected text](url), <url> and ![alt](url); an image address is an http or https address whose path ends in .png, .jpg, .jpeg, .gif, .svg or .webp; the rest of the source stays unchanged.

### Related requirements
- SwRS-MDOKFSTUDIO-EDIT-112: rich text on the clipboard is converted by the host.
- SwRS-MDOKFSTUDIO-EDIT-111: an image on a clipboard without text is saved by the host.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-EDIT-016](../../strs/editing/StRS-MDOKFSTUDIO-EDIT-016.md): A writer pastes screenshots and rich text safely as Markdown
<!-- okf:links:end -->
