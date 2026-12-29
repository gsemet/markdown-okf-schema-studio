---
type: SwRS
id: SwRS-MDOKFSTUDIO-WORK-015
uuid: bbe01c8a-5fba-4d2f-8ada-9d7f4b6c5ada
title: "A render of the loaded document updates the page in place"
description: "When a render finishes and the loaded page can take its content, Markdown
  OKF Studio SHALL send only the new content as a content patch that the page applies
  in place, instead of a new page document."
project: markdown-okf-schema-studio
scope: workspace
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-WORK-003
depends_on: []
scenarios:
- id: S1
  title: Typing
- id: S2
  title: The incrementalUpdates setting
- id: S3
  title: One of the exceptions
- id: S4
  title: Patches in a chain
- id: S5
  title: Receipt and ready report after a patch
- id: S6
  title: What the page does when it applies a patch
- id: S7
  title: Unchanged blocks stay in place
- id: S8
  title: Repeated blocks and links
- id: S9
  title: A line inserted above keeps the blocks below
- id: S10
  title: A block the page rewrote is rebuilt
- id: S11
  title: A large document patches only the changed chunks
- id: S12
  title: A refused chunk delta loads the whole document
- id: S13
  title: An edited page equals a freshly loaded page
- id: S14
  title: A reference construct is read per chunk
- id: S15
  title: The delta is planned first
- id: S16
  title: An edit right after a comment
- id: S17
  title: The page touches only the blocks an edit changed
- id: S18
  title: A long line of tags never closed
- id: S19
  title: A one-word edit in a document larger than the render caches
- id: S20
  title: A long line does not slow the cut of a large document
- id: S21
  title: After a keystroke, the file search and the tag check read only the changed chunk
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/preview/contentPatch.ts
- src/core/preview/contentPatchDelta.ts
- src/core/preview/pageDescription.ts
- src/core/preview/pageParseCounter.ts
- src/core/preview/pageParts.ts
- src/core/preview/recordAfterThreadChange.ts
- src/core/protocol/pageToHost.ts
- src/core/render/boundedCache.ts
- src/core/render/chunkedContent.ts
- src/core/render/incrementalRender.ts
- src/core/render/renderPipeline.ts
- src/core/security/incrementalSanitize.ts
- src/core/security/likelyResourceRequests.ts
- src/page/features/blockLayout.ts
- src/page/features/contentPatch.ts
- src/page/features/insertPoints.ts
- src/page/features/scrollCore.ts
- src/page/features/tableCellEditor.ts
- src/page/modules/contentChange.ts
- src/page/modules/contentMorph.ts
- src/page/modules/contentMorphThreadChange.ts
- src/page/modules/widthMode.ts
- src/session/features/rendering.ts
tested_in_files:
- test/core/configuration/previewConfiguration.test.ts
- test/core/preview/contentPatch.test.ts
- test/core/preview/pageParts.test.ts
- test/core/protocol/hostToPage.test.ts
- test/core/protocol/pageToHost.test.ts
- test/core/render/attributeShift.test.ts
- test/core/render/cacheBound.test.ts
- test/core/render/cacheBoundMemory.test.ts
- test/core/render/chunkedRenderEqualsWhole.test.ts
- test/core/render/longLineCost.test.ts
- test/core/render/referenceChunks.test.ts
- test/core/render/scanCost.test.ts
- test/core/render/scanEquivalence.test.ts
- test/core/security/incrementalSanitize.test.ts
- test/host-memory/browserRenderWorker.test.ts
- test/host-web/commentThenEditInChromium.test.ts
- test/host-web/editEqualityInChromium.test.ts
- test/host/commentEditCost.test.ts
- test/host/contentPatchDelta.test.ts
- test/host/editCostCounters.test.ts
- test/host/lifeReq.requirements.test.ts
- test/host/lifeReq.scenarios.requirements.test.ts
- test/integration/realInput/tableStaleRender.ts
- test/integration/staleRecordAfterThreadChange.test.ts
- test/node-services/renderWorker.test.ts
- test/page/contentPatchDeltaInChromium.test.ts
- test/page/contentPatchInChromium.test.ts
- test/page/editCostInChromium.test.ts
- test/page/editEqualityInChromium.test.ts
- test/page/editEqualitySharding.test.ts
- test/page/modules/contentMorph.test.ts
- test/page/modules/openDisclosures.test.ts
- test/page/runtimeContentPatch.test.ts
- test/page/runtimeTableCellStale.test.ts
- test/session/baselineDiff.test.ts
- test/session/linkEnrichment.test.ts
- test/session/webview.chunkedContent.test.ts
- test/session/webview.keystrokeCost.test.ts
default_owner_email: gaetan@xeberon.net
---

