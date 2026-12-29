---
type: StRS
id: StRS-MDOKFSTUDIO-DELIV-005
uuid: 117e3805-2a65-4af9-8112-c44da6924945
title: A writer opens a workspace Markdown document in a Copilot canvas
description: When a writer asks an agent to open a workspace Markdown document
  in a Copilot App canvas, Markdown OKF Studio SHALL display the real Studio
  editor confined to that workspace with editing and local resources ready.
project: markdown-okf-schema-studio
scope: delivery
req_lifecycle: proposed
status: stable
origin: native
tier: StRS
derives_from: []
scenarios:
- id: S1
  title: Open a workspace Markdown file with editing, images and diagrams ready
- id: S2
  title: Refuse unsafe paths and report startup failures
user_need: A writer needs to open and view a workspace Markdown file beside the
  Copilot conversation without leaving Copilot App, so that reading and editing
  use the real Studio rather than a separate editor.
default_owner_email: gaetan@xeberon.net
derived_by:
- SwRS-MDOKFSTUDIO-DELIV-042
- SwRS-MDOKFSTUDIO-DELIV-043
tested_in_files:
- test/embed/copilotCanvasWalks.test.ts
accepted_in_files:
- test/embed/copilotCanvasWalks.test.ts
---

## A writer opens a workspace Markdown document in a Copilot canvas

### Normative behavior

When a writer asks an agent to open a workspace Markdown document in a Copilot App canvas, Markdown OKF Studio SHALL display the real Studio editor confined to that workspace with editing and local resources ready.

### Preserved stakeholder intent

A writer needs to open and view a workspace Markdown file beside the Copilot conversation without leaving Copilot App, so that reading and editing use the real Studio rather than a separate editor.

### Rationale and constraints

- The canvas is shipped by the Copilot plugin, installed from the marketplace ready to open and without a build on the writer's side once the catalog serves the published build (the prebuilt plugin lives on a branch that the default branch never holds), so Copilot App discovers it from the installed plugin without adding a separate extension to the VS Code VSIX.
- Because the Copilot App file browser has no "Open with..." menu for custom canvases, an agent opens the canvas by workspace-relative path on the writer's behalf; each distinct document uses its own panel instance.
- Because Copilot App already enforces repository trust and extension activation before starting the extension, the panel opens directly in editable mode with bounded workspace access for local images, includes, schemas and diagrams.
- The preview runs inside an isolated loopback sandboxed iframe so native WebKit and Chromium webviews render the real Studio without weakening content security or leaking host credentials.
- One portable Node and browser implementation targets macOS, Windows and Linux; the host chrome and Studio follow the host light or dark theme on a single compact header row.

### Use case diagram

```mermaid
sequenceDiagram
    participant W as Writer
    participant A as Copilot agent
    participant H as Canvas host
    participant S as Studio frame
    W->>A: Open workspace Markdown file
    A->>H: open_canvas(path, instanceId)
    H->>H: Validate path inside workspace
    H->>S: Load isolated loopback preview with bounded workspace assets
    S-->>W: Render images, schemas, diagrams and editor in host theme
```

### Main paths

#### Path S1: Open a workspace Markdown file with editing, images and diagrams ready

1. The Copilot plugin ships the Studio canvas extension
   - SwRS-MDOKFSTUDIO-DELIV-042: the canvas manifest, runtime entry and browser assets are bundled under the Copilot extension folder and excluded from the VSIX
2. The agent opens a workspace Markdown file in the canvas
   - SwRS-MDOKFSTUDIO-DELIV-043: the canvas opens over an isolated loopback frame following the host theme, ready for block editing, local binary images, OKF frontmatter schemas, includes and diagrams inside the workspace

#### Path S2: Refuse unsafe paths and report startup failures

1. The agent attempts to open an invalid path or reuse an active panel for another file
   - SwRS-MDOKFSTUDIO-DELIV-043: paths outside the workspace, symbolic-link escapes, missing files and duplicate active panels are refused
2. The Studio runtime fails to initialize inside the preview frame
   - SwRS-MDOKFSTUDIO-DELIV-043: the canvas surfaces a clear startup failure instead of reporting a blank panel as ready

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derived by:
  - [SwRS-MDOKFSTUDIO-DELIV-042](../../swrs/delivery/SwRS-MDOKFSTUDIO-DELIV-042.md): The Copilot plugin packages the Studio canvas extension
  - [SwRS-MDOKFSTUDIO-DELIV-043](../../swrs/delivery/SwRS-MDOKFSTUDIO-DELIV-043.md): The Copilot canvas opens a workspace Markdown file directly
<!-- okf:links:end -->
