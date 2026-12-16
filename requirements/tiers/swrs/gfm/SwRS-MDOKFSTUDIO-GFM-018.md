---
type: SwRS
id: SwRS-MDOKFSTUDIO-GFM-018
uuid: 51f7fde2-9a05-4bb2-86a2-9184b1fdd16a
title: The host refuses an invalid copy request and answers every one
description: When the host receives a request to copy a code block, the host
  SHALL write the clipboard only for a well-formed request that follows a click
  of the user, and answer every request it handles.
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
- SwRS-MDOKFSTUDIO-GFM-011
scenarios:
- id: S1
  title: A copy request of 1 000 000 characters is written
- id: S2
  title: An oversized or non-string request is refused
- id: S3
  title: Accepted shape of the copy request
- id: S4
  title: A copy request without a click of the user is refused
- id: S5
  title: Every handled request is answered
- id: S6
  title: A stale page or a preview with restricted reads
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/protocol/pageToHost.ts
- src/session/features/hostRequests.ts
tested_in_files:
- test/core/protocol/pageToHost.test.ts
- test/page/modules/codeCopy.test.ts
- test/session/renderReq.codeCopy.requirements.test.ts
default_owner_email: gaetan@xeberon.net
---

## The host refuses an invalid copy request and answers every one

### Normative behavior

When the host receives a request to copy a code block, the host SHALL write the clipboard only for a well-formed request that follows a click of the user, and answer every request it handles.

### Scenario S1 (boundary): A copy request of 1 000 000 characters is written

- GIVEN a `previewCopyText` request with 1 000 000 characters
- WHEN the host receives it
- THEN the text is written to the clipboard

### Scenario S2 (refusal): An oversized or non-string request is refused

- GIVEN a `previewCopyText` request with 1 000 001 characters or a numeric text
- WHEN the host receives it
- THEN the clipboard is unchanged; a text of 1 000 001 to 20 000 000 characters is answered `ok: false` with "Too large to copy."; anything else that fails the shape check is dropped without an answer, and the page shows its "did not answer" refusal after 6 s

### Scenario S3 (boundary): Accepted shape of the copy request

A `previewCopyText` message has the identity fields of every page message (see SwRS-MDOKFSTUDIO-TRUST-011) an `editId` (non-empty) a boolean `userGesture` and one field `text`:

| `text` | Outcome |
| --- | --- |
| `"code"` | accepted |
| `""` (empty string) | accepted |
| a string of 1 000 000 characters | accepted |
| a string of 1 000 001 to 20 000 000 characters | accepted, then answered ok false "Too large to copy." |
| a string of 20 000 001 characters | rejected |
| `5` (a number) | rejected |
| `undefined` (absent) | rejected |

A request is answered by `editId` (see SwRS-MDOKFSTUDIO-TRUST-016). The shape check accepts a string of up to 20 000 000 characters, so that the host can answer the size limit; a non-string is dropped: nothing is written to the clipboard.

### Scenario S4 (refusal): A copy request without a click of the user is refused

- GIVEN a well-formed `previewCopyText` message whose `userGesture` is false (the page sets it true only when it sends the request from a click event the user made, `isTrusted`)
- WHEN the host receives it
- THEN it is answered `ok: false`, "Copy needs a click on the copy button.", and the clipboard is unchanged; a message without a boolean `userGesture` is rejected by the shape check

### Scenario S5 (nominal): Every handled request is answered

- GIVEN a copy request the host handles
- WHEN the clipboard write succeeds or fails
- THEN the host sends `previewCopyTextResult` with the request's `editId` and `ok: true`, or `ok: false` with "Could not copy."

### Scenario S6 (boundary): A stale page or a preview with restricted reads

- GIVEN a `previewCopyText` message that passes the shape check
- WHEN its document version or render request is stale, or the preview has restricted reads
- THEN a stale message is still copied and answered, because the copy is gated by the document only (see SwRS-MDOKFSTUDIO-TRUST-013), and a preview with restricted reads still writes the text and edits nothing (see SwRS-MDOKFSTUDIO-TRUST-003)

### Verification notes

- Method: test/core/protocol/pageToHost.test.ts (the accepted shape of the copy request, oversized and non-string text)
- Method: test/session/renderReq.codeCopy.requirements.test.ts (host clipboard write of the posted text and its answer, gestureless request refused, stale page and restricted reads, size refusal, failing clipboard)
- Method: test/page/modules/codeCopy.test.ts (the page sets `userGesture` only from a click of the user)
- Criteria: 1 000 000 characters copied, 1 000 001 accepted by the shape check and answered "Too large to copy.", 20 000 001 and non-strings rejected; a request without a click is answered with its refusal and writes nothing; a preview with restricted reads writes the requested code and processes no edit request

### Related requirements

- SwRS-MDOKFSTUDIO-GFM-011: copies the raw code of the block from the page and confirms it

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
  - [SwRS-MDOKFSTUDIO-GFM-011](SwRS-MDOKFSTUDIO-GFM-011.md): The copy button copies the raw code and confirms it
<!-- okf:links:end -->
