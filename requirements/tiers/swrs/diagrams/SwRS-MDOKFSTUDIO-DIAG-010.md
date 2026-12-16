---
type: SwRS
id: SwRS-MDOKFSTUDIO-DIAG-010
uuid: 3a74fa1f-49b0-4383-b2f8-a131ab38faa9
title: "A PlantUML include is read through the host and refusals are shown"
description: "When a built-in diagram includes a local file, Markdown OKF Studio SHALL
  ask the host for the file, draw the diagram with the text returned, make no network
  request, and give the engine the reason once when the host refuses, stays silent
  or answers badly."
project: markdown-okf-schema-studio
scope: diagrams
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-DIAG-004
depends_on:
- SwRS-MDOKFSTUDIO-TRUST-016
scenarios:
- id: S1
  title: Nested include and diagram file include
- id: S2
  title: The from field of the request
- id: S3
  title: The host refuses an include
- id: S4
  title: Silence and malformed answers
- id: S5
  title: Malformed include requests are ignored
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/page/modules/hostRequests.ts
- src/page/modules/plantumlDiagram.ts
- src/page/modules/plantumlFileRequests.ts
- src/page/modules/plantumlPreview.ts
tested_in_files:
- test/page/modules/plantumlDiagram.test.ts
- test/page/modules/plantumlFileRequests.test.ts
- test/visual/scenarioDefinitions2.ts
default_owner_email: gaetan@xeberon.net
supersedes: []
---

## A PlantUML include is read through the host and refusals are shown

### Normative behavior

When a built-in diagram includes a local file, Markdown OKF Studio SHALL ask the host for the file, draw the diagram with the text returned, make no network request, and give the engine the reason once when the host refuses, stays silent or answers badly.

### Scenario S1 (nominal): Nested include and diagram file include
- GIVEN a diagram that includes a file which includes another file, and a {uml} diagram whose file includes a style file
- WHEN the diagram is drawn
- THEN the host is asked for the first file with from null and for the nested file with from equal to the id of the first, and the picture shows the nested content
- AND for the {uml} diagram the style file is asked with from equal to the id of the diagram file
- AND no network request is made

### Scenario S2 (boundary): The from field of the request
| Input | Outcome |
| --- | --- |
| a request with a string path and from set to a number | the host message carries from null |
| a request with from equal to an absolute path | the host message carries that path |
| a request for the diagram's own include | from is null |

### Scenario S3 (refusal): The host refuses an include
| Input | Outcome |
| --- | --- |
| a host answer ok false with a reason | the engine receives that reason once |
| a second answer for the same request | it is ignored and the engine still received the reason once |

### Scenario S4 (refusal): Silence and malformed answers
| Input | Outcome |
| --- | --- |
| no answer from the host for 10 seconds | the engine receives The editor did not answer. Try again. |
| an ok answer without a text | the engine receives the file name followed by could not be read |

### Scenario S5 (refusal): Malformed include requests are ignored
| Input | Outcome |
| --- | --- |
| a request whose path is not a string | no host message is sent and the request is not marked accepted |
| a file request dispatched without a respond function | it is ignored |
| a file request dispatched without a request object | it is ignored |

### Verification notes
- Method: test/page/modules/plantumlDiagram.test.ts (nested include and diagram file include)
- Method: test/visual/scenarioDefinitions2.ts, visual scenarios diagrams v15 and v16 (nested participant drawn)
- Method: test/page/modules/plantumlFileRequests.test.ts (from field, host refusal, repeated answer, silence and malformed answers, malformed requests)
- Criteria: Each file is requested once per render and drawn; each request ends in one reason or one file; from is a string or null; nothing malformed reaches the host.
- Detail: the page asks with a previewPlantUmlInclude message and waits 10 seconds for the answer; the directives are !include, !include_many, !include_once and !includesub.

### Known issues
- Known issue: The page without a connection to the editor answers with its own reason (see SwRS-MDOKFSTUDIO-DIAG-008).

### Related requirements
- SwRS-MDOKFSTUDIO-DIAG-008: unsupported directives never reach the host, and a page without a connection refuses files
- SwRS-MDOKFSTUDIO-DIAG-011: the host accepts only well-formed include requests
- SwRS-MDOKFSTUDIO-DIAG-013: where the host reads an include
- SwRS-MDOKFSTUDIO-DIAG-014: the include nesting, file count and size limits

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-DIAG-004](../../strs/diagrams/StRS-MDOKFSTUDIO-DIAG-004.md): A writer includes local files and PUML files in PlantUML diagrams
- Depends on:
  - [SwRS-MDOKFSTUDIO-TRUST-016](../trust/SwRS-MDOKFSTUDIO-TRUST-016.md): Every page request is answered once by its id and result type, or ends with a readable error
<!-- okf:links:end -->
