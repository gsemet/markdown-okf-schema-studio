---
type: SwRS
id: SwRS-MDOKFSTUDIO-DIAG-016
uuid: 777fec0c-2d08-4697-abf5-7cef2c87162e
title: "The JAR pipeline runs one process per diagram, at most two at once"
description: "When the JAR setting is true in a trusted workspace, Markdown OKF Studio
  SHALL render each PlantUML diagram with its own java or plantuml process, at most
  two at once, and return the pictures in document order."
project: markdown-okf-schema-studio
scope: diagrams
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-DIAG-003
depends_on:
- SwRS-MDOKFSTUDIO-DIAG-007
relates_to:
- SwRS-MDOKFSTUDIO-DIAG-048
scenarios:
- id: S1
  title: JAR configured
- id: S2
  title: PATH command
- id: S3
  title: Reading and resolving jarPath
- id: S4
  title: Command missing
- id: S5
  title: Text on standard input, workspace folder as working directory
- id: S6
  title: The picture is the SVG span of the output
- id: S8
  title: One process per diagram, at most 2 at once
- id: S12
  title: A relative JAR path is refused and a bare command is found on the PATH
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/configuration/plantUmlConfiguration.ts
- src/core/render/plantUmlIncludes.ts
- src/core/render/plantUmlRenderer.ts
- src/core/render/plantUmlStrictReads.ts
- src/session/restrictedSettings.ts
tested_in_files:
- test/core/configuration/plantUmlConfiguration.test.ts
- test/core/render/diagReq.jar.requirements.test.ts
- test/core/render/plantUmlCache.test.ts
- test/core/render/plantUmlEngine.test.ts
- test/core/render/plantUmlRenderer.test.ts
- test/node-services/processRunner.test.ts
- test/session/restrictedSettings.test.ts
- test/session/restrictedSettingsSession.test.ts
default_owner_email: gaetan@xeberon.net
supersedes: []
---

## The JAR pipeline runs one process per diagram, at most two at once

### Normative behavior

When the JAR setting is true in a trusted workspace, Markdown OKF Studio SHALL render each PlantUML diagram with its own java or plantuml process, at most two at once, and return the pictures in document order.

### Scenario S1 (nominal): JAR configured
- GIVEN useJar true, a trusted workspace and an existing JAR path
- WHEN a preview with a PlantUML diagram is rendered
- THEN the process started is java, taken from JAVA_HOME/bin when JAVA_HOME is an absolute path and holds a java binary and from the PATH otherwise, with the arguments -jar, the JAR path, -pipe, -tsvg preceded by the size-limit, allowlist-path and headless-mode properties
- AND its environment sets PLANTUML_SECURITY_PROFILE to ALLOWLIST, PLANTUML_LIMIT_SIZE to 4096 and PLANTUML_ALLOWLIST_PATH to the workspace folder

### Scenario S2 (nominal): PATH command
- GIVEN useJar true, a trusted workspace and an empty jarPath
- WHEN a preview with a PlantUML diagram is rendered
- THEN the process started is plantuml with the arguments -pipe and -tsvg
- AND its environment carries the same three PlantUML variables

### Scenario S3 (boundary): Reading and resolving jarPath
| Input | Outcome |
| --- | --- |
| jarPath of two spaces, a path and a tab | the result is the path without the padding |
| jarPath holding only spaces | the setting reads as empty and the plantuml command is used instead |
| jarPath holding a number (not a string) | the result is the empty string |
| Relative jarPath tools/plantuml.jar with a workspace folder | no process is started and the diagram shows that jarPath must be an absolute path (scenario S12) |
| Absolute jarPath | java is given that path unchanged |

### Scenario S4 (refusal): Command missing
- GIVEN no plantuml command on the PATH
- WHEN a preview is rendered
- THEN the diagram shows the executable-not-found message

### Scenario S5 (nominal): Text on standard input, workspace folder as working directory
- GIVEN a diagram with some text, the JAR pipeline and a workspace folder open in the editor
- WHEN the process is started
- THEN the process standard input receives exactly the diagram text and its working directory is the workspace root

### Scenario S6 (nominal): The picture is the SVG span of the output
- GIVEN a process that prints log lines before and after the SVG, or a multibyte character split across two output chunks
- WHEN the output is read
- THEN the picture is the SVG only, the log lines are ignored and the character is decoded correctly

### Scenario S8 (boundary): One process per diagram, at most 2 at once

| Input | Outcome |
| --- | --- |
| three PlantUML diagrams in one page | three processes in all, never more than 2 at once; the third starts when one of the first two finishes |
| five diagrams in one page | never more than 2 processes run together and all 5 are rendered |
| diagrams that finish in another order than the page order | the pictures come back in document order |
| a document without PlantUML diagrams | no process starts and the result is empty |

