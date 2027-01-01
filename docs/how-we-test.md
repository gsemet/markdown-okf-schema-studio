# How we test

Every behaviour of Markdown OKF-Schema Studio is written as a requirement. A test proves a
requirement by naming it with a marker, a comment such as `@tests_req <SwRS-ID>#S<n>`.

okfreq, the requirements tool of the project, counts the markers. The CI jobs prove that the tests
pass. This page follows one use case from its paths to the tests that prove them, then says which
paths and scenarios a check requires a test for, and what a count does not prove.

## Two levels of requirements

- A **StRS** (stakeholder requirement) is a use case. The paths of its `### Main paths` section are
  declared in its `scenarios:` frontmatter as `S1`, `S2` and so on, and headed
  `#### Path S<n>: <title>`.
- A **SwRS** (software requirement) is one behaviour, derived from a StRS (`derives_from`). Its
  transition scenarios are declared the same way and headed
  `### Scenario S<n> (<kind>): <title>`.
- Code that implements a SwRS carries `@implements_req <SwRS-ID>`, with no fragment.

One example, from the `trust-security` area:

- The use case
  [StRS-MDOKFSTUDIO-TRUST-001](../requirements/tiers/strs/trust/StRS-MDOKFSTUDIO-TRUST-001.md),
  "A document opens editable whatever the trust, with narrow reads outside a trusted folder", has
  path `S1`, "Edit in an untrusted workspace". The file
  `test/integration/acceptance/trust-security.restricted.acceptance.ts` walks it in a Restricted
  Mode window and carries `@accepts_req StRS-MDOKFSTUDIO-TRUST-001#S1`.
- The behaviour
  [SwRS-MDOKFSTUDIO-TRUST-003](../requirements/tiers/swrs/trust/SwRS-MDOKFSTUDIO-TRUST-003.md),
  "The host handles the page messages of every preview, whatever the trust", derives from that use
  case. Its scenario `S1`, "Every write request type is handled", is tested for example in
  `test/session/blockReq.requirements.test.ts`, with
  `@tests_req SwRS-MDOKFSTUDIO-TRUST-003#S1`.

## The levels at a glance

![Test levels by lane: simulated levels on every pull request, real VS Code levels on a push to main and a heavy dispatch, and manual mutation, with the marker arrows from the levels to the StRS and SwRS requirements](../images/how-we-test/test-levels.svg)

- **Every pull request** runs the simulated levels, which open no VS Code window: unit, contract,
  security, release and tooling tests. It also runs the security scan. The simulated VS Code host
  runs on a pull request that changes a path the visual stage reads (the job `visual-scope`, with the
  list `scripts/visual-scope-paths.txt`, decides); a pull request that changes none skips it, and
  `checks` accepts that. The edit equality tests, part of this level, also run when a pull request
  changes a shipped document they edit. A newer push to the pull request cancels the run of its older head.
- **Every push to `main` and every heavy dispatch** also run the levels in a real VS Code window:
  integration, acceptance, stress and the performance KPIs.
- **Manual**: mutation testing runs only when someone starts it.

## Which test proves which requirement

