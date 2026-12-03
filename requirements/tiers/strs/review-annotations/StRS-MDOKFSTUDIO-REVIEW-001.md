---
type: StRS
id: StRS-MDOKFSTUDIO-REVIEW-001
uuid: 3feae4eb-bda5-4d73-8e9f-3d6a46cae5fe
title: A reviewer reads review threads on the text, and unplaceable ones are
  kept
description: "When a document holds review threads in its Markdown (or, read-only,
  in a comments file next to it), the Studio SHALL highlight each thread's marked
  passage in the preview, open the thread when the reviewer selects the highlight,
  and list a thread whose markers are missing, duplicated or out of order among the
  orphaned comments with its reason, keeping it in the document."
project: markdown-okf-schema-studio
scope: review-annotations
req_lifecycle: approved
status: stable
approved_by: gaetan@xeberon.net
approved_at: '2026-12-03T18:35:16+01:00'
verified:
  by: human:gaetan@xeberon.net
  at: '2026-12-03T18:35:16+01:00'
origin: native
tier: StRS
derives_from: []
scenarios:
- id: S1
  title: Open a thread from its highlight
- id: S2
  title: A thread comes back after an undo
user_need: As a reviewer, I see where each discussion sits in the document and
  read it where it applies, I prefer a thread listed as orphaned over a thread
  attached to the wrong text, and I trust that a damaged comments file is never
  shown half and never lost by a later comment.
derived_by:
- SwRS-MDOKFSTUDIO-REVIEW-001
- SwRS-MDOKFSTUDIO-REVIEW-004
- SwRS-MDOKFSTUDIO-REVIEW-012
- SwRS-MDOKFSTUDIO-REVIEW-017
- SwRS-MDOKFSTUDIO-REVIEW-021
- SwRS-MDOKFSTUDIO-REVIEW-028
- SwRS-MDOKFSTUDIO-REVIEW-100
- SwRS-MDOKFSTUDIO-REVIEW-101
- SwRS-MDOKFSTUDIO-REVIEW-107
- SwRS-MDOKFSTUDIO-REVIEW-119
- SwRS-MDOKFSTUDIO-REVIEW-216
- SwRS-MDOKFSTUDIO-REVIEW-219
- SwRS-MDOKFSTUDIO-REVIEW-224
- SwRS-MDOKFSTUDIO-REVIEW-227
default_owner_email: gaetan@xeberon.net
---

## A reviewer reads review threads on the text, and unplaceable ones are kept

### Normative behavior

When a document holds review threads in its Markdown (or, read-only, in a comments file next to it), the Studio SHALL highlight each thread's marked passage in the preview, open the thread when the reviewer selects the highlight, and list a thread whose markers are missing, duplicated or out of order among the orphaned comments with its reason, keeping it in the document.

### Preserved stakeholder intent

As a reviewer, I see where each discussion sits in the document and read it where it applies, I prefer a thread listed as orphaned over a thread attached to the wrong text, and I trust that a damaged comments file is never shown half and never lost by a later comment.

### Rationale and constraints

- A thread of the document is a pair of hidden markers around its passage and a hidden thread block; a resolved thread is shown dimmed.
- A thread of a review comments file, named after the document and next to it, is shown read-only until its first action: it is highlighted on its quoted text, and listed as orphaned, kept in the file, when that text cannot be found with confidence.
- A thread whose passage cannot be shown in the page stays reachable through a badge or the orphaned comments box.
- An orphaned thread is never deleted or re-attached by the Studio on its own.
- When the review comments file of a document is not valid, the Studio shows none of its threads, warns the reviewer once and leaves the file untouched.
- A file that is too large, not JSON, of another version or with one bad thread counts as not valid.

### Use case diagram

```mermaid
sequenceDiagram
    actor Reviewer
    participant Host
    participant Doc as Document
    participant File as Comments file
    participant Page as Preview
    Host->>Doc: read the markers and thread blocks
    Host->>File: read the comments file, when there is one
    alt the file is valid or absent
        Host->>Page: the threads of both
    else the file is not valid
        Host->>Page: the threads of the document
        Host-->>Reviewer: one warning, the file stays untouched
    end
    Page->>Page: highlight each passage and list the orphans
    Reviewer->>Page: click a highlight
    Page-->>Reviewer: the thread popover
```

### Main paths

#### Path S1: Open a thread from its highlight

