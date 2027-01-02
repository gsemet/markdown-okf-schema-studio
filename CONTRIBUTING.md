# Contributing

## Setup

Install `just`, `fnm`, and `uv`, then set up the development environment:

```bash
just dev
```

This installs Node.js 24 from `.nvmrc`, installs the locked JavaScript dependencies with
`fnm exec -- npm ci`, synchronizes the Python environment including the `docs` group, fills the
two environments of the security scan, installs the pinned gitleaks binary, and downloads
Playwright's Chromium runtime for visual tests. `just install` remains a compatible entry point for the same setup. Run `just dev` again
after dependency changes or `just mr-proper`.

Dependencies are downloaded from the official npm registry (`registry.npmjs.org`) and PyPI
(`pypi.org`). Node.js releases are installed through `fnm` from the official Node.js distribution.
The one other download is the gitleaks binary of the security scan, from the official GitHub release
of gitleaks (see "Security scan environments").
Linux hosts may also need Playwright system libraries; install those using your system's
package manager or run `uv run --group docs playwright install-deps chromium` with the required
permissions. Integration tests download their isolated VS Code test runtime on first use.
The full visual campaign also requires `plantuml` and Graphviz on `PATH` for its successful
diagram cases. In GitHub Actions only the visual jobs install them, with Playwright's system
libraries, through `just dev-ci visual`, from cached Ubuntu package archives; on macOS use
`brew install plantuml graphviz`.

### Windows

`just check`, `just ci-static` and `just ci-security` run on Windows. `just preflight` runs only
the static and security stages there and leaves the others, the visual and real VS Code stages
among them, to CI. The recipes need a POSIX shell: install Git for Windows and put `sh`, `bash` and
`cygpath` on `PATH` (its `usr\bin` folder, or one shim per tool with Scoop), plus `node` (for
example `fnm default 24` and `fnm env` in your PowerShell profile). The justfile calls `npm.cmd`
through `fnm` on Windows. `just dev` sets `git config core.longpaths true` in the repository, so
worktrees and checkouts whose paths pass Windows' 260-character limit do not fail with "Filename
too long". Python 3.12 comes from `.python-version`: the next interpreter may lack
prebuilt wheels and need a C compiler. Tests that create symbolic links are skipped unless
Windows allows them (Developer Mode or administrator rights), and so are the tests of POSIX process
groups; the Linux job runs them all. The hang-watchdog tests run on Windows too: there the watchdog
lists the processes with a PowerShell CIM query instead of `ps`.

Real VS Code windows also open on Windows: `npm run test:acceptance`, `npm run test:integration`
and `just perf-kpi` (see "Performance KPIs") need an unlocked desktop session, and only one VS Code
test window at a time. `npm run test:integration` has known failures on Windows, so the Linux jobs
stay the proof of that suite. VS Code is downloaded once, or `STUDIO_VSCODE_EXECUTABLE` names a
`Code.exe` to use. Two folders outside the checkout belong to these runs, and neither is removed by
`just clean`:

- `%TEMP%\studio-fixtures`: where the suites write the fixtures that must lie inside the test
  window's workspace (`/tmp` on Linux and macOS).
- `%LOCALAPPDATA%\studio-vscode-test`: the downloaded VS Code (about 1 GB) of every checkout whose
  `.vscode-test` path is longer than 80 characters, a worktree for example. Below a longer path,
  Windows cannot open some of VS Code's own files.

Delete either one only when no test window is open.

## Dependency Updates

Run `just update` to upgrade JavaScript dependencies, regenerate the npm lockfile against the
public registry, upgrade the Python environment and lockfile, and refresh Playwright Chromium.
It also upgrades the publish tools of the release, `@vscode/vsce` and `ovsx`, which have a lock of
their own in `.github/release-tools/`; its `overrides` copy the root ones that reach those tools.
The update tool, `npm-check-updates`, is a locked development dependency, so `just dev` must have
run before `just update`.
The Node.js runtime stays on the version selected by `.nvmrc`; its type declarations stay on
Node 24, and the VS Code API declaration floor stays aligned with `engines.vscode`.
Dependabot leaves the two Playwright packages (`playwright-core` and the Python `playwright`) to
`just update`: both must use the same Chromium build.
The Python tools (docs, visual captures, release scripts) require Python 3.12 or later, the floor
of okf-schema 0.23; the lockfile selects newer releases for newer interpreters.
Run `just check` before pushing an update. `just preflight` and the longer targets stay available;
they are not required when the pull request CI is green at the same commit.
CI uses `STUDIO_NPM` to run the Node.js version selected by `actions/setup-node` without `fnm`.

### The audit of what ships

`just audit` fails on a high or critical advisory of the production dependencies, and on one of any
npm package whose code is in the VSIX, the embed package or the Copilot canvas plugin, development
dependencies included (`scripts/audit-shipped.mjs`, which removes `out/bundle/` and builds the
three). When it fails:

1. Fix first: update or override the package, so that what ships holds a patched version.
2. Record an advisory only for a version that does not ship, in `scripts/audit-exceptions.json`: one
   entry per advisory and version of one package, with the reason it does not ship. A record never
   hides a version that ships, nor a new high or critical advisory on a recorded package.
3. When a recorded package changes version and the advisory still applies, the same pull request
   updates the version and the reason of the record, whatever the severity. `npm ls <package>` shows
   where a version comes from.

A record that matches no advisory any more is printed and passes: remove it with the next change of
the file.

### Security scan environments

The scan tools are two dependency groups of `pyproject.toml`, each installed in an environment of
its own inside `.venv/`: `security` (detect-secrets, semgrep and pytest) in `.venv/security/`, and
`plugin-scanner` in `.venv/plugin-scanner/`. The versions of `mcp` and `jsonschema` that
plugin-scanner pins conflict with those of semgrep, and a conflicting group installed in the main
`.venv/` would be swapped back out by every `uv run` that syncs it. `[tool.uv] conflicts` declares
the split, and `just dev` and `just update` fill both environments. When one is missing,
`just security-scan` names it: run `just dev`.

gitleaks is not a Python or npm package: `scripts/install_gitleaks.py` (run by `just dev`,
`just update` and `just dev-ci security`) downloads the archive of this system from the official
GitHub release, refuses it unless its size and sha256 are those of `vendor/gitleaks/SOURCE.json`
(`binaries`: Windows x64, Linux x64 and arm64, macOS x64 and arm64), and writes only the binary to
`.venv/gitleaks/bin/`. It downloads nothing when that binary is already of the pinned version.

`just security-scan` reads the tracked files of the checked-out commit, so commit a change before
scanning it. gitleaks also scans a VSIX and the embed package (`.tgz`) that the scan packages from the
working tree, unpacked into `out/security/vsix/` and `out/security/embed/`, so it needs the locked JavaScript dependencies. The scan writes its reports to
`out/reports/security/` and fails on a blocking finding that is not allowed. The allowed findings,
each audited, are in `.secrets.baseline` (detect-secrets), in `nosemgrep` comments that give their
reason (semgrep, whose rules are in `.semgrep/`), in `.plugin-scanner-allowed.json` (plugin-scanner)
and in `.gitleaks.toml` (gitleaks).

An allowance of `.gitleaks.toml` is one `[[allowlists]]` table with its `description` (the reason),
`targetRules` and `paths` (each anchored with `^` and `$`); the scan fails on one that no finding
uses. A `gitleaks:allow` comment and a `.gitleaksignore` file are not accepted. gitleaks' default
configuration reads no font, image, lock file or `node_modules` content. The package step's own scan
(`scripts/package_secret_scan.py`, see "Vendored code") stays beside it and reads every entry of the
VSIX, without `generic-api-key`. `just release-check` runs gitleaks on the VSIX it packaged too.

### Fake secrets in tests

A test that needs a fake secret (a canary) builds it at run time, from pieces or from a generated
value. No committed line holds the whole value as one literal that matches a scanner's pattern. No
allowance is added for a canary: no entry in `.secrets.baseline` or `.gitleaks.toml`, and no
`nosemgrep` or `pragma: allowlist secret` comment.

The same holds for a value that is not a secret but looks like one to detect-secrets:

- A pinned digest: a test that pins a hex value (the SHA-256 of a generated document, a stylesheet or a
  reference file; a stub commit hash or revision) holds a literal that detect-secrets flags as
  `Hex High Entropy String`.
- A long path string: a path literal such as the path of a requirement page can be flagged as
  `Base64 High Entropy String`.

The one accepted way for both is to build the value at run time from pieces, with a one-line comment
saying why: for a hex value, pieces of at most 8 characters joined (`[...].join("")` in TypeScript,
`"".join([...])` in Python); for a path, its segments joined with `[...].join("/")`. When a pinned value
changes, its pieces change. Never add or move a `.secrets.baseline` entry for one, and never a
`pragma: allowlist secret` comment: the entries that remain in `.secrets.baseline` are audited ones
(`"is_secret": false`, from before this rule), and none is added.
[`test/core/preview/commentStyles.test.ts`](test/core/preview/commentStyles.test.ts) shows the digest and
[`test/site/siteLayout.browser.test.ts`](test/site/siteLayout.browser.test.ts) the path. A stub revision
reads, for example, `["abcdef12", "34567"].join("")`.

[`test/core/render/plantUmlEnvironment.test.ts`](test/core/render/plantUmlEnvironment.test.ts)
shows the form:

```ts
// Built at run time so that no scanner reads a literal as a credential.
GITHUB_TOKEN: ["ghp", "fake"].join("_"),
AWS_SECRET_ACCESS_KEY: ["aws", "fake"].join("-"),
HTTPS_PROXY: ["http://", ["user", "pass"].join(":"), "@proxy"].join(""),
```

When the value must have the format of a real key (for example to test a scanner), a function
returns it, made of a split prefix and a fixed hash: see `google_key()` in
[`test/build/test_gitleaks_binary.py`](test/build/test_gitleaks_binary.py).

detect-secrets also reads the name of the variable. After a name such as `password` or `api_key`, a
value that starts with a quoted string is flagged, even when a `+` follows. Use `[...].join()` or a
function call there.

Documentation is scanned too: a forbidden literal shown as a counter-example in a Markdown file is
flagged like one in a test. Describe it in words.

To prove it, run `just check` (or `just check-secrets` alone): its detect-secrets step reads the working
tree, uncommitted edits and new untracked files included, so a finding shows before the commit. Then,
on the committed tree, run `just security-scan` (detect-secrets, semgrep, plugin-scanner and gitleaks).
It reads the tracked files of the checked-out commit, not uncommitted changes. A flagged literal gives a line
`BLOCKING detect-secrets: <file>:<line>: <type> (not allowed)` or
`BLOCKING gitleaks (committed files): <file>:<line>: <rule>, secret redacted`; the fix is to build
the value at run time. The last line must read `security-scan: passed`.

The semgrep rules (`.semgrep/`) look for dangerous code, not for secrets: a canary needs nothing
special for them.

### Dependency overrides

The `overrides` field in `package.json` forces a few transitive packages onto releases that their
parents do not ask for. The `//overrides` note of that file covers the security floors of the
development tools; this section covers the MyST parsers, Excalidraw's `nanoid`, and `katex`,
`lodash-es` and `minimatch`.

The MyST packages still declare release lines that no longer get fixes:

- `markdown-it` `^14.3.1`: `myst-parser`, `myst-to-html`, `markdown-it-myst`,
  `markdown-it-dollarmath` and `markdown-it-amsmath` ask for `^13` (or `^12 || ^13`).
  Markdown-It 13 has had no release since 13.0.2 (2023), so parser fixes only reach the 14 line.
  Markdown-It 14 also brings `linkify-it` 5, so `linkify-it` needs no override of its own.
- `csv-parse` `^7.0.3`: `myst-directives` asks for `^5.5.5`, a line without releases since
  5.6.0 (2024). It parses the CSV of the `csv-table` directive.

Nothing writes into `node_modules`: there is no `postinstall` script. `myst-parser` and
`myst-to-html` are pinned to exact versions, and seven source patches (the import-path correction
for `myst-to-html` and `markdown-it-dollarmath` with Markdown-It 14, the single line split of
`markdown-it-myst`, the citations rule of `markdown-it-myst`, the strikethrough rule of
`markdown-it`, which strikes one or two matching tildes as GFM does, except a single tilde glued
between two letters or digits, which stays text, the footnotes of `markdown-it-footnote`, and the
depth of the tree of `myst-parser`) are
applied in memory by `scripts/myst-patches.mjs`. The esbuild bundle uses it as a plugin; Node-run code (unit and security tests, `visual:render`, `site`) loads it
with `node --import ./scripts/register-myst-patches.mjs`. A package version or file content that
differs from the reviewed one fails the build or the run with a message asking for a review.

The patch of the citations rule exists because `markdown-it-myst` 1.1.0 takes a time that grows with
the square of a long line: it reads the text before each `@` or `[` again, and the rest of a citation
key again when a line break follows it. It changes no citation. Remove it when a reviewed
`markdown-it-myst` release reads each word once and no longer reads the rest of a citation again.

The patch of the footnotes exists because `markdown-it-footnote` 4.0.0 copies the whole token list
for each note it moves to the end of the document, a time that grows with the number of notes times
the size of the document. It changes no token. Remove it when a reviewed `markdown-it-footnote`
release appends the tokens of a note instead of copying the list.

