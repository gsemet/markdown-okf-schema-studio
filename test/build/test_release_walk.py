"""The walk of the delivery use case "a maintainer ships a version after green checks and reviewed
notes", from the version commit to the text of the release.

It runs in scratch repositories with a bare remote. The version script, the notes script, and the
conditions and scripts of the shipped ci.yml and release.yml run as they are. The walk supplies only
the result, green or red, of each GitHub job; it publishes nothing and calls no network. Where a step
says `uv run [--group release] python`, the test's own Python runs, so that nothing is installed.
"""

from __future__ import annotations

import os
import shlex
import shutil
import subprocess
import sys
from collections.abc import Callable
from pathlib import Path

import pytest

from test_release import NOTES, assert_version, repository, run_notes, write_notes  # noqa: F401 -- `repository` is a fixture
from test_workflows import (
    ROOT,
    _bash,
    _ci_jobs,
    _context,
    _needs,
    _release,
    _release_steps,
    _run_if,
    _verify_tag,
)

HEAVY_JOBS = ("integration", "acceptance", "stress", "perf")
REFUSAL_STEP = "Refuse to tag a version change without a green heavy run"
TAG_STEP = "Tag a committed version bump"
PYTHON = shlex.quote(Path(sys.executable).as_posix())


def _git(folder: Path, *arguments: str) -> str:
    return subprocess.check_output(["git", *arguments], cwd=folder, text=True).strip()


def _checkout(remote: Path, folder: Path, ref: str) -> Path:
    """What actions/checkout gives a job: a clone with its history and tags, detached at `ref`."""
    subprocess.run(["git", "clone", "--quiet", str(remote), str(folder)], check=True)
    _git(folder, "checkout", "--quiet", "--detach", ref)
    return folder


def _outputs(runner_temp: Path) -> dict[str, str]:
    file = runner_temp / "output"
    lines = file.read_text().splitlines() if file.exists() else []
    return dict(line.split("=", 1) for line in lines)


def _run_step(
    checkout: Path, step: dict, values: dict, runner_temp: Path, **environment: str
) -> subprocess.CompletedProcess[str]:
    """Run a `run` step as its runner does: bash -e, each `${{ }}` of its env evaluated."""
    script = step["run"]
    for prefix in ("uv run --group release python", "uv run python"):
        script = script.replace(prefix, PYTHON)
    assert "${{" not in script and "uv run" not in script, step["name"]
    runner_temp.mkdir(parents=True, exist_ok=True)
    declared = {
        name: str(_run_if(value, values)) if str(value).startswith("${{") else str(value)
        for name, value in step.get("env", {}).items()
    }
    return subprocess.run(
        [_bash(), "-e", "-c", script],
        cwd=checkout,
        env={
            **os.environ,
            "RUNNER_TEMP": runner_temp.as_posix(),
            "GITHUB_OUTPUT": (runner_temp / "output").as_posix(),
            "GITHUB_STEP_SUMMARY": (runner_temp / "summary").as_posix(),
            **declared,
            **environment,
        },
        text=True,
        capture_output=True,
    )


def _run_job(
    checkout: Path, job: dict, values: dict, runner_temp: Path
) -> list[tuple[str, subprocess.CompletedProcess[str]]]:
    """The `run` steps of a job whose condition holds, in order, up to the first one that fails."""
    ran = []
    for step in job["steps"]:
        if "run" not in step or not _run_if(step.get("if", "True"), values):
            continue
        ran.append((step["name"], _run_step(checkout, step, values, runner_temp)))
        if ran[-1][1].returncode:
            break
    return ran


