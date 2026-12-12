---
type: SwRS
id: SwRS-MDOKFSTUDIO-REVIEW-223
uuid: bc1364f6-8edf-4bd8-9ac3-3a153a295d43
title: Saving one comment restyles few elements of a large document
description: When a reader saves one comment on a large document with edit mode
  off, the page SHALL recompute the style of at most 100 elements from the Save
  click until the highlight of the new comment is drawn, and when a reader
  replies to a thread of such a document, at most 100 elements from the arrival
  of the thread update until the page has renumbered the lines below it.
project: markdown-okf-schema-studio
scope: review-annotations
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-REVIEW-003
scenarios:
- id: S1
  title: One comment on the generated review document, edit mode off
- id: S2
  title: One reply on the generated review document, edit mode off
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/preview/styles/contentLayoutStyles.ts
- src/page/modules/contentMorph.ts
- src/page/modules/widthVerdicts.ts
tested_in_files:
- test/core/preview/previewStylesRestyle.test.ts
- test/page/commentRestyle.test.ts
- test/page/contentPatchInChromium.test.ts
- test/page/widthVerdictsInChromium.test.ts
default_owner_email: gaetan@xeberon.net
---

## Saving one comment restyles few elements of a large document

### Normative behavior

When a reader saves one comment on a large document with edit mode off, the page SHALL recompute the style of at most 100 elements from the Save click until the highlight of the new comment is drawn, and when a reader replies to a thread of such a document, at most 100 elements from the arrival of the thread update until the page has renumbered the lines below it (every source line attribute below the thread, SwRS-MDOKFSTUDIO-REVIEW-257).

### Scenario S1 (nominal): One comment on the generated review document, edit mode off

- GIVEN the generated review document of `test/probe/perf547Document.ts` (464 lines, 22 tables, 11 images, 9 comment threads, about 3000 elements) in Auto width with edit mode off, each thread shown as a highlight
- WHEN a reader selects words of a paragraph, writes a comment and saves it, and the host writes the thread into the document, answers, and posts the thread update of the written text (the two marker elements of the thread and the threads of that text, SwRS-MDOKFSTUDIO-REVIEW-257)
- THEN from the Save click until the new highlight is drawn, the comment box is gone and the page is at rest, the style passes of the page recompute at least one and at most 100 elements in total

### Scenario S2 (nominal): One reply on the generated review document, edit mode off

- GIVEN the generated review document of `test/probe/perf547Document.ts` with one more in-file thread (its markers and its block, a few lines from the top) in Auto width with edit mode off, each thread shown as a highlight
- WHEN the host writes a reply into the thread block and posts the thread update of that text, which renumbers every source line attribute below the block
- THEN from the arrival of the update until the page is at rest, the page holds the same highlights, the last block of the content has the line number it had plus the lines the reply added, and the style passes of the page recompute at least one and at most 100 elements in total

### Related requirements

- SwRS-MDOKFSTUDIO-REVIEW-257: the thread update that a create, a reply, a resolve and a delete post instead of a content patch.
- SwRS-MDOKFSTUDIO-LAYOUT-043: no style rule tests the content root with `:has()`, which made every change inside it restyle the whole document.
- SwRS-MDOKFSTUDIO-REVIEW-044: the comment box and its save.
- SwRS-MDOKFSTUDIO-LIFE-069: the content patch keeps the blocks that did not change.
- SwRS-MDOKFSTUDIO-LAYOUT-023: Auto width measures a wide element again only when the layout may have changed.

### Known issues

- Known issue: The limit is on the number of elements, counted in Chromium without a VS Code window. It sets no limit on the time a real window takes; the `perf` CI job and SwRS-MDOKFSTUDIO-REVIEW-231 set a maximum on that time.
- Known issue: Only the creation of a comment and a reply are counted; resolving, reopening and deleting are not. A new comment reaches the page as a thread update when its change is thread-only (SwRS-MDOKFSTUDIO-REVIEW-257); a create that is not (a whole list, a raw HTML table) still reaches it as a content patch and then the threads, and that path is no longer counted.
- Known issue: With edit mode on the limit does not hold: on the generated review document in Chromium (2026-12-03), one save restyles about 3,200 elements, and about 1,700 with the insert-point hover rules removed from the style sheet; most of what is then left is the table row and column handles, which every content patch rebuilds. With edit mode off the same save restyles 74 elements.
- Known issue: The count is for a document in which the save changes no wide element. A wide element that the patch changed, such as a table whose row holds the new comment, is measured again and restyled with its cells.

### Verification notes

- Method: test/page/commentRestyle.test.ts (`saving one comment on a large document restyles at most 100 elements with edit mode off`: the real preview in Chromium, the thread written into the text by the host's planner, the thread update that the host classifies for it, the element counts of the `UpdateLayoutTree` trace events). It runs in the `visual` CI job (`just ci-visual 1`) and is skipped where no Chromium can start.
- Method: test/page/commentRestyle.test.ts (`replying to a thread of a large document restyles at most 100 elements and renumbers the lines below`: the same trace, the thread update of the reply posted to the page, the last `[data-line]` of the content compared before and after).
- Method: test/page/contentPatchInChromium.test.ts (blocks below added lines stay in the page), test/page/widthVerdictsInChromium.test.ts (only a changed wide element is measured again) and test/core/preview/previewStylesRestyle.test.ts (no style rule selects on a line number or counts the top-level blocks).
- Criteria: The sum of the counted elements is above 0 and at most 100, and the page holds one highlight more than before (S1) or the same highlights with the lines below the reply renumbered (S2).

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-REVIEW-003](../../strs/review-annotations/StRS-MDOKFSTUDIO-REVIEW-003.md): A reviewer comments, replies, resolves and deletes, and no comment is lost
<!-- okf:links:end -->
