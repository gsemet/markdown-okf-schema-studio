"""Check the supply-chain rules of the CI workflows and of the justfile."""

from __future__ import annotations

import fnmatch
import json
import os
import re
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[2]


def _bash() -> str:
    """The bash that runs the workflow scripts. On Windows a bare ``bash`` finds the WSL launcher
    of System32 before PATH, so take the first bash.exe on PATH outside it (Git's)."""
    if os.name != "nt":
        return "bash"
    for directory in os.environ.get("PATH", "").split(os.pathsep):
        candidate = Path(directory) / "bash.exe"
        if directory and "system32" not in directory.lower() and candidate.is_file():
            return str(candidate)
    return "bash"
WORKFLOWS = sorted((ROOT / ".github/workflows").glob("*.yml"))
USES = re.compile(r"^\s*(?:-\s+)?uses:\s*(\S+)(.*)$")
PINNED = re.compile(r"^[\w.-]+/[\w./-]+@[0-9a-f]{40}$")


def _jobs(text: str) -> dict[str, str]:
    """Split a workflow into its job blocks (two-space indented keys under ``jobs:``)."""
    body = text.split("\njobs:\n", 1)[1]
    parts = re.split(r"(?m)^  ([\w-]+):\n", body)
    return dict(zip(parts[1::2], parts[2::2]))


@pytest.mark.parametrize("path", WORKFLOWS, ids=lambda p: p.name)
def test_actions_are_pinned_to_a_commit_sha_with_the_tag_in_a_comment(path: Path) -> None:
    for line in path.read_text().splitlines():
        match = USES.match(line)
        if not match or match.group(1).startswith("./"):
            continue
        assert PINNED.match(match.group(1)), f"{path.name}: not SHA-pinned: {line.strip()}"
        assert re.match(r"\s*#\s*v\d", match.group(2)), f"{path.name}: tag comment missing: {line.strip()}"


@pytest.mark.parametrize("path", WORKFLOWS, ids=lambda p: p.name)
def test_every_job_declares_its_own_permissions(path: Path) -> None:
    for name, block in _jobs(path.read_text()).items():
        assert re.search(r"(?m)^    permissions:", block), f"{path.name}: job {name} has no permissions"


@pytest.mark.parametrize("path", WORKFLOWS, ids=lambda p: p.name)
def test_workflow_default_permissions_are_read_only(path: Path) -> None:
    top = re.search(r"(?m)^permissions:\n((?:  .*\n)+)", path.read_text())
    assert top, f"{path.name}: no workflow-level permissions"
    assert "write" not in top.group(1), f"{path.name}: workflow-level write permission"


def test_release_job_keeps_dependency_install_scripts_off() -> None:
    text = (ROOT / ".github/workflows/release.yml").read_text()
    assert "npm ci --ignore-scripts" in text
    assert "patch-myst-imports" not in text


def test_release_publishes_to_the_marketplace_with_trusted_publishing() -> None:
    publishing = _release()["jobs"]["publish"]
    assert publishing["permissions"]["id-token"] == "write"
    publish = _step("Publish to VS Code Marketplace")
    for flag in (
        "--oidc",
        "--skip-duplicate",
        '--packagePath "$RUNNER_TEMP/release-files/markdown-okf-schema-studio.vsix"',
    ):
        assert flag in publish["run"]
    assert "env" not in publish
    assert "VSCE_PAT" not in RELEASE.read_text()
    names = [step.get("name") for step in publishing["steps"]]
    assert "Verify Marketplace token" not in names
    assert names.index("Publish to VS Code Marketplace") < names.index(
        "Attach VSIX and images to GitHub release"
    )


def test_release_publishes_to_open_vsx_with_trusted_publishing() -> None:
    publishing = _release()["jobs"]["publish"]
    assert publishing["permissions"]["id-token"] == "write"
    assert publishing["environment"] == "release"
    publish = _step("Publish to Open VSX")
    for part in (
        "npx --no-install ovsx publish",
        "--trusted-publishing",
        "--skip-duplicate",
        '--packagePath "$RUNNER_TEMP/release-files/markdown-okf-schema-studio.vsix"',
    ):
        assert part in publish["run"]
    assert "env" not in publish
    assert "continue-on-error" not in publish
    assert "OVSX_PAT" not in RELEASE.read_text()
    names = [step.get("name") for step in publishing["steps"]]
    assert names.index("Publish to VS Code Marketplace") < names.index("Publish to Open VSX")
    assert names.index("Attach VSIX and images to GitHub release") < names.index(
        "Publish to Open VSX"
    )


def test_the_version_push_dispatches_release_yml_so_its_token_names_release_yml() -> None:
    job = _ci_jobs()["release"]
    for key in ("uses", "with", "secrets"):
        assert key not in job
    assert job["permissions"] == {"actions": "write"}
    steps = [s for s in job["steps"] if s.get("name") == "Dispatch Release VSIX with the tag"]
    assert len(steps) == 1
    step = steps[0]
    for part in ("gh workflow run release.yml", '--ref "$DEFAULT_BRANCH"', '-f tag="$TAG"'):
        assert part in step["run"]
    assert "${{" not in step["run"]
    assert step["env"]["TAG"] == "${{ needs.tag-release.outputs.tag }}"
    assert step["env"]["DEFAULT_BRANCH"] == "${{ github.event.repository.default_branch }}"
    assert step["env"]["GH_TOKEN"] == "${{ github.token }}"
    assert step["env"]["GH_REPO"] == "${{ github.repository }}"
    triggers = _release()[True]
    assert "workflow_call" not in triggers
    assert triggers["workflow_dispatch"]["inputs"]["tag"]["required"] is True
    assert "push" in triggers
    for workflow in WORKFLOWS:
        assert "uses: ./.github/workflows/release.yml" not in workflow.read_text()
    publishing = _release()["jobs"]["publish"]
    assert publishing["environment"] == "release"
    assert publishing["permissions"]["id-token"] == "write"


def test_static_ci_target_runs_an_online_audit_of_production_dependencies() -> None:
    justfile = (ROOT / "justfile").read_text()
    audit = re.search(r"(?m)^audit:\n((?:    .*\n)+)", justfile)
    assert audit, "no audit target"
    assert "audit --omit=dev --audit-level=high" in audit.group(1)
    assert "--offline" not in audit.group(1)
    static = re.search(r'(?m)^ci-static SCOPE="":\n((?:    .*\n)+)', justfile)
    assert static and "just audit" in static.group(1)


# A job downstream of a skipped job carries an implicit success() that is false, so it is skipped
# too. The heavy jobs are skipped on a pull request; every job below them must opt out of that
# default.
CI = ROOT / ".github/workflows/ci.yml"


# `report` merges whatever artifacts exist, including after a failed or skipped job. On a pull request
# out of the visual scope it is skipped on purpose (its `if` reads `needs.visual-scope.outputs.visual`).
REPORTS_WHATEVER_HAPPENED = {"report"}


def _ci_jobs() -> dict[str, dict]:
    import yaml

    return yaml.safe_load(CI.read_text())["jobs"]


def _needs(job: dict) -> list[str]:
    needs = job.get("needs", [])
    return [needs] if isinstance(needs, str) else list(needs)


def _opts_out_of_skip(condition: str) -> bool:
    return "!cancelled()" in condition or "always()" in condition


def _after_a_skippable_job(jobs: dict[str, dict]) -> set[str]:
    """Jobs with a possibly skipped ancestor: skippable jobs propagate through ``needs``."""
    # A job is skippable on its own when it has an ``if`` that does not opt out of the skip.
    skippable = {n for n, j in jobs.items() if "if" in j and not _opts_out_of_skip(str(j["if"]))}
    downstream: set[str] = set()
    changed = True
    while changed:
        changed = False
        for name, job in jobs.items():
            if name not in downstream and any(
                need in skippable or need in downstream for need in _needs(job)
            ):
                downstream.add(name)
                changed = True
    return downstream


# @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S5
def test_every_job_after_a_skippable_job_opts_out_of_the_implicit_success() -> None:
    jobs = _ci_jobs()
    for name in sorted(_after_a_skippable_job(jobs)):
        condition = str(jobs[name].get("if", ""))
        assert _opts_out_of_skip(condition), f"{name}: needs a skippable job but has no !cancelled()"
        if name in REPORTS_WHATEVER_HAPPENED:
            continue
        # The aggregate job checks every result itself in its script (join(needs.*.result)).
        checked = re.search(r"needs\.[\w-]+\.result", condition) or "join(needs.*.result" in str(jobs[name])
        assert checked, f"{name}: no explicit needs.<job>.result check in: {condition}"


# @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S4
# @tests_req SwRS-MDOKFSTUDIO-DELIV-035#S7
def test_tag_release_runs_on_a_push_to_main_when_the_checks_passed() -> None:
    condition = str(_ci_jobs()["tag-release"]["if"])
    for part in ("!cancelled()", "needs.checks.result == 'success'", "github.event_name == 'push'",
                 "github.ref == 'refs/heads/main'"):
        assert part in condition, f"tag-release: {part} missing from: {condition}"


# @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S6
@pytest.mark.parametrize("name", ["release", "pages"])
def test_release_and_pages_run_when_a_tag_was_created(name: str) -> None:
    condition = str(_ci_jobs()[name]["if"])
    for part in ("!cancelled()", "needs.tag-release.result == 'success'",
                 "needs.tag-release.outputs.tag != ''"):
        assert part in condition, f"{name}: {part} missing from: {condition}"


# The release workflow checks out the tag. A manual dispatch runs the notes script of the workflow's
# own ref, so a fix on main can release an older tag; a tag push keeps the tag's; the version push
# is a dispatch.
RELEASE = ROOT / ".github/workflows/release.yml"
DISPATCH = "github.event_name == 'workflow_dispatch'"


def _release() -> dict:
    import yaml

    return yaml.safe_load(RELEASE.read_text())


def _release_steps() -> list[dict]:
    return [step for job in ("package", "publish") for step in _release()["jobs"][job]["steps"]]  # in run order


