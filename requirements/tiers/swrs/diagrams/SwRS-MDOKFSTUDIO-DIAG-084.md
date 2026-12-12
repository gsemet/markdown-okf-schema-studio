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
  any process starts, the extension SHALL refuse a diagram with an include directive,
  a %load_json, a !theme ... from or an <img:...> whose file (or whose nested include)
  leaves the workspace folder, by parent segments, an absolute path, a sibling folder
  sharing the folder-name prefix or a symbolic link, or is computed by a function
  or variable, comments, line continuations and !define macros included, the definitions
  carrying across the include tree in reading order, and show a message instead of
  the picture. It SHALL refuse an include that uses a !define with parameters, a !definelong
  or a word defined more than once, and a diagram whose includes cannot all be read
  for the check (deeper than 8, more than 64 files, a file over 5 MiB or unreadable,
  or more than 8 MiB of included text to scan). For a document with restricted reads,
  it SHALL apply the include rules of the built-in engine. For every document it SHALL
  refuse a relative jarPath or executablePath, and start a bare java or plantuml,
  on every platform, only from an absolute path found on the PATH, never from the
  document''s folder, giving the process only an allowlist of the host''s environment.'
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
- id: S9
  title: An escaping read hidden from a plain line check
- id: S10
  title: An include tree the check cannot read whole
- id: S11
  title: The JAR for a file outside a workspace folder
- id: S12
  title: A relative JAR path is refused and a bare command is found on the PATH
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/configuration/plantUmlConfiguration.ts
- src/core/render/plantUmlIncludes.ts
- src/core/render/plantUmlRenderer.ts
- src/session/restrictedSettings.ts
tested_in_files:
- test/core/configuration/plantUmlConfiguration.test.ts
- test/core/render/diagReq.jar.requirements.test.ts
- test/core/render/diagramFileLimits.test.ts
- test/core/render/plantUmlEngine.test.ts
- test/core/render/plantUmlJarIncludes.test.ts
- test/core/render/plantUmlRenderer.test.ts
- test/node-services/processRunner.test.ts
- test/session/restrictedSettings.test.ts
- test/session/restrictedSettingsSession.test.ts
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

Before any process starts, the extension SHALL refuse a diagram with an include directive, a `%load_json`, a `!theme ... from` or an `<img:...>` whose file (or whose nested include) leaves the workspace folder, by parent segments, an absolute path, a sibling folder sharing the folder-name prefix or a symbolic link, or is computed by a function or variable, comments, line continuations and `!define` macros included, the definitions carrying across the include tree in reading order, and show a message instead of the picture.

It SHALL refuse an include that uses a `!define` with parameters, a `!definelong` or a word defined more than once. It SHALL also refuse a diagram whose includes cannot all be read for the check (deeper than 8, more than 64 files, a file over 5 MiB or unreadable, or more than 8 MiB of included text to scan). For a document with restricted reads, it SHALL apply the include rules of the built-in engine. For every document it SHALL refuse a relative jarPath or executablePath (and, while useJar is on, name a relative jarPath in the status region of every preview, with or without a diagram), and start a bare java or plantuml, on every platform, only from an absolute path found on the PATH, never from the document's folder; a name found nowhere there gives the executable-not-found message and starts no process. The process gets only an allowlist of the host's environment (SwRS-MDOKFSTUDIO-DIAG-145), and useJar and jarPath are read from the user settings only (SwRS-MDOKFSTUDIO-TRUST-102).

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

