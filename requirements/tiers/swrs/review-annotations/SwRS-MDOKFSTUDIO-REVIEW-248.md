---
type: SwRS
id: SwRS-MDOKFSTUDIO-REVIEW-248
uuid: 028f56ce-9c16-435d-a1bd-2629c5f172c8
title: A picture target is found by its rank and its address between the markers
description: >-
  When the document is read, the review model SHALL take the target of a picture thread
  as found when the picture of its rank between its markers exists and has the address
  it names, SHALL otherwise take it as not found, and SHALL look nowhere else and
  rewrite nothing.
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
  title: The picture is found
- id: S2
  title: The picture is gone
- id: S3
  title: The page is told
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/comments/inFileSource.ts
- src/core/comments/shownPictures.ts
tested_in_files:
- test/core/comments/imageTarget.test.ts
- test/session/imageComments.test.ts
default_owner_email: gaetan@xeberon.net
---

## A picture target is found by its rank and its address between the markers

### Normative behavior

When the document is read, the review model SHALL take the target of a picture thread as found when the picture of its rank between its markers exists and has the address it names, SHALL otherwise take it as not found, and SHALL look nowhere else and rewrite nothing.

### Scenario S1 (nominal): The picture is found

- GIVEN a thread whose target names the rank and address of a picture between its markers, an inline SVG picture being named by its rank alone
- WHEN the document is read, whether or not the picture loads
- THEN the target is found

### Scenario S2 (boundary): The picture is gone

- GIVEN a picture removed from between the markers, replaced by text, or whose address changed, also when the framed address stands elsewhere in the document
- WHEN the document is read
- THEN the target is not found, the stored target is unchanged and no other picture takes it

### Scenario S3 (nominal): The page is told

- GIVEN an anchored thread with an image target
- WHEN the host posts the threads
- THEN the thread carries its target and `targetNotFound` when it is not found

### Verification notes

- Method: test. `test/core/comments/imageTarget.test.ts`, `test/session/imageComments.test.ts`.
- Criteria: every scenario above passes against `src/core/comments/inFileSource.ts`.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-REVIEW-003](../../strs/review-annotations/StRS-MDOKFSTUDIO-REVIEW-003.md): A reviewer comments, replies, resolves and deletes, and no comment is lost
<!-- okf:links:end -->
