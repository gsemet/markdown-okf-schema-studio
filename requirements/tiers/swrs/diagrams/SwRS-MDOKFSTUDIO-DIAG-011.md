---
type: SwRS
id: SwRS-MDOKFSTUDIO-DIAG-011
uuid: f81ead29-a3bf-4060-9fe8-9ec9acf6ec03
title: "The host accepts only well-formed include requests"
description: "When the host receives an include request from the page, the host SHALL
  accept it only when its file name, origin and edit id are present, well formed and
  within their bounds."
project: markdown-okf-schema-studio
scope: diagrams
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-DIAG-004
depends_on:
- SwRS-MDOKFSTUDIO-TRUST-011
- SwRS-MDOKFSTUDIO-TRUST-016
scenarios:
- id: S1
  title: A well-formed include request
- id: S2
  title: A malformed include request
- id: S3
  title: Bounds of the fields
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/protocol/pageToHost.ts
tested_in_files:
- test/core/protocol/pageToHost.test.ts
default_owner_email: gaetan@xeberon.net
---

## The host accepts only well-formed include requests

### Normative behavior

When the host receives an include request from the page, the host SHALL accept it only when its file name, origin and edit id are present, well formed and within their bounds.

### Scenario S1 (nominal): A well-formed include request
- GIVEN a previewPlantUmlInclude message with a 4096-character name, from null and an edit id (see SwRS-MDOKFSTUDIO-TRUST-011 for the envelope)
- WHEN the host validates it
- THEN it is accepted
- AND the same message with from set to a non-empty file id is accepted

### Scenario S2 (refusal): A malformed include request
- GIVEN a previewPlantUmlInclude message with a blank name, a 4097-character name, a name that is not a string, an empty from, a from that is missing or not a string, or a missing or empty edit id
- WHEN the host validates it
- THEN it is refused, ignored like any value that is not a registered page message, and nothing changes on screen

### Scenario S3 (boundary): Bounds of the fields
| Input | Outcome |
| --- | --- |
| name of 4096 characters | accepted |
| name of 4097 characters | refused |
| name of two spaces | refused (blank) |
| name that is the number 3 | refused |
| from null | accepted (the including file is the document itself) |
| from a non-empty string of at most 4096 characters | accepted |
| from an empty string, undefined or the number 1 | refused |
| editId an empty string or missing | refused |
| editId a non-empty string of at most 100 characters | accepted; the host answers with previewPlantUmlIncludeResult carrying the same editId (see SwRS-MDOKFSTUDIO-TRUST-016) |

### Verification notes
- Method: test/core/protocol/pageToHost.test.ts `previewPlantUmlInclude carries a bounded file name, the including file id or null, and an edit id` (all scenarios).
- Method: test/core/protocol/pageToHost.test.ts `previewPlantUmlInclude accepts an edit id of 100 characters and a from of 4096; one character more is refused` (bounds of the fields: the edit id of 100 and 101 characters, a from of 4096 and 4097 characters).
- Criteria: Boundaries 4096 and 4097 (name and from) and 100 and 101 (edit id) behave as stated.
- Detail: the message is previewPlantUmlInclude; the file name has at most 4096 characters, and from is null or a non-empty string of at most 4096 characters.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-DIAG-004](../../strs/diagrams/StRS-MDOKFSTUDIO-DIAG-004.md): A writer includes local files and PUML files in PlantUML diagrams
- Depends on:
  - [SwRS-MDOKFSTUDIO-TRUST-011](../trust/SwRS-MDOKFSTUDIO-TRUST-011.md): Every page message has a registered type and a valid envelope before any handler runs
  - [SwRS-MDOKFSTUDIO-TRUST-016](../trust/SwRS-MDOKFSTUDIO-TRUST-016.md): Every page request is answered once by its id and result type, or ends with a readable error
<!-- okf:links:end -->