### Scenario S9 (refusal): An escaping read hidden from a plain line check
| Input | Outcome |
| --- | --- |
| an include behind a block comment, behind a line continuation, or after a lone CR, naming a file outside the workspace folder | no process is started, and the diagram shows the message that the include is outside the workspace folder |
| a `#` or a `?` in a folder name that climbs out (`dummy#1/../../x.puml`) | the same refusal: the name is read whole, cut only at the last `!` |
| a `!define` path (`!define UP ..`) used in an include, defined in the same file or in an included file read earlier | the same refusal |
| `%load_json("../x.json")`, `!theme name from ../dir` or `<img:../x.png>` | the same refusal; the JSON file and the image are checked, not read further |
| the same constructs naming a file inside the workspace folder | the diagram is rendered |
| an included file read again after a `!define` changed a definition since it was read (`!include a.puml`, `!define P ..`, `!include a.puml`, with `!include P/x.puml` in `a.puml`) | the file is checked again with the new definitions: refused as outside, or as computed when the word was defined twice; a definition that no include uses refuses nothing |
| a `!define` inside a block comment, followed by the real one | not a definition: a harmless include is rendered; an include inside a comment is still checked |
| a URL in an include, `%load_json` or `<img:>` (`https:`, `data:`, `ftp:`) | passed through to the JAR; a `file:` URL is refused with the message that the include is computed and cannot be checked |
| a line of 100,000 `<img:` with no `>`, or a long run of spaces after a directive | checked in linear time (well under a second) |
| an include whose argument uses a `!define` with parameters, a `!definelong` or a word defined twice | refused with the message that the include is computed and cannot be checked, even when it would stay inside |

### Scenario S10 (refusal): An include tree the check cannot read whole
| Input | Outcome |
| --- | --- |
| a chain of includes 9 files deep | no process is started, and the diagram shows the message that the includes could not be checked (too many, too deep or too large) and a warning is reported |
| 65 distinct included files | the same refusal |
| an included file over 5 MiB, or one that cannot be read | the same refusal |
| a chain 8 deep, 64 files, a file of exactly 5 MiB, or a file read twice | the diagram is rendered; a repeated file counts once |
| a file read again after each of 300 definitions | refused with the same message: at most 256 scans of files are made |
| a 5 MiB file read again after each of 256 definitions | refused with the same message: at most 8 MiB of included text is scanned, a file read again counting again |
| a file that uses a word before it defines it, included twice | scanned again the second time: the include the word now stands for is checked |
| an include of a file that does not exist | passed to the JAR, which reports it |

### Scenario S11 (refusal): The JAR for a file outside a workspace folder
| Input | Outcome |
| --- | --- |
| a document with restricted reads, an include in a dot-folder of its folder | refused with the message of the built-in engine (`PlantUML file <name> could not be read.`); the same include is read in a workspace folder |
| a document with restricted reads whose folder is the home folder, any include | refused with the same message; a diagram with no include is rendered |
| an absolute jarPath, a plain diagram | the diagram is rendered |

### Scenario S12 (refusal): A relative JAR path is refused and a bare command is found on the PATH
| Input | Outcome |
| --- | --- |
| a relative jarPath, or a relative executablePath with a separator, for any document | no process is started, and the diagram shows that the path is relative and that markdownOkfSchemaStudio.plantuml.jarPath must be an absolute path; while useJar is on, the status region of every preview of the document names jarPath and says it must be an absolute path, with or without a PlantUML diagram on the page, and the line does not repeat the diagram's own error |
| a bare `java` or `plantuml`, on Linux, macOS or Windows, trusted or with restricted reads | started from its absolute path found on the PATH (an absolute entry, and on Windows `.com` or `.exe`), never from the document's folder, with the workspace folder as working directory; a name found nowhere there gives the message that the executable was not found on PATH, and no process is started |
| a JAVA_HOME that is absolute and holds a java binary | it keeps precedence over the PATH for java |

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
- Method: test/core/render/plantUmlJarIncludes.test.ts S9 to S11 rows (each escaping form refused and its inside counterpart rendered; a file read again after a changed definition, the definition in a comment, the URL rows and the long hostile line; the chain, file-count, size and unreadable rows; the dot-folder and home-folder rows with restricted reads), test/core/render/plantUmlRenderer.test.ts (the PATH lookup with an injected environment and platform, the relative-path refusals, the include rules handed to the JAR) and test/core/render/plantUmlEngine.test.ts (the pipeline hands restricted reads to the renderer). The JAR semantics the check follows (comments, continuations, `!define`, `#` in a name, `!theme from`, `<img:>`) are taken from the security report, not proved here: a Verifier confirms them against a real JAR. Observed with Node 24 on Windows: a spawn without a shell does not search the working folder for a bare name, so the PATH lookup is a hardening, not a reproduced bypass; a `.cmd` or `.bat` on the PATH is never started.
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
