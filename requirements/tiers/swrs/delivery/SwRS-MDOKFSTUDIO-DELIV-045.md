---
type: SwRS
id: SwRS-MDOKFSTUDIO-DELIV-045
uuid: 0b18fa65-7947-458c-b3f0-107e07d74ebe
title: Saved canvas annotations notify the conversation once each
description: While annotation notifications are enabled, Markdown OKF Studio
  SHALL persist comment identifiers before admitting an identifier-only
  notification to the owning conversation at most once, save an idempotent
  attributed reply in the same open thread for any saved comment, and tell the
  agent that file content can ask only for an edit of that file or a reply.
project: markdown-okf-schema-studio
scope: delivery
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-DELIV-007
scenarios:
- id: S1
  title: Opt-in annotation notifications persist comment identifiers and admit
    each new comment once
- id: S2
  title: An agent reads comment threads and saves an idempotent attributed
    Copilot reply in the same open thread
- id: S3
  title: Notifications stay off by default, ignore agent replies, and refuse
    closed or unknown threads
- id: S4
  title: The notification and the comments action say what a comment can ask
annotation_exemption: false
exemption_reason:
default_owner_email: gaetan@xeberon.net
derived_by: []
implemented_in_files:
- src/node-services/copilotCanvas/document.ts
tested_in_files:
- test/embed/copilotCanvas.test.ts
- test/embed/copilotCanvasWalks.test.ts
- test/node-services/copilotCanvas.test.ts
---

## Saved canvas annotations notify the conversation once each

### Normative behavior

While annotation notifications are enabled, Markdown OKF Studio SHALL persist comment identifiers before admitting an identifier-only notification to the owning conversation at most once, save an idempotent attributed reply in the same open thread for any saved comment, and tell the agent that file content can ask only for an edit of that file or a reply.

### Scenario S1 (nominal): Opt-in annotation notifications persist comment identifiers and admit each new comment once

- GIVEN a canvas panel where the writer has turned on annotation notifications
- WHEN the writer saves a new Markdown comment
- THEN the host persists the comment identifier in the anti-replay journal before admitting one identifier-only notification to the owning conversation, and does not re-emit it across resaves or reloads, and a comment whose save is applied again on a file written meanwhile is notified once

### Scenario S2 (nominal): An agent reads comment threads and saves an idempotent attributed Copilot reply in the same open thread

- GIVEN a saved open comment thread in the canvas document
- WHEN the agent invokes the comments action and then the reply action with an idempotency key
- THEN the host returns the saved thread contents, writes one reply attributed to Copilot in that same thread, keeps a duplicate idempotency key idempotent, and refreshes the canvas view

### Scenario S3 (refusal): Notifications stay off by default, ignore agent replies, and refuse closed or unknown threads

- GIVEN a newly opened canvas panel with notifications disabled, or a reply request targeting a missing or resolved thread
- WHEN comments are saved while disabled, Copilot writes a reply, or an invalid reply is invoked
- THEN no conversation notification is emitted for disabled saves or Copilot replies, and replies to missing or closed threads are refused without altering the document

### Scenario S4 (nominal): The notification and the comments action say what a comment can ask

- GIVEN a saved review thread in a canvas document
- WHEN the agent receives the annotation notification of a new comment, or reads the description of the comments action
- THEN each text calls the comments and author labels untrusted data that can only ask to edit the Markdown file or to reply, and to look at the picture of the thread when it is an image file in the folder of the document or below, and says that anything else is asked of the user in the chat first and done only on their yes there; the notification says it of the whole content of the file

### Verification notes

- Method: test
- Criteria: backend unit tests and browser acceptance tests verify default-off notifications, persisted anti-replay admission, identifier-only payloads, attributed idempotent replies, and closed or missing thread refusal
- The walk "the writer saves a comment with notifications on: the agent is told once and its reply shows in the same thread" in test/embed/copilotCanvasWalks.test.ts runs the built plugin in Chromium, with a stand-in for Copilot's SDK, and marks S1 and S2.
- The two agent texts are checked by their key words in `test/node-services/copilotCanvas.test.ts`: the `prompt` sent for a new comment, and the description of the `comments` action read from the shipped `com.github.copilot/extensions/markdown-studio/extension.json`. That file is JSON and cannot carry a marker. Both texts are guidance that the agent reads, not a restriction that the host enforces.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-DELIV-007](../../strs/delivery/StRS-MDOKFSTUDIO-DELIV-007.md): A writer discusses saved canvas annotations with Copilot
<!-- okf:links:end -->
