---
type: SwRS
id: SwRS-MDOKFSTUDIO-EDIT-112
uuid: 6bbb8dbe-c6aa-49c8-9315-5eb72aebda3b
title: "Pasted rich text is converted to Markdown by the host"
description: "When the writer pastes rich text into the block text box, Markdown OKF
  Studio SHALL send the HTML to the host for conversion and replace the selection
  of the moment of the paste with the Markdown answer in one undo step."
project: markdown-okf-schema-studio
scope: editing
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-EDIT-016
depends_on:
- SwRS-MDOKFSTUDIO-TRUST-011
- SwRS-MDOKFSTUDIO-TRUST-013
- SwRS-MDOKFSTUDIO-TRUST-016
scenarios:
- id: S1
  title: Rich text becomes Markdown
- id: S2
  title: The host converts without touching a file
- id: S3
  title: The paste stays with the browser
- id: S4
  title: The conversion fails or the editor is gone
- id: S5
  title: The message shape
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/page/features/blockSourceEditor.ts
- src/page/modules/pasteHtml.ts
- src/session/features/hostRequests.ts
tested_in_files:
- test/core/protocol/pageToHost.test.ts
- test/page/paletteReq.requirements.test.ts
- test/page/runtimePaletteActions.test.ts
- test/session/paletteReq.requirements.test.ts
- test/visual/scenarioDefinitions1.ts
default_owner_email: gaetan@xeberon.net
---

## Pasted rich text is converted to Markdown by the host

### Normative behavior

When the writer pastes rich text into the block text box, Markdown OKF Studio SHALL send the HTML to the host for conversion and replace the selection of the moment of the paste with the Markdown answer in one undo step.

### Scenario S1 (nominal): Rich text becomes Markdown
- GIVEN a block editor with a selection and a clipboard that holds HTML with a heading, bold text, a link and a list
- WHEN the writer pastes
- THEN the default paste is prevented, previewPasteHtml is posted with the html and the selection of the moment of the paste is remembered
- GIVEN that request
- WHEN the host answers the Markdown conversion
- THEN the selection is replaced by the Markdown in one native edit with the caret after it, one undo restores the text and the edit is autosaved; the conversion rules are those of SwRS-MDOKFSTUDIO-EDIT-113
- The envelope, the render gate and the answer correlation (10 seconds) are those of SwRS-MDOKFSTUDIO-TRUST-011, SwRS-MDOKFSTUDIO-TRUST-013 and SwRS-MDOKFSTUDIO-TRUST-016.

### Scenario S2 (nominal): The host converts without touching a file
- GIVEN an HTML fragment with a heading
- WHEN previewPasteHtml is accepted, in any preview, whatever the trust, since it edits nothing
- THEN the answer previewPasteHtmlResult is ok true and holds the Markdown of the heading, and no file is touched
- GIVEN a conversion that throws
- WHEN the host answers
- THEN the answer is ok false with the message of the error as the reason

### Scenario S3 (boundary): The paste stays with the browser
No conversion is requested and the browser pastes the plain text.

| Case | Outcome |
| --- | --- |
| Cmd+Shift+V or Ctrl+Shift+V pressed just before the paste | plain paste; the mark is cleared by the next key that is not a modifier (Shift, Meta, Control, Alt) |
| clipboard with text only, or with no html | native paste |
| clipboard with a blank html text | native paste |
| clipboard with 1,000,001 characters of html | native paste |
| clipboard that holds an image only | not converted (the image paste is that of SwRS-MDOKFSTUDIO-EDIT-111) |
| text box of a table cell editor, whatever the clipboard holds (an image or html) | native paste; no image is sent and no conversion is requested, since only the text box of the block editor installs the image and rich text paste hooks |

### Scenario S4 (refusal): The conversion fails or the editor is gone
| Case | Outcome |
| --- | --- |
| answer with ok false or empty Markdown | the plain text of the clipboard is inserted instead, over the remembered selection, in one undo step |
| both the Markdown and the plain text empty | nothing is inserted |
| editor closed, replaced or finishing when the answer arrives | nothing is inserted |
| answer for another edit | ignored |
| remembered positions beyond the text | clamped to the length of the text before the insertion |

### Scenario S5 (boundary): The message shape
| previewPasteHtml field | Accepted | Otherwise |
| --- | --- | --- |
| html | a non-empty string of at most 1,000,000 characters | the protocol rejects the message (an empty text or one over 1,000,000 characters) |
| edit id | as for every host request | the protocol rejects the message |

### Verification notes
- Method: test/page/runtimePaletteActions.test.ts (rich text asks the host for Markdown and the answer replaces the selection; a failed or empty conversion inserts the plain text; Cmd+Shift+V, an image paste and a clipboard without HTML stay untouched)
- Method: test/page/paletteReq.requirements.test.ts (pasting into the text box of a table cell editor stays native, whatever the clipboard holds)
- Method: test/core/protocol/pageToHost.test.ts (previewPasteHtml accepts a bounded non-empty HTML string with an edit id)
- Method: visual scenarios in test/visual/scenarioDefinitions1.ts, block-editing/v15 (dark, 460 px) and v16 (light, 900 px) (rich text with a heading, bold text, a link and a list replaces the selection in one native edit, one undo restores the text, autosave)
- Method: test/session/paletteReq.requirements.test.ts (the host converts in any preview without touching a file, and a failed conversion says why)
- Method: test/page/paletteReq.requirements.test.ts (the plain text fallback, a gone editor, an answer for another edit and positions beyond the text)
- Method: test/page/paletteReq.requirements.test.ts (one native edit, caret after it and autosave; Cmd and Ctrl+Shift+V with the modifier keys, blank and absent html, the 1,000,000 character limit)
- Criteria: A blank html text is not taken over; nothing is inserted when both the Markdown and the plain text are empty; the insert hook clamps the range to the text length and applies one text edit followed by the autosave.
- Details: the message is previewPasteHtml; the page takes over a clipboard with text/html of 1 to 1,000,000 characters that is not a paste as plain text; the answer is autosaved; when the conversion fails or is empty the plain text of the clipboard is inserted instead, only if that editor is still open (scenario The conversion fails or the editor is gone).

### Related requirements
- SwRS-MDOKFSTUDIO-EDIT-113: the Markdown the host answers for each HTML element.
- SwRS-MDOKFSTUDIO-EDIT-111: an image on a clipboard without text is read and sent to the host.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-EDIT-016](../../strs/editing/StRS-MDOKFSTUDIO-EDIT-016.md): A writer pastes screenshots and rich text safely as Markdown
- Depends on:
  - [SwRS-MDOKFSTUDIO-TRUST-011](../trust/SwRS-MDOKFSTUDIO-TRUST-011.md): A page message needs a registered type and a valid envelope
  - [SwRS-MDOKFSTUDIO-TRUST-013](../trust/SwRS-MDOKFSTUDIO-TRUST-013.md): A page message reaches its handler only if the gate of its type passes
  - [SwRS-MDOKFSTUDIO-TRUST-016](../trust/SwRS-MDOKFSTUDIO-TRUST-016.md): Every page request is answered once or ends with a readable error
<!-- okf:links:end -->
