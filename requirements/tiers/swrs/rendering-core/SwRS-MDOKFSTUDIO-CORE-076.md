---
type: SwRS
id: SwRS-MDOKFSTUDIO-CORE-076
uuid: 30314c60-b057-41f4-b74f-60d266d261bd
title: CI tags a version change only after a green heavy run of the commit
description: Every push to main SHALL run the heavy jobs (`integration`,
  `acceptance`, `stress` and `perf`); when the push changes the package version,
  the CI workflow SHALL tag the commit only when they all succeed, and a push
  without a version change SHALL still run the tag step and create no tag.
project: MDOKFSTUDIO
scope: rendering-core
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-CORE-007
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
- id: S7
  title: Acceptance stage, one shard per e2e group
- id: S8
  title: Artifacts of the acceptance shards
- id: S9
  title: Acceptance reports of a campaign
- id: S10
  title: Tagging needs the acceptance job
- id: S11
  title: Acceptance shards of a later Pages deploy
- id: S12
  title: Parts of the visual, integration and stress jobs
- id: S13
  title: Superseded pull request runs
- id: S14
  title: The performance KPI job
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- scripts/e2e-campaign.mjs
- scripts/merge-integration-parts.mjs
- scripts/select-acceptance-attempts.mjs
- scripts/select_e2e_run.py
- scripts/unpack_vsix.py
- scripts/version.py
- scripts/visual-scope.sh
- test/visual/capture.py
- test/visual/merge_parts.py
tested_in_files:
- test/build/integrationRunEnd.test.ts
- test/build/mergeIntegrationParts.test.ts
- test/build/perfLaunch.test.ts
- test/build/reportPaths.test.ts
- test/build/runnerArgs.test.ts
- test/build/selectAcceptanceAttempts.test.ts
- test/build/stressPlan.test.ts
- test/build/test_ci_concurrency.py
- test/build/test_ci_parts.py
- test/build/test_perf_reports.py
- test/build/test_perf_workflows.py
- test/build/test_release.py
- test/build/test_select_e2e_run.py
- test/build/test_unpack_vsix.py
- test/build/test_visual_parts.py
- test/build/test_visual_scope.py
- test/build/test_workflows.py
- test/build/visualScope.test.ts
- test/site/e2eCampaign.test.ts
default_owner_email: gaetan@xeberon.net
---

## CI tags a version change only after a green heavy run of the commit

### Normative behavior

Every push to main SHALL run the heavy jobs (`integration`, `acceptance`, `stress` and `perf`); when the push changes the package version, the CI workflow SHALL tag the commit only when they all succeed; a push without a version change SHALL still run the tag step and create no tag. When `checks` or a heavy job of a version change does not succeed, the workflow SHALL say why in the job summary. The `acceptance` job SHALL run the acceptance files in one shard per e2e group that has one, and the report SHALL keep the newest attempt of each group and SHALL fail when such a group has no passed report of the same campaign. The Pages site of a tag SHALL reuse the end-to-end reports of that green heavy run, and a run SHALL be reused only when the KPI job `perf` succeeded too. The `report` job SHALL merge the performance stage of `perf` when it ran, and a red or missing `perf` SHALL never fail `report`. After "Re-run failed jobs" on that run, every job and the Pages site SHALL use the artifacts of the newest attempt of each producing job, never an older attempt's artifact of the same name. A heavy dispatch SHALL build the gallery and the site unless `gallery` is false, and only when `integration` and `report` succeed. On a pull request, the job `visual-scope` SHALL let the visual stage (`visual`, `visual-2`, `visual-3`, `visual-4` and `report`) run only when the pull request changes a path the stage reads (`scripts/visual-scope-paths.txt`); a push to main and a dispatch SHALL always run it, and `checks` SHALL accept the skipped visual jobs only for a pull request out of that scope. A new push to a pull request SHALL cancel the CI run of its older head; a push to `main`, a dispatch and their re-runs SHALL never be cancelled or queued by another CI run.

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

### Scenario S7 (boundary): Acceptance stage, one shard per e2e group

