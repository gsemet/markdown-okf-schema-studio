---
type: SwRS
id: SwRS-MDOKFSTUDIO-REVIEW-071
uuid: 27b7115e-f45e-4f05-8abf-ae5208efbf0c
title: Resolve and delete messages name a thread; resolve carries a flag
description: When a previewCommentResolve or previewCommentDelete message
  reaches the host, the extension SHALL drop it without an answer unless it has
  a non-empty thread id and, for resolve, a boolean resolved flag.
project: markdown-okf-schema-studio
scope: review-annotations
req_lifecycle: superseded
status: deprecated
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-REVIEW-003
depends_on:
- SwRS-MDOKFSTUDIO-TRUST-052
- SwRS-MDOKFSTUDIO-TRUST-005
- SwRS-MDOKFSTUDIO-TRUST-065
annotation_exemption: true
exemption_reason: "Superseded by SwRS-MDOKFSTUDIO-REVIEW-074; no marker expected."
derived_by: []
implemented_in_files: []
tested_in_files: []
default_owner_email: gaetan@xeberon.net
superseded_by:
- SwRS-MDOKFSTUDIO-REVIEW-074
---

## Resolve and delete messages name a thread; resolve carries a flag

### Normative behavior

When a previewCommentResolve or previewCommentDelete message reaches the host, the extension SHALL drop it without an answer unless it has a non-empty thread id and, for resolve, a boolean resolved flag.

### Scenario (nominal): Valid messages

- GIVEN a previewCommentResolve message with a thread id and resolved true, and a previewCommentDelete message with a thread id
- WHEN the messages are validated
- THEN both are accepted

### Scenario (refusal): Invalid messages

| Input | Outcome |
| --- | --- |
| previewCommentResolve or previewCommentDelete with an empty thread id | dropped without an answer |
| previewCommentResolve with a resolved flag that is not a boolean | dropped without an answer |

### Verification notes

- Method: test/core/protocol/pageToHost.test.ts (unit test `T44: previewCommentResolve and previewCommentDelete validate the thread id and the flag`: scenarios valid messages, invalid messages).
- Criteria: The validators accept only the valid shapes.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-REVIEW-003](../../strs/review-annotations/StRS-MDOKFSTUDIO-REVIEW-003.md): A reviewer comments, replies, resolves and deletes, and no comment is lost
- Depends on:
  - [SwRS-MDOKFSTUDIO-TRUST-052](../trust-security/SwRS-MDOKFSTUDIO-TRUST-052.md): Every page message has a registered type and a valid envelope before any handler runs
  - [SwRS-MDOKFSTUDIO-TRUST-005](../trust-security/SwRS-MDOKFSTUDIO-TRUST-005.md): The host handles the page messages of every preview, whatever the trust
  - [SwRS-MDOKFSTUDIO-TRUST-065](../trust-security/SwRS-MDOKFSTUDIO-TRUST-065.md): A page message is matched to the shown render or document by the gate of its type
- Superseded by:
  - [SwRS-MDOKFSTUDIO-REVIEW-074](SwRS-MDOKFSTUDIO-REVIEW-074.md): Reply, resolve, reopen and delete of a comments-file thread change that thread only, and a malformed message changes nothing
<!-- okf:links:end -->
