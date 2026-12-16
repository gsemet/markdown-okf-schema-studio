---
type: SwRS
id: SwRS-MDOKFSTUDIO-GFM-011
uuid: 77c7ef91-774e-43c6-95d4-c03409e937bb
title: The copy button copies the raw code and confirms it
description: When a reader clicks the copy button of a code block, Markdown OKF
  Studio SHALL put only the code of the block on the clipboard and confirm the
  copy with the button label once the host confirms it, or show the reason the
  host gives for a refusal.
project: markdown-okf-schema-studio
scope: gfm
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-GFM-002
depends_on:
- SwRS-MDOKFSTUDIO-TRUST-003
- SwRS-MDOKFSTUDIO-TRUST-011
- SwRS-MDOKFSTUDIO-TRUST-013
relates_to:
- SwRS-MDOKFSTUDIO-GFM-018
scenarios:
- id: S1
  title: The clipboard holds the code lines only
- id: S2
  title: A diff block keeps its markers
- id: S3
  title: The button confirms with Copied for 1.5 seconds
- id: S4
  title: The button never claims a copy that did not happen
- id: S5
  title: A second click restarts the confirmation
- id: S6
  title: An open block editor keeps the focus
- id: S7
  title: Edit mode opens and commits no editor
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/protocol/pageToHost.ts
- src/page/modules/codeCopy.ts
- src/session/features/hostRequests.ts
tested_in_files:
- test/page/modules/codeCopy.test.ts
default_owner_email: gaetan@xeberon.net
supersedes: []
---

## The copy button copies the raw code and confirms it

### Normative behavior

When a reader clicks the copy button of a code block, Markdown OKF Studio SHALL put only the code of the block on the clipboard and confirm the copy with the button label once the host confirms it, or show the reason the host gives for a refusal.

### Scenario S1 (nominal): The clipboard holds the code lines only

- GIVEN a numbered, emphasized block with a file name
- WHEN the reader clicks Copy code
- THEN the clipboard holds the code lines only, joined by newlines with a trailing newline (the page sends the text in a `previewCopyText` request, which the host writes to the clipboard)

### Scenario S2 (boundary): A diff block keeps its markers

- GIVEN a diff block
- WHEN the reader clicks Copy code
- THEN the clipboard holds the lines with their `+` and `-` markers and nothing else

### Scenario S3 (nominal): The button confirms with Copied for 1.5 seconds

- GIVEN the reader has clicked Copy code
- WHEN 1.5 s pass
- THEN the button was labelled Copied with a check mark from the host's confirmation and returns to Copy code without the check mark

### Scenario S4 (refusal): The button never claims a copy that did not happen

- GIVEN the host answers a copy request with a refusal and a reason (for example "Too large to copy.")
- WHEN the answer arrives
- THEN the button shows a cross and the reason as its label and title for 3 s instead of Copied, then returns to Copy code; before any answer, and for an answer to an older click, it keeps the label Copy code

### Scenario S5 (boundary): A second click restarts the confirmation

- GIVEN the reader clicks the button twice within 1.5 s
- WHEN the host confirms the second click
- THEN the Copied state lasts 1.5 s from that confirmation

### Scenario S6 (nominal): An open block editor keeps the focus

- GIVEN a block editor is open elsewhere
- WHEN the reader presses the copy button
- THEN the editor keeps the focus

### Scenario S7 (refusal): Edit mode opens and commits no editor

- GIVEN edit mode is on
- WHEN the reader clicks the copy button of a block
- THEN the code is copied and no editor opens or commits, and the click does not reach the block's own click handling

### Verification notes

- Method: test/page/modules/codeCopy.test.ts (posted text, diff markers, Copied label and icon after the host answer, refusal reason, answer of an older click ignored, fake timers, second click ("a second click within 1.5 s restarts the Copied confirmation from its own answer"), mousedown default-prevented and click not propagated, focus kept, edit mode opens no editor)
- Criteria: clipboard text equals the source code plus one trailing newline; label and icon change when the host answers (ok: Copied; refused: its reason) and reset 1500 ms (3000 ms for a refusal) later; nothing changes before the answer; mousedown is default-prevented; click does not propagate. The host side of the request is SwRS-MDOKFSTUDIO-GFM-018.

### Related requirements

- SwRS-MDOKFSTUDIO-GFM-010: shows the copy button on a hovered code block
- SwRS-MDOKFSTUDIO-GFM-018: the host refuses an invalid copy request and answers every one

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-GFM-002](../../strs/gfm/StRS-MDOKFSTUDIO-GFM-002.md): A reader copies the exact code of a block
- Depends on:
  - [SwRS-MDOKFSTUDIO-TRUST-003](../trust/SwRS-MDOKFSTUDIO-TRUST-003.md): The host handles the page messages of every preview, whatever the trust
  - [SwRS-MDOKFSTUDIO-TRUST-011](../trust/SwRS-MDOKFSTUDIO-TRUST-011.md): Every page message has a registered type and a valid envelope before any handler runs
  - [SwRS-MDOKFSTUDIO-TRUST-013](../trust/SwRS-MDOKFSTUDIO-TRUST-013.md): A page message is matched to the shown render or document by the gate of its type
- Relates to:
  - [SwRS-MDOKFSTUDIO-GFM-018](SwRS-MDOKFSTUDIO-GFM-018.md): The host refuses an invalid copy request and answers every one
<!-- okf:links:end -->
