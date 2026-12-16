---
type: SwRS
id: SwRS-MDOKFSTUDIO-REVIEW-077
uuid: ee5270ac-b4fa-423b-91ed-793d0d197e02
title: A changed card marks its removed and added words
description: When the page shows a card for a changed block, Markdown OKF Studio
  SHALL mark the removed words on the left and the added words on the right,
  comparing the block at the last commit with the current block word by word,
  and mark every word of both when the comparison would be too large.
project: markdown-okf-schema-studio
scope: review
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-REVIEW-007
relates_to:
- SwRS-MDOKFSTUDIO-REVIEW-007
scenarios:
- id: S1
  title: Changed words of a card
- id: S2
  title: Word diff size limit
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/mapping/wordDiff.ts
tested_in_files:
- test/core/mapping/lineHunks.test.ts
- test/core/mapping/wordDiff.test.ts
- test/integration/realWindowGaps.ts
- test/page/sideBySideCards.test.ts
default_owner_email: gaetan@xeberon.net
---

## A changed card marks its removed and added words

### Normative behavior

When the page shows a card for a changed block, Markdown OKF Studio SHALL mark the removed words on
the left and the added words on the right, comparing the block at the last commit with the current
block word by word, and mark every word of both when the comparison would be too large.

### Scenario S1 (nominal): Changed words of a card

| Input | Outcome |
| --- | --- |
| Two identical texts | no range on either side |
| One word replaced | that word is removed on the old side and added on the new side |
| Several consecutive words replaced | one range per run, the space between them included |
| Separate changes | separate ranges |
| Words only inserted or only deleted | ranges on one side only |
| Texts that come in pieces (text nodes) | compared as one text in which a piece boundary separates words, the ranges given inside their piece |

### Scenario S2 (boundary): Word diff size limit

| Input | Outcome |
| --- | --- |
| Texts of more than 4 000 000 word pairs | all words of both texts are marked |

### Verification notes

- Method: test/core/mapping/wordDiff.test.ts (unit tests `CR147: identical texts have no changed word`, `CR147: a replaced word is removed on the left and added on the right`, `CR147: consecutive changed words of a card are one range, separate ones are separate`, `CR147: inserted and deleted words only mark one side`, `CR147: an empty side marks all of the other`, `CR147: pieces of text are compared as one text and the ranges come back inside their piece`: scenario changed words of a card; `CR147: a very long pair marks everything`: scenario word diff size limit).
- Criteria: The ranges slice to the expected words; above MAX_WORD_DIFF_CELLS = 4 000 000 the single range covers all words.
- Detail: The removed and added words are the character ranges found by comparing the two blocks word by word, consecutive changed words merged into one range.
- Detail: The comparison is too large above 4 000 000 word pairs.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-REVIEW-007](../../strs/review/StRS-MDOKFSTUDIO-REVIEW-007.md): A writer compares each changed block with its last commit side by side
- Relates to:
  - [SwRS-MDOKFSTUDIO-REVIEW-007](SwRS-MDOKFSTUDIO-REVIEW-007.md): A changed block shows as a card against its last-commit block
<!-- okf:links:end -->
