"""Exercise candidate preparation and promotion against a local Git remote."""

from __future__ import annotations

import json
import os
import shutil
import subprocess
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[2]
SCRIPT = ROOT / "scripts/copilot-plugin-publish.mjs"
RELEASE_CHECK = ROOT / "scripts/copilot-plugin-release-check.mjs"
EXTENSION = "com.github.copilot/extensions/markdown-studio"
CATALOG = ".github/plugin/marketplace.json"
NODE = shutil.which("node")
pytestmark = pytest.mark.skipif(NODE is None, reason="node is not installed")


def git(repository: Path, *arguments: str) -> str:
    return subprocess.check_output(["git", *arguments], cwd=repository, text=True).strip()


def write(folder: Path, relative: str, content: str | bytes) -> None:
    target = folder / relative
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_bytes(content if isinstance(content, bytes) else content.encode())


def prepare_package(folder: Path, version: str = "1.0.0", marker: str = "one") -> None:
    write(folder, "plugin.json", json.dumps({"name": "markdown-okf-schema-studio", "version": version}))
    write(folder, "skills/review/SKILL.md", f"Review {marker}\r\n")
    write(folder, f"{EXTENSION}/extension.json", "{}")
    write(folder, f"{EXTENSION}/extension.mjs", "export {};")
    write(folder, f"{EXTENSION}/build/host.cjs", f"module.exports = '{marker}';")
    write(folder, f"{EXTENSION}/build/assets/canvas.js", marker)


@pytest.fixture
def workspace(tmp_path: Path) -> Path:
    remote = tmp_path / "remote.git"
    subprocess.run(["git", "init", "--quiet", "--bare", str(remote)], check=True)
    repository = tmp_path / "repository"
    repository.mkdir()
    git(repository, "init", "--quiet", "-b", "main")
    git(repository, "config", "user.email", "test@example.com")
    git(repository, "config", "user.name", "Publish Test")
    git(repository, "remote", "add", "origin", str(remote))
    write(repository, "package.json", '{"version":"1.0.0"}')
    write(repository, CATALOG, json.dumps({"plugins": [{
        "name": "markdown-okf-schema-studio",
        "source": {"source": "github", "repo": "gsemet/markdown-okf-schema-studio",
                   "ref": "copilot-plugin-v0.9.9"},
    }]}))
    git(repository, "add", ".")
    git(repository, "commit", "--quiet", "-m", "source candidate")
    git(repository, "push", "--quiet", "origin", "HEAD:refs/heads/copilot-plugin")
    prepare_package(tmp_path / "package")
    return repository


def command(workspace: Path, action: str, tag: str = "v1.0.0", *args: str, env: dict[str, str] | None = None):
    environment = os.environ.copy()
    for key in ("GITHUB_HEAD_REF", "GITHUB_EVENT_PATH", "GITHUB_TOKEN", "GH_TOKEN",
                "GITHUB_ACTIONS", "GITHUB_ACTOR", "GITHUB_EVENT_NAME", "GITHUB_RUN_ID"):
        environment.pop(key, None)
    return subprocess.run(
        [NODE, str(SCRIPT), action, tag, "--dir", str(workspace.parent / "package"), *args],
        cwd=workspace, capture_output=True, text=True,
        env={**environment, "COPILOT_PLUGIN_AUDIT_LOG": str(workspace.parent / "audit.jsonl"), **(env or {})},
    )


def refs(workspace: Path) -> dict[str, str]:
    result = subprocess.check_output([
        "git", f"--git-dir={workspace.parent / 'remote.git'}",
        "for-each-ref", "--format=%(refname) %(objectname)",
    ], text=True)
    return dict(line.split(" ") for line in result.splitlines())


def commit_catalog(workspace: Path) -> None:
    git(workspace, "add", CATALOG)
    git(workspace, "commit", "--quiet", "-m", "catalog")


def catalog_ref(workspace: Path) -> str:
    return json.loads((workspace / CATALOG).read_text())["plugins"][0]["source"]["ref"]


