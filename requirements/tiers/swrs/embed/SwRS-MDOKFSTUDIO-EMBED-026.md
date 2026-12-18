---
type: SwRS
id: SwRS-MDOKFSTUDIO-EMBED-026
uuid: 53c9ad7e-d0c1-4fd6-8c28-a358fd1a8830
title: An image comment names the image by its file, not by its address
description: When the page of the web host sends a comment on a picture whose
  address is one the application gave, the web host SHALL give the session the
  placeholder address of that picture's file, with the suffix of the address
  kept, so that the comment is created or its frames are changed.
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
relates_to:
- SwRS-MDOKFSTUDIO-EMBED-001
scenarios:
- id: S1
  title: A comment on frames of a picture is created with the file's address
- id: S2
  title: The frames of a picture comment are changed with the file's address
- id: S3
  title: An address the panel did not give is forwarded as written
derived_by: []
implemented_in_files:
- src/host-web/webPanel.ts
tested_in_files:
- test/host-web/webPanel.test.ts
- test/host-web/webStudio.test.ts
default_owner_email: gaetan@xeberon.net
---

## An image comment names the image by its file, not by its address

### Normative behavior

When the page of the web host sends a comment on a picture whose address is one the application gave, the web host SHALL give the session the placeholder address of that picture's file, with the suffix of the address kept, so that the comment is created or its frames are changed.

### Scenario S1 (nominal): A comment on frames of a picture is created with the file's address

- GIVEN a web Studio in read-write mode whose application gives `https://cdn.test/a.png?sig=1` for the file `a.png`, and a page that shows that picture
- WHEN the page sends a create message with an image target whose `src` is `https://cdn.test/a.png?sig=1`, or `https://cdn.test/a.png?sig=1#dark`
- THEN the session receives a copy of the message whose target `src` is the placeholder address of `a.png` (followed by `#dark` in the second case), the comment is saved with `a.png` as the source writes it, and the page is not answered "The document changed meanwhile"

### Scenario S2 (nominal): The frames of a picture comment are changed with the file's address

- GIVEN the same Studio, a thread on a picture of `a.png`, and a fresh address `https://cdn.test/a.png?sig=2` the application gave after the first one failed
- WHEN the page sends a retarget message with an image target whose `src` is the first or the fresh address
- THEN the session receives a copy of the message whose target `src` is the placeholder address of `a.png`, and the thread's target holds the new frames

### Scenario S3 (boundary): An address the panel did not give is forwarded as written

- GIVEN a create or retarget message whose image target has a `data:` address, an address the panel did not give, no `src` (an inline SVG picture), or is no image target
- WHEN the web host receives it
- THEN the session receives the message unchanged, and the object the frame posted is never modified

### Verification notes

- Method: test/host-web/webStudio.test.ts drives the Studio through a create then a retarget with the application's address; test/host-web/webPanel.test.ts checks the message the session receives for each case.
- Criteria: the create and the retarget are saved with an address the application gave; a message with another address is forwarded as written.

### Related requirements

- SwRS-MDOKFSTUDIO-EMBED-001: the host asks the application for image addresses

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-EMBED-001](../../strs/embed/StRS-MDOKFSTUDIO-EMBED-001.md): A web application embeds the Studio and owns its text, mode and theme
- Relates to:
  - [SwRS-MDOKFSTUDIO-EMBED-001](SwRS-MDOKFSTUDIO-EMBED-001.md): The host asks the application for image addresses
<!-- okf:links:end -->
