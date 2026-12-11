---
type: SwRS
id: SwRS-MDOKFSTUDIO-TRUST-097
uuid: 152c67f0-4f68-4093-8ea2-80a79d04a159
title: A framed page talks to its parent frame only
description: When the preview page runs where no webview API exists, the page
  SHALL send its messages and its saved state to its parent frame in an envelope
  of its own channel, and SHALL take a host message from that parent frame only.
project: markdown-okf-schema-studio
scope: trust-security
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-TRUST-009
scenarios:
- id: S1
  title: Messages and state go to the parent in an envelope, and the parent's
    messages are taken
- id: S2
  title: A message from another sender is dropped
- id: S3
  title: The state element is absent or malformed
- id: S4
  title: A VS Code webview keeps its own transport
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/page/frameTransport.ts
tested_in_files:
- test/page/frameTransport.test.ts
- test/page/standaloneFrameInChromium.test.ts
default_owner_email: gaetan@xeberon.net
---

## A framed page talks to its parent frame only

### Normative behavior

When the preview page runs where no webview API exists, the page SHALL send its messages and its saved state to its parent frame in an envelope of its own channel, and SHALL take a host message from that parent frame only.

### Scenario S1 (nominal): Messages and state go to the parent in an envelope, and the parent's messages are taken

- GIVEN a page in a frame, where no VS Code webview API exists
- WHEN the page sends a message or saves its state, and the parent frame posts a host message
- THEN the parent receives `{channel: "studio-page", kind: "message" or "state", payload}` with the unchanged page-to-host message or the state, and the page receives the host message unwrapped
- AND the saved state is given back at the next load that carries it

### Scenario S2 (boundary): A message from another sender is dropped

- GIVEN a page with the frame transport
- WHEN a message comes from another frame, from an opener, from the page itself or with no sender, or the page has no parent
- THEN the page does nothing with it

### Scenario S3 (boundary): The state element is absent or malformed

- GIVEN a page with no page-state element, or one whose text is not a JSON object
- WHEN the page asks for its saved state
- THEN there is none

### Scenario S4 (boundary): A VS Code webview keeps its own transport

- GIVEN a page where `acquireVsCodeApi` exists
- WHEN the page boots
- THEN it talks through the VS Code webview API, as before

### Verification notes

- Method: test/page/frameTransport.test.ts
- Method: test/page/standaloneFrameInChromium.test.ts (the envelope reaches the parent from the sandboxed frame, a message of another frame does not reach the page, the state comes back at the next load)
- Criteria: only a message whose source is the parent frame is handled.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-TRUST-009](../../strs/trust-security/StRS-MDOKFSTUDIO-TRUST-009.md): What the page and the host exchange is checked and never applied to another version
<!-- okf:links:end -->
