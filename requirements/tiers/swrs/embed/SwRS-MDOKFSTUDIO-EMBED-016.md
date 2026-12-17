---
type: SwRS
id: SwRS-MDOKFSTUDIO-EMBED-016
uuid: b3bacb51-0dd4-4315-a0b7-db96411fca81
title: "The host shares one render worker between Studios"
description: "When several Studios exist in one browser window, the host SHALL start
  one render worker with the first, share it one render at a time, keep it when one
  is disposed, and stop it with the last one or when the render in flight is aborted."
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
  title: The first Studio starts one worker and the others share it
- id: S2
  title: Renders of several Studios run one after the other, each answered to
    its own
- id: S3
  title: Disposing one Studio never stops the worker another uses
- id: S4
  title: An abort of the render in flight stops the worker and the next render
    starts a fresh one
- id: S5
  title: A worker that stops on its own fails only the render in flight
derived_by: []
implemented_in_files:
- src/host-web/webWorker.ts
tested_in_files:
- test/embed/loading.test.ts
- test/host-web/webWorker.test.ts
default_owner_email: gaetan@xeberon.net
---

## The host shares one render worker between Studios

### Normative behavior

When several Studios exist in one browser window, the host SHALL start one render worker with the
first, share it one render at a time, keep it when one is disposed, and stop it with the last one or
when the render in flight is aborted.

### Scenario S1 (nominal): The first Studio starts one worker and the others share it

- GIVEN a window with no Studio
- WHEN a first Studio is created, then a second
- THEN one render worker is started with the first and the second starts none, and both Studios render through it

### Scenario S2 (nominal): Renders of several Studios run one after the other, each answered to its own

- GIVEN two Studios that each number their renders from 1 and each have a render waiting
- WHEN the worker serves them
- THEN one render is in flight at a time, a file query of the worker goes to the Studio whose render is in flight, and the answer of a render goes only to the Studio that asked

### Scenario S3 (boundary): Disposing one Studio never stops the worker another uses

- GIVEN two Studios sharing the worker
- WHEN one is disposed, then the other
- THEN the worker keeps running after the first disposal, the other Studio still renders, and the worker stops with the last disposal

### Scenario S4 (failure): An abort of the render in flight stops the worker and the next render starts a fresh one

- GIVEN a render in flight on the worker and another Studio's render waiting
- WHEN the render in flight is aborted
- THEN that worker is stopped and a fresh one serves the waiting render, and aborting a render that only waits stops nothing

### Scenario S5 (failure): A worker that stops on its own fails only the render in flight

- GIVEN a render in flight and another Studio sharing the worker
- WHEN the worker reports an error
- THEN only the render in flight fails, the stopped worker is dropped and the other Studio is not told

### Verification notes

- Method: automated tests of the shared worker over a worker the test drives by hand and over the worker's own script served in the test process (`test/host-web/webWorker.test.ts`), with no browser.
- Criteria: each scenario above has a test that names it.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-EMBED-001](../../strs/embed/StRS-MDOKFSTUDIO-EMBED-001.md): A web application embeds the Studio and owns its text, mode and theme
<!-- okf:links:end -->
