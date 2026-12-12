---
type: SwRS
id: SwRS-MDOKFSTUDIO-DIAG-089
uuid: c41362bf-7600-4e4d-a229-f6f435c41601
title: JAR failures are reported on the diagram and in the status line
description: When the JAR pipeline cannot draw a PlantUML diagram, the extension
  SHALL show on that diagram the message of the cause with the state error or
  unavailable, and report a warning with the code plantuml-render and the
  document path in addition to the message on the diagram.
project: markdown-okf-schema-studio
scope: diagrams
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-DIAG-007
depends_on: []
scenarios:
- id: S1
  title: An existing JAR file is run
- id: S2
  title: The jarPath does not exist
- id: S3
  title: The jarPath is a directory
- id: S4
  title: Restricted Mode disables the JAR pipeline
- id: S5
  title: The command to run is missing
- id: S6
  title: The process fails or returns no picture
- id: S7
  title: Each failure is also a status-line warning
- id: S8
  title: The host cannot run programs
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/render/plantUmlRenderer.ts
- src/session/features/plantUml.ts
tested_in_files:
- test/core/render/diagReq.jar.requirements.test.ts
- test/core/render/plantUmlEngine.test.ts
- test/core/render/plantUmlRenderer.test.ts
- test/session/diagReq.plantuml.requirements.test.ts
- test/visual/scenarioDefinitions1.ts
default_owner_email: gaetan@xeberon.net
supersedes:
- SwRS-MDOKFSTUDIO-DIAG-090
- SwRS-MDOKFSTUDIO-DIAG-091
- SwRS-MDOKFSTUDIO-DIAG-092
- SwRS-MDOKFSTUDIO-DIAG-093
- SwRS-MDOKFSTUDIO-DIAG-094
- SwRS-MDOKFSTUDIO-DIAG-095
- SwRS-MDOKFSTUDIO-DIAG-096
- SwRS-MDOKFSTUDIO-DIAG-107
---

## JAR failures are reported on the diagram and in the status line

### Normative behavior

When the JAR pipeline cannot draw a PlantUML diagram, the extension SHALL show on that diagram the message of the cause with the state error or unavailable, and report a warning with the code plantuml-render and the document path in addition to the message on the diagram.

### Scenario S1 (nominal): An existing JAR file is run
- GIVEN jarPath naming a regular file
- WHEN the preview is rendered
- THEN the JAR is run
- AND when every diagram is rendered no PlantUML warning is reported

### Scenario S2 (refusal): The jarPath does not exist
- GIVEN jarPath naming missing.jar and two PlantUML diagrams
- WHEN the preview is rendered
- THEN both diagrams show The PlantUML JAR could not be found followed by the resolved path, with state error, and no process starts

### Scenario S3 (refusal): The jarPath is a directory
- GIVEN jarPath naming a directory
- WHEN the preview is rendered
- THEN every diagram shows The PlantUML JAR path is not a file followed by the path, with state error, and no process starts

### Scenario S4 (refusal): Restricted Mode disables the JAR pipeline
- GIVEN an untrusted workspace, useJar true and two PlantUML diagrams
- WHEN the preview is rendered
- THEN both diagrams show PlantUML preview is disabled in an untrusted workspace. with state unavailable and no process starts

### Scenario S5 (refusal): The command to run is missing
| Input | Outcome |
| --- | --- |
| useJar true, an empty jarPath and no plantuml command on the PATH | the diagram shows PlantUML executable "plantuml" was not found on PATH. Set markdownOkfSchemaStudio.plantuml.jarPath to a valid JAR path. with state unavailable, shows no picture and keeps its source disclosure |
| the renderer called with an absolute executable path that does not exist | the message omits on PATH |
| useJar true, jarPath set to a valid JAR and no java on the PATH | the diagram shows PlantUML executable "java" was not found on PATH. Set markdownOkfSchemaStudio.plantuml.jarPath to a valid JAR path. with state unavailable |
| java found but not executable (any spawn error other than a missing command) | the diagram shows the system error text with state error |
| the spawn call throws an error with a message | the diagram shows that message with state error and a warning |
| the spawn call throws a not-found error | the diagram shows the missing-executable message with state unavailable |

### Scenario S6 (refusal): The process fails or returns no picture
| Input | Outcome |
| --- | --- |
| a process that exits with code 1 and error output Syntax Error | the diagram shows PlantUML exited with code 1: Syntax Error with state error |
| a process that exits with code 2 and no error output | the diagram shows PlantUML exited with code 2: PlantUML returned no diagnostic. |
| a process that ends on a signal S | the diagram shows PlantUML exited with signal S followed by a colon and the error output or PlantUML returned no diagnostic., with state error |
| a process that exits 0 and prints plain text | the diagram shows PlantUML did not return SVG output. with state error |
| output with an svg start tag and no end tag | the same message appears |