## A render of the loaded document updates the page in place

### Normative behavior

When a render finishes and the loaded page can take its content, Markdown OKF Studio SHALL send only
the new content as a content patch that the page applies in place, instead of a new page document.

### Scenario S1 (nominal): Typing

- GIVEN a ready page of preview.md, incremental updates on, and no condition of the requirement that loads a new page document (SwRS-MDOKFSTUDIO-WORK-016) met
- WHEN the writer types and a render finishes
- THEN the host posts previewContentPatch with the inner HTML of the content container, or, for a large document where only some chunks changed, an empty contentHtml and a delta that S11 and S12 describe, and does not assign a new page document (unit test test/page/runtimeContentPatch.test.ts "T34: a content patch replaces the content, moves the identifiers and posts previewReady")

### Scenario S2 (boundary): The incrementalUpdates setting

| Input | Outcome |
| --- | --- |
| No stored value for markdownOkfSchemaStudio.preview.incrementalUpdates, preview settings read | incrementalUpdates is true |
| The setting set to false in the settings editor, a render finishes | The page document is assigned again with the new HTML, without a window reload |

### Scenario S3 (refusal): One of the exceptions

- GIVEN the new render has another shell, for example math appears
- WHEN the render finishes
- THEN the whole page is assigned instead (see SwRS-MDOKFSTUDIO-WORK-016)

### Scenario S4 (nominal): Patches in a chain

| Input | Outcome |
| --- | --- |
| Two patches addressed to consecutive identifiers, received before the page acknowledged the previous one | Both apply in order and the page ends on the identifiers of the second |
| A patch with stale fields in the middle of a chain | The later patches are ignored and nothing is acknowledged (a rejected patch stops the chain) |

### Scenario S5 (nominal): Receipt and ready report after a patch

| Input | Outcome |
| --- | --- |
| A patch moving the page from request 1 to request 2, accepted by the page | The page posts previewContentPatchReceived for request 2 before any other work, then previewReady for request 2 with its reading state; if a block editor was open when the patch arrived, the report says no block editor is open (blockEditOpen false) |
| An accepted patch whose application throws | The page posts previewContentPatchFailed for request 2 and no previewReady |
| A patch the page's host message filter refuses | The page posts neither |

### Scenario S6 (nominal): What the page does when it applies a patch

| Input | Outcome |
| --- | --- |
| A page with the first and third details elements open | The first and third details elements of the new content are open |
| No details element open | No initial state is kept and the sections of the new content start closed |
| A patch that carries an initial anchor line or a pin | The page scrolls so the line sits at the reading line, like a loaded page |
| A patch without anchor and pin | The scroll position is kept |
| A visible pending notice | The notice is gone |
| No notice shown | Nothing is created |
| A link tooltip open on the old content | The tooltip is closed |
| No tooltip | Nothing changes |

### Scenario S7 (nominal): Unchanged blocks stay in place

- GIVEN ten blocks and a patch that changes the fifth
- WHEN the page replaces the content
- THEN nine nodes are the same elements as before, with their focus, selection, loaded images and diagrams, and only the fifth comes from the patch (unit test test/page/modules/contentMorph.test.ts "PERF-05: unchanged blocks are kept in place, changed and new ones come from the patch")

### Scenario S8 (boundary): Repeated blocks and links

- GIVEN three identical paragraphs, a paragraph with a link, and a node the page added itself
- WHEN the page replaces the content
- THEN equal blocks pair in document order and each kept node is used once, a block with a link has the same key as on the first load, and page-added or text nodes are never kept

### Scenario S9 (nominal): A line inserted above keeps the blocks below

- GIVEN a document of 200 blocks and a patch that adds one paragraph at the top, so that every block below it moves down by two source lines
- WHEN the page replaces the content
- THEN the 200 existing blocks are the same elements as before and are not taken out of the page, the paragraph is the only new element, and each kept block and every element in it carries the line numbers of the new render (unit tests test/page/modules/contentMorph.test.ts "P-07: a line inserted above keeps every block below it and moves its line attributes in place" and "a moved block keeps its node and gets every line number, past the elements the page added in it", test/page/contentPatchInChromium.test.ts)