| Test level | Command | CI job, when | Proves | Marker |
| --- | --- | --- | --- | --- |
| Unit | `just unit` | `static-unit`, `static-windows-unit`; every pull request | SwRS scenario | `@tests_req <SwRS-ID>#S<n>` |
| Contract | `just sphinx-check` | `static`, `static-windows`; every pull request | SwRS scenario (no contract test carries a marker today) | `@tests_req <SwRS-ID>#S<n>` |
| Security | `just security`, `just audit`, `just ci-security` | `static`, `static-windows`, `security`; every pull request | SwRS scenario; may accept a TRUST-006 path; tests TRUST-006 and TRUST-005 paths | `@tests_req <SwRS-ID>#S<n>`, `@tests_req <StRS-ID>#S<n>`; `@accepts_req <StRS-ID>#S<n>` allowed for TRUST-006 |
| Release and tooling | `just release-tests` | `static`, `static-windows`; every pull request | SwRS scenario; tests and accepts the DELIV-002 path | `@tests_req <SwRS-ID>#S<n>`, `@tests_req <StRS-ID>#S<n>`; `@accepts_req <StRS-ID>#S<n>` allowed for DELIV-002 |
| Simulated VS Code host | `just ci-visual`, `just ci-equality [SHARD]`, `just ci-viewer-graph` | `visual-scope`, `visual`, `visual-2`, `visual-3`, `visual-4`, `equality`, `viewer-graph`; pull request in the visual scope (`viewer-graph`: every pull request; `equality`: also a change to a shipped document it edits), push to `main`, dispatch | SwRS scenario; StRS path **tested**; `viewer-graph` also accepts the DELIV-003 and DELIV-004 paths | `@tests_req <SwRS-ID>#S<n>`, `@tests_req <StRS-ID>#S<n>`; `@accepts_req <StRS-ID>#S<n>` allowed for DELIV-003 and DELIV-004 |
| Embedded in a web page | `just ci-embed` | `embed`; every pull request, push to `main`, dispatch | the packed Studio sample and the built Copilot canvas plugin in Chromium: EMBED-001 paths **accepted** (they are **tested** on the test page of `test/host-web`, job `visual`), DELIV-005..007 paths, their SwRS | `@accepts_req <StRS-ID>#S<n>` (EMBED-001 and DELIV-005..007); `@tests_req <StRS-ID>#S<n>` (DELIV-005..007); `@tests_req <SwRS-ID>#S<n>` |
| Real VS Code integration | `just ci-integration [PART]` | `integration` (three parts, `integration (1)`, `integration (2)` and `integration (3)`); push to `main`, heavy dispatch | SwRS scenario; StRS path **accepted** (suites that walk one) | `@tests_req <SwRS-ID>#S<n>`, `@accepts_req <StRS-ID>#S<n>` |
| Acceptance | `just ci-acceptance [GROUP]` | `acceptance` (one shard per group with a file); push to `main`, heavy dispatch | StRS path **accepted** | `@accepts_req <StRS-ID>#S<n>` |
| Stress | `just ci-stress [REPEAT] [SHARD]` | `stress` (two shards, `stress (1)` and `stress (2)`); push to `main`, heavy dispatch; the reverse-migration launch is repeated on demand only (`stress (1)`) | that a passing test passes every time | none |
| Performance KPIs | `just ci-perf [MODE]` | `perf` (one job, three window launches); push to `main`, heavy dispatch | SwRS scenario (a maximum median time on the CI runner) | `@tests_req <SwRS-ID>#S<n>` |
| Performance campaign | `just perf-campaign` | none, manual | nothing: measures on very complex documents, to compare before and after a change | none |
| Mutation | `just mutation-core [SAMPLE]` | none; manual | strength of the SwRS tests (score per SwRS) | none |

The jobs of every pull request, and `visual`, `visual-2`, `visual-3`, `visual-4` and `equality`, also run on a push to `main` and on a manual dispatch.

The rules of the markers, which `just check-markers` holds:

- A SwRS scenario is **tested** by `@tests_req <SwRS-ID>#S<n>`, on any bench.
- A StRS path is **tested** by `@tests_req <StRS-ID>#S<n>` on a simulated walk of the path, outside
  `test/integration/`.
- A StRS path is **accepted** by `@accepts_req <StRS-ID>#S<n>` on a walk in a real VS Code window,
  under `test/integration/`.
- Some use cases have a product that is not the editor: StRS-MDOKFSTUDIO-DELIV-002 (the release),
  StRS-MDOKFSTUDIO-DELIV-003 (the site), StRS-MDOKFSTUDIO-DELIV-004 (the CFM specification pages) and StRS-MDOKFSTUDIO-TRUST-006 (the built VSIX). They may be
  accepted on the test closest to their product, under `test/build`, `test/security`, `test/site` or
  `test/core`. StRS-MDOKFSTUDIO-EMBED-001 (the Studio embedded in a web application) is tested on the
  test page of `test/host-web`, and accepted in Chromium, over `http://127.0.0.1`, there and again on
  the packed package in the sample application, under `test/embed`: its product is the browser host,
  not the editor.
  StRS-MDOKFSTUDIO-DELIV-005, StRS-MDOKFSTUDIO-DELIV-006 and StRS-MDOKFSTUDIO-DELIV-007 (the Copilot canvas)
  are walked on the built plugin in `test/embed/copilotCanvasWalks.test.ts`, with an additional
  SDK/app walkthrough for plugin integration.
- Where the test runs on the product itself, it carries both markers: the paths of
  StRS-MDOKFSTUDIO-DELIV-002 to StRS-MDOKFSTUDIO-DELIV-007, and those of StRS-MDOKFSTUDIO-EMBED-001 on
  the test page. Substitutes stand for what a test cannot
  run, on the paths named here only: the test supplies the results of the GitHub jobs, and a bare repository on
  disk the remote, for DELIV-002; copying the plugin's files stands for the install, and a stand-in
  replaces Copilot's SDK, for DELIV-001 and DELIV-005 to 007.
- Where the product is the built VSIX, one test may also carry both markers: path `S1` of TRUST-006, walked
  in `test/security`. Path `S2` of TRUST-005 is one exception to the rule of the walks: its
  `@tests_req` sits on a test of `test/security` that reads the built VSIX.
- `@accepts_req` never targets a SwRS. No new `@tests_req <StRS-ID>` goes under
  `test/integration/`.
- A test or acceptance marker on a requirement that declares `scenarios:` has a `#S<n>` fragment
  that names a declared id. On a requirement with no `scenarios:`, it has none.

## The test levels

### Unit tests

