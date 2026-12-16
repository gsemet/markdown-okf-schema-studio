---
type: SwRS
id: SwRS-MDOKFSTUDIO-TRUST-023
uuid: 93470a62-78d7-4275-aba1-3841d871c46f
title: The host insertions keep their place in the page
description: When Markdown OKF Studio builds the page of a document, Markdown
  OKF Studio SHALL keep each insertion of the host at its place in the page, so
  that an attribute value or a comment of the document cannot move it or carry
  markup out of its element.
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
- SwRS-MDOKFSTUDIO-TRUST-005
scenarios:
- id: S1
  title: An attribute value or a comment cannot carry markup out
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/session/webview.ts
- src/session/webviewScripts.ts
tested_in_files:
- test/security/trustReq.pageBuild.requirements.test.ts
default_owner_email: gaetan@xeberon.net
---

## The host insertions keep their place in the page

### Normative behavior

When Markdown OKF Studio builds the page of a document, Markdown OKF Studio SHALL keep each insertion of the host at its place in the page, so that an attribute value or a comment of the document cannot move it or carry markup out of its element.

### Scenario S1 (boundary): An attribute value or a comment cannot carry markup out

| Input | Outcome |
| --- | --- |
| A document whose attribute value, comment or text holds `</head>`, `<body>`, `</body>` or `</html>` as text | The page built from it has the accessibility style at the end of the head, the toolbar at the start of the body and the runtime scripts at the end of the body, each once, and the text of the document stays where it was |
| A document whose attribute value holds `"><script>` or `-->` followed by markup | The characters stay inside their attribute or comment and no element comes out of them |
| A diagnostic whose text holds `$'`, `$&` or `` $` `` | The status markup is inserted as written, once, at the start of the body |

### Verification notes

- Method: test/security/trustReq.pageBuild.requirements.test.ts (an attribute value or a comment cannot carry markup out: the page is built from a document for each vector, an end tag as text in a code span or escaped included, then the style, the toolbar, the scripts and the status are searched in the built page; a diagnostic whose text holds `$'`, `$&` or `` $` `` is shown as written, once, at the start of the body; a normal page keeps each insertion at its place).
- Criteria: The host insertions are the accessibility style, the toolbar, the status and the runtime scripts. Each sits once at its place: the style at the end of the head, the toolbar and the status at the start of the body, the scripts at the end of the body. The text of the document stays where it was.

### Related requirements

- SwRS-MDOKFSTUDIO-TRUST-005: the sanitizer removes every script element of the document

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-TRUST-003](../../strs/trust/StRS-MDOKFSTUDIO-TRUST-003.md): A reader or reviewer previews any document without running its code
- Relates to:
  - [SwRS-MDOKFSTUDIO-TRUST-005](SwRS-MDOKFSTUDIO-TRUST-005.md): No script of a document reaches the preview
<!-- okf:links:end -->