def _step(name: str) -> dict:
    steps = [step for step in _release_steps() if step.get("name") == name]
    assert len(steps) == 1, f"release.yml: no single step named {name!r}"
    return steps[0]


# @tests_req SwRS-MDOKFSTUDIO-DELIV-006#S2
# @tests_req SwRS-MDOKFSTUDIO-DELIV-006#S3
def test_release_dispatch_runs_the_notes_script_of_the_workflow_ref() -> None:
    load = _step("Load the release notes script of the workflow ref")
    assert DISPATCH in str(load["if"])
    assert 'git show "$GITHUB_SHA:scripts/release_notes.py"' in load["run"]
    assert '"$RUNNER_TEMP/tools/release_notes.py"' in load["run"]
    step = _step("Prepare the reviewed release notes (workflow ref script)")
    condition = str(step["if"])
    assert DISPATCH in condition and "inputs.notes != 'placeholder'" in condition
    assert step["run"].strip() == 'uv run python "$RUNNER_TEMP/tools/release_notes.py" --prepare "$RELEASE_TAG" --assets "$RUNNER_TEMP/release-assets"'
    steps = _release_steps()
    assert steps.index(load) < steps.index(step)


# @tests_req SwRS-MDOKFSTUDIO-DELIV-006#S2
# @tests_req SwRS-MDOKFSTUDIO-DELIV-006#S3
def test_release_tag_push_runs_the_notes_script_of_the_tag() -> None:
    step = _step("Prepare the reviewed release notes")
    assert str(step["if"]) == "github.event_name != 'workflow_dispatch'"
    assert step["run"].strip() == 'uv run python scripts/release_notes.py --prepare "$RELEASE_TAG" --assets "$RUNNER_TEMP/release-assets"'
    checkout = [s for s in _release()["jobs"]["package"]["steps"] if str(s.get("uses", "")).startswith("actions/checkout@")]
    assert len(checkout) == 1
    assert checkout[0]["with"]["ref"] == "${{ inputs.tag || github.ref_name }}"
    assert checkout[0]["with"]["lfs"] is True, "the images to attach are in Git LFS"


# @tests_req SwRS-MDOKFSTUDIO-DELIV-006#S2
def test_release_prepares_the_notes_before_publishing_and_attaches_the_images() -> None:
    steps = _release_steps()
    publish = _step("Publish to VS Code Marketplace")
    attach = _step("Attach VSIX and images to GitHub release")
    assert steps.index(_step("Prepare the reviewed release notes")) < steps.index(publish)
    assert attach["with"]["body_path"] == "${{ runner.temp }}/release-files/release-notes.md"
    assert attach["with"]["files"].splitlines() == [
        "${{ runner.temp }}/release-files/markdown-okf-schema-studio.vsix",
        "${{ runner.temp }}/release-files/markdown-okf-schema-studio-embed-*.tgz",
        "${{ runner.temp }}/release-files/assets/*",
    ]


def test_release_builds_the_embed_package_and_attaches_its_tgz() -> None:
    steps = _release_steps()
    build = _step("Package the embeddable Studio")
    assert build["run"].strip() == "npm run package:embed" and "uses" not in build
    # Built before the first publication: a failing package stops the release before anything is public.
    assert steps.index(_step("Prepare the reviewed release notes")) < steps.index(build) < steps.index(_step("Publish to VS Code Marketplace"))
    attach = _step("Attach VSIX and images to GitHub release")
    assert "${{ runner.temp }}/release-files/markdown-okf-schema-studio-embed-*.tgz" in attach["with"]["files"].splitlines()
    assert steps.index(attach) < steps.index(_step("Publish to Open VSX"))
    assert "npm publish" not in RELEASE.read_text()  # attached to the GitHub release only


# @tests_req SwRS-MDOKFSTUDIO-DELIV-006#S3
def test_the_repository_check_includes_the_release_notes() -> None:
    # `check` used to be one dependency line and is now a recipe that hands its steps to
    # scripts/run-steps.sh, one per line (`step` or `step:prerequisite`): the steps are read there.
    justfile = (ROOT / "justfile").read_text()
    recipe = justfile.split("\ncheck:\n", 1)[1].split("\n\n", 1)[0]
    steps = [line.strip().rstrip("\\").strip().split(":")[0] for line in recipe.splitlines() if line.startswith("        ")]
    assert "release-notes-check" in steps


def test_preflight_skips_only_the_stages_that_need_linux_or_macos_on_windows() -> None:
    justfile = (ROOT / "justfile").read_text()
    recipe = justfile.split("\npreflight: ")[1].split("\n\n")[0]
    static = recipe.index("just ci-static")
    security = recipe.index("just ci-security || failures=$((failures + 1))")
    skip = recipe.index('"{{ os() }}" == "windows"')
    assert static < security < skip < recipe.index("just ci-visual")
    skipped = recipe[skip:recipe.index("just ci-visual")]
    assert 'exit "$failures"' in skipped
    assert ('echo "preflight: visual, equality, viewer-graph, embed, integration, acceptance, perf, report and gallery stages skipped on '
            'Windows; CI runs them (just perf-kpi compares the performance KPIs on this machine)"') in skipped


def _ci_visual(tmp_path: Path, part: str, red: str = "", recipe: str = "ci-visual") -> tuple["subprocess.CompletedProcess[str]", list[str]]:
    """Run `just ci-visual PART` (or ``recipe``) in ``tmp_path``, with npm and uv replaced by scripts
    that log each call; the npm call that contains ``red`` fails."""
    import shutil
    import subprocess

    (tmp_path / "scripts").mkdir(exist_ok=True)
    for script in ("e2e-campaign.mjs", "run-e2e.mjs"):
        shutil.copy(ROOT / "scripts" / script, tmp_path / "scripts")
    (tmp_path / "fake-npm.sh").write_text(
        'echo "npm $* chromium=${STUDIO_REQUIRE_CHROMIUM:-}${STUDIO_EQUALITY_SHARD:+ shard=$STUDIO_EQUALITY_SHARD}" >> calls\n'
        'echo "$STUDIO_E2E_STARTED_AT" >> campaign-starts\n'
        'if [[ -n "$RED" && "$*" == *"$RED"* ]]; then exit 1; fi\n', newline="\n")
    (tmp_path / "bin").mkdir(exist_ok=True)
    fake_uv = tmp_path / "bin" / "uv"
    fake_uv.write_text('#!/usr/bin/env bash\necho "uv $*" >> calls\n', newline="\n")
    fake_uv.chmod(0o755)
    calls = tmp_path / "calls"
    calls.write_text("")
    result = subprocess.run(
        ["just", "--justfile", str(ROOT / "justfile"), "--working-directory", str(tmp_path), recipe, part],
        env={**os.environ, "PATH": f"{tmp_path / 'bin'}{os.pathsep}{os.environ['PATH']}",
             "STUDIO_NPM": "bash fake-npm.sh", "RED": red, "STUDIO_REQUIRE_CHROMIUM": "", "STUDIO_EQUALITY_SHARD": ""},
        capture_output=True,
        text=True,
    )
    return result, calls.read_text().splitlines()


PART_1_CALLS = ["npm run test:visual -- --part 1 chromium=", "npm run test:breakout chromium=1"]
PART_2_CALLS, PART_3_CALLS, PART_4_CALLS = ([f"npm run test:visual -- --part {n} chromium="] + ["npm run test:walks chromium=1"] * (n == 3) for n in (2, 3, 4))
MERGE_CALL = "uv run --no-sync --group docs python test/visual/merge_parts.py"


# @tests_req SwRS-MDOKFSTUDIO-DELIV-035#S5
@pytest.mark.parametrize(("part", "expected"), [("1", PART_1_CALLS), ("2", PART_2_CALLS),
                                                ("3", PART_3_CALLS), ("4", PART_4_CALLS),
                                                ("", [*PART_1_CALLS, *PART_2_CALLS, *PART_3_CALLS, *PART_4_CALLS, MERGE_CALL])])
def test_ci_visual_runs_the_table_breakout_width_tests_with_chromium_required(
    tmp_path: Path, part: str, expected: list[str]
) -> None:
    # What an earlier run left behind, in the folders a full run (capture.py, no --part) purges.
    stale = [tmp_path / "out/reports" / name for name in (
        "e2e/screenshots/run-manifest.part-1.json",
        "visual/first-gap/rendering-core/v00-removed.json",
        "visual/width-margins/layout-width/v00-removed.json",
    )]
    render_manifest = tmp_path / "out/reports/visual/manifest.json"
    for path in [*stale, render_manifest]:
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text("{}")
    result, calls = _ci_visual(tmp_path, part)
    assert result.returncode == 0 and "ci-visual: passed" in result.stdout, result.stderr
    assert calls == expected
    # Only the run of the four parts removes them; a part job keeps what it holds.
    assert [path.exists() for path in stale] == [bool(part)] * len(stale)
    assert render_manifest.exists()
    campaign = json.loads((tmp_path / "out/reports/e2e/campaign-visual.json").read_text())
    assert campaign["command"] == "just ci-visual"
    # Every npm step, the four parts of a run with no part included, carries the one campaign start.
    starts = (tmp_path / "campaign-starts").read_text().splitlines()
    assert starts == [campaign["startedAt"]] * (len(expected) - (MERGE_CALL in expected))
    scripts = json.loads((ROOT / "package.json").read_text())["scripts"]
    chromium_files = [
        f"out/test/page/{name}.test.js"
        for name in ("tableBreakout", "codeBlockBreakout", "codeBlockRightMargin", "alignedFloatLayout", "commentRestyle", "insertHoverInChromium", "frameReadsInChromium", "readerScrollInChromium", "ownScrollInChromium",
                     "longPageInChromium", "commentThreadActionInChromium", "renderWorkerInChromium", "standaloneFrameInChromium",
                     "standaloneEnginesInChromium", "standaloneThemeInChromium", "contentPatchDeltaInChromium", "editCostInChromium", "commentEscapeInChromium", "percentCommentLineInChromium")]
    chromium_files += [f"out/test/host-web/{name}.test.js" for name in ("studioInChromium", "hostBridgeInChromium", "fieldUndoInChromium", "longPageInChromium", "commentThenEditInChromium", "commentEscapeInChromium", "findReplaceInChromium")]
    assert scripts["test:breakout"].endswith(" ".join(chromium_files))
    assert scripts["test:equality"].startswith("npm run bundle:web-host && ") and "editEquality" not in scripts["test:breakout"]
    assert scripts["test:equality"].endswith(" ".join(f"out/test/{layer}/editEqualityInChromium.test.js" for layer in ("page", "host-web")))
    # The embedded Studio's tests load the web host bundle: it is built before they run.
    assert scripts["test:breakout"].startswith("npm run bundle:web-host && ")
    assert scripts["test:walks"] == 'node scripts/node-test.mjs walks "out/test/walks/*.test.js"'


