---
type: StRS
id: StRS-MDOKFSTUDIO-REVIEW-007
uuid: 5675a743-4dac-4494-a1e5-7b2153065f78
title: A writer compares each changed block with its last commit side by side
description: When a writer turns on the side-by-side diff for a Git-tracked file
  that differs from its last commit, Markdown OKF Studio SHALL show each changed
  block as a card with the last-commit block on the left and the current block
  on the right, mark the removed and added words, and show the original blocks
  again when the diff goes off.
project: markdown-okf-schema-studio
scope: review
req_lifecycle: proposed
status: stable
origin: native
tier: StRS
derives_from: []
scenarios:
- id: S1
  title: Compare a changed block with its last-commit version
- id: S2
  title: Keep the comparison while moving between documents
user_need: A writer needs to read what changed in a block next to what the block
  said at the last commit, word by word, unsaved edits included, and to go back
  to the plain document when the comparison is not needed, so that a change is
  judged against what it replaced.
derived_by:
- SwRS-MDOKFSTUDIO-REVIEW-005
- SwRS-MDOKFSTUDIO-REVIEW-006
- SwRS-MDOKFSTUDIO-REVIEW-007
- SwRS-MDOKFSTUDIO-REVIEW-056
- SwRS-MDOKFSTUDIO-REVIEW-077
- SwRS-MDOKFSTUDIO-REVIEW-078
default_owner_email: gaetan@xeberon.net
tested_in_files:
- test/walks/review.test.ts
accepted_in_files:
- test/integration/realWindowGaps.ts
---

## A writer compares each changed block with its last commit side by side

### Normative behavior

When a writer turns on the side-by-side diff for a Git-tracked file that differs from its last
commit, Markdown OKF Studio SHALL show each changed block as a card with the last-commit block on
the left and the current block on the right, mark the removed and added words, and show the original
blocks again when the diff goes off.

### Preserved stakeholder intent

A writer needs to read what changed in a block next to what the block said at the last commit, word
by word, unsaved edits included, and to go back to the plain document when the comparison is not
needed, so that a change is judged against what it replaced.

### Rationale and constraints

- Files that Git does not know, other schemes and untrusted workspaces have no comparison: the preview shows no card and says so in one message while the diff is on.
- The choice belongs to the preview panel: it stays while the writer moves between documents (a link, Back, Next, another document of the panel), and a new panel starts with the diff off.
- Only the changed blocks become cards; the cards show no editing control, so the button is disabled in edit mode.
- The word marks never change the text of either side.
- Turning the diff off puts the original blocks back untouched.

### Use case diagram

```mermaid
sequenceDiagram
    actor Writer
    participant Page as Preview
    participant Host
    participant Git as Git extension
    Writer->>Page: press the Side-by-side button
    Page->>Host: the diff is on
    Host->>Git: read the file at the last commit
    Git-->>Host: the text at the last commit
    Host->>Page: the rendered last-commit blocks and the changed hunks
    Page->>Page: show each changed block as a card, last commit left and current right
    Page-->>Writer: removed and added words are marked
    Writer->>Page: press the button again
    Page-->>Writer: the original blocks are back
```

### Main paths

#### Path S1: Compare a changed block with its last-commit version

1. A file tracked by Git differs from its last commit
   - SwRS-MDOKFSTUDIO-REVIEW-006: the writer presses the Side-by-side button and the page tells the host that the diff is on
   - Option SwRS-MDOKFSTUDIO-REVIEW-006 (refusal): the button is disabled in edit mode
2. The host is told the diff is on
   - SwRS-MDOKFSTUDIO-REVIEW-005: the host renders the last-commit text and posts it with the hunks
   - SwRS-MDOKFSTUDIO-REVIEW-078: the hunks are the line ranges that differ between the two texts
   - Option SwRS-MDOKFSTUDIO-REVIEW-005 (refusal): an untracked file has an empty baseline
3. The page holds the baseline
   - SwRS-MDOKFSTUDIO-REVIEW-007: each changed block becomes a card, last commit left and current right
   - SwRS-MDOKFSTUDIO-REVIEW-077: the removed and added words of each card are marked
4. Changed blocks show as cards
   - SwRS-MDOKFSTUDIO-REVIEW-006: pressing the button again turns the diff off
5. The original blocks are back

#### Path S2: Keep the comparison while moving between documents

1. The writer has turned the Side-by-side diff on in a preview panel
   - SwRS-MDOKFSTUDIO-REVIEW-006: the panel keeps the choice and a page it loads starts with it
2. The writer follows a link, goes Back or Next, or opens another document in the panel
   - SwRS-MDOKFSTUDIO-REVIEW-005: the host compares each document with its own last commit, never with another document's
3. The new document is tracked by Git and differs from its last commit
   - SwRS-MDOKFSTUDIO-REVIEW-007: its changed blocks are cards at once, with no click
   - Option SwRS-MDOKFSTUDIO-REVIEW-056 (refusal): the document has no comparison (not known to Git, an untrusted workspace, not a file) and the page says so in one message instead of showing nothing
4. The writer turns the diff off in the new document
   - SwRS-MDOKFSTUDIO-REVIEW-006: the next document starts with it off

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derived by:
  - [SwRS-MDOKFSTUDIO-REVIEW-005](../../swrs/review/SwRS-MDOKFSTUDIO-REVIEW-005.md): The host posts the baseline rendering while the diff is on
  - [SwRS-MDOKFSTUDIO-REVIEW-006](../../swrs/review/SwRS-MDOKFSTUDIO-REVIEW-006.md): The Side-by-side button switches the diff and is off in edit mode
  - [SwRS-MDOKFSTUDIO-REVIEW-007](../../swrs/review/SwRS-MDOKFSTUDIO-REVIEW-007.md): A changed block shows as a card against its last-commit block
  - [SwRS-MDOKFSTUDIO-REVIEW-056](../../swrs/review/SwRS-MDOKFSTUDIO-REVIEW-056.md): A document with no last-commit comparison says so in the diff
  - [SwRS-MDOKFSTUDIO-REVIEW-077](../../swrs/review/SwRS-MDOKFSTUDIO-REVIEW-077.md): A changed card marks its removed and added words
  - [SwRS-MDOKFSTUDIO-REVIEW-078](../../swrs/review/SwRS-MDOKFSTUDIO-REVIEW-078.md): The changed blocks are found from line hunks between two texts
<!-- okf:links:end -->
