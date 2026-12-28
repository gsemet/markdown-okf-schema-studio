---
type: SwRS
id: SwRS-MDOKFSTUDIO-REVIEW-024
uuid: df73b5cb-c31e-4ed5-a72e-845d8be17677
title: HTML comments show as gray chips carried as data
description: When a document holds an HTML comment that is not a tool comment, a
  listed comment, a thread marker or a thread block, Markdown OKF Studio SHALL
  write a gray chip labelled comment at its place, with the comment text kept as a
  text node in a hidden body and never written as HTML.
project: markdown-okf-schema-studio
scope: review
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-REVIEW-004
depends_on: []
scenarios:
- id: S1
  title: One-line block comment
- id: S2
  title: Multi-line block comment
- id: S3
  title: Inline comment
- id: S4
  title: Comment text is never rendered as HTML
- id: S5
  title: Several comments and comments next to lists
- id: S6
  title: Tool comments get no chip
- id: S7
  title: Context tags with a comment inside
- id: S8
  title: Chips after the sanitizer
- id: S9
  title: An HTML comment inside a tab item keeps its own source lines
- id: S10
  title: A listed comment gets no chip and no empty row
- id: S11
  title: Only a comment that starts with an entry is hidden
- id: S12
  title: TODO chips, review threads and code are not affected
- id: S13
  title: A value that is not a list of strings
- id: S14
  title: A change of the list reaches the open preview
- id: S15
  title: A change that leaves the list the same renders nothing
- id: S16
  title: Each render follows its own list
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/comments/inFilePlacement.ts
- src/core/configuration/settingsRegistry.ts
- src/core/render/commentMarkers.ts
- src/core/render/incrementalRender.ts
- src/core/render/mystGridToctree.ts
- src/core/render/renderPipeline.ts
- src/session/features/baselineDiff.ts
- src/session/features/incomingChanges.ts
- src/session/features/placementContext.ts
- src/session/hostEvents.ts
- src/session/sessionFactory.ts
- src/session/sharedRenders.ts
tested_in_files:
- test/core/configuration/previewConfiguration.test.ts
- test/core/render/cardsTabs.test.ts
- test/core/render/commentMarkers.test.ts
- test/core/render/hiddenComments.test.ts
- test/host-web/hiddenComments.test.ts
- test/session/hiddenComments.test.ts
- test/session/reviewReqIncoming.requirements.test.ts
- test/session/sharedRenders.test.ts
default_owner_email: gaetan@xeberon.net
---

## HTML comments show as gray chips carried as data

### Normative behavior

When a document holds an HTML comment that is not a tool comment, a listed comment, a thread marker or
a thread block, Markdown OKF Studio SHALL write a gray chip labelled comment at its place, with the comment
text kept as a text node in a hidden body and never written as HTML.

A listed comment is one whose text, without the spaces around it, starts with an entry of the setting
markdownOkfSchemaStudio.preview.hiddenComments, taken without the spaces around the entry. The entry is
literal text and its case counts. An empty entry, and an entry that is not a string, count for nothing.
The default list is empty. The setting never changes the Markdown file.

### Scenario S1 (nominal): One-line block comment

- GIVEN a comment on line 3 between two paragraphs
- WHEN the document is rendered
- THEN a block wrapper with data-line 3 and data-end-line 3 holds a chip reading comment, with role button, tabindex 0 and the comment text as title, and a hidden body with the same text

### Scenario S2 (nominal): Multi-line block comment

- GIVEN a comment from line 1 to line 4
- WHEN the document is rendered
- THEN the wrapper spans lines 1 to 4 and the chip title keeps both text lines

### Scenario S3 (nominal): Inline comment

| Input | Outcome |
| --- | --- |
| The text "a `<!-- inline note -->` b" | The paragraph holds a span wrapper with a chip titled inline note and a hidden span body with that text |
| A heading "## Plan `<!-- TODO fix later -->`" | The heading holds the chip and its attributes are those of the heading without the comment |
| A comment in a table cell | A gray chip is written inside the cell (untested) |