# @tests_req SwRS-MDOKFSTUDIO-DELIV-035#S5
def test_ci_visual_runs_every_step_and_fails_when_one_is_red(tmp_path: Path) -> None:
    result, calls = _ci_visual(tmp_path, "", red="--part 1")
    assert calls == [*PART_1_CALLS, *PART_2_CALLS, *PART_3_CALLS, *PART_4_CALLS, MERGE_CALL]
    assert result.returncode == 1 and "ci-visual: FAILED" in result.stderr


# @tests_req SwRS-MDOKFSTUDIO-DELIV-035#S5
@pytest.mark.parametrize("part", ["5", "0", "1 2", "all"])
def test_ci_visual_refuses_another_part(tmp_path: Path, part: str) -> None:
    result, calls = _ci_visual(tmp_path, part)
    assert result.returncode == 2, result.stderr
    assert f"usage: just ci-visual [1|2|3|4]; got '{part}'" in result.stderr
    assert calls == [] and not (tmp_path / "out").exists()


# @tests_req SwRS-MDOKFSTUDIO-DELIV-035#S5
def test_the_report_target_merges_the_visual_parts_before_anything_reads_the_run_manifest() -> None:
    recipe = (ROOT / "justfile").read_text().split("\nci-report ")[1].split("\n\n")[0]
    merge = recipe.index(f"{MERGE_CALL} || failed=1")
    assert merge < recipe.index("{{ npm }} run compile") < recipe.index("{{ npm }} run review:finish")


# @tests_req SwRS-MDOKFSTUDIO-DELIV-035#S5
def test_the_visual_stage_runs_in_four_jobs_each_within_its_time_budget() -> None:
    jobs = _ci_jobs()
    names = ("visual", "visual-2", "visual-3", "visual-4")
    for name, part in zip(names, (1, 2, 3, 4), strict=True):
        job = jobs[name]
        assert job["timeout-minutes"] == 12
        # Side by side: each needs only the scope job, and none needs another part. No matrix: four named jobs.
        assert "strategy" not in job
        assert next(s for s in job["steps"] if UPLOAD in str(s.get("uses", "")))["if"] == "always()"
        assert _needs(job) == ["visual-scope"] and job["if"] == "needs.visual-scope.outputs.visual == 'true'"
        runs = [s["run"] for s in job["steps"] if "just ci-visual" in str(s.get("run", ""))]
        assert runs == [f"just ci-visual {part}"]
        assert name in _needs(jobs["report"]) and name in _needs(jobs["checks"])
    restores = {name: [s["with"] for s in jobs[name]["steps"] if "actions/cache/restore@" in str(s.get("uses", ""))]
                for name in names}
    assert len(restores["visual"]) == 1
    # One job saves the Ubuntu package archives; the other parts only restore them.
    for name in names[1:]:
        assert restores[name] == restores["visual"]
        assert "actions/cache/save@" not in str(jobs[name]["steps"])


def test_ci_viewer_graph_is_its_own_target_and_preflight_runs_it_after_visual() -> None:
    justfile = (ROOT / "justfile").read_text()
    recipe = justfile.split("\nci-viewer-graph:")[1].split("\n\n")[0]
    report = recipe.index("just requirements-chunks")
    test = recipe.index("STUDIO_REQUIRE_CHROMIUM=1 STUDIO_REQUIRE_REQUIREMENTS_REPORT=1 {{ npm }} run test:viewer-graph")
    assert report < test < recipe.index("ci-viewer-graph: passed") < recipe.index("ci-viewer-graph: FAILED")
    chunks_recipe = justfile.split("\nrequirements-chunks:")[1].split("\n\n")[0]
    assert "--html-chunks out/requirements-chunks" in chunks_recipe and "--folder-links" in chunks_recipe and "--require-diagrams" in chunks_recipe
    assert "--output-summary-md" not in chunks_recipe and "status" not in chunks_recipe
    visual = justfile.split('\nci-visual PART="":')[1].split("\n\n")[0]
    assert "viewer-graph" not in visual and "requirements-report" not in visual and "requirements-chunks" not in visual
    preflight = justfile.split("\npreflight: ")[1].split("\n\n")[0]
    assert preflight.index("just ci-visual") < preflight.index("just ci-viewer-graph") < preflight.index("just ci-integration")


def test_the_viewer_graph_job_has_its_own_time_budget_and_gates_the_checks() -> None:
    jobs = _ci_jobs()
    job = jobs["viewer-graph"]
    assert job["timeout-minutes"] == 15
    runs = [s["run"] for s in job["steps"] if "run" in s]
    assert "just ci-viewer-graph" in runs
    assert not any(run.startswith("just ci-visual") for run in runs)
    assert _uploads(jobs)["viewer-graph"] == ["reports-viewer-graph" + ATTEMPT_SUFFIX]
    assert "viewer-graph" in _needs(jobs["checks"])
    for name in ("visual", "visual-2", "visual-3", "visual-4"):
        assert "just ci-viewer-graph" not in [s.get("run") for s in jobs[name]["steps"]]


# The two dependency groups of the security scan, each alone in its environment under .venv/: their
# pins conflict, and a syncing `uv run` of the main environment would swap their packages.
SCAN_GROUPS = ("security", "plugin-scanner")


def _recipe(justfile: str, header: str) -> str:
    return justfile.split(f"\n{header}")[1].split("\n\n")[0]


def _environment_split_problems(justfile: str) -> list[str]:
    """Every line of a justfile that puts a scan group in the main environment, or that syncs or
    runs for the scan outside the two nested environments."""
    commands = [line.strip() for line in justfile.splitlines() if not line.strip().startswith("#")]
    problems = [
        f"adds a scan group to an environment: {command}"
        for command in commands
        if re.search(r"\buv (sync|run)\b", command)
        and re.search(rf"--group[ =]({'|'.join(SCAN_GROUPS)})(?![\w-])", command)
    ]
    for command in commands:
        for group in re.findall(rf"--only-group[ =]({'|'.join(SCAN_GROUPS)})(?![\w-])", command):
            if f'UV_PROJECT_ENVIRONMENT="$root/.venv/{group}" uv ' not in command:
                problems.append(f"does not set the environment of {group}: {command}")
    environment = rf'UV_PROJECT_ENVIRONMENT="\$root/\.venv/({"|".join(SCAN_GROUPS)})" uv run --no-sync --project "\$root" '
    for line in _recipe(justfile, "security-scan:").splitlines():
        command = line.strip()
        if not command.startswith("#") and len(re.findall(r"\buv run\b", command)) != len(re.findall(environment, command)):
            problems.append(f"runs outside the scan environments: {command}")
    return problems


def test_the_scan_groups_never_enter_the_main_environment() -> None:
    justfile = (ROOT / "justfile").read_text()
    assert _environment_split_problems(justfile) == []
    for group in SCAN_GROUPS:
        assert f'UV_PROJECT_ENVIRONMENT="$root/.venv/{group}" uv sync --only-group {group}\n' in justfile
    # detect-secrets, semgrep, plugin-scanner, the gitleaks pin check, its three scopes and its binary
    # test, the manifest check and the summary.
    assert len(re.findall(r"\buv run\b", _recipe(justfile, "security-scan:"))) == 10
    for header in ("dev: ", 'dev-ci STAGE="":', "update:"):
        assert "just _security-envs" in _recipe(justfile, header), header
    assert "uv sync --group" not in _recipe(justfile, "_security-envs:")


@pytest.mark.parametrize(
    "line",
    [
        "uv sync --group docs --group security",
        "uv run --no-sync --group plugin-scanner plugin-scanner --version",
        "uv sync --only-group security",
        'UV_PROJECT_ENVIRONMENT="$root/.venv/security" uv sync --only-group plugin-scanner',
    ],
)
def test_a_justfile_that_mixes_the_scan_environments_is_refused(line: str) -> None:
    justfile = f"{(ROOT / 'justfile').read_text()}\nmixed:\n    {line}\n"
    problems = _environment_split_problems(justfile)
    assert len(problems) == 1 and problems[0].endswith(line), problems


def test_a_scan_command_outside_the_scan_environments_is_refused() -> None:
    shipped = (ROOT / "justfile").read_text()
    prefix = 'UV_PROJECT_ENVIRONMENT="$root/.venv/security" uv run --no-sync --project "$root" pytest'
    assert prefix in shipped
    problems = _environment_split_problems(shipped.replace(prefix, "uv run --no-sync pytest", 1))
    assert len(problems) == 1 and problems[0].startswith("runs outside the scan environments"), problems


