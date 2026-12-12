---
type: SwRS
id: SwRS-MDOKFSTUDIO-CORE-102
uuid: 8af00676-e87b-44ef-b206-b93db0066870
title: An image address comes from the application and is asked again once after
  a failure
description: When the page shows a local image or media, the web host SHALL ask
  the application for its address, and when the page reports that it failed to
  load SHALL ask once more for a fresh address, then leave the failure.
project: markdown-okf-schema-studio
scope: rendering-core
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-LIFE-025
scenarios:
- id: S1
  title: The address of an image comes from the application
- id: S2
  title: An address that is not http, https or data is no address
- id: S3
  title: A failed image is asked again once
- id: S4
  title: An address on a new origin widens the policy
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/host-web/webPanel.ts
tested_in_files:
- test/embed/rendering.test.ts
- test/host-web/hostBridgeInChromium.test.ts
- test/host-web/webFiles.test.ts
- test/host-web/webPanel.test.ts
default_owner_email: gaetan@xeberon.net
---

## An image address comes from the application and is asked again once after a failure

### Normative behavior

When the page shows a local image or media, the web host SHALL ask the application for its address, and when the page reports that it failed to load SHALL ask once more for a fresh address, then leave the failure.

### Scenario S1 (nominal): The address of an image comes from the application

- GIVEN a document with a local image
- WHEN the page is loaded
- THEN the application is asked once for the address of the image, and the page holds the address it gave

### Scenario S2 (boundary): An address that is not http, https or data is no address

- GIVEN an application that answers another scheme, null or a rejection
- WHEN the host asks for an address
- THEN the answer is no address and the image fails to load quietly

### Scenario S3 (failure): A failed image is asked again once

- GIVEN an image the page reports as failed
- WHEN the report reaches the host
- THEN the application is asked again for a fresh address which the page is given; a second failure of the same file is left

### Scenario S4 (boundary): An address on a new origin widens the policy

- GIVEN a fresh address on an origin the page's policy does not list
- WHEN the host gives it to the page
- THEN the page is loaded again with that origin in its policy, and the held message follows once it is ready

### Verification notes

- Method: automated tests of the web host over a recorded application and a frame that plays the page (`test/host-web/`), with no browser; the browser run is the Chromium tests of this batch.
- Criteria: each scenario above has a test that names it.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-LIFE-025](../../strs/lifecycle-sync/StRS-MDOKFSTUDIO-LIFE-025.md): Embed the Studio in a web application
<!-- okf:links:end -->
