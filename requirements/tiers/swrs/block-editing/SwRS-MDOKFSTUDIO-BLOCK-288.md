---
type: SwRS
id: SwRS-MDOKFSTUDIO-BLOCK-288
uuid: d3ea9ce3-7b41-4e56-8a7a-c59b1bcb02fe
title: The session flushes the typed text of its own page and reports whether it
  finished
description: When a flush of one session is asked, the session SHALL have its
  page write the typed text of the open block, wait for the document to be
  saved, and report whether this finished within the flush bound, without acting
  on another session.
project: markdown-okf-schema-studio
scope: block-editing
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-LIFE-025
scenarios:
- id: S1
  title: The flush acts on one session and reports success
- id: S2
  title: A page that never answers makes the flush fail after the bound
- id: S3
  title: A session with no page has nothing to flush
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/session/features/editWaits.ts
tested_in_files:
- test/session/modeGate.test.ts
default_owner_email: gaetan@xeberon.net
---

## The session flushes the typed text of its own page and reports whether it finished

### Normative behavior

When a flush of one session is asked, the session SHALL have its page write the typed text of the open block, wait for the document to be saved, and report whether this finished within the flush bound, without acting on another session.

### Scenario S1 (nominal): The flush acts on one session and reports success

- GIVEN two sessions with a page each
- WHEN the flush of the first is asked
- THEN only the first page is asked to write its typed text (previewSaveCommand), and when its save request has been handled with no edit still pending the flush resolves true

### Scenario S2 (failure): A page that never answers makes the flush fail after the bound

- GIVEN a session whose page does not answer the save command
- WHEN the flush bound (1500 ms) passes
- THEN the flush resolves false, the session holds no waiter for the answer any more, and the session still applies an edit that arrives afterwards

### Scenario S3 (boundary): A session with no page has nothing to flush

- GIVEN a session whose page is not ready, or whose message cannot be posted
- WHEN the flush is asked
- THEN it resolves true and posts nothing that stays pending

### Verification notes

- Method: automated tests over the real PreviewManager with a mocked clock (`test/session/modeGate.test.ts`).
- Criteria: the resolved value and the messages posted per scenario; no waiter remains after a timeout.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-LIFE-025](../../strs/lifecycle-sync/StRS-MDOKFSTUDIO-LIFE-025.md): Embed the Studio in a web application
<!-- okf:links:end -->
