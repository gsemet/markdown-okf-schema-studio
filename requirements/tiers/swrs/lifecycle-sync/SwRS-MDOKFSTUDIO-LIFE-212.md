---
type: SwRS
id: SwRS-MDOKFSTUDIO-LIFE-212
uuid: bef7fd96-6433-418a-a62a-d27fffe75ff8
title: The package loads only a thin entry before the first createStudio
description: When a web application imports the embed package, the package SHALL
  load only its thin entry file until createStudio is first called, and SHALL
  create no frame, no worker and no listener at import time.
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

## The package loads only a thin entry before the first createStudio

### Normative behavior

When a web application imports the embed package, the package SHALL load only its thin entry file until createStudio is first called, and SHALL create no frame, no worker and no listener at import time.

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
- Criteria: each scenario above has a scenario of the sample proof that names it.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-LIFE-025](../../strs/lifecycle-sync/StRS-MDOKFSTUDIO-LIFE-025.md): Embed the Studio in a web application
<!-- okf:links:end -->