def test_the_security_job_runs_the_scan_alone_and_gates_the_checks() -> None:
    jobs = _ci_jobs()
    job = jobs["security"]
    assert job["runs-on"] == "ubuntu-latest"
    assert job["permissions"] == {"contents": "read"}
    assert job["timeout-minutes"] == 15
    assert "needs" not in job and "if" not in job, "the scan runs on every pull request and push"
    steps = job["steps"]
    # Two targets; the other commands fetch the Git LFS files the VSIX packs.
    assert [s["run"] for s in steps if "run" in s] == [
        "git lfs pull", "git lfs fsck", "just dev-ci security", "just ci-security"]
    assert [s["uses"].split("@")[0] for s in steps if "uses" in s] == [
        "actions/checkout", "actions/setup-node", "astral-sh/setup-uv", "extractions/setup-just",
        "actions/upload-artifact"]
    assert steps[0]["with"] == {"lfs": True}, "the VSIX packs the content of the LFS files"
    upload = steps[-1]
    assert upload["if"] == "always()"
    assert upload["with"]["name"] == "reports-security" + ATTEMPT_SUFFIX
    assert upload["with"]["path"] == "out/reports/security/"
    assert "security" in _needs(jobs["checks"])
    recipe = _recipe((ROOT / "justfile").read_text(), "ci-security:")
    assert recipe.index("just security-scan") < recipe.index("ci-security: passed") < recipe.index("ci-security: FAILED")


def _locked_screen_run(tmp_path: Path, *arguments: str) -> "subprocess.CompletedProcess[str]":
    import subprocess

    return subprocess.run(
        ["just", "--justfile", str(ROOT / "justfile"), "--working-directory", str(tmp_path), *arguments],
        env={**os.environ, "STUDIO_SCREEN_LOCKED": "1"},
        capture_output=True,
        text=True,
    )


# The ci-acceptance case: a locked screen stops the target with exit code 3 before it runs anything.
# @tests_req SwRS-MDOKFSTUDIO-DELIV-035#S1
@pytest.mark.parametrize(
    ("arguments", "dispatch"),
    [
        (["ci-integration"], "heavy=true"),
        (["ci-stress", "1"], "heavy=true"),
        (["ci-acceptance", "trust-security"], "heavy=true"),
        (["ci-perf"], "heavy=true"),
        (["perf-kpi"], "heavy=true"),
    ],
)
def test_ci_integration_and_stress_stop_on_a_locked_screen(
    tmp_path: Path, arguments: list[str], dispatch: str
) -> None:
    result = _locked_screen_run(tmp_path, *arguments)
    assert result.returncode == 3
    assert "screen locked" in result.stderr
    assert f"{arguments[0]}: screen locked" in result.stderr
    assert "gh workflow run ci.yml --ref" in result.stderr
    assert f"-f {dispatch}" in result.stderr
    assert "Unlock the screen" in result.stderr
    assert "caffeinate" in result.stderr
    assert not (tmp_path / "out").exists()


def _just_run(tmp_path: Path, *arguments: str) -> "subprocess.CompletedProcess[str]":
    import subprocess

    return subprocess.run(
        ["just", "--justfile", str(ROOT / "justfile"), "--working-directory", str(tmp_path), *arguments],
        capture_output=True,
        text=True,
    )


def _git_config_longpaths(repository: Path) -> str:
    import subprocess

    return subprocess.run(
        ["git", "-C", str(repository), "config", "--local", "--get", "core.longpaths"],
        capture_output=True,
        text=True,
    ).stdout.strip()


def test_dev_lists_the_long_paths_step_first_on_windows_only(tmp_path: Path) -> None:
    result = _just_run(tmp_path, "--dry-run", "dev")
    assert result.returncode == 0
    # `--dry-run` prints the commands to stderr.
    if os.name == "nt":
        assert "git config core.longpaths true" in result.stderr
        assert result.stderr.index("git config core.longpaths true") < result.stderr.index("fnm install")
    else:
        assert "git config" not in result.stderr


def test_the_long_paths_step_sets_the_config_of_a_git_repository_on_windows_only(tmp_path: Path) -> None:
    import subprocess

    subprocess.run(["git", "init", "--quiet", str(tmp_path)], check=True)
    result = _just_run(tmp_path, "_git-long-paths")
    assert result.returncode == 0, result.stderr
    assert _git_config_longpaths(tmp_path) == ("true" if os.name == "nt" else "")


def test_the_long_paths_step_does_nothing_outside_a_git_work_tree(tmp_path: Path) -> None:
    result = _just_run(tmp_path, "_git-long-paths")
    assert result.returncode == 0, result.stderr
    assert not (tmp_path / ".git").exists()


@pytest.mark.parametrize(
    ("integration", "acceptance", "perf", "locked", "failures"),
    [
        (3, 3, 0, "integration and acceptance", 2),
        (3, 0, 0, "integration", 1),
        (0, 3, 0, "acceptance", 1),
        (1, 3, 0, "acceptance", 2),
        (0, 0, 0, "", 0),
        # A red stage still has reports: report and gallery run.
        (1, 1, 0, "", 2),
        # Neither report nor gallery needs the perf run (the site says when it has none): its locked screen
        # (3) or failure counts one failure, and both still run; with a stage locked it adds its own.
        (0, 0, 3, "", 1),
        (0, 0, 1, "", 1),
        (3, 0, 3, "integration", 2),
    ],
)
def test_preflight_skips_report_and_gallery_when_the_screen_is_locked(
    integration: int, acceptance: int, perf: int, locked: str, failures: int
) -> None:
    import subprocess

    justfile = (ROOT / "justfile").read_text()
    recipe = justfile.split("\npreflight: ")[1].split("\n\n")[0]
    order = ["just ci-visual", "just ci-integration", "just ci-acceptance", "just ci-perf compare", "just ci-report",
             "just ci-gallery"]
    assert [recipe.index(call) for call in order] == sorted(recipe.index(call) for call in order)
    assert "_require-unlocked-screen preflight" in recipe
    assert recipe.index("_require-unlocked-screen") < recipe.index("just ci-visual")
    # The real-window part of the recipe, with `just` replaced by a function giving each stage's exit code.
    part = recipe[recipe.index('locked=""'):recipe.index('if [[ "$failures" -ne 0 ]]')]
    stub = ('just() { case "$1" in ci-integration) return ' + str(integration) + ";; ci-acceptance) return "
            + str(acceptance) + ";; ci-perf) test \"$2\" = compare || echo \"ci-perf run with $2\"; return " + str(perf)
            + ';; *) echo "ran $1";; esac; }\nfailures=0\n')
    result = subprocess.run([_bash(), "-c", f'{stub}{part}\necho "failures=$failures"'],
                            capture_output=True, text=True, check=True)
    assert f"failures={failures}" in result.stdout.splitlines()
    ran = [line for line in result.stdout.splitlines() if line.startswith("ran ")]
    if locked:
        assert ran == []
        for stage in ("ci-report", "ci-gallery"):
            assert f"{stage}: skipped, {locked} did not run (screen locked)" in result.stderr
    else:
        assert ran == ["ran ci-report", "ran ci-gallery"]
        assert "ci-report: skipped" not in result.stderr and "ci-gallery: skipped" not in result.stderr
    assert not any(line.startswith("ci-perf run with") for line in result.stdout.splitlines())
    assert ("ci-perf: skipped, the screen is locked" in result.stderr) == (perf == 3)


# @tests_req SwRS-MDOKFSTUDIO-DELIV-035#S1
@pytest.mark.parametrize(("group", "status", "passed"), [("trust-security", 0, True), ("", 0, True), ("two words", 1, False)])
def test_ci_acceptance_runs_the_group_it_is_given_as_one_argument(
    tmp_path: Path, group: str, status: int, passed: bool
) -> None:
    import shutil
    import subprocess

    (tmp_path / "scripts").mkdir()
    shutil.copy(ROOT / "scripts/e2e-campaign.mjs", tmp_path / "scripts")
    (tmp_path / "fake-npm.sh").write_text(f"printf '<%s>' \"$@\"; echo; exit {status}\n", newline="\n")
    result = subprocess.run(
        ["just", "--justfile", str(ROOT / "justfile"), "--working-directory", str(tmp_path), "ci-acceptance", group],
        env={**os.environ, "STUDIO_NPM": "bash fake-npm.sh", "STUDIO_SCREEN_LOCKED": ""},
        capture_output=True,
        text=True,
    )
    chosen = f"<--><--group><{group}>" if group else ""
    assert f"<run><test:acceptance>{chosen}\n" in result.stdout, result.stderr
    if passed:
        assert result.returncode == 0 and "ci-acceptance: passed" in result.stdout
    else:
        assert result.returncode == 1 and "ci-acceptance: FAILED" in result.stderr


def test_the_acceptance_script_and_the_report_target_read_the_acceptance_stage() -> None:
    scripts = json.loads((ROOT / "package.json").read_text())["scripts"]
    assert scripts["test:acceptance"].endswith("node out/test/integration/run-tests.js --acceptance-only")
    recipe = (ROOT / "justfile").read_text().split("\nci-report ")[1].split("\n\n")[0]
    selection = recipe.index("node scripts/select-acceptance-attempts.mjs || failed=1")
    assert selection < recipe.index("node scripts/e2e-campaign.mjs report")


def test_release_dispatch_can_publish_placeholder_notes(tmp_path: Path) -> None:
    import subprocess

    notes_input = _release()[True]["workflow_dispatch"]["inputs"]["notes"]
    assert notes_input["type"] == "choice"
    assert notes_input["default"] == "reviewed"
    assert set(notes_input["options"]) == {"reviewed", "placeholder"}
    step = _step("Write placeholder release notes")
    assert str(step["if"]) == f"{DISPATCH} && inputs.notes == 'placeholder'"
    subprocess.run([_bash(), "-euo", "pipefail", "-c", step["run"]], cwd=tmp_path, check=True)
    assert (tmp_path / "release-notes.md").read_text().startswith("## Maintenance")
    steps = _release_steps()
    upload = _step("Upload validated notes")
    assert upload["with"]["path"] == "release-notes.md"
    assert steps.index(step) < steps.index(upload)


def _git(repository: Path, *arguments: str) -> str:
    import subprocess

    return subprocess.check_output(["git", *arguments], cwd=repository, text=True).strip()


def _verify_tag(repository: Path, tag: str) -> int:
    import os
    import subprocess

    script = _step("Verify release tag")["run"].replace(
        "${{ github.event.repository.default_branch }}", "main"
    )
    assert "${{" not in script
    return subprocess.run(
        [_bash(), "-c", script],
        cwd=repository,
        env={**os.environ, "RELEASE_TAG": tag},
        capture_output=True,
    ).returncode


