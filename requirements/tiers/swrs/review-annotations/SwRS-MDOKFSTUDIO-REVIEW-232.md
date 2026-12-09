---
type: SwRS
id: SwRS-MDOKFSTUDIO-REVIEW-232
uuid: 43479d52-6cf3-42f6-bf7a-941bc3a91d68
title: The watcher reports a quiet change with its diff against what it last
  reported
description: When the writer saves a watched Markdown file and no watched file
  changes for the delay, the watcher SHALL exit with code 0 and print the
  unified diff of the file against the content it last reported, keep that
  content between waits, and report nothing for a touch, a reverted change or an
  untouched file.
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
  title: A quiet change is reported with its diff
- id: S2
  title: Nothing is reported without a change
- id: S3
  title: The last report is kept between waits
- id: S4
  title: A file that cannot be read
annotation_exemption: false
exemption_reason:
default_owner_email: gaetan@xeberon.net
derived_by: []
implemented_in_files:
- skills/review/scripts/watch.py
tested_in_files:
- test/build/test_review_skill.py
---

## The watcher reports a quiet change with its diff against what it last reported

### Normative behavior

When the writer saves a watched Markdown file and no watched file changes for the delay, the watcher SHALL exit with code 0 and print the unified diff of the file against the content it last reported, keep that content between waits, and report nothing for a touch, a reverted change or an untouched file.

### Scenario S1 (nominal): A quiet change is reported with its diff

- GIVEN `skills/review/scripts/watch.py` runs on a Markdown file with a delay of 0.5 s
- WHEN the file is saved with other content, or three times 0.2 s apart, or deleted
- THEN the script exits with code 0 once no watched file has changed for the delay, prints `changed: <path>` and the unified diff (or `deleted: <path>`), once for the burst, and prints nothing for a watched file that did not change

### Scenario S2 (boundary): Nothing is reported without a change

- GIVEN the script runs on a Markdown file
- WHEN the file is saved with the same content (a touch), or changed and put back to its baseline, until the timeout
- THEN the script exits with code 3 and prints `no change in <timeout> s`, and the state it keeps is as it was

### Scenario S3 (nominal): The last report is kept between waits

- GIVEN a first run reported a change of a file and kept the reported content in its state folder, in a file named by the SHA-256 hex of the resolved path
- WHEN a second run starts without `--fresh`, after the file was saved while no watcher ran, or without any save
- THEN the second run reports the saved change with its diff against the last report, or exits with code 3 when the file is untouched; with `--fresh` it takes the current content as the baseline and reports nothing; no temporary file is left in the state folder

### Scenario S4 (refusal): A file that cannot be read

- GIVEN a watched path that does not exist or cannot be read as UTF-8
- WHEN the script starts
- THEN it exits with code 2 and prints `watch: cannot read <path>: <reason>` on stderr, before any wait, and the state folder is unchanged

### Verification notes

- Method: test. `test/build/test_review_skill.py` runs the shipped script with short timings and a state folder of the test.
- Criteria: every scenario above passes against `skills/review/scripts/watch.py`.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-REVIEW-019](../../strs/review-annotations/StRS-MDOKFSTUDIO-REVIEW-019.md): A writer reviews a Markdown document with an agent through its comments
<!-- okf:links:end -->
