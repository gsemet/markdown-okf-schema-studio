---
type: SwRS
id: SwRS-MDOKFSTUDIO-TRUST-101
uuid: 32894da7-dc1d-4961-b905-86e9b39b5581
title: The embedded page is a sandboxed frame whose policy lists the image
  origins and no self
description: When the web host loads the page, it SHALL load it as the srcdoc of
  an iframe sandboxed with allow-scripts only, with a content policy that lists
  the origins of the image and media addresses the application gave, and no self
  origin.
project: markdown-okf-schema-studio
scope: trust-security
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-LIFE-025
scenarios:
- id: S1
  title: The page is a sandboxed frame
- id: S2
  title: Only the frame's own window is heard
- id: S3
  title: The policy lists the image origins and no self
- id: S4
  title: Unchecked messages are dropped
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/host-web/webPanel.ts
tested_in_files:
- test/embed/rendering.test.ts
- test/host-web/hostBridgeInChromium.test.ts
- test/host-web/webPanel.test.ts
default_owner_email: gaetan@xeberon.net
---

## The embedded page is a sandboxed frame whose policy lists the image origins and no self

### Normative behavior

When the web host loads the page, it SHALL load it as the srcdoc of an iframe sandboxed with allow-scripts only, with a content policy that lists the origins of the image and media addresses the application gave, and no self origin.

### Scenario S1 (nominal): The page is a sandboxed frame

- GIVEN a container
- WHEN the web host makes its frame
- THEN it is an iframe whose sandbox is allow-scripts alone, that holds the page as srcdoc and that is removed with the panel

### Scenario S2 (refusal): Only the frame's own window is heard

- GIVEN a message event of another window
- WHEN it reaches the application's window
- THEN the host does not take it

### Scenario S3 (nominal): The policy lists the image origins and no self

- GIVEN a page with local images whose addresses the application gave
- WHEN the panel loads the page
- THEN the policy of the page lists the origins of those addresses for images and media, keeps the other directives, and has no self origin

### Scenario S4 (refusal): Unchecked messages are dropped

- GIVEN frame data that is no envelope of the page's channel, a web-only message that fails its validator, or a state larger than the bound
- WHEN the frame posts it
- THEN nothing reaches the session or the host and the saved state is unchanged

### Verification notes

- Method: automated tests of the web host over a recorded application and a frame that plays the page (`test/host-web/`), with no browser; the browser run is the Chromium tests of this batch.
- Criteria: each scenario above has a test that names it.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-LIFE-025](../../strs/lifecycle-sync/StRS-MDOKFSTUDIO-LIFE-025.md): Embed the Studio in a web application
<!-- okf:links:end -->
