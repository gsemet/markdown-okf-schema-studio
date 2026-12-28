---
type: SwRS
id: SwRS-MDOKFSTUDIO-EDIT-114
uuid: 4dc25dab-e677-4fb3-9b65-7cb7cf56f4e6
title: "Pasted HTML never brings active content"
description: "When clipboard HTML is converted for a paste, Markdown OKF Studio SHALL
  drop its active and hidden content, read only a short list of attributes, and keep
  only the text of a link or image whose address is not safe."
project: markdown-okf-schema-studio
scope: editing
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-EDIT-016
scenarios:
- id: S1
  title: Scripts, styles, comments and hidden content are dropped
- id: S2
  title: Only a few attributes are read
- id: S3
  title: An unsafe address keeps only the text
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/paste/htmlToMarkdown.ts
tested_in_files:
- test/core/paste/htmlToMarkdown.holes.test.ts
- test/core/paste/htmlToMarkdown.test.ts
default_owner_email: gaetan@xeberon.net
---

## Pasted HTML never brings active content

### Normative behavior

When clipboard HTML is converted for a paste, Markdown OKF Studio SHALL drop its active and hidden content, read only a short list of attributes, and keep only the text of a link or image whose address is not safe.

### Scenario S1 (nominal): Scripts, styles, comments and hidden content are dropped
- GIVEN a script, a style and a paragraph with an onclick attribute, and a span with display none
- WHEN the HTML is converted
- THEN only the text of the paragraph is kept and the text of the hidden span is dropped

| Input | Outcome |
| --- | --- |
| script, style, head, iframe, object, embed, svg, math, form control, media or template element | dropped from the Markdown |
| comment | dropped from the Markdown |
| content hidden by the hidden attribute | dropped from the Markdown |
| content hidden by the style display none, visibility hidden or mso-hide all | dropped from the Markdown |

### Scenario S2 (nominal): Only a few attributes are read
- GIVEN a link with an href and a title, and a paragraph with an onclick attribute
- WHEN the HTML is converted
- THEN the href is used, the title is dropped and the onclick attribute has no effect on the Markdown

| Input | Outcome |
| --- | --- |
| attribute href, src, alt, class, style, colspan, rowspan, type, checked or start | read |
| any other attribute (an event attribute such as onclick, title) | dropped; no other attribute reaches the output |

### Scenario S3 (refusal): An unsafe address keeps only the text
- GIVEN a link to javascript:alert(1) with the text click, and an image with a data: address and alt text pic
- WHEN the HTML is converted
- THEN the text is click without a link, and the text is pic

| Address of the link or image | Outcome |
| --- | --- |
| http, https, mailto or tel address | accepted |
| fragment | accepted |
| relative path (without a scheme colon before its first slash) | accepted |
| any other scheme, such as javascript: | only the text is kept |
| address that holds a control character | only the text is kept |
| data: image | only its alternative text is kept |

### Verification notes
- Method: test/core/paste/htmlToMarkdown.test.ts, data-driven unit test T1 htmlToMarkdown, rows "web page: link, inline code, image as link, blockquote, script and onclick dropped" (script, style and onclick dropped, the href read and the title dropped) and "unsafe link and data image keep only their text, hidden content is dropped" (javascript link, data image, display none), and the row "no attribute but the few that are read changes the Markdown"
- Method: test/core/paste/htmlToMarkdown.holes.test.ts (the dropped element kinds, comments and every way of hiding; the accepted and refused addresses, the control character included)
- Criteria: The hidden rules are the hidden attribute and the styles display none, visibility hidden and mso-hide all. The attribute list is the one read by htmlToMarkdown; no other attribute reaches the output. A relative path without a scheme colon before its first slash is accepted.
- Details: the dropped elements are script, style, embedded, form control, media and template elements, comments and hidden content (scenario Scripts, styles, comments and hidden content are dropped).

### Related requirements
- SwRS-MDOKFSTUDIO-EDIT-113: the Markdown written for the elements and addresses that are kept.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-EDIT-016](../../strs/editing/StRS-MDOKFSTUDIO-EDIT-016.md): A writer pastes screenshots and rich text safely as Markdown
<!-- okf:links:end -->
