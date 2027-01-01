set dotenv-load

# On Windows npm is npm.cmd, which `fnm exec` does not find from the bare name.
npm := env("STUDIO_NPM", "fnm exec -- " + (if os_family() == "windows" { "npm.cmd" } else { "npm" }) + " --registry=https://registry.npmjs.org/")
node := env("STUDIO_NODE", "fnm exec -- node")
okfreq := env("STUDIO_OKFREQ", "uv run --no-sync --group requirements okfreq")

_default:
    @just --list --list-heading $'Available Studio targets:\n'

# Format the justfile.
format:
    just --unstable --fmt

# On Windows, turn on Git long paths for the repository, so a checkout or a new worktree never
# fails with "Filename too long"; nothing outside a Git work tree.
[private]
[windows]
_git-long-paths:
    #!/usr/bin/env bash
    set -eu
    if git rev-parse --is-inside-work-tree >/dev/null 2>&1; then
        git config core.longpaths true
    fi

# Linux and macOS: nothing to do.
[private]
[unix]
_git-long-paths:

# Fill the two environments of the security scan, nested in .venv/, from the lock file: each holds
# one dependency group alone (their pins conflict, see `[tool.uv] conflicts` in pyproject.toml).
[private]
_security-envs:
    #!/usr/bin/env bash
    set -euo pipefail
    root="{{ replace(justfile_directory(), '\', '/') }}"
    UV_PROJECT_ENVIRONMENT="$root/.venv/security" uv sync --only-group security
    UV_PROJECT_ENVIRONMENT="$root/.venv/plugin-scanner" uv sync --only-group plugin-scanner

# Install the pinned gitleaks binary of the security scan into .venv/gitleaks/bin/: the official
# release archive, size and sha256 checked against vendor/gitleaks/SOURCE.json. Downloads nothing when
# that version is already there. Needs the main environment.
[private]
_gitleaks:
    uv run --no-sync python -I scripts/install_gitleaks.py

# Set up Node.js, JavaScript and Python dependencies, the security scan environments and the pinned
# gitleaks, and Chromium for tests; on Windows, also turn on Git long paths (`core.longpaths`) for the repository.
dev: _git-long-paths
    fnm install
    {{ npm }} ci
    {{ npm }} --prefix examples/embed-vite ci --ignore-scripts
    uv sync --group docs --group release --group requirements
    just _security-envs
    just _gitleaks
    uv run --no-sync --group docs playwright install chromium

