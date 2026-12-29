---
type: SwRS
id: SwRS-MDOKFSTUDIO-DELIV-054
uuid: 2a4298ae-214b-4a42-8c16-662454469e49
title: A test suite with a pattern that matches no file is refused
description: When a pattern of a test suite matches no file, Markdown OKF Studio
  SHALL start no test, name each such pattern and the suite, and exit non-zero.
project: MDOKFSTUDIO
scope: delivery
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-DELIV-002
annotation_exemption: false
exemption_reason:
scenarios:
- id: S1
  title: A pattern that matches no file
- id: S2
  title: An empty pattern beside a matching one
- id: S3
  title: Every pattern matches
derived_by: []
implemented_in_files:
- scripts/node-test.mjs
tested_in_files:
- test/build/testSuitePatterns.test.ts
default_owner_email: gaetan@xeberon.net
---

## A test suite with a pattern that matches no file is refused

### Normative behavior

When a pattern of a test suite matches no file, Markdown OKF Studio SHALL start no test, name each such pattern and the suite, and exit non-zero.

### Scenario S1 (refusal): A pattern that matches no file

- GIVEN a suite of the runner, with or without a time limit per file, and patterns that match nothing, only a folder or only files under `node_modules`
- WHEN the suite runs
- THEN the error output holds one line `node-test: no test file matches "<pattern>" (suite <suite>)` per such pattern, no test file runs, and the exit status is 1

### Scenario S2 (refusal): An empty pattern beside a matching one

- GIVEN one pattern that matches a test file and one that matches no file
- WHEN the suite runs
- THEN only the empty pattern is named, the matching file does not run, and the exit status is 1

### Scenario S3 (nominal): Every pattern matches

- GIVEN patterns that each match a file, braces and `**` included, written with forward slashes, after an option of Node
- WHEN the suite runs, on Windows or on Linux
- THEN every matched file runs, no pattern is refused, and the exit status is that of the test run

### Verification notes

- Method: test/build/testSuitePatterns.test.ts runs `scripts/node-test.mjs` on test files it writes. It runs in `just unit`, on Linux and on Windows.
- Criteria: the exit status, the refusal lines and the files that ran.
- A pattern is expanded as Node's test runner expands it, with `node_modules` left out, and a match counts only when it is a file. An argument that starts with `-` is an option of Node, not a pattern; an option's value written as a separate argument is read as a pattern.
- A test file that holds no test is not covered, nor are the Python tests of `just release-tests`.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-DELIV-002](../../strs/delivery/StRS-MDOKFSTUDIO-DELIV-002.md): A maintainer ships a version after green checks and reviewed notes
<!-- okf:links:end -->
