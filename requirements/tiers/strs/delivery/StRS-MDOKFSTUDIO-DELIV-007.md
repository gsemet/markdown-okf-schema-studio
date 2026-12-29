---
type: StRS
id: StRS-MDOKFSTUDIO-DELIV-007
uuid: 59ba61de-43b5-41de-8529-6e852fbab54e
title: A writer discusses saved canvas annotations with Copilot
description: While annotation notifications are enabled in the Copilot canvas,
  Markdown OKF Studio SHALL notify the owning conversation of each newly saved
  comment at most once and save an attributed agent reply in the same open
  thread.
project: markdown-okf-schema-studio
scope: delivery
req_lifecycle: proposed
status: stable
origin: native
tier: StRS
derives_from: []
scenarios:
- id: S1
  title: Notify Copilot on a saved annotation and receive an attributed reply
- id: S2
  title: Suppress notifications by default and prevent replay loops
user_need: A writer needs to annotate a document in the Studio canvas and summon
  Copilot on specific passages, so that review discussions stay saved in
  Markdown without notification loops or unintended actions.
default_owner_email: gaetan@xeberon.net
derived_by:
- SwRS-MDOKFSTUDIO-DELIV-045
tested_in_files:
- test/embed/copilotCanvasWalks.test.ts
accepted_in_files:
- test/embed/copilotCanvasWalks.test.ts
---

## A writer discusses saved canvas annotations with Copilot

### Normative behavior

While annotation notifications are enabled in the Copilot canvas, Markdown OKF Studio SHALL notify the owning conversation of each newly saved comment at most once and save an attributed agent reply in the same open thread.

### Preserved stakeholder intent

A writer needs to annotate a document in the Studio canvas and summon Copilot on specific passages, so that review discussions stay saved in Markdown without notification loops or unintended actions.

### Rationale and constraints

- Conversation notifications are off by default so routine editing and private annotations never interrupt the Copilot conversation unexpectedly.
- Notifications carry only document path and comment identifiers rather than untrusted comment text, prompting the agent to inspect threads explicitly through the canvas comments action.
- Comment identifiers are persisted before emitting a notification so reloads, resaves and restarts admit each comment at most once and never loop on Copilot's own replies.
- Agent replies are stored as native Markdown comments in the same open thread, signed as Copilot, and deduplicated by idempotency key so retries never duplicate messages.

### Use case diagram

```mermaid
sequenceDiagram
    participant W as Writer
    participant S as Studio frame
    participant H as Canvas host
    participant A as Copilot conversation
    W->>H: Turn on Notify Copilot on annotations
    W->>S: Save new annotation comment
    S->>H: Persist Markdown file with comment
    H->>H: Record comment ID before admission
    H-->>A: Emit identifier-only notification (once)
    A->>H: Invoke comments action
    H-->>A: Return saved threads and bodies
    A->>H: Invoke reply action (idempotencyKey)
    H->>H: Append attributed Copilot reply to thread
    H-->>S: Refresh thread in Studio preview
```

### Main paths

#### Path S1: Notify Copilot on a saved annotation and receive an attributed reply

1. The writer enables annotation notifications and saves a new comment
   - SwRS-MDOKFSTUDIO-DELIV-045: the host persists the comment identifier and admits one identifier-only notification to the owning conversation
2. The agent inspects saved threads and replies in the same thread
   - SwRS-MDOKFSTUDIO-DELIV-045: the comments action returns the saved thread and the reply action saves an idempotent reply attributed to Copilot in that open thread

#### Path S2: Suppress notifications by default and prevent replay loops

1. The writer saves comments while notifications remain off, or reloads after a notification
   - SwRS-MDOKFSTUDIO-DELIV-045: no notification is emitted while disabled, already-recorded comments are not re-emitted, and Copilot-authored replies never trigger new notifications
2. An agent attempts to reply to a missing or closed thread
   - SwRS-MDOKFSTUDIO-DELIV-045: the reply action refuses the request without modifying the document

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derived by:
  - [SwRS-MDOKFSTUDIO-DELIV-045](../../swrs/delivery/SwRS-MDOKFSTUDIO-DELIV-045.md): Saved canvas annotations notify the conversation once each
<!-- okf:links:end -->
