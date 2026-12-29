---
type: SwRS
id: SwRS-MDOKFSTUDIO-EDIT-049
uuid: 67d10e20-e5f6-4e08-a7b5-6af9441a918d
title: Edit mode shows each blank line as a blank-line block
description: When edit mode is on, Markdown OKF Studio SHALL show each blank
  line beyond the separator of its blocks as one blank-line block, between and
  inside blocks, list items and containers, and show none in reading mode or in
  the export.
project: markdown-okf-schema-studio
scope: editing
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-EDIT-006
- StRS-MDOKFSTUDIO-EDIT-009
scenarios:
- id: S1
  title: Blank lines are shown
- id: S2
  title: A line of text then six blank lines
- id: S3
  title: Frontmatter then three blank lines
- id: S4
  title: Quote and container lines
- id: S5
  title: Runs inside a list are shown
- id: S6
  title: Nothing is shown
- id: S7
  title: Blank lines around thread blocks that hold one another
- id: S8
  title: Placing the blocks reads the page a fixed number of times
- id: S9
  title: Placing the blocks does not search every block for each run
- id: S10
  title: Footnote label lines are found in one read of the document
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/export/exportContent.ts
- src/core/mapping/blankRuns.ts
- src/core/mapping/blockRange.ts
- src/core/mapping/quoteLine.ts
- src/core/preview/styles/blankLinesInContainersStyles.ts
- src/core/preview/styles/editModeStyles.ts
- src/core/render/mystBlockTransforms.ts
- src/core/render/mystBoxLines.ts
- src/core/render/mystFootnotes.ts
- src/core/render/mystNormalize.ts
- src/core/render/mystRenderer.ts
- src/core/render/renderPipeline.ts
- src/page/features/blankLines.ts
- src/page/features/blankRunHosts.ts
- src/page/features/blockSelectionView.ts
tested_in_files:
- test/core/export/htmlExport.test.ts
- test/core/mapping/blankRuns.test.ts
- test/core/mapping/quoteBlankRuns.test.ts
- test/core/render/blankRunsInLists.test.ts
- test/core/render/blankRunsList.test.ts
- test/core/render/footnoteCost.test.ts
- test/core/render/lineMarkerCodeLines.test.ts
- test/page/blankRunSearch.test.ts
- test/page/runtimeBlankLines.test.ts
- test/page/runtimeBlankLinesContainers.test.ts
- test/visual/blankLinesBlockScenarios.ts
- test/visual/capture_blank_lines_block.py
- test/visual/capture_blank_lines_containers.py
default_owner_email: gaetan@xeberon.net
---

## Edit mode shows each blank line as a blank-line block

### Normative behavior

When edit mode is on, Markdown OKF Studio SHALL show each blank line beyond the separator of its
blocks as one blank-line block, between and inside blocks, list items and containers, and show none
in reading mode or in the export.

### Scenario S1 (nominal): Blank lines are shown

- GIVEN edit mode on and a source with two blank lines between two blocks, two at the start of a file without frontmatter, and three at the end of the body
- WHEN the content is rendered or patched
- THEN the two between the blocks show one blank-line block (the first line is the separator), the two at the start show two, and the three at the end show three, each labelled "Blank line", placed after the insert point of the block above (or first, or before Start writing), and the host's hidden list of shown lines (data-okf-blank-runs) is the only source of them

### Scenario S2 (boundary): A line of text then six blank lines

- GIVEN edit mode on and a line of text followed by six blank lines at the end of the body
- WHEN the content is rendered
- THEN six blank-line blocks show, one for each blank line

### Scenario S3 (boundary): Frontmatter then three blank lines

- GIVEN edit mode on and frontmatter followed by three blank lines and nothing else
- WHEN the content is rendered
- THEN three blank-line blocks show, because the body has no block to separate

### Scenario S4 (boundary): Quote and container lines

- GIVEN edit mode on and a quote with three empty quote lines in a row, or a run inside an alert, an admonition, a context-tag panel, a figure, a quote directive, a card, a grid item, a definition or a footnote, or inside a list held by one of them
- WHEN the content is rendered
- THEN two blank-line blocks show inside the quote, the first empty quote line being the separator, and the blocks of a run inside another container show inside the container that holds it

### Scenario S5 (nominal): Runs inside a list are shown

- GIVEN edit mode on and a top-level list with a run between two items and a run between two paragraphs of an item
- WHEN the content is rendered or patched
- THEN each shown blank line is one blank-line block placed inside the list item that holds it, after the last child that starts before it, and a patch that replaces the list puts the block back in the new item

