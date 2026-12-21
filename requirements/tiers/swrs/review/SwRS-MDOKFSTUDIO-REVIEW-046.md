---
type: SwRS
id: SwRS-MDOKFSTUDIO-REVIEW-046
uuid: 0026502d-f1e3-4421-b5cb-fb4075885677
title: A new thread is written around its passage without changing the page
description: When Markdown OKF Studio writes a new thread, Markdown OKF Studio
  SHALL place its two markers around the passage and its thread block below the
  top-level block so that the rendered page differs only by the hidden marker
  elements, and refuse when no placement keeps the page.
project: markdown-okf-schema-studio
scope: review
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-REVIEW-002
- StRS-MDOKFSTUDIO-REVIEW-005
scenarios:
- id: S1
  title: Inline markers around a passage
- id: S2
  title: An end in a construct, or that takes no inline marker
- id: S3
  title: Several blocks and the place of the thread block
- id: S4
  title: The rendered page does not change
- id: S5
  title: No placement
- id: S6
  title: What the page tells about a selection
- id: S7
  title: Markers and thread blocks render hidden
- id: S8
  title: A passage of a code block
- id: S9
  title: A comment on a picture
- id: S10
  title: Every other thread is preserved
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/comments/inFilePlacement.ts
- src/core/comments/inFileSameThreads.ts
- src/core/comments/inFileSource.ts
- src/core/comments/inFileThreads.ts
- src/core/mapping/rawCopyAlignment.ts
- src/core/mapping/rawCopyInline.ts
- src/core/preview/styles/contentLayoutStyles.ts
- src/core/render/commentMarkers.ts
- src/core/render/mystNormalize.ts
- src/core/render/mystRawHtml.ts
- src/page/modules/commentPlacements.ts
- src/page/modules/commentPlan.ts
- src/page/modules/firstBlockMark.ts
tested_in_files:
- test/core/comments/codeTarget.test.ts
- test/core/comments/consecutiveThreads.test.ts
- test/core/comments/imageTarget.test.ts
- test/core/comments/inFilePlacement.test.ts
- test/core/render/commentMarkers.test.ts
- test/integration/consecutiveComments.test.ts
- test/page/commentInContainerInChromium.test.ts
- test/page/firstBlockInChromium.test.ts
- test/page/modules/commentCompose.test.ts
- test/page/modules/commentDocumentThreads.test.ts
- test/page/modules/firstBlockMark.test.ts
- test/page/modules/markdownTable.test.ts
default_owner_email: gaetan@xeberon.net
---

## A new thread is written around its passage without changing the page

### Normative behavior

When Markdown OKF Studio writes a new thread, Markdown OKF Studio SHALL place its two markers around the passage and
its thread block below the top-level block so that the rendered page differs only by the hidden
marker elements, and refuse when no placement keeps the page.

### Scenario S1 (nominal): Inline markers around a passage

