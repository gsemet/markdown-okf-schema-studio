# CI guidelines

The CI only runs what a developer can run locally. All logic lives in the task runner
(`justfile`); the CI workflow only provides machines and calls targets.

## Rules

1. **One job = at most two targets.** `just dev-ci` (setup), then one `just ci-<name>` that runs
   its steps in sequence. No inline scripts in the workflow beyond these calls. One named
   exception, `release.yml`: `Verify release tag`, `Load the release notes script of the workflow
   ref`, `Write placeholder release notes`, the checksums of the job `package` (`Gather the release
   files`) and the file check of the job `publish` (`Check the files`) are inline. `publish` runs no
   project script, so its check cannot move to the `justfile` or to `scripts/`, and the checksums
   stay inline beside it, so that both halves of the hand-over are read and tested together. The
   exception covers no other workflow.
2. **Every `ci-<name>` target runs locally** with the same result, on a machine set up by
   `just dev` (or `just dev-ci`). If a CI failure cannot be reproduced with
   `just ci-<name>`, the target is incomplete.
3. **The workflow keeps only what the platform must do**: checkout (with LFS), toolchain setup
   actions (language runtimes, task runner), caches, artifact upload/download, a display server
   for GUI tests, secrets, permissions. Nothing else. The display server is wider than every emulated
   viewport (`xvfb-run -s "-screen 0 2600x1440x24"`): input outside the real screen is dropped.
4. **Setup is a target too.** `just dev-ci` installs exactly what CI jobs need, non-interactively,
   from the lock files (one named exception: `just dev-ci security` also installs the gitleaks
   binary pinned in `vendor/gitleaks/SOURCE.json`, constitution section 5). `just dev` stays the
   developer entry point and may do more. A job sets up
   only what its target uses (`just dev-ci visual` adds Chromium, plantuml and graphviz;
   `just dev-ci plantuml` adds plantuml and graphviz alone, for the `diagrams` shard of
   `acceptance`). System
   packages come from a cache of their archives, never from a live mirror on every run: a mirror
   that serves one runner at 50 kB/s must not decide whether a job passes. When the cache holds
   every archive, the job installs from it without refreshing the package lists, so an
   unreachable mirror costs nothing.
5. **Parallel jobs are independent.** Each job builds what it needs. Jobs share results only
   through artifacts, and a final job (`ci-report`) merges them.
6. **Keep one stable aggregate job name** (for example `checks`) that depends on all others, so
   branch protection does not change when jobs are split or renamed.
7. **The local full gate stays one command** (`just preflight`) running the same `ci-*`
   targets in sequence. CI parallelises them, it never adds steps that preflight lacks.
   CI also splits a target's work between jobs: the edit equality tests run as four `equality`
   shards (`just ci-equality [SHARD]`; preflight runs the whole corpus, right after `ci-visual`),
   and `just ci-static` as the jobs `static` (`checks`: everything but `unit`) and `static-unit`
   (`unit`), with `windows-checks` and `windows-unit` for `static-windows` and
   `static-windows-unit`.
   `visual-scope` only decides and runs no check; preflight runs the visual stage every time.
   The `perf` job's target runs there as `just ci-perf compare` (three launches, the KPIs printed,
   the maximums not enforced: they are the CI runner's), after the acceptance stage; it does not run
   on Windows and is skipped on a locked screen, like the other real-window stages.
   The pull request CI green at the same commit counts as `just preflight` (constitution,
   section 4), except for the version pull request of a release, which keeps its local run.
8. **Failures must be readable from the target output**: each `ci-*` target ends with a clear
   pass/fail line and writes its reports under a documented folder of `out/reports/` that the
   workflow uploads.
9. **No retries to hide flakiness.** A job that passes on re-run without a change is a bug to fix,
   not a CI setting.
10. **Every PR uses the template** `.github/PULL_REQUEST_TEMPLATE.md` (Summary, Deliverables,
    Changes, Impacts, Blast radius graded 1 to 3, Test plan), written in English. Fill every
    section; write "None" rather than delete one. It is written for a reader outside the team: no
    internal ids in the text (see
    [pull-request.guidelines.md](pull-request.guidelines.md)).
