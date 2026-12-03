---
type: SwRS
id: SwRS-MDOKFSTUDIO-REVIEW-012
uuid: 3639da56-9aba-4cb4-9f7f-0098b252e3a2
title: "The host posts the review threads of the document and of its comments file
  and follows their changes"
description: "When a document is shown, its text changes, or its review comments file
  is created, changed, deleted or written by the Studio, the extension SHALL post
  the current threads of the document and of the file to the page with their comments,
  anchors, resolved flags and orphaned verdicts, once for each distinct content, never
  from a read that a newer read overtook nor for a text the page does not show yet
  while a render of it can still come, and a read of the file that fails SHALL remove
  no thread the page shows."
project: markdown-okf-schema-studio
scope: review-annotations
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-REVIEW-001
- StRS-MDOKFSTUDIO-REVIEW-003
depends_on:
- SwRS-MDOKFSTUDIO-TRUST-059
scenarios:
- id: S1
  title: Valid file
- id: S2
  title: Orphan verdict
- id: S3
  title: Document that is not a saved file
- id: S4
  title: Document without a comments file
- id: S5
  title: Change of the file outside the Studio
- id: S6
  title: The same threads are not posted twice
- id: S7
  title: Read overtaken by a newer read
- id: S8
  title: A read of the comments file that fails
- id: S9
  title: The watch of the comments file is released
- id: S10
  title: After a write by the host
- id: S11
  title: Shape of the threads message the page accepts
- id: S12
  title: A text the page does not show yet
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/session/features/comments.ts
- src/session/features/rendering.ts
tested_in_files:
- test/host/coreReq.requirements.test.ts
- test/integration/commentAnchors.test.ts
- test/integration/commentWrite.test.ts
- test/integration/reviewComments.test.ts
- test/session/documentComments.requirements.test.ts
- test/session/reviewReqComments.requirements.test.ts
default_owner_email: gaetan@xeberon.net
---

## The host posts the review threads of the document and of its comments file and follows their changes

### Normative behavior

When a document is shown, its text changes, or its review comments file is created, changed, deleted or written by the Studio, the extension SHALL post the current threads of the document and of the file to the page with their comments, anchors, resolved flags and orphaned verdicts, once for each distinct content, never from a read that a newer read overtook nor for a text the page does not show yet while a render of it can still come, and a read of the file that fails SHALL remove no thread the page shows.

### Scenario S1 (nominal): Valid file
- GIVEN a comments file with one thread quoting "second paragraph" whose comment body is `<b>Why?</b>`
- WHEN the preview renders
- THEN the page receives that thread with the body as stored and the source json
- AND when the document also holds a thread block, that thread comes first, with the source document

### Scenario S2 (nominal): Orphan verdict
- GIVEN a thread whose quote the document no longer holds
- WHEN the threads are posted
- THEN the thread is posted with orphaned true and its stored lines

### Scenario S3 (boundary): Document that is not a saved file
| Input | Outcome |
| --- | --- |
| A preview of an untitled document, or of another scheme than file | Nothing is posted, whatever files exist |
| A preview of a document saved as a file | The threads of its comments file are posted |

### Scenario S4 (boundary): Document without a comments file
| Input | Outcome |
| --- | --- |
| A document with no thread in its text, no comments file and no threads shown before | No previewComments message is posted |
| A preview that showed threads of the file only, whose comments file was deleted | An empty list is posted so the page removes them |

### Scenario S5 (nominal): Change of the file outside the Studio
| Input | Outcome |
| --- | --- |
| A preview that shows two threads and a comments file rewritten with one thread, the file watcher fires | The page receives the one thread after a debounce of 150 ms |
| A comments file created next to a document that had none | The threads of the new file are posted |
| The document text is edited so that a thread block appears or goes | The threads of the new text are posted |

### Scenario S6 (refusal): The same threads are not posted twice
| Input | Outcome |
| --- | --- |
| A thread just removed from the comments file by the Studio, the file watcher reports the write | No second post is made |
| The document changes without any change of a thread (see SwRS-MDOKFSTUDIO-REVIEW-094) | The threads are read again and a post is made only if they differ |
| A page that already shows the threads, the document renders again | The same threads are not posted again |

### Scenario S7 (boundary): Read overtaken by a newer read
| Input | Outcome |
| --- | --- |
| Two changes of the comments file in quick succession, the first read ends after the second started | Only the result of the second read is posted |
| One change of the file, the read ends | Its result is posted |
| A post overtaken by a newer post while it checks the anchors against the document, both reading the same new text | The newer post shows the new threads; the overtaken one posts nothing |

### Scenario S8 (refusal): A read of the comments file that fails
| Input | Outcome |
| --- | --- |
| A preview that shows a resolved thread whose open popover the reader uses, the next read of the existing comments file fails (busy, denied, interrupted) | Nothing is posted: the page keeps its threads and the popover stays open; the next successful read is posted as usual |
| A document that holds threads and a read of its comments file that fails | The threads of the document are posted with the threads of the file last read |
| A preview that showed threads and a read that finds the file missing | An empty list is posted so the page removes the threads (see the boundary "Document without a comments file") |