| Selected passage | Outcome |
| --- | --- |
| Words in the middle of a paragraph | The start marker is before the first selected character, the end marker after the last one |
| The start of a paragraph | The paragraph still renders as a paragraph and both markers are written |
| A passage that starts at the start of a later line of a paragraph | The start marker is at the end of the line before it |
| A passage that crosses an emphasis or strong boundary, or sits in link text, a heading, a list item, a quote or an admonition | The markers surround it and the page is unchanged |
| Words of a cell of a pipe table (in a `table` directive too) or of a `list-table` cell | The markers surround those words in the cell; a passage over several cells has its start in the first and its end in the last |
| Words of a line after the first of a list item in a loose list | The markers surround those words |
| A passage that starts at the first character of a list item, a table row or the first line of an admonition or alert (an ATX heading is the exception, next row) | The start marker is at the end of the last line of text before it, before the trailing spaces or backslash of that line (the header row for the first body row of a table, the title line of a titled admonition, the line before the container otherwise), or on a line of its own before the first block of the document or inside the item before, after its closing fence |
| A passage that starts at the first character of an ATX heading's text (the whole heading selected included), at top level, in a quote, a list item or an admonition, or as the first line of the document | The start marker is right after the `#` marks and the space (`## <!-- COMMENT:t_x:start -->Title<!-- COMMENT:t_x:end -->`) and the line before the heading is unchanged; the heading content is inline, so no marker line or end-of-previous-line place is used. A start earlier (in the paragraph before) or in the middle of the heading keeps its start at that character. A setext heading keeps the rule of the row above |
| Such a passage right after a comment thread block (the line before is the end of a thread block) | The start marker is on a line of its own before the block, never on the block's line (S10) |
| The highlight of such a passage | It covers exactly the selected text: the line break after a start marker that ends the line before and the title the renderer makes for an untitled admonition or alert are never highlighted |
| Such a passage after a list item that ends in a literal backslash, which the page shows (`- one\` then `- two words`) | The start marker is before that backslash, and the highlight also takes it (known limit) |
| A web address that touches the text before it, which the page shows as text and not as a link, such as `https://example.com/x` in `See ab_https://example.com/x now` | A marker beside the address would turn it into a link, so the start marker is before its underscores (the highlight takes `_https://example.com/x`), or before the whole word where there is none (`abhttps://example.com/x`) (known limit) |

### Scenario S2 (boundary): An end in a construct, or that takes no inline marker

| Selected passage | Outcome |
| --- | --- |
| Lines of a fenced code block or a math block, a Mermaid or another diagram directive, a `figure` or a `csv-table` | Block markers surround the whole block |
| An end inside a code span, a role or inline math, in a paragraph, a heading, a table cell, a list item or an admonition line, also when the construct wraps over several lines of a paragraph, a list item, a quote or an admonition | Its marker goes just outside the whole construct, never inside it (a start that this puts at the start of a line follows the S1 rule), and the highlight covers the whole construct |
| An end in the alternative text of an image, in an autolink (`<https://example.com>` or an email address), in a bare or `www.` URL or in an inline `<img>` tag, in the same places, at the first character of a line, a list item or a cell too | Its marker goes just outside the whole image, URL or tag, never inside it (for an image that is a link, inside the link text, outside the image; a start at the start of a line follows the S1 rule), and the highlight covers it |
| Such an end after other markup of its block (a link, another image, a `<br>`, a character reference, a hard break); an image label, an image title or an `<img>` tag over several lines; an `<IMG>` tag in uppercase | The same: the marker goes just outside the whole image or tag |
| A URL before a hard break, a code span, a role, math, a footnote reference or other markup, or inside underscore emphasis (`_https://example.com_`) | The same, around the URL alone: nothing after it is taken |
| Other words of a table that holds an image or an `<img>` tag, at the start of a cell too | The markers surround those words |
| An end between the brackets of `![label]` or `![label][]` where the document defines no such reference, such as `Really![citation needed] ok.` | It is text, not an image: the markers surround the selected words |
| An end in the label of an image of a diagram file in a sentence, which the page shows as a link | The markers surround the selected words |
| A highlight that covers an image, at an end or between the ends | The image, which has no text, is framed in the highlight colour (dotted when the thread is resolved), and a click or the keyboard on it opens the thread |
| A passage whose source offset is not found, or would fall in a link destination or in an HTML tag other than `<img>` | That end widens to its whole top-level block (the whole table, list or admonition for such an end in a cell, an item or an admonition line), and so does its highlight (known limit) |
| An end in a later paragraph, heading or table of a footnote or definition list indented four spaces or more, such as `    Second plain words here` after `[^1]: First.` or `: First.` and a blank line | Block markers surround the whole top-level block (known limit): a passage inside such a part of a footnote shows a badge, or the highlight is on the other content of the quote, alert, note or list that holds the footnote; a definition list is highlighted whole |
| Words of a footnote definition, also one in a quote or an alert, from its second character on (the link back to the reference is no part of its text), words of a line of a tight list item written over two lines or more (at top level or in a quote), of a table without outer pipes or inside a quote or an alert, of a paragraph that display math follows with no blank line, of an indented heading after a list item, of a paragraph, heading, list item or `list-table` whose last line ends in a literal backslash, of a paragraph or tight list item where a code span, `$…$` math or a role is broken over two lines, or of a tight list item over several lines that starts with an inline HTML tag (`- <kbd>Ctrl</kbd> first words`) | The markers surround those words, the places of the rows below apart |
| An end in a paragraph or a list item where the `(…)` part of a link, or an HTML tag other than `<img>`, is broken over two lines, such as a link whose address is on the line after its text | For a passage selected on the page, block markers surround the whole top-level block (known limit). A selection given as source offsets (a thread moved from a comments file, SwRS-MDOKFSTUDIO-REVIEW-049) takes markers around its words |
| An end in a paragraph, a quote or a list item that holds `$$…$$` math written inside a line (`a $$x + y$$ now`), on one line or broken over two | For a passage selected on the page, block markers surround the whole top-level block (known limit). A selection given as source offsets takes markers around its words |
| A shortcut link whose text is a web address and whose label the document defines (`[https://e.org/x]`) | Its marker goes just outside the brackets, never between them and the address |
| A start at the first character of a footnote definition (the next row apart) | Block markers surround the whole top-level block (known limit): the words of the definition are then not highlighted, and the thread shows a badge, or the highlight is on the other content of the quote, alert, note or list that holds the definition |
| An end in the first paragraph of a definition of a definition list that display math follows with no blank line, or in words under a heading that opens an item of a tight list (`- ## Title` then `  plain words`, a numbered item or a setext heading too) at top level, nested or in a quote, not in a note or an alert | For a passage selected on the page, block markers surround the whole top-level block (known limit): the highlight can take the whole top-level block around the passage (the definition list, or the list or quote that holds the item). A selection given as source offsets takes markers around its words |
| A start at the first character of a footnote definition written right under another definition, or at top level right under body text, with no blank line | The highlight takes the passage and also what the page shows before it: the link back of the footnote above, and more where that footnote is one token or the line above is body text. Where the page shows two such footnotes in the other order, the thread shows a badge (known limit) |
| A passage in a paragraph, a quote or a list item with a later line that starts like a numbered item without being one (`2019. was good`, `2) was good`) | For a passage selected on the page, block markers surround the whole top-level block (known limit). A selection given as source offsets takes markers around its words |
| A start at the first character of a paragraph or a list item right after a footnote definition and a blank line, or right under a footnote definition that is a heading (`[^1]: ## Title`) | The thread shows a badge (known limit); in a tab item, a passage selected on the page takes the whole tab set (row below) |
| A start at the first character of a paragraph or a list item after a block of raw HTML (an element such as `<div>raw</div>`, not an HTML comment) and a blank line | The thread shows a badge; in a quote or an alert, the highlight starts at the start of the quote or alert (known limit) |
| A start at the first character of a paragraph or a list item inside a quote, an alert, a list or a directive, after a table, or after a rule, a target line (`(tgt)=`), display math, a `%` comment or a link definition with or without a blank line; inside a quote or an alert, also after a fenced code block and a blank line | The highlight starts at the start of the quote, alert, list or directive, with its title or tab labels (known limit). A start later in the line takes exact markers |
| A start at the first character of a line at top level right under display math with no blank line, or, for a selection given as source offsets, right under a `%` comment with no blank line | "The comment cannot be placed here." and no edit (known limit) |
| An end in a URL written in the text of a link (`[https://e.org/x docs](b.md)`, `[https://e.org/x docs][ref]`) | The URL is words there: the marker goes at the selected character |
| An end in words under a tag line that opens a block of raw HTML, where the page would drop an inline marker, such as `caption words` on the line under `<img src="a.png">` or under `- <span>`, or an end on the image of such a tag line that has words under it | For a passage selected on the page, block markers surround the whole top-level block, never inline markers inside the block of raw HTML, and the highlight takes the image and the words (known limit). A selection given as source offsets whose passage is in the words keeps its end marker there, and the thread shows a badge (known limit). Inside a list item under a tag line that closes its own tag (`- <div>alpha</div>` then `  more words`), the markers surround the words, and the thread shows a badge (known limit) |
| A passage that starts in a block of raw HTML inside a list item, a quote or a note and ends after it | The highlight starts at the start of the list item, quote or note (known limit) |
| An end in a footnote definition whose whole text is one token with no space, such as `[^1]: ![alt](a.png)`, `[^1]: <https://example.com/x>`, `[^1]: https://example.com/x`, `[^1]: <img src="a.png" alt="alt">` or `[^1]: Word.`, or one such token followed only by a title in parentheses or quotes (on its line, the next line or over two lines), such as `[^1]: See (accessed today)`, `[^1]: See "accessed today"` or `[^1]: https://e.org/x (accessed today)`, which a plain reader reads as a link reference definition: a marker beside either would change what that reader shows | Block markers surround the whole top-level block (known limit): a quote, a list or a note around the definition is taken in whole; at top level the definition, with the definition lines under it with no blank line. The definition's own text is not highlighted: with both ends in it the thread shows a badge, or in a quote, a list or a note the highlight is on that block's other content. A selection given as source offsets on the first of these forms, a footnote whose text is a Markdown image (`![alt]` then its address in parentheses), shows neither a highlight nor a badge |
| An end on an `<img>` tag that makes an HTML block of its own, such as `<img src="a.png" alt="alt">` alone on its line at top level, in a quote (`> <img src="a.png" alt="alt">`), a note, an alert or another directive (not a version note), a loose list or a `list-table` cell (`  - <img src="a.png" alt="alt">`), two such tags that the page shows in one paragraph included | Its marker goes just outside the tag, never around the whole block: a start follows the S1 rule or begins the tag's line, an end is on that line or on a line of its own after it. The highlight covers the selected content only and the page is unchanged. Not so in a later indented paragraph, with words under the tag line, or in a footnote definition that holds the tag alone (the rows above), nor in the places of the rows below |
| An end on an `<img>` tag that makes an HTML block of its own and is the last content of a directive (such as a note, a warning, a titled admonition, a dropdown, a tab item or a card's body; not a version note) or of a GitHub alert | Its marker goes on the tag's line or the line under it, inside the container, and renders inside the image's paragraph, so it adds no space under the image. Not so in the places of the rows below |
| An end on an `<img>` tag on its own line right under a footnote definition with no blank line, where the footnote's text is one token (`[^1]: first`, also with a title or indented lines under it) or ends in a list or a quote | The page shows the image in the footnote, and the highlight leaves it out (known limit): a selection given as source offsets on the tag alone shows a badge at top level, and elsewhere the highlight is on the quote, list item, note, directive or alert from its start; a passage from words before the tag highlights those words, or the note, directive or alert from its start; in a tab item, both take the whole tab set |
| An end on an `<img>` tag on its own line right under a footnote definition of several words with no blank line (`[^1]: first note`) | The tag alone is highlighted exactly. A passage from words before the tag highlights all that the page shows from those words to the image, which it shows in the footnotes (known limit) |
| An `<img>` tag on its own line right under a block of raw HTML (not an HTML comment) with no blank line | At top level the thread shows a badge, except for a passage selected on the page from the tag to words after it, whose highlight also takes the raw HTML; in a quote, an alert, a list item or a directive, the highlight starts at the start of that container, with its title or tab labels (known limit) |
| A start on an `<img>` tag on its own line right under a footnote definition that is a heading (`[^1]: ## Title`), or after a footnote definition and a blank line | A passage selected on the page from the tag to words after it shows a badge. So does a selection given as source offsets on the tag alone right under the heading, or, after the blank line, where the tag closes a note, a warning, an admonition, a dropdown, a card or a tab item (known limit) |
| A start on an `<img>` tag on its own line that closes a note, a warning, an admonition, a dropdown, a card or a tab item, after a table, or after a rule, a target line, display math, a `%` comment or a link definition with or without a blank line, or after a footnote definition that ends in an indented heading, an indented code block, a fenced code block, a rule or a table | The highlight starts at the start of the directive, with its title or tab labels (known limit) |
| A start on such a closing `<img>` tag after a block of raw HTML (not an HTML comment) and a blank line | A selection given as source offsets on the tag alone shows a badge, and in a note, a warning, an admonition or a tab item the image gets about 15 px of space under it; a passage selected on the page from the tag to words after it is highlighted from the start of the directive (known limit) |
| A start on an `<img>` tag on its own line inside a quote, an alert, a list item or a note that it does not close, right under a `%` comment, a target line or display math with no blank line, or after a target line and a blank line outside a list item | The highlight starts at the start of the quote, alert, list item or note (known limit) |
| An end on a literal backslash the page shows at the end of a line (`words here\`) | Block markers surround the whole top-level block (known limit) |
| An end in a `list-table` written inside a note or another admonition (`{seealso}` and `{admonition}` included), a `{dropdown}`, a quote or an alert (`:::{list-table}` under `::::{note}` or `::::{dropdown}`, `> :::{list-table}`), except one that a `{tab-item}` holds inside a note, another admonition or a dropdown | For a passage selected on the page, block markers surround the whole top-level block: the page cannot tell which source characters such a selection holds (known limit). A selection given as source offsets takes markers around its words |
| A passage selected on the page in a tab item that holds display math or a footnote definition | The highlight takes the whole tab set, with its labels and its other tabs; inside a note, it can take the whole note (known limit). A selection given as source offsets keeps its markers around its passage, the rows above apart |
| A passage in a version note (`{versionadded}`, `{versionchanged}`, `{deprecated}`), a `list-table` or an `<img>` tag in it included | The highlight takes the whole note with its title (known limit) |
| Any end | No marker is written in the front matter, nor before the content of a line that starts a block (the text of an ATX heading is the exception, see S1), except the line of an `<img>` tag that makes an HTML block of its own, which stays one |

### Scenario S3 (nominal): Several blocks and the place of the thread block

- GIVEN a passage that starts in one block and ends in a later list item, with a thread block already after that list
- WHEN the new thread is written
- THEN its thread block follows the whole list and the thread block already there
- AND where the end marker of an earlier thread stands alone after the block, the thread block follows it and that thread's block, outside its passage
- AND one blank line is before and after it, and no list changes its tightness

### Scenario S4 (nominal): The rendered page does not change

- GIVEN any placement the planner returns
- WHEN the document with the markers and the thread block is rendered
- THEN its HTML without the hidden marker elements equals the HTML of the document before, heading IDs included
- AND where a hidden marker is the first element of the page, the block after it keeps the 40 px gap of a first element (SwRS-MDOKFSTUDIO-PREVIEW-018), on load and after a content patch, and a block with another before it takes no such gap
- AND rendered by a plain reader (markdown-it's default preset: CommonMark with GitHub tables, HTML on), the page without the marker comments is the same and no `COMMENT:` text shows
- AND words inside a directive fenced with backticks (`` ```{note} ``, `` ```{list-table} ``) take inline markers around exactly the selection, as in a colon fence: a plain reader shows that fence as a code block, markers included (known limit)
- AND in such a directive an end inside an image or a URL, or beside an image that is a paragraph of its own, takes no inline marker: it widens to the whole top-level block (known limit)
- AND so does an end there in a paragraph, list item or cell that holds an `<img>` tag, `![label]`, an image with brackets in its description or parentheses in its address, an image over several lines or an image after a link (known limit)
- AND a marker on a line of its own inside a list item renders as a hidden block element, never as an empty paragraph
- AND markers inside an HTML `<table>` are not rendered: the thread stays anchored but has no highlight (known limit)
- AND the ids of tab sets and radio groups, which hold their source line, do not count: such a block below the passage refuses no comment

### Scenario S5 (refusal): No placement

| Input | Outcome |
| --- | --- |
| Lines that hold no block | "The comment cannot be placed here." and no edit |
| Every placement would change the rendered page or leave the thread unreadable (an unclosed fence) | "The comment cannot be placed here." and no edit |
| A block selection whose lines run into the blank lines after the block | The blank lines are ignored and the block is surrounded |

### Scenario S6 (nominal): What the page tells about a selection

| Selection | The create message holds |
| --- | --- |
| Text in paragraphs, headings, list items, admonitions or table cells, both ends in one table included | For each end, the source lines of its element, the element's rendered text and the offset in it |
| An end the page cannot read this way | The source lines of the selected blocks, as a block selection |
| A passage inside one code block | The source lines of the block and its code target (SwRS-MDOKFSTUDIO-REVIEW-014) |

### Scenario S7 (nominal): Markers and thread blocks render hidden

| Source | Rendered page |
| --- | --- |
| An inline marker | An empty hidden element that names the thread and the side, never a comment chip |
| A block marker | An empty hidden block element, never a chip, whatever preview.showComments says; an end marker on the line under an `<img>` tag that makes an HTML block of its own is inside the image's paragraph |
| A thread block | Nothing; neither it nor a marker is offered as a block in edit mode |

A block editor and the cell editor of a table show the source, markers included, such as
`<!-- COMMENT:t_1a2b3c4d:start -->week 3<!-- COMMENT:t_1a2b3c4d:end -->` in a cell (known limit).

### Scenario S8 (nominal): A passage of a code block

- GIVEN a passage inside a code block, at top level, in a list item or in a note, with LF or CRLF line endings
- WHEN the new thread is written
- THEN block markers surround the whole top-level block, every line of the code is unchanged, and the passage is named by the target element of the thread block

### Scenario S9 (nominal): A comment on a picture

| Picture commented | Markers |
| --- | --- |
| A Markdown image, a reference image or an `<img>` tag, where an inline marker keeps the page | Around the picture, as the rows of S2 |
| An `{image}` directive, a `{figure}`, an `svg` fence, a raw `<svg>` block, or a picture that takes no inline marker | Block markers surround the whole top-level block |

The picture is unchanged, the rendered page keeps its look, both markers are on the page, and the picture and its frames are named by the target element of the thread block (SwRS-MDOKFSTUDIO-REVIEW-065).

### Scenario S10 (refusal): Every other thread is preserved

| Placement of a new thread | Outcome |
| --- | --- |
| A start marker that would fall at the end of a line of a thread block (the line before the passage is the closing `-->` of a block) | The marker is written on a line of its own before the block that holds the passage, never on the block's line |
| A placement, on any path (inline markers, block markers, a moved passage), that would change the block, the comments, the state or the passage of another thread, or make another thread unreadable | That placement is not used; the next one is tried, and with none the create is refused |
| A resolved thread, an orphan, a malformed block or a duplicate ID elsewhere in the document | It is left as it was, byte for byte |

### Verification notes

- Method: test/core/comments/inFilePlacement.test.ts, test/core/render/commentMarkers.test.ts, test/page/modules/commentCompose.test.ts, test/page/modules/markdownTable.test.ts (markers kept by the table editor) and test/page/commentInContainerInChromium.test.ts (a selection in a pipe cell, over two cells, at the first word of a note and of a list item, after a hard break, inside a code span, a role or inline math, around an image in a cell, alone in a list item, linked or centred, around an autolink and a bare URL, after other markup, an `<img>` tag that is a block of its own, in a `list-table` cell too, a web address glued to the text before it and words under a tag line that opens a block of raw HTML, words of a footnote, of a tight item, of a table, of a paragraph before display math, of a heading and of a line before a literal backslash, and an image that closes a note with the note's height, written and highlighted in Chromium), test/page/modules/commentDocumentThreads.test.ts (the highlight of an image). The known-limit rows of S2 on a start at the first character of a line after another block, on an `<img>` tag under a footnote definition or a block of raw HTML or closing a directive, on raw HTML in a container, on tab items and on version notes were checked in Chromium with probes, for a selection on the page and for a selection given as source offsets, not by a test.
- Method: test/core/comments/consecutiveThreads.test.ts (S1 and S10: a thread created right after another, in a paragraph, a list item, a checklist, a quote, a note and a numbered item, in LF and CRLF, and the other threads kept on every path).
- Method: test/core/comments/imageTarget.test.ts and test/session/imageComments.test.ts (A comment on a picture).
- Method: test/core/comments/codeTarget.test.ts (a passage of a code block: markers around the top-level block, code unchanged, same rendered HTML).
- Criteria: Each placement matches its row, and the rendered HTML without marker elements is equal before and after.
- Detail: The passage may be in a table cell, a list item or an admonition line.
- Detail: An end inside a code span, a role, inline math, an image or an autolink is written just outside that construct.
- Detail: An end is widened to its whole top-level block where no inline marker fits.

### Related requirements

- SwRS-MDOKFSTUDIO-REVIEW-045: the written form of the markers and the thread block.
- SwRS-MDOKFSTUDIO-REVIEW-015: the create message the host handles.
- SwRS-MDOKFSTUDIO-REVIEW-083: the move of the edges of a thread on text uses these placement rules.
- SwRS-MDOKFSTUDIO-REVIEW-014: the passage the page sends.
- SwRS-MDOKFSTUDIO-REVIEW-069: a comment on frames of a picture.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-REVIEW-002](../../strs/review/StRS-MDOKFSTUDIO-REVIEW-002.md): A reviewer comments, replies, resolves and deletes, losing no comment
  - [StRS-MDOKFSTUDIO-REVIEW-005](../../strs/review/StRS-MDOKFSTUDIO-REVIEW-005.md): A writer keeps a discussion in the source and answers it on the page
<!-- okf:links:end -->
