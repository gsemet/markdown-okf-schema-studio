---
type: SwRS
id: SwRS-MDOKFSTUDIO-DELIV-043
uuid: 6bdc9df2-a774-442c-8666-0a57d4e9bb77
title: The Copilot canvas opens a workspace Markdown file directly
description: When an agent opens a workspace Markdown path in the Copilot
  canvas, Markdown OKF Studio SHALL serve the real Studio over an isolated
  loopback frame following the host theme, resolve bounded workspace resources
  and editing immediately, refuse unsafe paths, and report startup failures.
project: markdown-okf-schema-studio
scope: delivery
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-DELIV-005
scenarios:
- id: S1
  title: A workspace Markdown file opens in a loopback sandboxed frame following
    the host theme
- id: S2
  title: Bounded workspace files including binary images and diagrams load on
    open
- id: S3
  title: Unsafe paths, symbolic-link escapes and duplicate active panels are
    refused
- id: S4
  title: A missing or unresponsive Studio runtime surfaces a startup error
    instead of claiming readiness
annotation_exemption: false
exemption_reason:
default_owner_email: gaetan@xeberon.net
derived_by: []
implemented_in_files:
- src/host-web/canvasClient.ts
- src/node-services/copilotCanvas/document.ts
- src/node-services/copilotCanvas/files.ts
- src/node-services/copilotCanvas/server.ts
tested_in_files:
- test/embed/copilotCanvas.test.ts
- test/embed/copilotCanvasWalks.test.ts
- test/node-services/copilotCanvas.test.ts
---

## The Copilot canvas opens a workspace Markdown file directly

### Normative behavior

When an agent opens a workspace Markdown path in the Copilot canvas, Markdown OKF Studio SHALL serve the real Studio over an isolated loopback frame following the host theme, resolve bounded workspace resources and editing immediately, refuse unsafe paths, and report startup failures.

### Scenario S1 (nominal): A workspace Markdown file opens in a loopback sandboxed frame following the host theme

- GIVEN an existing Markdown file inside the session workspace
- WHEN an agent opens the canvas with that path and a panel instance identifier
- THEN the host serves the canvas page over loopback with a strict content security policy and an isolated loopback preview frame, waits for the Studio rendered-content signal before reporting readiness, adapts its single-row header and preview theme to the host color scheme, and keeps the header compact without a persistent status banner

### Scenario S2 (nominal): Bounded workspace files including binary images and diagrams load on open

- GIVEN a workspace Markdown file referencing local images, includes, schemas or diagram files
- WHEN the canvas opens
- THEN the host resolves workspace file reads and edits inside the workspace boundary, resolves listed binary media assets without spurious text-read errors, and renders dependent diagrams and schemas immediately

### Scenario S3 (refusal): Unsafe paths, symbolic-link escapes and duplicate active panels are refused

- GIVEN an open request with a path outside the workspace, a symbolic link pointing outside the workspace, a missing or non-Markdown target, or an instance identifier already bound to another open document
- WHEN the host validates the request or any file read
- THEN the host refuses the request with an explicit error and reads or writes nothing outside the workspace root

### Scenario S4 (failure): A missing or unresponsive Studio runtime surfaces a startup error instead of claiming readiness

- GIVEN a canvas panel whose bundled Studio runtime fails to load or never confirms rendered content within the startup window
- WHEN the panel opens
- THEN the host reports a failed renderer phase with bounded in-memory diagnostics and displays an error message instead of reporting the panel as ready

### Verification notes

- Method: test
- Criteria: backend unit tests and Chromium browser tests (and WebKit where installed) verify loopback frame loading, theme synchronization, immediate bounded editing, binary image resolution, path confinement, and startup failure diagnostics
- The walk "the agent asks for a path it must not open, then for a canvas whose runtime does not load: each is refused or reported" in test/embed/copilotCanvasWalks.test.ts runs the built plugin and marks S4.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-DELIV-005](../../strs/delivery/StRS-MDOKFSTUDIO-DELIV-005.md): A writer opens a workspace Markdown document in a Copilot canvas
<!-- okf:links:end -->
