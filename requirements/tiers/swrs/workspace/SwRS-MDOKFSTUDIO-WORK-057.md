---
type: SwRS
id: SwRS-MDOKFSTUDIO-WORK-057
uuid: 313d0d5e-5de8-4f42-8498-acf3060fcd2a
title: Markdown OKF Studio stops a render that a newer edit supersedes
description: When a newer edit, a cancel or a closed preview supersedes a render
  in progress, Markdown OKF Studio SHALL stop that render.
project: markdown-okf-schema-studio
scope: workspace
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-WORK-003
annotation_exemption: false
exemption_reason:
relates_to:
- SwRS-MDOKFSTUDIO-WORK-004
scenarios:
- id: S1
  title: A superseded render stops
derived_by: []
implemented_in_files:
- src/core/render/renderPipeline.ts
tested_in_files:
- test/core/render/renderPipeline.test.ts
- test/node-services/renderWorker.test.ts
default_owner_email: gaetan@xeberon.net
---

## Markdown OKF Studio stops a render that a newer edit supersedes

### Normative behavior

When a newer edit, a cancel or a closed preview supersedes a render in progress, Markdown OKF Studio SHALL stop that render.

### Scenario S1 (boundary): A superseded render stops

| Input | Outcome |
| --- | --- |
| a render whose request is aborted while it runs (a newer edit, a cancel, the preview closed) | the render stops at once and rejects as canceled; the next render starts normally |
| a render waiting its turn whose request is aborted | the render rejects as canceled and never starts |
| a render whose request was aborted before it started | the render never starts |
| the extension stops while a render runs | the render rejects as canceled |

### Verification notes

- Method: the tests marked with this requirement in test/node-services/renderWorker.test.ts and test/core/render/renderPipeline.test.ts: a render whose request was already given up never starts, and an abort terminates the worker thread at once, also when that thread never answers the render (stub worker script).
- Criteria: the abort does not wait for the render and the next render starts a fresh worker thread.

### Related requirements

- SwRS-MDOKFSTUDIO-WORK-004: the render in a worker thread that never blocks the text editor

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-WORK-003](../../strs/workspace/StRS-MDOKFSTUDIO-WORK-003.md): A writer sees the preview update in place as the text changes
- Relates to:
  - [SwRS-MDOKFSTUDIO-WORK-004](SwRS-MDOKFSTUDIO-WORK-004.md): A long render or comment work never blocks the text editor
<!-- okf:links:end -->
