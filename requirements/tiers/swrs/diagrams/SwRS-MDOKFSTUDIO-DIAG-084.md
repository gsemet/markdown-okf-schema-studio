---
type: SwRS
id: SwRS-MDOKFSTUDIO-DIAG-084
uuid: 777fec0c-2d08-4697-abf5-7cef2c87162e
title: 'The JAR pipeline runs java or plantuml once per diagram on stdin, at most
  2 at once'
description: 'When useJar is true in a trusted workspace, the extension SHALL render
  each PlantUML diagram by starting its own process in the workspace folder, at most
  2 at once, and return the pictures in document order, running java with the arguments
  -jar, the resolved JAR path, -pipe and -tsvg when jarPath is not empty and the plantuml
  command with -pipe and -tsvg otherwise, each process under the PlantUML security
  profile ALLOWLIST with the workspace folder as its allowlist path and an image size
  limit of 4096, writing the diagram text to its standard input and taking as the
  picture the output from the first svg start tag to the last svg end tag. Before
  any process starts, the extension SHALL refuse a diagram with an include directive
  whose file (or whose nested include) leaves the workspace folder, by parent segments,
  an absolute path, a sibling folder sharing the folder-name prefix or a symbolic
  link, or is computed by a function or variable, and show a message instead of the
  picture.'
project: markdown-okf-schema-studio
scope: diagrams
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-DIAG-007
depends_on:
- SwRS-MDOKFSTUDIO-DIAG-024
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
- id: S7
  title: Include leaves the workspace folder
- id: S8
  title: One process per diagram, at most 2 at once
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/configuration/plantUmlConfiguration.ts
- src/core/render/plantUmlIncludes.ts
- src/core/render/plantUmlRenderer.ts
tested_in_files:
- test/core/configuration/plantUmlConfiguration.test.ts
- test/core/render/diagReq.jar.requirements.test.ts
- test/core/render/diagramFileLimits.test.ts
- test/core/render/plantUmlJarIncludes.test.ts
- test/core/render/plantUmlRenderer.test.ts
- test/node-services/processRunner.test.ts
default_owner_email: gaetan@xeberon.net
supersedes:
- SwRS-MDOKFSTUDIO-DIAG-085
- SwRS-MDOKFSTUDIO-DIAG-086
- SwRS-MDOKFSTUDIO-DIAG-087
- SwRS-MDOKFSTUDIO-DIAG-088
- SwRS-MDOKFSTUDIO-DIAG-104
- SwRS-MDOKFSTUDIO-DIAG-120
---

## The JAR pipeline runs java or plantuml once per diagram on stdin, at most 2 at once

### Normative behavior

When useJar is true in a trusted workspace, the extension SHALL render each PlantUML diagram by starting its own process in the workspace folder, at most 2 at once, and return the pictures in document order, running java with the arguments -jar, the resolved JAR path, -pipe and -tsvg when jarPath is not empty and the plantuml command with -pipe and -tsvg otherwise, each process under the PlantUML security profile ALLOWLIST with the workspace folder as its allowlist path and an image size limit of 4096, writing the diagram text to its standard input and taking as the picture the output from the first svg start tag to the last svg end tag.

Before any process starts, the extension SHALL refuse a diagram with an include directive whose file (or whose nested include) leaves the workspace folder, by parent segments, an absolute path, a sibling folder sharing the folder-name prefix or a symbolic link, or is computed by a function or variable, and show a message instead of the picture.

### Scenario S1 (nominal): JAR configured
- GIVEN useJar true, a trusted workspace and an existing JAR path
- WHEN a preview with a PlantUML diagram is rendered
- THEN the process started is java, taken from JAVA_HOME/bin when JAVA_HOME is an absolute path and holds a java binary and from the PATH otherwise, with the arguments -jar, the JAR path, -pipe, -tsvg preceded by the size-limit and allowlist-path properties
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
| Relative jarPath tools/plantuml.jar with a workspace folder | java is given the JAR path inside the workspace folder |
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

### Scenario S7 (refusal): Include leaves the workspace folder
- GIVEN a diagram with an include directive naming ../outside.puml, an absolute path into a sibling folder whose name starts with the workspace folder name, a symbolic link that points out of the folder, a file that itself includes such a path, or a path computed by a function or variable
- WHEN the preview is rendered
- THEN no process is started for that diagram, which shows a message that the include is outside the workspace folder (or is computed and cannot be checked), and a warning is reported
- AND includes inside the folder, URLs and standard-library names are passed to the process unchanged

### Scenario S8 (boundary): One process per diagram, at most 2 at once

| Input | Outcome |
| --- | --- |
| three PlantUML diagrams in one page | three processes in all, never more than 2 at once; the third starts when one of the first two finishes |
| five diagrams in one page | never more than 2 processes run together and all 5 are rendered |
| diagrams that finish in another order than the page order | the pictures come back in document order |
| a document without PlantUML diagrams | no process starts and the result is empty |

