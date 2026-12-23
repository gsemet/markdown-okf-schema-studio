---
type: SwRS
id: SwRS-MDOKFSTUDIO-DELIV-005
uuid: 30314c60-b057-41f4-b74f-60d266d261bd
title: "CI tags a version change only after a green heavy run"
description: "When a push to main changes the package version, Markdown OKF Studio
  SHALL tag the commit only after its heavy jobs (integration, acceptance, stress
  and perf) all succeed, and tag nothing for a push without a version change."
project: MDOKFSTUDIO
scope: delivery
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-DELIV-002
relates_to:
- SwRS-MDOKFSTUDIO-DELIV-035
scenarios:
- id: S1
  title: Version change on main with a green heavy run
- id: S2
  title: Re-run of the failed jobs of a version change
- id: S3
  title: Artifact names and attempts
- id: S4
  title: Push to main without a version change
- id: S5
  title: Failure, cancellation and other events
- id: S6
  title: Reports of a later Pages deploy
- id: S10
  title: Tagging needs the acceptance job
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- scripts/select_e2e_run.py
- scripts/version.py
- test/visual/capture.py
- test/visual/merge_parts.py
tested_in_files:
- test/build/test_release.py
- test/build/test_select_e2e_run.py
- test/build/test_workflows.py
- test/site/e2eCampaign.test.ts
default_owner_email: gaetan@xeberon.net
---

## CI tags a version change only after a green heavy run

### Normative behavior

When a push to main changes the package version, Markdown OKF Studio SHALL tag the commit only after
its heavy jobs (integration, acceptance, stress and perf) all succeed, and tag nothing for a push
without a version change.

### Scenario S1 (nominal): Version change on main with a green heavy run

- GIVEN a push to main whose `package.json` version differs from the version before the push (`release-check` outputs `bump=true`, the same test `scripts/version.py --tag-before` applies)
- WHEN the `integration` job, every `acceptance` shard, the `stress` job and the `perf` job of that push run succeed and `checks` succeeds
- THEN `tag-release` tags the commit, `release` dispatches the **Release VSIX** workflow with the tag on the default branch, and `pages` builds the site from the merged reports artifact of the same run (`studio-reports-attempt-<n>`, the name the `report` job outputs) instead of running the suite

### Scenario S2 (nominal): Re-run of the failed jobs of a version change

- GIVEN a version-change push run whose `integration (2)` job failed on attempt 1 ("Release not tagged") and whose `integration (1)`, `integration (3)`, `visual`, `visual-2`, `visual-3` and `visual-4` jobs and `acceptance` shards passed
- WHEN the failed jobs are re-run (`gh run rerun {run-id} --failed`) and pass on attempt 2, hours after attempt 1
- THEN `report` merges `e2e-visual-attempt-1`, `e2e-visual-2-attempt-1`, `e2e-visual-3-attempt-1` and `e2e-visual-4-attempt-1` (the outputs of the four visual jobs kept from attempt 1) and the acceptance shard artifacts of attempt 1 and `e2e-integration-1-attempt-1` (the output of `integration (1)` kept from attempt 1) with `e2e-integration-2-attempt-2`, so that only the failed part is re-run and `scripts/merge-integration-parts.mjs` keeps the newest attempt of each part; the stages are accepted as one campaign because all carry the run id pinned by the workflow, `tag-release` tags the commit, and `pages` builds the site from `studio-reports-attempt-2`

### Scenario S3 (boundary): Artifact names and attempts

| Input | Outcome |
| --- | --- |
| an artifact uploaded by a job of `ci.yml` | its name ends with `-attempt-<n>` (`github.run_attempt`); `visual`, `visual-2`, `visual-3`, `visual-4`, `perf` and `report` output that name as `artifact` (`integration` and `acceptance` output a pattern, `e2e-integration-*-attempt-*` and S8) |
| a job or Pages consumes an artifact of the same run | it downloads the producing job's `artifact` output (Pages: the `reports_artifact` input), never a fixed name |
| only `stress` was re-run | `report` is not re-run; Pages uses `studio-reports-attempt-1` |
| `integration` is skipped | `report` downloads no integration artifact and reports the real VS Code stage as skipped |
| the calling run passes `reports_from_caller` without a `reports_artifact` | Pages warns and runs the suite (an empty name would download every artifact) |
| a failed visual manifest lists `{page, detail}` failures | `report` prints each as `{page}: {detail}`, joined with `; `, never `[object Object]`; string failures print as they are; `error` of the manifest keeps its priority |
| the visual and integration stages started two hours apart or more | `report` fails, unless both campaigns carry the same run id pinned by `STUDIO_E2E_RUN_ID` (`pinnedRunId`) |

### Scenario S4 (nominal): Push to main without a version change