11. **Every job has a `timeout-minutes`** (about twice its healthy duration: 30 for each leg of the VS Code
    integration and stress jobs, 12 for the `diagrams` shard of `acceptance` and 5 for each other one, 8 for `static`, 10 for
    `static-unit`, 11 for `static-windows`, 15 for `static-windows-unit`, 14 for each `equality` shard, 12 for
    each of the four `visual` jobs, 15 for the others, 10 for the report job; the limits of the static,
    equality and visual jobs come from the five attempts of CI run 51417121416, median / maximum minutes:
    `static-unit` 4.5 / 6.3, `static-windows` 5.4 / 5.7, `static-windows-unit` 6.7 / 8.2, the
    four `equality` shards medians 5.0 to 6.8 and maximum 7.8, the four `visual` jobs medians 4.6 to 5.6 and
    maximum 7.0; `static`, which now also builds and audits what ships, took 3.1 in CI run 51996360944,
    about 8 s of it in the audit step; the `perf` job has 13 and its step 11, from the slowest healthy job and step of the three calibration runs (6m05s and 5m20s); the `acceptance` job and step timeouts, 5 and 3, come from the slowest shard other
    than `diagrams`, `trust-security`: job 134 s and step 89 s in CI run 52125631064; those of `diagrams`, 12 and 7,
    from its job 4m02 and step 3m11 in CI run 52141737466, both with a wait of 22 s that failed, and its job
    keeps room for an install from a slow mirror when no package archive is cached; never above 30 and 20). A hung job must fail fast and name
    where it stopped, never run to the platform default of six hours. Never raise a timeout to
    make a slow or flaky run pass: find what waits.
    - **A hang names its step and leaves a dump.** The step that runs the tests has its own
      `timeout-minutes` below the job's (20 for each `integration` part and 25 for each `stress` shard, under
      the job's 30; in `acceptance`, 7 for the `diagrams` shard under its job's 12, and 4 for each other one
      under its job's 5), so a hang cancels that step and the `if: always()` steps still collect diagnostics
      (`just ci-hang-dump`) and upload the reports. These three jobs, `integration`, `acceptance` and
      `stress`, are the ones with a third target, and it only collects files.
    - **Real-window tests run under the hang watchdog** (`test/shared/hangWatchdog.ts`, one module
      for every threshold): each trusted-window step has a budget and logs `STEP start` / `STEP
      done`; a single VS Code call that must return is wrapped in `bounded()` so a timeout names the
      call; the extension host writes a heartbeat file every 5 s and the launcher kills a launch
      whose heartbeat is silent for 90 s or that passes its deadline (`STUDIO_LAUNCH_TIMEOUT_MS`,
      15 min; a stress launch computes its own, 2 min plus 6 s per scenario run, at most 24 min, except the on-demand `reverse-migration` launches, which keep the integration job's deadline). Every timeout, except a deadline cut by the time budget of `just perf-campaign` (no hang, no dump), writes `out/reports/e2e/hang-dumps/<time>-<step>/` (processes, VS Code
      log tails, window state and tabs, heartbeat, screenshots). A new step gets a budget about
      twice its healthy duration; never raise one to make a run pass.