# Set up a CI machine (CI only: npm ci replaces node_modules) from the lock files; the runner provides Node.js.
# `just dev-ci visual` also installs what only the visual stage uses: Chromium with its system
# libraries and fonts, plantuml and graphviz. `just dev-ci plantuml` also installs plantuml and
# graphviz, with no Chromium (the diagrams shard of the job "acceptance", Linux only).
# `just dev-ci security` installs only what the security stage uses: its two environments, the pinned
# gitleaks and the npm dependencies that package the VSIX.
dev-ci STAGE="":
    #!/usr/bin/env bash
    set -euo pipefail
    case "{{ STAGE }}" in
        "" | visual | plantuml) ;;
        security)
            {{ npm }} ci
            # The main environment first: the package step and the install script run in it, and a
            # .venv/ that holds only the nested environments is not one. --inexact removes nothing.
            uv sync --no-default-groups --inexact
            just _security-envs
            just _gitleaks
            uv pip check --python .venv/security
            uv pip check --python .venv/plugin-scanner
            exit 0
            ;;
        *)
            echo "dev-ci: unknown stage '{{ STAGE }}' (expected nothing, 'visual', 'plantuml' or 'security')" >&2
            exit 1
            ;;
    esac
    {{ npm }} ci
    {{ npm }} --prefix examples/embed-vite ci --ignore-scripts
    uv sync --group docs --group release --group requirements
    [[ "{{ STAGE }}" == "visual" || "{{ STAGE }}" == "plantuml" ]] || exit 0
    # Both stages install the same Ubuntu packages; only "visual" has a browser.
    with_chromium() { [[ "{{ STAGE }}" == "visual" ]]; }
    chromium_starts() {
        with_chromium || return 0
        uv run --no-sync --group docs playwright install chromium \
            && uv run --no-sync --group docs python -c 'from playwright.sync_api import sync_playwright as s; p = s().start(); p.chromium.launch().close(); p.stop()'
    }
    if [[ "$(uname -s)" != "Linux" ]]; then
        with_chromium || { echo "dev-ci: the plantuml stage installs Ubuntu packages, on Linux only" >&2; exit 1; }
        uv run --no-sync --group docs playwright install --with-deps chromium
        exit 0
    fi
    # The Ubuntu mirror sometimes serves a runner at 50-100 kB/s (115 MB of packages then outlast
    # the job timeout), so apt installs from .cache/apt-archives, which CI caches: a cached package
    # is never downloaded again. A stalled connection fails after 30 s instead of hanging.
    archives=.cache/apt-archives
    mkdir -p "$archives"
    shopt -s nullglob
    cached=("$archives"/*.deb)
    echo "dev-ci: ${#cached[@]} package archive(s) restored from $archives"
    if ((${#cached[@]})); then
        sudo -n cp "${cached[@]}" /var/cache/apt/archives/
    fi
    apt_options=(-o Acquire::http::Timeout=30 -o Acquire::https::Timeout=30 -o Acquire::ForceIPv4=true)
    # Fast path: the cached archives are every package the last run installed (plantuml, graphviz,
    # Chromium's libraries), so install them from the files with no mirror contacted, then
    # Chromium ("visual") without --with-deps (that would run apt-get update), and prove it starts. An
    # unreachable mirror otherwise costs minutes of apt-get update timeouts. Any failure (a new
    # runner image, a new package) takes the full path below.
    installed_from_cache=false
    if ((${#cached[@]})); then
        files=()
        for archive in "${cached[@]}"; do files+=("$PWD/$archive"); done
        if sudo -n apt-get "${apt_options[@]}" install --yes --no-install-recommends --no-download "${files[@]}" \
            && command -v plantuml >/dev/null && command -v dot >/dev/null \
            && chromium_starts; then
            installed_from_cache=true
            echo "dev-ci: system packages installed from $archives, no mirror contacted"
        else
            echo "dev-ci: the cached archives are not enough; refreshing the package lists" >&2
        fi
    fi
    if ! "$installed_from_cache"; then
        sudo -n apt-get "${apt_options[@]}" update
        if ! { command -v plantuml && command -v dot; } >/dev/null; then
            sudo -n apt-get "${apt_options[@]}" install --yes --no-install-recommends plantuml graphviz
        fi
        # Playwright runs its own apt-get install, which uses the same archive folder.
        if with_chromium; then uv run --no-sync --group docs playwright install --with-deps chromium; fi
    fi
    # The version and the JAR the walks of "PlantUML with the JAR" run, for the job's log.
    if ! with_chromium; then
        dpkg-query -W -f='dev-ci: Ubuntu package plantuml ${Version}\n' plantuml
        dpkg -L plantuml | grep '\.jar$'
    fi
    # Keep only the archives of the current package versions for the next run.
    sudo -n apt-get autoclean
    rm -f "$archives"/*.deb
    used=(/var/cache/apt/archives/*.deb)
    if ((${#used[@]})); then
        cp "${used[@]}" "$archives"/
    fi
    echo "dev-ci: ${#used[@]} package archive(s) saved to $archives"

# Upgrade dependencies from npmjs.org and PyPI and refresh the development environment.
update:
    fnm install
    {{ npm }} exec --no -- ncu --upgrade --reject @types/node,@types/vscode,@types/vscode-min --registry https://registry.npmjs.org/
    rm -rf node_modules package-lock.json
    {{ npm }} install --package-lock-only --ignore-scripts
    {{ npm }} install --save-dev @types/node@24 --package-lock-only --ignore-scripts
    {{ npm }} ci
    {{ npm }} exec --no -- ncu --upgrade --removeRange --cwd examples/embed-vite --registry https://registry.npmjs.org/
    rm -rf examples/embed-vite/node_modules examples/embed-vite/package-lock.json
    {{ npm }} --prefix examples/embed-vite install --ignore-scripts
    {{ npm }} exec --no -- ncu --upgrade --removeRange --cwd .github/release-tools --registry https://registry.npmjs.org/
    rm -rf .github/release-tools/node_modules .github/release-tools/package-lock.json
    {{ npm }} --prefix .github/release-tools install --package-lock-only --ignore-scripts
    uv sync --upgrade --group docs --group release --group requirements
    just _security-envs
    just _gitleaks
    uv run --no-sync --group docs playwright install chromium

update-guidelines:
    guidelines update

# Replace the vendored draw.io viewer (vendor/drawio/) with a release tag of jgraph/drawio (online), e.g. `just update-drawio v32.7.10`; see "Vendored code" in CONTRIBUTING.md.
update-drawio TAG:
    fnm exec -- node scripts/update-drawio-viewer.mjs {{ TAG }}

# Set up the development environment (compatibility entry point).
install: dev

# Remove generated outputs and caches while preserving installed dependencies.
clean:
    rm -rf out .artifacts
    rm -rf .pytest_cache .vscode-test .uv_cache .playwright-cli node_modules/.cache
    find . -type d \( -name .git -o -name node_modules -o -name .venv \) -prune -o -type d -name __pycache__ -prune -exec rm -rf {} +

# Also remove installed dependencies and local environment configuration.
mr-proper: clean
    rm -rf node_modules .venv
    rm -f .env

# Compile the extension TypeScript.
compile:
    {{ npm }} run compile

# Run TypeScript type checks.
check-types:
    {{ npm }} run check-types

# Run unit tests. A web host already built (out/embed/host/) is rebuilt from the sources first, page bundle included; without one, its tests are skipped and left to CI.
unit:
    if [ -d out/embed/host ]; then {{ npm }} run bundle && {{ npm }} run bundle:web-host; fi
    {{ npm }} run test:unit

# Type-check src/ against @types/vscode 1.95, the engines.vscode minimum (tsconfig.vscode-min.json), so no API newer than 1.95 slips in.
check-min-vscode:
    {{ npm }} run check:min-vscode

# Check that the core, the session and the browser render worker build for a browser: a type-check without Node (scripts/tsconfig.browser.json), then their esbuild bundles into .artifacts/browser-build/check/.
check-browser:
    {{ npm }} run check:browser

# Check the import boundaries between the layers of src/ (dependency-cruiser; rules in .dependency-cruiser.cjs).
check-boundaries:
    {{ npm }} run check:boundaries

# Check the file-size ratchet (scripts/file-size-baseline.json) and the type-check suppressions of src/.
check-limits:
    {{ npm }} run check:limits

# Check the requirement markers: a source marker on every in-force SwRS, at most 3 IDs per marker block, companion marker lines that name their target (baseline: scripts/marker-baseline.json).
check-markers:
    {{ npm }} run check:markers

# Check that every runtime export of src/ is used by another module of src/, test/ or scripts/ (allow-list: scripts/unused-exports-allowlist.json).
check-exports:
    {{ npm }} run check:exports

# Check that the package.json settings schema matches the settings registry (src/core/configuration/settingsRegistry.ts).
check-settings:
    {{ npm }} run check:settings

# Check that docs/embed/api.d.ts, the committed copy of the embeddable Studio's public API, matches the declaration its sources give; fails with the diff.
embed-api-check:
    {{ npm }} run check:embed-api

# Generate the package.json settings schema from the settings registry (src/core/configuration/settingsRegistry.ts).
generate-settings:
    {{ npm }} run generate:settings

# Format the justfile, then run its independent steps at the same time (scripts/run-steps.sh): TypeScript, minimum-VS-Code type, browser build, boundary, size, unused-export, marker companion, settings schema, embed API snapshot, clip kit storyboard, release tests, release notes, detect-secrets (`check-secrets`) and requirements checks, and, as soon as `compile` passes, the unit and security tests. One line per finished step, the whole log of a failed step, a summary and the total time; each step's log is out/reports/check/<step>.log. Every step is also a target of its own.
check:
    #!/usr/bin/env bash
    set -euo pipefail
    # A step starts when the steps after its colon have passed: `format` rewrites the justfile that
    # others read, so it runs alone first; `unit` and `security` run the files that
    # `compile` writes to out/; `unit` also rebuilds a web host already built, so it never tests a
    # stale one. The other steps read the sources and write only their own folder
    # (out/boundaries, out/reports/<suite>) or nothing. `release-tests` starts first: it is the longest.
    bash scripts/run-steps.sh --label check --log-dir out/reports/check \
        format \
        release-tests:format \
        compile:format \
        requirements-lint:format \
        check-min-vscode:format \
        check-browser:format \
        check-boundaries:format \
        check-limits:format \
        check-exports:format \
        check-markers:format \
        check-settings:format \
        clip-kit-test:format \
        release-notes-check:format \
        embed-api-check:format \
        check-secrets:format \
        unit:compile \
        security:compile

# Audit the npm dependencies against the registry advisories (online): fails on high or critical in the production dependencies, and in every package that ships (VSIX, embed package, Copilot canvas plugin), development dependencies included. It removes out/bundle and builds the three.
audit:
    {{ npm }} audit --omit=dev --audit-level=high
    {{ npm }} --prefix examples/embed-vite audit --omit=dev --audit-level=high
    {{ node }} scripts/audit-shipped.mjs

# Validate the okfreq requirements bundle: schemas, links, navigation, generated coverage, the Main paths steps and citations, the wording rules (one SHALL and at most 60 words block, the others warn), the use case diagrams, and, from a trace of the markers, the tests of every path and scenario: a use case path with no test or no acceptance (unless the use case is waived), a use case that declares no path and a behaviour scenario with no test (unless the behaviour is exempt from markers) are refused.
requirements-lint:
    {{ okfreq }} validate requirements --check-links --project-root .
    uv run --no-sync --group requirements python scripts/requirements_log.py --check requirements/tiers/log.md
    {{ okfreq }} lint requirements --check --check-links --project-root .
    {{ okfreq }} update-coverage requirements --check
    uv run --no-sync --group requirements python scripts/check_main_paths.py requirements
    uv run --no-sync --group requirements python scripts/check_requirement_wording.py --strict requirements
    mkdir -p out/reports/requirements
    {{ okfreq }} trace requirements --json > out/reports/requirements/scenario-coverage-trace.json
    uv run --no-sync --group requirements python scripts/check_scenario_coverage.py requirements out/reports/requirements/scenario-coverage-trace.json
    {{ npm }} run check:diagrams

# Refresh generated coverage fields, OKF fields (status, verified, Links) and navigation after adding requirements or markers.
requirements-update:
    uv run --no-sync --group requirements python scripts/requirements_log.py requirements/tiers/log.md
    {{ okfreq }} update-coverage requirements
    {{ okfreq }} lint requirements --prose --check-links --project-root .

# Write the requirements traceability report (JSON and Markdown) and the trace (requirements-trace.json) under out/reports/requirements.
requirements-report:
    mkdir -p out/reports/requirements
    {{ okfreq }} generate-report requirements \
        --output-json out/reports/requirements/requirements-report.json \
        --output-summary-md out/reports/requirements/requirements-report.md
    {{ okfreq }} trace requirements --json > out/reports/requirements/requirements-trace.json
    {{ okfreq }} status requirements

# Write the embeddable chunks of the requirements site (page bodies, manifest.json, viewer.css, viewer.js, search-index.js) under out/requirements-chunks, with the use case diagrams drawn as SVG. Needs Chromium for Python Playwright (`just dev` installs it); the site wrapper (test/site/requirementsSite) turns them into out/site/requirements. Not in `requirements-report`: the static job has no Chromium.
requirements-chunks:
    rm -rf out/requirements-chunks
    {{ okfreq }} generate-report requirements --html-chunks out/requirements-chunks --folder-links --require-diagrams

# Test version updates, automatic tagging, and release-note validation in isolation.
release-tests:
    #!/usr/bin/env bash
    set -euo pipefail
    # --no-sync: `check` runs this step next to others that read .venv (okfreq, python), and a sync
    # could rewrite it under them (on Windows that fails on locked files). `just dev` installs pytest-xdist.
    if ! uv run --no-sync --group docs --group release --group requirements python -c "import xdist" >/dev/null 2>&1; then
        echo "release-tests: pytest-xdist is not installed; run \`just dev\`" >&2
        exit 1
    fi
    uv run --no-sync --group docs --group release --group requirements pytest -n auto test/build/test_release.py test/build/test_release_walk.py test/build/test_select_e2e_run.py test/build/test_release_comments.py test/build/test_release_comment_job.py test/build/test_guideline_isolation.py test/build/test_workflows.py test/build/test_equality_job.py test/build/test_perf_workflows.py test/build/test_perf_reports.py test/build/test_ci_concurrency.py test/build/test_ci_parts.py test/build/test_plugin_manifests.py test/build/test_copilot_plugin_publish.py test/build/test_release_copilot_plugin_job.py test/build/test_release_split.py test/build/test_review_skill.py test/build/test_security_scan_summary.py test/build/test_gitleaks_pin.py test/build/test_table_bar_flow.py test/build/test_check_main_paths.py test/build/test_no_merge_commits.py test/build/test_changelog_refs.py test/build/test_unpack_vsix.py test/build/test_visual_parts.py test/build/test_check_runner.py test/build/test_visual_scope.py test/build/test_package_secret_scan.py test/build/test_package_content_check.py test/build/test_requirements_log.py test/build/test_check_requirement_ids.py test/build/test_requirements_renumber.py test/build/test_check_requirement_wording.py test/build/test_check_scenario_coverage.py

# Check that the current version has valid release notes under docs/releases-notes/.
release-notes-check:
    uv run --no-sync python scripts/release_notes.py --check

# Run security tests.
security:
    {{ npm }} run test:security

# Detect-secrets on the working tree (the tracked files as they are, uncommitted edits included, and the untracked files that git does not ignore), judged against the committed .secrets.baseline as `security-scan` does (scripts/security_scan_summary.py --detect-secrets-only): fails on a finding the baseline does not allow, with the same `BLOCKING detect-secrets:` line. The committed baseline is never rewritten: the scans read copies under out/reports/check/. Needs `just dev` (.venv/security); `ci-static` leaves it to the `security` job.
check-secrets:
    #!/usr/bin/env bash
    set -uo pipefail
    root="{{ replace(justfile_directory(), '\', '/') }}"
    cd "$root" || exit 1
    # The same text encoding on every system: on Windows the tool would else read and print cp1252.
    export PYTHONUTF8=1
    if [[ ! -x .venv/security/bin/detect-secrets && ! -f .venv/security/Scripts/detect-secrets.exe ]]; then
        echo "check-secrets: detect-secrets is missing from .venv/security; run 'just dev'" >&2
        exit 1
    fi
    reports=out/reports/check
    mkdir -p "$reports"
    rm -f "$reports"/detect-secrets*.json
    # `detect-secrets scan --baseline FILE` rewrites FILE: it is given copies, and the committed
    # baseline is kept first, as the list of allowed findings.
    cp .secrets.baseline "$reports/detect-secrets-allowed.json"
    # `--exclude-files` replaces the exclusion of the baseline instead of adding to it: this pattern is
    # the baseline's own (vendor/drawio/ and vendor/gitleaks/, see `filters_used` of .secrets.baseline)
    # and the baseline file itself, which holds hashed secrets.
    skip='^(?:vendor[/\\](?:drawio|gitleaks)[/\\]|\.secrets\.baseline$)'
    scan() {
        UV_PROJECT_ENVIRONMENT="$root/.venv/security" uv run --no-sync --project "$root" detect-secrets scan --no-verify --exclude-files "$skip" --baseline "$@"
    }
    status=0
    reports_args=()
    # Tracked files: the directory form, which keeps the files of `git ls-files` (their list is too long
    # for a command line on Windows).
    cp .secrets.baseline "$reports/detect-secrets.json"
    scan "$reports/detect-secrets.json" . || status=$?
    reports_args+=(--detect-secrets-report "$reports/detect-secrets.json")
    # Untracked files that git does not ignore: given as file paths, since a directory argument would
    # keep only tracked files, in runs of 100 files for the length of the command line.
    untracked=()
    while IFS= read -r -d '' name; do
        untracked+=("$name")
    done < <(git ls-files --others --exclude-standard -z)
    part=0
    for ((first = 0; first < ${#untracked[@]}; first += 100)); do
        part=$((part + 1))
        report="$reports/detect-secrets-untracked-$part.json"
        cp .secrets.baseline "$report"
        scan "$report" "${untracked[@]:first:100}" || status=$?
        reports_args+=(--detect-secrets-report "$report")
    done
    UV_PROJECT_ENVIRONMENT="$root/.venv/security" uv run --no-sync --project "$root" python scripts/security_scan_summary.py \
        --detect-secrets-only --detect-secrets-status "$status" \
        --detect-secrets-allowed "$reports/detect-secrets-allowed.json" "${reports_args[@]}"

# Security scan of the committed files of HEAD (detect-secrets, semgrep, plugin-scanner, gitleaks),
# gitleaks on the unpacked VSIX and on the unpacked embed package, and the plugin manifest check: reports under out/reports/security/,
# one summary line per tool, fails on a blocking finding (scripts/security_scan_summary.py). The VSIX,
# which holds out/bundle/, is packaged from the working tree, not from HEAD. Needs `just dev`.
security-scan:
    #!/usr/bin/env bash
    set -uo pipefail
    root="{{ replace(justfile_directory(), '\', '/') }}"
    cd "$root" || exit 1
    # The same text encoding on every system: on Windows the tools would else read and print cp1252.
    export PYTHONUTF8=1
    for tool in security/detect-secrets security/semgrep security/pytest plugin-scanner/plugin-scanner; do
        environment=".venv/${tool%/*}" name="${tool#*/}"
        if [[ ! -x "$environment/bin/$name" && ! -f "$environment/Scripts/$name.exe" ]]; then
            echo "security-scan: $name is missing from $environment; run 'just dev'" >&2
            exit 1
        fi
    done
    UV_PROJECT_ENVIRONMENT="$root/.venv/security" uv run --no-sync --project "$root" python scripts/install_gitleaks.py --check || exit 1
    if [[ ! -d node_modules ]]; then
        echo "security-scan: node_modules is missing, the VSIX cannot be packaged; run 'just dev'" >&2
        exit 1
    fi
    rm -rf out/security/tree out/security/vsix out/reports/security
    mkdir -p out/security/tree out/reports/security
    commit="$(git rev-parse HEAD)" || exit 1
    # The tools read the tracked files of that commit. With the LFS filter off on every system the
    # export holds pointer texts and downloads nothing.
    if ! git -c filter.lfs.smudge= -c filter.lfs.process= -c filter.lfs.required=false archive "$commit" | tar -x -C out/security/tree; then
        echo "security-scan: the export of $commit failed" >&2
        exit 1
    fi
    # Each tool runs from inside the export, and runs even when an earlier one failed. detect-secrets
    # rewrites the export's baseline: the committed one is kept first, as the list of allowed findings.
    (
        cd out/security/tree &&
            cp .secrets.baseline "$root/out/reports/security/detect-secrets-allowed.json" &&
            UV_PROJECT_ENVIRONMENT="$root/.venv/security" uv run --no-sync --project "$root" detect-secrets scan --all-files --no-verify --baseline .secrets.baseline &&
            cp .secrets.baseline "$root/out/reports/security/detect-secrets.json"
    )
    detect_secrets=$?
    (
        cd out/security/tree &&
            SEMGREP_ENABLE_VERSION_CHECK=0 UV_PROJECT_ENVIRONMENT="$root/.venv/security" uv run --no-sync --project "$root" semgrep scan --config .semgrep/ --project-root . --semgrepignore-v2 --no-git-ignore --metrics=off --json-output="$root/out/reports/security/semgrep.json" --sarif-output="$root/out/reports/security/semgrep.sarif"
    )
    semgrep=$?
    plugin_scanner=0
    for format in json sarif; do
        (
            cd out/security/tree &&
                UV_PROJECT_ENVIRONMENT="$root/.venv/plugin-scanner" uv run --no-sync --project "$root" plugin-scanner scan . --format "$format" --output "$root/out/reports/security/plugin-scanner.$format"
        ) || plugin_scanner=$?
    done
    # gitleaks reads the committed baseline, not the one detect-secrets rewrote.
    cp out/reports/security/detect-secrets-allowed.json out/security/tree/.secrets.baseline
    UV_PROJECT_ENVIRONMENT="$root/.venv/security" uv run --no-sync --project "$root" python scripts/gitleaks_scan.py --tree out/security/tree
    gitleaks_tree=$?
    # What ships: the VSIX of this checkout, then gitleaks on its unpacked files. A VSIX that the
    # package's own secret guard refused is still written, so gitleaks reads it too.
    vsix=out/reports/package/markdown-okf-schema-studio.vsix
    rm -f "$vsix"
    echo "security-scan: packaging the VSIX from the working tree"
    {{ npm }} run package
    package=$?
    UV_PROJECT_ENVIRONMENT="$root/.venv/security" uv run --no-sync --project "$root" python scripts/gitleaks_scan.py --vsix "$vsix"
    gitleaks_vsix=$?
    # The embeddable Studio package of this checkout, which the release attaches: gitleaks on its unpacked files.
    rm -f out/reports/package/markdown-okf-schema-studio-embed-*.tgz
    echo "security-scan: packaging the embeddable Studio from the working tree"
    {{ npm }} run package:embed || package=1
    embed_package=(out/reports/package/markdown-okf-schema-studio-embed-*.tgz)
    UV_PROJECT_ENVIRONMENT="$root/.venv/security" uv run --no-sync --project "$root" python scripts/gitleaks_scan.py --embed "${embed_package[0]}"
    gitleaks_embed=$?
    # Proves on the installed binary that a key in a bundle fails the scan.
    UV_PROJECT_ENVIRONMENT="$root/.venv/security" uv run --no-sync --project "$root" pytest test/build/test_gitleaks_binary.py
    gitleaks_tests=$?
    # The manifest check reads the checkout, as in `just check`.
    UV_PROJECT_ENVIRONMENT="$root/.venv/security" uv run --no-sync --project "$root" pytest test/build/test_plugin_manifests.py
    manifest=$?
    UV_PROJECT_ENVIRONMENT="$root/.venv/security" uv run --no-sync --project "$root" python scripts/security_scan_summary.py \
        --commit "$commit" --detect-secrets-status "$detect_secrets" --semgrep-status "$semgrep" \
        --plugin-scanner-status "$plugin_scanner" --manifest-status "$manifest" \
        --gitleaks-tree-status "$gitleaks_tree" --gitleaks-vsix-status "$gitleaks_vsix" --gitleaks-embed-status "$gitleaks_embed" \
        --gitleaks-tests-status "$gitleaks_tests" --package-status "$package"