The patch of the tree depth exists because `myst-parser` 1.8.1 reads the tree it built with
recursive walks, before the renderer can cut it. It
bounds the depth of that tree to the depth the renderer keeps (`MAX_TREE_DEPTH`), so it cuts only
what the renderer cuts anyway. Remove it when a reviewed `myst-parser` release walks a tree of any depth.

Revisit the overrides when you update a MyST package, during `just update`, or when an advisory
names one of these parsers. Run `npm ls markdown-it csv-parse`: remove an override once every
package that pulls the parser asks for the forced line itself. Check that the parser is still on a
patched release, and remove the matching patch of `scripts/myst-patches.mjs` when Markdown-It 14
support arrives in the MyST packages.

`nanoid` `^3.3.18`, under `@excalidraw/excalidraw` only: that package asks for exactly 3.3.3, which
ships in the VSIX and in the embed package and has four advisories (GHSA-28wg-ghj8-5hjv,
GHSA-2v37-7h3g-55p8, GHSA-xwg4-73v4-xw9w and GHSA-mwcw-c2x4-8c55). The override also moves the copy
of `@excalidraw/mermaid-to-excalidraw` from 4.0.2 down to the 3.x line; that copy does not ship,
since `scripts/excalidraw-bundle.mjs` replaces the package with an empty module. Remove the override
once the Excalidraw packages ask for a patched `nanoid` themselves, checked with `npm ls nanoid`.
`just audit` reports them when the override goes and a shipped copy falls back to an affected
version; see "The audit of what ships".

`katex`, `lodash-es` and `minimatch` are on releases that a parent does not ask for yet:

- `katex` `$katex`, so every copy follows the direct dependency: `mermaid` 11.17.2, under
  `@excalidraw/mermaid-to-excalidraw`, asks for `^0.16.47`. Keep it at the top level: written under
  `@excalidraw/excalidraw`, it leaves the nested copy on an existing lock, and `npm ls katex`
  reports that copy as invalid.
- `lodash-es` `^4.18.1`, under `@excalidraw/excalidraw` only: `chevrotain` 11.0.3, under `langium`,
  asks for exactly 4.17.21.
- `minimatch` `^11.0.33`: `@stryker-mutator/core` asks for `~10.2.4` and `@vscode/vsce` for
  `^10.2.6`. The publish tools in `.github/release-tools/` copy this override.

Remove each one once its parent asks for that line itself, checked with
`npm ls katex lodash-es minimatch`.

In the Python group `security`, `mcp` stays at 1.29.0 and `wcmatch` at 8.5.2, with no override:
semgrep 1.190.0 asks for those ranges, and `uv pip check` of the CI environment refuses others.

The Python tools have their uv overrides in `[tool.uv] override-dependencies` of `pyproject.toml`.
Today the only one is `docutils` `>=0.23.2,<0.24`, because `sphinx` 9.1.1 asks for `<0.23`. Remove
it when the `sphinx` of Python 3.12 asks for that line itself, or when Python moves to a `sphinx`
that does.

## The CFM specification

The Collaborative Flavored Markdown (CFM) specification is `docs/cfm/<version>/index.md`, with the files its
examples read in `files/` and `_schema/` beside it; the licence of its text, CC BY 4.0, is `docs/cfm/LICENSE`
(the repository stays MIT). The site publishes every version at `cfm/<version>/` and the latest at `cfm/`, each
page with its Markdown twin, `index.md`, equal to the source byte for byte. `docs/cfm/` is not in the VSIX and is
not rendered as an ordinary documentation page.

Every numbered example is a whole document in a fence, then one sentence that states its result. The result is
also written in `test/core/render/cfm-spec-examples/<version>.json`, and the test
`test/core/render/cfmSpecExamples.test.ts` renders each example and compares. A failing example has two ways
out: fix the code, or change the example, its stated result and the version in the same pull request.

The version rule:

- A typo or a clearer sentence keeps the version.
- A changed rule or a changed result of an example makes a new version (a new folder, the old one stays).
- A version that was never published may change under its number.

The build takes one picture of each example in Chromium (`just site-assemble` builds the web host bundles
first); an example whose diagram cannot be drawn stops the build.

## Vendored code

`vendor/` holds third-party files committed unedited, because the project cannot build them from
a package. Today it holds the draw.io viewer (`vendor/drawio/`): `viewer-static.min.js` and
`stencils.min.js` from a release of jgraph/drawio, and its Apache 2.0 `LICENSE`; it also holds the rules of the package
secret scan (`vendor/gitleaks/`, below).

- `vendor/drawio/SOURCE.json` records the repository, the release tag, the commit, and the size
  and sha256 of every file. `scripts/drawio-bundle.mjs` checks each file against it before every
  build and fails when one differs: a vendored file is never edited, by hand or by a formatter.
  `.gitattributes` marks `vendor/**` as `-text linguist-vendored`, so no line ending is rewritten.
  Only the two minified files, `viewer-static.min.js` and `stencils.min.js`, are also `-diff`: the
  `SOURCE.json` and `LICENSE` files and `gitleaks.toml` show as text, so a change to a pin can be
  read.
- esbuild never processes the two viewer files: `out/bundle/drawioPreview.js` is the project's
  prologue, the two files verbatim, then the drawer (`src/page/modules/drawioPreview.ts`), so the
  viewer's top-level declarations stay globals. The drawer's levers (a detached head, no request,
  no `eval` of the file, math off) are what keep the page's Content Security Policy intact; the
  tests in `test/page/drawioCsp.test.ts` fail on any violation.
- To update, run `just update-drawio TAG` (online, a release tag such as `v32.7.10`): it downloads
  the three files of that tag and rewrites `SOURCE.json`. Then compare the libraries the new
  viewer carries with `scripts/drawio-notices.txt` (DOMPurify, pako, spin.js, regenerator-runtime,
  rough.js and the draw.io licence), which is shipped as `out/bundle/drawio/LICENSE`, and run
  `just check`.
- `vendor/gitleaks/` holds the rules of the package secret scan: gitleaks' `config/gitleaks.toml`
  (v8.30.1) and its MIT `LICENSE`, unedited, with a `SOURCE.json` of the same shape as the draw.io
  one, plus `binaries`, the release archives of the same version (see "Security scan environments"). `scripts/package_secret_scan.py` (run by `npm run package` on the written VSIX, and by the
  `security` step of `just check` on the files the package ships) refuses to start, with exit code 2,
  when `gitleaks.toml` differs from the sha256 of `SOURCE.json`. To update, download `config/gitleaks.toml`
  and `LICENSE` of the new tag, record the tag, the commit, and the size and sha256 of each file in
  `SOURCE.json`, and under `binaries` the archive name, size and sha256 of each system, from the
  assets and the `checksums.txt` of that release. Then run `just dev`, `just check`,
  `just security-scan` and the scan on the last published VSIX to see what the new rules find. The scan
  adds the two token rules of `scripts/package-secret-rules.toml` (copied in `.gitleaks.toml`) and
  skips `generic-api-key`, as Open VSX does.
- The extension package leaves `vendor/` out (`.vscodeignore`); the bundle carries what it needs.
  A tool that scans the source tree for its own findings reads `vendor/` too: give it an
  exclusion with the reason "unedited third-party files checked by sha256", and never a fix.

## Cleanup

`just clean` removes compiled output, reports, the generated Pages site, VSIX packages,
generated README gallery captures, and Python test caches. Dependencies, `.env`, manual images,
and source fixtures are preserved. Campaign screenshots are generated under
`out/reports/e2e/screenshots/` (static-page scenarios in `visual/<group>/`, named
`vNN-<slug>-<theme>-<width>.png`, step captures `…--<step>.png`); the obsolete `test/visual/screenshots/` directory is not tracked.

`just mr-proper` also removes `.env`, `node_modules/`, `.venv/`, the downloaded VS Code test
runtime, and local tool caches. It returns the local build environment to an uninstalled checkout.

## Architecture

`src/` is split into layers, one folder each. The dependencies point down the list: a layer may
import the layers below it, never one above it.

| Folder | What it holds | May import |
| --- | --- | --- |
| `src/core/` | Host-neutral logic: protocol (`core/protocol/`), rendering, sanitizing, source mapping, edit operations, comments, frontmatter, the registries of settings (`core/configuration/`), palette actions (`core/palette/`) and MyST directives (`core/directives/`), page assets built in Node (`core/preview/`) | `core` and npm packages; no `vscode`, no DOM-only package, no Node built-in |
| `src/host-api/` | The port interfaces every host implements (documents, files, settings, watchers, processes...) | `core` types |
| `src/page/` | The preview page, bundled for the browser: runtime, typed features, page modules (`page/modules/`) | `core`, npm packages |
| `src/node-services/` | Node implementations of ports and Node-only services (file system, processes, Sphinx build, watchers) | `core`, `host-api`, Node, npm packages |
| `src/session/` | The host-neutral controllers: `PreviewManager`, `PreviewSession`, feature controllers, page HTML | `core`, `host-api` (paths through `src/core/path/hostPath.ts`, no Node built-in) |
| `src/host-memory/` | An in-memory host for tests and future headless hosts | `core`, `host-api` |
| `src/host-vscode/` | The VS Code host (with `src/extension.ts`): activation, port adapters, test hooks | everything except `page` and other hosts; the only code that imports `vscode` |
| `src/host-web/` | The web host: a studio in a web page (the embeddable surface). An entry point, no other layer imports it | `core`, `host-api`, `session`, `host-memory` and the DOM; no `vscode`, no Node built-in, no `node-services`, no `page` sources (it loads the page as built assets) |

Tests mirror this tree under `test/` (`test/core/render/` tests `src/core/render/`).
`test/security/`, `test/integration/` and `test/visual/` are suites that span the layers.

### Copilot App canvas

The Copilot-specific plugin entrypoint is under `com.github.copilot/extensions/markdown-studio/`.
Its file host lives in `src/node-services/copilotCanvas/`; `src/host-web/canvasClient.ts` mounts the
existing embeddable Studio. It does not import the VS Code host or duplicate the editor.
`fnm exec -- npm run dev:canvas` builds it and activates an ignored project wrapper for development;
`fnm exec -- npm run package:copilot` creates a standalone, prebuilt plugin folder under
`out/reports/package/copilot-plugin/`. See [the canvas guide](docs/copilot-canvas.md) for installation,
permission choices, annotation actions, recovery guarantees and limits. `just ci-embed` runs its
real-browser paths, and its filesystem/protocol unit tests run in `just check`.

### Architecture checks

`just check` enforces the layout:

- `just check-min-vscode` type-checks `src/` against `@types/vscode` 1.95, the `engines.vscode`
  minimum, with `tsconfig.vscode-min.json`: it maps `vscode` to the npm alias `@types/vscode-min`
  (`npm:@types/vscode@1.95.0`), while the main build keeps the newer `@types/vscode`. It fails on
  any API newer than 1.95. Raise the alias together with `engines.vscode` and `@types/vscode`.
- `just check-browser` builds the core, the session and the browser render worker for a browser:
  `scripts/tsconfig.browser.json` type-checks them without Node types (`node:path` is the path shim of
  `src/core/path/browserPath.ts`), then `scripts/check-browser-build.mjs` bundles them and fails on
  a missing module or a Node built-in.
- `just check-boundaries` runs dependency-cruiser with the rules of `.dependency-cruiser.cjs` over
  a transpiled copy of `src/` (type-only imports count). The few known exceptions are listed there,
  each with its reason and its removal plan: Node built-ins still used by some core files
  (synchronous file access and the PlantUML process before the ports cover them, and pure `path`
  arithmetic) and three node-services modules the session layer still imports directly. The list
  only shrinks. Never add an exception to make a new import pass: move the code, or put the access
  behind a port, as the frontmatter schema discovery does with the `SchemaFiles` port
  (`src/core/frontmatter/schemaFiles.ts`, implemented in `src/node-services/schemaFiles.ts` and
  handed over as `HostServices.schemaFiles`).
- `just check-limits` holds the file-size ratchet: at most 800 lines per file in `src/` and 1 500
  in `test/`. The files that were larger are listed in `scripts/file-size-baseline.json` and may
  only shrink; when one shrinks, lower its entry with `node scripts/check-file-sizes.mjs --update`
  (the check says so). The same target fails on any `@ts-nocheck` or `@ts-ignore` in `src/`.
- `just check-exports` fails when a runtime export (function, class, constant) of `src/` is
  mentioned by no other module of `src/`, `test/` or `scripts/`: make it private or delete it.
  Exported types are not checked. The check matches names, so it can miss a dead export that
  shares its name with a live one, but it never reports a live one. A deliberate exception goes in
  `scripts/unused-exports-allowlist.json` with its reason; an entry that is no longer needed fails
  the check.
- `just check-markers` checks the requirement markers (a `#S<n>` fragment names a declared scenario or
  path; `@implements_req` never has one; see "Scenario and path markers" in the project guidelines):
  every in-force, non-exempt SwRS has an
  `@implements_req` in a source directory; a marker block (markers with no code line between them)
  names at most 3 requirement IDs; a companion marker file (`*.markers.ts`, or any file under `src/`
  or `test/` with a `// Companion of: <path>` line) names an existing host, marks only existing
  requirements, and writes each marker line as `// @tests_req <ID> — <scenario>` (or
  `@implements_req … — <code point>`), the name being found in the host or its folder. The blocks
  and companion lines that were already wrong are in `scripts/marker-baseline.json` and may only
  shrink; when one shrinks, lower its entry with `node scripts/check-marker-companions.mjs --update`
  (the check says so). Never add a file to the baseline. See "Marker placement" in
  `requirements/guidelines/project.guidelines.md`.