def fake_gh(workspace: Path, *, fail_dispatch: bool = False) -> dict[str, str]:
    directory = workspace.parent.parent / "fake-gh-bin"
    directory.mkdir(exist_ok=True)
    binary = directory / ("gh.exe" if os.name == "nt" else "gh")
    if not binary.exists():
        # The executable Node.js itself reports: a `node` on PATH may be a shim that only runs beside its own files.
        node = subprocess.check_output([NODE, "-p", "process.execPath"], encoding="utf-8").strip()
        if os.name == "nt":
            shutil.copy2(node, binary)
        else:
            binary.symlink_to(node)
    exclude = workspace / ".git/info/exclude"
    with exclude.open("a", encoding="utf-8") as file:
        file.write("\n/pr\n/workflow\n")
    for name in ("pr", "workflow"):
        write(
            workspace, name,
            'const fs = require("node:fs");\n'
            f'fs.appendFileSync(process.env.GH_TEST_LOG, "{name} " + process.argv.slice(2).join(" ") + "\\n");\n'
            + ('console.log(JSON.stringify([{headRefName:"release-1.0",headRepository:'
               '{nameWithOwner:"gsemet/markdown-okf-schema-studio"}}]));\n' if name == "pr"
               else f"process.exit({1 if fail_dispatch else 0});\n"),
        )
    return {"PATH": f"{directory}{os.pathsep}{os.environ['PATH']}", "GH_TEST_LOG": str(workspace.parent / "gh.log")}


def release_check(workspace: Path):
    return subprocess.run([NODE, str(RELEASE_CHECK), "HEAD"], cwd=workspace, capture_output=True, text=True)


# @tests_req SwRS-MDOKFSTUDIO-DELIV-042#S4
def test_release_check_identifies_version_and_catalog_changes(workspace: Path) -> None:
    assert release_check(workspace).stdout == ""
    write(workspace, "package.json", '{"version":"1.0.1"}')
    assert release_check(workspace).stdout.strip() == "v0.9.9"
    write(workspace, "package.json", '{"version":"1.0.0"}')
    catalog = json.loads((workspace / CATALOG).read_text())
    catalog["plugins"][0]["source"]["ref"] = "copilot-plugin-v1.0.0.1"
    write(workspace, CATALOG, json.dumps(catalog))
    assert release_check(workspace).stdout.strip() == "v1.0.0.1"
    catalog["plugins"][0]["source"] = "./"
    write(workspace, CATALOG, json.dumps(catalog))
    assert release_check(workspace).returncode != 0


# @tests_req SwRS-MDOKFSTUDIO-DELIV-042#S3
def test_prepare_publishes_candidate_and_tag_but_not_publication_branch(workspace: Path) -> None:
    parent = refs(workspace)["refs/heads/copilot-plugin"]
    source = git(workspace, "rev-parse", "HEAD")
    result = command(workspace, "prepare", "v1.0.0", "--push")
    assert result.returncode == 0, result.stderr
    remote = refs(workspace)
    candidate = remote["refs/tags/copilot-plugin-v1.0.0"]
    assert remote["refs/heads/copilot-plugin"] == parent
    assert remote["refs/heads/copilot-plugin-candidate/v1.0.0"] == candidate
    assert git(workspace, "rev-list", "--parents", "-n", "1", candidate) == f"{candidate} {parent}"
    assert f"Built from source candidate commit {source}." in git(workspace, "log", "-1", "--format=%B", candidate)
    for file in (workspace.parent / "package").rglob("*"):
        if file.is_file():
            path = file.relative_to(workspace.parent / "package").as_posix()
            blob = subprocess.check_output(["git", "show", f"{candidate}:{path}"], cwd=workspace)
            assert blob == file.read_bytes()
    assert catalog_ref(workspace) == "copilot-plugin-v1.0.0"


