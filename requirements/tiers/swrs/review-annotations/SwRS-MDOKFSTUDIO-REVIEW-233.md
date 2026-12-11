---
type: SwRS
id: SwRS-MDOKFSTUDIO-REVIEW-233
uuid: 88b87d76-9161-4db8-a024-1846ae20f320
title: The comment CLI lists a thread with its code or picture target and
  replies in the format Studio reads, leaving it open
description: When the agent replies to a thread, the comment CLI SHALL insert
  one comment element before the closing marker of that thread block in the
  format Studio reads, keep the thread open or resolved as it was, keep every
  other byte of the file, and refuse a reply it cannot write without changing
  the file, and its list SHALL show the code target or the picture target of a
  thread that holds one.
project: markdown-okf-schema-studio
scope: review-annotations
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-REVIEW-019
scenarios:
- id: S1
  title: A reply lands in the thread
- id: S2
  title: Refusals
- id: S3
  title: The threads are listed
- id: S4
  title: A thread with a code target
- id: S5
  title: A thread with a picture target
annotation_exemption: false
exemption_reason:
default_owner_email: gaetan@xeberon.net
derived_by: []
implemented_in_files:
- skills/review/scripts/comment.py
tested_in_files:
- test/build/test_review_skill.py
- test/core/comments/reviewSkillReply.test.ts
---

## The comment CLI lists a thread with its code or picture target and replies in the format Studio reads, leaving it open

### Normative behavior

When the agent replies to a thread, the comment CLI SHALL insert one comment element before the closing marker of that thread block in the format Studio reads, keep the thread open or resolved as it was, keep every other byte of the file, and refuse a reply it cannot write without changing the file, and its list SHALL show the code target or the picture target of a thread that holds one.

### Scenario S1 (nominal): A reply lands in the thread

- GIVEN a Markdown file, with LF or CRLF line endings, that holds an open thread and a resolved one
- WHEN `skills/review/scripts/comment.py reply FILE THREAD_ID --name NAME --body TEXT` runs
- THEN one `<comment>` element lands on its own lines just before the closing `-->` of that block, with a `c_` and 8 hex id unused in the file, the cleaned name, a UTC date `YYYY-MM-DDTHH:MM:SS.mmmZ` and the body with `&`, `<` and `>` escaped, with the line ending of the file; the header line is unchanged, every other byte of the file is unchanged, no temporary file is left and the script prints `replied: <thread> <comment>`; Studio reads the thread with the new message last

### Scenario S2 (refusal): Refusals

| Input | Outcome |
| --- | --- |
| no thread block with that id | exit 1, `comment: no thread <id> in <path>`, file unchanged |
| two thread blocks with that id | exit 1, `comment: another thread block uses this ID: <id>`, file unchanged |
| the block has no closing `-->` | exit 1, `comment: the thread block <id> is not closed`, file unchanged |
| the thread holds 200 comments | exit 1, `comment: A thread holds at most 200 comments.`, file unchanged |
| an empty body | exit 1, `comment: the reply is empty`, file unchanged |
| a body over 10000 characters | exit 1, `comment: a reply holds at most 10000 characters`, file unchanged |
| the file or the body file cannot be read | exit 1, `comment: <reason>`, file unchanged |
| the thread block sits inside a fenced code block | it is not a thread: no thread is found for its id |

### Scenario S3 (nominal): The threads are listed

- GIVEN a Markdown file with an open and a resolved thread, and a thread block shown in a fenced code block
- WHEN `comment.py list FILE` runs, with or without `--json`
- THEN each real thread is listed in file order with its id, `open` or `resolved`, its passage between the markers (first 200 characters) and its messages (id, name, date, unescaped body); the fenced example is not listed

### Scenario S4 (nominal): A thread with a code target

- GIVEN a thread whose block holds a target element
- WHEN `comment.py list FILE` runs, with or without `--json`
- THEN after the passage it shows the block rank, the start and end positions and the unescaped text of the target (first 200 characters), which is not listed as a message; a thread without a target shows none
- AND a reply leaves the target element byte for byte, and Studio reads the thread with its passage found
- AND `skills/review/SKILL.md` says what the element names and that the agent never writes or edits it

### Scenario S5 (nominal): A thread with a picture target

- GIVEN a thread whose block holds a picture target (SwRS-MDOKFSTUDIO-REVIEW-245)
- WHEN `comment.py list FILE` runs, with or without `--json`
- THEN after the passage it shows the rank of the picture, its address or that it is an inline SVG picture, and each frame as `x`, `y`, `width` and `height`; the frames are not listed as messages
- AND a reply leaves the target element byte for byte, and Studio reads the thread with its picture found
- AND `skills/review/SKILL.md` says what the element names and that the agent never writes or edits it

### Verification notes

- Method: test. `test/build/test_review_skill.py` runs the shipped script; `test/core/comments/reviewSkillReply.test.ts` reads the result with `readThreadSource`, the reader Studio uses.
- Criteria: every scenario above passes against `skills/review/scripts/comment.py`.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-REVIEW-019](../../strs/review-annotations/StRS-MDOKFSTUDIO-REVIEW-019.md): A writer reviews a Markdown document with an agent through its comments
<!-- okf:links:end -->
