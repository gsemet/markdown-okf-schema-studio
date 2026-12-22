---
type: SwRS
id: SwRS-MDOKFSTUDIO-REVIEW-044
uuid: d251cd03-86bf-47e8-9990-f3463e9b192b
title: A posted thread list changes only the elements that differ
description: When the page receives the comment threads again, the page SHALL
  change only the highlights, badges and orphan entries whose thread has another
  place or shown state than before, and measure its source positions again only
  when a block of the content can have moved.
project: markdown-okf-schema-studio
scope: review
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-REVIEW-001
- StRS-MDOKFSTUDIO-REVIEW-002
scenarios:
- id: S1
  title: One thread added
- id: S2
  title: Same page as from nothing
- id: S3
  title: Open popover
- id: S4
  title: When the page is measured again
- id: S5
  title: When the page is not measured again
- id: S6
  title: A content patch plans only the threads it concerns
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/page/features/hostHandlers.ts
- src/page/modules/commentPlacements.ts
- src/page/modules/commentPlanMemory.ts
tested_in_files:
- test/page/editCostInChromium.test.ts
- test/page/modules/commentPlanMemory.test.ts
- test/page/modules/commentThreadsUpdate.test.ts
default_owner_email: gaetan@xeberon.net
---

## A posted thread list changes only the elements that differ

### Normative behavior

When the page receives the comment threads again, the page SHALL change only the highlights, badges and
orphan entries whose thread has another place or shown state than before, and measure its source
positions again only when a block of the content can have moved.

### Scenario S1 (nominal): One thread added

- GIVEN a page that shows threads as highlights, a badge and an orphan entry, where no highlight has started or ended between two text nodes that touch
- WHEN the page receives the same threads and one new thread whose quote no other thread marks
- THEN the highlight, badge and orphan entry elements of the other threads are the same elements in the same places, nothing of them is written again, and the update reads the document's `[data-line]` blocks once

### Scenario S2 (boundary): Same page as from nothing

- GIVEN a page that shows threads, among them two threads in one block, overlapping quotes, threads on nested blocks, several badges below one block, resolved threads and orphaned threads
- AND no highlight, of these threads or of the lists to come, starts or ends where two text nodes of the content touch
- WHEN the page receives lists in which threads were created, replied to, resolved, reopened, moved or deleted, an empty list included, comments shown or hidden
- THEN after each list the highlights, text nodes, badges, badged blocks and orphan box of the page are those of a fresh page that receives only that list

### Scenario S3 (boundary): Open popover

- GIVEN a thread popover with a typed reply draft and the Delete question
- WHEN the page receives a list that still holds the thread
- THEN the popover of the thread is open with the same draft and the same question

### Scenario S4 (boundary): When the page is measured again

- GIVEN a page that shows threads, comments shown or hidden
- WHEN the page receives a list that adds, moves or removes a highlight or a badge below a block, or that gives the first badge inside it to a block that holds another element, or takes the last one away from it
- THEN the page measures its source positions again

### Scenario S5 (boundary): When the page is not measured again

- GIVEN a page that shows threads, comments shown or hidden, where no highlight has started or ended between two text nodes that touch
- WHEN the page receives a list that changes none of what S4 names: the same list, replies, resolved or reopened threads, a further badge or one badge fewer in a block that keeps one, badges inside a block that holds text only, or orphan entries
- THEN the page does not measure its source positions again

### Scenario S6 (nominal): A content patch plans only the threads it concerns

- GIVEN a page that shows threads as highlights, badges and orphan entries, and a content patch that changes one block
- WHEN the page applies the patch, and then receives the thread list the host posts after it
- THEN the page plans again, in both passes, only the threads whose block changed, those that were not placed, those whose quote a changed block holds or held, those whose posted data differs, those that share a text with one of these, and those written in the document with a changed block between their two markers; the thread list posted after a patch that changes no block of any thread plans none; a patch that moves lines plans again the threads anchored below its first changed line; the page equals the page that planning every thread gives; and neither pass reads every block or every node of the content for a one-word edit

### Verification notes

- Method: test/page/modules/commentThreadsUpdate.test.ts (the page module on a fake DOM: element identity and read count, a comparison of the whole page after seeded random lists with a fresh page, the popover, and the host message handler with the module to count the measures).
- Criteria: The elements of the unchanged threads are identical objects with no write; every compared page is equal, text node boundaries included, where no highlight starts or ends between two text nodes that touch; the measure count is 1 for every list of S4 and 0 for every list of S5, comments shown and hidden.
- Method (S6): test/page/modules/commentThreadsUpdate.test.ts, on the page with the real thread handler, which tells each thread the plan visits through its `planned` callback: a far patch, a patch in the block of a thread, a patch that writes a quote, a patch that moves lines, a thread posted new, changed or deleted, and a thread with no block of its own, each in both passes, then the page equals the page of a fresh render; test/page/editCostInChromium.test.ts counts, after a one-word edit in a document of 250 blocks and one of 1,000 blocks, in Chromium, the elements added, removed or changed, the elements whose geometry is read, the elements the queries return and the nodes walked (the walk of the planning of the threads is part of it), and each is equal within 10 % at the two sizes.
- Detail: The result is the same as placing every thread from nothing, unless an earlier highlight started or ended where two text nodes of the content touch.

### Known issues

- Known issue: A thread that has no block of its own (its line is in no block, or it is not placed) looks at every block each time it is planned, so every patch plans it again, with the threads it may share a text with.
- Known issue: A patch that moves the lines (a line added or removed) plans again every thread anchored below its first changed line, and measures the blocks below it for their line numbers; its cost grows with the document below the change.
- Known issue: A content patch or a new render of the whole content removes every comment element and places every thread again. A patch of blocks keeps the comment elements of the threads it did not plan again. A comment action whose change is thread-only (SwRS-MDOKFSTUDIO-REVIEW-076: a reply, a resolve, a reopen or a delete of an in-file thread) keeps the comment elements of the threads that did not change and places the threads through this update.
- Known issue: The page does not compare the layout: it measures for every change that S4 names, also when no block moved. A new comment on selected words adds a highlight, so it measures.
- Known issue: A highlight that starts or ends where two text nodes of the content touch (siblings side by side) joins them: the page reads them as one text while the highlight is there, and leaves one text node when it removes it. A later list, the same list or a reply included, and a content patch that keeps the block then highlight a quote that crosses that place, where a page that receives only that list shows a badge for it; a thread whose words this highlight takes gets a badge instead of its own highlight. No rendered page that was checked holds touching text nodes (headless Chromium 156: renders on load and after a content patch, one text of 200,000 characters, opening and closing an editor, find and view toggles), so no user action that meets this is known; a Chromium that splits one long text into several nodes was not checked.

### Related requirements

- SwRS-MDOKFSTUDIO-REVIEW-009: where a thread is shown, as a highlight or a badge.
- SwRS-MDOKFSTUDIO-REVIEW-011: the orphan box.
- SwRS-MDOKFSTUDIO-REVIEW-027: hidden comments.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-REVIEW-001](../../strs/review/StRS-MDOKFSTUDIO-REVIEW-001.md): A reviewer reads review threads on their text and keeps orphaned ones
  - [StRS-MDOKFSTUDIO-REVIEW-002](../../strs/review/StRS-MDOKFSTUDIO-REVIEW-002.md): A reviewer comments, replies, resolves and deletes, losing no comment
<!-- okf:links:end -->
