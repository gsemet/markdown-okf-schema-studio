---
type: SwRS
id: SwRS-MDOKFSTUDIO-EDIT-010
uuid: 93fd5c9f-508f-479a-bcb8-c62af95684db
title: Typing is autosaved as the smallest single replacement
description: When a writer types in a block editor, Markdown OKF Studio SHALL
  autosave the last text shortly after the last keystroke, unless it equals the
  text last posted, and write it to the document as the smallest single
  replacement of the text last written.
project: markdown-okf-schema-studio
scope: editing
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-EDIT-004
- StRS-MDOKFSTUDIO-EDIT-009
depends_on:
- SwRS-MDOKFSTUDIO-EDIT-013
scenarios:
- id: S1
  title: Burst of typing
- id: S2
  title: An autosave of unchanged text sends nothing
- id: S3
  title: The host writes the smallest replacement
- id: S4
  title: Identical text and pair boundaries
- id: S5
  title: One save applied at a time, newest text kept
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/edits/sourceEdits.ts
- src/core/mapping/textDiff.ts
- src/page/features/blockEditor.ts
- src/session/features/blockEdits.ts
tested_in_files:
- test/core/edits/sourceEdits.test.ts
- test/core/mapping/textDiff.holes.test.ts
- test/core/mapping/textDiff.test.ts
- test/page/blockReq.requirements.test.ts
- test/page/runtimeBlockEditor.test.ts
- test/page/runtimeBlockEditorLineEndings.test.ts
- test/session/blockReq.requirements.test.ts
default_owner_email: gaetan@xeberon.net
---

## Typing is autosaved as the smallest single replacement

### Normative behavior

When a writer types in a block editor, Markdown OKF Studio SHALL autosave the last text shortly
after the last keystroke, unless it equals the text last posted, and write it to the document as the
smallest single replacement of the text last written.

### Scenario S1 (nominal): Burst of typing

- GIVEN an open editor
- WHEN the writer types ten characters within 100 ms and stops
- THEN exactly one previewEditSave with final false is posted 400 ms after the last key, carrying the whole text
- GIVEN a pending autosave
- WHEN the writer types before the 400 ms elapse
- THEN the timer restarts and no message is posted yet

### Scenario S2 (boundary): An autosave of unchanged text sends nothing

| Input | Outcome |
| --- | --- |
| The autosave timer fires with the text just posted | No message is posted |
| The text returned to the last posted text before the timer fired | No message is posted |

### Scenario S3 (nominal): The host writes the smallest replacement

- GIVEN a block `Hello world` written to the document and a new text `Hello brave world`
- WHEN the host plans the edit
- THEN the edit replaces the empty range after `Hello ` with `brave `, offset by the start of the block

### Scenario S4 (boundary): Identical text and pair boundaries

| Input | Outcome |
| --- | --- |
| New text equal to the last written text | There is no edit and nothing is written |
| Texts `x\r\n` and `x\n` | The range starts at offset 1, before the CR, never between the CR and the LF |
| Texts `a😀b` and `a😁b`, whose emoji share the high surrogate | The range is 1 to 3 and replaces both halves of the pair with the new emoji |

### Scenario S5 (boundary): One save applied at a time, newest text kept

| Input | Outcome |
| --- | --- |
| A save being applied and two further saves received | When the running edit resolves, only the text of the last save is applied next |
| The pending text equals the text just written | No further edit is applied |

### Verification notes

- Method: test/page/runtimeBlockEditor.test.ts (`typing is saved once after the autosave delay, carrying the last text`: burst, restart, same text; `raw Markdown block edits autosave on input without disabling the textarea`: burst); the typed-and-reverted case is asserted by test/page/runtimeBlockEditorLineEndings.test.ts, `typing a letter and deleting it in a CR LF block posts no save, on autosave or on Done`; real-input scenario scenarioParagraphBlurCommit. The delay is AUTOSAVE_DELAY_MS in src/page/pageSettings.ts.
- Method: test/core/mapping/textDiff.test.ts (`identical input yields an empty replacement`, `insertion, deletion and replacement in the middle`, `replacement reproduces the target for 200 seeded random pairs`, `a CRLF pair is never split`, `a surrogate pair is never split`: smallest replacement and pair boundaries).
- Method: test/core/edits/sourceEdits.test.ts (`a block text edit is the smallest replacement, offset by the block start`: smallest replacement, offset by the block start); real-input scenario scenarioTypingUndoGrouping (twenty characters reach the document as at most two small changes).
- Method: test/session/blockReq.requirements.test.ts (`the host applies one edit at a time and keeps only the newest text received meanwhile`: one save at a time).
- Criteria: The delay is 400 ms and the message sequence is as above; postBlockEditSave returns without posting when editedText equals lastPostedText; the replacement reproduces the new text when applied to the old text and no boundary of the replacement lies inside a pair; at most one applyEdits call is in flight per edit and pendingText holds the newest text.
- Constants and messages: the autosave delay is 400 ms after the last keystroke and the page posts previewEditSave with final false, carrying the whole text (scenario S1).

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-EDIT-004](../../strs/editing/StRS-MDOKFSTUDIO-EDIT-004.md): A writer never loses text typed in a block editor
  - [StRS-MDOKFSTUDIO-EDIT-009](../../strs/editing/StRS-MDOKFSTUDIO-EDIT-009.md): A writer's preview edits land exactly or are refused with a reason
- Depends on:
  - [SwRS-MDOKFSTUDIO-EDIT-013](SwRS-MDOKFSTUDIO-EDIT-013.md): A source edit made for the preview is one undo step and renders once
<!-- okf:links:end -->