# gitleaks on the unpacked files of the packaged VSIX, with the allowances of .gitleaks.toml
# (`release-check`; `security-scan` runs the same scan among its own).
[private]
_gitleaks-vsix:
    #!/usr/bin/env bash
    set -uo pipefail
    export PYTHONUTF8=1
    status=0
    uv run --no-sync python scripts/gitleaks_scan.py --vsix out/reports/package/markdown-okf-schema-studio.vsix || status=$?
    uv run --no-sync python scripts/security_scan_summary.py --vsix-only --gitleaks-vsix-status "$status"

# Validate the Sphinx source-mapping contract and the placement matrix of the comment markers in the Python readers.
sphinx-check:
    mkdir -p out/reports/contract
    uv run --no-sync --group docs pytest sphinx/tests/test_sphinx_preview_mapping.py sphinx/tests/test_comment_placement_matrix.py --junitxml=out/reports/contract/tests-sphinx.xml

# Private: stop with exit code 3 when the screen is locked (the real VS Code window cannot become active).
# STUDIO_SCREEN_LOCKED=1 forces it on every OS (tests); the real probe runs on macOS only. DISPATCH is
# the workflow_dispatch input that runs the stage in CI.
_require-unlocked-screen STAGE="ci-integration" DISPATCH="heavy=true":
    #!/usr/bin/env bash
    set -uo pipefail
    locked=0
    if [[ "${STUDIO_SCREEN_LOCKED:-}" == "1" ]]; then
        locked=1
    elif [[ "{{ os() }}" == "macos" ]] && ioreg -n Root -d1 2>/dev/null | grep -Eq '"CGSSessionScreenIsLocked"[[:space:]]*=[[:space:]]*Yes'; then
        locked=1
    fi
    if [[ "$locked" -eq 1 ]]; then
        {
            echo "{{ STAGE }}: screen locked, the VS Code window cannot become active; the real VS Code tests did not run."
            echo "Unlock the screen and run it again, or prove the branch in CI at once:"
            echo "  gh workflow run ci.yml --ref <branch> -f {{ DISPATCH }}"
            echo "To keep the screen from locking during an unattended run, see \"App-window tests\" in"
            echo ".agents/guidelines/local-worktree.guidelines.md (caffeinate)."
        } >&2
        exit 3
    fi