### Scenario S4 (refusal): Comment text is never rendered as HTML

| Input | Outcome |
| --- | --- |
| A comment holding an img tag with an onerror attribute | The hidden body holds the tag as text and no element is created from it |
| A comment directly followed by a paragraph with markup | The markup is rendered as usual and not inside the comment |

### Scenario S5 (nominal): Several comments and comments next to lists

| Input | Outcome |
| --- | --- |
| The line "`<!-- a -->` `<!-- b -->`" | Two chips are written, one for each comment |
| Comments before a list, between two items and after the list | Each comment is a chip labelled comment, and the TODO comment is a green TODO chip, never a chip labelled with the comment opener |
| A raw HTML table next to comments | The table is unchanged |

### Scenario S6 (refusal): Tool comments get no chip

| Input | Outcome |
| --- | --- |
| Comments markdownlint-disable MD013, prettier-ignore, toc, cspell:disable and vale off | No chip and no comment wrapper is written |
| A markdownlint comment and a note on one line | Only the note gets a chip (untested) |
| A comment starting with another word | A chip is written |
| A review thread start or end marker, or a thread block | No chip and no comment wrapper is written, whatever preview.showComments says (SwRS-MDOKFSTUDIO-REVIEW-046) |

### Scenario S7 (boundary): Context tags with a comment inside

| Input | Outcome |
| --- | --- |
| A context block holding inner TODO text | The admonition is produced and holds one chip |
| A context block holding a comment | The admonition holds the comment wrapper |

### Scenario S8 (boundary): Chips after the sanitizer

| Input | Outcome |
| --- | --- |
| A rendered comment chip is sanitized | The chip keeps role button, tabindex 0 and its title |
| A chip with an onclick attribute is sanitized | The attribute is removed (deduced from the test name, not asserted separately) |

### Scenario S9 (boundary): An HTML comment inside a tab item keeps its own source lines

- GIVEN a tab item that holds a paragraph and the comment `<!-- review: inner -->` on line 5
- WHEN the document is rendered
- THEN the comment wrapper carries data-line 5 and data-end-line 5, the tab panel stays one block, and the paragraph beside the comment carries no source line

### Scenario S10 (nominal): A listed comment gets no chip and no empty row

- GIVEN the list holds `markspec:`
- WHEN a document holding `<!-- markspec:begin -->` and `<!-- markspec:end -->` is rendered
- THEN the two comments get no chip and no wrapper, on a line of their own, inside a paragraph, a heading, a list item or a table cell, in an included file and in a render of the worker thread, the page has no empty row in their place, and the comment `<!-- a note -->` beside them keeps its chip

### Scenario S11 (boundary): Only a comment that starts with an entry is hidden

| Input | Outcome |
| --- | --- |
| List `markspec:`, comments `see markspec:begin` and `MarkSpec:begin` | Each has its chip |
| List `markspec:*`, comment `markspec:begin` | A chip is written: the entry is literal text |
| List `markspec:`, comment `markspec:*` | No chip |
| List `note`, comment `notebook` | No chip: the entry is a plain prefix |
| Any list, comments markdownlint-disable MD013, prettier-ignore, toc and vale off | No chip, as with an empty list |

### Scenario S12 (refusal): TODO chips, review threads and code are not affected

| Input | Outcome |
| --- | --- |
| List `TODO`, `THREAD` and `COMMENT:`, a document with TODO comments and review threads | The page is the page of an empty list |
| A listed comment written as code, inline or in a fenced block | The code shows its text |

### Scenario S13 (boundary): A value that is not a list of strings

| Input | Outcome |
| --- | --- |
| The setting holds a text, a number or an object | It is read as the empty list |
| The setting holds a list with a number, an empty text and ` markspec: ` | The list is read as `markspec:` |

### Scenario S14 (nominal): A change of the list reaches the open preview

- GIVEN an open preview
- WHEN the list of the setting changes
- THEN the preview renders its own document again with the new list, even when the active editor is settings.json; a hidden preview does so when it is shown, and a preview with an open block editor when the editor closes

### Scenario S15 (boundary): A change that leaves the list the same renders nothing