12. **A flake is a bug, fixed at its cause and proved by repetition.** A test that fails without a
    change is not retried, and its timeout is not raised: it is a race in the product or the test.
    - **Root cause with evidence.** Collect every failing run (`gh run view <id> --log-failed`),
      write down what the logs prove and what they do not, and trace each code path that can
      produce the observed state. A theory the next failure contradicts is dropped, not patched.
    - **Fix with a deterministic readiness signal.** The test waits for a state the product
      reports (the page echoed the render's request id, no deferred update is armed, the control
      has the caret), never for time: no sleep, no "poll until it works", no retry loop around an
      action. When the product itself misbehaves (an editor closes when it should not), fix the
      product.
    - **Failure messages carry diagnostics.** A wait or an assertion that can fail on a race says
      what the host and the page held when it failed (state, focus, the page's event trace), so
      the next failure explains itself.
    - **Real-window clicks on a just-opened list option hover first.** Use `clickListOption`: hover the option, wait for the page to report the hover, then press, because a press with no preceding hover can be routed to the workbench instead of the webview (run 43608210974). A hover the page does not report within half the budget is redone once from the list's trigger button (a host-only redo driven by the page's report, logged as "hover recovered after re-move"; runs 43609871967 and 43609886530), and a second miss fails with the event counters, focus and window state.
    - **Prove it with the stress mode.** Add the scenario to the stress list
      (`test/shared/stressPlan.ts`) and let the `stress` job (`just ci-stress`, N rounds per window)
      pass. The job runs in two shards (`stress (1)` and `stress (2)`, `just ci-stress [REPEAT]
      [SHARD]`) that share the scenarios, never their rounds: every scenario keeps all its rounds in
      one window (except the on-demand `reverse-migration` rounds: the migration runs once per
      activation, so each round is a fresh launch, all of them in `stress (1)`). A scenario has different neighbours in a shard than in the whole plan; a failure
      that comes from that is a flake to fix at its cause, never a reason to change the sharding. It is the one CI-only job: it repeats scenarios that preflight runs once, so it adds
      repetitions, not steps (rule 7). It is advisory: it is not part of the required `checks` job,
      so a red stress run does not block a merge, but it is a flake to fix with the steps above,
      never to ignore.