# Run integration tests.
integration: (_require-unlocked-screen "integration")
    {{ npm }} run test:integration

# Run visual tests.
visual:
    {{ npm }} run test:visual

# Run end-to-end tests.
e2e: (_require-unlocked-screen "e2e")
    {{ npm }} run test:e2e

# Generate the gallery after end-to-end tests.
gallery: e2e
    {{ npm }} run gallery:generate

# Build the site from end-to-end reports already under out/reports (for example downloaded CI artifacts).
site-assemble: requirements-chunks
    {{ npm }} run compile
    {{ npm }} run bundle
    {{ npm }} run bundle:web-host
    {{ npm }} run site:gallery
    {{ npm }} run site

# Build the site after end-to-end tests and the requirements chunks.
site: e2e site-assemble

# Find the latest green heavy CI run of a commit for the Pages build: prints run_id=<id> and artifact=<its newest reports artifact>, nothing if none.
site-run REPO SHA:
    uv run --no-sync python scripts/select_e2e_run.py --repo "{{ REPO }}" --sha "{{ SHA }}"

# Dry run of the Pages build, no tag and no deploy: download the reports of RUN_ID, assemble out/site.
site-from-run RUN_ID:
    #!/usr/bin/env bash
    set -euo pipefail
    rm -rf out/reports out/reports-download
    mkdir -p out/reports
    # The merged reports artifact (both end-to-end stages) of the newest attempt that ran the
    # report job: artifact names end with -attempt-<n>, as "Re-run failed jobs" keeps the run id.
    artifact="$(uv run --no-sync python scripts/select_e2e_run.py --repo '{owner}/{repo}' --reports-artifact-of "{{ RUN_ID }}")"
    gh run download "{{ RUN_ID }}" --name "$artifact" --dir out/reports-download
    cp -R out/reports-download/. out/reports/
    rm -rf out/reports-download
    just site-assemble

# Fail when the commits of the branch (BASE..HEAD) include a merge commit; the branch is updated by rebase only.
check-no-merge-commits BASE="origin/main":
    bash "{{ replace(justfile_directory(), '\', '/') }}/scripts/check-no-merge-commits.sh" "{{ BASE }}"

# Fail when a requirement id the branch adds is also added by origin/main or an origin/chantier/* branch (local refs, as fresh as the last fetch).
requirements-ids-check BASE="origin/main":
    uv run --no-sync --group requirements python scripts/check_requirement_ids.py "{{ BASE }}"

# Print the base ref of the merge-commit check: the target branch of the pull request or merge request (GitHub or GitLab), else origin/main.
[private]
_merge-check-base:
    #!/usr/bin/env bash
    set -eu
    target="${GITHUB_BASE_REF:-${CI_MERGE_REQUEST_TARGET_BRANCH_NAME:-}}"
    echo "origin/${target:-main}"