- GIVEN a push to main whose `static`, `visual`, `visual-2`, `visual-3`, `visual-4` and `report` jobs succeed and whose version is unchanged (`bump=false`)
- WHEN the workflow reaches `tag-release`
- THEN `integration`, `acceptance`, `stress` and `perf` run, with `stress` advisory, `tag-release` runs and outputs no tag, and `release` and `pages` are skipped

### Scenario S5 (boundary): Failure, cancellation and other events

| Input | Outcome |
| --- | --- |
| version change, `checks`, `integration`, `acceptance`, `stress` or `perf` not `success` (failure, skipped, cancelled; an `integration` or `acceptance` failure also fails `report`, then `checks`) | `tag-release` runs, creates no tag, writes "Release not tagged" with the `checks`, `integration`, `acceptance`, `stress` and `perf` results and the re-run command to the job summary, and fails; `release` and `pages` are skipped |
| version change | `stress` blocks (`continue-on-error` is off), so its failure reaches `tag-release`; otherwise it stays advisory |
| no version change, `checks` did not succeed | `tag-release`, `release` and `pages` are skipped |
| `release-check` failed or was cancelled (for example `github.event.before` is not reachable) | the heavy jobs, `tag-release`, `release` and `pages` are skipped and no summary is written; the run is red |
| the run is cancelled | `tag-release`, `release` and `pages` are skipped, no summary is written |
| `tag-release` output an empty tag | `release` and `pages` are skipped |
| the event is not a push to `refs/heads/main` | `release-check` and `tag-release` are skipped; the heavy jobs run only on a dispatch with `heavy` |
| a dispatch with `heavy` (and `gallery` not false) whose `integration` and `report` succeed | `gallery` runs and uploads the gallery and site as `studio-site-attempt-<n>` |
| a dispatch with `heavy` whose `integration` or `report` did not succeed, or with `gallery` false | `gallery` is skipped |

### Scenario S6 (boundary): Reports of a later Pages deploy

| Run of the tagged commit | Selected by `scripts/select_e2e_run.py` |
| --- | --- |
| `workflow_dispatch` run, green, `integration (1)`, `integration (2)`, `integration (3)`, `stress (1)`, `stress (2)`, `perf` and every acceptance shard (S11) succeeded, report artifacts present | yes |
| `push` run on `main`, green, `integration (1)`, `integration (2)`, `integration (3)`, `stress (1)`, `stress (2)`, `perf` and every acceptance shard (S11) succeeded, report artifacts present | yes |
| a run of either event whose `integration (1)`, `integration (2)`, `integration (3)`, `stress (1)`, `stress (2)` or `perf` is skipped, failed or absent | no |
| a run made when the integration stage had two parts: `e2e-integration-1` and `e2e-integration-2` but no `e2e-integration-3`, or green `integration (1)` and `integration (2)` but no green `integration (3)` | no; the message names `e2e-integration-3` or `integration (3)`, and Pages builds the site by running the suite |
| a run made before the parts, with the jobs `integration` and `stress` and the artifact `e2e-integration`, all succeeded, with `perf` succeeded and its `e2e-perf` artifact present | yes |
| a run made before the `perf` job (no `perf` job) | no; the suite runs |
| `push` run on another branch, of another commit, not completed or not green | no |
| run re-run after a failure, several attempts of the reports | yes; the newest attempt of `studio-reports` is downloaded (attempts compared as numbers) |
| newest `studio-reports` attempt expired, or older than the newest attempt of a stage artifact (`e2e-visual`, `e2e-visual-2`, `e2e-visual-3`, `e2e-visual-4`, `e2e-integration-1`, `e2e-integration-2`, `e2e-integration-3` or the `e2e-integration` of a run made before the parts, `e2e-perf`, and the acceptance shards of S11) | no (an older attempt is never used instead) |
| no live `e2e-perf` artifact | no; the suite runs |
| no live artifact of one of the four visual parts, `e2e-visual`, `e2e-visual-2`, `e2e-visual-3` or `e2e-visual-4` (a run made before the second part, or before the fourth) | no; the suite runs |
| artifacts without the `-attempt-<n>` suffix (runs made before it) | no; the suite runs |

### Scenario S10 (nominal): Tagging needs the acceptance job

- GIVEN a version-change push run whose `integration`, `stress` and `perf` jobs succeed
- WHEN one `acceptance` shard fails
- THEN `report` and `checks` fail, `tag-release` creates no tag and names the `acceptance` result in "Release not tagged", and `release` is skipped; only when `checks` and the four heavy jobs succeed does `tag-release` tag, and `pages` take the reports of the calling run

### Verification notes

