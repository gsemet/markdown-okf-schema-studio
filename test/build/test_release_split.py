"""The release is built by a job that cannot publish: ``release.yml`` and the publish tools, read
from the repository at the head under test."""

from __future__ import annotations

import json
import os
import re
import shutil
import subprocess
from pathlib import Path
from typing import Any

import pytest
import yaml

from test_workflows import _bash

ROOT = Path(__file__).resolve().parents[2]
RELEASE = ROOT / ".github/workflows/release.yml"
CI = ROOT / ".github/workflows/ci.yml"
TOOLS = ROOT / ".github/release-tools"
VSIX = "markdown-okf-schema-studio.vsix"
EMBED = "markdown-okf-schema-studio-embed-1.2.3.tgz"


def _release() -> dict[str, Any]:
    return yaml.safe_load(RELEASE.read_text(encoding="utf-8"))


def _job(name: str) -> dict[str, Any]:
    return _release()["jobs"][name]


def _names(job: str) -> list[str]:
    return [step.get("name") or step.get("run") or step.get("uses", "") for step in _job(job)["steps"]]


def _step(job: str, name: str) -> dict[str, Any]:
    steps = [step for step in _job(job)["steps"] if step.get("name") == name]
    assert len(steps) == 1, f"release.yml: job {job} has no single step named {name!r}"
    return steps[0]


def _using(job: str, action: str) -> list[dict[str, Any]]:
    return [step for step in _job(job)["steps"] if str(step.get("uses", "")).startswith(f"{action}@")]


# @tests_req SwRS-MDOKFSTUDIO-DELIV-049
def test_the_build_job_can_publish_nothing_and_only_the_publish_job_holds_the_token() -> None:
    jobs = _release()["jobs"]
    assert jobs["package"]["permissions"] == {"contents": "read"}
    assert "environment" not in jobs["package"]
    assert jobs["publish"]["permissions"] == {"contents": "write", "id-token": "write"}
    assert jobs["publish"]["environment"] == "release"
    assert jobs["publish"]["needs"] == "package"
    for name, job in jobs.items():
        assert ("id-token" in job["permissions"]) == (name == "publish"), name
        assert ("environment" in job) == (name == "publish"), name
    assert jobs["package"]["timeout-minutes"] == jobs["publish"]["timeout-minutes"] == 15
    assert "secrets." not in RELEASE.read_text(encoding="utf-8")


# @tests_req SwRS-MDOKFSTUDIO-DELIV-049
def test_the_publish_job_installs_only_the_publish_tools_and_builds_nothing() -> None:
    job = _job("publish")
    runs = [step for step in job["steps"] if "run" in step]
    installs = [step for step in runs if re.search(r"\bnpm (ci|i|install)\b", step["run"])]
    assert [(step["run"].strip(), step["working-directory"]) for step in installs] == [
        ("npm ci --ignore-scripts", ".github/release-tools")
    ]
    for step in runs:
        for command in ("npm run", "npm exec", "uv ", "just ", "node ", "scripts/"):
            assert not re.search(rf"(?<![\w.-]){re.escape(command)}", step["run"]), (command, step["run"])
        # A tool runs from the installed lock only: npx may never download.
        assert all(line.startswith("npx --no-install ") for line in step["run"].splitlines() if "npx" in line)
    assert "continue-on-error" not in job
    assert all("continue-on-error" not in step for step in job["steps"])
    assert not _using("publish", "astral-sh/setup-uv")


# @tests_req SwRS-MDOKFSTUDIO-DELIV-049
def test_the_publish_job_takes_only_the_node_pin_and_the_tools_from_the_workflow_commit_and_no_cache() -> None:
    [checkout] = _using("publish", "actions/checkout")
    assert checkout["with"]["sparse-checkout"].split() == ["/.nvmrc", "/.github/release-tools/"]
    # Cone mode would add every file of the root.
    assert checkout["with"]["sparse-checkout-cone-mode"] is False
    assert checkout["with"]["persist-credentials"] is False
    assert "ref" not in checkout["with"] and "lfs" not in checkout["with"]
    [node] = _using("publish", "actions/setup-node")
    assert node["with"] == {"node-version-file": ".nvmrc", "package-manager-cache": False}
    assert not _using("publish", "actions/cache")


