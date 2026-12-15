---
type: SwRS
id: SwRS-MDOKFSTUDIO-REVIEW-232
uuid: 43479d52-6cf3-42f6-bf7a-941bc3a91d68
title: The watcher reports a quiet change with its diff against what it last
  reported
description: >-
  When the writer saves a watched Markdown file and no watched file changes for
  the delay (3 s by default), the watcher SHALL print the unified diff of the
  file against the content it last reported, keep that content between waits,
  report nothing for a touch, a reverted change or an untouched file, report a
  save made after it read the file at its start like any later one, and exit
  with code 0; with `--stream` it SHALL instead flush each report, write the
  state after it, take the reported content as the new baseline and keep
  watching, each file's part of a report starting at a `changed:` or `deleted:`
  line with possibly several per report and no end-of-report line, with no
  timeout unless `--timeout` is passed (counted from the start and again from
  each report), and print the refusal of an unreadable file on stdout too.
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
- id: S5
  title: The stream wait reports each change and keeps watching
- id: S6
  title: With no delay given, a change is reported after 3 s of quiet
- id: S7
  title: A save made while the watcher starts is reported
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

When the writer saves a watched Markdown file and no watched file changes for the delay (3 s by default), the watcher SHALL print the unified diff of the file against the content it last reported, keep that content between waits, and report nothing for a touch, a reverted change or an untouched file. A save made after the watcher has read a file at its start, whether during the start or later, SHALL be reported like any later save; a save made before that first read belongs to the starting content.

In the one-shot wait (without `--stream`) the watcher SHALL then exit with code 0.

In the stream wait (`--stream`) the watcher SHALL print and flush each report and keep watching: it writes the state after each report and takes the reported content as the new baseline. Each file's part of a report starts at a `changed:` or `deleted:` line, one report may hold several, and no end-of-report line is added. It has no timeout unless `--timeout` is passed, counted from the start and again from each report. The refusal of a file that cannot be read is also printed on stdout.

### Scenario S1 (nominal): A quiet change is reported with its diff

- GIVEN `skills/review/scripts/watch.py` runs without `--stream` on a Markdown file with a delay of 0.5 s
- WHEN the file is saved with other content, or three times 0.2 s apart, or deleted
- THEN the script exits with code 0 once no watched file has changed for the delay, prints `changed: <path>` and the unified diff (or `deleted: <path>`), once for the burst, and prints nothing for a watched file that did not change

### Scenario S2 (boundary): Nothing is reported without a change

- GIVEN the script runs without `--stream` on a Markdown file
- WHEN the file is saved with the same content (a touch), or changed and put back to its baseline, until the timeout
- THEN the script exits with code 3 and prints `no change in <timeout> s`, and the state it keeps is as it was

### Scenario S3 (nominal): The last report is kept between waits

- GIVEN a first run reported a change of a file and kept the reported content in its state folder, in a file named by the SHA-256 hex of the resolved path
- WHEN a second run starts without `--fresh`, after the file was saved while no watcher ran, or without any save
- THEN the second run reports the saved change with its diff against the last report, or exits with code 3 when the file is untouched; with `--fresh` it takes the current content as the baseline and reports nothing; no temporary file is left in the state folder

### Scenario S4 (refusal): A file that cannot be read

- GIVEN a watched path that does not exist or cannot be read as UTF-8
- WHEN the script starts, with or without `--stream`
- THEN it exits with code 2 and prints `watch: cannot read <path>: <reason>` on stderr, before any wait, and the state folder is unchanged; with `--stream` it prints the same line on stdout too

### Scenario S5 (nominal): The stream wait reports each change and keeps watching

- GIVEN the script runs with `--stream` on a Markdown file
- WHEN the file is saved twice, each time followed by the delay of quiet; or the script is killed after a report and the file is saved again; or nothing is saved
- THEN each save is printed and flushed while the script keeps running, the second report is the diff against the first, and the state holds what was last reported, so a run without `--fresh` reports the save made after the kill with its diff against the last stream report; a deleted file is reported as `deleted: <path>` and its new content against empty content; a touch or a reverted change prints nothing; with no `--timeout` passed the script does not end by itself; with `--timeout <n>` it prints `no change in <n> s` and exits with code 3 once `<n>` s have passed with no report, counted from the start and again from each report

### Scenario S6 (nominal): With no delay given, a change is reported after 3 s of quiet

- GIVEN the script runs on a Markdown file with no `--delay`
- WHEN the file is saved once with other content
- THEN the change is reported once no watched file has changed for 3 s

### Scenario S7 (boundary): A save made while the watcher starts is reported

- GIVEN the script runs without `--stream` on one Markdown file, and the file is saved with other content right after the script has read it for the first time and before it starts to wait
- WHEN the delay of quiet has passed
- THEN the script exits with code 0 and prints `changed: <path>` and the unified diff of the saved content against the content read at the start, as for any later save

### Verification notes

- Method: test. `test/build/test_review_skill.py` runs the shipped script with short timings and a state folder of the test.
- Criteria: every scenario above passes against `skills/review/scripts/watch.py`.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-REVIEW-019](../../strs/review-annotations/StRS-MDOKFSTUDIO-REVIEW-019.md): A writer reviews a Markdown document with an agent through its comments
<!-- okf:links:end -->