### Scenario S10 (boundary): A block the page rewrote is rebuilt

- GIVEN a block whose content the page wrote itself (a table cell left with Tab shows the text just typed in it)
- WHEN a patch carries the same host HTML for that block as the render the page started from
- THEN the block is rebuilt from the patch, not kept; a block the page did not write into is still kept
- AND a block whose elements that carry a line number are no longer those the host wrote is rebuilt too, so no element keeps the line number of an earlier render (unit tests test/page/modules/contentMorph.test.ts "a moved block whose line numbers are no longer where the host wrote them is rebuilt", test/page/modules/contentMorph.test.ts "a block the page rewrote is rebuilt by the next patch, even when its host HTML is unchanged", test/page/runtimeTableCellStale.test.ts)

### Scenario S11 (nominal): A large document patches only the changed chunks

| Input | Outcome |
| --- | --- |
| A document of 16384 characters or more is rendered in chunks, one paragraph changes, and the chunk boundaries of the two renders agree | The host posts previewContentPatch with an empty contentHtml and a delta (the range of changed blocks and their new HTML); the page applies it, keeps every block of the changed chunks whose HTML did not change (same node, new line numbers written onto it) and builds only the changed ones, and shows the same content as a full patch and as a freshly loaded page |
| A line is inserted above, so that the chunk boundaries move | The host cannot plan a delta and posts the whole content as a full patch |
| A file that a chunk shows is added or removed, the text of the chunk unchanged | The delta carries that chunk, and the page shows what a freshly loaded page shows |

### Scenario S12 (refusal): A refused chunk delta loads the whole document

| Input | Outcome |
| --- | --- |
| The page cannot match the delta to the blocks it holds | The page keeps its content and posts previewContentPatchFailed; the host then assigns the whole page document, which shows the new content |
| A delta message with a missing or mistyped field, or one over the size bound | The host-to-page filter refuses the message |

### Scenario S13 (nominal): An edited page equals a freshly loaded page

- GIVEN a document of over 16384 characters and 120 lines, a page that took a series of edits one after the other with warm caches (a word replaced, a line or a block inserted and deleted, a paragraph split and joined, a heading added and removed, the frontmatter changed, a reference construct added and removed, each in the first, a middle and the last section), and a page freshly loaded with the new text
- WHEN the two pages are compared, with edit mode off and then on, and again after the edits are undone
- THEN the content of the page that took the edits, its comment highlights (thread, text and position), the diagnostics shown and its edit handles equal those of the loaded page, and the case fails when the render took the other path (incremental or full render) than the one it states (tests test/page/editEqualityInChromium.test.ts and test/host-web/editEqualityInChromium.test.ts, over the corpus of test/page/editEqualityCorpus.ts)

### Scenario S14 (nominal): A reference construct is read per chunk

| Input | Outcome |
| --- | --- |
| A document of 16384 characters or more holds a link definition, a `(label)=` target, a `:name:` or `:label:` option, or a `{ref}`, `{numref}` or `{eq}` role whose label is in the same chunk | The document is still rendered in chunks and equals the whole render; a link definition of another chunk is given to the chunks that use it, and the figures, tables and equations before a chunk give the numbers it shows |
| A one-word edit in a document of 250 blocks and in one of 1,000 blocks, each with such constructs in every tenth block | The chunk renderer receives the same number of characters in both (within 10 %); a chunk that shows no number or definition of another chunk keeps its cache entry when the counts before it change |
| A reference or link to a label of another chunk, a reference to no label, a label or definition defined twice, a link definition that is not one whole line between blank lines, a footnote, a table of contents marker, an unclosed construct, or the include budget exceeded | The whole document is rendered at once, as before (unit tests test/core/render/referenceChunks.test.ts, test/core/render/chunkedRenderEqualsWhole.test.ts, test/core/security/incrementalSanitizeCorpus.test.ts, test/page/editEqualityInChromium.test.ts) |

### Scenario S15 (nominal): The delta is planned first

