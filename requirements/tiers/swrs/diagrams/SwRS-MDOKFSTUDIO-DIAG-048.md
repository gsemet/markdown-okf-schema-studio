---
type: SwRS
id: SwRS-MDOKFSTUDIO-DIAG-048
uuid: f7828665-e8d5-4fd8-ab53-35fabaeb04ee
title: "The JAR pipeline refuses includes that leave the allowed folders"
description: "When a PlantUML diagram includes a file that leaves the folders the
  document may read, or that Markdown OKF Studio cannot check, Markdown OKF Studio
  SHALL start no process and show a message instead of the picture."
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
- SwRS-MDOKFSTUDIO-DIAG-016
scenarios:
- id: S1
  title: Include leaves the workspace folder
- id: S2
  title: An escaping read hidden from a plain line check
- id: S3
  title: An include tree the check cannot read whole
- id: S4
  title: The JAR for a file outside a workspace folder
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/render/plantUmlIncludes.ts
tested_in_files:
- test/core/render/plantUmlJarIncludes.test.ts
- test/core/render/plantUmlRenderer.test.ts
default_owner_email: gaetan@xeberon.net
---

## The JAR pipeline refuses includes that leave the allowed folders

### Normative behavior

When a PlantUML diagram includes a file that leaves the folders the document may read, or that Markdown OKF Studio cannot check, Markdown OKF Studio SHALL start no process and show a message instead of the picture.

### Scenario S1 (refusal): Include leaves the workspace folder
- GIVEN a diagram with an include directive naming ../outside.puml, an absolute path into a sibling folder whose name starts with the workspace folder name, a symbolic link that points out of the folder, a file that itself includes such a path, or a path computed by a function or variable
- WHEN the preview is rendered
- THEN no process is started for that diagram, which shows a message that the include is outside the workspace folder (or is computed and cannot be checked), and a warning is reported
- AND includes inside the folder, URLs and standard-library names are passed to the process unchanged

### Scenario S2 (refusal): An escaping read hidden from a plain line check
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

### Scenario S3 (refusal): An include tree the check cannot read whole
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

### Scenario S4 (refusal): The JAR for a file outside a workspace folder
| Input | Outcome |
| --- | --- |
| a document with restricted reads, an include in a dot-folder of its folder | refused with the message of the built-in engine (`PlantUML file <name> could not be read.`); the same include is read in a workspace folder |
| a document with restricted reads whose folder is the home folder, any include | refused with the same message; a diagram with no include is rendered |
| an absolute jarPath, a plain diagram | the diagram is rendered |

### Verification notes

- Method: test/core/render/plantUmlJarIncludes.test.ts (parent-segment and absolute sibling-prefix includes, symlink, nested and computed includes are refused with no process started; inside includes pass). Containment compares path segments after realpath. Verification of the JAR itself: with PlantUML 1.2026.8 its own ALLOWLIST check alone reads those two paths, which is why the extension checks first.
- Method: test/core/render/plantUmlJarIncludes.test.ts scenarios S2 to S4 (each escaping form refused and its inside counterpart rendered; a file read again after a changed definition, the definition in a comment, the URL rows and the long hostile line; the chain, file-count, size and unreadable rows; the dot-folder and home-folder rows with restricted reads), test/core/render/plantUmlRenderer.test.ts (the include rules handed to the JAR) and test/core/render/plantUmlEngine.test.ts (the pipeline hands restricted reads to the renderer). The JAR semantics the check follows (comments, continuations, !define, # in a name, !theme from, <img:>) are taken from the security report, not proved here: a Verifier confirms them against a real JAR.
- Criteria: no process starts for a diagram whose include leaves the allowed folders or cannot be checked; an include inside the folder, a URL and a standard-library name pass; the diagram shows the message.

### Related requirements

- SwRS-MDOKFSTUDIO-DIAG-016: the JAR pipeline that runs the process
- SwRS-MDOKFSTUDIO-DIAG-013: the include rules of the built-in engine that a document with restricted reads follows

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-DIAG-003](../../strs/diagrams/StRS-MDOKFSTUDIO-DIAG-003.md): A writer renders PlantUML with an own JAR or command, safely bounded
- Depends on:
  - [SwRS-MDOKFSTUDIO-DIAG-007](SwRS-MDOKFSTUDIO-DIAG-007.md): The JAR setting chooses the PlantUML engine
- Relates to:
  - [SwRS-MDOKFSTUDIO-DIAG-016](SwRS-MDOKFSTUDIO-DIAG-016.md): The JAR pipeline runs one process per diagram, at most two at once
<!-- okf:links:end -->