### Scenario S12 (refusal): A relative JAR path is refused and a bare command is found on the PATH
| Input | Outcome |
| --- | --- |
| a relative jarPath, or a relative executablePath with a separator, for any document | no process is started, and the diagram shows that the path is relative and that markdownOkfSchemaStudio.plantuml.jarPath must be an absolute path; while useJar is on, the status region of every preview of the document names jarPath and says it must be an absolute path, with or without a PlantUML diagram on the page, and the line does not repeat the diagram's own error |
| a bare `java` or `plantuml`, on Linux, macOS or Windows, trusted or with restricted reads | started from its absolute path found on the PATH (an absolute entry, and on Windows `.com` or `.exe`), never from the document's folder, with the workspace folder as working directory; a name found nowhere there gives the message that the executable was not found on PATH, and no process is started |
| a JAVA_HOME that is absolute and holds a java binary | it keeps precedence over the PATH for java |

### Verification notes

- Method: test/core/render/plantUmlRenderer.test.ts `the JAR and the PATH command run under the allowlist security profile with a size limit` and `java is taken from JAVA_HOME ...` (environment and arguments of the started process; a relative JAVA_HOME is ignored). Observed by hand with PlantUML 1.2026.8: with this configuration alone an include of a file inside the workspace folder is read, an absolute include of an unrelated outside file is refused, but a path that climbs out through parent segments and an absolute path into a sibling folder whose name starts with the workspace folder name are read; the extension refuses those before the JAR runs. The size limit 4096 equals the PlantUML default and is pinned, not tightened. The PATH command receives the environment only, so it honours the profile only with a recent PlantUML.
- Method: test/core/render/plantUmlRenderer.test.ts (renders PlantUML through the configured external JAR and injects an image: JAR configured, relative path, stdin and working directory, SVG span; uses the PATH executable when no JAR is configured and reports missing commands: PATH command, command missing; decodes a multibyte character split across stdout chunks: split characters).
- Method: test/core/configuration/plantUmlConfiguration.test.ts (reads and trims the configured PlantUML JAR path; uses an empty path for non-string configuration values: boundary rows for padding and non-string).
- Method: test/core/render/plantUmlCache.test.ts `at most two PlantUML processes run at once` (the limit of 2 and the queue).
- Method: test/core/render/diagReq.jar.requirements.test.ts `the JAR pipeline runs one process per diagram, at most 2 at once, results in document order` (three diagrams and a scripted spawner: 2 processes start, the third starts only when one finishes, 3 processes in all, the pictures come back in document order although they finish in another order; runs in a few milliseconds; the same test checks that a document without PlantUML starts no process).
- Method: test/core/render/plantUmlRenderer.test.ts (the PATH lookup with an injected environment and platform, the relative-path refusals) and test/core/render/plantUmlEngine.test.ts. Observed with Node 24 on Windows: a spawn without a shell does not search the working folder for a bare name, so the PATH lookup is a hardening, not a reproduced bypass; a .cmd or .bat on the PATH is never started.
- Criteria: The spawned command and arguments match; the picture equals the SVG span; trim and empty fallback hold; the resolved path equals the workspace folder joined with the setting; input on stdin and cwd is the workspace folder; process count equals diagram count and never exceeds 2 at once; results are in document order. The blank-path row is checked only through these tests, with no test of its own.
- Detail: java runs headless (-Djava.awt.headless=true, so it opens no display) with -jar, the resolved JAR path, -pipe and -tsvg when jarPath is not empty, and the plantuml command with -pipe and -tsvg otherwise; each process runs under the PlantUML security profile ALLOWLIST with the workspace folder as its allowlist path and an image size limit of 4096, takes the diagram text on its standard input and gives the output from the first svg start tag to the last svg end tag. The environment of the process is SwRS-MDOKFSTUDIO-DIAG-044.

### Known issues

- Known issue: The JAR and PATH pipeline asks for no dark variant, so its picture is the same in the light and dark preview.
- Known issue: The renderer has an executablePath option that no setting feeds; only visual fixtures pass it, so users cannot change the command name.

### Related requirements

- SwRS-MDOKFSTUDIO-DIAG-007: the settings that choose the engine
- SwRS-MDOKFSTUDIO-DIAG-019: how the results replace the diagrams of the render
- SwRS-MDOKFSTUDIO-DIAG-017: how a failure is reported
- SwRS-MDOKFSTUDIO-DIAG-018: the bounds of a JAR render
- SwRS-MDOKFSTUDIO-DIAG-003: an earlier successful render of the same diagram is reused
- SwRS-MDOKFSTUDIO-DIAG-048: the include refusals made before any process starts
- SwRS-MDOKFSTUDIO-DIAG-044: the environment of the process

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-DIAG-003](../../strs/diagrams/StRS-MDOKFSTUDIO-DIAG-003.md): A writer renders PlantUML with an own JAR or command, safely bounded
- Depends on:
  - [SwRS-MDOKFSTUDIO-DIAG-007](SwRS-MDOKFSTUDIO-DIAG-007.md): The JAR setting chooses the PlantUML engine
- Relates to:
  - [SwRS-MDOKFSTUDIO-DIAG-048](SwRS-MDOKFSTUDIO-DIAG-048.md): The JAR pipeline refuses includes that leave the allowed folders
<!-- okf:links:end -->
