---
type: SwRS
id: SwRS-MDOKFSTUDIO-REVIEW-078
uuid: ae4c747d-898d-46d0-ad9e-56e317f69d36
title: The changed blocks are found from line hunks between two texts
description: When Markdown OKF Studio compares the text at the last commit with
  the current text, Markdown OKF Studio SHALL report the differing lines as
  hunks of line ranges, merge hunks that only blank lines separate, ignore
  differences of line endings, and report one hunk when the difference is too
  large.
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
  title: Hunks with both sides
- id: S2
  title: Hunk size limits and block mapping
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/mapping/lineDiff.ts
tested_in_files:
- test/core/mapping/lineHunks.test.ts
- test/core/protocol/hostToPage.holes.test.ts
- test/page/sideBySideCards.test.ts
default_owner_email: gaetan@xeberon.net
---

## The changed blocks are found from line hunks between two texts

### Normative behavior

When Markdown OKF Studio compares the text at the last commit with the current text, Markdown OKF Studio SHALL report
the differing lines as hunks of line ranges, merge hunks that only blank lines separate, ignore
differences of line endings, and report one hunk when the difference is too large.

### Scenario S1 (nominal): Hunks with both sides

| Input | Outcome |
| --- | --- |
| Two identical texts, or texts that differ only by line endings | no hunk |
| One line modified | one hunk with the same line on both sides |
| Lines added | a hunk whose base side is empty (base end one before base start) |
| Lines removed | a hunk whose current side is empty (end one before start) |
| Two separate edits | two hunks |
| Lines removed and added before the next common line | one hunk |
| Lines removed (or added) next to a changed line, only blank lines between them on both sides | one hunk that holds both and the blank lines between them |
| Lines removed (or added) next to a changed line, a heading or any other non-blank line between them | two hunks |
| Two changed lines (both sides not empty), only blank lines between them | two hunks |

### Scenario S2 (boundary): Hunk size limits and block mapping

| Input | Outcome |
| --- | --- |
| More than 20 000 differing lines, or more than 2000 edits | one hunk covers the whole differing middle |
| A block of the current text and the hunks | the block is changed when it meets a hunk with current lines or holds a removal; its base lines are the base side of the hunk it lies in, or its own lines shifted by the hunks before it |

### Verification notes

- Method: test/core/mapping/lineHunks.test.ts (unit tests `CR147: identical texts have no hunk, line endings do not count`, `CR147: a hunk gives the base lines and the current lines`, `CR147: added lines have an empty base side and removed lines an empty current side`, `CR147: separate edits are separate hunks`, `CR147: lines removed and added before the next common line form one hunk`, `CR234: a removal next to a changed line across a blank line is one hunk`, `CR234: a removal is never merged across a heading or a text line`: scenario hunks with both sides; `CR147: above the size caps the whole differing middle is one hunk`, `CR147: a block is changed when it meets added lines or holds a removal`, `CR147: the base lines of a block follow the hunks`: scenario hunk size limits and block mapping).
- Criteria: The hunks equal the expected base and current line ranges; the whole middle is one hunk above MAX_DIFF_LINES = 20000 and MAX_DIFF_EDITS = 2000; the changed test and the base lines of a block match the expected values.
- Detail: A hunk gives the last-commit lines and the current lines as 1-based inclusive ranges, with an empty side for lines only added or only removed.
- Detail: The difference is too large when more than 20 000 lines differ or more than 2000 edits are needed.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-REVIEW-007](../../strs/review/StRS-MDOKFSTUDIO-REVIEW-007.md): A writer compares each changed block with its last commit side by side
- Relates to:
  - [SwRS-MDOKFSTUDIO-REVIEW-007](SwRS-MDOKFSTUDIO-REVIEW-007.md): A changed block shows as a card against its last-commit block
<!-- okf:links:end -->