# @tests_req SwRS-MDOKFSTUDIO-DELIV-042#S3
def test_dry_run_changes_no_remote_or_catalog(workspace: Path) -> None:
    before = refs(workspace)
    result = command(workspace, "prepare")
    assert result.returncode == 0, result.stderr
    assert "Dry run" in result.stdout
    assert refs(workspace) == before
    assert catalog_ref(workspace) == "copilot-plugin-v0.9.9"


# @tests_req SwRS-MDOKFSTUDIO-DELIV-042#S4
def test_promote_requires_committed_matching_catalog_and_preserves_candidate_sha(workspace: Path) -> None:
    git(workspace, "push", "--quiet", "origin", "HEAD:refs/heads/release-1.0")
    environment = fake_gh(workspace)
    assert command(workspace, "prepare", "v1.0.0", "--push").returncode == 0
    candidate = refs(workspace)["refs/tags/copilot-plugin-v1.0.0"]
    assert command(workspace, "promote", "v1.0.0", "--push", "--release-branch", "release-1.0", env=environment).returncode != 0
    commit_catalog(workspace)
    git(workspace, "push", "--quiet", "origin", "HEAD:refs/heads/release-1.0")
    assert command(workspace, "verify").returncode == 0
    assert command(workspace, "verify", "v1.0.0", "--require-promoted").returncode != 0
    result = command(workspace, "promote", "v1.0.0", "--push", "--release-branch", "release-1.0", env=environment)
    assert result.returncode == 0, result.stderr
    assert refs(workspace)["refs/heads/copilot-plugin"] == candidate
    assert command(workspace, "verify", "v1.0.0", "--require-promoted", "--require-accepted").returncode == 0
    assert command(workspace, "promote", "v1.0.0", "--push", "--release-branch", "release-1.0", env=environment).returncode == 0


# @tests_req SwRS-MDOKFSTUDIO-DELIV-042#S3
# @tests_req SwRS-MDOKFSTUDIO-DELIV-042#S4
def test_refresh_uses_new_revision_tag_without_moving_first_tag(workspace: Path) -> None:
    git(workspace, "push", "--quiet", "origin", "HEAD:refs/heads/release-1.0")
    assert command(workspace, "prepare", "v1.0.0", "--push").returncode == 0
    first = refs(workspace)["refs/tags/copilot-plugin-v1.0.0"]
    commit_catalog(workspace)
    prepare_package(workspace.parent / "package", marker="revised")
    assert command(workspace, "verify").returncode != 0
    assert command(workspace, "prepare", "v1.0.0", "--push").returncode != 0
    result = command(workspace, "prepare", "v1.0.0.1", "--push")
    assert result.returncode == 0, result.stderr
    assert refs(workspace)["refs/tags/copilot-plugin-v1.0.0"] == first
    assert catalog_ref(workspace) == "copilot-plugin-v1.0.0.1"
    commit_catalog(workspace)
    git(workspace, "push", "--quiet", "origin", "HEAD:refs/heads/release-1.0")
    result = command(workspace, "promote", "v1.0.0.1", "--push", "--release-branch", "release-1.0", env=fake_gh(workspace))
    assert result.returncode == 0, result.stderr
    assert refs(workspace)["refs/heads/copilot-plugin"] == refs(workspace)["refs/tags/copilot-plugin-v1.0.0.1"]


# @tests_req SwRS-MDOKFSTUDIO-DELIV-042#S4
def test_incompatible_branch_advance_stops_before_promotion(workspace: Path) -> None:
    git(workspace, "push", "--quiet", "origin", "HEAD:refs/heads/release-1.0")
    assert command(workspace, "prepare", "v1.0.0", "--push").returncode == 0
    commit_catalog(workspace)
    git(workspace, "push", "--quiet", "origin", "HEAD:refs/heads/release-1.0")
    git(workspace, "push", "--quiet", "origin", "HEAD:refs/heads/copilot-plugin")
    before = refs(workspace)
    result = command(workspace, "promote", "v1.0.0", "--push", "--release-branch", "release-1.0", env=fake_gh(workspace))
    assert result.returncode != 0 and "advanced incompatibly" in result.stderr
    assert refs(workspace) == before