| Input | Outcome |
| --- | --- |
| A one-word edit in a document rendered by chunks, of 250 blocks and of 1,000 blocks | The host plans the delta from the chunks and the keys of the two shells before it plans from the two whole pages, and runs that full plan only when there is no delta; the edit parses no page, runs no full plan and puts no whole page text together, and the characters of the content patch are equal within 10 % at the two sizes |
| A render that changes the shell, so that no delta is possible | The full plan runs once and the whole page loads |
| A page without a description (a PlantUML JAR diagram) and two renders with equal shells | The two shells are compared by their parse and the delta is still sent; with different shells there is none |
| A document that is not rendered by chunks | The patch is planned from the two described pages, as before, and a render still costs one page parse |

### Scenario S16 (nominal): An edit right after a comment

| Input | Outcome |
| --- | --- |
| A thread created or deleted on whole blocks, or a reply, and then a one-word edit far from it, in a document of 250 blocks and in one of 1,000 blocks | The page took the thread in place, the record of the host follows it with no render, and the edit is a delta that the page accepts with no new page document; the characters of its content patch are at most 1.1 times those of the same edit alone, and equal within 10 % at the two sizes |
| A comment that moves the lines of the blocks below it (created, or deleted in place), then an edit that brings one of them back to its former lines, with the host sending a delta or the whole content, in edit mode off or on | The page equals a freshly loaded page, the line number of each block below the comment included (the line, block and tab attributes of every element, and in edit mode the blank-line blocks and insertion bars), so that a later edit of that block writes at the right line |
| A chunk that the comment changed in the page | Its key is no render's key; the delta keeps it when its HTML and its count of top elements equal those of the render, and replaces it otherwise |

### Scenario S17 (nominal): The page touches only the blocks an edit changed

| Input | Outcome |
| --- | --- |
| A one-word edit in a block that holds a thread and has no incoming-change mark, in a document of 250 blocks and in one of 1,000 blocks, edit mode on, 100 comment threads | The elements the page adds, removes or changes, the elements whose geometry it reads, the elements its queries return, and the nodes it walks are each equal within 10 % at the two sizes (the threads it plans again are those of SwRS-MDOKFSTUDIO-REVIEW-044 S6): the page runs a feature on the blocks of the change, not on the whole document |
| A line added in a block, then a patch that moves the lines of the blocks below | The elements added, removed or changed (without the line attributes of the kept blocks, their insertion bars and their handles) are equal within 10 % at the two sizes; the reads of the blocks below the change are reported, not limited |
| A patch that adds a block above the tab sets or the comment chips | The tab each set shows and the chips that are open are those of the page a whole-content patch gives (the state is kept by position, line or sync group) |

### Scenario S18 (boundary): A long line of tags never closed

- GIVEN a document of over 16384 characters and 120 lines with one long line of tags that no `>` closes
- WHEN the document is cut into chunks
- THEN the work to read the tags of the line grows in proportion to its length, and these tags move no cut

### Scenario S19 (boundary): A one-word edit in a document larger than the render caches

- GIVEN a document of more than 256 chunks, rendered once
- WHEN one word of one chunk changes
- THEN only the changed chunk is rendered and sanitized again

### Scenario S20 (boundary): A long line does not slow the cut of a large document
- GIVEN a large document with one long line of unclosed footnote openings, of `[`, or of spaces after `:name:`
- WHEN the preview renders
- THEN the work to cut the document grows in proportion to the length of the line, and the document is cut at the same places

### Scenario S21 (nominal): After a keystroke, the file search and the tag check read only the changed chunk

| Input | Outcome |
| --- | --- |
| A one-word edit in a document rendered by chunks, and the same edit in one with ten times more chunks | The search for the files the page asks for and the document-level tag check of the sanitizer are given the text of the changed chunk only (the tag check also reads the blank-runs marker), the same at both sizes |
| A document rendered by chunks, in the worker thread, in the in-process fallback and in the web worker | The output carries the chunks and the blank runs, and no second copy of the HTML; the joined chunks and the blank runs equal the whole render |
| That document shown by a preview, shared between consumers, or taken as the baseline of a comparison | The whole HTML is not put together |
| A file that a chunk asks for is added or removed on disk, the text of the chunk unchanged | The next render shows the new state of the file |
| The PlantUML JAR diagrams of that document, or a chunk that sends the page to the whole-page sanitizer | The whole HTML is put together once, and the page is the one the whole HTML gives |

### Verification notes