@pytest.fixture
def released_main(tmp_path: Path) -> Path:
    """A main branch at version 1.0.0 tagged v1.0.0, as a dispatch from main checks it out."""
    import json

    (tmp_path / "package.json").write_text(json.dumps({"version": "1.0.0"}))
    (tmp_path / "package-lock.json").write_text(
        json.dumps({"version": "1.0.0", "packages": {"": {"version": "1.0.0"}}})
    )
    for arguments in (
        ["init", "--quiet", "-b", "main"],
        ["config", "user.email", "test@example.com"],
        ["config", "user.name", "Release Test"],
        ["add", "."],
        ["commit", "--quiet", "-m", "chore: version 1.0.0"],
        ["tag", "v1.0.0"],
        ["update-ref", "refs/remotes/origin/main", "main"],
        ["checkout", "--quiet", "--detach", "v1.0.0"],
    ):
        _git(tmp_path, *arguments)
    return tmp_path


def test_release_dispatch_from_main_verifies_an_existing_tag(released_main: Path) -> None:
    assert _verify_tag(released_main, "v1.0.0") == 0


def test_release_tag_verification_rejects_a_tag_not_at_head(released_main: Path) -> None:
    _git(released_main, "checkout", "--quiet", "main")
    _git(released_main, "commit", "--quiet", "--allow-empty", "-m", "fix: later")
    _git(released_main, "update-ref", "refs/remotes/origin/main", "main")
    assert _verify_tag(released_main, "v1.0.0") != 0


def test_release_tag_verification_rejects_a_version_mismatch(released_main: Path) -> None:
    _git(released_main, "tag", "v1.0.1")
    assert _verify_tag(released_main, "v1.0.1") != 0


def test_release_tag_verification_rejects_a_tag_off_main(released_main: Path) -> None:
    _git(released_main, "checkout", "--quiet", "-b", "side")
    _git(released_main, "commit", "--quiet", "--allow-empty", "-m", "fix: side")
    _git(released_main, "tag", "-f", "v1.0.0")
    assert _verify_tag(released_main, "v1.0.0") != 0


# @tests_req SwRS-MDOKFSTUDIO-DELIV-006#S2
# @tests_req SwRS-MDOKFSTUDIO-DELIV-006#S3
def test_release_generates_no_notes() -> None:
    assert "COPILOT" not in RELEASE.read_text()
    assert not (ROOT / ".github/workflows/release-notes.yml").exists()


def test_release_checkout_does_not_persist_credentials() -> None:  # every job of release.yml, comment-issues included
    steps = [s for job in _release()["jobs"].values() for s in job["steps"] if str(s.get("uses", "")).startswith("actions/checkout@")]
    assert steps and all(s["with"].get("persist-credentials") is False for s in steps), "checkout must not persist the token"


# The Pages site reuses the end-to-end reports of the latest green heavy run of the tagged commit
# and runs the suite only when there is none.
PAGES = ROOT / ".github/workflows/pages.yml"
SELECT = ROOT / "scripts/select_e2e_run.py"


def _pages() -> dict:
    import yaml

    return yaml.safe_load(PAGES.read_text())


def _pages_step(name: str) -> dict:
    steps = [s for s in _pages()["jobs"]["build-site"]["steps"] if s.get("name", "").startswith(name)]
    assert len(steps) == 1, f"pages.yml: no single step starting with {name!r}"
    return steps[0]


def test_pages_dry_run_needs_no_tag_and_never_deploys() -> None:
    pages = _pages()
    inputs = pages[True]["workflow_dispatch"]["inputs"]
    assert inputs["tag"]["required"] is False
    assert inputs["dry_run"]["type"] == "boolean"
    assert "inputs.dry_run" in str(pages["jobs"]["build-site"]["if"])
    assert pages["jobs"]["deploy-pages"]["needs"] == "build-site"
    assert "!inputs.dry_run" in str(pages["jobs"]["deploy-pages"]["if"])
    assert "environment" not in pages["jobs"]["build-site"]
    assert "pages" not in pages["jobs"]["build-site"]["permissions"]


def test_pages_build_downloads_reports_when_a_run_was_found_and_runs_the_suite_otherwise() -> None:
    used = "steps.usable.outputs.reports == 'true'"
    missing = "steps.usable.outputs.reports != 'true'"
    download = _pages_step("Download the end-to-end reports")
    assert download["if"] == "steps.reports.outputs.run_id != ''"
    assert download["continue-on-error"] is True
    assert download["with"]["run-id"] == "${{ steps.reports.outputs.run_id }}"
    # The selection names the reports artifact of the newest attempt of that run.
    assert download["with"]["name"] == "${{ steps.reports.outputs.artifact }}"
    assert "pattern" not in download["with"]
    decide = _pages_step("Decide whether the downloaded reports are used")
    assert "steps.download.outcome" in str(decide["env"])
    assert _pages_step("Build Pages site from the downloaded reports")["run"] == "just site-assemble"
    assert _pages_step("Build Pages site from the downloaded reports")["if"] == used
    fallback = _pages_step("Build Pages site by running the suite")
    assert fallback["if"] == missing and "just site" in fallback["run"]
    assert "site-assemble" not in fallback["run"]
    assert _pages_step("Install the end-to-end suite dependencies")["if"] == missing


def test_pages_validates_a_requested_run_id_and_scopes_the_token_to_the_selection() -> None:
    build = _pages()["jobs"]["build-site"]
    assert "GH_TOKEN" not in build["env"]
    find = _pages_step("Find the end-to-end reports")
    assert "GH_TOKEN" in find["env"]
    assert "--run-id" in find["run"]
    assert "REQUESTED_RUN_ID" in find["env"]
    for step in build["steps"]:
        if step.get("id") != "reports":
            assert "GH_TOKEN" not in step.get("env", {})


def test_pages_tag_verification_only_applies_to_a_real_deployment() -> None:
    assert _pages_step("Verify deployment tag")["if"] == "env.DEPLOYMENT_TAG != ''"


def test_called_pages_workflow_may_read_actions_to_download_reports() -> None:
    assert _ci_jobs()["pages"]["permissions"]["actions"] == "read"
    assert _pages()["permissions"]["actions"] == "read"


def test_site_recipes_keep_the_local_suite_and_add_the_report_only_path() -> None:
    justfile = (ROOT / "justfile").read_text()
    assert re.search(r"(?m)^site: e2e site-assemble$", justfile)
    assemble = re.search(r"(?m)^site-assemble: requirements-chunks\n((?:    .*\n)+)", justfile)
    assert assemble and "e2e" not in assemble.group(1).replace("e2e-", "")
    assert re.search(r"(?m)^site-from-run RUN_ID:$", justfile)


def test_pages_fallback_clears_leftover_reports_before_the_suite() -> None:
    text = (ROOT / ".github/workflows/pages.yml").read_text()
    step = text.split("Decide whether the downloaded reports are used", 1)[1].split("- name:", 1)[0]
    fallback = step.split("else\n", 2)[-1]
    assert "rm -rf out/reports" in fallback
    assert fallback.index("rm -rf out/reports") < fallback.index('echo "reports=false"')


# A version change on main runs the heavy jobs in its own push run, and tag-release tags it only
# when every heavy job succeeded; Pages then reuses that run's reports.
def _expression(text: str) -> str:
    """A GitHub expression (`${{ }}` optional) as Python over a ``ctx`` lookup."""
    body = re.sub(r"^\$\{\{\s*|\s*\}\}$", "", str(text).strip())
    body = body.replace("cancelled()", "False")
    body = re.sub(r"\b((?:needs|github|inputs|steps)\.[\w.-]*\w)", r'ctx.get("\1", "")', body)
    body = body.replace("&&", " and ").replace("||", " or ")
    return re.sub(r"!(?!=)", " not ", body)


def _context(event: str, *, bump: str = "", heavy: bool = False, **results: str) -> dict:
    """Context of one run: release-check outputs '' when it was skipped (not a push to main)."""
    values = {
        "github.event_name": event,
        "github.ref": "refs/heads/main",
        "inputs.heavy": heavy,
        "needs.release-check.outputs.bump": bump,
        "needs.release-check.result": "success" if event == "push" else "skipped",
    }
    values.update({f"needs.{job}.result": result for job, result in results.items()})
    return values


def _run_if(condition: object, values: dict) -> object:
    """Evaluate a workflow expression of this repository (missing values read as '')."""
    return eval(_expression(str(condition)), {"ctx": values})  # noqa: S307  # nosemgrep: python-eval -- a workflow condition of this repository, in the test's own evaluator


# @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S3
def test_every_needs_reference_names_a_job_the_job_needs() -> None:
    jobs = _ci_jobs()
    for name, job in jobs.items():
        for need in _needs(job):
            assert need in jobs, f"{name}: needs undeclared job {need!r}"
        for referenced in set(re.findall(r"needs\.([\w-]+)\.", str(job))):
            assert referenced in _needs(job), f"{name}: reads needs.{referenced} without needing it"


# @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S1
# @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S4
def test_release_check_detects_a_version_change_on_a_push_to_main() -> None:
    job = _ci_jobs()["release-check"]
    assert _run_if(job["if"], _context("push"))
    assert not _run_if(job["if"], _context("pull_request"))
    assert not _run_if(job["if"], _context("workflow_dispatch", heavy=True))
    assert job["outputs"]["bump"] == "${{ steps.bump.outputs.bump }}"
    step = next(s for s in job["steps"] if s.get("id") == "bump")
    assert 'scripts/version.py --bump-since "$BEFORE_SHA"' in step["run"]
    assert step["env"]["BEFORE_SHA"] == "${{ github.event.before }}"