# @tests_req SwRS-MDOKFSTUDIO-DELIV-049
def test_the_build_job_checks_the_tag_builds_then_uploads_and_publishes_nothing() -> None:
    names = _names("package")
    order = [
        "Verify release tag",
        "npm run package",
        "Package the embeddable Studio",
        "Gather the release files",
        "Upload the release files",
    ]
    assert [name for name in names if name in order] == order
    assert not any(re.search(r"\b(vsce|ovsx|npm) publish\b", str(step.get("run", ""))) for step in _job("package")["steps"])
    assert not _using("package", "softprops/action-gh-release")
    outputs = _job("package")["outputs"]
    assert outputs == {
        "checksums": "${{ steps.files.outputs.checksums }}",
        "artifact": "${{ steps.files.outputs.artifact }}",
    }
    assert _step("package", "Gather the release files")["id"] == "files"
    assert _step("package", "Gather the release files")["env"]["ARTIFACT"] == (
        "release-files-${{ env.RELEASE_TAG }}-attempt-${{ github.run_attempt }}"
    )
    upload = _step("package", "Upload the release files")["with"]
    assert upload == {
        "name": "${{ steps.files.outputs.artifact }}",
        "path": "${{ runner.temp }}/release-files/",
        "if-no-files-found": "error",
    }


# @tests_req SwRS-MDOKFSTUDIO-DELIV-049
def test_the_publish_job_checks_the_downloaded_files_before_each_publication() -> None:
    names = _names("publish")
    order = [
        "Install the publish tools",
        "Download the release files",
        "Check the files",
        "Publish to VS Code Marketplace",
        "Attach VSIX and images to GitHub release",
        "Publish to Open VSX",
    ]
    assert names[-len(order) :] == order
    [download] = _using("publish", "actions/download-artifact")
    assert download["with"] == {
        "name": "${{ needs.package.outputs.artifact }}",
        "path": "${{ runner.temp }}/release-files",
    }
    check = _step("publish", "Check the files")
    assert check["env"] == {"CHECKSUMS": "${{ needs.package.outputs.checksums }}"}
    assert "${{" not in check["run"] and "if" not in check
    attach = _step("publish", "Attach VSIX and images to GitHub release")["with"]
    assert attach["body_path"] == "${{ runner.temp }}/release-files/release-notes.md"
    assert attach["files"].splitlines() == [
        f"${{{{ runner.temp }}}}/release-files/{file}"
        for file in (VSIX, "markdown-okf-schema-studio-embed-*.tgz", "assets/*")
    ]


# @tests_req SwRS-MDOKFSTUDIO-DELIV-049
def test_a_re_run_of_the_build_job_replaces_the_notes_artifact_of_the_failed_attempt() -> None:
    # The name has no attempt number, and `gh run rerun --failed` keeps the artifacts of the run:
    # without overwrite, a job that failed after this upload would fail on it again.
    upload = _step("package", "Upload validated notes")["with"]
    assert upload["name"] == "release-notes-${{ env.RELEASE_TAG }}"
    assert upload.get("overwrite") is True


def _run(script: str, cwd: Path, **environment: str) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        [_bash(), "-c", script],
        cwd=cwd,
        env={**os.environ, **environment},
        capture_output=True,
        text=True,
    )


def _gather(folder: Path, *, images: bool) -> tuple[Path, str, str]:
    """Run the step of ``package`` on built files: the folder it fills, its list and the summary."""
    checkout, runner = folder / "checkout", folder / "runner"
    package = checkout / "out/reports/package"
    package.mkdir(parents=True)
    runner.mkdir()
    (package / VSIX).write_bytes(b"vsix bytes")
    (package / EMBED).write_bytes(b"embed bytes")
    (checkout / "release-notes.md").write_text("# Notes\n", encoding="utf-8")
    if images:
        (runner / "release-assets").mkdir()
        (runner / "release-assets/two words.png").write_bytes(b"png bytes")
    output, summary = folder / "output", folder / "summary"
    result = _run(
        _step("package", "Gather the release files")["run"],
        checkout,
        RUNNER_TEMP=runner.as_posix(),
        GITHUB_OUTPUT=output.as_posix(),
        GITHUB_STEP_SUMMARY=summary.as_posix(),
        ARTIFACT="release-files-v1.2.3-attempt-1",
    )
    assert result.returncode == 0, result.stderr
    written = output.read_text(encoding="utf-8")
    assert "artifact=release-files-v1.2.3-attempt-1\n" in written
    checksums = re.search(r"(?s)checksums<<(\w+)\n(.*?)\n\1\n", written).group(2)
    assert checksums in result.stdout
    return runner / "release-files", checksums, summary.read_text(encoding="utf-8")


def _check(files: Path, checksums: str) -> subprocess.CompletedProcess[str]:
    return _run(
        _step("publish", "Check the files")["run"],
        files.parent,
        RUNNER_TEMP=files.parent.as_posix(),
        CHECKSUMS=checksums,
    )


# @tests_req SwRS-MDOKFSTUDIO-DELIV-049
@pytest.mark.parametrize("images", [True, False])
def test_the_files_of_the_build_job_pass_the_check_of_the_publish_job(tmp_path: Path, images: bool) -> None:
    files, checksums, summary = _gather(tmp_path, images=images)
    expected = [VSIX, EMBED, "release-notes.md", *(["assets/two words.png"] if images else [])]
    assert sorted(path.relative_to(files).as_posix() for path in files.rglob("*") if path.is_file()) == sorted(expected)
    lines = checksums.splitlines()
    assert len(lines) == len(expected)
    assert all(re.match(r"[0-9a-f]{64} [ *]\./", line) for line in lines)
    assert checksums in summary
    result = _check(files, checksums)
    assert result.returncode == 0, result.stderr


