---
type: SwRS
id: SwRS-MDOKFSTUDIO-DELIV-024
uuid: cbc35952-e9f6-4d1d-90d5-5200b1d0d2e6
title: "The repository check runs its steps in parallel and names each result"
description: "When a maintainer runs the repository check, Markdown OKF Studio SHALL
  run its independent steps at the same time, write one log per step, report one line
  per finished step, print the log of a failed step, end with a summary and the total
  time, and exit non-zero on a failure or an interruption."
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
  title: Every step passes
- id: S2
  title: One step fails
- id: S3
  title: The compile step fails
- id: S4
  title: The run is interrupted
- id: S5
  title: The steps and their order
- id: S6
  title: pytest runs in parallel and needs pytest-xdist
- id: S7
  title: A run limited to named steps
- id: S8
  title: The unit tests load no stale web host
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- scripts/run-steps.sh
tested_in_files:
- test/build/test_check_runner.py
default_owner_email: gaetan@xeberon.net
---

## The repository check runs its steps in parallel and names each result

### Normative behavior

When a maintainer runs the repository check, Markdown OKF Studio SHALL run its independent steps at
the same time, write one log per step, report one line per finished step, print the log of a failed
step, end with a summary and the total time, and exit non-zero on a failure or an interruption.

### Scenario S1 (nominal): Every step passes

- GIVEN a repository set up by `just dev` whose steps all succeed
- WHEN `just check` runs
- THEN the steps that do not read each other's output run at the same time, each writes its output to `out/reports/check/<step>.log` and nothing from two steps is interleaved on the console, the console shows one `check: <step> passed (<s> s)` line per step as it finishes, then a summary with one row (result and seconds) per step and the total wall time, then `check: passed`, and the exit status is 0

### Scenario S2 (failure): One step fails

- GIVEN a step that fails while the other steps succeed
- WHEN `just check` runs
- THEN the console shows `check: <step> FAILED (<s> s), log: out/reports/check/<step>.log` followed by the whole log of that step, last line included, between two marker lines that name the step; every other started step runs to its end; the summary lists each step; the last line is `check: FAILED (<failed steps>)` and the exit status is 1

### Scenario S3 (failure): The compile step fails

- GIVEN `compile` fails
- WHEN `just check` runs
- THEN `unit` and `security`, which run the compiled files, do not start and the summary reports each as `not run (compile failed)`; the steps that do not need `compile` run to their end; the exit status is 1

### Scenario S4 (boundary): The run is interrupted

- GIVEN steps that are running, each with its own child processes
- WHEN the run receives INT or TERM
- THEN the runner stops the process tree of each step it started, by the process ids it recorded when it started them and never by a name or a pattern, no child process of a step is left running, and the exit status is not 0

### Scenario S5 (nominal): The steps and their order

- GIVEN the `check` recipe of the justfile
- WHEN a maintainer reads it
- THEN it holds seventeen steps (`format`, `compile`, `check-min-vscode`, `check-browser`, `check-boundaries`, `check-limits`, `check-exports`, `check-markers`, `check-settings`, `embed-api-check`, `check-secrets`, `clip-kit-test`, `release-notes-check`, `requirements-lint`, `release-tests`, `unit` and `security`), `format` runs alone first because it rewrites the justfile that other steps read, `unit` and `security` start only after `compile`, and every step runs as `just <step>`

### Scenario S6 (refusal): pytest runs in parallel and needs pytest-xdist

- GIVEN `just release-tests`, which runs pytest with `-n` and `uv run --no-sync` so that it never changes the virtual environment while other steps read it
- WHEN pytest-xdist is not installed
- THEN the target prints ``release-tests: pytest-xdist is not installed; run `just dev` `` and exits 1, and pytest does not run without `-n`

### Scenario S7 (boundary): A run limited to named steps

- GIVEN `scripts/run-steps.sh` with `STUDIO_STEPS_ONLY` naming steps of the run, as `just ci-static unit` does with `unit`
- WHEN the run starts
- THEN it runs the named steps and their prerequisites, direct and indirect, and no other step; a name that is not a step of the run (unknown, renamed or left out by `STUDIO_STEPS_SKIP`), or a value that names no step, stops it before any step starts, with a line that names the variable and exit status 2

### Scenario S8 (nominal): The unit tests load no stale web host

- GIVEN a web host bundle built earlier in `out/embed/host/`
- WHEN `just check` or `just unit` runs
- THEN the page bundle (`npm run bundle`) and then the web host (`npm run bundle:web-host`) are built from the current sources before the first unit test starts, and a failed build of either fails `unit` with no test run; without that folder nothing is built and the tests that need it are skipped

### Verification notes

- Method: test/build/test_check_runner.py runs `scripts/run-steps.sh` on a scratch justfile of stub steps (all pass, one fails, a failed prerequisite, steps that overlap, the logs, and an interrupt that must leave no grandchild process), reads the `check` and `release-tests` recipes of the justfile, and runs its `unit` recipe with a stand-in for npm (with and without a web host, and with each build failing). It runs in `just release-tests`, on Linux and on Windows.
- Criteria: the exit status, the lines, the whole failed log, the not-run rows and the wall time of two sleeping steps are as above, and the process started by a step's child is gone after an interrupt. The time gain on the owner's PC and on the CI runners is measured by hand and is not a criterion.
- The command of the statement is just check.
- Statement before the rewrite, kept for its details: When a maintainer runs `just check`, the repository check SHALL run its independent steps at the same time, write one log per step under out/reports/check/, report one line per finished step with its result and time, print the whole log of a failed step, end with a summary and the total time, and exit non-zero when a step failed or the run was interrupted.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-DELIV-002](../../strs/delivery/StRS-MDOKFSTUDIO-DELIV-002.md): A maintainer ships a version after green checks and reviewed notes
<!-- okf:links:end -->
