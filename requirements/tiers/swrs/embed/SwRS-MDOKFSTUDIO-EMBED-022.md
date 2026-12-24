---
type: SwRS
id: SwRS-MDOKFSTUDIO-EMBED-022
uuid: 4595bc90-3bfe-4334-9e99-a290daf7f604
title: "The page and host exchange notices and pickers as checked messages"
description: "When a host offers a notice, a confirmation, a file picker, a key hand-back
  or an image failure to the page, the page and the host SHALL exchange them as messages
  that each have a validator and a gate classification."
project: markdown-okf-schema-studio
scope: embed
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-EMBED-001
scenarios:
- id: S1
  title: A well-formed notice, confirmation or picker listing of the host is
    accepted
- id: S2
  title: A malformed notice, confirmation or picker listing is refused
- id: S3
  title: The answers, key reports and image reports of the page are accepted
- id: S4
  title: A malformed answer, key report or image report is refused
- id: S5
  title: The page shows the notices, confirmations and pickers of the host and
    answers them
- id: S6
  title: A key nothing consumed is reported to the host, and only by a page that
    is embedded
- id: S7
  title: An image or media that failed to load is reported once, and a new
    address replaces it
- id: S8
  title: The web host turns its notices, confirmations and pickers into messages
    and settles on the answers
- id: S9
  title: Undo and redo keys act on the search field of a picker
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/preview/styles/hostDialogStyles.ts
- src/core/protocol/hostToPage.ts
- src/core/protocol/pageToHost.ts
- src/core/protocol/pageToHostMessages.ts
- src/host-web/webUi.ts
- src/page/features/hostDialogs.ts
- src/page/features/hostHandBack.ts
tested_in_files:
- test/core/protocol/studioMessages.test.ts
- test/host-web/webUi.test.ts
- test/page/hostDialogs.test.ts
- test/page/hostHandBack.test.ts
- test/page/ownScrollInChromium.test.ts
- test/session/modeGate.test.ts
default_owner_email: gaetan@xeberon.net
---

## The page and host exchange notices and pickers as checked messages

### Normative behavior

When a host offers a notice, a confirmation, a file picker, a key hand-back or an image failure to
the page, the page and the host SHALL exchange them as messages that each have a validator and a
gate classification.

### Scenario S1 (nominal): A well-formed notice, confirmation or picker listing of the host is accepted

- GIVEN a page that shows the render of document D, revision 7, request 11
- WHEN the host posts previewNotice (an id, a severity and a message, with up to eight action labels), previewConfirm (an id, a message and a confirm label) or previewPickerListing (a picker id, a folder and its entries) for that document
- THEN the page filter accepts the message

### Scenario S2 (refusal): A malformed notice, confirmation or picker listing is refused

| Input | Outcome |
| --- | --- |
| a notice with an empty or over-long id, an unknown severity, a message over 4000 characters, or an action list that is no list, has an empty label, a label over 100 characters or more than eight labels | refused, nothing is shown |
| a confirmation with no id, no message or an empty confirm label | refused |
| a picker listing with an empty id, a folder that is no string, entries that are no list or hold an entry of another kind, more than 5000 entries, or a flag, query or error of the wrong type | refused |

### Scenario S3 (nominal): The answers, key reports and image reports of the page are accepted

- GIVEN a host session that shows a render
- WHEN the page posts previewNoticeAnswer, previewConfirmAnswer, previewPickerBrowse, previewPickerChoice, previewKeyDown or previewAssetFailed with a well-formed body
- THEN the message passes its validator; each is classified in the gate table, and the VS Code host, which registers no handler for them, ignores them

### Scenario S4 (refusal): A malformed answer, key report or image report is refused

| Input | Outcome |
| --- | --- |
| an answer to a notice, a confirmation or a picker without the id the host gave, with an empty id, or with a choice of the wrong type | refused by the validator, never routed |
| a picker choice whose path is empty or over 4096 characters, a browse with no folder | refused |
| a key report with an empty key, a key or code over 50 characters, or a modifier flag that is not a boolean | refused |
| an image report with an empty or over-long address | refused |

### Scenario S5 (nominal): The page shows the notices, confirmations and pickers of the host and answers them

- GIVEN an embedded page that shows a render
- WHEN the host posts a notice with actions, a confirmation or a picker listing for that render
- THEN the page shows it, a click on an action, a confirm or cancel button or a picked entry posts the matching answer with the id the host gave and the identity of its render; when a confirmation or a picker closes, the focus goes back where it was and the page does not scroll to it

### Scenario S6 (nominal): A key nothing consumed is reported to the host, and only by a page that is embedded

- GIVEN an embedded page and a key that no control of the page used
- WHEN the reader presses it
- THEN the page posts previewKeyDown with the key, the code and the modifiers; a consumed key, a modifier alone, a composition key and a key typed in a text box (except the save key) are not posted, and the page of VS Code posts none

### Scenario S7 (nominal): An image or media that failed to load is reported once, and a new address replaces it

- GIVEN an embedded page that shows an image or a media element
- WHEN its address fails to load, then the host answers with a new address
- THEN the page posts previewAssetFailed once per address, and the elements that failed, and only they, take the new address

### Scenario S8 (nominal): The web host turns its notices, confirmations and pickers into messages and settles on the answers

- GIVEN the UI port of the web host with a page that shows a render
- WHEN the host shows a notice with actions, asks a question or opens a picker
- THEN it posts previewNotice, previewConfirm or previewPickerListing with a fresh id, resolves with the action, the choice or the file of the answer that carries that id, lists only below the project root, and resolves with nothing when the page is gone or the host is disposed

### Scenario S9 (nominal): Undo and redo keys act on the search field of a picker

- GIVEN a picker with a search field holding typed text
- WHEN the reader presses Cmd+Z (macOS) or Ctrl+Z, or Cmd+Shift+Z, Ctrl+Shift+Z or Ctrl+Y
- THEN the page cancels the key, stops it at the field and applies one native undo or redo to the field text; no search is sent and the document is not undone; the shared rule is SwRS-MDOKFSTUDIO-FM-028 scenario S10

### Verification notes

- Method: automated tests of both validator tables (`test/core/protocol/studioMessages.test.ts`), of the page's handlers (`test/page/`) and of the web host's UI (`test/host-web/webUi.test.ts`).
- Criteria: every message of each direction has a validator; the bounds above hold at the limit and over it.
- Method: test/page/hostDialogs.test.ts (CR 618: undo and redo keys in the picker search field run one native command and stay in the field).
- Method: test/page/hostDialogs.test.ts (an answer and Escape give the focus back with `preventScroll`) and test/page/ownScrollInChromium.test.ts, in Chromium (a confirmation closed with Cancel, and with Escape, gives the focus back to a block out of the window and the page does not move; both fail with the sources before the change).
- The VS Code host ignores the answers of the page for which it has no handler.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-EMBED-001](../../strs/embed/StRS-MDOKFSTUDIO-EMBED-001.md): A web application embeds the Studio and owns its text, mode and theme
<!-- okf:links:end -->