# CI jobs "static" and "static-unit" (on Linux), "static-windows" and "static-windows-unit". `just ci-static` (preflight, local runs): no merge commit in the branch, no requirement id the branch adds that another branch adds too (`requirements-ids-check`), justfile format check, then the steps of `check` less `check-secrets` (TypeScript, minimum-VS-Code type, boundary, size, marker companion, settings schema, unit, security and requirements checks), online npm audit (which also builds the VSIX bundles, the embed package and the canvas plugin and judges the advisories of what they hold), Sphinx contract, requirements report. The scope `windows` keeps the steps whose result can depend on the OS and leaves `requirements-lint` (a step of `check`), `audit` and `requirements-report` to the Linux jobs: okfreq and the npm audit read the same sources and the same lock file on every OS, so they give the same verdict. Neither runs `check-secrets` (a step of `check`): `just dev-ci` does not fill .venv/security, and the `security` job runs detect-secrets on every pull request. CI shares each of the two between two jobs that run side by side: `checks` and `windows-checks` run everything but the step `unit`, `unit` and `windows-unit` run `unit` and the steps it needs. Any other scope is refused.
ci-static SCOPE="":
    #!/usr/bin/env bash
    set -uo pipefail
    scope="{{ SCOPE }}"
    case "$scope" in
        "" | windows | checks | unit | windows-checks | windows-unit) ;;
        *)
            echo "ci-static: unknown scope '{{ SCOPE }}' (expected nothing, 'windows', 'checks', 'unit', 'windows-checks' or 'windows-unit')" >&2
            exit 1
            ;;
    esac
    base="$(just _merge-check-base)"
    # The scopes `checks` and `windows-checks` leave `unit` to its own job; a step added to `check` runs in them.
    unit_skip=""
    if [[ "$scope" == *checks ]]; then unit_skip="unit "; fi
    if [[ -z "$scope" || "$scope" == checks ]]; then
        if just check-no-merge-commits "$base" && just requirements-ids-check "$base" && just copilot-plugin-release-check "$base" && just --unstable --fmt --check && STUDIO_STEPS_SKIP="${unit_skip}check-secrets" just check && just audit && just sphinx-check && just requirements-report; then
            echo "ci-static: passed"
        else
            echo "ci-static: FAILED" >&2
            exit 1
        fi
    # The scopes `unit` and `windows-unit`: `check` keeps `unit` and its prerequisites, and nothing else runs.
    elif [[ "$scope" == *unit ]]; then
        if STUDIO_STEPS_ONLY="unit" just check; then
            echo "ci-static: passed"
        else
            echo "ci-static: FAILED" >&2
            exit 1
        fi
    # The scopes `windows` and `windows-checks`: the list of steps stays in `check`; the runner leaves `requirements-lint` out.
    # Every scope leaves `check-secrets` out: `just dev-ci` does not fill .venv/security, and the `security` job runs detect-secrets on every pull request.
    elif just check-no-merge-commits "$base" && just requirements-ids-check "$base" && just --unstable --fmt --check && STUDIO_STEPS_SKIP="${unit_skip}requirements-lint check-secrets" just check && just sphinx-check; then
        echo "ci-static: passed"
    else
        echo "ci-static: FAILED" >&2
        exit 1
    fi

# CI job "security": the security scan of the committed files and of the VSIX (`security-scan`).
ci-security:
    #!/usr/bin/env bash
    set -uo pipefail
    if just security-scan; then
        echo "ci-security: passed"
    else
        echo "ci-security: FAILED" >&2
        exit 1
    fi

# CI job "visual-scope": does this run need the visual stage and the edit equality tests? Stdout is two
# lines, `visual=true|false` then `equality=true|false`, which the job appends to $GITHUB_OUTPUT; the
# details go to stderr and its last line is the two verdicts. Anything but a pull request
# (GITHUB_EVENT_NAME set to push, workflow_dispatch) is `true` for both with no diff. A pull request is
# `visual` when it changes a path of scripts/visual-scope-paths.txt (what the visual stage reads), and
# `equality` when it is `visual` or changes a path of scripts/equality-scope-paths.txt, measured from
# the merge base of BASE (default: the pull request's target branch, `just _merge-check-base`) and HEAD.
# No merge base is an error (exit 1, nothing on stdout), never a guess. It decides and runs no check
# (CI rule 7).
[no-exit-message]
ci-visual-scope BASE="":
    #!/usr/bin/env bash
    set -uo pipefail
    base={{ quote(BASE) }}
    if [ -z "$base" ]; then
        base="$(just --justfile "{{ replace(justfile(), '\', '/') }}" _merge-check-base)" || exit 1
    fi
    bash "{{ replace(justfile_directory(), '\', '/') }}/scripts/visual-scope.sh" "$base"

# CI jobs "visual" (PART=1), "visual-2" (PART=2), "visual-3" (PART=3) and "visual-4" (PART=4): one part of the visual end-to-end stage,
# reports under out/reports/e2e; part 1 then runs the page tests that need Chromium (table and code
# block breakout widths, aligned-float layout, style cost of a comment, selection text of a scroll;
# Chromium must start: STUDIO_REQUIRE_CHROMIUM=1), report under out/reports/breakout/. Part 2 then
# runs the page tests of the `.puml` diagrams (`test:breakout-2`, Chromium required as above; they take
# long and part 1 has no room for them), report under out/reports/breakout-2/. The edit
# equality tests are not part of this stage: `ci-equality` runs them. Part 3 then runs the use case
# walks (`test:walks`, test/walks/, Chromium required as above), report under out/reports/walks/. Part 4
# then runs the page tests of the PlantUML element pick, ties and diagrams drawn by the host
# (`test:breakout-4`, Chromium required as above; moved out of part 1, which neared its time limit),
# report under out/reports/breakout-4/. With no PART (local runs, preflight): empty the screenshot folder
# and the first-gap and width-margins reports, run the four parts and merge their manifests into the full
# run's. Parts run one by one pass `ci-report` only under a pinned STUDIO_E2E_RUN_ID, as in CI. Every step
# runs even when an earlier one fails, so one run reports all.
ci-visual PART="":
    #!/usr/bin/env bash
    set -uo pipefail
    part={{ quote(PART) }}
    case "$part" in
        "" | 1 | 2 | 3 | 4) ;;
        *) echo "usage: just ci-visual [1|2|3|4]; got '$part'" >&2; exit 2 ;;
    esac
    eval "$(node scripts/e2e-campaign.mjs begin visual)"
    failed=0
    if [ -z "$part" ]; then
        rm -rf out/reports/e2e/screenshots out/reports/visual/first-gap out/reports/visual/width-margins
        mkdir -p out/reports/e2e/screenshots
    fi
    if [ -z "$part" ] || [ "$part" = 1 ]; then
        {{ npm }} run test:visual -- --part 1 || failed=1
        STUDIO_REQUIRE_CHROMIUM=1 {{ npm }} run test:breakout || failed=1
    fi
    for number in 2 3 4; do
        if [ -z "$part" ] || [ "$part" = "$number" ]; then
            {{ npm }} run test:visual -- --part "$number" || failed=1
            if [ "$number" = 2 ]; then
                STUDIO_REQUIRE_CHROMIUM=1 {{ npm }} run test:breakout-2 || failed=1
            fi
            if [ "$number" = 3 ]; then
                STUDIO_REQUIRE_CHROMIUM=1 {{ npm }} run test:walks || failed=1
            fi
            if [ "$number" = 4 ]; then
                STUDIO_REQUIRE_CHROMIUM=1 {{ npm }} run test:breakout-4 || failed=1
            fi
        fi
    done
    if [ -z "$part" ]; then
        uv run --no-sync --group docs python test/visual/merge_parts.py || failed=1
    fi
    if [ "$failed" = 0 ]; then
        echo "ci-visual: passed"
    else
        echo "ci-visual: FAILED" >&2
        exit 1
    fi

# CI job "equality" (SHARD 1 to 4, one job each): the edit equality tests (`test:equality`) on one shard of their
# documents (EQUALITY_SHARDS, test/page/editEqualityCorpus.ts), report under out/reports/equality/. With no SHARD
# (preflight, local runs): the whole corpus. Chromium must start: STUDIO_REQUIRE_CHROMIUM=1. It renders no visual
# fixture. On a pull request CI runs it when `ci-visual-scope` says `equality`: in the visual scope, or when a
# shipped document it edits changes.
ci-equality SHARD="":
    #!/usr/bin/env bash
    set -uo pipefail
    shard={{ quote(SHARD) }}
    case "$shard" in
        "" | 1 | 2 | 3 | 4) ;;
        *) echo "usage: just ci-equality [1|2|3|4]; got '$shard'" >&2; exit 2 ;;
    esac
    if {{ npm }} run compile && {{ npm }} run bundle && {{ npm }} run bundle:web-host && STUDIO_EQUALITY_SHARD="$shard" STUDIO_REQUIRE_CHROMIUM=1 {{ npm }} run test:equality; then
        echo "ci-equality: passed"
    else
        echo "ci-equality: FAILED" >&2
        exit 1
    fi

