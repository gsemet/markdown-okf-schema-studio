---
type: SwRS
id: SwRS-MDOKFSTUDIO-LIFE-209
uuid: 9edfa23a-2d6f-42a6-8189-64b7490e6f1c
title: Preferences are kept in the browser storage, or in memory when it refuses
description: When the Studio keeps a preference, it SHALL store it under its own
  key prefix in the browser storage, and SHALL keep it in memory for the life of
  the instance when the storage is missing or refuses.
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
  title: A preference is kept under the Studio's prefix
- id: S2
  title: A storage that refuses keeps the value in memory
- id: S3
  title: No storage, or a stored value that is no JSON
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/host-web/webPreferences.ts
tested_in_files:
- test/embed/links.test.ts
- test/host-web/hostBridgeInChromium.test.ts
- test/host-web/webPreferences.test.ts
default_owner_email: gaetan@xeberon.net
---

## Preferences are kept in the browser storage, or in memory when it refuses

### Normative behavior

When the Studio keeps a preference, it SHALL store it under its own key prefix in the browser storage, and SHALL keep it in memory for the life of the instance when the storage is missing or refuses.

### Scenario S1 (nominal): A preference is kept under the Studio's prefix

- GIVEN a browser storage that works
- WHEN the Studio stores a value and reads it back
- THEN the value is stored as JSON under a key that starts with the Studio's prefix, and no other key is read or written

### Scenario S2 (failure): A storage that refuses keeps the value in memory

- GIVEN a storage that throws when read or written
- WHEN the Studio stores a value and reads it back
- THEN the value is read back from memory for the life of the instance and nothing throws

### Scenario S3 (boundary): No storage, or a stored value that is no JSON

- GIVEN a browser with no storage, or a key holding text that is no JSON
- WHEN the Studio reads a value
- THEN the memory answers, or the value is absent, and the choice of the reader falls back to its default

### Verification notes

- Method: automated tests of the web host over a recorded application and a frame that plays the page (`test/host-web/`), with no browser; the browser run is the Chromium tests of this batch.
- Criteria: each scenario above has a test that names it.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-LIFE-025](../../strs/lifecycle-sync/StRS-MDOKFSTUDIO-LIFE-025.md): Embed the Studio in a web application
<!-- okf:links:end -->
