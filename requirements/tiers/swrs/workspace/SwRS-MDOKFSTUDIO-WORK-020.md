---
type: SwRS
id: SwRS-MDOKFSTUDIO-WORK-020
uuid: 933f6c92-10de-4ae6-9f2a-190702457ff2
title: "Both panes share one reading anchor that survives updates"
description: "When a preview is scrolled, rebuilt, re-laid out or edited, Markdown
  OKF Studio SHALL define its scroll anchor as a source line and keep that anchor
  through the update."
project: markdown-okf-schema-studio
scope: workspace
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-WORK-005
depends_on:
- SwRS-MDOKFSTUDIO-PREVIEW-002
scenarios:
- id: S1
  title: Reading the anchor line
- id: S2
  title: A line inside a long paragraph
- id: S3
  title: A new render starts at the last anchor
- id: S4
  title: Layout changes re-apply the stored anchor
- id: S5
  title: Lines added or removed above the anchor
- id: S6
  title: While a block or field editor is open
- id: S7
  title: Every mapped block carries its source mapping
- id: S8
  title: The page anchors only on its own visible mapped blocks
- id: S9
  title: A long page measures the blocks near the viewport
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/scroll/anchorPolicy.ts
- src/core/security/html-sanitizer.ts
- src/page/features/blockLayout.ts
- src/page/features/checkboxes.ts
- src/page/features/frontmatterListEditor.ts
- src/page/features/scrollCore.ts
- src/page/modules/codeCopy.ts
- src/page/modules/findBar.ts
- src/page/modules/inlineThread.ts
- src/page/modules/lineTops.ts
- src/page/modules/tabs.ts
- src/session/features/scrollSync.ts
tested_in_files:
- test/core/scroll/anchorPolicy.holes.test.ts
- test/core/scroll/anchorPolicy.test.ts
- test/host-web/findReplaceInChromium.test.ts
- test/host-web/longPageInChromium.test.ts
- test/host/lifeReq.scenarios.requirements.test.ts
- test/integration/findInPreview.test.ts
- test/integration/sourceMapping.test.ts
- test/page/lifeReq.requirements.test.ts
- test/page/longPageInChromium.test.ts
- test/page/ownScroll.test.ts
- test/page/ownScrollInChromium.test.ts
- test/page/readerScrollInChromium.test.ts
- test/page/runtimeBlockLayout.test.ts
- test/page/runtimeContentPatch.test.ts
- test/page/runtimeScroll.test.ts
- test/session/lifeReq.requirements.test.ts
default_owner_email: gaetan@xeberon.net
---

## Both panes share one reading anchor that survives updates

### Normative behavior

When a preview is scrolled, rebuilt, re-laid out or edited, Markdown OKF Studio SHALL define its
scroll anchor as a source line and keep that anchor through the update.

### Scenario S1 (nominal): Reading the anchor line
| Input | Outcome |
| --- | --- |
| a preview scrolled down the page | the anchor line is the line that starts at the reading line below the band, never the caret line; the editor top line is the floor of the anchor |
| a scroll position of 0 | the anchor line is line 1 |

### Scenario S2 (nominal): A line inside a long paragraph
| Input | Outcome |
| --- | --- |
| a paragraph of five source lines wrapped over twelve rendered lines, and source line 4 looked up | the position is the measured start of that line, not a proportional guess |
| a paragraph whose line starts cannot be measured reliably, and a line inside it looked up | the block's top and bottom bound the position |