| Input | Outcome |
| --- | --- |
| the `acceptance` job of a heavy run (push to `main`, or a dispatch with `heavy`) | one shard per e2e group that has a file under `test/integration/acceptance/`, listed in the group order of `test/shared/e2eGroups.ts`, with fail-fast off; each shard runs `just ci-acceptance <group>` under the virtual screen with the strict viewport guard and uploads its reports even when it fails |
| `--group` names no e2e group, has no value, is given twice, is written `--group=<id>`, or comes without `--acceptance-only` | the launcher refuses before any VS Code starts and says what to write |
| an acceptance file is not named after an e2e group, or does not declare its window kind once, or the asked group has no file | the run fails before any window opens |
| the screen is locked | `ci-acceptance` stops with exit code 3 and runs nothing |
| the built VSIX to unpack has a member that would leave the destination folder or no `extension/package.json`, or the destination holds something | the unpacking fails and names the reason; nothing is written for an unsafe member |

### Scenario S8 (boundary): Artifacts of the acceptance shards

| Input | Outcome |
| --- | --- |
| each shard uploads `e2e-acceptance-<group>-attempt-<n>` | the `acceptance` job outputs the pattern `e2e-acceptance-*-attempt-*`, which covers every shard's artifact |
| `report` downloads them | with that pattern into `out/ci-artifacts/acceptance/`, not merged: each artifact keeps its own folder |
| `acceptance` is skipped | `report` downloads no acceptance artifact |

### Scenario S9 (boundary): Acceptance reports of a campaign

| Input | Outcome |
| --- | --- |
| several downloaded attempts of a group | the newest attempt (compared as numbers) replaces `out/reports/acceptance/<group>/` |
| a single downloaded artifact, extracted straight into the download folder | its groups are kept |
| the newest attempt holds no report of the group | the group is missing; an older attempt is never used |
| a group with an acceptance file has no manifest, a manifest that is not `passed`, or one of another campaign (started two hours or more from the visual stage, unless the three carry the same pinned run id) | the report fails and names the group and the reason |
| the checkout has no acceptance file | the report fails |
| the acceptance stage starts again | the group manifests and the merged acceptance manifest are deleted first |

### Scenario S10 (nominal): Tagging needs the acceptance job

- GIVEN a version-change push run whose `integration`, `stress` and `perf` jobs succeed
- WHEN one `acceptance` shard fails
- THEN `report` and `checks` fail, `tag-release` creates no tag and names the `acceptance` result in "Release not tagged", and `release` is skipped; only when `checks` and the four heavy jobs succeed does `tag-release` tag, and `pages` take the reports of the calling run

### Scenario S11 (boundary): Acceptance shards of a later Pages deploy

