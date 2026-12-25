---
type: SwRS
id: SwRS-MDOKFSTUDIO-DELIV-048
uuid: 156f8ce1-0f56-40f9-94c1-88586956649d
title: A test file that does not end is stopped with its processes and named
description: When a test file of the unit, contract, security or clip-kit suite
  is still running after 30 minutes, Markdown OKF Studio SHALL stop it with
  every process it started, name the file and the running test when known, let
  the other files run to their end and exit non-zero.
project: MDOKFSTUDIO
scope: delivery
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-DELIV-002
scenarios:
- id: S1
  title: A test that never ends
- id: S2
  title: Tests that pass in a file whose process stays alive
- id: S3
  title: The process id of an ended file belongs to another process
- id: S4
  title: A test file ended by a signal
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- scripts/node-test-signals.mjs
- scripts/node-test-spec.mjs
- scripts/node-test.mjs
tested_in_files:
- test/build/testFileLimit.test.ts
default_owner_email: gaetan@xeberon.net
---

## A test file that does not end is stopped with its processes and named

### Normative behavior

When a test file of the unit, contract, security or clip-kit suite is still running after 30 minutes, Markdown OKF Studio SHALL stop it with every process it started, name the file and the running test when known, let the other files run to their end and exit non-zero.

### Scenario S1 (failure): A test that never ends

- GIVEN a suite with a time limit, one file whose test never ends and has started a process that started another, and one file that passes
- WHEN the suite runs and the first file passes the limit
- THEN the output names that file, the limit and the running test, that file's process and every process under it are stopped, the passing file is reported, and the exit status is 1

### Scenario S2 (failure): Tests that pass in a file whose process stays alive

- GIVEN a file whose tests pass but whose process does not exit, with a child process that has a child of its own
- WHEN the file passes the limit
- THEN the output names that file and the limit, no process it started is left running, and the exit status is 1

### Scenario S3 (refusal): The process id of an ended file belongs to another process

- GIVEN the record of a file over its limit under the id of a running process that the run did not start
- WHEN the runner checks the files
- THEN that process is not stopped, no file is named as overdue, and the record is dropped

### Scenario S4 (failure): A test file ended by a signal

- GIVEN a suite with a file whose process a signal ends
- WHEN the suite runs, outside Windows, which has no signals
- THEN the output names that file and the signal, and the exit status is 1

### Verification notes

- Method: test/build/testFileLimit.test.ts runs `scripts/node-test.mjs` with the limit shortened through `STUDIO_TEST_FILE_LIMIT_MS`, on test files it writes. It runs in `just unit`, on Linux and on Windows. A Chromium left open was checked by hand on Windows. A second case runs the runner with no `ps` to be found (on Windows, with the runner made to take the path of the other systems).
- Criteria: the exit status, the two named files, the reported passing file and no process of the two process trees left running.
- The limit is one constant of `scripts/node-test.mjs`. The `breakout`, `equality`, `embed` and `viewer-graph` suites have no limit per file. The Python tests of `just release-tests` are not covered.
- Processes are stopped by the ids the runner recorded, never by a name or a pattern. A recorded process is stopped only while its parent is still the runner; when its parent cannot be read, it is stopped. The read has no time limit, so a busy machine does not make a parent unreadable.
- The signal is named by the test reporter `scripts/node-test-signals.mjs`, in every suite the runner runs; `scripts/node-test-spec.mjs` prints its line with the spec report. A second case of the test drives the reporter alone, on every system.
- The runner has two reporters, `scripts/node-test-spec.mjs` and the JUnit one, because a third one makes Node print `MaxListenersExceededWarning`; a case of the test checks that a run prints no such warning.
- Known issue: a file whose own process has ended, leaving a process that holds its output, keeps the run waiting until that process ends; nothing stops it.
- Known issue: a process whose intermediate parent has already ended may be left running. On Windows the stop follows parent ids only. Elsewhere it reaches such a process only when the process belongs to a group led by a running process of the tree.
- Known issue: outside Windows, when `ps` cannot run, only the file's own process is stopped; the run says so, names the file and fails.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-DELIV-002](../../strs/delivery/StRS-MDOKFSTUDIO-DELIV-002.md): A maintainer ships a version after green checks and reviewed notes
<!-- okf:links:end -->
