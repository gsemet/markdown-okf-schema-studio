---
type: StRS
id: StRS-MDOKFSTUDIO-DIAG-003
uuid: 1247ef56-cfef-408e-ae74-0a5c1074a2c3
title: "A writer renders PlantUML with an own JAR or command, safely bounded"
description: "When a writer sets the PlantUML options, Markdown OKF Studio SHALL draw
  with the bundled engine by default, or with the own JAR or command only when the
  JAR option is on in a trusted workspace, name the cause on a blocked or failed diagram,
  and stop one that is too large, slow, chatty or cancelled."
project: markdown-okf-schema-studio
scope: diagrams
req_lifecycle: proposed
status: stable
origin: native
tier: StRS
derives_from: []
scenarios:
- id: S1
  title: Draw with an own JAR
user_need: "A writer needs to decide whether PlantUML runs in the safe bundled engine
  or in the own installation, so that a change of choice applies to open previews
  and a blocked, failing or heavy diagram never freezes the editor or leaves processes
  running."
derived_by:
- SwRS-MDOKFSTUDIO-DIAG-007
- SwRS-MDOKFSTUDIO-DIAG-008
- SwRS-MDOKFSTUDIO-DIAG-013
- SwRS-MDOKFSTUDIO-DIAG-016
- SwRS-MDOKFSTUDIO-DIAG-017
- SwRS-MDOKFSTUDIO-DIAG-018
- SwRS-MDOKFSTUDIO-DIAG-019
- SwRS-MDOKFSTUDIO-DIAG-044
- SwRS-MDOKFSTUDIO-DIAG-047
- SwRS-MDOKFSTUDIO-DIAG-048
default_owner_email: gaetan@xeberon.net
supersedes: []
tested_in_files:
- test/walks/diagrams.test.ts
accepted_in_files:
- test/integration/acceptance/diagrams.acceptance.ts
---

## A writer renders PlantUML with an own JAR or command, safely bounded

### Normative behavior

When a writer sets the PlantUML options, Markdown OKF Studio SHALL draw with the bundled engine by default, or with the own JAR or command only when the JAR option is on in a trusted workspace, name the cause on a blocked or failed diagram, and stop one that is too large, slow, chatty or cancelled.

### Preserved stakeholder intent

Writers and security-minded teams expect to choose between a safe bundled engine and their own PlantUML installation, and expect a change of choice to take effect at once. Writers with an installation expect its exact output, including features the bundled engine lacks such as remote includes, and expect a blocked or failing render to name its cause, with Restricted Mode as a hard stop. They expect a heavy, hung or abandoned diagram not to freeze the editor or leave processes behind.

### Rationale and constraints

- Choice: the JAR option is off by default. Only a real `true` selects the JAR pipeline; a non-boolean value never starts a process. In an untrusted workspace the option still routes to the JAR pipeline, which refuses without starting a process.
- The JAR path option is used only when the JAR option is on and is kept, ignored, while it is off.
- Changing any PlantUML setting re-reads the settings of every open preview and renders the open document again, without reopening the preview.
- Known issue: when the renderer is called without an engine option it defaults to the JAR pipeline; only the VS Code session passes the bundled engine.
- Rendering: with the JAR option on in a trusted workspace, a diagram is rendered by `java -jar <jar> -pipe -tsvg` when the JAR path is set, or by `plantuml -pipe -tsvg` when it is empty. The source goes in on standard input in the workspace folder and the SVG is taken from the output; log lines around it are ignored.
- With several diagrams, one process is started per diagram and at most 2 run at once (PLANTUML_MAX_CONCURRENT_RENDERS = 2, queued by acquireRenderSlot); each result is matched to its diagram in document order, and one failure does not affect the others.
- Results reach the open preview in place when ready: pictures with a rendered state, failures as a red message paragraph plus a status-line warning with code `plantuml-render`. A save, a PlantUML result or a link update waits for an open block edit to finish.
- Known issue: the executable path option of the renderer is fed by no setting; only visual fixtures pass it. The success visual scenario fails when `plantuml` is not on the PATH.
- Blocked or failed: in Restricted Mode with the JAR option on, no process starts: every PlantUML diagram shows "PlantUML preview is disabled in an untrusted workspace." with one warning each. The bundled engine is not swapped in silently.
- A JAR path that does not exist shows "The PlantUML JAR could not be found: followed by the path"; a directory shows "The PlantUML JAR path is not a file: followed by the path"; no process starts. The diagram state is `error`.
- A missing `plantuml` command shows `PlantUML executable "plantuml" was not found on PATH. Set markdownOkfSchemaStudio.plantuml.jarPath to a valid JAR path.` with the source kept and the state `unavailable`. Known issue: a missing Java gives the same wording about the executable "java", which does not name Java or Graphviz and misleads when the JAR path is already set; a missing Graphviz is neither checked nor reported.
- A process exiting with an error shows `PlantUML exited with code N: followed by the error output` (or `signal S`, or "PlantUML returned no diagnostic."); output without `<svg` shows "PlantUML did not return SVG output."; a spawn that throws is reported the same way. A process that exits before reading its input, or a stdin error, becomes a normal message instead of crashing the extension host.
- Bounds: a source over 1 MiB is refused before spawning ("PlantUML source exceeds the 1 MiB preview limit."); an SVG output over 8 MiB kills the process ("PlantUML SVG output exceeds the 8 MiB preview limit.").
- A render over 30 s is stopped, the whole process group killed, with "PlantUML did not finish within 30 s."
- Error text from a process is capped at 64 KiB with "[stderr truncated at 64 KiB]".
- Cancelling a render (a newer render stage, the preview closing) sends SIGTERM to the whole process group on POSIX, falling back to the direct child; an exited child is not signalled. A render that sees close, error and timeout together settles once. Known issue: Windows, which has no process group, is untested.