### Scenario S6 (boundary): Nothing is shown

- GIVEN a single blank separator, a run inside a code fence, a code or math directive, an HTML block, a review thread block or a table (also in a list item or a container), a run held by a grid alone or inside a tab set, a run inside a footnote written inside a quote, a run inside a closed dropdown or next to a folded block, a folded or included list, reading mode, or the export
- WHEN the content is rendered
- THEN no blank-line block exists, and the export drops data-okf-blank-runs and data-okf-blank-lines

### Scenario S7 (boundary): Blank lines around thread blocks that hold one another

- GIVEN a source with many openings of a thread block closed by one `-->`, and blank lines in and after them
- WHEN the shown blank lines are listed
- THEN they are the ones shown when each block is compared with each run, the line numbers counted for blocks that hold one another included, and the list is made without waiting

### Scenario S8 (boundary): Placing the blocks reads the page a fixed number of times

- GIVEN edit mode on and pages with blank lines in quotes, admonitions, list items, between list items, cards and a list inside an admonition, one page with several times more runs and blocks than the other
- WHEN edit mode is turned on, or the content is rendered again, on each page
- THEN the number of reads of the page's mapped blocks is the same on both pages, and so is the number of lookups of the front matter section when no block is above the runs, every blank-line block being in its container

### Scenario S9 (boundary): Placing the blocks does not search every block for each run

- GIVEN edit mode off, a page of top-level blocks with one run of blank lines each, after a paragraph or inside a quote, a page with 4 times the blocks and runs, and generated lists of top-level blocks and runs with blocks on one line, overlapping ranges, footnote blocks, the properties section, folded blocks and runs before the first and after the last block
- WHEN the runs are placed, by turning edit mode on on each page and by searching the blocks of each list for each of its runs
- THEN the large page makes at most 5 times the reads of the attributes of its top-level blocks that the small page makes, and each run of the lists gets the holder and the neighbour blocks that a search through every block finds

### Scenario S10 (boundary): Footnote label lines are found in one read of the document

- GIVEN a document with many footnote definitions
- WHEN the preview finds the line of each footnote label, to tell which lines are blank
- THEN each line of the document is read once, whatever the number of definitions
- AND the lines found are the same as before

### Verification notes

- Method: test/core/mapping/blankRuns.test.ts (the blank lines of a message in a thread block are no run; shownBlankLines: N-1 blocks, the end of the body, line 1, a body of only blank lines, quote runs, CR LF, lone CR, no-break space; a line of text then six blank lines), test/core/render/blankRunsList.test.ts (the hidden list of shown lines, the issue's case "2-7"), test/core/export (the attributes are dropped), test/core/render/blankRunsList.test.ts (`a code or math directive holds the blank lines of its body, at the top level too`).
- Method: test/core/mapping/blankRuns.test.ts (`blank lines around thread blocks that hold one another show as before`, `the runs outside thread blocks are those the former loop kept`, `blank lines around 30,000 openings closed by one --> are found without waiting`).
- Method: test/page/runtimeBlankLines.test.ts (one block per line of a range, placement, folded and in-block runs skipped, a refresh after a patch), test/visual/capture_blank_lines_block.py (two blocks for three blank lines, six blocks for six).
- Method: the list cases of test/page/runtimeBlankLines.test.ts, test/core/render/blankRunsInLists.test.ts (the ranges the page reads), test/visual/capture_blank_lines_block.py (the blocks in their items, none in a fence).
- Method: test/page/runtimeBlankLinesContainers.test.ts (the block inside each container, the cases that show nothing, the reads of the page on a render and when edit mode is turned on, and the lookups of the front matter section, each at two page sizes).
- Method: test/page/runtimeBlankLinesContainers.test.ts (the attribute reads of the top-level blocks at two page sizes), test/page/blankRunSearch.test.ts (generated lists of blocks and runs from a fixed seed, against a plain copy of the search that goes through every block).
- Method: test/core/render/footnoteCost.test.ts counts the lines read for each definition at two sizes, and gives the lines of the former search on generated documents (S10).
- Criteria: only spaces and tabs are blank; the label is "Blank line" and no block shows a line count; the page never trusts authored data-okf-blank-lines.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-EDIT-006](../../strs/editing/StRS-MDOKFSTUDIO-EDIT-006.md): A writer adds blocks and starts an empty document from the preview
  - [StRS-MDOKFSTUDIO-EDIT-009](../../strs/editing/StRS-MDOKFSTUDIO-EDIT-009.md): A writer's preview edits land exactly or are refused with a reason
<!-- okf:links:end -->
