---
type: SwRS
id: SwRS-MDOKFSTUDIO-DIAG-024
uuid: 252787a3-581f-43a9-9e8b-20674244fbb3
title: "SVG blocks are drawn inline after the sanitizer rebuilt them"
description: "When a document holds an svg fence or a raw svg element that fills a
  whole block, Markdown OKF Studio SHALL draw it inline as a picture rebuilt from
  an allow-list of drawing elements and attributes, and draw an svg element inside
  a sentence, comment, math block, code block or raw HTML table as nothing."
project: MDOKFSTUDIO
scope: diagrams
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-DIAG-005
scenarios:
- id: S1
  title: A fence and a raw block are pictures
- id: S2
  title: Active content and shared ids
- id: S3
  title: Inline svg and unreadable source
- id: S4
  title: A deeply nested picture
- id: S5
  title: A style value with a very long run of spaces
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/render/svgPictures.ts
- src/core/security/svgSanitizer.ts
tested_in_files:
- test/core/render/svgRendering.test.ts
- test/page/svgBreakout.test.ts
- test/security/svgSanitizer.test.ts
- test/security/trustReq.pageBuild.requirements.test.ts
- test/visual/svgPictureScenarios.ts
default_owner_email: gaetan@xeberon.net
---

## SVG blocks are drawn inline after the sanitizer rebuilt them

### Normative behavior

When a document holds an svg fence or a raw svg element that fills a whole block, Markdown OKF Studio SHALL draw it inline as a picture rebuilt from an allow-list of drawing elements and attributes, and draw an svg element inside a sentence, comment, math block, code block or raw HTML table as nothing.

### Scenario S1 (nominal): A fence and a raw block are pictures

- GIVEN a document with an svg fence and, after a blank line, a raw svg element that holds its whole block (one line or several)
- WHEN the preview renders it
- THEN each is one figure of the class myst-svg-figure that holds one svg element with its viewBox and declared width, carries the data-line of its first line and the data-end-line of its last line, and no code block is left

### Scenario S2 (refusal): Active content and shared ids

- GIVEN an svg with a script element, an on-handler, a foreignObject, a link to an https page, a style element, a use that points at another file, a javascript: or data: URL and a gradient whose id another picture also uses, an image-set() or src() value, and a use or url() that points at an id of another picture or of the page
- WHEN the preview renders it
- THEN none of these reaches the page, the render carries one warning that names what was removed, and each picture keeps its own ids with every url(#id) and href="#id" reference renamed with them

### Scenario S3 (boundary): Inline svg and unreadable source

- GIVEN an svg element inside a sentence, and an svg fence that holds no svg element
- WHEN the preview renders them
- THEN the first draws nothing and the second stays a code block with one warning

| Input | Outcome |
| --- | --- |
| svg fence | one picture |
| raw svg that starts a block after a blank line and ends its last line | one picture |
| svg inside a sentence | nothing |
| svg inside a code block or a fence | the code, unchanged |
| svg inside an html comment, a $$ math block or a raw html table | left as it is (the comment stays one comment); a table cell drops it |
| a `<!--` or `$$` inside a sentence or a code span, before a raw svg block or a code block | opens nothing: the later picture is drawn, the code block keeps its text |
| an author's aria-label (any text, parentheses included) | kept as written |
| a document comment that looks like a picture placeholder | stays a comment; the placeholder holds a per-render random token |
| svg left unclosed | not a picture; the scan stops at the next fence or after 2000 lines |

### Scenario S4 (boundary): A deeply nested picture

- GIVEN an svg fence of 20,000 nested `g` elements, or a picture nested less than 250 levels deep
- WHEN the preview renders
- THEN the document renders and the deep picture is cut where the page cuts nesting deeper than 256 levels, with its marker; the shallow picture renders as before, warnings included

| Input | Outcome |
| --- | --- |
| An svg fence of 20,000 nested `g` elements (under the 400,000-character limit) | The document renders; the picture is cut where the page cuts nesting deeper than 256 levels, with its marker |
| A picture nested less than 250 levels deep | Rendered as today, warnings included |

### Scenario S5 (boundary): A style value with a very long run of spaces

- GIVEN an svg element with a style declaration whose value holds a very long run of spaces, and another that ends with `!important` after white space
- WHEN the preview renders it
- THEN the picture is read without waiting, the `!important` is removed whatever its case and the white space before it, and a value that is over 4,000 characters without it is refused and listed

| Input | Outcome |
| --- | --- |
| A value ending with `!important` in any case, after nothing, spaces, tabs or line breaks | The `!important` and the white space before it are removed |
| A value ending with `! important` | Kept as written |
| A value over 4,000 characters only through the spaces before `!important` | Accepted |
| A value holding 200,000 spaces between two letters | Refused and listed as `style: <property>`, without waiting |

### Verification notes

- Method: test/security/svgSanitizer.test.ts (20,000 nested groups cut at 256 levels, a 200-level picture kept whole with its reference renamed, a removal below the cut still reported, 3,000 nested tspans in a title); test/security/trustReq.pageBuild.requirements.test.ts (the page of a 20,000-deep picture holds the depth marker)
- Method: test/security/svgSanitizer.test.ts (one case per hostile input, id renaming, text-only title and desc)
- Method: test/security/svgSanitizer.test.ts (`!important is removed from a style value in any case, whatever white space comes before it`, `a value longer than 4,000 characters only through the spaces before !important is accepted`, `a style value with a very long run of spaces is refused and listed, without waiting`, `removing !important gives what the former expression gave`)
- Method: test/core/render/svgRendering.test.ts (fence, raw block, inline svg, hostile picture, two pictures with the same ids, unreadable source)
- Method: test/page/svgBreakout.test.ts (Auto breaks out a picture wider than the column, keeps a narrower one and one sized in %)
- Method: the visual scenarios diagrams/v19 to v21 (pictures drawn in Cream, White and Dark)
- Criteria: A picture is rebuilt from the allow-list; nothing that runs script, loads a resource or restyles the page survives; ids never collide.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-DIAG-005](../../strs/diagrams/StRS-MDOKFSTUDIO-DIAG-005.md): A writer reads charts and drawings in the page
<!-- okf:links:end -->
