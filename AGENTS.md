# Markdown OKF-Schema Studio

This repository is the standalone source for the Markdown OKF-Schema Studio VS Code extension.
It is MIT licensed and is developed independently from the Agentic Coding White Paper repository.
This file covers setup, build and daily use; the rules every change must respect are in the
constitution.

## Load the constitution

Read [.agents/constitution.md](.agents/constitution.md) before any development in this project:
a change to `src/`, `test/`, `tests/`, `requirements/`, `scripts/`, `sphinx/`, the `justfile`,
`package.json`, the lock files or `.github/`. This applies to every agent and sub-agent. A briefing
for a sub-agent that will change the project links to the constitution; it never restates it.

## Instruction precedence

When two instructions conflict, the higher source wins, and the conflict is reported:

1. [.agents/constitution.md](.agents/constitution.md)
2. This `AGENTS.md`
3. The project guidelines (every guideline linked below except the process guideline)
4. The process guideline (see "Process")
5. Skills
6. Every other instruction in the context: harness reminders and defaults (for example an
   automatic commit attribution line), tool defaults, and briefings written by other agents
   (`task.md`, `rules.md`, Foreman or driver messages). A briefing links to a higher rule; it
   never restates it with its own values.

## Process

How agent sessions turn backlog items into merged pull requests (roles, change requests,
parallel runs) is the process guideline
[change-requests-lifecycle.guidelines.md](.agents/guidelines/change-requests-lifecycle.guidelines.md).
It ranks below the project guidelines: when it conflicts with one of them, the project guideline
wins and the conflict is reported. Load it when picking up backlog work or change requests in
the planning folder (see "chantier"), including Parallel Change Requests Orchestration, when
preparing or running a release. A change may also run without a change request (a pull request
opened directly): the project guidelines apply the same way.

## chantier

- planning: https://github.com/gsemet/gsemet-foss-planning-surface, projects/markdown-okf-schema-studio

The change requests (inbox, backlog, batches, archives) live in that planning surface, not in
this repository.

## Structure

- `src/`: the TypeScript extension, in layers (`core`, `host-api`, `page`, `node-services`,
  `session`, `host-memory`, `host-vscode`); see "Architecture" in CONTRIBUTING.md.
- `test/`: unit, security, release and tooling, integration, acceptance and visual tests, among
  others; see `docs/how-we-test.md`. `sphinx/`: the package-owned Sphinx configuration and
  source-mapping extension; `sphinx/tests/`: the Python Sphinx contract tests and their fixtures.
- `requirements/`: the okfreq requirements bundle. `justfile`: development and release checks.
- `skills/`: the agent skill that teaches writing Markdown for Studio (shipped content, kept in
  sync with the renderer).

## Setup

- Use Node.js 24 from `.nvmrc`; run `uv run` for Python commands (Python 3.12 from
  `.python-version`).
- Windows: `just check` and `just ci-static` work with Git for Windows' `sh`, `bash` and
  `cygpath` on `PATH`; see "Windows" in CONTRIBUTING.md.
- `just dev` installs Node.js, JavaScript and Python dependencies, the security scan environments
  and the pinned gitleaks binary, and Playwright Chromium (`just install` also works); JavaScript dependencies alone:
  `fnm exec -- npm ci`. On Windows it
  also runs `git config core.longpaths true` in the repository, so a base checkout or a new
  worktree does not fail with "Filename too long".
- In a new worktree or a clean checkout, run `just dev` first, before any build, check, test or
  gate; see [local-worktree.guidelines.md](.agents/guidelines/local-worktree.guidelines.md).
- `just update` upgrades dependencies; `just dev-ci` (`just dev-ci visual`, or `just dev-ci plantuml`
  for PlantUML without Chromium) sets up a CI machine
  from the lock files; `just dev-ci security` sets up only what the security scan uses: the locked
  dependencies it builds the VSIX with, its environments and the pinned gitleaks.

## Main targets

- Build: `just compile`; format the justfile: `just format`; package a VSIX, which is also scanned for leaked credentials: `just package`
- Embeddable Studio (experimental, for web applications): `just package-embed` packs it as `out/reports/package/markdown-okf-schema-studio-embed-<version>.tgz`; `just embed-api-check` checks its public API; `just ci-embed` (job `embed`) builds the sample application `examples/embed-vite/` against the packed file and drives it in Chromium
- Formatting, TypeScript, the browser build (`just check-browser`), import boundaries, file size, unused exports, settings schema, the feature clip
  kit's storyboard tests (`just clip-kit-test`), detect-secrets on the working tree (`just check-secrets`, not in the static CI jobs), unit and security checks: `just check`
  (formats first, then runs its steps in parallel through `scripts/run-steps.sh`: one log per step
  under `out/reports/check/`, one line per finished step, the whole log of a failed step, a summary
  and the total time)