# @tests_req StRS-MDOKFSTUDIO-DELIV-002#S1
# @accepts_req StRS-MDOKFSTUDIO-DELIV-002#S1
def test_a_version_ships_only_after_green_checks_and_reviewed_notes(
    repository: Path,
    tmp_path_factory: pytest.TempPathFactory,
    record_property: Callable[[str, object], None],
) -> None:
    scratch = tmp_path_factory.mktemp("release-walk")
    # The maintainer's repository holds the release scripts, and GitHub holds its remote.
    (repository / "scripts").mkdir()
    for script in ("version.py", "release_notes.py"):
        shutil.copy(ROOT / "scripts" / script, repository / "scripts" / script)
    _git(repository, "add", "scripts")
    _git(repository, "commit", "--quiet", "-m", "build: release scripts")
    _git(repository, "branch", "-M", "main")
    remote = scratch / "remote.git"
    subprocess.run(["git", "init", "--quiet", "--bare", "-b", "main", str(remote)], check=True)
    _git(repository, "remote", "add", "origin", str(remote))
    _git(repository, "push", "--quiet", "origin", "main", "v0.2.0")

    # 1. The maintainer sets the release version: one commit, every manifest, no tag.
    assert_version(repository, ["0.3.0"], "0.3.0")
    assert _git(repository, "tag", "--points-at", "HEAD") == ""
    refused = run_notes(repository, "--check")
    assert refused.returncode == 1 and "v0.3.0" in refused.stderr, refused.stderr
    # The reviewed notes, which the release process puts in the version commit.
    write_notes(repository, "0.3.0", NOTES.replace("0.2", "0.3"))
    _git(repository, "add", "docs")
    _git(repository, "commit", "--quiet", "--amend", "--no-edit")
    checked = run_notes(repository, "--check")
    assert checked.returncode == 0, checked.stderr

    # 2. The version commit reaches main; CI sees the version change.
    before = _git(repository, "rev-parse", "origin/main")
    _git(repository, "push", "--quiet", "origin", "main")
    version_commit = _git(repository, "rev-parse", "HEAD")
    jobs = _ci_jobs()
    push = {**_context("push"), "github.event.before": before}
    assert _run_if(jobs["release-check"]["if"], push)
    runner = _checkout(remote, scratch / "release-check", version_commit)
    detected = _run_job(runner, jobs["release-check"], push, scratch / "release-check-temp")
    assert [result.returncode for _, result in detected] == [0], detected
    outputs = _outputs(scratch / "release-check-temp")
    bump = _run_if(
        jobs["release-check"]["outputs"]["bump"], {"steps.bump.outputs.bump": outputs["bump"]}
    )
    assert bump == "true"

    # A red heavy job: the job of ci.yml refuses, names it, and the remote gets no tag.
    tag_job = jobs["tag-release"]
    green = {
        **_context("push", bump=bump, checks="success", **dict.fromkeys(HEAVY_JOBS, "success")),
        "github.event.before": before,
    }
    assert all(f"needs.{need}.result" in green for need in _needs(tag_job)), _needs(tag_job)
    for red in HEAVY_JOBS:
        values = {**green, f"needs.{red}.result": "failure"}
        assert _run_if(tag_job["if"], values)
        temp = scratch / f"tag-release-{red}"
        ran = _run_job(_checkout(remote, scratch / f"runner-{red}", version_commit), tag_job, values, temp)
        assert [name for name, _ in ran] == [REFUSAL_STEP], ran
        assert ran[0][1].returncode != 0
        assert "::error::Tagging skipped" in ran[0][1].stdout and f"{red}: failure" in ran[0][1].stdout
        assert f"- {red}: failure" in (temp / "summary").read_text()
        assert _git(repository, "ls-remote", "--tags", "origin", "v0.3.0") == ""
        record_property("shown", f"{red} red: the tag is refused")

    # All green: the version commit is tagged on the remote, and CI goes on to the release.
    assert _run_if(tag_job["if"], green)
    temp = scratch / "tag-release-green"
    ran = _run_job(_checkout(remote, scratch / "runner-green", version_commit), tag_job, green, temp)
    assert [(name, result.returncode) for name, result in ran] == [(TAG_STEP, 0)], ran
    tag = _run_if(tag_job["outputs"]["tag"], {"steps.tag.outputs.tag": _outputs(temp).get("tag", "")})
    assert tag == "v0.3.0"
    assert _git(repository, "ls-remote", "--refs", "origin", f"refs/tags/{tag}").split()[0] == version_commit
    record_property("shown", f"all green: {tag} tags the version commit {version_commit}")
    released = {"needs.tag-release.result": "success", "needs.tag-release.outputs.tag": tag}
    assert _run_if(jobs["release"]["if"], released)

    # 3. release.yml on that tag, as the dispatch of CI runs it, up to the text of the release.
    release = _release()
    package = release["jobs"]["package"]
    dispatch = {
        "github.event_name": "workflow_dispatch",
        "inputs.tag": tag,
        "inputs.notes": release[True]["workflow_dispatch"]["inputs"]["notes"]["default"],
    }
    release_tag = _run_if(package["env"]["RELEASE_TAG"], dispatch)
    checkout = _checkout(remote, scratch / "package", release_tag)
    assert _verify_tag(checkout, release_tag) == 0
    notes_steps = [
        step for step in package["steps"]
        if "release_notes" in step.get("run", "") and _run_if(step.get("if", "True"), dispatch)
    ]
    assert [step["name"] for step in notes_steps] == [
        "Load the release notes script of the workflow ref",
        "Prepare the reviewed release notes (workflow ref script)",
    ]
    temp = scratch / "package-temp"
    for step in notes_steps:
        result = _run_step(
            checkout, step, dispatch, temp, RELEASE_TAG=release_tag, GITHUB_SHA=version_commit
        )
        assert result.returncode == 0, result.stderr
    published = (checkout / "release-notes.md").read_text(encoding="utf-8")
    download = f"https://github.com/gsemet/markdown-okf-schema-studio/releases/download/{tag}"
    assert "Studio 0.3" in published
    assert f"{download}/table.png" in published and f"{download}/dark.png" in published
    assert sorted(path.name for path in (temp / "release-assets").iterdir()) == ["dark.png", "table.png"]
    # The notes are prepared in the job that cannot publish, which the publishing job waits for.
    steps = _release_steps()
    assert "package" in _needs(release["jobs"]["publish"])
    assert steps.index(notes_steps[-1]) < steps.index(release["jobs"]["publish"]["steps"][0])

    # A tag without reviewed notes: the same command fails and writes nothing.
    (checkout / "release-notes.md").unlink()
    temp = scratch / "package-without-notes"
    for step in notes_steps:
        result = _run_step(
            checkout, step, dispatch, temp, RELEASE_TAG="v0.4.0", GITHUB_SHA=version_commit
        )
    assert result.returncode != 0 and "v0.4.0" in result.stderr, result.stderr
    assert not (checkout / "release-notes.md").exists()
    assert not (temp / "release-assets").exists()