# @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S1
# @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S2
@pytest.mark.parametrize("name", ["integration", "acceptance", "stress", "perf"])
def test_heavy_jobs_run_on_every_push_to_main_and_on_a_heavy_dispatch(name: str) -> None:
    job = _ci_jobs()[name]
    assert "release-check" in _needs(job)
    condition = job["if"]
    assert _run_if(condition, _context("push", bump="true"))
    assert _run_if(condition, _context("push", bump="false"))
    assert _run_if(condition, _context("workflow_dispatch", heavy=True))
    assert not _run_if(condition, _context("pull_request"))
    assert not _run_if(condition, _context("workflow_dispatch", heavy=False))


# @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S1
# @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S6
def test_gallery_runs_on_a_heavy_dispatch_when_integration_and_report_passed() -> None:
    import yaml

    job = _ci_jobs()["gallery"]
    assert set(_needs(job)) == {"integration", "report"}
    gallery_input = yaml.safe_load(CI.read_text())[True]["workflow_dispatch"]["inputs"]["gallery"]
    assert gallery_input["type"] == "boolean"
    assert gallery_input["default"] is True

    def runs(event: str = "workflow_dispatch", *, heavy: bool = True, gallery: bool = True,
             integration: str = "success", report: str = "success") -> bool:
        values = _context(event, heavy=heavy, integration=integration, report=report)
        values["inputs.gallery"] = gallery
        return bool(_run_if(job["if"], values))

    assert runs()
    assert not runs(integration="failure")
    assert not runs(report="failure")
    assert not runs(report="skipped")
    assert not runs(heavy=False)
    assert not runs(gallery=False)
    assert not runs("pull_request")
    assert not runs("push")


XVFB_SCREEN = "2600x1440x24"


def test_every_xvfb_screen_is_wider_than_the_emulated_viewports() -> None:
    """CR 326: the default 1280x1024 screen dropped clicks past x=1280 (2400 px is the widest viewport)."""
    import re

    calls = re.findall(r"xvfb-run [^\n]*", CI.read_text())
    assert len(calls) == 5
    for call in calls:
        match = re.search(r'-s "-screen 0 (\d+)x(\d+)x\d+"', call)
        assert match is not None, call
        assert int(match.group(1)) >= 2600 and int(match.group(2)) >= 1440, call


def _steps_before_the_window(job: dict) -> list[dict]:
    steps = job["steps"]
    return steps[:next(i for i, s in enumerate(steps) if "xvfb-run" in str(s.get("run", "")))]


# @tests_req SwRS-MDOKFSTUDIO-DELIV-035#S1
def test_the_acceptance_job_runs_one_window_job_per_group_within_its_own_budget() -> None:
    jobs = _ci_jobs()
    job, integration = jobs["acceptance"], jobs["integration"]
    assert job["if"] == integration["if"] and _needs(job) == _needs(integration) == ["release-check"]
    assert job["runs-on"] == "ubuntu-latest" and job["permissions"] == {"contents": "read"}
    assert job["strategy"]["fail-fast"] is False
    assert "continue-on-error" not in job
    # The same checkout and set-up as the integration job.
    assert _steps_before_the_window(job) == _steps_before_the_window(integration)
    test = next(s for s in job["steps"] if "ci-acceptance" in str(s.get("run", "")))
    assert test["run"] == f'xvfb-run --auto-servernum -s "-screen 0 {XVFB_SCREEN}" just ci-acceptance "${{{{ matrix.group }}}}"'
    assert test["env"] == {"STUDIO_VIEWPORT_GUARD": "strict"}
    assert 0 < test["timeout-minutes"] < job["timeout-minutes"] <= 30 and test["timeout-minutes"] <= 20
    after = job["steps"][job["steps"].index(test) + 1:]
    assert after[0]["run"] == "just ci-hang-dump" and after[0]["if"] == "always()"
    upload = after[1]
    assert UPLOAD in upload["uses"] and upload["if"] == "always()"
    assert upload["with"]["name"] == "e2e-acceptance-${{ matrix.group }}" + ATTEMPT_SUFFIX
    assert upload["with"]["path"] == "out/reports/"


# @tests_req SwRS-MDOKFSTUDIO-DELIV-035#S1
def test_the_acceptance_matrix_lists_the_groups_with_an_acceptance_file_in_group_order() -> None:
    declared = (ROOT / "test/shared/e2eGroups.ts").read_text().split("export const GROUPS = [", 1)[1].split("] as const")[0]
    groups = re.findall(r'\{ id: "([a-z0-9-]+)"', declared)
    assert len(groups) == 16
    files = [path.name.split(".", 1)[0] for path in (ROOT / "test/integration/acceptance").glob("*.acceptance.ts")]
    assert files and set(files) <= set(groups)
    assert _ci_jobs()["acceptance"]["strategy"]["matrix"] == {"group": [g for g in groups if g in files]}


def test_stress_dispatch_inputs_reach_the_stress_recipe_through_env() -> None:
    import yaml

    inputs = yaml.safe_load(CI.read_text())[True]["workflow_dispatch"]["inputs"]
    for name in ("stress_repeat", "stress_scenarios"):
        assert inputs[name]["type"] == "string"
        assert inputs[name]["default"] == ""
    step = next(s for s in _ci_jobs()["stress"]["steps"] if "ci-stress" in s.get("run", ""))
    assert step["run"] == f'xvfb-run --auto-servernum -s "-screen 0 {XVFB_SCREEN}" just ci-stress'
    assert step["env"]["STUDIO_STRESS_REPEAT"] == "${{ inputs.stress_repeat || '11' }}"
    assert step["env"]["STUDIO_STRESS_SCENARIOS"] == "${{ inputs.stress_scenarios }}"


def test_ci_stress_recipe_quotes_and_validates_repeat() -> None:
    recipe = (ROOT / "justfile").read_text().split("\nci-stress ", 1)[1].split("\n\n", 1)[0]
    assert "{{ quote(REPEAT) }}" in recipe
    assert recipe.count("{{ REPEAT }}") == 0
    assert "REPEAT must be an integer from 1 to 100" in recipe
    assert "exit 2" in recipe


def test_ci_stress_recipe_defaults_to_11_rounds_and_leaves_the_deadline_computed() -> None:
    recipe_text = (ROOT / "justfile").read_text().split("\nci-stress ", 1)[1].split("\n\n", 1)[0]
    assert recipe_text.startswith('REPEAT=env("STUDIO_STRESS_REPEAT", "11")')
    assert "STUDIO_LAUNCH_TIMEOUT_MS" not in recipe_text


# @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S1
# @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S2
def test_stress_blocks_only_a_version_change() -> None:
    flag = _ci_jobs()["stress"]["continue-on-error"]
    assert _run_if(flag, _context("push", bump="false"))
    assert _run_if(flag, _context("workflow_dispatch", heavy=True))
    assert not _run_if(flag, _context("push", bump="true"))


# @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S4
def test_report_merges_the_real_window_stage_of_every_push_to_main() -> None:
    job = _ci_jobs()["report"]
    assert {"visual", "visual-2", "visual-3", "visual-4", "integration", "acceptance"} <= set(_needs(job))
    step = next(s for s in job["steps"] if "just ci-report" in str(s.get("run", "")))
    mode = re.search(r"\$\{\{(.*)\}\}", step["run"]).group(1)
    assert _run_if(mode, _context("push", bump="true")) == "all"
    assert _run_if(mode, _context("workflow_dispatch", heavy=True)) == "all"
    assert _run_if(mode, _context("push", bump="false")) == "all"
    assert _run_if(mode, _context("pull_request")) == "visual"


def _tag_steps() -> tuple[dict, dict]:
    steps = _ci_jobs()["tag-release"]["steps"]
    refuse = next(s for s in steps if s.get("name") == "Refuse to tag a version change without a green heavy run")
    tag = next(s for s in steps if s.get("id") == "tag")
    assert steps.index(refuse) < steps.index(tag)
    return refuse, tag


# @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S1
# @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S4
# @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S10
def test_tag_release_needs_the_heavy_jobs_and_runs_on_every_push_to_main() -> None:
    job = _ci_jobs()["tag-release"]
    assert {"checks", "release-check", "integration", "acceptance", "stress", "perf"} <= set(_needs(job))
    assert "needs.release-check.result == 'success'" in str(job["if"])
    green = {"checks": "success", "integration": "success", "acceptance": "success", "stress": "success", "perf": "success"}
    assert _run_if(job["if"], _context("push", bump="true", **green))
    # Without a version change the heavy jobs are skipped and the job still runs (no tag).
    skipped = {"integration": "skipped", "acceptance": "skipped", "stress": "skipped", "perf": "skipped"}
    assert _run_if(job["if"], _context("push", bump="false", checks="success", **skipped))
    # ... but red checks skip it, as before this change.
    assert not _run_if(job["if"], _context("push", bump="false", checks="failure", **skipped))
    # On a version change a red heavy job or red checks do not skip the job: its first step
    # explains why nothing is tagged. An integration or acceptance failure fails report, hence checks.
    for results in ({**green, "stress": "failure"}, {**green, "perf": "failure"}, {**green, "checks": "failure", "integration": "failure"},
                    {**green, "checks": "failure", "acceptance": "failure"}, {**green, "checks": "failure"}):
        assert _run_if(job["if"], _context("push", bump="true", **results)), results
    # A failed release-check, another event or a cancelled run skips it.
    failed_check = {**_context("push", bump="", **green), "needs.release-check.result": "failure"}
    assert not _run_if(job["if"], failed_check)
    assert not _run_if(job["if"], _context("pull_request", **green))
    assert not _run_if(job["if"], {**_context("push", bump="true", **green), "github.ref": "refs/heads/other"})
    assert "!cancelled()" in str(job["if"])