### Scenario S3 (nominal): A new render starts at the last anchor
| Input | Outcome |
| --- | --- |
| a preview whose anchor is line 80, and a new render is built | its boot context carries initialAnchor 80 and the page applies it before the first paint |
| no anchor yet and a visible editor whose zero-based first visible line is 30, the first render is built | its initial anchor is line 31 in one-based numbering |
| no anchor yet and the follow setting off | no anchor is passed |
| the first render of a side preview restored after a window reload that had saved line 95 as its reading line, and an editor whose first visible line is line 95, or up to 5 lines above it (the lines the editor's sticky scroll keeps above a revealed line: `editor.stickyScroll.maxLineCount`, none with sticky scroll off) | its initial anchor is line 95 |
| the same restored preview, and an editor whose first visible line is below line 95 or further above it | its initial anchor is the editor's first visible line |

### Scenario S4 (nominal): Layout changes re-apply the stored anchor
| Input | Outcome |
| --- | --- |
| an image loads, the pane is resized, the content changes size, the sticky band changes or the zoom changes | the page scrolls again to the stored anchor line instead of re-reading it from the scroll position |
| a preview scrolled to the middle of a long document, and the reader cycles the width mode through auto, full and margin | the same heading stays within 40 px of where it was |
| a sticky band that appears while the page is scrolled | the content does not move |
| a scroll whose layout pass runs before the scroll is handled (a viewport resize reported with each scroll, as in a webview next to an editor) | the scroll sets the anchor first; the page stays where the reader scrolled |
| a pending scroll while blocks change position or height, such as a comment above the reading line closing or the browser clamping the scroll after the page got shorter, and no input of the reader within the last 400 ms and no scroll the page made on purpose | the stored anchor survives; the layout-induced scroll does not become a new reading position and is not reported |
| a pending scroll while blocks change position or height, and a wheel, a touch, a press on the scroll bar, the middle button or a scrolling key (arrows, page, home, end, space, outside a text field, a select, a button or a summary) within the last 400 ms, so that the reader's scroll reaches the page before the pass that settles the height change | the page stays where the browser put it, that position becomes the anchor and is reported as any scroll is (previewScroll with the line read on the new layout); the content under the reader moves once, by the height the change added or removed above it |
| a scroll the page makes on purpose right after a height change, before the pass that settles it: the find match asked for (typing the query, opening the bar with one, Enter, Shift+Enter, F3, an option), a block or a blank-line block selected, a table cell reached by the keyboard, the editor of another block opened, the row the issue badge goes to, the room made for the label rename field, a focus move the reader asked for (a radio option by an arrow, Home or End, a tab by those keys, the item of a list field opened, moved, dropped, added or removed, Shift+Tab from the Copy button back to its block, Reply pressed with an empty reply box) | the page stays there, that place becomes the anchor with its line read on the new layout (with a block or field editor open, the edited element's kept position follows), and it is reported once, as with no height change (previewScroll when the preview leads the editor, else previewState); a later height change keeps it there, and a later scroll of the same frame (the text editor leads, another request) wins |
| such a scroll of the page that moves nothing, its target already in view, in the frame of a height change | nothing is kept: the stored anchor is applied again and nothing is reported |
| the content update that renders a Replace of the find bar, whose anchor is the position before the replacement | the page applies the anchor, then shows the next match over it (SwRS-MDOKFSTUDIO-PREVIEW-042 S9) by the same kind of scroll: that place becomes the anchor and is reported once; a next match already in view moves nothing |

### Scenario S5 (boundary): Lines added or removed above the anchor
| Input | Outcome |
| --- | --- |
| an anchor at line 50 and two lines inserted at line 10 | the anchor of each preview of that document is line 52 |
| an edit at line 60 with the anchor at line 50 | the anchor stays line 50 |

### Scenario S6 (nominal): While a block or field editor is open
| Input | Outcome |
| --- | --- |
| an open block editor or frontmatter field editor whose text grows and the layout shifts | the edited element stays where it was on screen |
| an open block editor and the text editor scrolled explicitly | the preview follows, the editor stays open and the element's anchor is the new position |

### Scenario S7 (nominal): Every mapped block carries its source mapping
- GIVEN a rendered document of a heading, paragraphs, an admonition and a figure
- WHEN the host builds the page
- THEN each element with a positive integer source line carries the source file, the source line, the document id and a block id source-block-1, source-block-2 and so on in document order; an element that spans several lines also carries its end line; no line is 0 or negative
- GIVEN a figure directive and an element whose line attribute is 0, negative or not a number
- WHEN the host builds the page
- THEN the figure is keyboard-accessible with tabindex 0 (an element that is naturally focusable, or one that already carries a tabindex, keeps its own) and the invalid element gets no mapping attributes

### Scenario S8 (refusal): The page anchors only on its own visible mapped blocks
| Input | Outcome |
| --- | --- |
| an element that names another document or another file | ignored for scrolling and anchors |
| a mapped element with display none | ignored |
| a mapping whose file path uses Windows separators | the backslashes are normalized and the document identity check still applies |

### Scenario S9 (boundary): A long page measures the blocks near the viewport
| Input | Outcome |
| --- | --- |
| a preview of a document of more than a thousand mapped blocks, opened, and the same document with twice the blocks | the page reads the geometry of the blocks of the measured zone (the viewport and one viewport above and below it, plus the nearest visible mapped block on each side), a number that does not grow with the length of the document |
| the reader scrolls by keys or by the scroll bar to the middle, to the end and back, or a link or a source scroll targets a far line | the reported line, the position and the place of the target are the ones the page gives when it measures every block; only the blocks near the new position are measured |
| a long section folded, or a closed disclosure, above or below the viewport | the page skips the hidden blocks without reading the geometry of each, and the line it reports is the one it gives when every block is measured |
| a layout change (an image that loads late, a resize, a width mode) with the stored anchor far from the viewport | the settling pass reads the blocks near the viewport and the anchor block only, and the anchor stays at the reading line |
| a block added or removed, or a mapping attribute rewritten | the page lists its mapped blocks again; a change of layout alone does not list them again |

### Verification notes
- Method: test/page/runtimeScroll.test.ts, `a pending layout-induced scroll does not replace the reading anchor` distinguishes changed block geometry from the unchanged geometry in `a viewport resize fired before the scroll it accompanies does not pull the page back`.
- Method: test/core/scroll/anchorPolicy.test.ts (scenarios 1, 2, 5: "converts lines to scroll positions and back through the reading offset", "reports the editor top line as the floor of the anchor", "ramps the reading line so the top of the page is line 1", "anchors long paragraphs at the start of each source line", "falls back to block bounds when paragraph lines cannot be measured", "shifts the anchor when lines change above it only")
- Method: test/page/runtimeContentPatch.test.ts (scenario 3, page half: a boot context with initialAnchor 50); the host rule (stored anchor, then the editor's first visible line, then none, and the saved line of a restored panel) is checked in test/session/lifeReq.requirements.test.ts, and a reload of a real window in test/integration/reloadReading.ts
- Method: test/integration/scroll-sync-suite.ts (scenarios 4 and 6: width-cycle-reading-line; block editor stays open through scrolling)
- Method: test/page/runtimeScroll.test.ts (scenario 4, the reader's scroll: "a wheel before the pass that settles a height change keeps the reader's scroll and reports it"; "a reader input that ended before the height change leaves the anchor to be re-applied" (the mark ends after 1000 ms on the test's clock); "each input that scrolls the page marks the reader, and the keys used where they are pressed do not" (wheel, touch start and move, press on the scroll bar, middle button, a scrolling key; not a key in a text field, a select, a button, a summary, a contenteditable, a key already handled, a press in the content, another mouse button); "a key on a summary then a height change and a clamp is the layout's: the anchor stays"; "a wheel while a block editor is open: the edited element follows the reader's scroll")
- Method: test/page/readerScrollInChromium.test.ts (scenario 4, in Chromium started with `--disable-smooth-scrolling`, in the `visual` CI job): a paragraph above the window is hidden in a frame callback, PageDown is pressed while the page holds its main thread for 400 ms after the layout. The run counts only if the key's scroll comes while the settling pass is pending, and before the pass; a run that misses that window is repeated, up to 3 attempts. On a run that counts, the page rests at the browser's position and reports it with the line of that place, where the code before the change went back 36 px and posted nothing (measured on Windows: 10 of 10 failures with the sources before the change; 20 of 20 passes with the current sources, and 20 of 20 under CPU load, every run on its first attempt); and a clamp after the page got shorter, at the end of the document with no input, is not reported and rests at the new maximum
- Method: test/page/ownScroll.test.ts (scenario 4, the page's own scroll, each with a height change in the frame: every case of the rows above, the find bar's search run again for a content update left to the anchor, a link and a revealed line resting where they do with no change; with the sources before the change 16 of its 20 tests fail and the 4 that fix what must not change pass)
- Method: test/page/ownScroll.test.ts (scenario 4, the focus moves the reader asked for, each with a height change in the frame: the radio arrow, the tab arrow, the eight moves of the focus in a list field, Shift+Tab from the Copy button and Reply with an empty field keep the element they focus in view, and a second height change before the pass leaves it where the scroll put it, 13 tests that fail with the sources before the change; a focus move to an element already in view keeps nothing and the anchor is applied again, which the sources before it did too)
- Method: test/page/ownScroll.test.ts (scenario 4, after a Replace: the next match is shown over the anchor of the new render, reported once and kept through a height change, also after a patch of the revision the replacement was asked on).
- Method: test/host-web/findReplaceInChromium.test.ts (scenario 4, after a Replace by Enter or by the button, in a real Chromium: the next match is in the window over the anchor of the new render and is still there half a second later).
- Method: test/page/ownScrollInChromium.test.ts (scenario 4, in Chromium started with `--disable-smooth-scrolling`, in the `visual` CI job: Enter in the find bar in the window of a height change, a match only in a folded section, a heading picked in the contents column in that window; the 3 tests fail with the sources before the change; measured on Windows with the current sources: 10 of 10 runs pass)
- Method: test/page/ownScrollInChromium.test.ts (scenario 4, the focus, in the same Chromium: an item added to a list field and an arrow key in a radio group, both taller than the window and in the frame of a height change, leave the focused element in the window and report the position; the 2 tests fail with the sources before the change)
- Method: test/page/runtimeScroll.test.ts (scenarios 4 and 6: "preserves preview scroll when layout changes during sticky heading activation", "refreshes source anchor geometry after a block editor changes document flow", "source scrolling remains bidirectional while a block editor is open")
- Method: test/integration/sourceMapping.test.ts (scenario 7: the attributes, the block ids, the figure tabindex and that no zero or negative line appears; block ids are per render)
- Method: test/page/runtimeBlockLayout.test.ts (scenario 9, on the page's own clock with a fake geometry that counts its reads: the reads at the opening, on a scroll, on the settling pass and over a closed disclosure or a folded section do not grow with the blocks; the list is built again only when a mapped block is added or removed or a mapping attribute is rewritten; the reported line, the source scroll, the pin and the anchor navigation equal those of a page measured whole, with the margin of the zone set wide)
- Method: test/page/longPageInChromium.test.ts (scenario 9, in Chromium, a document of 2700 and 5300 mapped blocks with a closed disclosure, a card grid, a float and a folded section: 22 blocks are read at the opening of each, the keys and the jumps of the scroll bar, a source scroll, a link to a far fragment and a late image above give the position and the line of the same document measured whole) and test/host-web/longPageInChromium.test.ts (the same document shown by createStudio in a container of 640 px; the web host runs the same installScrollCore: 30 and 31 blocks read at the opening of 2600 and 5200)
- Method: test/page/lifeReq.requirements.test.ts (scenario 8: "the page uses only mapped blocks of its own document and file that are visible": the reported line changes when a block names another file or document, has a line that is not a positive integer, or has no height, as the block list of src/page/features/blockLayout.ts keeps only the blocks that pass the checks) and test/core/mapping/sourceMapping.test.ts (the same rules on parseSourceMappings: "keeps only active-document mappings in DOM order for ties", "accepts Windows separators without weakening document identity")
- Criteria (scenario 4, the reader's scroll): the page's scrollY after the pass equals the browser's position at the scroll event, the report after the change carries that position as scrollTop and the anchor line of that place on the new layout, and no report carries the old anchor; with no input of the reader within the 400 ms the pass re-applies the stored anchor and posts nothing.
- Criteria: lineAtScrollTop(0) is 1 and editorTopLine floors the anchor; buildAnchorMap holds one point per line it is given (the lines of the measured zone); initialAnchorLine returns the stored anchor first, then the editor line (or the saved line of a restored panel when the editor still shows it), then undefined; the anchor line is unchanged and the heading offset stays within 40 px; shiftLineForEdits returns line + delta only for changes that end above the anchor; the element's viewport top is unchanged while typing and follows an explicit scroll; the html matches the attribute patterns; the block list holds only the elements that pass the checks (own document, own file, a positive integer line); on a document of any length the page reads the geometry of a bounded number of blocks (the measured zone) at the opening, on a scroll and on a settling pass.
- Statement details (scenarios S1, S5): the anchor is the editor's first visible line, and in the preview the line at its reading line below the sticky heading band, the very top of the page always being line 1.

### Known issues
- Known issue: the reader's scroll that reaches the page just before the pass is kept, so the content under the reader moves once by the height the change added or removed above the reading line (36 px for a paragraph of 36 px hidden above the window, in Chromium). The page does not scroll again to hide that move.
- Known issue: the press on the scroll bar is recognised as the reader's input only where the page shows its scroll bar (a target of the root element beyond the content's width); a webview that hides it gets the other inputs only, and a drag of a hidden scroll bar is not an input the page sees.
- Known issue: what the test in Chromium proves is the scrolling key. A Playwright wheel reaches the page only after the first frame that follows a held main thread, which has already run the pass, so the wheel, the touch and the scroll-bar press are proved by the tests of the page with a clock of their own, not in Chromium, and a smooth scroll of a wheel or a touch (never animated by a Playwright wheel) was not measured; a smooth scroll of a key (about 150 ms in Chromium 156) was run through the pass and was not cut. The Chromium test starts the browser with smooth scrolling off: with it on, as headless Chromium has it on Linux, the key scroll is animated and its first scroll event comes after the pass, so the one-frame window is missed and the test fails. Neither has been seen in a real VS Code window. On a slow machine the key can come before the test's hold of the main thread starts: that run is valid when the order of events holds, and a missed window is repeated.
- Known issue: a scroll the browser makes by itself (the caret while typing in a field, Tab to a control, dragging a selection to the edge) in the frame of a height change, before the pass, is neither an input of the reader the page knows nor a scroll the page made on purpose, and is taken back to the stored anchor without a report.

### Related requirements
- SwRS-MDOKFSTUDIO-PREVIEW-002: the line numbers of the source mapping
- SwRS-MDOKFSTUDIO-PREVIEW-045: the sticky band
- SwRS-MDOKFSTUDIO-WORK-018: the scroll from the text editor to the preview
- SwRS-MDOKFSTUDIO-WORK-019: the scroll from the preview to the text editor

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-WORK-005](../../strs/workspace/StRS-MDOKFSTUDIO-WORK-005.md): A writer sees both panes scroll together and keep the reading place
- Depends on:
  - [SwRS-MDOKFSTUDIO-PREVIEW-002](../preview/SwRS-MDOKFSTUDIO-PREVIEW-002.md): Every rendered block maps to its absolute source lines
<!-- okf:links:end -->