def _change(files: Path) -> None:
    (files / VSIX).write_bytes(b"vsix byteZ")


def _remove(files: Path) -> None:
    (files / EMBED).unlink()


def _add(files: Path) -> None:
    (files / "assets/other.png").write_bytes(b"not listed")


def _add_hidden(files: Path) -> None:
    (files / ".hidden").write_bytes(b"not listed")


def _empty_folder(files: Path) -> None:
    shutil.rmtree(files)
    files.mkdir()


# @tests_req SwRS-MDOKFSTUDIO-DELIV-049
@pytest.mark.parametrize("damage", [_change, _remove, _add, _add_hidden, _empty_folder])
def test_the_publish_job_refuses_files_that_are_not_those_of_the_build_job(tmp_path: Path, damage) -> None:
    files, checksums, _ = _gather(tmp_path, images=True)
    damage(files)
    result = _check(files, checksums)
    assert result.returncode != 0, result.stdout
    assert "not those of the build job" in result.stderr


# @tests_req SwRS-MDOKFSTUDIO-DELIV-049
@pytest.mark.parametrize("empty_folder", [False, True])
def test_the_publish_job_refuses_an_empty_list(tmp_path: Path, empty_folder: bool) -> None:
    files, _, _ = _gather(tmp_path, images=True)
    if empty_folder:
        _empty_folder(files)
    result = _check(files, "")
    assert result.returncode != 0
    assert "no list of checksums" in result.stderr


# @tests_req SwRS-MDOKFSTUDIO-DELIV-049
def test_a_dry_run_skips_the_publish_job_and_with_it_the_comments() -> None:
    release = _release()
    dry_run = release[True]["workflow_dispatch"]["inputs"]["dry_run"]
    assert dry_run["type"] == "boolean" and dry_run["default"] is False and dry_run["required"] is False
    jobs = release["jobs"]
    assert jobs["publish"]["if"] == "${{ !inputs.dry_run }}"
    assert "if" not in jobs["package"] and "if" not in jobs["comment-issues"]
    assert jobs["comment-issues"]["needs"] == "publish"
    assert all("if" not in step for step in jobs["publish"]["steps"])
    assert "dry_run" not in CI.read_text(encoding="utf-8").split("gh workflow run release.yml")[1].split("\n")[0]


def _json(path: Path) -> dict[str, Any]:
    return json.loads(path.read_text(encoding="utf-8"))


# @tests_req SwRS-MDOKFSTUDIO-DELIV-049
def test_the_publish_tools_have_exact_versions_and_a_lock_of_their_own_from_the_official_registry() -> None:
    manifest = _json(TOOLS / "package.json")
    tools = {**manifest.get("dependencies", {}), **manifest.get("devDependencies", {})}
    assert manifest["private"] is True
    assert set(tools) == {"@vscode/vsce", "ovsx"}
    assert all(re.fullmatch(r"\d+\.\d+\.\d+", version) for version in tools.values()), tools
    root = _json(ROOT / "package.json")
    assert manifest["overrides"] == {name: root["overrides"][name] for name in ("@azure/msal-node", "minimatch", "qs")}
    assert manifest["//overrides"], "the overrides say why"
    assert "ovsx" not in {**root.get("dependencies", {}), **root.get("devDependencies", {})}
    assert "node_modules/ovsx" not in _json(ROOT / "package-lock.json")["packages"]
    lock = _json(TOOLS / "package-lock.json")["packages"]
    for name, version in tools.items():
        assert lock[f"node_modules/{name}"]["version"] == version
    packages = {name: entry for name, entry in lock.items() if name}
    assert packages
    for name, entry in packages.items():
        assert entry.get("resolved", "").startswith("https://registry.npmjs.org/"), name
        assert entry.get("integrity"), name


# @tests_req SwRS-MDOKFSTUDIO-DELIV-049
def test_dependabot_and_just_update_upgrade_the_publish_tools() -> None:
    text = (ROOT / ".github/dependabot.yml").read_text(encoding="utf-8")
    updates = yaml.safe_load(text)["updates"]
    assert [u for u in updates if u["package-ecosystem"] == "npm" and u["directory"] == "/.github/release-tools"]
    assert "five locked dependency sets" in text
    recipe = (ROOT / "justfile").read_text(encoding="utf-8").split("\nupdate:\n")[1].split("\n\n")[0]
    assert "--cwd .github/release-tools" in recipe
    assert "--prefix .github/release-tools install" in recipe