# CI job "viewer-graph": compile, write the requirements chunks (just requirements-chunks), then the browser tests of the
# site (the requirements pages, the tests of the real chunks, the okfreq chunks step on a scratch bundle, the gallery,
# the videos and the CFM pages) in Chromium (STUDIO_REQUIRE_CHROMIUM=1,
# STUDIO_REQUIRE_REQUIREMENTS_REPORT=1: the chunks are required), report under out/reports/viewer-graph/. The job keeps its name.
ci-viewer-graph:
    #!/usr/bin/env bash
    set -uo pipefail
    if {{ npm }} run compile && {{ npm }} run bundle && {{ npm }} run bundle:web-host && just requirements-chunks && STUDIO_REQUIRE_CHROMIUM=1 STUDIO_REQUIRE_REQUIREMENTS_REPORT=1 {{ npm }} run test:viewer-graph; then
        echo "ci-viewer-graph: passed"
    else
        echo "ci-viewer-graph: FAILED" >&2
        exit 1
    fi

# CI job "embed": package the Studio for web applications, build the sample application (Vite, React) against the
# packed file, then the end-to-end scenarios in Chromium (STUDIO_REQUIRE_CHROMIUM=1), reports under out/reports/embed/
# (size.json, screenshots, console and network logs).
ci-embed:
    #!/usr/bin/env bash
    set -uo pipefail
    if STUDIO_REQUIRE_CHROMIUM=1 {{ npm }} run test:embed; then
        echo "ci-embed: passed"
    else
        echo "ci-embed: FAILED" >&2
        exit 1
    fi

# CI jobs "integration (1)", "integration (2)" and "integration (3)": one part of the VS Code integration
# end-to-end stage, reports under out/reports/e2e. Part 1 runs the first launch of the trusted window
# (about 7 minutes when healthy), part 2 its second launch (about 10 minutes), part 3 every other launch:
# the scroll-sync, untrusted, standalone and reverse-migration suites and the reload campaign (expected
# under 10 minutes; the first CI runs measure it), on three runners. With no PART (local runs, preflight) one run does all of them. In CI each part
# writes its own report, and `ci-report` merges the parts' reports first (scripts/merge-integration-parts.mjs);
# it writes the campaign file only when STUDIO_E2E_RUN_ID is pinned, as in CI.
ci-integration PART="": (_require-unlocked-screen "ci-integration")
    #!/usr/bin/env bash
    set -uo pipefail
    part={{ quote(PART) }}
    case "$part" in
        "" | 1 | 2 | 3) ;;
        *) echo "usage: just ci-integration [1|2|3]; got '$part'" >&2; exit 2 ;;
    esac
    eval "$(node scripts/e2e-campaign.mjs begin integration)"
    run=({{ npm }} run test:integration)
    [[ -z "$part" ]] || run+=(-- --part "$part")
    if "${run[@]}"; then
        echo "ci-integration: passed"
    else
        echo "ci-integration: FAILED" >&2
        exit 1
    fi

# CI job "acceptance", one shard per e2e group: the StRS use case paths accepted in real VS Code
# windows (test/integration/acceptance/), reports under out/reports/acceptance/. GROUP is an e2e
# group id (test/shared/e2eGroups.ts); every group with an acceptance file when empty.
ci-acceptance GROUP="": (_require-unlocked-screen "ci-acceptance")
    #!/usr/bin/env bash
    set -uo pipefail
    group={{ quote(GROUP) }}
    eval "$(node scripts/e2e-campaign.mjs begin acceptance)"
    run=({{ npm }} run test:acceptance)
    [[ -z "$group" ]] || run+=(-- --group "$group")
    if "${run[@]}"; then
        echo "ci-acceptance: passed"
    else
        echo "ci-acceptance: FAILED" >&2
        exit 1
    fi

# CI jobs "integration", "acceptance" and "stress", after their test step whatever its outcome (a hang cancels that step at its
# timeout): append the process list and the tails of the VS Code logs left in the temporary
# user-data directories to out/reports/e2e/hang-dumps/post-step/. Diagnostics only: never fails.
ci-hang-dump:
    #!/usr/bin/env bash
    set -u
    target=out/reports/e2e/hang-dumps/post-step
    mkdir -p "$target" || exit 0
    {
        echo "== $(date -u +%Y-%m-%dT%H:%M:%SZ)"
        # `timeout` is GNU coreutils, absent on stock macOS: plain ps there.
        bounded() { if command -v timeout >/dev/null 2>&1; then timeout 10 "$@"; else "$@"; fi; }
        bounded ps -eo pid,ppid,etime,stat,pcpu,rss,args --forest 2>/dev/null || bounded ps -axo pid,ppid,etime,stat,pcpu,rss,args
    } >>"$target/ps.txt" 2>&1 || true
    for profile in /tmp/studio-*-d-* /tmp/studio-reload-*/profile; do
        [[ -d "$profile/logs" ]] || continue
        name="$(basename "$(dirname "$profile")")-$(basename "$profile")"
        mkdir -p "$target/$name" || continue
        while IFS= read -r log; do
            relative="${log#"$profile/logs/"}"
            tail -n 300 "$log" >>"$target/$name/${relative//\//__}" 2>/dev/null || true
        done < <(find "$profile/logs" -name '*.log' -type f 2>/dev/null)
    done
    echo "ci-hang-dump: done ($target)"

# Filter with STUDIO_STRESS_SCENARIOS=name,name (test/shared/stressPlan.ts). CI only: it opens VS
# Code windows, and preflight already runs each of these scenarios once.
# CI jobs "stress (1)" and "stress (2)" (SHARD): repeat the flake-prone real-window scenarios REPEAT
# times, in the trusted window then in the Restricted Mode window (one window each). The rounds come
# from the argument, else from STUDIO_STRESS_REPEAT (the workflow_dispatch input); STUDIO_STRESS_SCENARIOS
# (comma-separated names) narrows the scenarios. REPEAT must be an integer from 1 to 100. SHARD
# (else STUDIO_STRESS_SHARD) is 1, 2 or empty: the two shards share the scenarios, never their
# rounds. Shard 1 runs the scenarios at positions 0, 2, 4... of the trusted plan, shard 2 those at
# 1, 3, 5... and the Restricted Mode window (test/shared/stressPlan.ts); empty runs them all on one
# machine. One scenario run costs about 4 s; the launch deadline is computed from the plan (2 min
# plus 6 s per scenario run, at most 24 min, test/shared/hangWatchdog.ts). The default 11 rounds of
# all 21 trusted scenarios take about 15 min on one machine (231 runs at 3.7 to 4.1 s), about 8 min
# for each shard (121 and 110 runs plus the Restricted Mode window).
# Up to about 220 scenario runs per window (rounds times scenarios) fit under the ceiling: 11 rounds
# of all 21, 60 rounds of 3, 100 rounds of 2. Above that, narrow STUDIO_STRESS_SCENARIOS.
# Last, the on-demand reverse-migration rounds: only when STUDIO_STRESS_SCENARIOS names
# reverse-migration, REPEAT fresh VS Code launches in shard 1 (or unsharded), each with the
# integration job's launch deadline; else no window opens for them.
ci-stress REPEAT=env("STUDIO_STRESS_REPEAT", "11") SHARD=env("STUDIO_STRESS_SHARD", ""): (_require-unlocked-screen "ci-stress")
    #!/usr/bin/env bash
    set -uo pipefail
    repeat={{ quote(REPEAT) }}
    shard={{ quote(SHARD) }}
    if ! [[ "$repeat" =~ ^[0-9]+$ ]] || (( 10#$repeat < 1 || 10#$repeat > 100 )); then
        echo "ci-stress: REPEAT must be an integer from 1 to 100, got $repeat" >&2
        exit 2
    fi
    case "$shard" in
        "" | 1 | 2) ;;
        *) echo "ci-stress: SHARD must be 1 or 2 (or empty), got $shard" >&2; exit 2 ;;
    esac
    export STUDIO_REAL_INPUT_SCENARIO=stress STUDIO_STRESS_REPEAT="$repeat" STUDIO_STRESS_SHARD="$shard"
    if {{ npm }} run test:integration -- --trusted-only && node out/test/integration/run-tests.js --untrusted-only && node out/test/integration/run-tests.js --reverse-migration-only; then
        echo "ci-stress: passed ($repeat rounds${shard:+, shard $shard})"
    else
        echo "ci-stress: FAILED" >&2
        exit 1
    fi