### Use case diagram

```mermaid
sequenceDiagram
    actor W as Writer
    participant S as Settings
    participant P as Preview page
    participant H as Extension host
    participant J as Java or plantuml process
    W->>S: sets useJar to true
    P->>H: diagrams to draw
    H->>J: one process per diagram, at most 2 at once
    alt result within 30 seconds
        J-->>H: SVG
        H->>P: results in document order
    else past 30 seconds or jarPath missing
        H->>P: message on the diagram
    end
    P-->>W: each diagram shows its picture or its message
```

### Main paths

#### Path S1: Draw with an own JAR

1. PlantUML diagrams are drawn by the built-in engine
   - SwRS-MDOKFSTUDIO-DIAG-007: the writer sets useJar to true and the JAR pipeline is selected
   - Option SwRS-MDOKFSTUDIO-DIAG-007 (refusal): a value that is not the boolean true keeps the built-in engine
2. The JAR pipeline is selected
   - SwRS-MDOKFSTUDIO-DIAG-016: java or the plantuml command runs once per diagram, at most 2 at once
   - Option SwRS-MDOKFSTUDIO-DIAG-017 (refusal): a jarPath that does not exist shows a message on the diagram
   - Option SwRS-MDOKFSTUDIO-DIAG-018 (refusal): a render that runs past 30 seconds stops with a message
3. The JAR has drawn the diagrams of the render
   - SwRS-MDOKFSTUDIO-DIAG-019: each result replaces the content of its diagram in document order
   - Option SwRS-MDOKFSTUDIO-DIAG-019 (boundary): one failing diagram does not affect the others
4. Each diagram shows the picture the JAR drew

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derived by:
  - [SwRS-MDOKFSTUDIO-DIAG-007](../../swrs/diagrams/SwRS-MDOKFSTUDIO-DIAG-007.md): The JAR setting chooses the PlantUML engine
  - [SwRS-MDOKFSTUDIO-DIAG-008](../../swrs/diagrams/SwRS-MDOKFSTUDIO-DIAG-008.md): The built-in engine refuses a URL, a library or too large a source
  - [SwRS-MDOKFSTUDIO-DIAG-013](../../swrs/diagrams/SwRS-MDOKFSTUDIO-DIAG-013.md): The host reads an include only next to the including file
  - [SwRS-MDOKFSTUDIO-DIAG-016](../../swrs/diagrams/SwRS-MDOKFSTUDIO-DIAG-016.md): The JAR pipeline runs one process per diagram, at most two at once
  - [SwRS-MDOKFSTUDIO-DIAG-017](../../swrs/diagrams/SwRS-MDOKFSTUDIO-DIAG-017.md): JAR failures are reported on the diagram and in the status line
  - [SwRS-MDOKFSTUDIO-DIAG-018](../../swrs/diagrams/SwRS-MDOKFSTUDIO-DIAG-018.md): A JAR render is bounded in input, output, time and process lifetime
  - [SwRS-MDOKFSTUDIO-DIAG-019](../../swrs/diagrams/SwRS-MDOKFSTUDIO-DIAG-019.md): JAR results replace the diagrams of the current render in order
  - [SwRS-MDOKFSTUDIO-DIAG-044](../../swrs/diagrams/SwRS-MDOKFSTUDIO-DIAG-044.md): The PlantUML process gets only an allowlist of the host's environment
  - [SwRS-MDOKFSTUDIO-DIAG-047](../../swrs/diagrams/SwRS-MDOKFSTUDIO-DIAG-047.md): The JAR pipeline reuses the picture of an identical earlier render
  - [SwRS-MDOKFSTUDIO-DIAG-048](../../swrs/diagrams/SwRS-MDOKFSTUDIO-DIAG-048.md): The JAR pipeline refuses includes that leave the allowed folders
<!-- okf:links:end -->