# @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S1
# @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S4
# @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S10
@pytest.mark.parametrize(
    ("bump", "checks", "integration", "acceptance", "stress", "perf", "tags"),
    [
        ("true", "success", "success", "success", "success", "success", True),
        # Realistic: an integration failure (or hang) fails report, then checks.
        ("true", "failure", "failure", "success", "success", "success", False),
        ("true", "failure", "failure", "success", "failure", "success", False),
        ("true", "failure", "cancelled", "success", "success", "success", False),
        # Likewise one red acceptance shard.
        ("true", "failure", "success", "failure", "success", "success", False),
        ("true", "failure", "success", "cancelled", "success", "success", False),
        ("true", "success", "success", "failure", "success", "success", False),
        ("true", "success", "success", "skipped", "success", "success", False),
        ("true", "success", "success", "success", "failure", "success", False),
        ("true", "success", "success", "success", "cancelled", "success", False),
        # A static or visual failure alone on a version change.
        ("true", "failure", "success", "success", "success", "success", False),
        ("true", "success", "skipped", "skipped", "skipped", "skipped", False),
        ("false", "success", "skipped", "skipped", "skipped", "skipped", True),
        # The perf job: any result but success refuses the tag, with checks green or not.
        ("true", "success", "success", "success", "success", "failure", False),
        ("true", "success", "success", "success", "success", "cancelled", False),
        ("true", "success", "success", "success", "success", "skipped", False),
        ("true", "failure", "success", "success", "success", "failure", False),
    ],
)
def test_tag_step_requires_checks_and_both_heavy_jobs_on_a_version_change(
    bump: str, checks: str, integration: str, acceptance: str, stress: str, perf: str, tags: bool
) -> None:
    job = _ci_jobs()["tag-release"]
    refuse, tag = _tag_steps()
    values = _context("push", bump=bump, checks=checks, integration=integration, acceptance=acceptance, stress=stress,
                      perf=perf)
    assert _run_if(job["if"], values)
    assert bool(_run_if(tag["if"], values)) is tags
    assert bool(_run_if(refuse["if"], values)) is not tags


# @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S1
# @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S2
# @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S10
def test_every_untagged_version_change_explains_why() -> None:
    """Truth table over every result: on a version change that reaches tag-release, exactly one of
    the two steps runs, and the tag step runs only when checks and every heavy job succeeded."""
    import itertools

    job = _ci_jobs()["tag-release"]
    refuse, tag = _tag_steps()
    results = ["success", "failure", "cancelled", "skipped"]
    for checks, integration, acceptance, stress, perf in itertools.product(results, repeat=5):
        for bump in ("true", "false"):
            values = _context("push", bump=bump, checks=checks, integration=integration, acceptance=acceptance, stress=stress,
                              perf=perf)
            green = checks == "success" and (bump == "false" or integration == acceptance == stress == perf == "success")
            if bump == "false" and checks != "success":
                assert not _run_if(job["if"], values), values
                continue
            assert _run_if(job["if"], values), values
            assert bool(_run_if(tag["if"], values)) is green, values
            assert bool(_run_if(refuse["if"], values)) is (bump == "true" and not green), values


# @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S1
# @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S3
# @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S10
def test_refused_tag_names_each_heavy_result_in_the_job_summary(tmp_path: Path) -> None:
    import os
    import subprocess

    refuse, _ = _tag_steps()
    assert refuse["env"] == {
        "CHECKS": "${{ needs.checks.result }}",
        "INTEGRATION": "${{ needs.integration.result }}",
        "ACCEPTANCE": "${{ needs.acceptance.result }}",
        "STRESS": "${{ needs.stress.result }}",
        "PERF": "${{ needs.perf.result }}",
        "RUN_ID": "${{ github.run_id }}",
    }
    summary = tmp_path / "summary.md"
    result = subprocess.run(
        [_bash(), "-e", "-c", refuse["run"]],
        env={**os.environ, "GITHUB_STEP_SUMMARY": str(summary), "CHECKS": "failure", "INTEGRATION": "failure",
             "ACCEPTANCE": "cancelled", "STRESS": "skipped", "PERF": "failure", "RUN_ID": "4242"},
        capture_output=True,
        text=True,
    )
    assert result.returncode != 0
    text = summary.read_text()
    assert "Release not tagged" in text and "tagging was skipped" in text
    assert "- checks: failure" in text and "- integration: failure" in text and "- stress: skipped" in text
    assert "- perf: failure" in text
    assert "- acceptance: cancelled" in text
    # The recovery path: re-run the failed jobs of this same run.
    assert "`gh run rerun 4242 --failed`" in text and "Re-run failed" in text
    assert "checks: failure, integration: failure, acceptance: cancelled, stress: skipped, perf: failure" in result.stdout


# @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S1
# @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S2
# @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S10
def test_pages_reuses_the_reports_of_the_release_run_when_its_heavy_jobs_are_green() -> None:
    job = _ci_jobs()["pages"]
    assert {"tag-release", "integration", "acceptance", "stress", "perf"} <= set(_needs(job))
    flag = job["with"]["reports_from_caller"]
    green = {f"needs.{name}.result": "success" for name in ("integration", "acceptance", "stress", "perf")}
    assert _run_if(flag, green)
    for name in ("integration", "acceptance", "stress", "perf"):
        for result in ("failure", "skipped"):
            assert not _run_if(flag, {**green, f"needs.{name}.result": result}), (name, result)
    call = _pages()[True]["workflow_call"]["inputs"]["reports_from_caller"]
    assert call["type"] == "boolean" and call["default"] is False
    find = _pages_step("Find the end-to-end reports")
    assert find["env"]["FROM_CALLER"] == "${{ inputs.reports_from_caller }}"
    fetch = _pages_step("Fetch the end-to-end reports of the calling run")
    assert fetch["if"] == "steps.reports.outputs.from_caller == 'true'"
    assert fetch["continue-on-error"] is True
    # This run (no run-id), under the name the caller's report job uploaded in its newest attempt.
    assert fetch["with"] == {"name": "${{ steps.reports.outputs.artifact }}", "path": "out/reports/"}
    decide = _pages_step("Decide whether the downloaded reports are used")
    found, download = decide["env"]["FOUND"], decide["env"]["DOWNLOAD"]
    caller = {"steps.reports.outputs.from_caller": "true", "steps.reports.outputs.run_id": "",
              "github.run_id": "42", "steps.download-caller.outcome": "success", "steps.download.outcome": "skipped"}
    assert _run_if(found, caller) == "42"
    assert _run_if(download, caller) == "success"
    selected = {"steps.reports.outputs.run_id": "7", "steps.download-caller.outcome": "skipped",
                "steps.download.outcome": "failure"}
    assert _run_if(found, selected) == "7"
    assert _run_if(download, selected) == "failure"


# "Re-run failed jobs" keeps the run id: an artifact uploaded under a fixed name exists once per
# attempt, and a download by that name returned the attempt-1 artifact. Every artifact name of
# ci.yml therefore carries the attempt that uploaded it, and every consumer downloads the name the
# producing job reports (a job that was not re-run keeps its attempt-1 outputs and artifact).
ATTEMPT_SUFFIX = "-attempt-${{ github.run_attempt }}"
UPLOAD = "actions/upload-artifact@"
DOWNLOAD = "actions/download-artifact@"


def _uploads(jobs: dict[str, dict]) -> dict[str, list[str]]:
    return {name: [s["with"]["name"] for s in job.get("steps", []) if UPLOAD in str(s.get("uses", ""))]
            for name, job in jobs.items()}


def _downloads(steps: list[dict]) -> list[dict]:
    return [s for s in steps if DOWNLOAD in str(s.get("uses", ""))]


def _is_matrix(job: dict) -> bool:
    return "matrix" in job.get("strategy", {})


# @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S3
def test_every_ci_artifact_name_carries_the_attempt() -> None:
    names = [name for names in _uploads(_ci_jobs()).values() for name in names]
    assert names, "ci.yml uploads no artifact"
    for name in names:
        assert name.endswith(ATTEMPT_SUFFIX), f"artifact {name!r} does not end with {ATTEMPT_SUFFIX!r}"
    assert len(set(names)) == len(names), f"two jobs upload the same name: {names}"


# @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S3
@pytest.mark.parametrize(("job", "base", "axis"), [("visual", "e2e-visual", ""), ("visual-2", "e2e-visual-2", ""),
                                                   ("visual-3", "e2e-visual-3", ""), ("visual-4", "e2e-visual-4", ""),
                                                   ("integration", "e2e-integration", "part"),
                                                   ("acceptance", "e2e-acceptance", "group"),
                                                   ("perf", "e2e-perf", ""), ("report", "studio-reports", "")])
def test_a_consumed_artifact_is_announced_by_its_job(job: str, base: str, axis: str) -> None:
    import importlib.util

    spec = importlib.util.spec_from_file_location("select_e2e_run", SELECT)
    assert spec and spec.loader
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    # The Pages selection reads the same names (a matrix job's base is followed by the leg).
    assert any(name == base or name.startswith(f"{base}-") for name in module.REQUIRED_ARTIFACTS)
    announced = _ci_jobs()[job]["outputs"]["artifact"]
    if _is_matrix(_ci_jobs()[job]):
        # One output for every shard: a pattern that covers each shard's upload name.
        upload = f"{base}-${{{{ matrix.{axis} }}}}{ATTEMPT_SUFFIX}"
        assert _uploads(_ci_jobs())[job] == [upload]
        assert announced == f"{base}-*-attempt-*" and fnmatch.fnmatchcase(upload, announced)
        return
    assert _uploads(_ci_jobs())[job] == [base + ATTEMPT_SUFFIX]
    assert announced == base + ATTEMPT_SUFFIX


# @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S3
# @tests_req SwRS-MDOKFSTUDIO-DELIV-035#S2
def test_every_ci_download_names_the_artifact_of_the_job_it_needs() -> None:
    jobs = _ci_jobs()
    uploads = _uploads(jobs)
    seen = 0
    for name, job in jobs.items():
        for step in _downloads(job.get("steps", [])):
            seen += 1
            wanted = step["with"].get("name") or step["with"].get("pattern")
            match = re.fullmatch(r"\$\{\{ needs\.([\w-]+)\.outputs\.artifact \}\}", str(wanted))
            assert match, f"{name}: downloads {wanted!r}, not a producing job's artifact output"
            producer = match.group(1)
            assert producer in _needs(job), f"{name}: reads the artifact of {producer} without needing it"
            announced = jobs[producer]["outputs"]["artifact"]
            if _is_matrix(jobs[producer]):
                # The shards' artifacts keep their own folders: "Re-run failed jobs" leaves
                # attempt 1 of one group beside attempt 2 of another.
                assert all(fnmatch.fnmatchcase(upload, announced) for upload in uploads[producer]), announced
                assert "pattern" in step["with"] and "merge-multiple" not in step["with"]
            else:
                assert announced in uploads[producer]
            assert "run-id" not in step["with"], f"{name}: downloads from another run"
    assert seen >= 8  # report (the four visual parts, integration, acceptance, perf) and gallery


