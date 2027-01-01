---
type: SwRS
id: SwRS-MDOKFSTUDIO-DELIV-035
uuid: be3b481d-4051-4d5b-beed-0637268e9a88
title: Markdown OKF Studio splits its long CI jobs into shards and parts
description: When CI runs the static, equality, acceptance, visual, integration,
  stress and performance jobs, Markdown OKF Studio SHALL split them into shards
  and parts, keep the artifacts of each, and cancel the runs of a superseded
  pull request.
project: markdown-okf-schema-studio
scope: delivery
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-DELIV-002
annotation_exemption: false
exemption_reason:
relates_to:
- SwRS-MDOKFSTUDIO-DELIV-005
scenarios:
- id: S1
  title: Acceptance stage, one shard per e2e group
- id: S2
  title: Artifacts of the acceptance shards
- id: S3
  title: Acceptance reports of a campaign
- id: S4
  title: Acceptance shards of a later Pages deploy
- id: S5
  title: Parts of the static, equality, visual, integration and stress jobs
- id: S6
  title: Superseded pull request runs
- id: S7
  title: The performance KPI job
derived_by: []
implemented_in_files:
- scripts/e2e-campaign.mjs
- scripts/merge-integration-parts.mjs
- scripts/select-acceptance-attempts.mjs
- scripts/unpack_vsix.py
- scripts/visual-scope.sh
tested_in_files:
- test/build/equalityJobs.test.ts
- test/build/integrationRunEnd.test.ts
- test/build/mergeIntegrationParts.test.ts
- test/build/perfLaunch.test.ts
- test/build/reportPaths.test.ts
- test/build/runnerArgs.test.ts
- test/build/selectAcceptanceAttempts.test.ts
- test/build/stressPlan.test.ts
- test/build/test_check_runner.py
- test/build/test_ci_concurrency.py
- test/build/test_ci_parts.py
- test/build/test_equality_job.py
- test/build/test_perf_reports.py
- test/build/test_perf_workflows.py
- test/build/test_select_e2e_run.py
- test/build/test_unpack_vsix.py
- test/build/test_visual_parts.py
- test/build/test_visual_scope.py
- test/build/test_workflows.py
- test/build/visualScope.test.ts
- test/integration/acceptance/trust-security.vsix.acceptance.ts
- test/site/e2eCampaign.test.ts
default_owner_email: gaetan@xeberon.net
---

## Markdown OKF Studio splits its long CI jobs into shards and parts

### Normative behavior

When CI runs the static, equality, acceptance, visual, integration, stress and performance jobs, Markdown OKF Studio SHALL split them into shards and parts, keep the artifacts of each, and cancel the runs of a superseded pull request.

### Scenario S1 (boundary): Acceptance stage, one shard per e2e group

| Input | Outcome |
| --- | --- |
| the `acceptance` job of a heavy run (push to `main`, or a dispatch with `heavy`) | one shard per e2e group that has a file under `test/integration/acceptance/`, listed in the group order of `test/shared/e2eGroups.ts`, with fail-fast off; each shard runs `just ci-acceptance <group>` under the virtual screen with the strict viewport guard and uploads its reports even when it fails |
| `--group` names no e2e group, has no value, is given twice, is written `--group=<id>`, or comes without `--acceptance-only` | the launcher refuses before any VS Code starts and says what to write |
| an acceptance file is not named after an e2e group, or does not declare its window kind once, or the asked group has no file | the run fails before any window opens |
| the screen is locked | `ci-acceptance` stops with exit code 3 and runs nothing |
| an acceptance file declares the installed VSIX window | the runner installs the VSIX with `--install-extension` into a fresh extensions folder and starts VS Code with the empty development extension of `test/integration/fixtures/empty-development-extension/`, so the Studio that runs is the installed one |
| the built VSIX to unpack has a member that would leave the destination folder or no `extension/package.json`, or the destination holds something | the unpacking fails and names the reason; nothing is written for an unsafe member |

### Scenario S2 (boundary): Artifacts of the acceptance shards

| Input | Outcome |
| --- | --- |
| each shard uploads `e2e-acceptance-<group>-attempt-<n>` | the `acceptance` job outputs the pattern `e2e-acceptance-*-attempt-*`, which covers every shard's artifact |
| `report` downloads them | with that pattern into `out/ci-artifacts/acceptance/`, not merged: each artifact keeps its own folder |
| `acceptance` is skipped | `report` downloads no acceptance artifact |