- Internal scenarios (moved from the scenarios, not observable by the reader): (a) The sanitiser serialises the shell of the page and its content apart, and the host records the page as parts (the shell, the properties table, the chunks and the blank runs) with its description (where the content starts and ends, and the key of the shell); the whole page text is put together only when something reads it (a load of the page, a full patch or an export). The delta is planned first, from the keys of the two shells and the chunks, with no parse and no whole text; each part of the new content (kept chunks, changed chunks, properties table and blank runs) is checked for a nonce attribute and a script element, once per chunk, and the whole content against its size bound. A full plan between two described pages compares the keys and slices the content, with no parse of either page; a page without a valid description (its HTML differs from the one described, or a path that records none) is analysed instead, once. The description stays true through a status change, a nonce reuse and a properties table edit, and is dropped when an edit cannot be checked. A page is parsed once per render when every chunk is parsed (a small document is one chunk); a chunk taken from the cache is not parsed, so a keystroke in a document rendered by chunks parses no page. The host also follows a comment action in its record (SwRS-MDOKFSTUDIO-REVIEW-076, S10), and the page brings its own records of the blocks to the new state after it. (b) What the key of a block holds: blocks whose start tags differ only in the line attributes (`SOURCE_POSITION_ATTRIBUTES` of contentMorph.ts: `data-line`, `data-end-line`, the `data-sphinx-source-*`, `data-okf-*-line` and `data-myst-*-line` numbers and `data-sphinx-preview-block`) have equal keys and the kept node gets the new values written onto it and its descendants, the elements paired by which of them carry such an attribute; text that reads like such an attribute stays part of the key; a patch that moves no block writes no attribute; the key is a hash of the block's HTML (two 32-bit hashes and the length), not the HTML itself; an insertion bar of edit mode after a kept block stays, the bar after a replaced or removed block is dropped; after a patch, a bar whose block and neighbouring blocks are unchanged is kept and only its line number moves.
- Method: test/core/preview/contentPatch.test.ts (Typing, One of the exceptions): "T34: two renders of one document type have equal shell keys despite other text, nonces and identifiers".
- Method: test/core/preview/contentPatch.test.ts (A page is parsed once per render): "P-03: a plan of two described pages parses nothing, and a page without a description is parsed once", "E2: the plan of described pages equals the plan of their analysis, for each kind of change", "E2: a description stays true after a nonce reuse, a status change and a properties table edit"; test/host/lifeReq.requirements.test.ts: "E3: a patched render parses its page once, the plan none, with and without math and after a frontmatter edit".
- Method: test/page/runtimeContentPatch.test.ts (Typing, Patches in a chain, Ready report after a patch, What the page does when it applies a patch): "T34: a content patch replaces the content, moves the identifiers and posts previewReady", "T34: patches sent before the page acknowledged the previous one apply in order", "T34: when a patch of a chain is rejected, the later ones are ignored and nothing is acknowledged", "STAB-02: a patch that closes an open block editor reports blockEditOpen false", "T34: open disclosures of the old content are open again in the new content", "T34: a patch with an anchor or a pin positions the page like a loaded page", "T34: a patch keeps the scroll position when the host sends no anchor", "T34: the patch removes the pending overlay and the link tooltip", "CR-600: an accepted patch posts previewContentPatchReceived for the next identifiers, before previewReady", "CR-600: a patch the host message filter refuses posts neither the receipt nor ready", "CR-600: a patch whose application throws posts the receipt, then previewContentPatchFailed and no previewReady".
- Method: test/core/configuration/previewConfiguration.test.ts (The incrementalUpdates setting, default row): "incremental updates can be turned off and default to on"; the off path is checked in test/host/lifeReq.requirements.test.ts (with incrementalUpdates off a render assigns the page document).
- Method: test/host/editCostCounters.test.ts (The delta is planned first; each counter has its test: page parses, full plans and whole page texts, at 250 and 1,000 blocks; a full plan runs once when there is no delta), test/host/contentPatchDelta.test.ts ("CR632: the delta is planned first, and the full plan runs only when there is no delta"), test/core/security/incrementalSanitize.test.ts (a page without a description with equal and with different shells), test/core/preview/pageParts.test.ts (a record by parts reads as the page text built from it: status, nonce, properties table and shells) and test/host/commentEditCost.test.ts (the plain one-word edit at 250 and 1,000 blocks, a guard that was green before this change).
- Method: test/host/commentEditCost.test.ts (An edit right after a comment: a comment above and below the edit, at 250 and 1,000 blocks, at most 1.1 times the edit alone, and equal within 10 % across the two sizes), test/core/security/incrementalSanitize.test.ts ("CR632: a chunk a comment changed in the page, whose key is not a render's, is kept when its text is the one of the render") and test/host-web/commentThenEditInChromium.test.ts (in Chromium: a comment created, then a comment created and deleted, then an edit that brings the blocks back to their former lines, by a delta and by the whole content (the first and the last chunk edited), then a comment created and deleted in place, then an edit that brings the thread and the blocks below back, by the whole content; the page keeps its document, and equals a second Studio that started with the text, the data-line of a block below the comment included); test/integration/staleRecordAfterThreadChange.test.ts (in a real VS Code window, edit mode off and on, with blank runs: the same three sequences, each with the path the page heard, a delta or the whole content, and no thread change falling back to a document load; the line, block and tab attributes of every element, the blank-line blocks and the insertion bars equal those of a preview opened on the same text; it runs in the heavy CI integration jobs only).
- Method: test/page/modules/contentMorph.test.ts (Unchanged blocks stay in place, Repeated blocks and links): "PERF-05: unchanged blocks are kept in place, changed and new ones come from the patch", "PERF-05: equal blocks pair in document order and each kept node is used once", "PERF-05: the first page and a patch give a block with a link the same key", "PERF-05: nodes without a recorded key (text, nodes the page added) are never kept", "PERF-05: a link title the host wrote itself stays part of the key".
- Method: test/page/modules/contentMorph.test.ts (A line inserted above keeps the blocks below, What the key of a block holds): "P-07: the key leaves out the source-position attributes and a hash replaces the HTML", "P-07: a line inserted above keeps every block below it and moves its line attributes in place", "P-07: the insertion bars of kept blocks stay with them and bars of dropped blocks go", "text that reads like a line attribute stays part of the key".
- Method: test/page/contentPatchInChromium.test.ts (A line inserted above keeps the blocks below, in Chromium on the rendered page, edit mode off and on, with and without frontmatter): every line number equals that of a full load of the new text.
- Method: test/page/modules/contentMorph.test.ts (S11): "applyDelta keeps the unchanged elements of the changed chunk and rebuilds only the changed one"; test/page/contentPatchDeltaInChromium.test.ts (S11, in Chromium): "a delta rebuilds only the changed blocks of its chunk and keeps the other ones in place".
- Method: test/page/runtimeContentPatch.test.ts (What the key of a block holds, edit mode row): "P-07: edit mode keeps the insertion point of a block that did not change and moves its line".
- Method: test/page/modules/contentMorph.test.ts (A block the page rewrote is rebuilt): "a block the page rewrote is rebuilt by the next patch, even when its host HTML is unchanged", "invalidating a node outside the recorded blocks changes nothing"; test/page/runtimeTableCellStale.test.ts: "a table whose cell was left with Tab is rebuilt by a patch that carries the first render again", "a table the page did not write into is kept by a patch with the same HTML".
- Criteria: Equal shell keys and context keys give a patch and the page document is not reassigned; readPreviewConfiguration returns true for no value and false for false, and updatePreview patches only when the value is true; the page identifiers equal those of the last applied patch; the posted message carries the new documentId, revision and requestId; context.initialState.openDisclosures lists the open indexes before restoreState; window.scrollY after the patch equals the anchor target or the previous value; no element with data-sphinx-preview-pending-overlay and no link tooltip element remains; kept nodes are identical objects in the document.
- Method (S17): test/page/editCostInChromium.test.ts (the four counters, in Chromium, at 250 and 1,000 blocks), test/page/modules/stateByPosition.test.ts (tabs and chips after a patch above them equal those after a whole patch), test/page/modules/commentThreadsUpdate.test.ts (the threads planned again), test/page/contentPatchDeltaInChromium.test.ts (the bars, the handles, the link hints and the open dropdowns after a delta) and both editEqualityInChromium tests.
- Criteria (S15 and S16): the counters of `pageParseCounter.ts` (page parses, whole page texts built, full plans run) read 0 after one edit of a document rendered by chunks; the characters are those of the `previewContentPatch` message only (the source text posted after each render is not counted); after a comment the page keeps its document and the line of each block equals the line of the same block in a freshly loaded page.
- Method (S13): in test/host-web/editEqualityInChromium.test.ts the cases of the two shipped documents (docs/how-we-test.md and docs/user/review-comments.md) count, they are no to-dos; only the cases of a change of the frontmatter and of an `eq` role are.
- Method: test/page/editEqualitySharding.test.ts (S13, without a browser): a corpus document with nothing to edit fails, as does a shipped document with an edit that leaves its text unchanged, with the file and the cause named; both editEqualityInChromium tests run the same check in the test of each document, before Chromium starts.
- Method: test/core/render/scanCost.test.ts ("CR 686: reading the tags of a line reads no more of each character for 400 tags never closed than for 200": the characters each attempt of the expressions reads per character of the line, not a time) and test/core/render/scanEquivalence.test.ts ("a document is cut where it was when the tags of a line were read on the whole line") (S18).
- Method (S20): test/core/render/longLineCost.test.ts counts the characters each expression tries in the long line at two lengths (equal per character within 10 %, with the same cuts and link definitions as with a short line); test/core/render/scanEquivalence.test.ts compares the footnote, label and bracket scans, the cuts and the link definitions with those of the former expressions on random texts and documents.
- Statement detail (scenario S5): the page reports ready after it applies a patch.
- Memory rule (S19): the chunk, sanitize and highlight caches evict nothing while a render that uses them runs. When the last such render ends, every entry it read or wrote stays, one over the cost bound included, and the other entries are evicted, least recently used first, until they fit the bounds: 256 chunks and about 8 million characters, 256 sanitized chunks and about 12 million characters, 400 code blocks and about 4 million characters. Renders that overlap count as one; a render that fails or falls back to the whole document ends too; a render that reads and writes no entry evicts nothing. For the highlight cache the render is the whole render of the document. In a document rendered by chunks only the chunks rendered again highlight their code blocks, so the blocks of the other chunks count among the others.
- Method (S19): test/core/render/cacheBound.test.ts (the second render and the second sanitize pass of more than 256 chunks, more than 400 code blocks, a code block over the cost bound, a one-word edit in the first, a middle and the last chunk) and test/core/render/cacheBoundMemory.test.ts (what is kept besides the last render, failing, falling back and overlapping renders, the same page with warm and empty caches).
- Criteria (S19): the number of chunks rendered and sanitized again and the number of grammar runs are counted, not timed.
- Memory rule (S21): the list of requests read off a chunk (by base directory and chunk key, 256 chunks and about 2 million characters) and the answer of the tag check (by chunk key, 256 chunks) follow the rule of S19. What is kept is a list of requests and an answer about the text of the chunk, never a decision of the resource policy.
- Method (S21): test/session/webview.keystrokeCost.test.ts (the characters given to the search and to the tag check after a one-word edit, at two sizes), test/session/webview.chunkedContent.test.ts (the requests by chunk equal those of the whole HTML, a file added and removed, the delta that carries its chunk (S11), a shared render, a preview session, the whole-page fallback and the PlantUML JAR), test/session/baselineDiff.test.ts (the baseline), test/node-services/renderWorker.test.ts and test/host-memory/browserRenderWorker.test.ts (the three renderer paths).
- Criteria (S21): characters given and joins of the whole HTML are counted, not timed.

### Known issues

- Known issue: an edit in a block that has an incoming-change mark may cost a query of the whole document, since the edit changes the ranges the host posts (SwRS-MDOKFSTUDIO-REVIEW-040). A line added or removed costs a read of the blocks below it: their line numbers are written, and the comment threads anchored below it are planned again. The blank-line blocks below the change keep their element and take their new line number; a blank-line block among the changed blocks, an open blank-line editor or a change next to a blank run places the blank lines again with a read of the whole content.
- Known issue: where the chunks are cut follows the number of lines in a long stretch without headings, so lines added there (the thread block of a comment included) move the later cuts and the next edit posts much more of the content, all of it for a comment near the top of 1,000 blocks without a heading. A document with headings keeps its cuts.

### Related requirements

- SwRS-MDOKFSTUDIO-WORK-016: the conditions that load a new page document instead of a patch

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-WORK-003](../../strs/workspace/StRS-MDOKFSTUDIO-WORK-003.md): A writer sees the preview update in place as the text changes
<!-- okf:links:end -->