- Benches: which marker a test carries depends on where it runs, a convention of the Studio (okfreq
  only counts markers by verb). `@tests_req <StRS-ID>#S<n>` is a path walked on the simulated VS Code host,
  run on every pull request; `@accepts_req <StRS-ID>#S<n>` is a path walked end to end in real
  VS Code under `test/integration/`, run on pushes to `main`. The only exceptions are the StRS of the
  release (DELIV-002), the site (DELIV-003), the CFM specification pages (DELIV-004), the built VSIX (TRUST-006) and the Studio embedded in a web
  application (EMBED-001, walked in Chromium), whose `@accepts_req` sits on the test closest to that
  product under `test/build`, `test/security`, `test/site`, `test/core`, `test/host-web` or
  `test/embed`. The paths of EMBED-001 are walked on the test page of `test/host-web`, which carries
  their `@tests_req` too, and on the packed package in the sample application under `test/embed`.
  The use case walks on the simulated VS Code host are in `test/walks/` (`npm run test:walks`): see
  "Benches" in `requirements/guidelines/project.guidelines.md` for their rule.
  `just check-markers` fails an `@accepts_req` elsewhere, one on a SwRS, and a `@tests_req StRS-...`
  under `test/integration/`. It also fails a `@tests_req` or `@accepts_req` that has no `#S<n>` on a
  requirement that declares `scenarios:` (such a marker needs a fragment), one that has a fragment on
  a requirement that declares none (such a marker has none), and a fragment that names an undeclared
  id. A `@tests_req <SwRS-ID>#S<n>` names the scenario it checks.
- `just requirements-lint` fails a use case path with no `@tests_req` or no `@accepts_req` (unless the use
  case is waived), a use case that declares no path and a behaviour scenario with no `@tests_req` (unless
  the behaviour is exempt from markers): `scripts/check_scenario_coverage.py` reads them from the trace of
  the markers.
- `just check-settings` fails when the `contributes.configuration` of `package.json` differs from
  what the settings registry generates (see "Add a setting").

### Inside the core

- The renderer (`src/core/render/mystRenderer.ts`) is an ordered list of named passes:
  `TREE_PASSES` on the parsed MyST tree, then `HTML_PASSES` on the produced HTML. Each pass lives
  in a module of its theme (`mystBlockTransforms.ts`, `mystInlineTransforms.ts`,
  `mystContextTags.ts`, `mystTables.ts`, `mystNormalize.ts`, ...). The order is part of the
  output: add a pass at the place it must run. `normalizeNode` dispatches on the node kind through
  the `NODE_RULES` table of `mystNormalize.ts`.
- The frontmatter is split by job in `src/core/frontmatter/`: `frontmatterParse.ts` (find and
  parse the block), `frontmatterValidate.ts` (schema fields), `frontmatterSerialize.ts` (the text
  patches of the properties editor) and `okfFrontmatter.ts` (schema discovery and the analysis,
  which reads schema files only through the `SchemaFiles` port).
- The page stylesheet is built in TypeScript: `src/core/preview/previewStyles.ts` concatenates the
  per-feature modules of `src/core/preview/styles/` in cascade order. The modules stay TypeScript
  strings, not `.css` files, because the unit, visual and integration suites import the stylesheet
  from the compiled `out/` tree, where a `.css` import would not resolve.

### Extension points

Four registries hold what used to be spread over many files. Each keeps the pure data in `core`
and the code that needs the page or a host in its own layer.

**Add a palette action** (a button of the edition palette, an entry of the `/` menu):

1. Add its descriptor to `PALETTE_ACTIONS` in `src/core/palette/paletteActions.ts`, at the place
   it should show: label, icon, group, modes (`strict` shows in every mode, `gfm` in GFM and MyST,
   `myst` in MyST only), scopes, and the optional shortcut, popover, panel, host list or dialog and
   `/` menu data (`slash`: aliases, variants, `menuOnly`).
2. A new icon goes in `PALETTE_ICONS` (`src/core/palette/paletteIcons.ts`); the descriptor's
   `icon` must name one.
3. Add its handler to `handlers` in `createEditActions` (`src/page/modules/editActions.ts`):
   `apply` returns the text edit; `available`, `explain`, `current`, `validateColor` and computed
   `options` are optional; the edit functions live in the subject modules next to it
   (`inlineEditActions.ts`, `blockEditActions.ts`, `linkEditActions.ts`, `tableEditActions.ts`,
   `colourEditActions.ts`). TypeScript refuses a descriptor without a handler and the reverse.
4. The palette and the `/` menu pick the action up from the registry; nothing else to wire. Test
   the edit in `test/page/modules/editActions.test.ts`.

**Add a MyST directive plug-in** (a directive that needs more than what the MyST writer does):

1. Create `src/core/directives/<name>.ts` exporting a `MystDirectiveDescriptor`
   (`src/core/directives/directive.ts`): the directive `names`, the `render` pass on the parsed
   `mystDirective` node (helpers in `src/core/render/mystNode.ts`), the sanitizer `attributes`
   rules of the HTML attributes the pass writes (`data-*` attributes only: the registry refuses
   any other name), the `style` rules of its output and the
   `paletteActions` that insert it (ids of `PALETTE_ACTIONS`).
2. Register it in `MYST_DIRECTIVES` (`src/core/directives/registry.ts`). The renderer runs the pass
   for every directive of those names and the sanitizer applies the attribute rules.
3. Place its stylesheet with `${directiveStyle("<id>")}` in
   `src/core/preview/styles/contentBlockStyles.ts`, where the rules belong in the cascade.
4. Test the plug-in in `test/core/directives/` and its rendering in `test/core/render/`
   (`mystFeatures.test.ts`, or `mystPaletteRendering.test.ts` for what the palette inserts).

**Add a setting**:

1. Add it to its section table in `src/core/configuration/settingsRegistry.ts`
   (`PREVIEW_SETTINGS`, `EDITING_SETTINGS`, …; a new section also needs an entry in
   `SETTING_CATEGORIES`): the `package.json` schema fields in the order they are written (`type`,
   `enum`, `enumDescriptions`, `default`, `minimum`, `maximum`, `step`, `markdownDescription`,
   `order`), and `normalize`, which turns the stored value into the value the core uses. A setting
   the page needs at startup is a `startupSetting` (the content patch then compares it) and one it
   also follows while open a `liveSetting`; both give the page's `read` of the boot context entry.
   A `liveSetting` still needs its own update message: add it to `src/core/protocol/hostToPage.ts`,
   post it from the session when the setting changes (as `postShowComments` does for
   `preview.showComments`) and handle it in `src/page/features/hostHandlers.ts`.
2. Run `just generate-settings`: it writes the `contributes.configuration` of `package.json`, which
   is never edited by hand (`just check-settings` fails otherwise).
3. Read it on the host with `readSettings` (or the section module, `previewConfiguration.ts`, …),
   which also types it. Boot settings (the `startupSetting` and `liveSetting` entries of
   `PREVIEW_SETTINGS`) reach the page at startup without more code: the host writes
   `previewBootSettings(configuration)` and the page reads `readPreviewBootSettings(context)`.

**Add a message** (between the page and the host; both sides use the typed router of
`src/core/protocol/router.ts`, one handler per type):

1. Page to host: add its interface to the `PageToHostMessage` union and its payload validator to
   `PAGE_TO_HOST_VALIDATORS` in `src/core/protocol/pageToHost.ts`. The envelope (document id,
   revision, request) is checked before the validator runs. The table is typed by the union, so a
   type without a validator does not compile.
2. Host to page: add its interface to the `HostToPageMessage` union and its rule to the table in
   `createHostMessageFilter` (`src/core/protocol/hostToPage.ts`): the addressing (`render`,
   `document` or `own-id`) and, when the page must refuse some payloads, a validator. The filter
   only matches the message to the page and checks its payload; it cannot tell whether the host
   had a reason to send it.
3. Give a page-to-host message its gate in `PAGE_MESSAGE_GATES` (`src/session/pageMessages.ts`),
   the rule that drops a stale message before its handler runs, and its handler with
   `router.on(type, …)` in the `register` method of the session feature controller that owns it
   (`src/session/features/`). The page posts it through its `PageHost`.
4. Register the handler of a host-to-page message with `hostMessages.on(type, …)` in the page
   feature that owns it, or in `src/page/features/hostHandlers.ts` for the runtime's own features.
   The host sends it with `preview.postToPage(…)`.
5. Test the validator or the filter rule in `test/core/protocol/` (`pageToHost.test.ts`,
   `hostToPage.test.ts`). `test/session/previewManager.test.ts` checks that every page-to-host
   type has exactly one handler and pins their count: raise it by one. `tsc` refuses a page-to-host
   type without a gate or a validator, and a host-to-page type without a filter rule. Run
   `npx tsc -p .` and `npm run test:unit`.

### The theme of a page

The page paints with `--studio-*` tokens (`THEME_TOKEN_NAMES` in `src/core/preview/themeTokens.ts`),
never with a `--vscode-*` variable. In VS Code the stylesheet maps each token to the variable of the
same name (`:root, body`, the lowest specificity). A host that is not VS Code (a resolver in inline
mode, `src/core/preview/standalonePage.ts`) sets no such variable, so the builder gives the page the
theme itself, and the contract is:

- `STANDALONE_THEMES` holds the light and the dark token set, typed so that a missing name fails the
  compile, in the colours of Default Light Modern and Default Dark Modern (`test/visual/themes.ts` is
  the reference).
- In inline mode only, `withStandaloneTheme` (`src/core/preview/standaloneTheme.ts`) writes both sets in
  one `<style nonce data-studio-theme-tokens>` element, under `body.vscode-light` and
  `body.vscode-dark`, and puts the class of the host's theme kind on `body` (VS Code kinds 2 and 3 are
  dark, the others light). The element is not in `preview.css`, which every page shares, and a page of
  VS Code has neither the element nor the class. The page has no `style` attribute: the policy allows
  styles by nonce only.
- A `themeChanged` message makes the page swap that class (`applyTheme` in
  `src/page/features/themeMode.ts`): one class change, with no reload. The figures already watch the
  `class` of `body`, so they draw again in the new theme.
- Specificity decides who wins: the class sets (`body.vscode-dark`, 0,1,1) beat the mapping
  (0,0,1) and lose to the forced Dark, White and Cream modes (`html[data-sphinx-preview-theme-mode]
  body`, 0,1,2), which stay on top; "Current" shows the host's theme.
- The theme is not part of the content-patch shell key (`src/core/preview/contentPatch.ts` ignores the
  theme element and the theme class), so a render built for another theme kind is still patched in
  place.

When a token is added to `THEME_TOKEN_NAMES`, give it a value in both standalone sets.

## Checks

[How we test](docs/how-we-test.md) explains each test level and the requirement it proves.

Run `just check` once before the push, on the rebased head:

```bash
just check
```