Node tests of the TypeScript code and of the repository's own tooling, in `test/build`, `test/core`,
`test/host` (a fake VS Code host harness, with `*.requirements.test.ts` files), `test/host-memory`,
`test/host-vscode`, `test/host-web` (the web host over fakes: a fake frame plays the page), `test/node-services`, `test/page`, `test/session` and `test/site`.

- Command: `just compile`, then `just unit`. `just check` runs both.
- Web host tests: the unit tests that open the embedded Studio in Chromium load `out/embed/host/`, and are skipped
  without it. To run them locally, build the web host once (`npm run bundle`, then `npm run bundle:web-host`); from
  then on `just unit`, and so `just check`, rebuilds both before the tests, so that they test the current sources.
  `npm run test:unit` alone builds nothing.
- CI job: `static-unit` (Linux, `just ci-static unit`) and `static-windows-unit` (Windows,
  `just ci-static windows-unit`), on every pull request. They run `unit` and what it needs, and
  nothing else: the other steps of `just check` run in `static` and `static-windows`.
- Marker: `@tests_req <SwRS-ID>#S<n>`.

A unit test that needs Chromium is skipped where none can start, as in these CI jobs.

### Contract tests

The Python Sphinx source-mapping contract, with its tests and fixtures in `sphinx/tests`.

- Command: `just sphinx-check`.
- CI job: `static` and `static-windows`, through `just ci-static checks` and
  `just ci-static windows-checks`, on every pull request.
  `just check` does not run it.
- Marker: `@tests_req <SwRS-ID>#S<n>`. The Sphinx contract carries none today.

### Security tests

The tests of `test/security`, the online npm audit of the production dependencies and of what ships,
and the security scan of the committed files. The folder `test/release` holds a lockfile audit
script, `audit-lockfile.mjs`, that no `just` target, `package.json` script or workflow calls.