# @tests_req SwRS-MDOKFSTUDIO-DELIV-042#S3
def test_existing_identical_tag_can_be_reused_after_catalog_commit(workspace: Path) -> None:
    assert command(workspace, "prepare", "v1.0.0", "--push").returncode == 0
    commit_catalog(workspace)
    before = refs(workspace)
    result = command(workspace, "prepare", "v1.0.0", "--push")
    assert result.returncode == 0 and "same tree" in result.stdout
    assert refs(workspace) == before


# @tests_req SwRS-MDOKFSTUDIO-DELIV-042#S3
def test_existing_tag_without_build_source_is_refused(workspace: Path) -> None:
    assert command(workspace, "prepare", "v1.0.0", "--push").returncode == 0
    commit_catalog(workspace)
    candidate = refs(workspace)["refs/tags/copilot-plugin-v1.0.0"]
    tree = git(workspace, "rev-parse", f"{candidate}^{{tree}}")
    unsigned = git(workspace, "commit-tree", tree, "-p", candidate, "-m", "no source recorded")
    git(workspace, "push", "--quiet", "origin", f"{unsigned}:refs/tags/copilot-plugin-v1.0.0.1")
    before = refs(workspace)
    result = command(workspace, "prepare", "v1.0.0.1", "--push")
    assert result.returncode != 0 and "does not record its build source" in result.stderr
    assert refs(workspace) == before


# @tests_req SwRS-MDOKFSTUDIO-DELIV-042#S4
def test_automation_updates_only_the_existing_release_branch_and_dispatches_ci(workspace: Path) -> None:
    git(workspace, "push", "--quiet", "origin", "HEAD:refs/heads/release-1.0")
    old_tip = refs(workspace)["refs/heads/copilot-plugin"]
    source = git(workspace, "rev-parse", "HEAD")
    environment = fake_gh(workspace)
    result = command(workspace, "prepare", "v1.0.0", "--push", "--release-branch", "release-1.0", env=environment)
    assert result.returncode == 0, result.stderr
    branch = refs(workspace)["refs/heads/release-1.0"]
    assert refs(workspace)["refs/heads/copilot-plugin"] == old_tip
    assert git(workspace, "rev-parse", f"{branch}^") == source
    assert json.loads(git(workspace, "show", f"{branch}:{CATALOG}"))["plugins"][0]["source"]["ref"] == "copilot-plugin-v1.0.0"
    commands = (workspace.parent / "gh.log").read_text().splitlines()
    assert len(commands) == 2 and commands[0].startswith("pr list ") and commands[1].startswith("workflow run ci.yml ")
    audit = json.loads((workspace.parent / "audit.jsonl").read_text().splitlines()[-1])
    assert audit["mode"] == "manual" and audit["oldPublicationRef"] == audit["newPublicationRef"] == old_tip


# @tests_req SwRS-MDOKFSTUDIO-DELIV-042#S4
def test_automation_refuses_a_moved_release_branch_before_publishing_a_tag(workspace: Path) -> None:
    head = git(workspace, "rev-parse", "HEAD")
    tree = git(workspace, "rev-parse", "HEAD^{tree}")
    next_commit = git(workspace, "commit-tree", tree, "-p", head, "-m", "concurrent change")
    git(workspace, "push", "--quiet", "origin", f"{next_commit}:refs/heads/release-1.0")
    before = refs(workspace)
    result = command(workspace, "prepare", "v1.0.0", "--push", "--release-branch", "release-1.0", env=fake_gh(workspace))
    assert result.returncode != 0 and "moved since checkout" in result.stderr
    assert refs(workspace) == before


