---
type: SwRS
id: SwRS-MDOKFSTUDIO-LIFE-213
uuid: 854e9719-a6e8-498c-a774-d81d5fcd141f
title: Each engine is a chunk of its own, loaded on need and shared by instances
description: When a web application is built with Vite against the embed
  package, the package SHALL give each engine (Mermaid, Vega, PlantUML, draw.io,
  Excalidraw, the KaTeX styles) a chunk of its own, requested only for a
  document that needs it and once for all the instances of the page.
project: markdown-okf-schema-studio
scope: lifecycle-sync
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-LIFE-025
annotation_exemption: false
exemption_reason:
scenarios:
- id: S1
  title: A document with every engine requests each chunk once
- id: S2
  title: Two instances share each chunk
- id: S3
  title: A text-only document requests no engine chunk
derived_by: []
implemented_in_files:
- scripts/embed-package.mjs
tested_in_files:
- test/embed/loading.test.ts
- test/embed/rendering.test.ts
default_owner_email: gaetan@xeberon.net
---

## Each engine is a chunk of its own, loaded on need and shared by instances

### Normative behavior

When a web application is built with Vite against the embed package, the package SHALL give each engine (Mermaid, Vega, PlantUML, draw.io, Excalidraw, the KaTeX styles) a chunk of its own, requested only for a document that needs it and once for all the instances of the page.

### Scenario S1 (nominal): A document with every engine requests each chunk once

- GIVEN a document with a formula, Mermaid, PlantUML, draw.io and Excalidraw figures
- WHEN the page shows it
- THEN each of the KaTeX styles, Mermaid, PlantUML, draw.io and Excalidraw chunks is requested once and the Vega chunk is not requested

### Scenario S2 (boundary): Two instances share each chunk

- GIVEN two Studios on one page showing that document
- WHEN both are created
- THEN each engine chunk, the host chunk and the worker text are requested once for the two

### Scenario S3 (boundary): A text-only document requests no engine chunk

- GIVEN a document with no figure and no formula
- WHEN it is shown
- THEN no engine chunk and no KaTeX styles chunk is requested

### Verification notes

- Method: automated tests: a Chromium page built by Vite over the packed package, with the network log read (`test/embed/rendering.test.ts` scenario 3, `test/embed/loading.test.ts` scenarios 2 and 12).
- Criteria: each scenario above has a scenario of the sample proof that names it.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-LIFE-025](../../strs/lifecycle-sync/StRS-MDOKFSTUDIO-LIFE-025.md): Embed the Studio in a web application
<!-- okf:links:end -->
