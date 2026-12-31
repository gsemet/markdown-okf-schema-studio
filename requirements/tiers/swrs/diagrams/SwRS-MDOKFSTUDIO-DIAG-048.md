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
- src/core/render/plantUmlStrictReads.ts
tested_in_files:
- test/core/render/plantUmlFileReads.test.ts
- test/core/render/plantUmlJarIncludes.test.ts
- test/core/render/plantUmlRenderer.test.ts
default_owner_email: gaetan@xeberon.net
---

## The JAR pipeline refuses includes that leave the allowed folders

### Normative behavior

When a PlantUML diagram includes a file that leaves the folders the document may read, or that Markdown OKF Studio cannot check, Markdown OKF Studio SHALL start no process and show a message instead of the picture.

### Scenario S1 (refusal): Include leaves the workspace folder
- GIVEN a diagram with an include directive naming ../outside.puml, an absolute path into a sibling folder whose name starts with the workspace folder name, a symbolic link that points out of the folder, a file that itself includes such a path, or a path computed by a variable, or by a function other than the ones of S2
- WHEN the preview is rendered
- THEN no process is started for that diagram, which shows a message that the include is outside the workspace folder (or is computed and cannot be checked), and a warning is reported
- AND includes inside the folder, `http(s)` URLs and standard-library names are passed to the process unchanged

### Scenario S2 (refusal): An escaping read hidden from a plain line check
| Input | Outcome |
| --- | --- |
| an include behind a block comment, behind a line continuation, or after a lone CR, naming a file outside the workspace folder | no process is started, and the diagram shows the message that the include is outside the workspace folder |
| a `#` or a `?` in a folder name that climbs out (`dummy#1/../../x.puml`) | the same refusal: the name is read whole, cut only at the last `!` |
| a `!define` path (`!define UP ..`) used in an include, defined in the same file or in an included file read earlier | the same refusal |
| `%load_json("../x.json")`, `!theme name from ../dir` or `<img:../x.png>` | the same refusal; the JSON file and the image are checked, not read further |
| the same constructs naming a file inside the workspace folder | the diagram is rendered |
| `!includeurl`, or `!include`, `!import`, `!includesub`, `!include_many`, `!include_once` or `!includeurl` with no space before the name, quoted or not, naming a file outside the workspace folder | the same refusal; a file read by an include form is followed into its own includes |
| an image tag with a colon or a space after `<img`, naming a file outside the workspace folder directly or with `src=`, quoted or not, with or without `vspace`, `valign` or `{scale=N}`, or a tag that can be read in two ways | the same refusal when one reading leaves the folder; the image is checked, not read further |
| `sprite`, with or without a `$` before its name, naming an image or an archive entry outside the workspace folder | the same refusal; an archive is checked by the name before its last `~` |
| an image tag that starts inside another tag and names a file outside the workspace folder | the same refusal: each start is checked; a tag with too many starts before its end is refused as not checkable |
| those new forms naming a file inside the workspace folder or an `http(s)` URL; a `jar:` sprite, a sprite drawn in the diagram (with restricted reads too), a `<standard library>` name followed on its line by a block comment, `!includedef`, a longer word that only starts like a directive, `<image` or `img src=` in plain text | the diagram is rendered |
| those new forms with a computed path or a `file:` URL | refused with the message that the include is computed and cannot be checked |
| an included file read again after a `!define` changed a definition since it was read (`!include a.puml`, `!define P ..`, `!include a.puml`, with `!include P/x.puml` in `a.puml`) | the file is checked again with the new definitions: refused as outside, or as computed when the word was defined twice; a definition that no include uses refuses nothing |
| a `!define` inside a block comment, followed by the real one | not a definition: a harmless include is rendered; an include inside a comment is still checked |
| an `http://` or `https://` URL in an include, `!theme from`, `%load_json` or an image tag; an image name that starts with `http:` or `https:`; a `data:image` PNG or SVG in an image tag | passed through to the JAR; a `file:` URL is refused with the message that the include is computed and cannot be checked |
| any other scheme-like name (in an include, an `http:` or `https:` name with no `//` too), and any URL in `!import` or `sprite` | checked as the path PlantUML opens: refused as outside when it climbs out, as computed when it holds a `$variable` or a `%function()`, rendered when it stays inside |
| a `~` that hides a character of an image path, in any form of the image tag | read as written, with the character hidden, and without the `~` as in a heading: refused when one reading leaves the folder, so an image path that starts with `~/` is refused too |
| a name that starts with `~/` in an include directive other than `!import`, or in `!theme from` | the same refusal, always: PlantUML opens it from the home folder, even when the workspace has a folder named `~` |
| a name that starts with `::`, with or without a slash after it, in an include directive other than `!import`, or in `!theme from` | read from the folder PlantUML is started in, the workspace folder, and as the name it is written: refused when one reading leaves the folder, rendered when both stay inside |
| a definition read from a file that PlantUML may not open (`!includeurl`, a directive with no space, a `scheme:`, `::` or unclosed `<` name) | cannot make a path accepted: the paths are checked with these definitions and without them |
| a very long line of image tag starts, of any form, with no end of tag, a long run of `~`, or of spaces after a directive (`!includeurl` included) | checked in linear time |
| an include whose argument uses a `!define` with parameters, a `!definelong` or a word defined twice | refused with the message that the include is computed and cannot be checked, even when it would stay inside |
| one of the file reads outside the workspace folder listed by the cases of the file-read check (see the verification notes), in the diagram or in an included file | no process is started, and the diagram shows the message that the include is outside the workspace folder, is computed and cannot be checked, or could not be checked |
| a file read that the check finds and cannot follow, even when it would stay inside | no process is started, and the diagram shows the message that the include is computed and cannot be checked, or could not be checked |
| a path that holds a variable whose name the diagram builds (`%set_variable_value("$" + $name, ...)`) | refused with the message that the include is computed and cannot be checked; a path that no such name can change is checked as written |
| an include path that calls a function without parameters, defined once in the diagram, that only returns a written text | checked with that text in place of the call: refused as outside when it leaves the folder, rendered when it stays inside; refused with the message that the include is computed and cannot be checked when the text is in any doubt |
| ordinary diagrams with procedures, variables, loops, conditions and standard-library names, or with a library kept in the workspace that sets variables by names it builds, that read no file outside the folder | the diagram is rendered |
| the long hostile lines and texts of the file-read check | checked in linear time |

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
| a diagram nested too deeply for the check to follow | refused with the message that the includes could not be checked |

