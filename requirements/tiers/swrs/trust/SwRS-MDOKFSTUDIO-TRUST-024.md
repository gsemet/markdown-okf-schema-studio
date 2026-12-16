---
type: SwRS
id: SwRS-MDOKFSTUDIO-TRUST-024
uuid: 02c0df7b-63d7-40ac-84c1-99656b72b523
title: The sanitizer records each removal without alerting the reader
description: When the sanitizer removes or rewrites a part of a page, Markdown
  OKF Studio SHALL record it as a diagnostic with a code, a message and the
  value on the record of the page, without showing it in the status area of the
  preview.
project: markdown-okf-schema-studio
scope: trust
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-TRUST-003
depends_on: []
relates_to:
- SwRS-MDOKFSTUDIO-TRUST-010
scenarios:
- id: S1
  title: Removals are recorded on the record of the page
- id: S2
  title: Removals are not shown to the reader
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/session/features/rendering.ts
tested_in_files:
- test/host/trustReq.requirements.test.ts
- test/session/readOnlyImagesSession.test.ts
default_owner_email: gaetan@xeberon.net
---

## The sanitizer records each removal without alerting the reader

### Normative behavior

When the sanitizer removes or rewrites a part of a page, Markdown OKF Studio SHALL record it as a diagnostic with a code, a message and the value on the record of the page, without showing it in the status area of the preview.

### Scenario S1 (nominal): Removals are recorded on the record of the page

- GIVEN a document whose HTML holds an iframe
- WHEN the preview renders
- THEN the record of the page holds the diagnostic blocked-active-element with its message
- GIVEN an image whose reference leaves the roots
- WHEN the preview renders
- THEN the record holds the diagnostic blocked-resource with the reference as its value (message Removed a resource outside staged output.)

### Scenario S2 (refusal): Removals are not shown to the reader

- GIVEN a document whose HTML holds an iframe or an image outside the roots
- WHEN the preview renders
- THEN the page and the status area show no trace of the removal
- GIVEN a document with a missing include
- WHEN the preview renders
- THEN the status area lists the render diagnostic

### Verification notes

- Method: Unit test test/session/readOnlyImagesSession.test.ts (the record of the page holds the removal of an iframe and of an image that leaves the roots) runs updatePreview on a stub manager with a rendered page that holds an iframe and an image outside the roots, and reads the diagnostics of the record with their messages and value. The rendered HTML is given by the test: the MyST pass drops a raw iframe of a Markdown source before the sanitizer (SwRS-MDOKFSTUDIO-PREVIEW-012).
- Method: Host harness test test/host/trustReq.requirements.test.ts (the status area lists render diagnostics and nothing the sanitizer or the policy removed) runs the extension host harness over a document with an image outside the roots and a missing include, and reads the status area of the assigned page (updatePreview in src/session/features/rendering.ts passes only the render diagnostics).
- Criteria: Every removal or rewrite adds one entry with a code, a message and, where there is one, a value; the status area lists render diagnostics only and the security diagnostics stay on the record of the page.

### Related requirements

- SwRS-MDOKFSTUDIO-TRUST-010: the sanitizer rewrites the links of a page and removes what it blocks

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-TRUST-003](../../strs/trust/StRS-MDOKFSTUDIO-TRUST-003.md): A reader or reviewer previews any document without running its code
- Relates to:
  - [SwRS-MDOKFSTUDIO-TRUST-010](SwRS-MDOKFSTUDIO-TRUST-010.md): The sanitizer keeps safe links and routes or removes the others
<!-- okf:links:end -->