The longer targets below are available, not required, when the pull request CI is green at the same
commit, which counts as `just preflight` ([constitution](.agents/constitution.md), section 4). The
version pull request of a release is the exception: it keeps its local `just preflight` (see "How to
Release").

```bash
just sphinx-check
just security-scan
just e2e
just site
just preflight
just package
```

`just check` runs its steps at the same time (`scripts/run-steps.sh`): `format` first and alone, since it
rewrites the justfile, then the type checks, the browser build, `compile`, the layout, marker, settings and requirements
checks, `check-secrets` (detect-secrets on the working tree, the untracked files that git does not ignore
included, judged against `.secrets.baseline`; `ci-static` leaves it to the `security` job) and `just
release-tests` together, and `unit` and `security` as soon as `compile` has passed. Each step writes its output to `out/reports/check/<step>.log`, so nothing from two steps is
mixed on the console. The console shows one `check: <step> passed (<s> s)` line per finished step, then a
summary with the time of each step and the total, then `check: passed`.

The unit tests that open the embedded Studio in Chromium load the web host from `out/embed/host/`. When that folder
exists, `unit` (in `just check`, or `just unit` alone) first runs `npm run bundle` and `npm run bundle:web-host`,
so those tests never load a page older than the sources; a failed build fails `unit` and no test runs. This adds the
time of the two builds, which write every output again on each run: about 6 seconds to 2 minutes on Windows,
depending on the machine and its load. Without that folder nothing is built, nothing is added, and those tests are
skipped and left to CI.

To read a failure, look at the line `check: <step> FAILED (<s> s), log: out/reports/check/<step>.log`:
the whole log of that step follows it, between `check: ---- begin <step> log ----` and `check: ---- end
<step> log ----`. The other steps still run to their end, so one run lists every failure, and a step that
needed a failed one (`unit` and `security` after a failed `compile`) is reported `not run
(compile failed)`. The last line is `check: FAILED (<steps>)` and the exit status is 1. To run one step
alone, run it as a target: `just unit`. `just release-tests` needs pytest-xdist, which `just dev`
installs. `Ctrl+C` stops the process tree of every running step. In `unit`, `security`
and `clip-kit-test`, a test file still running after 30 minutes is stopped with every process it
started and named in the log; the other files run to their end.

The full integration and screenshot campaigns require a local VS Code installation and the
Playwright browser runtime. They can be run with `just integration`, `just visual`, and `just e2e`.
Generated reports are stored under `out/reports/`; the README-derived Pages tree is stored under
`out/site/`. `just preflight` runs every stage and returns a failure if any stage fails.
On macOS a locked screen stops `ci-integration` and `ci-acceptance` at once (exit code 3) and
`preflight` skips report and gallery.

On macOS the real VS Code window tests use `/Applications/Visual Studio Code.app` when it exists
(CI downloads the current stable build); set `STUDIO_VSCODE_EXECUTABLE` to the `Contents/MacOS/Code`
binary of another build to run them there. They need an unlocked session: each test window must
become the active window once, or VS Code sees no focused editor and undo, cursor commands and
typed keys reach nothing. macOS keeps a newly launched app in the background while you work in
another app, so each test window (the trusted, untrusted and scroll-sync suites, the reload
campaign and the acceptance windows that take real input) is first brought to the front, and the
run waits until VS Code reports the window focused; on a locked screen it fails at once with the
window state instead of timing out later.
Losing the focus afterwards, for example by switching to another app, does not affect the run.
Bringing a window to the front goes through System Events, so the first run asks once per app
(each VS Code build, and the terminal or editor that runs `npm`) to allow it under System Settings >
Privacy & Security > Automation; allow it, or the run fails with a message that names the
permission.

CI runs the same stages as parallel jobs, each calling one target after `just dev-ci`:
`just ci-static` (`check-no-merge-commits` against the target branch, justfile format, `check`, `audit`, `sphinx-check`,
`requirements-report`) and `just ci-static windows` (the same, without
`requirements-lint`, `audit` and `requirements-report`, which give the same result on every OS). CI shares each of the two
between two jobs: `just ci-static checks` (the job `static`) runs everything but the step `unit`, and `just ci-static unit`
(the job `static-unit`) runs `unit` with the steps it needs; `just ci-static windows-checks` and
`just ci-static windows-unit` do the same in the jobs `static-windows` and `static-windows-unit`. `unit` alone is kept with
`STUDIO_STEPS_ONLY` of `scripts/run-steps.sh`, which refuses a name that is not a step of the run,
`just ci-security` (the job `security`, after `just dev-ci security`: `security-scan`, which packages
the VSIX and runs gitleaks),
`just ci-visual 1` to `just ci-visual 4` (the jobs `visual`, `visual-2`, `visual-3` and `visual-4`, one of the four parts of the screenshot
campaign each, in parallel; `just ci-visual` runs the four parts one after the other, then merges them),
`just ci-equality 1` to `just ci-equality 4` (the four shards of the job `equality`: the edit equality tests on one
shard of their documents each; `just ci-equality` runs them all, and renders no visual fixture),
`just ci-viewer-graph`, `just ci-integration 1`, `2` and `3` (the legs `integration (1)`,
`integration (2)` and `integration (3)`, one part of the real VS Code suites each, in parallel; `just ci-integration`
runs the three parts one after the other), `just ci-acceptance <group>` (the `acceptance` job,
one shard per e2e group that has an acceptance file), `just ci-stress [REPEAT] [SHARD]` (the legs
`stress (1)` and `stress (2)`, which share the scenarios and never their rounds), then `just ci-report`
(first merges the four visual parts into one run manifest, index and machine-check report, merges the
three integration parts into one manifest (`scripts/merge-integration-parts.mjs`), then merges the visual,
integration and acceptance outputs into the review index, `out/reports/e2e/e2e-manifest.json` and
`out/reports/acceptance/acceptance-manifest.json`; it fails when a visual part, a stage manifest, or
the manifest of an acceptance group, is missing or failed) and `just ci-gallery` (gallery and site
from the existing outputs, no E2E re-run).
On a pull request, CI runs only the simulated tests and the security scan, which make up the
required `checks` job: `ci-security`,
`ci-static` (in the four jobs above), `ci-equality`, `ci-visual` (in four jobs:
Playwright/Chromium against a mock host, and in part 1 then the page tests that need Chromium, run
with `STUDIO_REQUIRE_CHROMIUM=1` so that a Chromium that cannot start fails them; the `static` jobs
have no Chromium and skip those tests; their report is under `out/reports/breakout/`. The page tests of the
`.puml` diagrams, long ones, run with Chromium required in part 2 (`test:breakout-2`, report under
`out/reports/breakout-2/`). The table and
code block breakout width tests assert the widths and the owner's verdicts on Windows, the
reference, and are report-only on Linux CI: they print the widths and the verdicts and name each
difference from Windows, and never fail on one. The tests of the aligned-float layout, of the style
cost of one comment and of the selected text of a scroll assert wherever Chromium runs; in part 3 then
the use case walks of `test/walks/`, with Chromium required too, report under `out/reports/walks/`; in part 4
then the page tests of the PlantUML element pick, ties and diagrams drawn by the host, with Chromium
required (`test:breakout-4`, report under `out/reports/breakout-4/`)),
`ci-viewer-graph` (the browser tests of the site, in a job of their own so that the visual jobs keep their
time budget: they write the requirements chunks (`just requirements-chunks`) and check in
Chromium, in pinned fonts, the requirements pages written from them (the home figures and table,
the use case map, Play, History and the search) at 1280, 800 and 390 px; it also runs the tests of the real
chunks (`chunks.test.ts`) and the tests of the okfreq chunks step (`okfreqChunks.test.ts`: okfreq on scratch
requirements bundles, with the arguments of the `requirements-chunks` recipe, in Python Playwright's Chromium);
the same target runs the gallery link, video gallery and CFM specification page tests in Chromium; it builds the web host bundles first, for the pictures of the specification's examples) and
`just ci-report visual`, which reports the real VS Code
stages as skipped.
On a pull request, `visual`, `visual-2`, `visual-3`, `visual-4` and `report` run only when it changes a path of
`scripts/visual-scope-paths.txt`, the paths the visual stage reads. `equality` runs then too, and when
it changes a path of `scripts/equality-scope-paths.txt`, the shipped documents the edit equality tests
edit. The job `visual-scope` runs `just ci-visual-scope`, which gives both verdicts: when no changed path
is in either list the six jobs are skipped, when only the second list matches `equality` runs alone and
the five others are skipped, and `checks` accepts both. A push to `main` and a dispatch always run them,
and a change to the visual jobs themselves is proved with `gh workflow run ci.yml --ref <branch>`.
The real VS Code window jobs (the three `ci-integration` parts, the `ci-acceptance` shards,
the two `ci-stress` shards and the `ci-perf` job, `perf`) are heavy, so they run on every push to
`main` and never on a pull request. On a branch, start them with
`gh workflow run ci.yml --ref <branch> -f heavy=true` (the gallery and site artifact,
`studio-site-attempt-<n>`, are built too when `integration` and `report` succeed; `-f gallery=false`
skips them, for example in a stress loop), or with "Run workflow" in the Actions tab. Run them, or
`npm run test:integration` and `npm run test:acceptance` locally, before merging a change to the
extension host, the webview or the real-window tests.
On a push to `main` that changes the package version (a release), the `release-check` job detects
the change, and the release is tagged only when the four heavy jobs (`integration`, every
`acceptance` shard, `stress` and `perf`, the three legs of `integration` and the two of `stress` included) succeed (see "Releases" below).
The acceptance tests (`test/integration/acceptance/`) walk main paths of the use cases in real
VS Code, one window per file: trusted, Restricted Mode, or one with the built VSIX installed (into a
fresh extensions folder, beside an empty development extension). `npm run test:acceptance` runs them all (`-- --group <id>` for one e2e group of
`test/shared/e2eGroups.ts`), and each group writes
`out/reports/acceptance/<group>/acceptance-manifest.json`. `just ci-acceptance [GROUP]` starts the
stage over: it first removes the earlier acceptance manifests, those of the other groups too.
The walks of PlantUML with the JAR (`test/walks/diagrams.test.ts` and
`test/integration/acceptance/diagrams.acceptance.ts`) run the `plantuml.jar` that
`STUDIO_PLANTUML_JAR` names, else the one of Ubuntu's `plantuml` package
(`/usr/share/plantuml/plantuml.jar`), with the Java of `JAVA_HOME`, else `java` of the PATH. They
download nothing. Where there is no JAR they are skipped, saying why, except in CI (`CI` set), where
they fail. In CI the `diagrams` shard of `acceptance` installs the package with
`just dev-ci plantuml`; the visual jobs have it already.
A flake that only shows in the real window can be hunted with the `toc-loop` job, a repro tool that
never gates a merge and never runs on its own:
`gh workflow run ci.yml --ref <branch> -f toc_loop=30 [-f toc_delay_ms=300]` repeats the `toc`
scenario in one trusted window (`just ci-toc-loop`, at most 40 rounds, launch deadline 30 minutes,
step timeout 35). `toc_delay_ms` (0 to 2000) injects a random pause around the edit toggle and
after a host theme change. Failed rounds are counted, not fatal, and the job is red if any failed;
`out/reports/e2e/toc-loop-summary.json` is rewritten after each round.
`just preflight` calls these targets in sequence. Each stage records its own start time and they share
a run id, so `just ci-visual`, `just ci-viewer-graph`, `just ci-integration [PART]`, `just ci-acceptance`
and `just ci-report` also work one by one; `just clean` starts a fresh campaign. The four visual
parts are the exception: without a pinned `STUDIO_E2E_RUN_ID`, `just ci-report` refuses a visual
stage whose parts ran one by one, so that an older part never passes beside a newer one; run
`just ci-visual` with no part. `just dev-ci` is for CI machines only: `npm ci` replaces
`node_modules`.

In the real-window tests, a cleanup that clicks or waits on the page (put edit mode or the width
mode back, close an editor) goes through `withCleanup(body, cleanup, label)` of
`test/shared/finallyCleanup.ts`, not a `finally`: when the body failed, its own error is the one
reported and the cleanup's error is only logged; when the body passed, a failed cleanup fails the
test. Older `finally` blocks remain; new and changed code follows this form.

The focused site and gallery commands are:

```bash
just gallery
just site
```

`just gallery` runs the complete E2E campaign and copies the three selected real-input captures
into `images/`. It also runs `scripts/generate-readme-images.py`, which uses Pillow to derive the
compact install, feature, and theme images under `images/readme/` from passing visual and real VS
Code captures. It only overwrites those selected and derived filenames plus `images/gallery.json`;
unrelated manual images and future video assets remain untouched. `just site` builds the E2E
evidence, gallery, and static Pages tree. The published `out/site/gallery.html` includes every
screenshot recursively from `out/reports/e2e/screenshots/`, not just the README selections. Each
caption shows the sidecar summary. Selecting an image opens the full sidecar on the left and the
image on the right; on narrow screens the sidecar appears above the image. Each screenshot has its
own URL, `gallery.html#<capture id>`, which opens it directly, and Back and Forward step through
the screenshots seen. The capture id is the path below the screenshot root without the file
extension, with `visual/` dropped (the scenario id, plus `--<step>`) and the run folder of a
real-window capture dropped (the registry id `<group>/rNN-<slug>`), so it stays the same from one
CI run to the next; when two captures share an id, only the first in name order keeps it and the
others take their full path. Historical captures remain visible with their original metadata and
are not certified as part of the latest passing campaign. `out/site/videos.html` ("Videos" in the
site navigation) lists the presentation video and every feature clip that has a WebM, each with its
poster; no video byte loads before a click, which plays that video.

`just site`, `just site-assemble` and `just ci-gallery` first write the requirements chunks
(`just requirements-chunks`: `okfreq generate-report requirements --html-chunks out/requirements-chunks
--folder-links --require-diagrams`, in `out/requirements-chunks/` and not under `out/reports/`, which
the site copies whole), and the published `out/site/requirements/` ("Requirements" in the site
navigation) is those chunks in the frame of the site, written by `test/site/requirementsSite/`.
okfreq writes every page body: the home (the three layers, the areas, the chain from use case to
test, one real requirement as an example, which `report_example` of `requirements/config.yml` chooses,
and the figures: ten cards and the table per area, the 13
requirement scopes with `delivery` apart from the product areas), an area page, a use case page (its
diagram, its map and its paths with the files that test or accept each one, with a "waived" badge and, under both
"Tested by" and "Accepted by", the waiver and its reason when the StRS has an acceptance waiver; okfreq reads the
waiver in the project's `strs_test_coverage_mode`, `linked-swrs-and-acceptance-paths`) and a behaviour page (its scenarios with their tests, an untested
one marked "missing", and the files that implement and test it). It also writes the stylesheet
`viewer.css`, the script `viewer.js` (History, the search, Play) and the search index. The wrapper adds
what is the site's: the waiver of a waived path under "Tested by" (okfreq writes it under "Accepted by"
only), the head and the share tags of each page, the site header with the breadcrumb,
History and Search, the footer, the cream settings `--okfreq-*` of `site.css` (generated from
`test/site/siteTheme.ts`, never copied by hand), the title of the project on the home (the chunks name
it after the folder), the pictures `requirements/og/*.png` and the redirect of the old address
`out/site/requirements.html`. A page is the folder `requirements/<area>/<requirement id>/`; a retired
requirement has no page and shows behind the History button. The diagrams are drawn by okfreq in Python
Playwright's Chromium (`just dev` installs it): a diagram that cannot be drawn stops the chunks run. A
missing chunks folder, a file that is not an okfreq report manifest, or a manifest in a format other than 1,
stops the site build with a message (the former viewer built a home saying the report was not generated). The pages are cream
only, with no dark mode. The wrapper's tests are in `test/site/requirementsSite/` (on a hand-written
chunks folder, in `just check`; on the real chunks in `chunks.test.ts`, which skips in `just check`, where no chunks are
written, and runs in the job `viewer-graph`, where `STUDIO_REQUIRE_REQUIREMENTS_REPORT=1` makes their absence a failure;
and on okfreq's own step in `okfreqChunks.test.ts`, which runs okfreq on scratch requirements bundles, and so runs
where `just dev` installed the requirements group and Python Playwright's Chromium, and skips with a message
naming what is missing elsewhere, unless `STUDIO_REQUIRE_CHROMIUM=1`, as in `viewer-graph`) and in
`test/site/siteLayout.browser.test.ts`.

The shared logo source is [images/logo.svg](images/logo.svg).
After editing it, run `fnm exec -- npm run logo:generate` to regenerate the PNG used by the README
and VS Code Marketplace, and the Sphinx favicon. Chromium must be installed through `just dev`.
The generated site uses the SVG directly for its header and favicon.

The static-site URL tests cover rendered Markdown documents, the repository's `out/reports/` path,
copied assets with query and fragment suffixes, and absolute URLs. The site publisher maps local
report artifacts into the published `reports/` tree without relativizing external URLs.

The E2E review index is only passed when the visual and integration artifacts share the current
campaign UUID, start time, and command. A failed `review:begin` stops `test:e2e`; stale visual
manifests cannot certify a later run. `just ci-report` holds the manifest of each acceptance group
to the campaign of the visual stage too: both started less than two hours apart, or in the same CI
run.

### Mutation testing of src/core

`just mutation-core [SAMPLE]` runs a mutation campaign (StrykerJS 10.1.1, a pinned devDependency) on `src/core` against the `test/core` unit tests. It is a manual campaign, not part of `just check`, `just preflight` or CI: the whole of `src/core` takes days, so run it in the background and give it a sample, comma-separated globs of `src/core` files (or the environment variable `STUDIO_MUTATION_FILES`), for example `just mutation-core "src/core/find/**/*.ts"`.

The target compiles, runs the checker self-test (it stops there when the TypeScript 7 check cannot work), runs the core phase (`scripts/stryker.config.mjs`), then the others phase (`scripts/stryker.others.config.mjs`: only the holes of the core phase, against the tests of the other layers), then writes `out/reports/mutation/summary.md` and `summary.json` with `scripts/mutation-report.mjs`: score per sub-folder and per SwRS, tests that kill nothing, a greedy set of redundant tests, tests not judged, holes with a label, and test files left out. The Stryker plugins are in `scripts/mutation/`: a `node:test` runner (stable test IDs, per-test coverage), a TypeScript 7 checker through `typescript/sync` (the stock checker cannot run on TypeScript 7; `just check` runs its self-test, so a TypeScript upgrade that breaks it fails there), and an ignorer for message strings. Stryker's sandbox is `.stryker-tmp/` (git-ignored).

Run `just mutation-core` on an otherwise idle machine: its initial dry run executes every `test/core` file, whatever the sample, and its limit is 30 minutes (`dryRunTimeoutMinutes`).

Under the mutation runner, some tests behave differently: a `todo` test is not run, and the processor-time limits of `test/shared/hostileInputs.ts` do not apply, because instrumented code is much slower.

### Rules of a pruning campaign

A pruning campaign removes the useless tests of `src/core` with no loss of safety. Whoever runs it
follows these rules. The maintainer may change any of them; a gap found in them is reported, with a
proposed improvement, before the campaign starts.

**Which test is a candidate.** The report of `just mutation-core` decides:

| The report says | Candidate for removal |
| --- | --- |
| The test kills nothing ("Tests that kill nothing") | yes |
| The test is redundant ("Redundant tests"): other tests kill every mutant it kills | never: a focused test stays even when a broad test kills the same mutants |
| The test is not judged ("Tests not judged"), for example because it only reaches code that runs when its file loads | never |

A test is removed only if it kills no mutant. No redundant test is ever removed.

A sample never decides a removal: run the whole sub-folder, for example
`just mutation-core "src/core/find/**/*.ts"`. The report still calls that run a sample, because it
leaves out the other sub-folders; for this rule it is a whole run.

A test is judged "kills no mutant" in the run of its own sub-folder. Before any removal, also run the
test files of the other sub-folders that import the candidate's modules (the source files those tests
reach) with `just mutation-core "<files>"`, and keep the candidate if it kills a mutant there.

