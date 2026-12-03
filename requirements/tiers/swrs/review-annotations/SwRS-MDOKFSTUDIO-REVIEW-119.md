---
type: SwRS
id: SwRS-MDOKFSTUDIO-REVIEW-119
uuid: bde828fb-45ad-436e-ba70-d6919ab36cac
title: "A comments file is never written when the document is saved"
description: "When the threads of a review comments file are shown or their document
  is saved, the extension SHALL check their lines against the document text to show
  them where their quotes are, and SHALL never write the comments file because the
  document was saved."
project: markdown-okf-schema-studio
scope: review-annotations
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-REVIEW-001
- StRS-MDOKFSTUDIO-REVIEW-003
- StRS-MDOKFSTUDIO-REVIEW-008
depends_on: []
scenarios:
- id: S1
  title: A save writes nothing to the comments file
- id: S3
  title: Save never creates or repairs a comments file
- id: S5
  title: Comments file shown or changed outside the editor
- id: S6
  title: Document over 8 MiB
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/session/features/comments.ts
tested_in_files:
- test/integration/commentAnchors.test.ts
- test/session/documentComments.requirements.test.ts
- test/session/reviewReqComments.requirements.test.ts
default_owner_email: gaetan@xeberon.net
---

## A comments file is never written when the document is saved

### Normative behavior

When the threads of a review comments file are shown or their document is saved, the extension SHALL check their lines against the document text to show them where their quotes are, and SHALL never write the comments file because the document was saved.

### Scenario S1 (nominal): A save writes nothing to the comments file

- GIVEN three threads of a comments file that moved while the document was edited
- WHEN the document is saved
- THEN the comments file is unchanged
- AND the page shows the threads on their new lines

### Scenario S3 (refusal): Save never creates or repairs a comments file

| Input | Outcome |
| --- | --- |
| plain.md with no comments file is saved | No plain.comments.json is created |
| A comments file holding {bad and the document is saved | The file still holds {bad and no warning is shown |
| A comments file open with unsaved changes and the document is saved | The file on disk and the unsaved changes are untouched |

### Scenario S5 (nominal): Comments file shown or changed outside the editor

- GIVEN a comments file whose stored lines no longer fit the document
- WHEN the file is shown or read after a change outside this editor
- THEN every thread is checked against the document text, and the threads are posted with the lines where their quotes are now and orphaned true for those not found
- AND after a removal from the file by the Studio, the lines followed in memory are the starting point of the check
- AND the comments file is not written

### Scenario S6 (boundary): Document over 8 MiB

| Input | Outcome |
| --- | --- |
| A closed document of more than 8 MiB, the threads are read | The stored lines are posted without searching for the quotes |
| An open document of the same size, the threads are read | The open text is used |

### Verification notes

- Method: test/integration/commentAnchors.test.ts (a save leaves the comments file as it was; plain.md never gets a comments file and {bad stays; a dirty comments file is not written; orphaned flags posted and orphan after a removal).
- Method: test/session/reviewReqComments.requirements.test.ts: `a closed document over 8 MiB is not searched: the stored lines are posted` (document over 8 MiB, closed and open); `a clean document that changes is checked again even when the comments file did not change` (shown or changed).
- Criteria: The comments file text is identical before and after every save; currentDocumentText returns undefined above 8 * 1024 * 1024 bytes for a file that is not open.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-REVIEW-001](../../strs/review-annotations/StRS-MDOKFSTUDIO-REVIEW-001.md): A reviewer reads review threads on the text, and unplaceable ones are kept
  - [StRS-MDOKFSTUDIO-REVIEW-003](../../strs/review-annotations/StRS-MDOKFSTUDIO-REVIEW-003.md): A reviewer comments, replies, resolves and deletes, and no comment is lost
  - [StRS-MDOKFSTUDIO-REVIEW-008](../../strs/review-annotations/StRS-MDOKFSTUDIO-REVIEW-008.md): Review threads follow edits and renames of the document
<!-- okf:links:end -->
