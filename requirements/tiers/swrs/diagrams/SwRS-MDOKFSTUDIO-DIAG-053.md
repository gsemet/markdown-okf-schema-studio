---
type: SwRS
id: SwRS-MDOKFSTUDIO-DIAG-053
uuid: 40e3767d-9d10-4d5c-9570-9ed952eee6b9
title: Served include files are watched and redraw their diagrams
description: When the host serves an include file, or refuses one that does not
  exist inside the allowed folders, it SHALL remember the canonical path of that
  file and, when the file changes on disk, tell the page with
  previewPlantUmlIncludesChanged so that the diagrams that read files are drawn
  again.
project: markdown-okf-schema-studio
scope: diagrams
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-DIAG-009
- StRS-MDOKFSTUDIO-DIAG-006
depends_on:
- SwRS-MDOKFSTUDIO-TRUST-059
- SwRS-MDOKFSTUDIO-BLOCK-041
scenarios:
- id: S1
  title: Served file and missing file are remembered
- id: S2
  title: Outside the folders
- id: S3
  title: "The engine is not the built-in one, or the file id is not the host's"
- id: S4
  title: A changed file tells the page
- id: S5
  title: Editor open
- id: S6
  title: Shape of previewPlantUmlIncludesChanged
- id: S7
  title: Only diagrams that read files are drawn again
- id: S8
  title: The include watch is bounded and cleared
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/render/diagramKindSteps.ts
- src/core/render/mystRenderer.ts
- src/core/render/plantUmlIncludes.ts
- src/page/modules/plantumlPreview.ts
- src/session/features/plantUml.ts
- src/session/features/rendering.ts
- src/session/hostEvents.ts
- src/session/previewManager.ts
tested_in_files:
- test/core/render/plantUmlFile.test.ts
- test/core/render/plantUmlIncludes.test.ts
- test/node-services/renderWorker.test.ts
- test/page/modules/plantumlDiagram.test.ts
- test/page/pageMessages.test.ts
- test/session/dependencyWatch.test.ts
- test/session/diagReq.plantuml.requirements.test.ts
default_owner_email: gaetan@xeberon.net
supersedes:
- SwRS-MDOKFSTUDIO-DIAG-045
- SwRS-MDOKFSTUDIO-DIAG-065
- SwRS-MDOKFSTUDIO-DIAG-066
- SwRS-MDOKFSTUDIO-DIAG-067
---

## Served include files are watched and redraw their diagrams

### Normative behavior

When the host serves an include file, or refuses one that does not exist inside the allowed folders, it SHALL remember the canonical path of that file and, when the file changes on disk, tell the page with previewPlantUmlIncludesChanged so that the diagrams that read files are drawn again.

### Scenario S1 (nominal): Served file and missing file are remembered
- GIVEN an include request that the host serves, and an include of a file that does not exist inside the allowed folders
- WHEN the host answers
- THEN the canonical path of the served file, and the candidate path of the missing one, are in the include watch

### Scenario S2 (refusal): Outside the folders
- GIVEN an include request for a path outside the allowed folders
- WHEN the host refuses it
- THEN nothing is remembered for it

### Scenario S3 (refusal): The engine is not the built-in one, or the file id is not the host's
- GIVEN a previewPlantUmlInclude request
- WHEN the Java engine is selected (useJar on, trusted or not), or the request names a `from` that is neither an id the host gave in an answer of this document nor an include base written by a render of this document that the preview applied, since the preview last followed another document
- THEN the host answers ok false and reads no file; a `from` of null (the document itself) and a `from` the host issued are served as before, and a render's include base is served

### Scenario S4 (nominal): A changed file tells the page
- GIVEN an include file remembered by the watch, the folder of which the preview watches from then on (see SwRS-MDOKFSTUDIO-LIFE-218)
- WHEN it changes on disk
- THEN the page receives previewPlantUmlIncludesChanged and draws the diagrams that read files again

### Scenario S5 (boundary): Editor open
- GIVEN an open block editor
- WHEN an included file changes
- THEN the message is sent after the editor closes (see SwRS-MDOKFSTUDIO-BLOCK-041)

### Scenario S6 (boundary): Shape of previewPlantUmlIncludesChanged
| Input | Outcome |
| --- | --- |
| { type: previewPlantUmlIncludesChanged, documentId } for the document the page shows | accepted; it carries no other field and the page draws again |
| The same type naming another document, or any other value that is not a registered host message | not handled by the page (see SwRS-MDOKFSTUDIO-TRUST-059, addressing by document) |

### Scenario S7 (nominal): Only diagrams that read files are drawn again
- GIVEN a diagram that includes a file and a diagram that includes none
- WHEN the includes-changed event reaches the page
- THEN the first diagram asks the host again and is drawn with the new file text, and the kept results that read files are forgotten

- GIVEN the diagram without includes
- WHEN the same event arrives
- THEN it keeps its picture and its kept result

