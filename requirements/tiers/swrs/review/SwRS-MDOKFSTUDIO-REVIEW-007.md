---
type: SwRS
id: SwRS-MDOKFSTUDIO-REVIEW-007
uuid: 330b13b9-086b-446d-9c63-e192b4001065
title: A changed block shows as a card against its last-commit block
description: While the side-by-side diff is on and a baseline for the current
  render is held, the page SHALL replace each block changed since the last
  commit by a card with the rendered last-commit block on the left and the
  rendered current block on the right, and show the original blocks again when
  the diff goes off.
project: markdown-okf-schema-studio
scope: review
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-REVIEW-007
relates_to:
- SwRS-MDOKFSTUDIO-REVIEW-077
- SwRS-MDOKFSTUDIO-REVIEW-078
scenarios:
- id: S1
  title: Cards for changed blocks
- id: S2
  title: Going back
- id: S3
  title: A well-formed baseline message
- id: S4
  title: Dropped baseline messages
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/protocol/hostToPage.ts
- src/page/features/hostHandlers.ts
- src/page/modules/sideBySide.ts
tested_in_files:
- test/core/mapping/lineHunks.test.ts
- test/core/mapping/wordDiff.test.ts
- test/core/preview/previewStyles.test.ts
- test/core/protocol/hostToPage.holes.test.ts
- test/core/protocol/hostToPage.test.ts
- test/integration/realWindowGaps.ts
- test/page/runtimePageControls.test.ts
- test/page/sideBySideCards.test.ts
- test/visual/capture_sbs_checks.py
default_owner_email: gaetan@xeberon.net
supersedes: []
---

## A changed block shows as a card against its last-commit block

### Normative behavior

While the side-by-side diff is on and a baseline for the current render is held, the page SHALL
replace each block changed since the last commit by a card with the rendered last-commit block on
the left and the rendered current block on the right, and show the original blocks again when the
diff goes off.

### Scenario S1 (nominal): Cards for changed blocks

| Input | Outcome |
| --- | --- |
| A block with changed words | a card of two columns: the block at the last commit on the left with the removed words marked, the current block on the right with the added words marked; the original block is hidden |
| An added block | a card with an empty left side |
| A removed block | a card with the removed block on the left and an empty right side, in the place of the removal |
| A list or table with a changed item or row | one card with the whole list or table on both sides |
| A paragraph removed next to an edited one (one hunk holds both) | the edited paragraph is a card with its own text at the last commit on the left (the one that shares the most words with it); the removed paragraph is a card with an empty right side, before or after it in source order |
| Two blocks inside one hunk that holds one block at the last commit | the block that shares the most words with it keeps it on its left; the other is an added block |
| An unchanged block | shown as it is, no card |

### Scenario S2 (boundary): Going back

| Input | Outcome |
| --- | --- |
| The diff switched off, or edit mode on | the cards go away and the original blocks show again |
| A baseline of an older render than the page content | no card is made |
| A baseline whose hunks are empty | no card is made |
| The page content is patched | the cards are made again from the held baseline when it matches the new content |

### Scenario S3 (nominal): A well-formed baseline message

| Input | Outcome |
| --- | --- |
| previewBaselineDiff with an html string, hunks of non-negative integers whose ends are at least one before their starts and a boolean available | accepted for the current render |

### Scenario S4 (refusal): Dropped baseline messages

| Input | Outcome |
| --- | --- |
| previewBaselineDiff with a non-string html, no hunks, a negative or fractional line, an end more than one before its start, a null hunk, or no boolean available | dropped |
| A baseline with available false | no card is made; the page shows the no-comparison message of SwRS-MDOKFSTUDIO-REVIEW-056 |
| An html of more than 20 MiB, or more than 100 000 hunks | dropped |
| A baseline message of a stale render | dropped |

### Verification notes

- Method: real window: scenario incoming-changes of test/integration/realInput (reads the cards, the marked words and the hidden originals in a VS Code window), test/page/runtimePageControls.test.ts (`CR147: a baseline sent while the diff is off is answered by telling the host it is off`), test/core/preview/previewStyles.test.ts (cards CSS), test/page/sideBySideCards.test.ts (`CR234: a paragraph removed next to an edited one is a removed card, the edited one is paired with its own last-commit text`, `CR234: two blocks inside one hunk do not share a last-commit block: the closer keeps it, the other is added`), test/core/mapping/wordDiff.test.ts (`CR234: the shared-word ratio of two texts`).
- Criteria: In the real window the page holds one card per changed block with the expected sides and marked words, none for unchanged blocks, and the original blocks are back when the diff is off. On the DOM stand-in the cards of a hunk that holds a removed and an edited paragraph come in source order with the expected kinds and sides.
- Method: test/core/protocol/pageToHost.test.ts (`CR147: previewSideBySideChanged carries a boolean and names the current render`) and test/core/protocol/hostToPage.test.ts (`CR147: a baseline message needs an html string and well-formed hunks`, and the rule table tests that list previewBaselineDiff as a render message).
- Criteria: Each malformed message is rejected by its validator; a well-formed one passes the filter on the current page.
- Detail: Inside one hunk the left keeps only the last-commit block that shares the most words with the current block, each last-commit block kept by one block at most; the other last-commit blocks of the hunk show as removed blocks in their source order.
- Detail: An added block has an empty left side and a removed block an empty right side; unchanged blocks are left as they are; a stale baseline shows the original blocks.
- Detail: The baseline message previewBaselineDiff is accepted only with an html string of at most 20 MiB, at most 100 000 hunks of non-negative integer lines whose ends are not more than one before their starts, and a boolean available, for the current render; any other is dropped.
- Detail: The marks on the words of a card are SwRS-MDOKFSTUDIO-REVIEW-077 and the hunks are SwRS-MDOKFSTUDIO-REVIEW-078.

### Related requirements

- SwRS-MDOKFSTUDIO-REVIEW-005: the baseline it shows.
- SwRS-MDOKFSTUDIO-REVIEW-056: the message of a baseline marked unavailable.
- SwRS-MDOKFSTUDIO-REVIEW-034: the green bars it replaces while on.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-REVIEW-007](../../strs/review/StRS-MDOKFSTUDIO-REVIEW-007.md): A writer compares each changed block with its last commit side by side
- Relates to:
  - [SwRS-MDOKFSTUDIO-REVIEW-077](SwRS-MDOKFSTUDIO-REVIEW-077.md): A changed card marks its removed and added words
  - [SwRS-MDOKFSTUDIO-REVIEW-078](SwRS-MDOKFSTUDIO-REVIEW-078.md): The changed blocks are found from line hunks between two texts
<!-- okf:links:end -->
