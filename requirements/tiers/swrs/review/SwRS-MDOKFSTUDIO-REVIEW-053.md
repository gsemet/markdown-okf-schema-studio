---
type: SwRS
id: SwRS-MDOKFSTUDIO-REVIEW-053
uuid: 88b87d76-9161-4db8-a024-1846ae20f320
title: The comment CLI replies in the format Studio reads
description: When the agent replies to a thread, Markdown OKF Studio SHALL
  insert, through the comment command of the review skill, one comment element
  before the closing marker of that thread block in the format it reads, keep
  the thread open or resolved as it was, keep every other byte of the file, and
  refuse a reply it cannot write.
project: markdown-okf-schema-studio
scope: review
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-REVIEW-008
relates_to:
- SwRS-MDOKFSTUDIO-REVIEW-080
scenarios:
- id: S1
  title: A reply lands in the thread
- id: S2
  title: Refusals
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

## The comment CLI replies in the format Studio reads

### Normative behavior

When the agent replies to a thread, Markdown OKF Studio SHALL insert, through the comment command of
the review skill, one comment element before the closing marker of that thread block in the format
it reads, keep the thread open or resolved as it was, keep every other byte of the file, and refuse
a reply it cannot write.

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

### Verification notes

- Method: test. `test/build/test_review_skill.py` runs the shipped script; `test/core/comments/reviewSkillReply.test.ts` reads the result with `readThreadSource`, the reader Studio uses.
- Criteria: every scenario above passes against `skills/review/scripts/comment.py`.
- Detail: The listing of the threads with their code or picture target is SwRS-MDOKFSTUDIO-REVIEW-080.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-REVIEW-008](../../strs/review/StRS-MDOKFSTUDIO-REVIEW-008.md): A writer reviews a Markdown document with an agent via its comments
- Relates to:
  - [SwRS-MDOKFSTUDIO-REVIEW-080](SwRS-MDOKFSTUDIO-REVIEW-080.md): The comment CLI lists threads with their code or picture target
<!-- okf:links:end -->