- GIVEN an open preview and the list `markspec:`
- WHEN preview.showComments changes, or the list is written again with an empty entry and spaces around `markspec:`
- THEN nothing is rendered

### Scenario S16 (boundary): Each render follows its own list

| Input | Outcome |
| --- | --- |
| The text of the last commit rendered for a comparison | It has no chip for a listed comment, and it is rendered again when the list changes |
| A review comment added beside a listed comment | The placement check renders with the list of the shown page, and the listed comment stays as written |
| One document rendered with two lists | No cached block, held page or shared render of one list serves the other |

### Verification notes

- Method: test/core/render/commentMarkers.test.ts: `a block comment renders as a positioned gray chip with a hidden body`, `a multi-line block comment spans its source lines`, `data-line follows the frontmatter offset` (block comments); `an inline comment renders as a chip inside its paragraph`, `a comment in a heading does not change the heading's id or attributes` (inline comment; the table cell row is untested); `comment text never reaches the DOM as HTML`, `a comment followed by markup is never rendered as HTML` (text never rendered as HTML); `comments written on one line, one after the other, are separate chips`, `comments before and after a list each render as a real comment chip, never as a <!-- label`, `a list item can hold a comment chip between its items`, `a raw HTML table next to comments is unchanged` (several comments and lists; the tool comment mixed case is untested); `tool comments stay hidden` (tool comments); `context tags still produce their admonition, with and without a comment inside` (context tags); `chip markup survives the sanitizer without event attributes` (sanitizer).
- Method: test/core/render/commentMarkers.test.ts (review thread markers become empty hidden elements and a thread block renders nothing).
- Method: visual scenarios review-annotations/v02-comment-todo-chips-light-900, v03-comment-todo-chips-dark-900 and v04-comment-todo-chips-cream-900 (block comment chips); review-annotations/v07-comment-list-chips-visible-light-900 to v10-comment-list-chips-hidden-dark-900 (comments next to lists).
- Criteria: The rendered HTML holds the wrapper, the chip and the hidden body with the stated attributes; the wrapper of an inline comment is a span without data-line and the heading attributes are equal with and without the comment; the DOM holds no element created from the comment text and the chip keeps role, tabindex and title only; the number of chips equals the number of non-tool comments; each list comment becomes one chip and the table markup is identical with and without comments; no okf-comment element exists for the tool comments; the admonition element exists and contains the chip or the wrapper; the sanitized chip has no attribute starting with on.
- Method: test/core/render/cardsTabs.test.ts, unit test `a comment and a thread in a tab item keep their own source line range` (An HTML comment inside a tab item keeps its own source lines).
- Method: test/core/render/hiddenComments.test.ts (`CR-720 C1` to `CR-720 C9` and `CR-720 C14`: the empty list, listed comments, literal prefixes, tool comments, TODO chips, threads, code, included file, chunk cache, held page and worker render).
- Method: test/core/configuration/previewConfiguration.test.ts (the value that is not a list of strings).
- Method: test/session/hiddenComments.test.ts (`CR-720 C10` to `CR-720 C12`: change of the list, unchanged list, comparison render and placement of a review comment); test/session/reviewReqIncoming.requirements.test.ts (`CR-720 C9: another list of hidden comments renders the same HEAD text again`); test/session/sharedRenders.test.ts (`CR-720 C9: two lists of hidden comments do not share a render`).
- Method: test/host-web/hiddenComments.test.ts (`CR-720 C24`: the change of the list waits for the open editor).

### Related requirements

- SwRS-MDOKFSTUDIO-PREVIEW-044: the sticky band entries of a heading holding a comment.
- SwRS-MDOKFSTUDIO-PREVIEW-049: the table of contents entries of a heading holding a comment.
- SwRS-MDOKFSTUDIO-REVIEW-046: review thread markers and thread blocks are not shown.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-REVIEW-004](../../strs/review/StRS-MDOKFSTUDIO-REVIEW-004.md): A writer sees HTML comments and TODO notes as chips and toggles them
<!-- okf:links:end -->