### Known issues

- Known issue: The JAR and PATH pipeline asks for no dark variant, so its picture is the same in the light and dark preview.
- Known issue: The renderer has an executablePath option that no setting feeds; only visual fixtures pass it, so users cannot change the command name.

### Related requirements

- SwRS-MDOKFSTUDIO-DIAG-024: the settings that choose the engine
- SwRS-MDOKFSTUDIO-DIAG-105: how the results replace the diagrams of the render
- SwRS-MDOKFSTUDIO-DIAG-089: how a failure is reported
- SwRS-MDOKFSTUDIO-DIAG-097: the bounds of a JAR render
- SwRS-MDOKFSTUDIO-DIAG-009: an earlier successful render of the same diagram is reused

### Verification notes
- Method: test/core/render/plantUmlRenderer.test.ts `the JAR and the PATH command run under the allowlist security profile with a size limit` and `java is taken from JAVA_HOME ...` (environment and arguments of the started process; a relative JAVA_HOME is ignored). Observed by hand with PlantUML 1.2026.8: with this configuration alone an include of a file inside the workspace folder is read, an absolute include of an unrelated outside file is refused, but a path that climbs out through parent segments and an absolute path into a sibling folder whose name starts with the workspace folder name are read; the extension refuses those before the JAR runs. The size limit 4096 equals the PlantUML default and is pinned, not tightened. The PATH command receives the environment only, so it honours the profile only with a recent PlantUML.
- Method: test/core/render/plantUmlJarIncludes.test.ts (parent-segment and absolute sibling-prefix includes, symlink, nested and computed includes are refused with no process started; inside includes pass). Containment compares path segments after realpath. Verification of the JAR itself: with PlantUML 1.2026.8 its own ALLOWLIST check alone reads those two paths, which is why the extension checks first.
- Method: test/core/render/plantUmlRenderer.test.ts (renders PlantUML through the configured external JAR and injects an image: JAR configured, relative path, stdin and working directory, SVG span; uses the PATH executable when no JAR is configured and reports missing commands: PATH command, command missing; decodes a multibyte character split across stdout chunks: split characters).
- Method: test/core/configuration/plantUmlConfiguration.test.ts (reads and trims the configured PlantUML JAR path; uses an empty path for non-string configuration values: boundary rows for padding and non-string).
- Method: test/core/render/plantUmlCache.test.ts `at most two PlantUML processes run at once` (the limit of 2 and the queue).
- Method: test/core/render/diagReq.jar.requirements.test.ts `the JAR pipeline runs one process per diagram, at most 2 at once, results in document order` (three diagrams and a scripted spawner: 2 processes start, the third starts only when one finishes, 3 processes in all, the pictures come back in document order although they finish in another order; runs in a few milliseconds; the same test checks that a document without PlantUML starts no process).
- Criteria: The spawned command and arguments match; the picture equals the SVG span; trim and empty fallback hold; the resolved path equals the workspace folder joined with the setting; input on stdin and cwd is the workspace folder; process count equals diagram count and never exceeds 2 at once; results are in document order. The blank-path row is checked only through these tests, with no test of its own.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-DIAG-007](../../strs/diagrams/StRS-MDOKFSTUDIO-DIAG-007.md): A writer renders PlantUML with an own JAR or command, safely bounded
- Depends on:
  - [SwRS-MDOKFSTUDIO-DIAG-024](SwRS-MDOKFSTUDIO-DIAG-024.md): The useJar and jarPath settings choose the PlantUML engine
- Supersedes:
  - [SwRS-MDOKFSTUDIO-DIAG-085](SwRS-MDOKFSTUDIO-DIAG-085.md): Without a JAR the plantuml command is run
  - [SwRS-MDOKFSTUDIO-DIAG-086](SwRS-MDOKFSTUDIO-DIAG-086.md): The JAR pipeline takes the SVG from the process output
  - [SwRS-MDOKFSTUDIO-DIAG-087](SwRS-MDOKFSTUDIO-DIAG-087.md): jarPath is read as a trimmed string
  - [SwRS-MDOKFSTUDIO-DIAG-088](SwRS-MDOKFSTUDIO-DIAG-088.md): A relative jarPath is resolved from the workspace folder
  - [SwRS-MDOKFSTUDIO-DIAG-104](SwRS-MDOKFSTUDIO-DIAG-104.md): The JAR pipeline starts one process per diagram
  - [SwRS-MDOKFSTUDIO-DIAG-120](SwRS-MDOKFSTUDIO-DIAG-120.md): The JAR pipeline feeds the text on stdin in the workspace folder
<!-- okf:links:end -->