A test that reaches a mutant the report counts as timed out stays: the timeout holds the score, so the
test is not useless.

**Which test stays, even when it is a candidate.**

- A regression test (a bug, a change request, a stability fix) and a boundary test (a cap, a limit, an
  exact value, an edge).
- A test that carries `@tests_req`, unless a test that stays carries the same SwRS in the same commit.
  `just requirements-update` must then show no loss: no SwRS goes from tested to not tested.

**Merging near-duplicates.** Merging stays allowed when it keeps every assertion: the merged test keeps
the intent of each one, for example as a table with one row per input. A merge never removes an
assertion, so it never counts as removing a redundant test.

**How far the figures may fall.** Measure the mutation score (column "score" of "Score per sub-folder
of src/core") and the coverage of each touched sub-folder before and after, with the same command:

| Mutation score of the sub-folder before the campaign | Limit |
| --- | --- |
| Under 80 % | No fall at all, of the score or of the coverage. The campaign only adds tests there. |
| 80 % or more | The score and the coverage each fall by at most 1 point, and never under 80 % without the maintainer's agreement. |

No command measures the coverage of `src/core` today: the plan of the campaign says how it is
measured, and the maintainer agrees to it before the first removal.

**Commands.**

| Command | Use |
| --- | --- |
| `just mutation-core [SAMPLE]` | The measure before and after. It can take hours: run it in the background. |
| `just check-markers` | The requirement markers still follow their rules. |
| `just requirements-update` | Refreshes the generated coverage of the requirements; read its diff for a loss. |
| `just check` | The project's checks, after each group of removals. |

### Preview performance probe

The probe measures the live preview on a large generated chapter (about 99 KB, 80 sections,
80 links, 8 Mermaid diagrams, see `test/probe/largeChapter.ts`). Run it before and after a change to the
webview runtime, the content patch or the edit lock, and compare the JSON reports.

```bash
npm run probe
```

It runs without a VS Code window: it builds the real preview page, opens it in headless Chromium
with a stub host and writes `out/reports/probe/preview-probe.json`. It reports the page size, the
script time of each scroll frame (normal CPU and four times slower), the page loads, the Mermaid
redraws and the content blocks rebuilt while ten characters are typed as content patches, and
whether an open inline editor survives a theme change and the Mermaid redraw. The first page is
loaded as VS Code's webview loader shows it (every link without a title gets its address as
title). With `--check` (the npm script passes it), it exits with an error when a scroll frame's
95th percentile goes over 4 ms, a page reloads while typing, typing redraws a diagram or rebuilds
another block than the typed one, or the open editor is lost.

The real-window probe measures the same in VS Code: `webview.html` assignments while typing in the
text editor, scroll frames of the webview, and an open editor through a save, a colour theme change
and the Mermaid redraw. It writes `out/reports/probe/window-probe.json` and asserts only what it
needs to run:

```bash
STUDIO_REAL_INPUT_SCENARIO=probe npm run test:integration -- --trusted-only
```

A second real-window measure covers comments on a large document (issue 547): a generated review
document with 22 tables, 11 images and 9 comment threads (`test/probe/perf547Document.ts`). It drags
over running text and across table cells with the mouse, creates comments from the Comment button,
and writes `out/reports/probe/perf-547.json`: every sample and the median of `selectionRelease` and
`commentCreate`, the number of elements a comment creation restyles, and the longest main-thread
task of each drag and release. The comment author setting stays empty and the fixture folder is its
own Git repository (a local `user.name`, no commit), so the report also holds `authorWait`: how long
each comment write waited for the Git user name. A Node step then adds `threadIndex`
(`test/probe/perf547ThreadIndex.ts`): the time of `createDocumentIndex` and of `reanchorThreads` on
that document and on one four times as large with 36 threads, all anchored, measured outside VS
Code. The scenario itself sets no limit; the KPIs below do.

### Performance KPIs

Two paths of that scenario have a maximum on the CI runner (SwRS-MDOKFSTUDIO-REVIEW-051):
`comment-selection` (the mouse release to the Comment button shown) and `comment-create` (the click
on Save to the new highlight drawn). They are listed with their maximums in
`test/shared/perfKpi.ts` (`PERF_KPIS`). A KPI score is the median in ms of the samples of all three
launches pooled, and its ratio is that median over the maximum (1 or less is met).

```bash
just perf-kpi           # your machine (Linux, macOS, Windows): compare with the CI maximums
just ci-perf            # as CI: three launches, then fail when a median is over its maximum
just ci-perf compare    # the same, the maximums are printed but not enforced; what preflight runs
```

`just perf-kpi` is the local comparison: it runs `just ci-perf compare`, so it measures the same
campaign as CI, then ends with `perf-kpi: done`, or with `perf-kpi: FAILED` and exit code 1 when a
launch or the measure failed. A score over its maximum never fails it. It opens real VS Code
windows; on a locked screen that it can detect, it stops with exit code 3 before any launch.

`just ci-perf` makes the three launches with `node out/test/integration/run-tests.js --perf-only
--launch <1|2|3>` (the launch's own files go under `out/reports/perf/runs/launch-<k>/`, so the
campaign of `out/reports/e2e/` is left alone), copies each `perf-547.json` to
`out/reports/perf/runs/run-<k>.json`, adds the thread index, then runs
`test/integration/perfKpiCampaign.ts`, which writes `out/reports/perf/kpi.json` and `kpi.md`. Only
the CI runner (ubuntu-latest, virtual screen) judges: another machine compares, and a slower one
reading `OVER (CI maximum)` is not a failure.

CI runs it as the job `perf` on every push to `main` and on a dispatch with `heavy=true`; the red of
a maximum blocks the tag of a version change, never a merge. To measure once on a branch, dispatch
a heavy run: `gh workflow run ci.yml --ref <branch> -f heavy=true`.

The published site's Performance page shows the scores of the latest heavy run (`performance.html`,
built by `test/site/perfPage.ts` from the `perf/kpi.json` of the merged reports).

To set or move a maximum, run the `perf` job at least three times on the commit that holds the
change under measure, from a branch carrying a temporary boolean `workflow_dispatch` input (for
example `perf_calibrate`) that the `if` of the `perf` job also accepts, and that is removed again
once the maximums are written (the maximum is twice the pooled median, rounded up to the next 10
ms), then
`node out/test/integration/perfKpiCampaign.js calibrate <kpi.json> <kpi.json> <kpi.json>` over the
`kpi.json` of the three runs prints the run medians, the proposed maximum, its margin over the pooled
median and its headroom over the slowest run. Write the numbers in `PERF_KPIS` and in the two
scenarios of SwRS-MDOKFSTUDIO-REVIEW-051 in the same pull request, with the run ids, the medians and
the CPU model in the comment of `PERF_KPIS`; a test fails when the two differ. While a KPI has
`maximumMs: null` the job fails on it. The job and step timeouts (13 and 11 minutes) come from the
same three runs, from the slowest healthy job and step.

### Performance campaign

`just perf-campaign` measures a checkout on very complex documents, so that a change can be compared
before and after. It replays the campaign of the
[performance analysis of 2026-12-11](docs/performance/2026-12-11-performance-analysis.md). It is
manual, in no CI job, and not in `check` or `preflight`. A figure over its threshold never fails it:
the exit code is 1 when a launch or a measure fails, or when a KPI the run asked for has no sample.

The documents are generated, with a fixed seed, by `test/probe/perfComplexDocument.ts`: two mixed
documents of about 500 kB and 2 MB (chapters of prose, tables, nested admonitions, grids and
tab-sets, Mermaid, PlantUML, Vega-Lite and draw.io diagrams, includes, images and comment threads),
and three 2 MB variants with one factor each: `diagrams`, `nesting` and `comments`. A sixth document,
`references`, is the 500 kB mix plus, in each tenth section, a labelled section, a `{ref}`, a
footnote, a link definition and a numbered figure: the constructs that send a whole document to the
full render. It runs only when it is named. A seventh document, `chunks`, is about 2 MB of prose in
short sections, which the preview cuts into 400 render chunks, with no diagram, include, image or
comment thread. It is there for one slowdown of very large documents: the render caches once held 256
entries, and past them each keystroke rendered the whole document (seconds at 400 chunks). They now
keep every chunk of the document rendered last; no other document has more than 160 chunks, so none
would show that slowdown coming back. The header of the file gives the counts of each, and the unit
test pins the SHA-256 of all seven. PlantUML uses the built-in engine.

It opens real VS Code windows and drives them with real input: run it on an unlocked screen, and
leave the machine idle.

```bash
just perf-campaign                                      # the KPIs and chunks, 38 minutes at most
just perf-campaign --document 500k --journey comment --launches 1   # one journey, a few minutes
```