### Scenario S4 (refusal): The JAR for a file outside a workspace folder
| Input | Outcome |
| --- | --- |
| a document with restricted reads, an include in a dot-folder of its folder | refused with the message of the built-in engine (`PlantUML file <name> could not be read.`); the same include is read in a workspace folder |
| a document with restricted reads whose folder is the home folder, any include | refused with the same message; a diagram with no include is rendered |
| an absolute jarPath, a plain diagram | the diagram is rendered |

### Verification notes

- Method: test/core/render/plantUmlJarIncludes.test.ts (parent-segment and absolute sibling-prefix includes, symlink, nested and computed includes are refused with no process started; inside includes pass). Containment compares path segments after realpath. Verification of the JAR itself: with PlantUML 1.2026.8 its own ALLOWLIST check alone reads those two paths, which is why the extension checks first.
- Method: test/core/render/plantUmlJarIncludes.test.ts scenarios S2 to S4 (each escaping form refused and its inside counterpart rendered; a file read again after a changed definition, the definition in a comment, the URL rows and the long hostile line; the chain, file-count, size and unreadable rows; the dot-folder and home-folder rows with restricted reads), test/core/render/plantUmlRenderer.test.ts (the include rules handed to the JAR) and test/core/render/plantUmlEngine.test.ts (the pipeline hands restricted reads to the renderer). The JAR semantics the check follows (comments, continuations, !define, # in a name, !theme from, <img:>) are taken from the security report, not proved here: a Verifier confirms them against a real JAR.
- Method, the other forms that read a file (`!includeurl`, a directive with no space, `<img>` with a space or `src=`, `sprite`): test/core/render/plantUmlJarIncludes.test.ts shows each outside path refused and its inside, computed, URL and `file:` counterparts, the `scheme:` names checked as paths and the tag starts inside a tag; no process is started for the outside path of any of these forms. The forms come from the source of PlantUML 1.2026.8, and a run of its JAR outside the tests, which run no JAR, showed which of them it reads. With the PlantUML 1.2026.8 JAR, `!includeurl`, the unquoted includes with no space, the image forms and `sprite` are read; the quoted includes with no space and `!import` were not seen to read a file and are refused as a precaution.
- Method, names PlantUML reads in its own way (`~` in an image path, `~/` and `::` in an include): the same test file, from the same source; the tests run no JAR here either.
- Method, the file-read check: test/core/render/plantUmlFileReads.test.ts (each case refused with no process started, in the diagram and in an included file, in a workspace folder and with restricted reads, with its harmless counterpart rendered or listed as refused as a precaution; hostile texts; ordinary diagrams; the depth row of S3). The cases come from a reading of the source of PlantUML 1.2026.8, and the tests run no JAR: they show that the listed cases are refused, not that no other form exists. A step that the check knows and cannot follow refuses the diagram that reads through it, and a case that the source and a run on one platform cannot settle is refused as a precaution, not settled.
- Known limits: this is a check of the diagram's text that refuses what it finds and cannot follow; it is not a sandbox and not a guarantee, and PlantUML runs with the rights of the user. A read that the diagram assembles from text while it runs is not covered, nor is what a program started by PlantUML reads; other forms that the check does not know may exist. A standard library include or theme followed by a `'` note, or by a block comment closed on a later line, may be refused because of that text (a `%`, a `$` or a `..` path), or when reads are restricted in a broad folder.
- Criteria: no process starts for a diagram whose include leaves the allowed folders or cannot be checked; an include inside the folder, an `http(s)` URL and a standard-library name pass; the diagram shows the message.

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
