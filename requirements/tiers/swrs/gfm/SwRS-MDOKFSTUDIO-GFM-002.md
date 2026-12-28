---
type: SwRS
id: SwRS-MDOKFSTUDIO-GFM-002
uuid: 1fe02d1c-773a-4ec9-9067-767cfdd7228b
title: Long words, URLs, identifiers and CJK text wrap in the column
description: When a word, a URL, an inline code identifier or a Japanese,
  Chinese or Korean paragraph is longer than the available width, Markdown OKF
  Studio SHALL wrap it inside the column or pane, without horizontal overflow of
  the page.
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
  title: Words, URLs and identifiers
- id: S2
  title: CJK text
- id: S3
  title: Identifier as wide as the viewport
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/preview/styles/contentBlockStyles.markers.ts
- src/core/preview/styles/contentLayoutStyles.markers.ts
- src/core/preview/styles/tableStyles.markers.ts
tested_in_files:
- test/core/preview/previewStylesGutter.test.ts
- test/core/render/renderReq.renderingCore.requirements.test.ts
- test/page/gfmLayoutInChromium.test.ts
default_owner_email: gaetan@xeberon.net
supersedes: []
---

## Long words, URLs, identifiers and CJK text wrap in the column

### Normative behavior

When a word, a URL, an inline code identifier or a Japanese, Chinese or Korean paragraph is longer than the available width, Markdown OKF Studio SHALL wrap it inside the column or pane, without horizontal overflow of the page.

### Scenario S1 (nominal): Words, URLs and identifiers
| Input | Outcome |
| --- | --- |
| a 120-character word with no break opportunity at 900 px | wraps inside the column |
| the same word at 460 px | wraps inside the column |
| a paragraph holding a 200-character URL link | wraps inside the column |
| the pane narrowed to 460 px with that URL | the page has no horizontal overflow |
| a long identifier in inline code that exceeds the available width at 460 px | wraps inside the viewport |

### Scenario S2 (nominal): CJK text
| Input | Outcome |
| --- | --- |
| a Japanese paragraph at 900 px | wraps inside the pane |
| a Korean paragraph at 460 px | wraps inside the pane and no horizontal scrolling appears |

### Scenario S3 (boundary): Identifier as wide as the viewport
- GIVEN an inline code identifier exactly as wide as the viewport
- WHEN it is shown
- THEN it neither overflows nor wraps needlessly

### Verification notes
- Method: test/core/preview/previewStylesGutter.test.ts, test "K1: long words and bare URLs wrap inside text blocks, links and table cells" (words, URLs)
- Method: test/page/gfmLayoutInChromium.test.ts, a real Chromium page (an identifier as wide as its column stays on one line with no overflow, and wraps in a narrower column)
- Method: test/core/render/renderReq.renderingCore.requirements.test.ts, test "the content stylesheet lets paragraphs, including CJK text, wrap inside the pane" (CJK text)
- Criteria: No horizontal overflow from a long word, URL or identifier at 460 px; CJK paragraphs stay within the pane width; links are covered by the wrap rule.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-PREVIEW-001](../../strs/preview/StRS-MDOKFSTUDIO-PREVIEW-001.md): A reader reads a faithful rendering of any document
<!-- okf:links:end -->