With neither `--document` nor `--journey`, it measures the KPIs, then one figure on a very large
document. First come three launches of the 2 MB mix with the journeys `open`, `comment`, `type`,
`live` and `thread`. `open` runs first and gives no KPI: the KPIs and their margins were measured
after it, and its figures are in the detailed tables. Then come three launches of `chunks` with the
journey `live` only: a keystroke in the source editor, up to the change shown in the preview. That
figure is in the "Document chunks" section of the summary, next to the 100 ms threshold of the same
figure, and is not a KPI. `chunks` comes last, so that a budget that runs short cuts it or leaves it
out, and the KPIs are measured as before. Every other case runs when it is named (see "Cases out of
the default run or of the KPIs").

**Time budget.** `just perf-campaign` and `just perf-kpi` are to take 45 minutes at most together. The
run with neither `--document` nor `--journey` therefore has a budget of 38 minutes for its waits and
launches, the compilation before it not counted; a run that names a document or a journey has none
unless `--budget-minutes` is given. The time left caps each wait and each launch's deadline. A launch
is not started when the time left is shorter than the longest launch of the same document so far: it
is reported as not run, which fails nothing by itself. A launch that this deadline cuts short does not
fail the run by itself either: the journeys it had finished count, and both reports mark it cut. It is
killed with no hang dump, which could take 3 minutes past the budget; the kill itself takes a few
seconds. The campaign removes the documents that a killed launch leaves in
`test/integration/fixtures/`; a campaign that is itself interrupted leaves them. When the budget ends a run, the exit code is 0 if every KPI the run covers has a sample, and 1
if one has none; a launch that fails for another reason, a hang included, still gives 1. The reports
are written in every case.

**Quiet machine.** The console says at the start whether the machine is quiet: a processor load under
25 %. Before each launch the campaign waits, 2 minutes at most, for three loads in a row under 25 %,
10 s apart. A launch that begins at 25 % or more still runs, and it and the KPIs it gives samples to
are marked `noisy` in the reports.

**KPIs.** All are medians on the 2 MB mix, listed once as `KPIS` in
`test/integration/perfCampaignReport.ts`. The limit is information: a figure over it never fails the
command. The repeat margin is the most that two campaigns on one commit may differ,
`|a - b| / min(a, b)`: a smaller difference is noise. The margins were set by the two campaigns of
2026-12-22, 23:25 and 23:55 UTC, on commit `1a162bdc`: each KPI below differed by 7.6 % at most.

| KPI (2 MB mix) | Limit (ms) | Repeat margin |
|---|---|---|
| Comment button to compose box | 100 | 15 % |
| Save to highlight (comment creation) | 500 | 15 % |
| block open (click to editor) | 100 | 15 % |
| block commit to re-rendered | 500 | 15 % |
| keystroke in source editor to preview | 100 | 15 % |
| thread first action to the reply shown | 500 | 15 % |

`just perf-kpi` adds its two on a medium document: comment selection and comment creation.

**Cases out of the default run or of the KPIs.** Nothing is deleted: each still runs. `--journey` alone
runs both mixed documents; add `--document 2m` to keep to one.

| Case | Why it left | Command that runs it |
|---|---|---|
| open, first readable content (no longer a KPI) | the two campaigns differ by 45.5 % (954.2 and 1388.2 ms), over the margin | `just perf-campaign` (detailed tables), or alone `just perf-campaign --document 2m --journey open` |
| open, complete with every diagram (no longer a KPI) | the two campaigns differ by 26.3 % (40492.5 and 51148.2 ms), over the margin | `just perf-campaign` (detailed tables), or alone `just perf-campaign --document 2m --journey open` |
| 500 kB mix | its editing figures vary more; `just perf-kpi` covers a medium document | `just perf-campaign --document 500k` |
| `diagrams`, `nesting`, `comments` | they mostly repeat the 2 MB mix | `just perf-campaign --document diagrams,nesting,comments` |
| wheel scroll | far under its limit; no known product change moved it | `just perf-campaign --journey scroll` |
| preview-editor keystroke | far under its limit; no known product change moved it | `just perf-campaign --journey type` |
| selection to Comment button | far under its limit, and `just perf-kpi` measures it | `just perf-campaign --journey select` |
| edit-mode toggle and leave | few samples per launch; block open covers entering an edit | `just perf-campaign --journey type` |
| thread Reply, Resolve, Reopen, Delete | the first thread action is the slowest of the five | `just perf-campaign --journey thread` |
| work session (memory) | more than 14 minutes for one launch | `just perf-campaign --journey session` |

The `type` and `thread` journeys of the default run still give the preview-editor keystroke, the
edit-mode toggle and leave, and the four other thread actions in the detailed tables; they are not
KPIs. Without `--journey session`, no run measures memory growth, so a leak does not show.

| Argument | Meaning | Default |
|---|---|---|
| `--document <names>` | `500k`, `2m`, `diagrams`, `nesting`, `comments`, `references`, `chunks`, comma-separated | `2m`, then `chunks`; both mixed when `--journey` is given |
| `--journey <names>` | `open`, `scroll`, `select`, `comment`, `type`, `live`, `thread`, `session` | `open` and those of the KPIs for `2m`, `live` for `chunks`; all but `session` when `--document` is given |
| `--launches <n>` | launches of each document | 3 |
| `--budget-minutes <n>` | total time of the waits and launches, at least 1 | 38 with neither `--document` nor `--journey`, else none |
| `--session-minutes <n>` | length of the work session | 10 |
| `--rest-seconds <n>` | rest measured after the session | 120 |
| `--max-wait-minutes <n>` | longest wait for a quiet machine before a launch; 0 does not wait | 2 |
| `--no-quiet-wait` | issue each edit of the journeys as soon as the previous one has shown, without waiting 8 s for the page at rest (one condition of the study's first 2 MB launches) | off |
| `--profile` | one more launch per document with figures over their thresholds, recording CPU profiles of those journeys | off |
| `--profile-commits <n>` | block commits the `type` journey makes in a profile launch; one commit cannot reproduce the long edit-mode toggle, which comes after several | 1 |

Two figures were added for the changes that follow this one. The `thread` journey times, on a
comment highlight, the click on Reply, Resolve, Reopen and Delete in the thread popover to the
change shown (one more message, the resolved state, the open state, the popover gone), three
threads for each launch, with a limit of 500 ms as for Save; it runs last, because it deletes the
threads it uses, and it adds a highlight first when the document has none. The `type` journey
reports its last edit-mode toggle, the leaving one after the commits, on its own as
`editModeLeave` (limit 100 ms): `editModeToggle` keeps every toggle, so the long one is lost in its
median.

The `type` journey then times, after the figures above, the two actions of edit mode that look blocks
up in the page: a click on another block, with an editor open on changed text, to the editor of that
block, save and render included (three for each launch); and an arrow key with no editor open, to the
new selection shown (four for each launch). Both are figures of the detailed tables, with no limit,
and not KPIs. The other figures of `type` are saved before these two steps, and stay when the steps
fail or the budget cuts them: a failure fails the run and is listed in the reports, and a cut is
noted in them.

With `--document`, only the named documents run. The work session, 10 minutes on the 500 kB document
followed by 2 minutes of rest, runs only when `--journey session` names it.

Each run writes a new folder `out/reports/perf-campaign/<date>-<commit>/`: `report.json` and
`summary.md`, and the launch reports and logs. `summary.md` starts with the total time, the time spent
waiting and the launches not run, then the table of the KPIs of the run (median, limit, lowest and
highest launch median, repeat margin, samples, `noisy`); then commit, machine, versions, median, p95
and sample count of each figure next to its threshold, memory, CPU, and the memory slope of the
session when it ran. `report.json` (`schema` 2) has the KPIs under `kpis`. With `--profile`, it also
holds the hottest functions of each profiled journey. To compare a change, run the same arguments on
the commit before it and on the commit with it, on the same idle machine, and compare the two
`summary.md`.

`summary.md` and `report.json` also give, for the journeys that edit the page, the number of full
page document assignments during the journey, per launch (information, never a failure), and, for
the `type` and `live` journeys, how the host heard about each content patch: the gaps "post to
receipt", "delivery" (from the start of the host's delivery wait: the post, or the ready report of
the patch before it when that came later, to the receipt) and "receipt to ready", with their median
and maximum, how many patches had their receipt arrive before their ready report, and how many had a
delivery gap over 2 000 ms. The host times come from the preview probe (`patchTimings`, test hooks
only).

The command is proven on Windows only. Linux and macOS are untested: the CPU and process figures are
read with PowerShell, so a launch is expected to fail there.

## Scope

Keep the extension standalone. Runtime code and tests must not resolve files from a parent
repository. The Sphinx configuration under `sphinx/` is intentionally limited to the MyST
features needed by Studio preview contracts.

## Screenshot Review

Run `fnm exec -- npm run test:e2e` from the extension directory for the complete campaign. The
command checks static captures, all integration hosts, scroll synchronization, frontmatter
interactions, actual Developer: Reload Window restoration, and close/reopen persistence.

The ordered entry point is `out/reports/e2e/REVIEW.md`. Each new image has an adjacent JSON sidecar
with `summary` (expected visible content), `info` (capture identity and environment), and applicable
actions, captured state, checks, and limitations. Markdown review notes may also be generated.
The gallery embeds complete sidecars, so image inspection also works when opened locally without
a server. Legacy Markdown and TXT sidecars remain readable. Static captures use a mock host;
real-window captures use isolated development
profiles. Intentional schema errors and unresolved diagrams are labeled fixture states, not
product failures. Manifests record revision, worktree state, campaign identity, assertions, and
final suite outcomes. Historical runs are excluded from the current review index.

For focused campaigns, use `fnm exec -- npm run test:scroll`, `fnm exec -- npm run test:reload`, or
`fnm exec -- npm run test:visual`.

Static screenshot capture uses four worker threads by default, each with its own Playwright
instance and browser. Reports retain scenario order, and failures still fail the campaign.
For serial debugging after rendering fixtures, run
`uv run --no-sync --group docs python test/visual/capture.py --workers 1`.
Real VS Code integration scenarios remain serial. The Pages workflow builds `out/site/` through
`just preflight`; `just site` also runs the E2E campaign before generating the gallery and site.

### Static scenarios that hold on CI

The visual jobs render on Linux, whose fonts are wider than the macOS ones, so a scenario that
passes locally can fail on CI when it depends on text metrics:

- A fixture line that must fit on one line at a width keeps a margin of at least one word; it
  never fits exactly.
- A scenario scrolls to a stable anchor (the top of the block it shows) with room left for the
  floating toolbar and the editing bars, never to an offset whose result depends on the height
  of the text above.
- Run a changed scenario three times locally, alone and inside its group, before pushing.

The floating toolbar's width is an input to other layout. The `conf.py` warning banner reserves
room for it (`--sphinx-preview-warning-banner-reserve`, SwRS-MDOKFSTUDIO-MYST-019, checked in
`test/core/preview/previewStyles.test.ts`), README crops must reach the viewport's right edge,
and the 460 px scenarios leave room for it. A change that adds or removes a toolbar button, or
changes a button's size, updates these values in the same pull request.

### Product-owner gallery and report pruning

`npm run review:gallery` writes `out/reports/e2e/GALLERY.md` and one page per feature group in
`out/reports/e2e/gallery/`. The pages come from the scenario metadata (`test/visual/scenarios.ts`,
`test/shared/e2eGroups.ts`) and the last visual run manifest: for each group, every captured
scenario (thumbnail, `locks` statement, step images, README marks) and a table of the
assertion-only scenarios with what they verify. Open them in VS Code's Markdown preview. The gallery
says **STALE** when the last visual run was partial, is from another revision, or lacks scenarios or
images; run the full `npm run test:visual` first for a fresh one. `npm run review:finish` (the last
`test:e2e` stage) refreshes it and links it as item 0 of `REVIEW.md`. It is unrelated to
`gallery:generate`, which curates the tracked README images.

The README images cropped from static captures are declared by the `readme` metadata of their
scenarios (`README_BY_ID` in `test/visual/scenarioIds.ts`: file, crop box, width);
`scripts/generate-readme-images.py` reads it from the render manifest. Do not change a README
scenario's viewport, fixture, theme, scroll or crop unless the image is meant to change.

To refresh only these headless pictures (no real-window run, no `REAL-INPUT-LATEST.md` needed), run
`npm run visual:render`, `uv run --group docs python test/visual/capture.py`, then
`uv run --group docs python scripts/generate-readme-images.py --visual-only`; the real-window
pictures in `images/readme/` stay untouched. `--visual-only` also narrows `--check <dir>` to the
visual-sourced images. `--real-only` writes only the six real-window pictures, cropped from the latest
passing real-input run under `out/reports/e2e/screenshots/` (a downloaded CI artifact works); it needs the
manifest from `npm run visual:render` but no visual PNGs. The campaign runs with reduced motion, so these captures are settled frames.
A README crop that starts at the top of the page must reach the viewport's right edge, or it cuts
the floating toolbar (`test/site/scenarioInvariants.test.ts` checks it).

### Real-window captures: registry and parallel runs

Every screenshot taken in a real VS Code window has a stable id `<group>/rNN-<slug>` registered in
`test/shared/captureRegistry.ts` (group, suite, one `locks` sentence, `clip`, README and curated
flags). All six suites (real-input, checkbox, frontmatter, scroll, reload, untrusted) write
through the same
`RealWindowEvidence` writer (`test/integration/evidence.ts`): it rejects an unregistered id, writes
`<run folder>/<group>/rNN-<slug>.png` with its `.md` note and `.json` sidecar, lists the capture in
the `captures` array of the run `manifest.json`, and fails a complete suite when a registered
capture of it was not taken. A new capture takes the next free number of its group. Entries with
`capture: false` keep their assertion and note but write no picture. `clip: "preview"` crops to the
webview frame (falling back to the whole window), `clip: "element"` to the changed excerpt, and
`clip: "window"` keeps the whole VS Code window, which the README crops need.

The LATEST pointer files, `INDEX.md` and the run folder prefixes (`real-input-`, `checkbox-e2e-`,
`frontmatter-e2e-`, `scroll-e2e-`, `reload-e2e-`, and `untrusted-e2e-` with `UNTRUSTED-LATEST.md`)
are unchanged; the per-group folders live inside the run folder. Every window with captures gets a
loopback CDP port (`STUDIO_CDP_PORT`): the trusted and scroll launches, and the Restricted Mode
window, which `run-tests` spawns directly (`--untrusted-only` runs it alone).

A new real-window scenario goes into the stress plan (`STRESS_SCENARIOS_BY_HOST` in
`test/shared/stressPlan.ts`, by the window that runs it) and must pass the `stress` CI job before it
stays in the integration job (CI rule 12). `just ci-stress` runs the trusted window, then the
Restricted Mode window; with a shard (`just ci-stress [REPEAT] [SHARD]`, `STUDIO_STRESS_SHARD`)
it runs the scenarios at positions 0, 2, 4 and so on of the plan (shard 1) or at positions 1, 3, 5
and so on plus the Restricted Mode window (shard 2), all their rounds in one window, and the two CI legs
`stress (1)` and `stress (2)` together run the whole plan. A window that must be new for every round,
the reverse-migration one, is repeated on demand as launches of their own
(`STUDIO_STRESS_SCENARIOS=reverse-migration`, in shard 1 or an unsharded run).
`npm run review:gallery` lists the registered captures of the latest runs per group,
and `scripts/generate-readme-images.py --check <dir>` compares the README images, real-window ones
included, with a baseline directory.

Several real-window runs can be active at once on one checkout. Each `run-tests` process has an
instance id (`STUDIO_E2E_INSTANCE`, generated when unset) and gives every VS Code launch its own
user-data directory, extensions directory, CDP port and evidence folders; the manifests carry
`instanceId`. The LATEST pointers and `integration-manifest.json` are shared files, so the last run
to finish wins them; use the run folder named in the console for a specific run.

The trusted window runs as two launches, each with its own launch deadline. Part 1 runs `setup`,
`preview-smoke`, the steps from `project-features` to `find-in-preview`, then those from `edit-keys`
to `workspace-disposal`. Part 2 runs `setup`, `preview-smoke`, `real-input` and `preview-editing`.
The two lists are in `test/shared/trustedParts.ts`; a new step goes into one of them, gets its runner
in `test/integration/trusted-suite.ts` and its name in `test/build/trustedParts.test.ts`.
`run-tests` (full run and `--trusted-only`) launches part 1, then part 2, and passes
`STUDIO_TRUSTED_PART`; a `STUDIO_REAL_INPUT_SCENARIO` run stays one launch. Each launch prints
`TRUSTED LAUNCH: <name>` (for example `trusted-suite.js part 2/2`).

A hung real-window run fails fast and leaves a dump (CI rule 11). Each step of the trusted window
runs under `step()` (`test/integration/stepWatchdog.ts`), with a budget per step, `STEP start` and
`STEP done` lines in the log, and `bounded()` around single VS Code calls that must return. The scroll,
Restricted Mode and standalone windows run as one step each, each acceptance file runs its paths
under `step()` in a window of its own, and the reload campaign has its own 3-minute deadline. Every
suite writes a heartbeat file (`out/reports/e2e/heartbeat-<instance>-<suite>.json`) every 5
seconds; `run-tests` stops a launch whose heartbeat is silent for 90 seconds (frozen extension host
or renderer) or that runs past its deadline (15 minutes, `STUDIO_LAUNCH_TIMEOUT_MS`; a stress run
computes its own, 2 minutes plus 6 s per scenario run (rounds times scenarios) and at most 24 minutes, and
`just ci-toc-loop` sets 30), kills its VS Code processes and names the last step. Thresholds live in
`test/shared/hangWatchdog.ts`. Each timeout, except the end of the time budget of `just perf-campaign`
(see "Performance campaign"), writes `out/reports/e2e/hang-dumps/<time>-<step>/` (when
a trusted part is stopped by `LAUNCH TIMEOUT` or `LAUNCH HANG`, that line names the launch and the
folder is `<time>-trusted-part-<n>-<step>/`):
`ps` output, the tails of the VS Code logs, the window state and tabs, the heartbeat and screenshots
(through CDP, and of the X display when `import` or `xwd` exists). In CI the integration step stops
at 20 minutes, the test step of each acceptance shard at 4, the `diagrams` one at 7 (the
`toc-loop` step at 35, the `perf` step at 11), and
`just ci-hang-dump` adds the processes and logs left behind (`post-step/`). The acceptance step and
the `perf` step end before the launch deadline can expire, and may end before a step budget does (at
4 minutes, the 3-minute budget of a path that starts after the acceptance step's first minute): a
hang there that neither the heartbeat, a step budget nor `bounded()` catches in time leaves
`post-step/` and no watchdog dump, with a `STEP start` line only if it is inside a `step()` call.

Run folders of the real-window suites pile up under `out/reports/e2e/screenshots/`.
`npm run review:finish` keeps the latest 5 per kind (`STUDIO_E2E_KEEP_RUNS` changes it). Run
`npm run review:prune -- --dry-run` to list what would go, `npm run review:prune -- --keep 3` to
prune by hand. The pruner only touches run folders inside `out/reports`, never the folders the
LATEST pointers name, and never a folder that holds a git-tracked file.

## Build And Install Locally

Build an ignored VSIX without publishing it:

```bash
just package
```

The artifact is written to:

```text
out/reports/package/markdown-okf-schema-studio.vsix
```

Packaging uses `vsce` to rewrite relative README links only inside the VSIX. Image URLs target
`https://media.githubusercontent.com/media/gsemet/markdown-okf-schema-studio/v<VERSION>/`, and document
links target the same tag on GitHub. The source README keeps its relative paths for GitHub.
Commit the README images before creating the matching release tag: Marketplace loads them
anonymously from GitHub, not from the images bundled inside the VSIX. Local packages whose tag
has not been pushed can therefore show broken images in the extension details page.
Screenshots use Git LFS: the media endpoint serves image bytes rather than raw LFS pointer files.
Push the LFS objects along with the tag. Publishing a new version containing the images is required
to repair an already published release.

Install or update the default VS Code profile with:

```bash
just install-vsix
```

Install into a named profile with:

```bash
just install-vsix "My Profile"
```

The install recipe reports the VSIX path and the VS Code **Install from VSIX...** action when the
`code` CLI is unavailable. After installation or an update, reload the current VS Code window
manually.

## How to Release

Releases start with a committed version change, not a manually created tag.
The extension version lives in `package.json`; `package-lock.json` must match it.
The Python project's version is tooling metadata and is not the extension release version.
The release notes, the announcement thread and their images are committed in the version pull
request, under `docs/releases-notes/YYYY-MM-DD-vX.Y.Z/`, and `just check` fails without valid notes:
see [release-process.guidelines.md](.agents/guidelines/release-process.guidelines.md), which also
gives the order of a release. Make the version commit (step 3) only after a green heavy run of `main` HEAD (step 1), or of the
top branch of the stack when the version PR tops it (see "The version PR on top of a stack" in the
release guideline).

1. Merge everything the release needs into `main`. The push runs the heavy jobs (`integration`,
	`acceptance`, `stress` and `perf`) on `main` HEAD: wait for all of them, the three legs of `integration`,
	the two of `stress`, every `acceptance` shard and `perf` included, to be green on that exact commit, reading the result of each job, because a red
	`stress` does not turn this run red:

	```bash
	gh run list --workflow ci.yml --branch main --limit 3
	gh run watch <run-id>
	gh run view <run-id> --json jobs --jq '.jobs[] | select((.name | startswith("integration (")) or (.name | startswith("stress (")) or (.name | startswith("acceptance (")) or (.name == "perf")) | "\(.name) \(.conclusion)"'
	```

	A red job: fix, merge, run again. A flake: `gh run rerun <run-id> --failed` once, then treat it
	as red. When the version PR tops a ready stack, merge nothing first: dispatch
	`gh workflow run ci.yml --ref <top-branch> -f heavy=true` and wait for green on that head.
	Do not make the version commit before this run is green. The heavy run of the version
	push (step 5) stays the final gate.

2. Fetch release tags and commit the changes to include in the release:

	```bash
	git fetch origin --tags
	```

	Then check that `## Unreleased` in `CHANGELOG.md` has one user-facing line, ending with its
	references (see "CHANGELOG line" in the
	[pull-request guideline](.agents/guidelines/pull-request.guidelines.md)), for every
	`feat` and `fix` commit since the last release tag, and treat a missing one as a gap of its
	PR: a fix PR adds it before the version commit. Each PR adds its own line, appended at the end of
	`## Unreleased` (test, CI, build and documentation commits get none). This check is the
	release's safety net:

	```bash
	git log --format='%h %s' "$(git describe --tags --abbrev=0)"..origin/main | grep -E '^\S+ (feat|fix)'
	```

3. Calculate the next version with Python Commitizen:

	```bash
	just bump-version
	```

	`feat:` commits produce a minor bump. A `!` before the colon or a
	`BREAKING CHANGE:` footer produces a major bump, including before version 1.0.
	Fixes, documentation, maintenance, other changes, and an empty release range produce
	a patch bump. Classification uses committed history since the baseline release tag;
	uncommitted feature changes do not count. The baseline is the newer of the current
	manifest version and the latest reachable stable release tag.

	To choose a version instead:

	```bash
	just version 1.2.3
	```

	Both commands update the npm manifest and lockfile, the three plugin manifests
	(`plugin.json`, `.claude-plugin/plugin.json`, `.codex-plugin/plugin.json`) and any explicit
	plugin entry version in the GitHub Copilot catalog (`.github/plugin/marketplace.json`), and
	create a commit with subject `chore: version X.Y.Z`. An unversioned catalog entry stays
	unversioned; its build pin is updated in the release PR after candidate preparation. The same commit
	sets the release tag `vX.Y.Z` that the Claude Code catalog (`.claude-plugin/marketplace.json`) and
	the Codex catalog (`.agents/plugins/marketplace.json`) install the plugin from. Neither command
	creates a local tag.
	Between the merge of the version PR and the creation of the tag, a new install from these two
	catalogs fails; a release run that fails before tagging extends this until a version is tagged.
	Only these files are committed; unrelated staged work stays staged.
	Commit or stash existing edits to these version files before running the command.
	Explicit versions must be stable `X.Y.Z`, newer than the baseline, and not already tagged.

	The commands leave `CHANGELOG.md` alone. First run `just changelog-refs`, which adds the commit
	and the pull request of each line of `## Unreleased` (`just changelog-refs origin/main
	--skip-missing` when the version PR tops a stack, whose commits are not on `main` yet). It reads
	the pull requests with `gh`, which must be signed in, and writes nothing when GitHub does not
	answer. Then check by hand: compare each title it prints with its line, and correct or add the
	numbers in the version commit. GitHub links no pull request to some commits, and a line that a
	later pull request reworded gets that one's number. The lines with no number are listed apart;
	with `--skip-missing` they include the stack's own lines, whose numbers you add. Then add a
	`## X.Y.Z - YYYY-MM-DD` heading (the version just computed, today's date) right under
	`## Unreleased`, so the lines move under it and `## Unreleased` stays empty, then amend the
	version commit. The version commit carries no
	`Signed-off-by` trailer, so the amend has no `-s`:

	```bash
	git commit --amend --no-edit CHANGELOG.md
	```

4. Push the version branch and open its release PR. Prepare the Copilot plugin candidate and
	promote it before the owner merges the PR, as described in step 7. The release PR itself carries
	the catalog tag; its static check refuses a missing, stale or unpromoted build. The general gate
	rule does not apply to this pull request: its green CI does not replace the local
	`just preflight`. Then validate:

	```bash
	just preflight
	git show --stat HEAD
	```

	If `just preflight` stops at `ci-integration` because the screen is locked, do not wait:
	dispatch `gh workflow run ci.yml --ref <branch> -f heavy=true` at once on the release branch
	and go on; its `integration (1)`, `integration (2)` and `integration (3)` legs and `acceptance` shards are the real-window proof.

	Keep release images and their Git LFS
	objects committed and pushed, since Marketplace image URLs use the release tag.

5. The push of the version commit to `main` runs the heavy jobs (`integration`,
	`acceptance`, `stress` and `perf`) in its own CI run: `release-check` sees that the pushed version changed
	(`scripts/version.py --bump-since`). After successful main-branch CI, the tagging job
	checks whether the pushed version changed and whether `vX.Y.Z` exists remotely. It
	verifies matching lockfile versions and an increasing version, then tags the exact
	tested commit, but only when `checks` and the four heavy jobs of that run succeeded.
	Otherwise it creates no tag, writes "Release not tagged" with the result of `checks`,
	`integration`, `acceptance`, `stress` and `perf` to the job summary, and fails (an integration or
	acceptance failure also fails `report` and `checks`, a `perf` failure fails neither; the summary
	is written all the same).
	Only that push can
	tag the version: see "Recovering from a red heavy job" below. Ordinary pushes (no version
	change) leave the tags unchanged. It never commits files back to
	`main`.

6. CI **dispatches** **Release VSIX** with that tag on the default branch, as a run of its own.
	A tag pushed by `GITHUB_TOKEN` starts no workflow, but a dispatch does; and a dispatch (not a
	reusable-workflow call) is needed so that the OIDC token names `release.yml`, the workflow
	both trusted publishers are registered for. Watch that **Release VSIX** run
	(`gh run list --workflow release.yml --limit 3`), not only the CI run. It releases in two jobs:

	- `package` builds, with a read-only token, no `id-token` and no environment. It verifies the
	  tag, manifest, and default-branch ancestry, prepares the reviewed notes of the tag, packages
	  the extension and the embeddable Studio package (`markdown-okf-schema-studio-embed-X.Y.Z.tgz`,
	  experimental, same version as the extension, built by `npm run package:embed` and never
	  published to the npm registry), and uploads the files to publish as the artifact
	  `release-files-vX.Y.Z-attempt-<n>`: the VSIX, the embeddable package, the notes and their
	  images. It prints their sha256 checksums and passes the list to `publish` as a job output.
	- `publish` builds nothing. It installs only the publish tools, from their own lock
	  (`.github/release-tools/`, install scripts off), downloads the files and fails unless they are
	  exactly those of the list. Then it publishes to the VS Code Marketplace with trusted
	  publishing (OIDC), attaches the VSIX, the embeddable package, the notes and their images to a
	  GitHub release, and publishes the same VSIX to Open VSX with trusted publishing.

	The notes must be valid before publication. While the version has no tag,
	`just release-notes-check` also fails when `docs/embed/api.d.ts` (the committed copy of the
	package's public API) differs from its content at the previous version tag and the notes hold
	no section titled "Embedding API".
	After the `publish` job, watch both registries as described in step 6 of the
	[release guideline](.agents/guidelines/release-process.guidelines.md).
	CI also calls **Deploy GitHub Pages** with the tag: it builds the site from the
	end-to-end reports of that same run (its heavy jobs are green) instead of running the
	suite again. A later manual Pages dispatch of the tag finds that run as well
	(`scripts/select_e2e_run.py` accepts a manual heavy run or the release push of the commit).

7. **Prepare the Copilot plugin before the release PR is merged.** The approximately 32 MB build
	stays outside `main`. Dispatch the candidate workflow on the open release PR's branch:

	```bash
	gh workflow run copilot-plugin-candidate.yml --ref <release-branch> -f tag=vX.Y.Z
	gh run list --workflow copilot-plugin-candidate.yml --limit 3
	```

	The default is manual promotion. The workflow builds from the checked-out source commit, creates
	`copilot-plugin-candidate/vX.Y.Z` as a child of `copilot-plugin`, and atomically creates the
	candidate branch and immutable `copilot-plugin-vX.Y.Z` tag. The tag is accessible immediately,
	but the published catalog does not reference it until the release PR is merged. The workflow
	commits the tag pin to that existing PR and dispatches CI; it never creates another PR. The PR's
	static check remains red until the candidate is promoted.

	After accepting the exact release PR head and before merging it, the owner dispatches:

	```bash
	gh workflow run copilot-plugin-candidate.yml --ref <release-branch> -f tag=vX.Y.Z -f operation=promote
	```

	The workflow rebuilds, checks the tag and PR head, and fast-forwards `copilot-plugin` without a
	merge commit or force-push. It records acceptance with an immutable
	`copilot-plugin-vX.Y.Z-accepted-<PR-head-SHA>` tag and dispatches CI again; the owner merges the PR only after the
	promotion and checks pass. To explicitly authorize automatic promotion for this preparation,
	add `-f promotion=automatic` to the first dispatch. The workflow then performs the same checks
	and promotion without another intervention; it does not approve or merge the PR. Consent is for
	that dispatch, not a persistent repository setting.

	If the PR head changes, its old acceptance tag does not authorize the new head: CI refuses it.
	Recheck and accept the new head. Rerun preparation with the same tag
	only when the rebuilt tree is identical; otherwise use `vX.Y.Z.1`, `.2`, and so on. Never move an
	existing tag. An incompatible publication-branch advance stops promotion: prepare a new revision
	from its new tip. If CI dispatch fails after a push, dispatch CI manually for the current PR head.
	The workflow logs and `copilot-plugin-audit-*` artifact record the triggering actor and mode,
	consent, actual source commit, build SHA and tree, tag, branch refs and guard results. The source
	commit is the candidate used to build, not necessarily the final rebased release commit. A
	branch update racing promotion invalidates acceptance even if a promotion already occurred.
	The already-published 1.18.0 plugin tag predates acceptance tags and is the sole migration
	exception; its tree and promotion are still checked.
	`just copilot-plugin-publish vX.Y.Z` previews preparation without a remote push. Update an
	installed build by updating the marketplace and the plugin as shown in
	[the canvas guide](docs/copilot-canvas.md).

### Recovering from a red heavy job

A flake that fails `integration`, an `acceptance` shard, `stress` or `perf` on the push of a version
change is recovered in the same CI run, with no new commit and no manual tag:

1. Open the run: Actions, workflow **CI**, the run of the version commit on `main`. Its
	`tag-release` summary says "Release not tagged" and lists each result.
2. Choose Re-run jobs > **Re-run failed jobs**, then **Re-run jobs**. With the GitHub CLI:

	```bash
	gh run rerun <run-id> --failed
	gh run watch <run-id>
	```

3. GitHub re-runs the failed jobs and the jobs that depend on them, including skipped ones:
	the heavy job (of the `acceptance` matrix, the failed shards only), then `report` and `checks`
	(after an integration, acceptance or `perf` failure: `report` needs those jobs), `tag-release`,
	then `release` (which dispatches Release VSIX, a separate run) and `pages`. Jobs that passed keep
	their results and outputs, so `release-check`
	still reports the version change. The re-run uses the same commit and push event, and
	`tag-release` tags that commit when everything is green.
4. Each attempt uploads its own artifacts: every artifact name of the CI workflow ends with
	`-attempt-<n>` (for example `studio-reports-attempt-2`), and each consumer downloads the name
	that the producing job reports. `report` therefore merges the attempt-1 visual stage with the
	re-run integration stage, and Pages uses the merged reports of the newest attempt that ran
	`report`. A download by a fixed name would return the attempt-1 artifact. The visual stage comes
	from four artifacts, `e2e-visual-attempt-<n>`, `e2e-visual-2-attempt-<n>`, `e2e-visual-3-attempt-<n>` and `e2e-visual-4-attempt-<n>`, one per part, and
	`report` merges their manifests first. The integration stage comes from three artifacts,
	`e2e-integration-<part>-attempt-<n>`, and a re-run re-runs the failed part only: `report` keeps the
	newest attempt of each part (`scripts/merge-integration-parts.mjs`) and merges the three manifests
	into one run. Each acceptance shard uploads
	`e2e-acceptance-<group>-attempt-<n>`, and `report` keeps the newest attempt of each group
	(`scripts/select-acceptance-attempts.mjs`). The visual, integration and acceptance stages of one
	CI run form one campaign however far apart they started, so a re-run hours or days later still
	passes `report`. To fetch the reports of a run by hand, use `just site-from-run <run-id>`, which
	picks the newest attempt.
5. Once the tag exists, only re-run the failed jobs. Re-running `tag-release` then finds the
	existing tag, outputs no tag and skips `release` and `pages`. A failed publication is re-run
	in the Release VSIX run; in the CI run, re-run only `release` (if the dispatch itself failed)
	or `pages`.

When the failure is a real bug, or the same job fails again after a re-run, fix the cause in a
new pull request, then release a new version (`just version`). GitHub allows re-runs for 30 days
and at most 50 attempts per run; after that, release a new version.

### GitHub Configuration

Create a GitHub environment named `release`. The owner restricts its deployments, in the GitHub
settings, to the default branch (CI dispatches the release there) and to `v*` tags (a tag pushed by
hand): the workflow cannot make this setting. The workflow publishes to the VS Code Marketplace and
to Open VSX with Trusted Publishing (GitHub Actions OIDC) and reads no stored token:

- A Marketplace Trusted Publishing policy "Release workflow" exists on the `GaetanSemet`
  publisher: provider GitHub Actions, repository owner `gsemet`, repository
  `markdown-okf-schema-studio`, workflow `release.yml`, environment `release`.
- An Open VSX trusted publisher exists on the `GaetanSemet/markdown-okf-schema-studio`
  extension (open-vsx.org, Settings, Trusted Publishers): provider GitHub, owner `gsemet`,
  repository `markdown-okf-schema-studio`, workflow `release.yml`, environment `release`. The
  namespace `GaetanSemet` must stay verified and equal to the `publisher` field of
  `package.json`. No `OVSX_PAT` secret exists: `ovsx` gives a token precedence over OIDC.
- The `publish` job of `release.yml` holds `id-token: write` and the environment; `package` has
  neither. The `release` job of `ci.yml` only dispatches the workflow (`actions: write`).
- Renaming `release.yml` or the `release` environment breaks both publications until the
  Marketplace policy and the Open VSX trusted publisher are updated. Calling `release.yml` as a
  reusable workflow breaks the Open VSX publication (the token would name the caller).
- No workflow reads a stored secret. The owner deletes `VSCE_PAT` and `COPILOT_GITHUB_TOKEN` from
  the `release` environment.

The workflow's normal `GITHUB_TOKEN` is used for tags and GitHub releases.
Repository rules must permit the CI token to create version tags. An approval rule on the
environment, if the owner adds one, pauses `publish` only, after tagging: the files are already
built. All committed dependency settings and GitHub jobs use public PyPI and npm registries; corporate proxy and CA settings belong
only in the developer's local environment, never in workflow files or lockfile URLs.

### Recovery and Release Notes

If tagging succeeded but the **Release VSIX** run failed, find the job and the step that failed. A
red job is run again once; if it fails again, stop the release and call the owner with the
diagnosis.

| What failed | What is already public | What to do |
| --- | --- | --- |
| `package` | nothing | `gh run rerun <run-id> --failed` |
| `publish`, before the Marketplace step | nothing | `gh run rerun <run-id> --failed`. If the file check fails twice, stop: nothing is published from those files |
| `publish`, Marketplace step | nothing, or the Marketplace if the step failed after the upload | Fix the cause, then `gh run rerun <run-id> --failed` |
| `publish`, GitHub release step | the Marketplace | `gh run rerun <run-id> --failed`: the Marketplace step skips the version |
| `publish`, Open VSX step | the Marketplace and the GitHub release | `gh run rerun <run-id> --failed`. The body of the GitHub release is written again from the reviewed notes, so an edit made by hand on GitHub is lost and must be redone |
| The cause is in `release.yml` or in the publish tools | any of the above | Merge the fix, then dispatch **Release VSIX** with the existing tag: a re-run would use the old workflow |

`--failed` runs `publish` again on the same artifact, so the bytes are those already checked. Never
use "Re-run all jobs": it builds a new VSIX. A new dispatch builds again too, so the file on one
registry may then differ from the other; the release report says so. The tag is never moved, and
the version is not bumped again just to retry. Marketplace and Open VSX publications skip an already
published version. Manual pushes of valid `vX.Y.Z` tags also run this workflow.

To run the build job of a branch and publish nothing (`publish` and `comment-issues` are skipped):

```bash
gh workflow run release.yml --ref <branch> -f tag=vX.Y.Z -f dry_run=true
```

Without `-f dry_run=true`, a dispatch publishes for real.

In every case, a re-run or a recovery dispatch of **Release VSIX** with the existing tag also runs the
`comment-issues` job once `publish` has succeeded. It posts the "Released in X.Y.Z" comments on the issues
the release closes that do not have one yet, and none twice (a hidden marker in the comment). When the
publication is finished outside the workflow (a local `vsce publish` or `ovsx publish` in an emergency),
post the comments by hand, first with `--dry-run` to read the list:

```bash
uv run --no-sync python scripts/release_comments.py vX.Y.Z --dry-run
uv run --no-sync python scripts/release_comments.py vX.Y.Z
```

Only the version of `package.json` on `main` posts: a dispatch on an older tag lists the issues and posts no
comment.

If the Marketplace token exchange (OIDC) fails, `publish` fails before the GitHub release is
written. In an emergency the owner publishes by hand to the Marketplace, with the PAT they keep, and
to Open VSX, with a personal token never stored in GitHub. There is no automatic fallback to a
token. Both commands run the publish tools of the repository, installed from their lock, never an
unpinned download, on the VSIX of the GitHub release (or of the run's `release-files-*` artifact):

```bash
cd .github/release-tools
npm ci --ignore-scripts
npx --no-install vsce publish --packagePath <path/to/file.vsix> -p <marketplace PAT>
npx --no-install ovsx publish --packagePath <path/to/file.vsix> -p <Open VSX token>
```

A tag older than 1.4.0 has no notes folder: dispatch **Release VSIX** with `notes: placeholder`,
then replace the notes by hand.

To check the notes of the current version locally:

```bash
just release-notes-check
```