### Scenario S8 (boundary): The include watch is bounded and cleared
| Input | Outcome |
| --- | --- |
| 1025 remembered files, the last one just remembered | the set holds 1024 and the first is gone |
| An old file remembered again when the limit is exceeded | an older untouched file is forgotten first (the set never exceeds 1024) |
| An include whose parent id or render base was dropped from the 1024 remembered ids | refused as an unissued id |
| The preview follows another document | the include watch, the issued file ids and the render bases are empty, so a file remembered for the earlier document that changes afterwards does not tell the page |
| A render applied again after its base was dropped | the base is remembered again and its includes are served |

### Known issues

- Known issue: the deferral of the message while an editor is open has no session test.
- Known issue: A render that writes more than 1024 distinct include bases keeps only its last 1024: the first ones are dropped again on every render, and their top-level includes are refused as unissued ids.

### Related requirements

- SwRS-MDOKFSTUDIO-DIAG-054: the resolver that reports the path to watch
- SwRS-MDOKFSTUDIO-DIAG-046: the include requests that the page redraws
- SwRS-MDOKFSTUDIO-DIAG-050: the include request that makes the host remember the path

### Verification notes

- Method: test/core/render/plantUmlIncludes.test.ts (the include watch remembers a bounded set of files: bound scenario; a missing file is refused and watched: remembered and outside-the-folders scenarios).
- Method: test/page/modules/plantumlDiagram.test.ts (after an included file changed, the diagrams that read files are drawn again from the host: redraw scenario, including the diagram without includes).
- Method: test/page/pageMessages.test.ts (host message acceptance, shape of previewPlantUmlIncludesChanged and addressing by document).
- Method: test/session/dependencyWatch.test.ts (a changed PlantUML include tells the page: the folder of a remembered include is watched, its change posts previewPlantUmlIncludesChanged once and renders nothing); the deferral while editing has no session test.
- Method: test/session/diagReq.plantuml.requirements.test.ts (`the include watch is emptied when the preview follows another document`: document switch row, the issued file ids and a render base included).
- Method: test/session/diagReq.plantuml.requirements.test.ts (`the includes of a {uml} file and of an included document's fence are served from the bases of the render`: a render's include base is served, an invented `from` is refused; the dropped base row and the applied-again row).
- Method: test/session/diagReq.plantuml.requirements.test.ts (`a show accepts the include bases of its render before it gives the page the content`: a render the preview applies adds its bases before the page can ask).
- Method: test/session/diagReq.plantuml.requirements.test.ts (`a render the preview drops, after a switch during the show, leaves no include base`: a render the preview does not apply adds none; document switch row).
- Method: test/core/render/plantUmlFile.test.ts (`a render lists the include bases it wrote: a {uml} file and the diagrams of an included document`: the bases a render writes; `raw HTML of the document adds no include base`: refusal scenario).
- Method: test/node-services/renderWorker.test.ts (`renders in a worker thread, with the output of the in-process render`: the include bases cross the render worker).
- Method: test/session/diagReq.plantuml.requirements.test.ts (`an include request is refused for the Java engine and for a file id the host never issued`: refusal scenario).
- Method: test/session/diagReq.plantuml.requirements.test.ts `the host remembers the canonical path of a served include and of a missing one, and nothing for a refused one` (served and missing file remembered by the canonical path the manager gives; outside the folders: nothing remembered).
- Criteria: Only served and allowed-missing paths are watched; watched changes notify the page once the editor is closed; only diagrams that read files are redrawn; size never exceeds 1024; no stale watch survives a switch; a `from` other than null is served only when the host gave it or an applied render wrote it as an include base.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-DIAG-009](../../strs/diagrams/StRS-MDOKFSTUDIO-DIAG-009.md): PlantUML diagrams use local include files and PUML files
  - [StRS-MDOKFSTUDIO-DIAG-006](../../strs/diagrams/StRS-MDOKFSTUDIO-DIAG-006.md): A writer reads PlantUML diagrams without any setup
- Depends on:
  - [SwRS-MDOKFSTUDIO-TRUST-059](../trust-security/SwRS-MDOKFSTUDIO-TRUST-059.md): The page accepts only registered host messages addressed to its render
  - [SwRS-MDOKFSTUDIO-BLOCK-041](../block-editing/SwRS-MDOKFSTUDIO-BLOCK-041.md): One edit at a time: an open editor blocks other edits, opens and refreshes
- Supersedes:
  - [SwRS-MDOKFSTUDIO-DIAG-045](SwRS-MDOKFSTUDIO-DIAG-045.md): A changed included file redraws the diagrams that read files
  - [SwRS-MDOKFSTUDIO-DIAG-065](SwRS-MDOKFSTUDIO-DIAG-065.md): A changed include file tells the page
  - [SwRS-MDOKFSTUDIO-DIAG-066](SwRS-MDOKFSTUDIO-DIAG-066.md): The include watch holds at most 1024 files
  - [SwRS-MDOKFSTUDIO-DIAG-067](SwRS-MDOKFSTUDIO-DIAG-067.md): The include watch is cleared when the preview follows another document
<!-- okf:links:end -->
