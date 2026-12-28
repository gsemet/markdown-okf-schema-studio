---
type: SwRS
id: SwRS-MDOKFSTUDIO-PREVIEW-042
uuid: e79bb467-7fe5-4ea0-8e9b-4f8ab092850a
title: The find bar paints the matches of the rendered text and walks them
description: While the find bar holds a query, Markdown OKF Studio SHALL paint
  every match in the rendered text of the page, show the match count, and move
  the current match with Enter, Shift+Enter and F3, bringing it into view.
project: markdown-okf-schema-studio
scope: preview
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-PREVIEW-012
depends_on: []
scenarios:
- id: S1
  title: Matches are painted and walked
- id: S2
  title: A match in a folded section opens it
- id: S3
  title: A hit inside a table scrolled sideways
- id: S4
  title: What is searched
- id: S5
  title: The three options
- id: S6
  title: An invalid expression
- id: S7
  title: Literal queries
- id: S8
  title: Undo and redo keys act on the find and replace fields
- id: S9
  title: The match chosen and shown after Replace
- id: S10
  title: A search reads again only what changed
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/find/findMatches.ts
- src/page/features/contentPatch.ts
- src/page/modules/findBar.ts
- src/page/modules/findCache.ts
- src/page/modules/revealInline.ts
tested_in_files:
- test/core/find/findMatches.test.ts
- test/core/preview/previewStyles.test.ts
- test/host-web/findReplaceInChromium.test.ts
- test/integration/findInPreview.test.ts
- test/integration/realInput/findWideTable.ts
- test/page/findBarReadsInChromium.test.ts
- test/page/modules/findBar.test.ts
- test/page/modules/findIndex.test.ts
- test/page/ownScroll.test.ts
- test/page/ownScrollInChromium.test.ts
- test/visual/capture_find_checks.py
- test/visual/capture_find_wide_table.py
- test/visual/findWideTableScenarios.ts
default_owner_email: gaetan@xeberon.net
supersedes: []
---

## The find bar paints the matches of the rendered text and walks them

### Normative behavior

While the find bar holds a query, Markdown OKF Studio SHALL paint every match in the rendered text
of the page, show the match count, and move the current match with Enter, Shift+Enter and F3,
bringing it into view.

### Scenario S1 (nominal): Matches are painted and walked
- GIVEN a page whose rendered text holds a word four times, in a heading, a paragraph (once inside bold markup), an admonition and a table cell
- WHEN the reader types the word in the find bar
- THEN the four matches are painted, the count reads "1 of 4", Enter shows "2 of 4", Shift+Enter and F3 move back and forward and wrap around at the ends

### Scenario S2 (nominal): A match in a folded section opens it
- GIVEN a folded section that holds the only match
- WHEN the match becomes the current one
- THEN the folded sections that hold it are unfolded and the page scrolls the match to the middle when it is outside the pane

### Scenario S3 (nominal): A hit inside a table scrolled sideways
- GIVEN a wide table scrolled to its last column and a word that exists only in its second column
- WHEN the reader types it and presses Enter
- THEN the table's box scrolls so that the hit text lies inside it with a 16 px margin, and the page does not scroll sideways
- AND in a code block the margin is at least its 1em right margin, so that the hit is not under it

### Scenario S4 (boundary): What is searched
| Input | Outcome |
| --- | --- |
| Text of a hidden element, a button, a field, a formula's MathML copy, a comment chip | Not searched |
| Text inside a folded section (hidden until found) | Searched |
| A match across inline markup ("Pre" and bold "view") | One match |
| A line break or runs of spaces in a paragraph | One space for the query; code keeps its own |
| A match across two blocks (two paragraphs, two table cells) | Not a match |
| More than 10000 matches | The first 10000 are kept and the count reads "10000+" |
| The content is updated (an edit, a refresh), other than by a Replace of the bar | The search runs again on the new content and keeps the current index, limited to the last match |
| A hit already in view horizontally | No sideways scroll |
| A hit wider than its scroll box | The box is aligned on the start of the hit |