`just audit` audits the production dependencies, then every npm package whose code is in the VSIX,
the embed package or the Copilot canvas plugin, development dependencies included: it builds the
three and judges their lists against `npm audit` of the whole project (CONTRIBUTING.md, "The audit of
what ships").

- Command: `just security`, after `just compile`; `just audit`; `just ci-security`.
- CI job: `static` and `static-windows`, through `just ci-static checks` and
  `just ci-static windows-checks`, for the tests; the audit in `static` only; `security` (Linux),
  through `just ci-security`, for the scan; all on every pull request.
  `just check` runs `just security` and detect-secrets on the working tree (`just check-secrets`, not in
  the static CI jobs: the `security` job runs it), but neither `just audit` nor the full scan, which
  stays `just security-scan`.
- Marker: `@tests_req <SwRS-ID>#S<n>`; a TRUST-006 path may take `@accepts_req <StRS-ID>#S<n>`. The
  scan itself carries no marker; the tests of its gitleaks step do.
- Use case paths: `test/security/installAndPackage.test.ts` installs the locked dependencies on a copy
  of the files git tracks and packages the VSIX from them, which tests and accepts
  StRS-MDOKFSTUDIO-TRUST-006 path `S1`; its next test reads that VSIX and tests path `S2` of
  StRS-MDOKFSTUDIO-TRUST-005.

The scan, `just security-scan`, reads the tracked files of the checked-out commit with
detect-secrets, semgrep, plugin-scanner and gitleaks, packages a VSIX from the working tree and runs
gitleaks on its unpacked files, runs `test/build/test_gitleaks_binary.py` (the installed gitleaks on
keys built at run time; only the scan runs it, because only its setup installs gitleaks) and the
plugin manifest test of `test/build`, and writes its reports to `out/reports/security/`. It fails on
a blocking finding that is not allowed, on a gitleaks allowance that no finding uses, and when a
tool, the packaging or one of those tests fails. `just preflight` runs it too.

### Release and tooling tests

The Python tests of `test/build`: the release, the CI workflows, the run selection, the plugin
manifests, the summary of the security scan, the gitleaks pin and its install, the visual checks (their four parts and the table bar
layout), the unpacking of the built VSIX and other repository checks (guideline isolation, main
paths, merge commits, changelog).

- Command: `just release-tests`. It runs pytest with pytest-xdist (`-n auto`), so the test files run
  at the same time, and it refuses with a message when pytest-xdist is missing (`just dev` installs
  it). `just check` runs it.
- CI job: `static` and `static-windows`, through `just ci-static checks` and
  `just ci-static windows-checks`, on every pull request.
- Marker: `@tests_req <SwRS-ID>#S<n>`; a DELIV-002 path may take `@accepts_req <StRS-ID>#S<n>`.

### Simulated VS Code host

No VS Code window opens. `test/visual` drives the preview page with Playwright Chromium against a
mock host, and its screenshots feed the gallery. Some tests of `test/page` measure the real page in
Chromium: the table and code block breakout widths (`test/page/tableBreakout.test.ts` and
`test/page/codeBlockBreakout.test.ts`), the right margin of a code block
(`test/page/codeBlockRightMargin.test.ts`), the aligned-float layout, the style cost of one comment and
the selected text of a scroll. The `*.browser.test.ts` files of `test/site` (the gallery links, the video gallery and
`test/site/siteLayout.browser.test.ts`, which measures the tables and the Tested by lists of the
built pages, and the home figures, the use case map, Play, History and the search of the
requirements pages written from the okfreq chunks) also run in Chromium. The `viewer-graph` job also runs
`test/site/requirementsSite/chunks.test.ts` (the real chunks) and `okfreqChunks.test.ts` (okfreq on scratch
requirements bundles, in Python Playwright's Chromium).

The edit equality tests, in `test/page` and `test/host-web`, also run in Chromium, with their own
command and CI job: they check that an edit of a document leaves the preview equal to a fresh render
of it.

The walks of the embed use case (StRS-MDOKFSTUDIO-EMBED-001) are in
`test/host-web/studioInChromium.test.ts`. A page of the test calls `createStudio` of the web host
built at the head, over files in memory. The reader acts in the frame of the Studio by real clicks
and keys, and the test plays the application through the public API. They run in Chromium with the
page tests of `just ci-visual` (job `visual`, `test:breakout`), not in `test:walks`.

The walks of the use case paths are in `test/walks`, one file per scope (`test/walks/trust.test.ts`),
or two for a long one (`test/walks/editing.test.ts` and `test/walks/editing-palette.test.ts`).
Their bench, `test/walks/bench.ts`, shows in Chromium a page driven by the real preview session,
render, sanitizer, page builder, policy and built page, over files in memory, with the capabilities of
VS Code. A walk acts only as the user does: it opens a document, clicks, presses a key or types. A
document a walk shares with a walk in real VS Code is in `test/integration/fixtures/acceptance/`. The
walk of the delivery scope shows every complete example of the writing skill instead.
The walks of the workspace scope need editor groups, tabs, text editors and a window reload: they run
on a window in memory, `test/walks/vscodeWindow.ts`, around the real activation of the extension, with
the built page in Chromium. Its rules are in the "Benches" section of the requirements guidelines. Path
`S1` of StRS-MDOKFSTUDIO-WORK-007, the settings, has no such walk: a test of `test/security` reads the
manifest of the built VSIX.
The walk of PlantUML with the JAR, in the diagrams scope, runs a real `plantuml.jar` with a real
Java: the one `STUDIO_PLANTUML_JAR` names, else the one of Ubuntu's `plantuml` package. No walk
downloads one; where there is none, that walk is skipped and says why.
Path `S1` of StRS-MDOKFSTUDIO-REVIEW-008, where a coding agent answers a
comment, is walked at the unit level instead: `test/core/comments/reviewSkillReply.test.ts` plays the
agent with the commands of the review skill on a real file.
`npm run test:walks` runs them after the bundle build, in `just ci-visual 3`, where Chromium
is required; a report goes to `out/reports/walks/`.

- Command: `just ci-visual` (visual scenarios and those page tests); `just ci-viewer-graph` (requirements
  pages, the real chunks, the okfreq chunks step, gallery link, video gallery and CFM specification page tests; the last one shows every example of the specification in the Studio and needs the web host bundles). The visual scenarios come in four parts:
  `just ci-visual 1` runs the first part and those page tests, except the ones of the `.puml`
  diagrams (`test/page/plantUmlFileInChromium.test.ts`, `test:breakout-2`), which are long and run
  in `just ci-visual 2`, and the ones of the PlantUML element pick, ties and diagrams drawn by the
  host (`test/page/plantUmlPickInChromium.test.ts`, `plantUmlTiesInChromium` and
  `plantUmlDrawnByHostInChromium`, `test:breakout-4`), which run in `just ci-visual 4`;
  `just ci-visual 2`, `3` and `4` run the others. With no part, `just ci-visual` runs all four and merges their reports. The edit equality
  tests run with `just ci-equality [SHARD]`, shard 1 to 4; with no shard, on every document.
- CI job: `visual` (part 1), `visual-2`, `visual-3`, `visual-4` (parts 2 to 4) and `viewer-graph`.
  `viewer-graph` runs on every pull request. The four visual jobs and `equality` run on every push to
  `main` and every dispatch. On a pull request the four visual jobs run only when it changes a path of
  `scripts/visual-scope-paths.txt`, the paths the visual stage reads (`just ci-visual-scope`, job
  `visual-scope`), and `equality` then or when it changes a path of `scripts/equality-scope-paths.txt`,
  the shipped documents it edits; the other jobs are skipped and `checks` accepts it. To prove such a
  change in the visual jobs, dispatch `gh workflow run ci.yml --ref <branch>`. `equality` runs the edit
  equality tests in four shards side by side.
- Marker: `@tests_req <SwRS-ID>#S<n>`; a simulated walk of a StRS path carries
  `@tests_req <StRS-ID>#S<n>`.

### Embedded in a web page

No VS Code window opens. `just ci-embed` packs the Studio for web applications
(`markdown-okf-schema-studio-embed`), builds the sample application `examples/embed-vite/` (React,
built by Vite) against that packed file, serves it on two origins, with the desktop application's
content security policy and no CORS header, and drives it in Chromium. The scenarios of `test/embed`
cover loading and the chunks requested, rendering, editing, the modes, links, preferences, dispose and
the Vite development server. The reports (sizes, one screenshot per step, console and network logs)
go under `out/reports/embed/`.

The same job packages the [Copilot canvas](copilot-canvas.md) plugin. The walks of
`test/embed/copilotCanvasWalks.test.ts` copy it to a folder of its own, load its `extension.mjs` with a
stand-in for Copilot's SDK and drive its page in Chromium: opening a document and the refusals of an
open, a block edit saved on disk with external Markdown and diagram refresh, draft retention after a
competing save, and a selection comment with its same-thread attributed reply. They test and accept the
paths of StRS-MDOKFSTUDIO-DELIV-005, StRS-MDOKFSTUDIO-DELIV-006 and StRS-MDOKFSTUDIO-DELIV-007;
a capture is written to `out/reports/canvas/studio.png`. `test/embed/copilotCanvas.test.ts` keeps the
SwRS tests of the canvas, in Chromium and WebKit. These browser benches do not prove Copilot App UI
rendering or native platform parity: runtime plugin discovery, open, action routing and cleanup need an
SDK/app walkthrough too.

- Command: `just ci-embed` (builds the package and the sample first).
- CI job: `embed`, on every pull request, every push to `main` and every dispatch; it is one of the
  jobs `checks` requires.
- Marker: `@accepts_req StRS-MDOKFSTUDIO-EMBED-001#S1` to `#S4` on scenarios 4, 5, 7 and 11 (the
  packed walks), and `@tests_req` of the SwRS of the page, the host and the package at the scenario
  that checks each of them end to end. The same four paths are walked on the test page of
  `test/host-web`, which carries their `@tests_req` and `@accepts_req` (see "Simulated VS Code
  host"). In both sets the reader acts by real clicks and keys, and the application acts through the
  public API or the sample's own controls.

### Real VS Code integration

The suites of `test/integration` run in real VS Code windows (trusted, Restricted Mode, standalone
file and others), with real keys and pointer input through `test/integration/realInput`.

- Command: `just ci-integration [PART]`; with no part, it runs every launch on one machine.
- CI job: `integration`, on every push to `main` and every heavy dispatch
  (`gh workflow run ci.yml --ref <branch> -f heavy=true`), never on a pull request. It runs in three
  parts side by side, `integration (1)`, `integration (2)` and `integration (3)` (`just ci-integration 1`,
  `2` and `3`): part 1 runs the first trusted launch, part 2 the second trusted launch, and part 3
  the scroll-sync, Restricted Mode, standalone file, reverse-migration and reload suites. A red part
  fails the job, and `report` merges the three parts into one run.
- Marker: `@tests_req <SwRS-ID>#S<n>`; a suite that walks a StRS path from end to end carries
  `@accepts_req <StRS-ID>#S<n>`.

### Acceptance

The acceptance files are `test/integration/acceptance/<group>[.<kind>].acceptance.ts`, with one
real VS Code launch per file. Each file declares its window: trusted, in Restricted Mode, or with the
built VSIX installed. An acceptance test walks one path of a use case in such a window and carries the
marker of that path. A human step is a simulated input: the test checks the gate, never a judgment.

In the installed VSIX window, the runner installs the VSIX with `--install-extension` into a fresh
extensions folder, then starts VS Code with an empty development extension
(`test/integration/fixtures/empty-development-extension/`), so the Studio that runs is the installed
one. `trust-security` accepts the paths of StRS-MDOKFSTUDIO-TRUST-001 to 004 in its trusted and
Restricted Mode windows, and those of TRUST-005 and TRUST-007 in the installed VSIX window: the texts
and the entry of the Extensions view under the product name and icon, and no connection of the Studio
while a document is shown. `lifecycle-sync` accepts, in a trusted window, the paths of the workspace
use cases that no integration suite walks, the settings editor of WORK-007 included.
`rendering-core` accepts, in a trusted window, path `S1` of StRS-MDOKFSTUDIO-DELIV-001 (every complete
example of the installed writing skill is shown with no failure and no problem) and the paths of
StRS-MDOKFSTUDIO-PREVIEW-001 and 003. `layout-width` accepts the paths of PREVIEW-004 to 006,
`theme-zoom` path `S2` of PREVIEW-007 and the paths of PREVIEW-008 and 009, and `toolbar-navigation`
the paths of PREVIEW-010 to 018. In the acceptance of PREVIEW-007 `S2`, the reduced-motion preference
is set by Playwright's emulation before the walk.
`code-blocks` accepts, in a trusted window, the paths of StRS-MDOKFSTUDIO-GFM-001: highlighted code
and a diff, as the reader sees them. `gfm` accepts, in a trusted window, the paths of
StRS-MDOKFSTUDIO-GFM-003: a pasted address with struck text, a footnote and a table, then an alert
and a raw HTML table.
`myst` accepts the paths of the MyST use cases (scope `myst`) in a trusted window: the directives, roles,
labels, toctrees, grids, tabs, figures, tables, math and `conf.py` warnings of a document.
`diagrams` accepts the paths of StRS-MDOKFSTUDIO-DIAG-001 to 008 in a trusted window, PlantUML with
the real JAR included, with two exceptions: path `S3` of DIAG-006 and of DIAG-008 (an engine that is
not there) in the installed VSIX window, where the walk deletes the engine's file from the installed
copy; and path `S1` of DIAG-005, walked by the live chart scenario of the integration run.
`frontmatter-schema` accepts the use cases of the properties table in a trusted window: reading it, the
schema that describes it and the generic table without one. The other paths of the scope `frontmatter` are
accepted in the integration run.
`block-editing` and `palette-slash` accept editing paths in a trusted window: text written on a blank
line and a block moved with an arrow, then the paths of the palette, the slash menu and the clipboard
that no integration test accepts.
`table-editing` accepts path `S1` of StRS-MDOKFSTUDIO-TABLE-005 in a trusted window: a pipe table is
converted to a list-table and back from its raw text box, and the document ends byte for byte as it began.
`review-annotations` accepts, in a trusted window, path `S1` of StRS-MDOKFSTUDIO-REVIEW-001, paths `S1`
to `S3` of StRS-MDOKFSTUDIO-REVIEW-005 and path `S1` of StRS-MDOKFSTUDIO-REVIEW-008; the other review
paths are accepted by real-window suites of `integration`.

Groups with acceptance files: `rendering-core`, `code-blocks`, `gfm`, `myst`, `diagrams`, `frontmatter-schema`, `layout-width`, `theme-zoom`, `toolbar-navigation`, `block-editing`, `palette-slash`, `table-editing`, `review-annotations`, `lifecycle-sync`, `trust-security`.
The other groups have no acceptance file: a path of theirs is accepted by a real-window suite of
`integration`, or by the level the table above names for it.

- Command: `just ci-acceptance [GROUP]`; with no group, it runs every group that has a file.
- CI job: `acceptance`, one shard per group that has an acceptance file, on every push to `main` and
  every heavy dispatch. The `diagrams` shard also installs `plantuml` and `graphviz`
  (`just dev-ci plantuml`).
- Marker: `@accepts_req <StRS-ID>#S<n>`, on each test that walks a path.

### Stress

The flake-prone real-window scenarios of `test/shared/stressPlan.ts` run again and again, `REPEAT`
times, in a trusted window and then in a Restricted Mode window. Some scenarios of that file are not
part of a default run: they run only when `STUDIO_STRESS_SCENARIOS` (the `stress_scenarios` input of
a manual dispatch) names them.

The reverse migration of the retired settings runs once per activation, so it is not a scenario of
those windows. It is repeated on demand only, under the name `reverse-migration`: each round is a
fresh VS Code launch with new seeded settings files, with the launch deadline the `integration` job
gives it, and the run stops at the first red round. All its rounds run in `stress (1)` (or in a run
with no shard): `gh workflow run ci.yml --ref <branch> -f heavy=true -f stress_scenarios=reverse-migration -f stress_repeat=30`.

- Command: `just ci-stress [REPEAT] [SHARD]`, meant for CI; with no shard, it runs the whole plan on
  one machine.
- CI job: `stress`, on every push to `main` and every heavy dispatch. It runs in two shards side by
  side, `stress (1)` and `stress (2)`, that share the scenarios of the plan and never their rounds:
  shard 1 takes the scenarios at positions 0, 2, 4 and so on, shard 2 those at positions 1, 3, 5 and
  so on, and the Restricted Mode window. A red run is advisory, except
  on a push that changes the version
  ([CI guidelines](../.agents/guidelines/ci.guidelines.md), rule 14).
- Marker: none. Stress proves no requirement of its own: it checks that a passing scenario passes
  every time.

### Performance KPIs

Two paths of the preview in a real window have a maximum median time on the CI runner: the Comment
button after a text selection and the highlight of a new comment, on the generated issue 547
document. The scenario runs in three window launches, and the median of their pooled samples is each
KPI's score, compared with its maximum (`test/shared/perfKpi.ts`).

- Command: `just ci-perf [MODE]`: `enforce` (CI) fails over a maximum, `compare` (also run by `just
  preflight`, outside Windows) prints the same scores and enforces nothing, since the maximums are
  the CI runner's.
- On a development machine (Linux, macOS or Windows): `just perf-kpi` runs `compare`, so you read
  your machine's scores next to the CI maximums.
- CI job: `perf`, on every push to `main` and every heavy dispatch. It is one job, with no matrix,
  and a red `perf` blocks the tag of a version change, never a merge
  ([CI guidelines](../.agents/guidelines/ci.guidelines.md), rule 14).
- Marker: `@tests_req <SwRS-ID>#S<n>`, on `test/integration/perfKpiCampaign.ts`.

### Performance campaign

Very complex generated documents (about 500 kB and 2 MB) are opened, scrolled, commented and edited
in real VS Code windows, then a work session is repeated, to measure times, memory and CPU
(`test/integration/perfCampaign.ts`). One more document, cut into about 400 render chunks, times a
keystroke in a very large document. Each figure is shown next to a threshold, which is information
only.

- Command: `just perf-campaign`, by hand on an unlocked, idle machine; proven on Windows only. See
  "Performance campaign" in [CONTRIBUTING.md](../CONTRIBUTING.md).
- Budget and result: 45 minutes at most with `just perf-kpi`, ending on the six KPIs of the 2 MB
  document listed there, and the keystroke on the document of about 400 render chunks.
- CI job: none. It is not in `check` or `preflight`.
- Marker: none; it proves no requirement.

### Mutation

StrykerJS changes the code of `src/core` and checks that the `test/core` tests fail. A second phase
runs what the first one missed against the tests of the other layers. The report,
`out/reports/mutation/summary.md`, gives a score per source folder and per SwRS: it measures how
well the SwRS tests catch a broken implementation. See [CONTRIBUTING](../CONTRIBUTING.md).

- Command: `just mutation-core [SAMPLE]`; a full run takes hours.
- CI job: none. It is manual.
- Marker: none.

### Repro tools and probes

The `toc-loop` job (`just ci-toc-loop`) repeats real-window steps to reproduce a flake. It runs only
on a manual dispatch that asks for it, and never gates a merge. The probes of `test/probe` measure
performance and frames and take chart screenshots. None of these jobs and probes has a marker of its
own.

The folders `test/shared` and `test/fixtures` hold shared code and data only.

## The e2e groups

The groups of
[`test/shared/e2eGroups.ts`](https://github.com/gsemet/markdown-okf-schema-studio/blob/main/test/shared/e2eGroups.ts)
are no longer the okfreq scopes nor the areas of the requirements site (the 13 scopes of
`requirements/config.yml` are); they are the first part of the visual
scenario ids, the folders of their captures, and the possible shards of the `acceptance` job. In
order: `rendering-core`, `code-blocks`, `gfm`, `myst`, `diagrams`, `frontmatter-schema`,
`frontmatter-editing`, `layout-width`, `theme-zoom`, `toolbar-navigation`, `block-editing`,
`palette-slash`, `table-editing`, `review-annotations`, `lifecycle-sync`, `trust-security`.

## From markers to coverage

`just check-markers`, part of `just check`, holds where a marker may sit: the fragment rules above,
`@accepts_req` only where it is allowed, at most 3 requirement IDs per marker block, and a source
marker on every in-force SwRS that is not exempt. It does not check whether a requirement is tested.

`just requirements-update` runs `okfreq update-coverage`, which writes `implemented_in_files` and
`tested_in_files` into the SwRS files, and `tested_in_files` and `accepted_in_files` into the StRS
files.

The StRS coverage mode is `linked-swrs-and-acceptance-paths`.

In this mode, okfreq counts a StRS as **covered** when all of these hold:

- at least one SwRS is linked to it;
- every linked SwRS has a test marker for each scenario it declares, or is exempt from markers;
- an `@accepts_req <StRS-ID>#S<n>` names each path the StRS declares, or the use case is waived.

The `@tests_req` markers of the paths are counted and shown, but they do not change whether a StRS is
covered: `just requirements-lint` requires them. A use case is waived by `acceptance_exemption: true`
with its reason in `acceptance_exemption_reason`; the owner agrees each waiver.

`just requirements-lint`, part of `just check`, runs these commands (in CI, in the Linux `static`
job only: the Windows scopes of `just ci-static` leave it out, as the commands give the same result
on every OS):

- `okfreq validate` fails on a structural error in a requirement, the configuration or the
  derivation graph, and on a broken requirement link;
- `scripts/requirements_log.py --check` fails when the requirements log is out of shape (repeated
  date sections, dates not newest first, a missing blank line before a heading), the shape that
  parallel changes can leave after a rebase; `just requirements-update` puts it right;
- `okfreq lint --check` fails on a stale index or generated field, and on a badly headed log entry;
- `okfreq update-coverage --check` fails when the generated coverage fields are out of date;
- `scripts/check_main_paths.py` fails when a `### Main paths` section cites a SwRS that does not
  exist, is not active, or neither derives from the use case nor is one of its `depends_on`, and when
  a path declared in `scenarios:` has no numbered state or no step there;
- `scripts/check_requirement_wording.py --strict` fails on a description with no SHALL or several
  or over 60 words, unless `scripts/requirement-wording-exceptions.txt` names that requirement for
  that rule, and warns, without failing, on a title over 70 characters or starting with an
  imperative verb and on a title or description holding inline code, a pixel or a millisecond value
  (project guideline "Statement");
- `okfreq trace requirements --json` lists the markers that name a scenario, and
  `scripts/check_scenario_coverage.py` reads that list. It fails on a use case path with no
  `@tests_req` or no `@accepts_req`, unless the use case is waived, on a use case that declares no
  path, and on a behaviour scenario with no `@tests_req`, unless the behaviour is exempt from
  markers. It leaves out retired requirements and has no list of exceptions. Its last line counts the
  use cases, their paths tested and accepted, the waived use cases and the tested scenarios of the
  behaviours that are not exempt;
- `check:diagrams` fails on a use case diagram that Mermaid cannot parse.

Reports:

- `just requirements-report` writes the traceability report under `out/reports/requirements/`,
  with `requirements-trace.json`. In CI it runs in the Linux `static` job only.
- `okfreq trace requirements --json` is the source of that file. Its `scenario_markers` list gives,
  for each test or acceptance marker that names a known requirement, the requirement, the scenario,
  the file and the line; the same marker repeated in one file is listed once.

The [requirements site](https://gsemet.github.io/markdown-okf-schema-studio/requirements/) of the
published site, deployed with each release, shows the counts. It is the okfreq chunks
(`just requirements-chunks`) in the frame of the site. Its home has ten figure cards (among them
the paths tested and accepted, the StRS covered, which follows the coverage mode, and the scenarios
tested) and an area table. A use case page lists each path with the files that test and accept it,
or, for a waived path, the waiver and its reason under both.
A behaviour page lists its scenarios with their tests. The chunks need Chromium for the diagrams, so
the tests that read them run in `viewer-graph` and skip in `static`.

## What a count does not prove

okfreq counts markers. It never reads a test result. The proof that a marked test passes is the
green CI job that runs it:

- on a pull request: `static`, `static-unit`, `static-windows`, `static-windows-unit`, `security`, `visual`, `visual-2`, `visual-3`, `visual-4`, `equality`, `viewer-graph` and `embed`;
- on a heavy run: `integration`, `acceptance`, `stress` and `perf`. A version change is tagged as a release
  only when `checks` and these jobs are green
  ([CI guidelines](../.agents/guidelines/ci.guidelines.md), rule 14).

A green job does not prove that every marked test ran:

- `static-unit` and `static-windows-unit` have no Chromium, so they skip the unit tests that need it.
  `equality` runs the edit equality tests in Chromium, and `visual`,
  `visual-2`, `visual-3`, `visual-4` and `viewer-graph` run only the Chromium tests of the simulated VS Code host (and, in `viewer-graph`, the pages of the site, among them the CFM specification, which StRS-MDOKFSTUDIO-DELIV-004 accepts). A marker on
  another Chromium test counts, but no CI job runs that test.
- The `visual` job runs on Linux. There the table width checks only report their differences from
  the Windows reference; they assert the widths on Windows.

These jobs run no test level:

- `release-check`: on a push to `main`, detects a version change;
- `report`: merges the reports of the stages into the review index;
- `checks`: the required status, which sums `static`, `static-unit`, `static-windows`,
  `static-windows-unit`, `security`, `visual`, `visual-2`, `visual-3`, `visual-4`, `equality`,
  `viewer-graph`, `embed` and `report`;
- `gallery`: builds the gallery and the site on a heavy dispatch;
- `tag-release`: tags the release of a version change;
- `release`: starts the release workflow for that tag;
- `pages`: deploys the site of that tag.

## Keeping this page current

The test `test/site/howWeTest.test.ts` compares this page with the repository. It fails when:

- a relative link or image of this page leads to no file or folder;
- this page does not name, in code format, a folder directly under `test/`, `sphinx/tests`, a job of
  `ci.yml`, an e2e group or a marker verb;
- this page does not name an `okfreq` subcommand, a script of `scripts/` or an npm script that
  `just requirements-lint` runs;
- the coverage mode line differs from the mode of `requirements/config.yml`, or the page has a
  section "What is not enforced yet" under `linked-swrs-and-acceptance-paths`, or lacks one under
  another mode;
- the line of the groups with acceptance files differs from the groups of the `acceptance` job;
- the diagram lacks a title or a description, or this page does not show it once with an alternative
  text.

The test does not see everything. A folder, job, e2e group, marker verb or lint command that the
repository has dropped can stay on this page without a failure, unless a link to it breaks. The test
does not check the commands of the test levels, the options of a lint command, when a level runs, or
what the diagram draws.

The [CI guidelines](../.agents/guidelines/ci.guidelines.md) make the author of a change that adds,
removes or renames a CI job, a test folder, an e2e group or an acceptance group, or changes when a
level runs, update this page in the same pull request. The
[requirements guidelines](../requirements/guidelines/project.guidelines.md) do the same for a change
to a marker verb, the bench convention, the commands of `just requirements-lint` or the coverage
mode.
