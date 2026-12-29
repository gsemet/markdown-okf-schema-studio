---
type: SwRS
id: SwRS-MDOKFSTUDIO-GFM-003
uuid: 93d63231-240e-4a20-a067-c018f304c354
title: Right-to-left text aligns to the right edge of the column
description: When a paragraph, heading, list item, block quote or table cell
  holds text, Markdown OKF Studio SHALL give it an automatic text direction
  unless its author set a valid one, so that Hebrew or Arabic text aligns to the
  right edge and a list item leaves room for its bullet where its text starts.
project: markdown-okf-schema-studio
scope: gfm
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-PREVIEW-001
depends_on: []
scenarios:
- id: S1
  title: Text direction of a paragraph
- id: S2
  title: Block elements without a dir attribute
- id: S3
  title: Author dir attribute
- id: S4
  title: Bullet, number and box of a right-to-left item
- id: S5
  title: Code and the other blocks in right-to-left text
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/preview/styles/contentLayoutStyles.markers.ts
- src/core/preview/styles/tocStyles.ts
- src/core/security/html-sanitizer.ts
- src/core/security/textDirection.ts
- src/page/features/checkboxes.ts
tested_in_files:
- test/page/coreReq.direction.requirements.test.ts
- test/page/listDirectionInChromium.test.ts
- test/security/html-policy.test.ts
default_owner_email: gaetan@xeberon.net
---

## Right-to-left text aligns to the right edge of the column

### Normative behavior

When a paragraph, heading, list item, block quote or table cell holds text, Markdown OKF Studio SHALL give it an automatic text direction unless its author set a valid one, so that Hebrew or Arabic text aligns to the right edge and a list item leaves room for its bullet where its text starts.

### Scenario S1 (nominal): Text direction of a paragraph
- GIVEN a Hebrew paragraph, then an English paragraph
- WHEN they are shown
- THEN the Hebrew text ends at the right edge of the column
- AND the English text starts at the left edge

### Scenario S2 (nominal): Block elements without a dir attribute
| Input | Outcome |
| --- | --- |
| a heading, a paragraph, a list item, a block quote, a table header cell and a table data cell without dir, except as in the next row | each carries dir auto |
| the paragraph or heading that is the first element of a list item, with no text before it, without dir | gets no dir attribute, so the list item takes the direction of its text |
| a div without dir, outside a list item | gets no dir attribute |

### Scenario S3 (refusal): Author dir attribute
| Input | Outcome |
| --- | --- |
| paragraphs with dir rtl and dir RTL with a trailing space | both read dir rtl (lower case, without spaces) |
| a paragraph with dir evil | the attribute is gone and the diagnostic blocked-dir is recorded |

### Scenario S4 (nominal): Bullet, number and box of a right-to-left item
| Input | Outcome |
| --- | --- |
| a right-to-left item of a bulleted or numbered list | the bullet or number is on the right of the text, inside the column; the numbers keep their order |
| a right-to-left task or radio choice | the box or radio control is on the right of the text, inside the column, with a gap before the text; a click on the box changes its own source line |
| a right-to-left item in a right-to-left item | its marker is on the right and its text ends 2em further in than the text of its parent |
| a right-to-left item in a left-to-right item | its marker is on the right and its text ends where the text of a top-level item ends |
| a left-to-right item | its marker and the start of its text do not move; in a right-to-left item, its lines have less room on the right |
| an item of two paragraphs, or starting with a heading or bold text | the first letter that has a direction in its first paragraph or heading decides for the item; a later paragraph keeps its own direction |
| an item starting with an English word, or holding digits only | the item is left-to-right |
| a list in a block quote, or a raw HTML list | every marker stays inside the box of the list, on the side of the direction of its item |
| a right-to-left entry of a table of contents written in the page | its bullet is on the right, inside the column |
| a refused change of the box of a right-to-left task | the reason shown beside the box does not move the box to the other side |
| a list of the properties table | looks as a list whose items hold left-to-right text: its dash does not move |
| an exported HTML file | its bullets, numbers and boxes are on the same sides as in the preview |

### Scenario S5 (nominal): Code and the other blocks in right-to-left text
| Input | Outcome |
| --- | --- |
| a code block, table, formula, note, diagram, picture or raw HTML block in a list item that takes its direction from its first paragraph or heading | stays left-to-right and on the left of the item: code is painted left to right and table columns keep their order |
| a block of raw HTML without a class that holds text of its own, in such an item | follows the direction of that text |
| a nested list in such an item | takes the direction of the item, and each of its items its own |
| a block quote, a later paragraph or heading in such an item | follows its own text |
| a block with a dir written by its author | keeps it |
| an item that does not take its direction from a first paragraph or heading | its blocks get no dir from this rule |
| inline code, a formula or a code block in any right-to-left text | is painted left to right, so its punctuation stays in place |

### Verification notes
- Method: test/security/html-policy.test.ts, test "emits dir=auto on block elements and keeps only ltr, rtl and auto" (block elements without a dir attribute, author dir attribute)
- Method: test/page/coreReq.direction.requirements.test.ts, test "a Hebrew paragraph ends at the right edge of the column and an English one starts at the left" (text direction of a paragraph, measured in Chromium on the built preview page; skipped where no Chromium starts)
- Method: test/security/html-policy.test.ts, test "the first paragraph or heading of a list item gets no dir, so the item takes its direction" (block elements without a dir attribute)
- Method: test/page/listDirectionInChromium.test.ts, all its tests (bullet, number and box of a right-to-left item, the sides read from the painted pixels of the built preview page and of an exported file; code and the other blocks; skipped where no Chromium starts)
- Method: test/security/html-policy.test.ts, test "the other blocks of a list item that takes the direction of its text do not turn with it" (code and the other blocks in right-to-left text)
- Criteria: Every dir attribute of the sanitized page is ltr, rtl or auto; the diagnostic blocked-dir is recorded for an unknown value; the right-to-left text of a paragraph aligns to the right without a dir attribute written by the author; the marker of a list item is painted on the side where its text starts.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-PREVIEW-001](../../strs/preview/StRS-MDOKFSTUDIO-PREVIEW-001.md): A reader reads a faithful rendering of any document
<!-- okf:links:end -->