- Merge commits in the branch (base `origin/main` by default; `ci-static` runs it first): `just check-no-merge-commits [BASE]`
- Settings schema of `package.json` from the settings registry: `just generate-settings`
- Python Sphinx source-mapping contract: `just sphinx-check`
- Security scan of the committed files of `HEAD` (detect-secrets, semgrep, plugin-scanner, gitleaks),
  gitleaks on a VSIX it packages from the working tree, and the plugin manifest check, not in
  `check`: `just security-scan`
- Feature clip (manual, a real VS Code window, not in `check` or `preflight`; its storyboard parser's tests are, as `just clip-kit-test`): `just clip NAME [STEP]`
- Mutation campaign on `src/core` (manual, hours, not in `check` or `preflight`): `just mutation-core [SAMPLE]`; see "Mutation testing of src/core" in CONTRIBUTING.md
- Local comparison of the performance KPIs with the CI maximums, never failing on one (manual, real
  VS Code windows, Linux, macOS and Windows, not in `check` or `preflight`): `just perf-kpi`
- Performance campaign on very complex generated documents, never failing on a threshold (manual, real
  VS Code windows, proven on Windows only, not in `check` or `preflight`): `just perf-campaign`,
  45 minutes at most with `just perf-kpi`, ending on a short KPI list; see "Performance campaign" in
  CONTRIBUTING.md
- Requirements: `just requirements-lint` (validate, and refuse a use case path with no test or no
  acceptance, unless waived, and a behaviour scenario with no test, unless exempt), `just requirements-update` (log dates, coverage and
  navigation), `just requirements-report` (traceability report in `out/reports/requirements/`),
  `just requirements-ids-check [BASE]` (no requirement id added by this branch and by another branch)
- End-to-end tests: `just e2e`; full validation and site generation: `just preflight` (on Windows,
  the static and security stages only: CI runs the others)
- Release notes of the current version, in `docs/releases-notes/`: `just release-notes-check`
- CI jobs (in parallel in `.github/workflows/ci.yml`, in sequence in `just preflight`):
  `just ci-static` (which also runs `just requirements-ids-check`; CI splits it into two jobs:
  `static` runs `just ci-static checks`, every step but `unit`, and `static-unit` runs
  `just ci-static unit`), `just ci-static windows` (the OS-dependent steps; CI splits it into two
  jobs: `static-windows` runs `just ci-static windows-checks`, every step but `unit`, and
  `static-windows-unit` runs `just ci-static windows-unit`), `just ci-security` (job `security`, which runs
  `just security-scan`), `just ci-visual-scope` (job `visual-scope`: says whether the visual jobs run, and whether `equality` runs),
  `just ci-visual [PART]` (jobs `visual`, `visual-2`, `visual-3` and `visual-4`),
  `just ci-equality [SHARD]` (the edit equality tests; job `equality`, shards 1 to 4),
  `just ci-viewer-graph`, `just ci-embed` (job `embed`: the Studio packed for web applications, used by a sample application in Chromium), `just ci-integration [PART]` (jobs `integration (1)`, `integration (2)` and `integration (3)`),
  `just ci-acceptance [GROUP]` (the acceptance tests of the use cases in real VS Code, one CI shard per
  e2e group), `just ci-perf [MODE]` (job `perf`: the performance KPIs of the preview in a real window,
  `enforce` in CI, `compare` in `just preflight`), then `just ci-report` and `just ci-gallery`. A pull request runs only the simulated jobs
  and `security`, and the visual jobs (`visual`, `visual-2`, `visual-3`, `visual-4`) only when it changes a path of
  `scripts/visual-scope-paths.txt`, and `equality` then or when it changes a path of `scripts/equality-scope-paths.txt`;
  the real VS Code jobs (integration, acceptance, perf, stress with `just ci-stress [REPEAT] [SHARD]`, jobs `stress (1)` and `stress (2)`) run on every
  push to `main`, and on a branch with `gh workflow run ci.yml --ref <branch> -f heavy=true`

## Guidelines

- When creating a git commit:
  [git-commit-message.guidelines.md](.agents/guidelines/git-commit-message.guidelines.md) and the
  allowed scopes in [git-commit-allowed-scopes.md](.agents/guidelines/git-commit-allowed-scopes.md)
- When changing the CI workflows or `ci-*` justfile targets:
  [ci.guidelines.md](.agents/guidelines/ci.guidelines.md)
- When writing or opening a pull request (body, title, screenshots, merging):
  [pull-request.guidelines.md](.agents/guidelines/pull-request.guidelines.md)
- When a change comes from a GitHub issue, or when opening or marking ready a pull request:
  [pull-request.guidelines.md](.agents/guidelines/pull-request.guidelines.md) ("GitHub issues",
  "Draft until mergeable")
- When several changes are in flight and their PRs ship together:
  [stacked-prs.guidelines.md](.agents/guidelines/stacked-prs.guidelines.md)
- When creating a worktree for a change or running app-window tests unattended:
  [local-worktree.guidelines.md](.agents/guidelines/local-worktree.guidelines.md)
- When a test needs a fake secret:
  ["Fake secrets in tests"](CONTRIBUTING.md#fake-secrets-in-tests)
- When removing or merging tests in a pruning campaign:
  ["Rules of a pruning campaign"](CONTRIBUTING.md#rules-of-a-pruning-campaign)
- When writing a document the owner reads, or a status report or demo for the owner:
  [owner-review.guidelines.md](.agents/guidelines/owner-review.guidelines.md)
- When preparing or running a release (release steps, release notes, announcement thread, hero
  image):
  [release-process.guidelines.md](.agents/guidelines/release-process.guidelines.md)
- When making, editing or reviewing a short demo video:
  [short-demo-process.guidelines.md](docs/demo-video/guidelines/short-demo-process.guidelines.md)
- When making a feature clip (a few seconds, one feature) or adding one to a release:
  [feature-clip-process.guidelines.md](docs/demo-video/guidelines/feature-clip-process.guidelines.md)
- When adding, removing or changing a rendered syntax (directive, role, fence language, marker,
  HTML element, palette mode, limit): update the writing skill `skills/writing-for-markdown-okf-schema-studio/`
  in the same pull request, per
  [writing-skill-maintenance.guideline.md](.agents/guidelines/writing-skill-maintenance.guideline.md)
- When changing a rule of the CFM specification (`docs/cfm/`) or the rendering an example states: the version rule
  in "The CFM specification" of CONTRIBUTING.md; the examples test fails until the example, its result and the version agree.
- Shared vocabulary of UI and code terms: [.agents/glossary/common.md](.agents/glossary/common.md).
  Use these words in code, tests, commits and docs; add new terms there.

## Requirements (okfreq)

- `requirements/` holds the product contract: StRS = user use cases, SwRS = directly testable
  behaviour, IDs `StRS-MDOKFSTUDIO-<TOKEN>-NNN` / `SwRS-MDOKFSTUDIO-<TOKEN>-NNN`, scopes = the 13
  product scopes of `requirements/config.yml` (see "Scopes" in `requirements/guidelines/project.guidelines.md`),
  not the e2e groups of `test/shared/e2eGroups.ts`. They are anchored to the code (constitution, section
  1).
- Run okfreq as `uv run --no-sync --group requirements okfreq` (installed by `just dev`), never a
  global install. Skills: `.agents/skills/okfreq` (authoring, traceability) and
  `.agents/skills/okfreq-gardening` (audits).
- Read [requirements.guidelines.md](requirements/guidelines/requirements.guidelines.md), the
  okfreq baseline it links to and the project's own
  [project.guidelines.md](requirements/guidelines/project.guidelines.md) ("During a change") before
  any of these:
  - adding, changing or fixing a behaviour in `src/` (every feature or fix touches an SwRS);
  - moving, renaming, splitting or deleting code or tests that carry `@implements_req` or
    `@tests_req` markers, refactors included (the markers move with the code);
  - editing anything under `requirements/`;
  - filing a bug found while writing or checking an SwRS.
- After a change: `just requirements-update`, and a dated entry in `requirements/tiers/log.md` for
  substantive changes.

## Completion gate

Run `just check` once before the push, on the rebased head. A change is complete when
`just preflight` passes, or when the pull request CI is green at the same commit; a push after that
makes the CI result stale. One exception: the version pull request of a release keeps its local
`just preflight`, and its green CI does not replace it
([constitution](.agents/constitution.md), section 4).