# @tests_req SwRS-MDOKFSTUDIO-DELIV-042#S4
def test_ci_dispatch_failure_reports_the_already_updated_release_branch(workspace: Path) -> None:
    git(workspace, "push", "--quiet", "origin", "HEAD:refs/heads/release-1.0")
    source = git(workspace, "rev-parse", "HEAD")
    result = command(workspace, "prepare", "v1.0.0", "--push", "--release-branch", "release-1.0", env=fake_gh(workspace, fail_dispatch=True))
    assert result.returncode != 0 and "dispatching CI for release-1.0 failed" in result.stderr
    assert refs(workspace)["refs/heads/release-1.0"] != source
    assert "refs/tags/copilot-plugin-v1.0.0" in refs(workspace)


# @tests_req SwRS-MDOKFSTUDIO-DELIV-042#S4
def test_automatic_promotion_requires_explicit_option_and_records_its_consent(workspace: Path) -> None:
    git(workspace, "push", "--quiet", "origin", "HEAD:refs/heads/release-1.0")
    old_tip = refs(workspace)["refs/heads/copilot-plugin"]
    source = git(workspace, "rev-parse", "HEAD")
    result = command(workspace, "prepare", "v1.0.0", "--push", "--release-branch", "release-1.0",
                     "--automatic-promotion", env={**fake_gh(workspace), "GITHUB_ACTOR": "owner",
                                                  "GITHUB_EVENT_NAME": "workflow_dispatch", "GITHUB_RUN_ID": "42"})
    assert result.returncode == 0, result.stderr
    candidate = refs(workspace)["refs/tags/copilot-plugin-v1.0.0"]
    assert refs(workspace)["refs/heads/copilot-plugin"] == candidate
    log = [json.loads(line) for line in (workspace.parent / "audit.jsonl").read_text().splitlines()]
    final = log[-1]
    assert final["status"] == "success"
    assert final["mode"] == "automatic" and final["consent"] == "explicit automatic-promotion option"
    assert final["actor"] == "owner" and final["run"] == "42"
    assert final["sourceCandidate"] == final["buildSource"] == source
    assert final["tree"] == git(workspace, "rev-parse", f"{candidate}^{{tree}}")
    assert final["oldPublicationRef"] == old_tip and final["newPublicationRef"] == candidate
    assert "release PR head unchanged through promotion" in final["guards"]
    assert final["acceptanceRef"].endswith(git(workspace, "rev-parse", "HEAD"))


# @tests_req SwRS-MDOKFSTUDIO-DELIV-042#S4
def test_changed_pr_head_requires_new_acceptance_even_when_the_plugin_tree_is_unchanged(workspace: Path) -> None:
    git(workspace, "push", "--quiet", "origin", "HEAD:refs/heads/release-1.0")
    environment = fake_gh(workspace)
    assert command(workspace, "prepare", "v1.0.0", "--push", "--release-branch", "release-1.0",
                   "--automatic-promotion", env=environment).returncode == 0
    previous = git(workspace, "rev-parse", "HEAD")
    assert command(workspace, "verify", "v1.0.0", "--require-promoted", "--require-accepted").returncode == 0
    write(workspace, "unrelated.txt", "a new reviewable source commit")
    git(workspace, "add", "unrelated.txt")
    git(workspace, "commit", "--quiet", "-m", "source changed")
    git(workspace, "push", "--quiet", "origin", "HEAD:refs/heads/release-1.0")
    current = git(workspace, "rev-parse", "HEAD")
    assert current != previous
    failed = command(workspace, "verify", "v1.0.0", "--require-promoted", "--require-accepted")
    assert failed.returncode != 0 and "has not been accepted" in failed.stderr
    result = command(workspace, "promote", "v1.0.0", "--push", "--release-branch", "release-1.0", env=environment)
    assert result.returncode == 0, result.stderr
    assert command(workspace, "verify", "v1.0.0", "--require-promoted", "--require-accepted").returncode == 0
    assert refs(workspace)[f"refs/tags/copilot-plugin-v1.0.0-accepted-{current}"] == current