13. **Real VS Code jobs run on every push to `main`, never on a pull request.**
    A pull request runs the simulated tests only: the static checks, `security` and `embed` (the packed Studio in a sample web application in Chromium, no VS Code window), and the
    Playwright/Chromium visual tests against a mock host, and the use case walks of `test/walks/`
    (part 3, against the Studio's own host logic over files in memory), only when it changes a path of
    `scripts/visual-scope-paths.txt` (job `visual-scope`, `just ci-visual-scope`), then `ci-report`
    with the real VS Code stage reported as skipped (`just ci-report visual`). The edit equality
    tests (job `equality`, `just ci-equality`) run in the same cases, and also, alone, when the pull
    request changes a shipped document they edit (a path of `scripts/equality-scope-paths.txt`). Out
    of both lists, `visual`, `visual-2`, `visual-3`, `visual-4`, `equality` and `report` are skipped;
    out of the visual list only, the five others are skipped and `equality` must pass; `checks`
    accepts exactly these two cases. A push to `main` and a dispatch always run the visual jobs and
    `equality`. The real VS Code window jobs, `integration`, `acceptance`,
    `stress` and `perf`, are too heavy for that path. They run on every push to `main`, so a red real-window
    scenario shows up on the merge that causes it: a red `integration` or a red `acceptance` shard
    fails `report`, then `checks`, and `stress` stays advisory except on a version change
    (rule 14). The run's own conclusion stays green with a red advisory `stress`: read the result
    of each job. A red `perf` does not fail `report` or `checks`: it blocks only the tag (rule 14).
    `report` also merges the stage of the KPI job `perf` when it ran; a red or missing `perf` never
    fails `report`.
    A new push to a pull request cancels the CI run of its older head (the workflow's `concurrency`
    block, keyed by the pull request number); a push to `main` and a dispatch each run in a group of
    their own and always finish. Known limit: re-running the run of a superseded head cancels the
    newest head's run if it is still in progress; re-run the newest head instead.
    `integration` is three legs and `stress` two, and they run side by side: `integration (1)`,
    `integration (2)` and `integration (3)` (`just ci-integration [PART]`), `stress (1)` and `stress (2)`
    (`just ci-stress [REPEAT] [SHARD]`), with fail-fast off, so a red leg does not cancel the other.
    A red leg makes its job `failure`, so a red integration part fails `report`, then `checks`, and
    the gates that read `needs.integration.result` or `needs.stress.result` keep their expressions.
    Read the result of each leg by its name.
    `acceptance` walks the StRS paths of `test/integration/acceptance/`, one shard
    (`acceptance (<group>)`, `just ci-acceptance <group>`) per e2e group that has a file there. A
    new group's first file adds the group to the job's matrix, in the order of
    `test/shared/e2eGroups.ts`.
    On a branch, they run on demand:
    `gh workflow run ci.yml --ref <branch> -f heavy=true` (the gallery and site artifact,
    `studio-site-attempt-<n>`, are built too when `integration` and `report` succeed; `-f gallery=false`
    skips them, for example in a stress loop). To loop one flaky scenario many times, use
    `-f heavy=true -f stress_repeat=60 -f stress_scenarios=alert-dropdown` (narrow the scenarios
    above about 220 scenario runs per window, rounds times scenarios; the deadline is computed, capped at 24 min). Run them before merging a change to the extension host, the webview or the
    real-window tests, and run `npm run test:integration` and `npm run test:acceptance` locally
    (one VS Code window at a time).
    Another on-demand job, `toc-loop`, is a repro tool for the edit-toggle flake of the steps that
    follow a side-bar reopen:
    `gh workflow run ci.yml --ref <branch> -f toc_loop=30 [-f toc_delay_ms=300]
    [-f toc_steps=readme-html,toc,myst-blocks] [-f toc_control=1]` (1 to 40 rounds, delay 0 to
    2000 ms, 1 to 6 steps among `readme-html`, `toc`, `myst-blocks`, default all three in the suite's
    order). `readme-html`, `toc` and `myst-blocks` are the only steps that reopen the side bar in
    their cleanup, so the next one starts with the side bar open and a `closeSidebar` after its
    preview opened is a real layout change (CR 328; the 1280 px Xvfb default screen was the earlier
    cause, CR 326). `toc_control=1` closes the side bar before each step, the control: green over 40
    rounds while the default fails confirms the lead. The launch deadline is computed from the
    rounds and the steps (2 minutes plus 12 s per step run, at most 30 minutes: 26 minutes for 40
    rounds of three steps), inside the 35-minute step of the 45-minute job; the launcher prints it.
    The job does not gate merges and is not part of `checks`; failed rounds are counted and the job
    is red if any failed.
    The `perf` job measures the performance KPIs of the preview in a real window (SwRS-MDOKFSTUDIO-REVIEW-051):
    `just ci-perf [enforce|compare]` makes three launches of the perf-547 scenario
    (`run-tests.js --perf-only --launch <k>`, each under `out/reports/perf/runs/launch-<k>/` so that
    `out/reports/e2e/` keeps the campaign of the integration job), scores the pooled samples
    with `test/shared/perfKpi.ts` and, in `enforce` (the CI mode), fails when a median is over its
    maximum or a KPI has none. It runs on every push to `main` and on a dispatch with `heavy=true`,
    needs `release-check` only (it reads no other job's output), has no matrix and no
    `continue-on-error`, and uploads `out/reports/perf/` (`kpi.json`, `kpi.md`, the run reports and
    the thread index) in `e2e-perf-attempt-<n>`. Its job has 13 minutes and its step 11 (rule 11).
14. **A release is tagged only after a green heavy run of its commit.** On a push to `main` that
    changes the package version, the `release-check` job detects the change
    (`scripts/version.py --bump-since`, the same test `tag-release` uses) and `stress` blocks
    instead of being advisory. `tag-release` needs `checks` and the four heavy jobs, and tags only when all five
    results are `success`. Otherwise it creates no tag, writes "Release not tagged" with the result
    of `checks`, `integration`, `acceptance`, `stress` and `perf` to the job summary and fails (an integration
    or acceptance failure fails `report`, then `checks`; the summary is written all the same). If `release-check` itself
    fails or the run is cancelled, nothing is tagged and no summary is written; the run is red or
    cancelled. The Pages deploy of the tag reuses the reports of that run instead of running the
    suite again. A red heavy job on that push is recovered in the same run (next section). The version
    commit itself is made only after a green heavy run of `main` HEAD, or of the top branch
    when the version PR tops a stack (see [release-process.guidelines.md](release-process.guidelines.md)); the
    heavy run of the version push stays the final gate.
15. **A job that publishes with OIDC trusted publishing runs in a top-level run of the workflow file
    the registry knows.** The release is `release.yml`, started by a dispatch from the `release`
    job of `ci.yml`, never through `workflow_call` (a called workflow's token names the caller, so
    the Open VSX trusted publisher does not match). A change to that wiring is proven by the next
    version push, not only by a manual dispatch.
16. **A change to the test levels updates How we test.** A change that adds, removes or renames a
    CI job, a test folder, an e2e group or a group of the `acceptance` matrix, or changes when a
    level runs, updates `docs/how-we-test.md` (its table, its sections and its diagram) in the same
    pull request. `test/site/howWeTest.test.ts` catches only part of this: it fails when a CI job, a
    test folder or an e2e group of the repository is not named on the page, and when the page's
    acceptance groups differ from the `acceptance` matrix. It does not see a removed job, folder or
    e2e group that the page still names, a change of when a level runs, or what the diagram draws.

## Recovering from a red heavy job on a release push

Only the push that changes the version can tag it: a later push without a version change does
not. When a flake fails `integration`, an `acceptance` shard, `stress` or `perf` on that push, re-run
the failed jobs of the same run; no new commit and no manual tag are needed.

1. Open the run: Actions, workflow **CI**, the run of the version commit on `main` (its
   `tag-release` summary says "Release not tagged").
2. Re-run jobs > **Re-run failed jobs**, then **Re-run jobs**. With the CLI:
   `gh run rerun <run-id> --failed` (the run id is in the summary and in the run URL).
3. What to expect: GitHub re-runs the failed jobs and the jobs that depend on them, including the
   ones that were skipped: the heavy job (or the failed `acceptance` shards only), then `report`
   and `checks` (after an integration, acceptance or `perf` failure: `report` needs those jobs), `tag-release`, then `release` (which dispatches Release VSIX, a separate run) and
   `pages`. The jobs that passed are not re-run and keep
   their results and outputs (`release-check` keeps `bump=true`). The re-run uses the same commit
   and the same push event, so `tag-release` tags that commit when everything is green.
4. Artifacts per attempt: every artifact name of `ci.yml` ends with `-attempt-<n>`
   (`github.run_attempt`), and a job whose artifact is consumed later reports that name in its
   `artifact` output (`visual`, `visual-2`, `visual-3`, `visual-4`, `perf`, `report`; `integration` and `acceptance` output a pattern,
   below). Consumers download that
   output, never a fixed name: after "Re-run failed jobs", a download by a fixed name returned the
   attempt-1 artifact. A job that is not re-run keeps its outputs, so `report` merges the attempt-1
   visual stage with the re-run integration stage, and Pages (`reports_artifact`, or
   `scripts/select_e2e_run.py`, which picks the newest attempt of `studio-reports`) uses the newest
   merged reports. The four visual parts are four jobs, each with its own output, and `ci-report`
   merges their manifests first (`test/visual/merge_parts.py`). The three integration parts upload
   `e2e-integration-<part>-attempt-<n>` and the job outputs the pattern `e2e-integration-*-attempt-*`:
   "Re-run failed jobs" re-runs the failed part only, `report` downloads each artifact into its own
   folder, and `scripts/merge-integration-parts.mjs` (a step of `just ci-report`, before the review
   step) keeps the newest attempt of each part, even when that attempt holds no report, and merges
   the three manifests into one run. The `acceptance` shards upload
   `e2e-acceptance-<group>-attempt-<n>` and the job outputs the pattern that covers them: `report`
   downloads each artifact into its own folder, and `scripts/select-acceptance-attempts.mjs` (a step
   of `just ci-report`) keeps the newest attempt of each group, never an older one when the newest
   holds no report. `report` downloads the perf artifact into `out/ci-artifacts/perf/` and
   `just ci-report` copies only its `perf/` folder into the merged reports, so the perf job's hang
   dumps do not overwrite the integration stage's. Pages (`reports_from_caller`, or
   `scripts/select_e2e_run.py`) reuses the reports of a run only when its `perf` job succeeded too.
   All stages carry the run id pinned by the workflow (`STUDIO_E2E_RUN_ID`), so
   `report` accepts them however far apart they started; the two-hour limit applies only to local
   campaigns. Keep each upload and its download consistent (test/build/test_workflows.py).
5. Once the tag exists, re-run only the failed jobs (`release`, `pages`). Never re-run all jobs
   then: `tag-release` would find the tag, output none, and skip `release` and `pages`. A failed
   publication is re-run in the Release VSIX run; in the CI run, re-run only `release` (if the
   dispatch itself failed) or `pages`.

Fix and release a new version instead when the failure is a real bug, or when the same job fails
again after a re-run: open a fix, merge it, then bump the version (`just version`) and push.