| Run of the tagged commit | Selected by `scripts/select_e2e_run.py` |
| --- | --- |
| every job named `acceptance (<group>)` succeeded, at least one, and each has a live `e2e-acceptance-<group>` artifact | yes (with S6) |
| no `acceptance (<group>)` job (a run made before the job, or a skipped matrix), or one not succeeded | no |
| a succeeded `acceptance (<group>)` job with no `e2e-acceptance-<group>` artifact (another group's artifact does not stand for it), the newest attempt of one group expired, or `studio-reports` older than it | no |

### Scenario S12 (boundary): Parts of the visual, integration and stress jobs

| Input | Outcome |
| --- | --- |
| the visual stage of a CI run | four jobs, `visual` (part 1, `just ci-visual 1`, with the page tests that need Chromium), `visual-2`, `visual-3` and `visual-4` (`just ci-visual 2` to `just ci-visual 4`), side by side, each uploading its own artifact; each part is a run of consecutive e2e groups, in the order of `test/shared/e2eGroups.ts` |
| `just ci-visual` without a part | the screenshot folder and the first-gap and width-margins reports are emptied, the four parts run one after the other, then they are merged; a red step does not stop the next ones, and the target fails |
| `just ci-visual` with another part | a usage line and exit 2; nothing runs |
| the parts of the campaign | each e2e group is in exactly one part; a group in no part or in two parts stops `capture.py` with exit 2 and names the group |
| `capture.py --part` with `--scenario` or `--group` | a usage line and exit 2 |
| a part run | it writes `run-manifest.part-N.json`, `INDEX.part-N.md` and `MACHINE-CHECKS.part-N.md` and keeps the other part's files |
| every part manifest | `report` (`just ci-report`, before it reads the run manifest) merges them into one full `run-manifest.json`, `INDEX.md` and `MACHINE-CHECKS.md`; a canonical scenario captured in two parts counts once |
| every part manifest, in a run with a pinned id (`STUDIO_E2E_RUN_ID`, as in CI) | the campaign file of the visual stage, when it is the one of a part, takes the campaign start of the merged manifest, the earliest part's |
| every part manifest, without a pinned id | the campaign file of the visual stage is left as it is, so the review step refuses parts of two campaign starts (one part run again by itself beside the older other part) and accepts the parts of one `just ci-visual` without a part |
| a missing part, render manifest or capture file of a part, a scenario in no part or unknown to the render manifest, parts from another revision or run id, or one scenario with different results in two parts | the merge fails, names the cause and writes no full manifest |
| a failed part, or identical PNGs across the parts | the full manifest is written with status `failed`, and the merge fails and names the cause |
| "Re-run failed jobs" on one part | `report` merges the newest attempt of each part (the other parts keep their outputs) |
| the integration stage of a CI run | the job `integration` is three legs, `integration (1)`, `integration (2)` and `integration (3)` (`just ci-integration 1`, `2` and `3`), side by side with fail-fast off, each uploading `e2e-integration-<part>-attempt-<n>`; part 1 runs trusted launch 1 only, part 2 runs trusted launch 2 only and part 3 runs the scroll-sync, untrusted, standalone, reverse-migration and reload launches, in the order of a run without parts; each leg keeps a 30-minute job and a 20-minute test step |
| `just ci-integration` without a part | every launch runs, in the order of a run without parts, and the manifest holds no part |
| `just ci-integration` with another part, or the launcher with `--part` given twice, written `--part=<n>`, with a value other than 1, 2 or 3 (usage `just ci-integration [1|2|3]` and `--part needs 1, 2 or 3`), or together with a scope flag or `--acceptance-only` | a usage line or an error that names the argument and exit 2; nothing runs |
| the three integration parts downloaded | `report` (`just ci-report`, before `review:finish`) merges them with `scripts/merge-integration-parts.mjs` into one full manifest (scope `all`, earliest start, latest completion) and one campaign aligned on the earliest part; `passed` only when the three parts are present and `passed`, otherwise `failed` and the error names each missing or failed part and its attempt |
| "Re-run failed jobs" on one integration part, or a part whose newest attempt holds no report | the merge keeps the newest attempt of each part, and a part with no report in its newest attempt is missing and fails the run: an older attempt never stands in for it |
| the stress job of a CI run | the job `stress` is two legs, `stress (1)` and `stress (2)` (`just ci-stress` with `STUDIO_STRESS_SHARD` 1 and 2), side by side with fail-fast off, each with a 25-minute test step under the job's 30-minute timeout, followed by `just ci-hang-dump` (`if: always()`) and then the upload, so a hung step leaves `out/reports/e2e/hang-dumps/post-step/`; the scenarios are shared between the shards, never their rounds: shard 1 runs the trusted scenarios at positions 0, 2, 4 and so on, shard 2 those at 1, 3, 5 and so on plus the untrusted window; both shards together run the plan of an unsharded run with the same repeat |
| `STUDIO_STRESS_SHARD` or `just ci-stress` SHARD other than empty, 1 or 2 | the run stops and names the variable (exit 2 for the target); nothing runs |
| no part manifest, and the manifest of a full run | the full run's manifest stands as it is |
| a push to `main`, a dispatch, or any run whose event is not `pull_request` | `just ci-visual-scope` prints `visual=true` on stdout and, on stderr, `ci-visual-scope: <event>, the visual stage runs on every run that is not a pull request` then `ci-visual-scope: visual=true`; it runs no `git` command; `visual`, `visual-2`, `visual-3`, `visual-4` and `report` run as the rows above say |
| a pull request that changes a path of `scripts/visual-scope-paths.txt` (an entry ending with `/` covers a folder, any other entry one file; no pattern), measured from the merge base of the base branch and `HEAD`, a renamed file counting by its old and its new path | `visual-scope` outputs `visual=true`; stderr lists the matching paths (at most 20, then a count) and ends with `ci-visual-scope: visual=true`; the stage runs as the rows above say |
| a pull request that changes no path of the list (an empty diff included) | `visual-scope` outputs `visual=false`, stderr says `ci-visual-scope: no changed path is read by the visual stage (<n> files changed)` and ends with `ci-visual-scope: visual=false`; `visual`, `visual-2`, `visual-3`, `visual-4` and `report` are skipped, and `checks` passes when its other jobs pass |
| the scope list and the imports of the visual stage | every file the esbuild builds of the stage, the visual and breakout tests and the build tools import is covered by an entry of the list, or the test names the path and the entry it came from; a new build of `esbuild.mjs` or `scripts/page-bundle.mjs` is covered or excluded by name until the test is changed |
| `visual-scope` fails (no merge base: a shallow checkout or an unknown base) | exit 1 with nothing on stdout and `ci-visual-scope: cannot find the merge base of <base> and HEAD; fetch the base` as the last line of stderr, never a guess of `true` or `false`; `visual`, `visual-2`, `visual-3`, `visual-4` and `report` are skipped and `checks` fails |
| `checks`, the results of the jobs it needs | it passes when every result is `success`, or when `visual-scope` says `false`, `visual`, `visual-2`, `visual-3`, `visual-4` and `report` are all `skipped` and every other result is `success`; a skip with the scope `true`, a sixth skipped job, a `failure` or `cancelled` anywhere, or no verdict from `visual-scope` fails |

### Scenario S13 (boundary): Superseded pull request runs

| Event | Group | Cancels an older run of the group |
| --- | --- | --- |
| `pull_request` (opened, synchronize, reopened) for PR 42 | `ci-pr-42` | yes |
| a second push to PR 42 while its first run is in progress | `ci-pr-42` | yes: the first run ends `cancelled` |
| `pull_request` for PR 43 while PR 42 runs | `ci-pr-43` | PR 42's run is untouched |
| `push` to `main` (run id 100) | `ci-run-100` | no; a later push to `main` (`ci-run-101`) neither queues nor cancels it |
| `workflow_dispatch` (heavy or not) on any branch, run id 200 | `ci-run-200` | no; a pull request run of the same branch is not cancelled by it and does not cancel it |
| "Re-run failed jobs" of `main` run 100 | `ci-run-100` (same run id) | no |
| "Re-run jobs" of PR 42's superseded head run (known limit) | `ci-pr-42` | yes: the newest head's run, if still in progress, ends `cancelled` |

Known limit: the group is keyed by the pull request number, never by the head SHA, so a re-run of a superseded pull request head's run cancels the newest head's run if it is still in progress. Re-run the newest head instead. A cancelled run's jobs end `cancelled` and `checks` is skipped with it; the newest head's run sets `checks` for the head branch protection reads.

### Scenario S14 (boundary): The performance KPI job

| Input | Outcome |
| --- | --- |
| the job `perf` of a CI run (a push to `main` with `release-check` green, or a dispatch with `heavy`) | it runs `just ci-perf` once, on its own runner, with no matrix and no `continue-on-error`, `needs: release-check` only; its job is skipped when `release-check` failed or was cancelled; it uploads `e2e-perf-attempt-<n>` (its `artifact` output) and a hang dump on a hang |
| `just ci-perf` (MODE `enforce`, the default) | three launches of the perf-547 scenario (`run-tests.js --perf-only --launch <k>`), each copied to `out/reports/perf/runs/run-<k>.json`, then `perfKpiCampaign.js --enforce`; it writes `kpi.json` and `kpi.md`, fails when a median of the pooled samples is over its maximum or a KPI has no maximum, and ends with `ci-perf: passed` or `ci-perf: FAILED` |
| `just ci-perf compare` | the same, except that the maximums are not enforced and it ends with `ci-perf: passed (compared, maximums not enforced)`; `just preflight` runs it after the acceptance stage and does not run on Windows |
| `just ci-perf` with another MODE | `ci-perf: MODE must be enforce or compare, got "<value>"` and exit 2; nothing runs |
| a launch of the runner with `--perf-only --launch <k>` | it runs the perf-547 scenario only, writes its files under `out/reports/perf/runs/launch-<k>/` and leaves `out/reports/e2e/` (the integration manifest and campaign) as they were |
| `--perf-only` with a scope flag, `--part`, `--acceptance-only`, `--group` or a scenario other than perf-547; `--launch` without `--perf-only`, given twice, or with a value other than 1, 2 or 3 | a usage error that names the argument, and exit 1; nothing runs |
| the tag step of a version change | `tag-release` needs `perf` and tags only when it succeeded, like the other heavy jobs |
| `report`, after `perf` uploaded its artifact | `report` needs `perf` and downloads that artifact into `out/ci-artifacts/perf/`, apart from the merged reports; `just ci-report` replaces `out/reports/perf/` with the artifact's `perf/` folder only, so the perf job's hang dumps and probe files do not overwrite another stage's, and logs `perf stage: report of the perf job` |
| `perf` is red, skipped or uploaded no `perf/` folder | `report` runs as it would with a green one; without a `perf/` folder it logs `perf stage: no perf artifact` and does not fail, and `checks` does not need `perf` |
| `pages` called by a push run | `pages` needs `perf` and takes the reports of the calling run (`reports_from_caller`) only when `perf` succeeded, like the other heavy jobs |

### Verification notes

- Method: test/build/test_workflows.py parses `.github/workflows/ci.yml` and `pages.yml`, evaluates the `if` expressions of the heavy jobs, `tag-release` and its steps for each event and job result, runs the refusal step's script, and checks that every `needs.<job>` reference names a job the job needs. test/build/test_release.py runs `scripts/version.py --bump-since`. test/build/test_select_e2e_run.py checks the run selection, including runs with several attempts, acceptance shards, the integration and stress legs, the `perf` job and its artifact, and a run made before the parts. test/build/test_ci_parts.py checks the matrices of `integration` (three legs) and `stress` (two legs), their step commands, environments, artifact names and pattern, and that `ci-integration` and `ci-stress` refuse a bad PART or SHARD with exit 2 and still stop on a locked screen; test/build/test_workflows.py also checks the `report` download of the integration parts, that every artifact name of `ci.yml` carries the attempt and that every download names the `artifact` output of a job it needs, that the acceptance matrix lists the groups with an acceptance file, and runs the `ci-acceptance` target and the Pages find step. test/build/runnerArgs.test.ts checks the launcher arguments (`--part` and its refusals), the file selection and that the three integration parts together are the full launch list without overlap, test/build/stressPlan.test.ts that the two stress shards together are the unsharded plan without overlap, that the untrusted window is in shard 2 and that a bad `STUDIO_STRESS_SHARD` throws, test/build/mergeIntegrationParts.test.ts the merge of the integration parts (all three passed, one failed, one missing, a newer attempt without a report, the single-artifact layout, the campaign alignment under a pinned run id, no download), test/build/test_unpack_vsix.py the unpacking, test/build/selectAcceptanceAttempts.test.ts the attempt kept per group, and test/site/e2eCampaign.test.ts the campaign gap rule and the acceptance stage of the report. For the visual scope (S12), test/build/test_visual_scope.py runs `scripts/visual-scope.sh` and the `ci-visual-scope` recipe on scratch git repositories (a path of the list, none, an empty diff, a rename, the neighbours of an entry, more than 20 paths, a push and a dispatch, an unknown base and a base with no common history), checks the scope list names existing paths with no pattern, checks the jobs `visual-scope`, `visual`, `visual-2`, `visual-3`, `visual-4`, `report` and `checks` in `ci.yml`, and runs the step of `checks` with `bash -e -c` over the results it accepts and refuses; test/build/visualScope.test.ts bundles every build of the stage with esbuild and fails on an imported file no entry of the list covers. For the superseded pull request runs (S13), test/build/test_ci_concurrency.py reads the `concurrency` block of `ci.yml`, evaluates its group and `cancel-in-progress` for each event of the table, and checks that no job, `pages.yml` or a head SHA adds a group and that `release.yml` never cancels. For the parts of the visual stage (S12), test/build/test_workflows.py runs the `ci-visual` target in each mode and checks the four jobs (each within its time budget, none a matrix) and the order of the merge in `ci-report`; test/build/test_visual_parts.py runs the merge step on prepared part manifests, runs the shipped review check on the merged run of a campaign file written by `scripts/e2e-campaign.mjs`, with and without a pinned id, runs `capture.py` by part with the browser replaced, and checks the shipped parts against the shipped e2e groups. For the performance KPI job (S14), test/build/test_perf_workflows.py checks the `perf` job (needs, `if`, timeouts, artifact, no `continue-on-error`, the removal of the old probe job) and runs `ci-perf` with fake tools (an unknown MODE, enforce, compare, a failing launch, report and campaign), and test/build/test_workflows.py the `tag-release` truth table with `perf`; test/build/test_perf_reports.py checks the `report` download of the perf artifact, the `pages` condition on `perf`, and runs the perf step of `ci-report` with bash on prepared folders; test/build/runnerArgs.test.ts checks the `--perf-only --launch` arguments and their refusals, test/build/reportPaths.test.ts that `STUDIO_PERF_LAUNCH` moves the launcher's roots (in a child process, with the load order) and test/build/perfLaunch.test.ts that a perf launch leaves the integration manifest and campaign alone. The campaign captured by a browser is proved by the CI jobs only.
- Criteria: every job below a skippable job uses `!cancelled()` with an explicit `needs.<job>.result` check; a version change is tagged only when `checks` and every heavy result are `success`, and every other result of those five on a version change runs the refusal step (truth table over all results).

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-CORE-007](../../strs/rendering-core/StRS-MDOKFSTUDIO-CORE-007.md): A maintainer ships a version only after green checks and reviewed release notes
<!-- okf:links:end -->