# CI job "toc-loop" (workflow_dispatch input toc_loop): repeats the steps STEPS (default
# readme-html,toc,myst-blocks, the three that reopen the side bar) ROUNDS times in the trusted
# window to force the edit-toggle flake. CONTROL=1 closes the side bar before each step. DELAY_MS > 0
# injects a random 0..DELAY_MS pause around the toggle's clicks and the host theme change. Failed
# rounds are counted, not fatal. The launch deadline is computed from the rounds and the steps
# (test/shared/tocLoop.ts), never set here. The parameters are exported variables (never spliced
# into the script). CI only: it opens a VS Code window.
ci-toc-loop $STUDIO_TOC_LOOP="30" $STUDIO_TOGGLE_DELAY_MS="0" $STUDIO_TOC_LOOP_STEPS="" $STUDIO_TOC_LOOP_CONTROL="0":
    #!/usr/bin/env bash
    set -uo pipefail
    export STUDIO_REAL_INPUT_SCENARIO=toc-loop
    if {{ npm }} run test:integration -- --trusted-only; then
        echo "ci-toc-loop: finished ($STUDIO_TOC_LOOP rounds of ${STUDIO_TOC_LOOP_STEPS:-the default steps}, control $STUDIO_TOC_LOOP_CONTROL, delay up to $STUDIO_TOGGLE_DELAY_MS ms)"
    else
        echo "ci-toc-loop: FAILED" >&2
        exit 1
    fi

# CI job "perf" (heavy: every push to main and a dispatch with heavy=true): three window launches of the
# scenario perf-547 (test/integration/perf547.ts, run-tests.js --perf-only --launch K), their reports
# copied to out/reports/perf/runs/run-K.json, the index of the comment threads measured on run-1.json
# (test/probe/perf547ThreadIndex.ts), then the KPI campaign (test/integration/perfKpiCampaign.ts) that
# pools the samples, scores them against the maximums of test/shared/perfKpi.ts and writes
# out/reports/perf/kpi.json and kpi.md. MODE enforce (the default, CI): a median over its maximum fails
# the target. MODE compare (preflight on Linux and macOS): the scores are shown, the maximums hold for the
# CI runner only. It opens VS Code windows, so it is not part of `check`; it writes nothing under
# out/reports/e2e/ (the launches keep their files under out/reports/perf/runs/launch-K/).
ci-perf MODE="enforce": (_require-unlocked-screen "ci-perf")
    #!/usr/bin/env bash
    set -uo pipefail
    mode={{ quote(MODE) }}
    case "$mode" in
        enforce | compare) ;;
        *) echo "ci-perf: MODE must be enforce or compare, got \"$mode\"" >&2; exit 2 ;;
    esac
    fail() { echo "ci-perf: FAILED" >&2; exit 1; }
    rm -rf out/reports/perf
    {{ npm }} run compile && {{ npm }} run bundle || fail
    for launch in 1 2 3; do
        rm -f out/reports/probe/perf-547.json
        node out/test/integration/run-tests.js --perf-only --launch "$launch" || fail
        mkdir -p out/reports/perf/runs
        cp out/reports/probe/perf-547.json "out/reports/perf/runs/run-$launch.json" || fail
    done
    node out/test/probe/perf547ThreadIndex.js out/reports/perf/runs/run-1.json || fail
    campaign=(node out/test/integration/perfKpiCampaign.js)
    [[ "$mode" != "enforce" ]] || campaign+=(--enforce)
    "${campaign[@]}" || fail
    if [[ "$mode" == "enforce" ]]; then
        echo "ci-perf: passed"
    else
        echo "ci-perf: passed (compared, maximums not enforced)"
    fi

# The campaign of the CI job `perf` (`ci-perf compare`) on a developer's Linux, macOS or Windows
# machine: each score is shown next to its CI maximum, and a score over it never fails the target.
# Compare the performance KPIs of this machine with the CI maximums; opens real VS Code windows.
perf-kpi: (_require-unlocked-screen "perf-kpi")
    #!/usr/bin/env bash
    set -uo pipefail
    if just ci-perf compare; then
        echo "perf-kpi: done"
    else
        echo "perf-kpi: FAILED" >&2
        exit 1
    fi

# The campaign on very complex generated documents, replayed at this checkout in real VS Code windows
# (the KPIs, then a keystroke on a document of 400 render chunks, 38 minutes at most;
# `--journey comment --document 500k --launches 1` takes minutes).
# Reports under out/reports/perf-campaign/; a figure over its threshold never fails it. Arguments: see
# "Performance campaign" in CONTRIBUTING.md.
# Measure this checkout on very complex documents; opens real VS Code windows.
[positional-arguments]
perf-campaign *ARGS: (_require-unlocked-screen "perf-campaign")
    #!/usr/bin/env bash
    set -euo pipefail
    {{ npm }} run compile
    {{ npm }} run bundle
    node out/test/integration/perfCampaign.js "$@"

# CI job "report": merge the visual, integration and acceptance outputs into the review index and
# e2e manifest, and take the perf stage: the `perf/` folder of the perf job's artifact, when it was
# downloaded, replaces out/reports/perf/ (a missing one never fails the recipe). It first merges the four parts of the visual stage (jobs visual, visual-2, visual-3, visual-4) into the full run's manifest
# (test/visual/merge_parts.py) and the three parts of the integration stage, of each the newest downloaded
# attempt, into the full run's integration manifest (scripts/merge-integration-parts.mjs), before
# review:finish reads it; of each acceptance group, the newest downloaded attempt counts.
# STAGES=visual: the real VS Code stages did not run (the pull request path of CI); they are
# reported as skipped and only the visual stage counts.
ci-report STAGES="all":
    #!/usr/bin/env bash
    set -uo pipefail
    case "{{ STAGES }}" in
        all) only="" ;;
        visual) only="--visual-only" ;;
        *) echo "ci-report: STAGES must be all or visual, got {{ STAGES }}" >&2; exit 2 ;;
    esac
    failed=0
    uv run --no-sync --group docs python test/visual/merge_parts.py || failed=1
    node scripts/merge-integration-parts.mjs || failed=1
    {{ npm }} run compile || failed=1
    {{ npm }} run review:finish -- $only || failed=1
    node scripts/select-acceptance-attempts.mjs || failed=1
    if [[ -d out/ci-artifacts/perf/perf ]]; then
        rm -rf out/reports/perf && mkdir -p out/reports && cp -R out/ci-artifacts/perf/perf out/reports/perf \
            && echo "perf stage: report of the perf job"
    else
        echo "perf stage: no perf artifact"
    fi
    node scripts/e2e-campaign.mjs report $only || failed=1
    if [[ "$failed" -eq 0 ]]; then
        echo "ci-report: passed"
    else
        echo "ci-report: FAILED" >&2
        exit 1
    fi