# @tests_req SwRS-MDOKFSTUDIO-DELIV-042#S4
def test_pr_ci_checks_the_event_head_not_the_synthetic_checkout(workspace: Path) -> None:
    git(workspace, "push", "--quiet", "origin", "HEAD:refs/heads/release-1.0")
    environment = fake_gh(workspace)
    assert command(workspace, "prepare", "v1.0.0", "--push", "--release-branch", "release-1.0",
                   "--automatic-promotion", env=environment).returncode == 0
    head = git(workspace, "rev-parse", "HEAD")
    event = workspace.parent / "event.json"
    event.write_text(json.dumps({"pull_request": {"head": {"sha": head}}}))
    pr_env = {"GITHUB_HEAD_REF": "release-1.0", "GITHUB_EVENT_PATH": str(event)}
    write(workspace, "other.txt", "synthetic checkout")
    git(workspace, "add", "other.txt")
    git(workspace, "commit", "--quiet", "-m", "synthetic checkout")
    assert command(workspace, "verify", "v1.0.0", "--require-promoted", "--require-accepted", env=pr_env).returncode == 0
    git(workspace, "push", "--quiet", "origin", "HEAD:refs/heads/release-1.0")
    result = command(workspace, "verify", "v1.0.0", "--require-promoted", "--require-accepted", env=pr_env)
    assert result.returncode != 0 and "head changed since this CI run started" in result.stderr


# @tests_req SwRS-MDOKFSTUDIO-DELIV-042#S4
def test_pr_head_racing_manual_promotion_invalidates_acceptance_and_is_audited(workspace: Path) -> None:
    git(workspace, "push", "--quiet", "origin", "HEAD:refs/heads/release-1.0")
    environment = fake_gh(workspace)
    assert command(workspace, "prepare", "v1.0.0", "--push", "--release-branch", "release-1.0", env=environment).returncode == 0
    head = git(workspace, "rev-parse", "HEAD")
    tree = git(workspace, "rev-parse", "HEAD^{tree}")
    changed = git(workspace, "commit-tree", tree, "-p", head, "-m", "concurrent change")
    git(workspace, "push", "--quiet", "origin", f"{changed}:refs/heads/fixture")
    hook = workspace.parent / "remote.git/hooks/post-receive"
    hook.write_text(
        "#!/bin/sh\n"
        "while read old new ref; do\n"
        f'  if [ "$ref" = "refs/heads/copilot-plugin" ]; then git --git-dir="$PWD" update-ref refs/heads/release-1.0 {changed}; fi\n'
        "done\n"
    )
    hook.chmod(0o755)
    result = command(workspace, "promote", "v1.0.0", "--push", "--release-branch", "release-1.0", env=environment)
    assert result.returncode != 0 and "acceptance is invalid" in result.stderr
    final = json.loads((workspace.parent / "audit.jsonl").read_text().splitlines()[-1])
    assert final["status"] == "failed"
    assert final["newPublicationRef"] == refs(workspace)["refs/tags/copilot-plugin-v1.0.0"]
    assert "changed during promotion" in final["error"]


# @tests_req SwRS-MDOKFSTUDIO-DELIV-042#S3
@pytest.mark.parametrize("tag", ["v1.0.1", "v1.0.0.0", "v1.0.0.01", "v1.0.0.1.1"])
def test_invalid_or_mismatched_version_is_refused(workspace: Path, tag: str) -> None:
    before = refs(workspace)
    assert command(workspace, "prepare", tag, "--push").returncode != 0
    assert refs(workspace) == before


# @tests_req SwRS-MDOKFSTUDIO-DELIV-042#S3
@pytest.mark.parametrize("problem", ["missing", "pointer", "symlink"])
def test_invalid_package_is_refused(workspace: Path, problem: str) -> None:
    package = workspace.parent / "package"
    host = package / EXTENSION / "build/host.cjs"
    if problem == "missing":
        host.unlink()
    elif problem == "pointer":
        host.write_text("version https://git-lfs.github.com/spec/v1\noid sha256:" + "0" * 64)
    else:
        host.unlink()
        host.symlink_to(package / "plugin.json")
    before = refs(workspace)
    assert command(workspace, "prepare", "v1.0.0", "--push").returncode != 0
    assert refs(workspace) == before