1. A document with review threads is shown
   - SwRS-MDOKFSTUDIO-REVIEW-227: the host posts each thread of the document, anchored or orphaned with its reason
   - Option SwRS-MDOKFSTUDIO-REVIEW-012 (nominal): the threads of a comments file next to the document are posted with them
   - Option SwRS-MDOKFSTUDIO-REVIEW-004 (refusal): a comments file with any problem or over its limits is ignored
2. The threads reach the page
   - SwRS-MDOKFSTUDIO-REVIEW-227: the passage between the two markers of each anchored thread is highlighted
   - Option SwRS-MDOKFSTUDIO-REVIEW-017 (nominal): the quote of a comments file thread is highlighted once in its block
   - Option SwRS-MDOKFSTUDIO-REVIEW-028 (nominal): a thread that cannot be placed is listed in the Orphaned comments box
3. The marked passage is highlighted
   - SwRS-MDOKFSTUDIO-REVIEW-021: the reader clicks the highlight, or presses Enter or Space on it, and the thread popover opens
4. The thread popover lists the comments

#### Path S2: A thread comes back after an undo

1. A thread is listed in the Orphaned comments box
   - SwRS-MDOKFSTUDIO-REVIEW-227: the markers come back and the thread is highlighted between them again
   - Option SwRS-MDOKFSTUDIO-REVIEW-219 (nominal): the quote of a comments file thread is found again and it is placed on the found lines
2. The marked passage is highlighted

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derived by:
  - [SwRS-MDOKFSTUDIO-REVIEW-001](../../swrs/review-annotations/SwRS-MDOKFSTUDIO-REVIEW-001.md): The review comments file next to a document holds its threads as data
  - [SwRS-MDOKFSTUDIO-REVIEW-004](../../swrs/review-annotations/SwRS-MDOKFSTUDIO-REVIEW-004.md): A review comments file with any problem or over its limits is ignored with one warning
  - [SwRS-MDOKFSTUDIO-REVIEW-012](../../swrs/review-annotations/SwRS-MDOKFSTUDIO-REVIEW-012.md): The host posts the review threads of the document and of its comments file and follows their changes
  - [SwRS-MDOKFSTUDIO-REVIEW-017](../../swrs/review-annotations/SwRS-MDOKFSTUDIO-REVIEW-017.md): The quote of a thread is highlighted once in its block, also over a line break of the source
  - [SwRS-MDOKFSTUDIO-REVIEW-021](../../swrs/review-annotations/SwRS-MDOKFSTUDIO-REVIEW-021.md): A highlight, badge or orphan entry opens the thread popover
  - [SwRS-MDOKFSTUDIO-REVIEW-028](../../swrs/review-annotations/SwRS-MDOKFSTUDIO-REVIEW-028.md): Threads that cannot be placed are listed in the Orphaned comments box
  - [SwRS-MDOKFSTUDIO-REVIEW-100](../../swrs/review-annotations/SwRS-MDOKFSTUDIO-REVIEW-100.md): A thread follows its quote in the plain text, narrowed by its context, or is orphaned and keeps its lines
  - [SwRS-MDOKFSTUDIO-REVIEW-101](../../swrs/review-annotations/SwRS-MDOKFSTUDIO-REVIEW-101.md): A thread whose quote is gone or ambiguous is orphaned and keeps its lines
  - [SwRS-MDOKFSTUDIO-REVIEW-107](../../swrs/review-annotations/SwRS-MDOKFSTUDIO-REVIEW-107.md): A slightly changed quote is followed by a bounded fuzzy search
  - [SwRS-MDOKFSTUDIO-REVIEW-119](../../swrs/review-annotations/SwRS-MDOKFSTUDIO-REVIEW-119.md): A comments file is never written when the document is saved
  - [SwRS-MDOKFSTUDIO-REVIEW-216](../../swrs/review-annotations/SwRS-MDOKFSTUDIO-REVIEW-216.md): A quote over a line break of the source is highlighted
  - [SwRS-MDOKFSTUDIO-REVIEW-219](../../swrs/review-annotations/SwRS-MDOKFSTUDIO-REVIEW-219.md): An orphaned thread whose quote returns is placed again
  - [SwRS-MDOKFSTUDIO-REVIEW-224](../../swrs/review-annotations/SwRS-MDOKFSTUDIO-REVIEW-224.md): A posted thread list changes only the elements of the threads that differ
  - [SwRS-MDOKFSTUDIO-REVIEW-227](../../swrs/review-annotations/SwRS-MDOKFSTUDIO-REVIEW-227.md): A thread of the document is posted anchored or orphaned with its reason
<!-- okf:links:end -->