# CI job "gallery": generate the requirements chunks, the gallery and the site from existing end-to-end outputs.
ci-gallery:
    #!/usr/bin/env bash
    set -uo pipefail
    if just requirements-chunks && {{ npm }} run bundle && {{ npm }} run bundle:web-host && {{ npm }} run site:gallery && {{ npm }} run site; then
        echo "ci-gallery: passed"
    else
        echo "ci-gallery: FAILED" >&2
        exit 1
    fi

# Run formatting and all preflight validation stages (the ci-* targets in sequence).
# On Windows only the static and security stages run: the other stages need Linux or macOS and run in CI.
preflight: clean format
    #!/usr/bin/env bash
    set +e
    failures=0
    just ci-static || failures=$((failures + 1))
    just ci-security || failures=$((failures + 1))
    if [[ "{{ os() }}" == "windows" ]]; then
        echo "preflight: visual, equality, viewer-graph, embed, integration, acceptance, perf, report and gallery stages skipped on Windows; CI runs them (just perf-kpi compares the performance KPIs on this machine)"
        exit "$failures"
    fi
    if ! just _require-unlocked-screen preflight >/dev/null 2>&1; then
        echo "preflight: the screen is locked; ci-integration and ci-acceptance will stop unless it is unlocked before then" >&2
    fi
    just ci-visual || failures=$((failures + 1))
    just ci-equality || failures=$((failures + 1))
    just ci-viewer-graph || failures=$((failures + 1))
    just ci-embed || failures=$((failures + 1))
    # Exit code 3: the screen is locked and the stage did not run; the report would then be empty.
    locked=""
    just ci-integration
    integration=$?
    [[ "$integration" -eq 0 ]] || failures=$((failures + 1))
    [[ "$integration" -ne 3 ]] || locked="integration"
    just ci-acceptance
    acceptance=$?
    [[ "$acceptance" -eq 0 ]] || failures=$((failures + 1))
    [[ "$acceptance" -ne 3 ]] || locked="${locked:+$locked and }acceptance"
    # Compares only (the maximums hold for the CI runner). The site of ci-gallery shows the scores it
    # wrote, or that there are none: neither stage needs them, so its exit 3 (screen locked) is a
    # failure that does not join `locked`.
    just ci-perf compare
    perf=$?
    [[ "$perf" -eq 0 ]] || failures=$((failures + 1))
    [[ "$perf" -ne 3 ]] || echo "ci-perf: skipped, the screen is locked" >&2
    if [[ -n "$locked" ]]; then
        echo "ci-report: skipped, $locked did not run (screen locked)" >&2
        echo "ci-gallery: skipped, $locked did not run (screen locked)" >&2
    else
        just ci-report || failures=$((failures + 1))
        just ci-gallery || failures=$((failures + 1))
    fi
    if [[ "$failures" -ne 0 ]]; then
        echo "$failures preflight stage(s) failed" >&2
        exit 1
    fi

# Make or remake a feature clip (docs/demo-video/clips/NAME); STEP: doctor, setup, take, render, check or all.
clip NAME STEP="all" *ARGS:
    fnm exec -- node docs/demo-video/clip-kit/clip.mjs docs/demo-video/clips/{{ NAME }} {{ STEP }} {{ ARGS }}

# Test the feature clip kit's storyboard parser (docs/demo-video/clip-kit/lib/*.test.mjs; no ffmpeg, no VS Code).
clip-kit-test:
    {{ npm }} run test:clip-kit

# Package the extension as a VSIX.
package:
    {{ npm }} run package

# Package the embeddable Studio (experimental) as out/reports/package/markdown-okf-schema-studio-embed-<version>.tgz, after the build checks.
package-embed:
    {{ npm }} run package:embed

# Preview a candidate without creating a remote ref.
copilot-plugin-publish TAG:
    {{ npm }} run package:copilot
    {{ node }} scripts/copilot-plugin-publish.mjs prepare {{ quote(TAG) }}

# Prepare an immutable candidate and update the existing release PR.
copilot-plugin-candidate TAG BRANCH OPERATION="prepare" PROMOTION="manual":
    #!/usr/bin/env bash
    set -euo pipefail
    operation={{ quote(OPERATION) }}
    promotion={{ quote(PROMOTION) }}
    case "$operation:$promotion" in
        prepare:manual|prepare:automatic|promote:manual) ;;
        *) echo "Invalid operation or promotion mode: $operation:$promotion" >&2; exit 1 ;;
    esac
    extra=()
    [[ "$promotion" != automatic ]] || extra+=(--automatic-promotion)
    if env -u GITHUB_TOKEN -u GH_TOKEN {{ npm }} run package:copilot && {{ node }} scripts/copilot-plugin-publish.mjs "$operation" {{ quote(TAG) }} --push --release-branch {{ quote(BRANCH) }} "${extra[@]}"; then
        echo "copilot-plugin-candidate: passed"
    else
        echo "copilot-plugin-candidate: FAILED" >&2
        exit 1
    fi

# Compare the current source build with the immutable catalog tag.
copilot-plugin-verify TAG:
    {{ npm }} run package:copilot
    {{ node }} scripts/copilot-plugin-publish.mjs verify {{ quote(TAG) }} --require-promoted --require-accepted

# A changed release version or catalog pin must match an accepted, promoted build.
copilot-plugin-release-check BASE:
    #!/usr/bin/env bash
    set -euo pipefail
    tag="$({{ node }} scripts/copilot-plugin-release-check.mjs {{ quote(BASE) }})"
    if [[ -n "$tag" ]]; then just copilot-plugin-verify "$tag"; fi
# Compute the next npm version and create a version commit, without tagging.
bump-version:
    uv run --group release python scripts/version.py

# Add the commit and pull request of each line of ## Unreleased in CHANGELOG.md (release; needs `gh`).
changelog-refs BASE="origin/main" *ARGS:
    uv run --no-sync python scripts/changelog_refs.py --base "{{ BASE }}" {{ ARGS }}

# Set X.Y.Z and create a version commit, without tagging.
version VERSION:
    uv run --group release python scripts/version.py "{{ VERSION }}"

# Package and optionally install the VSIX in VS Code.
install-vsix PROFILE="": package
    #!/usr/bin/env bash
    set -euo pipefail
    vsix="out/reports/package/markdown-okf-schema-studio.vsix"
    if ! command -v code >/dev/null 2>&1; then
        echo "VS Code CLI 'code' is unavailable; install manually from $vsix"
        exit 0
    fi
    if [[ -n "{{ PROFILE }}" ]]; then
        code --install-extension "$vsix" --force --profile "{{ PROFILE }}"
    else
        code --install-extension "$vsix" --force
    fi
    echo "Installed $vsix. Reload the VS Code window to activate it."

# Run release validation, package the extension and run gitleaks on the packaged files.
release-check:
    {{ npm }} ci
    {{ npm }} run check-types
    {{ npm }} test
    just sphinx-check
    {{ npm }} run package
    just _gitleaks-vsix

# Mutation campaign on src/core (CR-450, not part of check or preflight; hours on the whole of src/core): compile, TS 7 checker self-test (stops on failure), core phase, others phase (holes only), report in out/reports/mutation/summary.md. Optional sample: comma-separated globs of src/core files (or env STUDIO_MUTATION_FILES).
mutation-core sample="":
    {{ npm }} run compile
    fnm exec -- node scripts/mutation/ts7-checker.mjs --self-test
    rm -f out/reports/mutation/core/hole-ranges.json
    STUDIO_MUTATION_FILES="${STUDIO_MUTATION_FILES:-{{ sample }}}" fnm exec -- node node_modules/@stryker-mutator/core/bin/stryker.js run scripts/stryker.config.mjs
    fnm exec -- node scripts/mutation-report.mjs --others-ranges
    if [ "$(fnm exec -- node -p 'require("./out/reports/mutation/core/hole-ranges.json").length')" != "0" ]; then STUDIO_MUTATION_FILES="${STUDIO_MUTATION_FILES:-{{ sample }}}" fnm exec -- node node_modules/@stryker-mutator/core/bin/stryker.js run scripts/stryker.others.config.mjs; else echo "mutation-core: no hole, others phase skipped"; rm -rf out/reports/mutation/others; fi
    fnm exec -- node scripts/mutation-report.mjs