### Scenario S3 (boundary): Acceptance reports of a campaign

| Input | Outcome |
| --- | --- |
| several downloaded attempts of a group | the newest attempt (compared as numbers) replaces `out/reports/acceptance/<group>/` |
| a single downloaded artifact, extracted straight into the download folder | its groups are kept |
| the newest attempt holds no report of the group | the group is missing; an older attempt is never used |
| a group with an acceptance file has no manifest, a manifest that is not `passed`, or one of another campaign (started two hours or more from the visual stage, unless the three carry the same pinned run id) | the report fails and names the group and the reason |
| the checkout has no acceptance file | the report fails |
| the acceptance stage starts again | the group manifests and the merged acceptance manifest are deleted first |

### Scenario S4 (boundary): Acceptance shards of a later Pages deploy

| Run of the tagged commit | Selected by `scripts/select_e2e_run.py` |
| --- | --- |
| every job named `acceptance (<group>)` succeeded, at least one, and each has a live `e2e-acceptance-<group>` artifact | yes (with S6) |
| no `acceptance (<group>)` job (a run made before the job, or a skipped matrix), or one not succeeded | no |
| a succeeded `acceptance (<group>)` job with no `e2e-acceptance-<group>` artifact (another group's artifact does not stand for it), the newest attempt of one group expired, or `studio-reports` older than it | no |

### Scenario S5 (boundary): Parts of the static, equality, visual, integration and stress jobs

| Input | Outcome |
| --- | --- |
| the static stage of a CI run | four jobs: `static` (`just ci-static checks`) and `static-windows` (`just ci-static windows-checks`) run every step of `check` but `unit`, and the other checks of their system; `static-unit` (`just ci-static unit`) and `static-windows-unit` (`just ci-static windows-unit`) run `unit` and its prerequisites and nothing else; each unit job has the set-up of the job it comes from and uploads `reports-static-unit-attempt-<n>` or `reports-static-windows-unit-attempt-<n>` |
| the two scopes of a system (`checks` with `unit`, `windows-checks` with `windows-unit`) | they run together what `just ci-static` and `just ci-static windows` run, which are unchanged |
| `just ci-static` with another scope | exit 1 with a line that names the accepted scopes; nothing runs |
| the equality stage of a CI run | the job `equality` is four legs side by side with fail-fast off, each `just ci-equality <shard>`, with `needs: visual-scope` and the `if` `needs.visual-scope.outputs.equality == 'true'`, each uploading `reports-equality-<shard>-attempt-<n>`; the legs are the shards of the edit equality tests, and each case runs in exactly one shard |
| `just ci-equality` without a shard | every case runs; `just preflight` runs it right after `just ci-visual` |
| `just ci-equality` with a value other than 1, 2, 3 or 4 | a usage line and exit 2; nothing runs |
| a red step of `just ci-equality` | the last line is `ci-equality: FAILED` and the exit status is not 0; a passing run ends `ci-equality: passed` |
| the visual stage of a CI run | four jobs, `visual` (part 1, `just ci-visual 1`, with the page tests that need Chromium, except those of the `.puml` diagrams and of the PlantUML element pick, ties and diagrams drawn by the host), `visual-2`, `visual-3` and `visual-4` (`just ci-visual 2` to `just ci-visual 4`), side by side, each uploading its own artifact; each part is a run of consecutive e2e groups, in the order of `test/shared/e2eGroups.ts`; part 2 then runs the page tests of the `.puml` diagrams (`npm run test:breakout-2`, Chromium required); part 3 then runs the use case walks of `test/walks/` (`npm run test:walks`, Chromium required); part 4 then runs the page tests of the PlantUML element pick, ties and diagrams drawn by the host (`npm run test:breakout-4`, Chromium required); no visual part runs the edit equality tests |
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
| a push to `main`, a dispatch, or any run whose event is not `pull_request` | `just ci-visual-scope` prints `visual=true` then `equality=true` on stdout and, on stderr, `ci-visual-scope: <event>, the visual stage and the equality tests run on every run that is not a pull request` then `ci-visual-scope: visual=true equality=true`; it runs no `git` command; `visual`, `visual-2`, `visual-3`, `visual-4`, `equality` and `report` run as the rows above say |
| a pull request that changes a path of `scripts/visual-scope-paths.txt` (an entry ending with `/` covers a folder, any other entry one file; no pattern), measured from the merge base of the base branch and `HEAD`, a renamed file counting by its old and its new path | `visual-scope` outputs `visual=true` and `equality=true`; stderr lists the matching paths (at most 20, then a count) and ends with `ci-visual-scope: visual=true equality=true`; the stage runs as the rows above say |
| a pull request that changes a path of `scripts/equality-scope-paths.txt` (the shipped documents the edit equality tests edit, `docs/how-we-test.md` and `docs/user/review-comments.md`, and the list itself; same format and rules as the visual list) and no path of the visual list | `visual-scope` outputs `visual=false` and `equality=true`; stderr names the matching paths of the list and ends with `ci-visual-scope: visual=false equality=true`; `equality` runs with all its shards, `visual`, `visual-2`, `visual-3`, `visual-4` and `report` are skipped, and `checks` passes when `equality` and its other jobs pass |
| the list of the equality tests and the corpus | the list holds the shipped documents of the corpus and itself, nothing else, or a test fails |
| a pull request that changes no path of either list (an empty diff included) | `visual-scope` outputs `visual=false` and `equality=false`, stderr says `ci-visual-scope: no changed path is read by the visual stage (<n> files changed)` and ends with `ci-visual-scope: visual=false equality=false`; `visual`, `visual-2`, `visual-3`, `visual-4`, `equality` and `report` are skipped, and `checks` passes when its other jobs pass |
| the scope list and the imports of the visual stage | every file the esbuild builds of the stage, the visual and breakout tests and the build tools import is covered by an entry of the list, or the test names the path and the entry it came from; a new build of `esbuild.mjs` or `scripts/page-bundle.mjs` is covered or excluded by name until the test is changed |
| `visual-scope` fails (no merge base: a shallow checkout or an unknown base; or a scope list that is missing or holds no entry) | exit 1 with nothing on stdout and the cause as the last line of stderr (for a merge base, `ci-visual-scope: cannot find the merge base of <base> and HEAD; fetch the base`), never a guess of `true` or `false`; `visual`, `visual-2`, `visual-3`, `visual-4`, `equality` and `report` are skipped and `checks` fails |
| `checks`, the results of the jobs it needs | it passes when every result is `success`; or when `visual-scope` says `visual=false` and `equality=false`, `visual`, `visual-2`, `visual-3`, `visual-4`, `equality` and `report` are all `skipped` and every other result is `success`; or when it says `visual=false` and `equality=true`, those jobs but `equality` are all `skipped` and every other result, `equality` included, is `success`; a skip with `visual=true`, any other skipped job, a `failure` or `cancelled` anywhere, or a missing verdict from `visual-scope` fails |

### Scenario S6 (boundary): Superseded pull request runs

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

### Scenario S7 (boundary): The performance KPI job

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

- Method: test/build/test_check_runner.py runs the recipes of the static scopes with stubbed steps; test/build/test_equality_job.py, test/build/equalityJobs.test.ts and test/page/editEqualitySharding.test.ts cover the equality jobs and their shards; test/build/test_workflows.py, test_ci_parts.py, test_visual_parts.py, test_visual_scope.py, test_perf_workflows.py and test_ci_concurrency.py read the workflows and the part and shard selection scripts; test/build/visualScope.test.ts keeps scripts/equality-scope-paths.txt equal to the shipped documents of the corpus and itself; test/build/runnerArgs.test.ts, mergeIntegrationParts.test.ts and selectAcceptanceAttempts.test.ts cover the runners; test/integration/acceptance/trust-security.vsix.acceptance.ts, in a heavy run, checks that the installed VSIX window runs the installed Studio.
- Criteria: each static job, equality shard, acceptance shard, visual, integration and stress part and the performance job runs from the workflow with its own artifact names, and a superseded pull request run is cancelled.

### Related requirements

- SwRS-MDOKFSTUDIO-DELIV-005: the tag of a version change after a green heavy run

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-DELIV-002](../../strs/delivery/StRS-MDOKFSTUDIO-DELIV-002.md): A maintainer ships a version after green checks and reviewed notes
- Relates to:
  - [SwRS-MDOKFSTUDIO-DELIV-005](SwRS-MDOKFSTUDIO-DELIV-005.md): CI tags a version change only after a green heavy run
<!-- okf:links:end -->