### Scenario S5 (nominal): The three options
- GIVEN a page with "Studio" and "studio" in its text
- WHEN the reader turns on Match case (Alt+C), Whole word (Alt+W) or Regular expression (Alt+R)
- THEN the matches are searched again at once: match case keeps the same letter case, whole word needs a non-word character (letter, digit, underscore) on each side, and the expression is used as written

### Scenario S6 (failure): An invalid expression
- GIVEN the regular expression option is on
- WHEN the field holds "stud(io"
- THEN the count shows the reason of the engine, the field is marked aria-invalid, nothing is painted and nothing is replaced

### Scenario S7 (boundary): Literal queries
| Input | Outcome |
| --- | --- |
| A query with ".", "+", "(" or "/" and the expression option off | Plain text |
| A pattern that can match the empty string ("a*") | Empty matches are skipped |
| An empty query | No search, no count |

### Scenario S8 (nominal): Undo and redo keys act on the find and replace fields

- GIVEN the find bar with text typed in the find or the replace field
- WHEN the reader presses Cmd+Z (macOS) or Ctrl+Z, or Cmd+Shift+Z, Ctrl+Shift+Z or Ctrl+Y
- THEN the bar cancels the key, stops it at the bar and applies one native undo or redo to the field text; the document is not undone, and a key pressed during an IME composition runs no command; the shared rule is SwRS-MDOKFSTUDIO-FM-028 scenario S10

### Scenario S9 (nominal): The match chosen and shown after Replace

| Input | Outcome |
| --- | --- |
| Replace (the button, or Enter in the replace field) on a match that is not the last | The match that followed the replaced one is current, also when the replacement matches the query again |
| Replace on the last match, whether or not the replacement matches the query again | The first match of the document is current |
| A replacement that leaves the Markdown source as it is (SwRS-MDOKFSTUDIO-PREVIEW-043 S8) | The match after the replaced one is current at once, after the last one the first, and the note reads "Replaced 1 match"; with one match only, it stays current |
| The next match is out of view | The page scrolls to it, placed as for Enter, and it stays there when the new render arrives and when the page changes height just after; a folded section that holds it unfolds and a box that scrolls sideways brings it into view; that position becomes the anchor and is reported once |
| The next match is already in view | The page does not move |
| The host refuses, no match is left, or the bar is closed before the new content arrives | The page does not move |
| Replace all, with or without matches left, a Replace all that leaves the Markdown source as it is included | The page does not move; the first match left is current. When the source is left as it is, it is current as soon as the answer comes, and that answer opens no folded section |
| Enter, Shift+Enter, F3 or the arrows before the new content arrives, the answer included or not | The match the reader moved to stays current and is shown in the new render (after Replace all, its index is kept); back on the replaced match, the next one is taken, unless the new text still matches, then it stays current; a Replace by the same text then does not move on |
| Enter, Shift+Enter, F3 or the arrows after the new content and before the answer, whether or not the reader also moved before the new content | The match the reader moved to last stays current; the answer moves neither the current match nor the page, and the note still reads "Replaced 1 match" |
| Typing, an option or the bar opened again before the answer | The answer moves nothing |
| A content update of the revision the replacement was asked on, before its render | The replacement is kept for the render that holds it |
| A later content update, also after a Replace or Replace all that changed nothing | The page does not scroll to a match, and the current index is kept |

### Scenario S10 (boundary): A search reads again only what changed

| Input | Outcome |
| --- | --- |
| More characters typed, an option, Enter, Shift+Enter, F3 or the arrows, the page unchanged | The page text read at the first search after the bar opened serves; its blocks are not read again |
| The text of a block changes, or what decides whether it is searched (an edit, a diagram that arrives, an element hidden or shown) | The next search reads that part of the page again, and its matches are those of the page as it is |
| Enter, Shift+Enter, F3 or the arrows after a comment highlight drawn with the bar open split the text | The matches are the same, and each highlight, the current one included, covers its words |
| Enter, Shift+Enter, F3 or the arrows after text that holds a match was added or removed, with no new search | The step goes from the current match to the next or previous one of the last search; the count, the note and the check of Replace all stay those of that search, and the next search counts the text as it is |
| Source lines added above a match, no block added, then Replace | The replacement is asked at the source lines the page shows now |
| The bar is closed | No page text is kept and nothing watches the page; the next opening reads the page again |

### Verification notes

