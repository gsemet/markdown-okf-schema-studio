---
type: SwRS
id: SwRS-MDOKFSTUDIO-TRUST-011
uuid: 2370766a-3434-409b-a3f3-07432eac8603
title: No script of a document reaches the preview
description: "When the extension builds the page of a document, it SHALL have the
  sanitizer remove every script element of the document, inline or with a source,
  in every preview mode, and never keep a nonce attribute written by the document."
project: markdown-okf-schema-studio
scope: trust-security
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-TRUST-006
depends_on: []
scenarios:
- id: S1
  title: Script with a source in any preview
- id: S2
  title: Inline script and nonce attribute
- id: S3
  title: An attribute value or a comment cannot carry markup out
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/security/html-sanitizer.ts
- src/session/features/rendering.ts
- src/session/webview.ts
- src/session/webviewScripts.ts
tested_in_files:
- test/security/html-policy.test.ts
- test/security/trustReq.pageBuild.requirements.test.ts
default_owner_email: gaetan@xeberon.net
---

## Document scripts run only when trusted, from the roots, with the page nonce

### Normative behavior

When the extension builds the page of a document, it SHALL have the sanitizer remove every script element of the document, inline or with a source, in every preview, with full or restricted reads, and never keep a nonce attribute written by the document. The scripts of the preview itself are added by the host after sanitizing. The host's own insertions (the accessibility style, the toolbar, the status and the runtime scripts) SHALL sit at their place in the page (the end of the head, the start of the body, the end of the body); an attribute value or a comment of the document SHALL NOT move them or carry markup out of its element.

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

### Scenario S3 (boundary): An attribute value or a comment cannot carry markup out

| Input | Outcome |
| --- | --- |
| A document whose attribute value, comment or text holds `</head>`, `<body>`, `</body>` or `</html>` as text | The page built from it has the accessibility style at the end of the head, the toolbar at the start of the body and the runtime scripts at the end of the body, each once, and the text of the document stays where it was |
| A document whose attribute value holds `"><script>` or `-->` followed by markup | The characters stay inside their attribute or comment and no element comes out of them |
| A diagnostic whose text holds `$'`, `$&` or `` $` `` | The status markup is inserted as written, once, at the start of the body |

### Related requirements
- SwRS-MDOKFSTUDIO-DIAG-089: the JAR is disabled in Restricted Mode
- SwRS-MDOKFSTUDIO-DIAG-024: the built-in PlantUML engine starts no process
- SwRS-MDOKFSTUDIO-TRUST-036: the sanitizer removes active content and keeps the rest

### Verification notes
- Method: test/security/html-policy.test.ts (reduced previews remove external scripts while retaining contained media; trusted previews also remove scripts and the nonce attribute of the document) checks the scenarios. The host wiring in src/session/features/rendering.ts still passes the negated restricted-reads flag, which the sanitizer now ignores. The renderer already drops raw HTML scripts (SwRS-MDOKFSTUDIO-CORE-071), so this removal is a second wall.
- Method: test/security/trustReq.pageBuild.requirements.test.ts (an attribute value or a comment cannot carry markup out: the page is built from a document for each vector, an end tag as text in a code span or escaped included, then the style, the toolbar, the scripts and the status are searched in the built page; a diagnostic whose text holds `$'`, `$&` or `` $` `` is shown as written, once, at the start of the body; a normal page keeps each insertion at its place).
- Criteria: The page holds no script element written by the document, in any mode; the diagnostic blocked-script or blocked-inline-script is recorded; no nonce attribute written by the document remains.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-TRUST-006](../../strs/trust-security/StRS-MDOKFSTUDIO-TRUST-006.md): The preview runs no foreign code and unsafe HTML is made inert
<!-- okf:links:end -->