- Method: test/build/test_workflows.py parses `.github/workflows/ci.yml` and `pages.yml`, evaluates the `if` expressions of the heavy jobs, `tag-release` and its steps for each event and job result, runs the refusal step's script, and checks that every `needs.<job>` reference names a job the job needs. test/build/test_release.py runs `scripts/version.py --bump-since`. test/build/test_select_e2e_run.py checks the run selection, including runs with several attempts, acceptance shards, the integration and stress legs, the `perf` job and its artifact, and a run made before the parts. test/build/test_ci_parts.py checks the matrices of `integration` (three legs) and `stress` (two legs), their step commands, environments, artifact names and pattern, and that `ci-integration` and `ci-stress` refuse a bad PART or SHARD with exit 2 and still stop on a locked screen; test/build/test_workflows.py also checks the `report` download of the integration parts, that every artifact name of `ci.yml` carries the attempt and that every download names the `artifact` output of a job it needs, that the acceptance matrix lists the groups with an acceptance file, and runs the `ci-acceptance` target and the Pages find step. test/build/runnerArgs.test.ts checks the launcher arguments (`--part` and its refusals), the file selection and that the three integration parts together are the full launch list without overlap, test/build/stressPlan.test.ts that the two stress shards together are the unsharded plan without overlap, that the untrusted window is in shard 2 and that a bad `STUDIO_STRESS_SHARD` throws, test/build/mergeIntegrationParts.test.ts the merge of the integration parts (all three passed, one failed, one missing, a newer attempt without a report, the single-artifact layout, the campaign alignment under a pinned run id, no download), test/build/test_unpack_vsix.py the unpacking, test/build/selectAcceptanceAttempts.test.ts the attempt kept per group, and test/site/e2eCampaign.test.ts the campaign gap rule and the acceptance stage of the report. For the visual scope (S12), test/build/test_visual_scope.py runs `scripts/visual-scope.sh` and the `ci-visual-scope` recipe on scratch git repositories (a path of the list, none, an empty diff, a rename, the neighbours of an entry, more than 20 paths, a push and a dispatch, an unknown base and a base with no common history), checks the scope list names existing paths with no pattern, checks the jobs `visual-scope`, `visual`, `visual-2`, `visual-3`, `visual-4`, `report` and `checks` in `ci.yml`, and runs the step of `checks` with `bash -e -c` over the results it accepts and refuses; test/build/visualScope.test.ts bundles every build of the stage with esbuild and fails on an imported file no entry of the list covers. For the superseded pull request runs (S13), test/build/test_ci_concurrency.py reads the `concurrency` block of `ci.yml`, evaluates its group and `cancel-in-progress` for each event of the table, and checks that no job, `pages.yml` or a head SHA adds a group and that `release.yml` never cancels. For the parts of the visual stage (S12), test/build/test_workflows.py runs the `ci-visual` target in each mode and checks the four jobs (each within its time budget, none a matrix) and the order of the merge in `ci-report`; test/build/test_visual_parts.py runs the merge step on prepared part manifests, runs the shipped review check on the merged run of a campaign file written by `scripts/e2e-campaign.mjs`, with and without a pinned id, runs `capture.py` by part with the browser replaced, and checks the shipped parts against the shipped e2e groups. For the performance KPI job (S14), test/build/test_perf_workflows.py checks the `perf` job (needs, `if`, timeouts, artifact, no `continue-on-error`, the removal of the old probe job) and runs `ci-perf` with fake tools (an unknown MODE, enforce, compare, a failing launch, report and campaign), and test/build/test_workflows.py the `tag-release` truth table with `perf`; test/build/test_perf_reports.py checks the `report` download of the perf artifact, the `pages` condition on `perf`, and runs the perf step of `ci-report` with bash on prepared folders; test/build/runnerArgs.test.ts checks the `--perf-only --launch` arguments and their refusals, test/build/reportPaths.test.ts that `STUDIO_PERF_LAUNCH` moves the launcher's roots (in a child process, with the load order) and test/build/perfLaunch.test.ts that a perf launch leaves the integration manifest and campaign alone. The campaign captured by a browser is proved by the CI jobs only.
- Criteria: every job below a skippable job uses `!cancelled()` with an explicit `needs.<job>.result` check; a version change is tagged only when `checks` and every heavy result are `success`, and every other result of those five on a version change runs the refusal step (truth table over all results).
- Statement before the rewrite, kept for its details: Every push to main SHALL run the heavy jobs (`integration`, `acceptance`, `stress` and `perf`); when the push changes the package version, the CI workflow SHALL tag the commit only when they all succeed, and a push without a version change SHALL still run the tag step and create no tag.

### Related requirements

- SwRS-MDOKFSTUDIO-DELIV-035: the sharded and split heavy jobs of CI

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-DELIV-002](../../strs/delivery/StRS-MDOKFSTUDIO-DELIV-002.md): A maintainer ships a version after green checks and reviewed notes
- Relates to:
  - [SwRS-MDOKFSTUDIO-DELIV-035](SwRS-MDOKFSTUDIO-DELIV-035.md): Markdown OKF Studio splits its long CI jobs into shards and parts
<!-- okf:links:end -->
