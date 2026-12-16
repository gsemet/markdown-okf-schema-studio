---
type: SwRS
id: SwRS-MDOKFSTUDIO-TRUST-025
uuid: 3305a0cb-5e7a-4b3c-879d-d709504f4e4d
title: The page drops window messages from a foreign sender
description: When the page receives a window message event, the page SHALL hand
  its value to the host message filter only if the event comes from the frame
  that hosts the page, a same-origin sender or the page itself, and drop any
  other.
project: markdown-okf-schema-studio
scope: trust
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-TRUST-004
depends_on: []
relates_to:
- SwRS-MDOKFSTUDIO-TRUST-012
scenarios:
- id: S1
  title: A message from another window or frame
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/page/hostTransport.ts
tested_in_files:
- test/page/hostMessages.test.ts
default_owner_email: gaetan@xeberon.net
---

## The page drops window messages from a foreign sender

### Normative behavior

When the page receives a window message event, the page SHALL hand its value to the host message filter only if the event comes from the frame that hosts the page, a same-origin sender or the page itself, and drop any other.

### Scenario S1 (refusal): A message from another window or frame

- GIVEN a page in a webview whose parent frame hosts it, a message event sent by the parent frame, one sent by another frame of the webview host with the page's origin, one sent by another window, one sent by a window with a foreign origin, and one sent by the opener
- WHEN each event arrives
- THEN only the ones from the parent frame and from the same-origin host frame (and one dispatched in the page without a sender) reach the host message filter; the others are dropped

### Verification notes

- Method: test/page/hostMessages.test.ts (a window message event reaches the listener only from the parent frame, a same-origin host frame, the page itself or an event without a sender).
- Criteria: A message posted by any other window or frame is dropped before the host message filter. The opener of the page is not an accepted sender. A message dispatched inside the page without a sender is accepted.

### Related requirements

- SwRS-MDOKFSTUDIO-TRUST-012: the page accepts only registered host messages for its render

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-TRUST-004](../../strs/trust/StRS-MDOKFSTUDIO-TRUST-004.md): A writer sees only checked, current page and host messages applied
- Relates to:
  - [SwRS-MDOKFSTUDIO-TRUST-012](SwRS-MDOKFSTUDIO-TRUST-012.md): The page accepts only registered host messages for its render
<!-- okf:links:end -->
