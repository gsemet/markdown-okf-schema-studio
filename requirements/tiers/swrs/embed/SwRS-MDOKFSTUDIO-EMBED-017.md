---
type: SwRS
id: SwRS-MDOKFSTUDIO-EMBED-017
uuid: bef7fd96-6433-418a-a62a-d27fffe75ff8
title: "Markdown OKF Studio loads only a thin entry until first use"
description: "When a web application imports the embed package, Markdown OKF Studio
  SHALL load only the thin entry file until the web application first creates a Studio,
  creating no frame, no worker and no listener at import time."
project: markdown-okf-schema-studio
scope: embed
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-EMBED-001
annotation_exemption: false
exemption_reason:
scenarios:
- id: S1
  title: Importing the package downloads only the thin entry
- id: S2
  title: The first createStudio loads the host and the worker once
derived_by: []
implemented_in_files:
- src/host-web/index.ts
tested_in_files:
- test/embed/loading.test.ts
default_owner_email: gaetan@xeberon.net
---

## Markdown OKF Studio loads only a thin entry until first use

### Normative behavior

When a web application imports the embed package, Markdown OKF Studio SHALL load only the thin entry
file until the web application first creates a Studio, creating no frame, no worker and no
listener at import time.

### Scenario S1 (nominal): Importing the package downloads only the thin entry

- GIVEN a web application built by Vite that imports the package and has not called createStudio
- WHEN the page is loaded
- THEN the requests hold only the application's own chunks, which include the thin entry (no host, session, core, engine or worker file), and the page has no frame and no worker

### Scenario S2 (nominal): The first createStudio loads the host and the worker once

- GIVEN the same page
- WHEN createStudio is called
- THEN the web host, session and core chunk and the render worker text are requested once, and no engine chunk is requested for a text-only document

### Verification notes

- Method: automated tests: a Chromium page built by Vite over the packed package, with the network log read (`test/embed/loading.test.ts`, scenarios 1 and 2).
- Entry point: `createStudio` is the call that first creates the Studio.
- Criteria: each scenario above has a scenario of the sample proof that names it.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-EMBED-001](../../strs/embed/StRS-MDOKFSTUDIO-EMBED-001.md): A web application embeds the Studio and owns its text, mode and theme
<!-- okf:links:end -->