### Scenario S7 (boundary): Each failure is also a status-line warning
| Input | Outcome |
| --- | --- |
| a missing JAR, a disabled workspace, a missing command and a failing process, one per diagram | the status line gets one warning with code plantuml-render and the document path per failing diagram |
| all diagrams rendered | no PlantUML warning is reported |
| a document without PlantUML diagrams, with any jarPath or in an untrusted workspace | nothing is reported: no message and no warning |

### Scenario S8 (refusal): The host cannot run programs
- GIVEN a host without the processes capability and the JAR pipeline chosen
- WHEN the preview is rendered
- THEN every diagram shows PlantUML needs a host that can run programs; the built-in engine draws diagrams without one. with state unavailable and no process starts
- AND the session selects the built-in engine instead when the host has no processes capability

### Known issues
- Known issue: The visual campaign has no Restricted Mode PlantUML scenario.
- Known issue: The visual scenarios call renderPlantUmlDiagrams with an unlikely executablePath and not through useJar; the absolute executable path case is reachable only that way.
- Known issue: The message asks the user to set jarPath but not to also turn useJar on.
- Known issue: The missing java hint tells the user to set jarPath although it is already set; nothing names Java, and a missing Graphviz is neither checked nor reported.

### Related requirements
- SwRS-MDOKFSTUDIO-DIAG-024: the useJar and jarPath settings that choose the JAR pipeline.
- SwRS-MDOKFSTUDIO-DIAG-084: how the JAR pipeline runs one process per diagram.
- SwRS-MDOKFSTUDIO-DIAG-097: the bounds that also end a JAR render with a message.
- SwRS-MDOKFSTUDIO-DIAG-084: a relative jarPath is refused before any file check (scenario S12), so the JAR path checked here is always absolute.
- SwRS-MDOKFSTUDIO-TRUST-102: the settings useJar and jarPath come from the user settings only.

### Verification notes
- Method: test/core/render/plantUmlRenderer.test.ts (uses the PATH executable when no JAR is configured and reports missing commands; missing JAR, missing command, absolute executable path, Restricted Mode with the untrusted case; returns diagnostics for PlantUML process failures and malformed output: exit code, no output, no SVG, unterminated SVG).
- Method: test/core/render/diagReq.jar.requirements.test.ts `a jarPath naming a directory is refused on every diagram before any process starts`, `a missing java is reported like a missing command; other spawn errors keep their text`, `a spawn call that throws is reported on the diagram like any other failure` (directory and file, missing java, other spawn error, spawn throws).
- Method: test/core/render/diagReq.jar.requirements.test.ts `a JAR process that ends on a signal names the signal, with its error output or the no-diagnostic text` (the signal row: PlantUML exited with signal SIGTERM followed by the error output or PlantUML returned no diagnostic., state error, one warning per diagram).
- Method: test/core/render/plantUmlEngine.test.ts (useJar keeps the external pipeline; the built-in engine is not swapped in behind the user's back; Restricted Mode).
- Method: test/session/diagReq.plantuml.requirements.test.ts `each failing JAR diagram is also a plantuml-render warning with the document path` (warning per failure, no warning on success).
- Method: test/visual/scenarioDefinitions1.ts, visual scenarios diagrams v06 and v07 (missing command on the PATH, absolute executable path).
- Known gap: Windows, which has no process group, stays untested for the stop of the JAR process; it is a known issue of SwRS-MDOKFSTUDIO-DIAG-097 and SwRS-MDOKFSTUDIO-DIAG-101.
- Criteria: Exact message and state, no process for a refused path or a disabled workspace, one message per diagram, and one warning per failure.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-DIAG-007](../../strs/diagrams/StRS-MDOKFSTUDIO-DIAG-007.md): A writer renders PlantUML with an own JAR or command, safely bounded
- Supersedes:
  - [SwRS-MDOKFSTUDIO-DIAG-090](SwRS-MDOKFSTUDIO-DIAG-090.md): A jarPath that is a directory is reported
  - [SwRS-MDOKFSTUDIO-DIAG-091](SwRS-MDOKFSTUDIO-DIAG-091.md): Restricted Mode disables JAR rendering
  - [SwRS-MDOKFSTUDIO-DIAG-092](SwRS-MDOKFSTUDIO-DIAG-092.md): A missing plantuml command is reported
  - [SwRS-MDOKFSTUDIO-DIAG-093](SwRS-MDOKFSTUDIO-DIAG-093.md): A missing Java is reported like a missing command
  - [SwRS-MDOKFSTUDIO-DIAG-094](SwRS-MDOKFSTUDIO-DIAG-094.md): A failing PlantUML process shows its exit and error output
  - [SwRS-MDOKFSTUDIO-DIAG-095](SwRS-MDOKFSTUDIO-DIAG-095.md): Output without an SVG is reported
  - [SwRS-MDOKFSTUDIO-DIAG-096](SwRS-MDOKFSTUDIO-DIAG-096.md): A process that cannot be spawned is reported
  - [SwRS-MDOKFSTUDIO-DIAG-107](SwRS-MDOKFSTUDIO-DIAG-107.md): Each JAR failure is also a status-line warning
<!-- okf:links:end -->