### Scenario S9 (boundary): The watch of the comments file is released
| Input | Outcome |
| --- | --- |
| The preview shows another document, so another comments file | The watcher of the previous file and its three change, create and delete subscriptions are all disposed; the live count stays at one watcher and three subscriptions |
| The preview closes | The watcher and its three subscriptions are disposed; disposing twice is harmless |
| preview.showComments is turned off | The watcher and its subscriptions are disposed |

### Scenario S10 (nominal): After a write by the host
| Input | Outcome |
| --- | --- |
| A thread removed from the comments file by the Studio, the write ends | The page receives the new list of threads |
| A comment action changes the document | The new list follows the change of the document |
| A refused change, the host answers | No new list is posted by the write |

### Scenario S11 (refusal): Shape of the threads message the page accepts
| Input | Outcome |
| --- | --- |
| previewComments with a threads list of threads (id, anchor, resolved, createdAt, comments, optional boolean orphaned, optional source and reason) and the render fields | The page shows the threads |
| previewComments whose threads is not a list | The page keeps no thread |
| Two threads with one id | The page keeps each as its own entry, and the actions on both name that id |
| A thread without a non-empty string id, with an anchor line that is not an integer of at least 1, or with comments that are not a list | The page drops that thread and keeps the others |
| More than 1000 threads, or more than 200 comments in a thread | The page keeps the first 1000 threads and the first 200 comments of a thread |
| A text that is not a string, or longer than 10 000 characters | The page uses an empty string, or the first 10 000 characters |

### Scenario S12 (boundary): A text the page does not show yet
| Input | Outcome |
| --- | --- |
| The document holds a new thread and the page still shows the render of the text before it | Nothing is posted; the render of the new text posts the threads, with its revision |
| The render of the new text fails and the earlier page stays, marked stale | The threads are read again and posted on the page that stays |

For an invalid file the host posts no thread and shows one warning, see SwRS-MDOKFSTUDIO-REVIEW-004.
The page accepts the message only when it is addressed to its render, see SwRS-MDOKFSTUDIO-TRUST-059.

### Related requirements
- SwRS-MDOKFSTUDIO-REVIEW-004: an invalid file posts no thread.
- SwRS-MDOKFSTUDIO-TRUST-059: the page accepts only registered host messages addressed to its render.

### Verification notes
- Method: test/integration/reviewComments.test.ts (valid file, document without a comments file, change of the file outside the Studio: follow change, creation, deletion; a saved file posts its threads). The non-file case (post returns early) and the 150 ms value (COMMENTS_DEBOUNCE_MS) are untested.
- Method: test/integration/commentAnchors.test.ts (orphan verdict: orphaned flags posted).
- Method: test/integration/commentWrite.test.ts (the echo of our own write is skipped; the last posted threads have two entries after two creates and zero after the last delete). The unchanged-threads render and the refusal case of a write are untested.
- Method: test/session/reviewReqComments.requirements.test.ts: a read of the comments file that a newer read overtook posts nothing (read overtaken by a newer read); `a post overtaken while it checks the anchors leaves the newer post free to show the new thread` (read overtaken by a newer read, same text).
- Method: test/session/reviewReqComments.requirements.test.ts: `a busy or denied read of the comments file posts no empty list` (a read that fails posts nothing, so a failed read cannot close the open popover of a resolved thread) and `a comments file that is really gone still clears the threads of the page`.
- Method: test/host-vscode/fileRename.test.ts guards the other way a reader could find the file missing: a rename with overwrite replaces the file in one step and never deletes it first (see SwRS-MDOKFSTUDIO-REVIEW-054).
- Method: test/session/reviewReqComments.requirements.test.ts: switching the sidecar and clearing a preview release the watcher and its three subscriptions (the watch of the comments file is released).
- Method: test/session/documentComments.requirements.test.ts (the threads of the document are posted with those of the file, after each change of the document, and stay when a read of the file fails).
- Method: test/session/documentComments.requirements.test.ts: `the threads of a text the page does not show yet wait for its render, unless that render failed` (a text the page does not show yet).
- Method: test/host/coreReq.requirements.test.ts: `a render that fails asks for the threads again, so they never wait for it` (a text the page does not show yet, the failed render).
- Method: test/page/modules/commentThreads.test.ts: `T42: hostile ids and malformed threads are tolerated` (shape of the threads message the page accepts).
- Criteria: The last posted threads equal the file content, plus an orphaned flag for each thread; the post count stays 0 without a file and the last post is an empty list after a deletion; the threads shown by the page equal the file after each create, change and delete; the post count does not grow after an echo (comparison by the serialized threads); a read whose sequence number is no longer the latest returns before posting; a read that fails for a reason other than a missing file removes no thread of the file that the page shows; post() returns before reading when the document uri does not start with file:.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-REVIEW-001](../../strs/review-annotations/StRS-MDOKFSTUDIO-REVIEW-001.md): A reviewer reads review threads on the text, and unplaceable ones are kept
  - [StRS-MDOKFSTUDIO-REVIEW-003](../../strs/review-annotations/StRS-MDOKFSTUDIO-REVIEW-003.md): A reviewer comments, replies, resolves and deletes, and no comment is lost
- Depends on:
  - [SwRS-MDOKFSTUDIO-TRUST-059](../trust-security/SwRS-MDOKFSTUDIO-TRUST-059.md): The page accepts only registered host messages addressed to its render
<!-- okf:links:end -->