- Method: test/page/findBarReadsInChromium.test.ts (scenario 10, a real Chromium: the page read once, then only the touched block; the matches equal those of a full read after each change; a closed bar watches nothing; Next and Previous around a comment highlight drawn with the bar open, and after a match was added or removed before, at or after the current one) and test/host-web/findReplaceInChromium.test.ts (scenario 10, Replace after lines were added above the match).
- Criteria: the count and the painted ranges of a search equal those of a first search of the same page.
- Method: test/page/modules/findIndex.test.ts (text blocks, white space, mapping a match back to its text nodes, no match across blocks, the limit).
- Method: test/page/modules/findBar.test.ts (count, Enter, Shift+Enter, F3, wrap-around, hidden and folded text, reveal of the folded section, scroll only outside the pane, a hit left or right of a sideways-scrolled table box brought inside it with the margin, a hit under the right margin of a code block with a font larger than 16 px, no scrollLeft write for a hit already inside, search again after a content update).
- Method: toolbar-navigation/v41-find-hit-in-wide-table-light-393 (test/visual/capture_find_wide_table.py, headless: the hit of a table scrolled to its end lies inside the table's box and the pane, window.scrollX stays 0) and test/integration/realInput/findWideTable.ts (scenario find-wide-table, real VS Code window).
- Method: test/core/preview/previewStyles.test.ts (the match paint reads the theme tokens and has a forced-colours rule).
- Method: test/integration/findInPreview.test.ts, real VS Code window (matches in a table, an admonition and a link; a folded section unfolds; cream and dark shots).
- Criteria: the count and the painted ranges equal the number of matches in the visible and folded rendered text.
- Method: test/core/find/findMatches.test.ts (literal escaping, case, whole word with accents and digits, expression, invalid expression, empty matches, the limit).
- Method: test/page/modules/findBar.test.ts (the toggles narrow the count, aria-pressed, an invalid expression shows its reason and aria-invalid, Alt+R).
- Criteria: the matches of each option combination equal the expected spans.
- The current match unfolds the folded sections that hold it and is brought into view vertically and inside any box that scrolls sideways.
- The find bar offers the options match case, whole word and regular expression, and reports an invalid regular expression in place of the count instead of searching.
- Method: test/page/modules/findBar.test.ts (CR 618: undo and redo keys in the find and replace fields run one native command and stop at the bar).
- Method: test/page/ownScroll.test.ts and test/page/ownScrollInChromium.test.ts (scenario 2: the current match is in the window and stays there when the height of the page has just changed, the unfolding of its own section included, after typing, opening the bar with a query, Enter, Shift+Enter, F3 and each option).
- Method: test/page/modules/findBar.test.ts (scenario 9, the match chosen: replacing the last match, the only match, a replacement by the same text, "$&", a wrapped line break, a content update that changes no block, one of the same revision, a move while the replacement is in flight or not yet rendered, a render before the answer, a move between that render and the answer, with or without one before the render).
- Method: test/page/ownScroll.test.ts (scenario 9, the page: the next match shown over the anchor of the new render and reported once, a height change just after, a replacement by the same text, a match already in view, a refusal, no match left, a closed bar, Replace all, a later update, a patch of the same revision before the render, Enter and F3 while the replacement is in flight, an answer that follows the new render and a move).
- Method: test/page/modules/findBar.test.ts and test/page/ownScroll.test.ts (scenario 9, a Replace all that changes nothing, by the same text or by "$&": the first match current, painted and counted, a match the reader moved to before the answer kept, no scroll and no report, a folded section of the first match left folded, a later update).
- Method: test/host-web/findReplaceInChromium.test.ts (scenario 9, the embedded Studio in a real Chromium: Replace by Enter and by the button, a replacement that matches again, a folded section, the last match, the same text).
- Method: test/integration/findInPreview.test.ts, real VS Code window with the text editor beside the preview (scenario 9: the next match more than one window further down is shown after Replace and after a Replace by the same text, which leaves the document unchanged; the text editor's visible range reaches it).

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-PREVIEW-012](../../strs/preview/StRS-MDOKFSTUDIO-PREVIEW-012.md): A reader finds and replaces text in the preview
<!-- okf:links:end -->