# @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S2
# @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S3
# @tests_req SwRS-MDOKFSTUDIO-DELIV-035#S2
# @tests_req SwRS-MDOKFSTUDIO-DELIV-035#S5
def test_report_merges_each_stage_from_the_attempt_that_produced_it() -> None:
    job = _ci_jobs()["report"]
    steps = _downloads(job["steps"])
    patterns = [s["with"]["pattern"] for s in steps]
    visual_stages = ("visual", "visual-2", "visual-3", "visual-4")
    stages = (*visual_stages, "integration", "acceptance", "perf")
    assert patterns == [f"${{{{ needs.{stage}.outputs.artifact }}}}" for stage in stages]
    *visual_steps, integration, shards, _perf = steps  # the perf step: test_perf_reports.py
    # The acceptance shards and the integration parts are not merged: ci-report keeps the newest attempt
    # of each group and of each part.
    assert shards["with"] == {"pattern": "${{ needs.acceptance.outputs.artifact }}", "path": "out/ci-artifacts/acceptance/"}
    assert integration["with"] == {"pattern": "${{ needs.integration.outputs.artifact }}", "path": "out/ci-artifacts/integration/"}
    assert _run_if(shards["if"], {"needs.acceptance.outputs.artifact": "e2e-acceptance-*-attempt-*"})
    assert not _run_if(shards["if"], {"needs.acceptance.outputs.artifact": ""})
    assert _run_if(integration["if"], {"needs.integration.outputs.artifact": "e2e-integration-*-attempt-*"})
    assert not _run_if(integration["if"], {"needs.integration.outputs.artifact": ""})
    runs = [str(s.get("run", "")) for s in job["steps"]]
    report = next(i for i, run in enumerate(runs) if "just ci-report" in run)
    assert job["steps"].index(integration) < report and job["steps"].index(shards) < report
    for step in visual_steps:
        # pattern (not name): a missing artifact (skipped or timed-out job) downloads nothing and
        # ci-report says which stage is missing; merge-multiple writes into out/reports/ directly.
        assert step["with"]["path"] == "out/reports/" and step["with"]["merge-multiple"] is True
        assert "*" not in step["with"]["pattern"]
    # Integration part 2 failed on attempt 1 and was re-run: the one pattern downloads every attempt of
    # each part (merge-integration-parts.mjs keeps the newest of each), and nothing else.
    announced = _ci_jobs()["integration"]["outputs"]["artifact"]
    pattern = _run_if(integration["with"]["pattern"], {"needs.integration.outputs.artifact": announced})
    for part, attempt in ((1, 1), (2, 1), (2, 2)):
        assert fnmatch.fnmatchcase(f"e2e-integration-{part}-attempt-{attempt}", pattern)
    assert not fnmatch.fnmatchcase("e2e-visual-2-attempt-2", pattern)
    # The visual part 2 failed on attempt 1 and was re-run: the other three keep attempt 1.
    rerun = {"needs.visual.outputs.artifact": "e2e-visual-attempt-1",
             "needs.visual-2.outputs.artifact": "e2e-visual-2-attempt-2",
             "needs.visual-3.outputs.artifact": "e2e-visual-3-attempt-1",
             "needs.visual-4.outputs.artifact": "e2e-visual-4-attempt-1"}
    assert [_run_if(p, rerun) for p in patterns[:4]] == [
        "e2e-visual-attempt-1", "e2e-visual-2-attempt-2", "e2e-visual-3-attempt-1", "e2e-visual-4-attempt-1"]
    # An empty pattern would download every artifact: a job without an output (skipped, a job that
    # never started) downloads nothing.
    for step, producer in zip(visual_steps, visual_stages, strict=True):
        assert _run_if(step["if"], rerun)
        assert not _run_if(step["if"], {**rerun, f"needs.{producer}.outputs.artifact": ""})


# @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S3
# @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S6
def test_pages_gets_the_reports_artifact_of_the_newest_report_attempt() -> None:
    job = _ci_jobs()["pages"]
    assert "report" in _needs(job)
    assert job["with"]["reports_artifact"] == "${{ needs.report.outputs.artifact }}"
    call = _pages()[True]["workflow_call"]["inputs"]["reports_artifact"]
    assert call["type"] == "string" and call["default"] == ""
    assert _pages_step("Find the end-to-end reports")["env"]["CALLER_ARTIFACT"] == "${{ inputs.reports_artifact }}"
    downloads = _downloads(_pages()["jobs"]["build-site"]["steps"])
    assert [d["with"]["name"] for d in downloads] == ["${{ steps.reports.outputs.artifact }}"] * 2


def _find_reports(tmp_path: Path, **env: str) -> tuple[int, dict[str, str], str]:
    """Run the find step of pages.yml with a fake `uv` that stands for the selection script."""
    import os
    import subprocess

    bin_dir = tmp_path / "bin"
    bin_dir.mkdir(exist_ok=True)
    fake = bin_dir / "uv"
    fake.write_text("#!/usr/bin/env bash\necho \"$*\" >> \"$UV_CALLS\"\nprintf '%s' \"$SELECTION\"\n")
    fake.chmod(0o755)
    output = tmp_path / "output"
    output.write_text("")
    calls = tmp_path / "uv-calls"
    calls.write_text("")
    step = _pages_step("Find the end-to-end reports")
    result = subprocess.run(
        [_bash(), "-c", step["run"]],
        env={**os.environ, "PATH": f"{bin_dir}{os.pathsep}{os.environ['PATH']}", "GITHUB_OUTPUT": str(output),
             "GITHUB_RUN_ID": "42", "GITHUB_REPOSITORY": "o/r", "UV_CALLS": str(calls), "SELECTION": "",
             "REQUESTED_RUN_ID": "", "FROM_CALLER": "false", "CALLER_ARTIFACT": "", **env},
        capture_output=True, text=True, cwd=ROOT,
    )
    values = dict(line.split("=", 1) for line in output.read_text().splitlines() if "=" in line)
    return result.returncode, values, calls.read_text()


# @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S3
# @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S6
def test_pages_find_step_outputs_the_run_and_its_reports_artifact(tmp_path: Path) -> None:
    status, values, calls = _find_reports(
        tmp_path, FROM_CALLER="true", CALLER_ARTIFACT="studio-reports-attempt-2")
    assert status == 0 and values == {"from_caller": "true", "artifact": "studio-reports-attempt-2"}
    assert calls == ""
    # The caller did not name its artifact: no guess (an empty name would download every artifact).
    status, values, calls = _find_reports(tmp_path, FROM_CALLER="true", CALLER_ARTIFACT="")
    assert status == 0 and values == {} and calls == ""
    status, values, calls = _find_reports(
        tmp_path, SELECTION="run_id=7\nartifact=studio-reports-attempt-3\n")
    assert status == 0 and values == {"run_id": "7", "artifact": "studio-reports-attempt-3"}
    assert "select_e2e_run.py" in calls
    status, values, _ = _find_reports(tmp_path, SELECTION="")
    assert status == 0 and values == {}


# @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S3
def test_site_from_run_downloads_the_reports_of_the_newest_attempt() -> None:
    justfile = (ROOT / "justfile").read_text()
    recipe = re.search(r"(?m)^site-from-run RUN_ID:\n((?:    .*\n)+)", justfile)
    assert recipe, "no site-from-run recipe"
    body = recipe.group(1)
    assert "--reports-artifact-of" in body
    assert re.search(r'gh run download "\{\{ RUN_ID \}\}" --name "\$artifact"', body)
    assert "--name studio-reports " not in body


def test_no_workflow_downloads_a_fixed_artifact_name() -> None:
    for path in WORKFLOWS:
        for job in yaml_jobs(path).values():
            for step in _downloads(job.get("steps", [])):
                wanted = str(step["with"].get("name") or step["with"].get("pattern"))
                assert wanted.startswith("${{"), f"{path.name}: downloads the fixed name {wanted!r}"


def yaml_jobs(path: Path) -> dict[str, dict]:
    import yaml

    return yaml.safe_load(path.read_text())["jobs"]


def test_toc_loop_inputs_reach_the_recipe_and_leave_the_deadline_computed() -> None:
    import yaml

    inputs = yaml.safe_load(CI.read_text())[True]["workflow_dispatch"]["inputs"]
    assert inputs["toc_steps"]["default"] == ""
    assert inputs["toc_control"]["default"] == "0"
    steps = _ci_jobs()["toc-loop"]["steps"]
    check = next(s for s in steps if s.get("name") == "Check the toc loop inputs")
    assert check["env"]["TOC_STEPS"] == "${{ inputs.toc_steps }}"
    assert check["env"]["TOC_CONTROL"] == "${{ inputs.toc_control }}"
    assert "toc_steps must be" in check["run"] and "toc_control must be" in check["run"]
    run = next(s for s in steps if "ci-toc-loop" in s.get("run", ""))
    assert run["run"].endswith('just ci-toc-loop "$TOC_LOOP" "$TOC_DELAY_MS" "$TOC_STEPS" "${TOC_CONTROL:-0}"')
    assert run["env"]["TOC_STEPS"] == "${{ inputs.toc_steps }}"
    assert run["env"]["TOC_CONTROL"] == "${{ inputs.toc_control }}"
    recipe = (ROOT / "justfile").read_text().split("\nci-toc-loop ", 1)[1].split("\n\n", 1)[0]
    assert "STUDIO_LAUNCH_TIMEOUT_MS" not in recipe
    assert "STUDIO_TOC_AFTER_README_HTML" not in recipe
