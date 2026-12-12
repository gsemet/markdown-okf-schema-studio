---
type: SwRS
id: SwRS-MDOKFSTUDIO-LIFE-207
uuid: 97e1695d-95a5-4218-9138-f243e444cab8
title: dispose reports the last text and ends, or fails and keeps the Studio
description: When the application disposes a Studio, the Studio SHALL write the
  text being edited and report the final text, then release everything it holds
  and resolve, and when the text cannot be written within the flush bound it
  SHALL reject and stay usable.
project: markdown-okf-schema-studio
scope: lifecycle-sync
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-LIFE-025
scenarios:
- id: S1
  title: Dispose reports the last text and removes the Studio
- id: S2
  title: A flush that does not finish rejects and keeps the Studio
- id: S3
  title: Calls during and after a dispose
- id: S4
  title: A new Studio can follow a disposed one
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/host-web/webStudio.ts
tested_in_files:
- test/embed/editing.test.ts
- test/host-web/webStudio.test.ts
default_owner_email: gaetan@xeberon.net
---

## dispose reports the last text and ends, or fails and keeps the Studio

### Normative behavior

When the application disposes a Studio, the Studio SHALL write the text being edited and report the final text, then release everything it holds and resolve, and when the text cannot be written within the flush bound it SHALL reject and stay usable.

### Scenario S1 (nominal): Dispose reports the last text and removes the Studio

- GIVEN a Studio with a text the page has typed
- WHEN dispose is called
- THEN the typed text is written and reported through onChange first, then the frame, the listeners and the session are removed and the promise resolves

### Scenario S2 (failure): A flush that does not finish rejects and keeps the Studio

- GIVEN a page that does not answer within the flush bound
- WHEN dispose is called
- THEN it rejects with a message that says the text could not be written, and the instance still answers setText, setMode and dispose

### Scenario S3 (boundary): Calls during and after a dispose

- GIVEN a Studio being disposed
- WHEN dispose is called again, then after it resolved every method is called
- THEN the second call returns the same promise; after it resolved, dispose resolves at once and the other methods do nothing

### Scenario S4 (nominal): A new Studio can follow a disposed one

- GIVEN a container whose Studio was disposed
- WHEN createStudio is called again with the same container
- THEN a new frame shows the document and the old one is gone

### Verification notes

- Method: automated tests of the web host over a recorded application and a frame that plays the page (`test/host-web/`), with no browser; the browser run is the Chromium tests of this batch.
- Criteria: each scenario above has a test that names it.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-LIFE-025](../../strs/lifecycle-sync/StRS-MDOKFSTUDIO-LIFE-025.md): Embed the Studio in a web application
<!-- okf:links:end -->
