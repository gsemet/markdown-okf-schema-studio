---
type: SwRS
id: SwRS-MDOKFSTUDIO-TRUST-005
uuid: 2370766a-3434-409b-a3f3-07432eac8603
title: No script of a document reaches the preview
description: When Markdown OKF Studio builds the page of a document, Markdown
  OKF Studio SHALL have the sanitizer remove every script element of the
  document, inline or with a source, in every preview mode, and never keep a
  nonce attribute written by the document.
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
- SwRS-MDOKFSTUDIO-TRUST-023
scenarios:
- id: S1
  title: Script with a source in any preview
- id: S2
  title: Inline script and nonce attribute
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/security/html-sanitizer.ts
- src/session/features/rendering.ts
tested_in_files:
- test/security/html-policy.test.ts
default_owner_email: gaetan@xeberon.net
---

## No script of a document reaches the preview

### Normative behavior

When Markdown OKF Studio builds the page of a document, Markdown OKF Studio SHALL have the sanitizer remove every
script element of the document, inline or with a source, in every preview mode, and never keep a
nonce attribute written by the document.

### Scenario S1 (nominal): Script with a source in any preview

- GIVEN a script element whose source is a file inside the roots, in a preview with restricted reads or full reads, and an image inside the roots
- WHEN the page is built
- THEN the script element is gone with the diagnostic blocked-script and the image stays

### Scenario S2 (refusal): Inline script and nonce attribute

| Input | Outcome |
| --- | --- |
| A script element with no src attribute, also inside an SVG that holds a script element with code | The script is gone with the diagnostic blocked-inline-script |
| A script element with a source outside the roots | The script is gone with the diagnostic blocked-script |
| An element of the document that carries a nonce attribute | The attribute is removed with the diagnostic blocked-attribute |

### Verification notes
- Method: test/security/html-policy.test.ts (reduced previews remove external scripts while retaining contained media; trusted previews also remove scripts and the nonce attribute of the document) checks the scenarios. The host wiring in src/session/features/rendering.ts still passes the negated restricted-reads flag, which the sanitizer now ignores. The renderer already drops raw HTML scripts (SwRS-MDOKFSTUDIO-PREVIEW-012), so this removal is a second wall.
- Criteria: The page holds no script element written by the document, in any mode; the diagnostic blocked-script or blocked-inline-script is recorded; no nonce attribute written by the document remains.
- Criteria: The scripts of the preview itself are added by the host after sanitizing. The place of the host insertions is SwRS-MDOKFSTUDIO-TRUST-023.

### Related requirements
- SwRS-MDOKFSTUDIO-DIAG-017: the JAR is disabled in Restricted Mode
- SwRS-MDOKFSTUDIO-DIAG-007: the built-in PlantUML engine starts no process
- SwRS-MDOKFSTUDIO-TRUST-009: the sanitizer removes active content and keeps the rest

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-TRUST-003](../../strs/trust/StRS-MDOKFSTUDIO-TRUST-003.md): A reader or reviewer previews any document without running its code
- Relates to:
  - [SwRS-MDOKFSTUDIO-TRUST-023](SwRS-MDOKFSTUDIO-TRUST-023.md): The host insertions keep their place in the page
<!-- okf:links:end -->
