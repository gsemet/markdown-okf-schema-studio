"""Check the publication of the built Copilot plugin to the append-only `copilot-plugin` branch.

Each case runs `scripts/copilot-plugin-publish.mjs` in a temporary repository with a bare repository
as its `origin`, and a small prepared plugin folder: the refusal cases need a folder that is wrong in
one way, which the real package never is. The real package is checked once when it was built.
"""

from __future__ import annotations

import json
import os
import shutil
import subprocess
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[2]
SCRIPT = ROOT / "scripts/copilot-plugin-publish.mjs"
EXTENSION = "com.github.copilot/extensions/markdown-studio"
BRANCH = "copilot-plugin"
NODE = shutil.which("node")

pytestmark = pytest.mark.skipif(NODE is None, reason="node is not installed")


def git(repository: Path, *arguments: str, check: bool = True) -> str:
    result = subprocess.run(
        ["git", *arguments], cwd=repository, capture_output=True, text=True, check=check
    )
    return result.stdout.strip()


def write(folder: Path, relative: str, content: bytes | str) -> None:
    target = folder / relative
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_bytes(content if isinstance(content, bytes) else content.encode("utf-8"))


def prepare_package(folder: Path, version: str, marker: str = "one") -> None:
    """A small plugin folder shaped like the one `npm run package:copilot` builds."""
    shutil.rmtree(folder, ignore_errors=True)
    write(folder, "plugin.json", json.dumps({"name": "markdown-okf-schema-studio", "version": version}))
    write(folder, "LICENSE", "MIT\n")
    write(folder, "skills/review/SKILL.md", f"# Review {marker}\r\nwith a CRLF line\r\n")
    write(folder, f"{EXTENSION}/extension.json", '{"version": 1}')
    write(folder, f"{EXTENSION}/extension.mjs", "export {};\n")
    write(folder, f"{EXTENSION}/build/host.cjs", f"module.exports = '{marker}';\n")
    write(folder, f"{EXTENSION}/build/assets/canvasClient.js", f"// {marker}\n")
    write(folder, f"{EXTENSION}/build/assets/image.png", bytes(range(256)))


def set_version(repository: Path, version: str) -> None:
    write(repository, "package.json", json.dumps({"name": "studio", "version": version}))
    git(repository, "add", "package.json")
    git(repository, "commit", "--quiet", "-m", f"chore: version {version}")


@pytest.fixture
def workspace(tmp_path: Path) -> Path:
    """A repository at version 1.0.0 whose `origin` is an empty bare repository."""
    remote = tmp_path / "remote.git"
    subprocess.run(["git", "init", "--quiet", "--bare", str(remote)], check=True)
    repository = tmp_path / "repository"
    repository.mkdir()
    git(repository, "init", "--quiet", "-b", "main")
    git(repository, "config", "user.email", "test@example.com")
    git(repository, "config", "user.name", "Publish Test")
    # A hostile line-ending setting must not reach the published blobs.
    git(repository, "config", "core.autocrlf", "true")
    git(repository, "remote", "add", "origin", str(remote))
    set_version(repository, "1.0.0")
    prepare_package(tmp_path / "package", "1.0.0")
    return repository


def package_folder(workspace: Path) -> Path:
    return workspace.parent / "package"


def publish(workspace: Path, tag: str, *arguments: str, env: dict[str, str] | None = None):
    assert NODE
    return subprocess.run(
        [NODE, str(SCRIPT), tag, "--dir", str(package_folder(workspace)), *arguments],
        cwd=workspace,
        capture_output=True,
        text=True,
        env={**os.environ, **(env or {})},
    )


def remote_of(workspace: Path) -> Path:
    return workspace.parent / "remote.git"


def remote_refs(workspace: Path) -> dict[str, str]:
    listed = git(remote_of(workspace), "for-each-ref", "--format=%(refname) %(objectname)")
    return dict(line.split(" ") for line in listed.splitlines())


def tree_files(repository: Path, revision: str) -> dict[str, bytes]:
    """The files of a commit's tree, by path, read as raw blobs."""
    names = git(repository, "ls-tree", "-r", "--name-only", revision).splitlines()
    return {
        name: subprocess.run(
            ["git", "cat-file", "blob", f"{revision}:{name}"], cwd=repository, capture_output=True, check=True
        ).stdout
        for name in names
    }


def folder_files(folder: Path) -> dict[str, bytes]:
    return {
        path.relative_to(folder).as_posix(): path.read_bytes() for path in folder.rglob("*") if path.is_file()
    }


# @tests_req SwRS-MDOKFSTUDIO-DELIV-042#S3
def test_first_publication_is_an_orphan_commit_whose_tree_is_the_folder(workspace: Path) -> None:
    result = publish(workspace, "v1.0.0", "--push")
    assert result.returncode == 0, result.stderr
    refs = remote_refs(workspace)
    assert set(refs) == {f"refs/heads/{BRANCH}", "refs/tags/copilot-plugin-v1.0.0"}
    commit = refs[f"refs/heads/{BRANCH}"]
    assert refs["refs/tags/copilot-plugin-v1.0.0"] == commit
    assert git(remote_of(workspace), "rev-list", "--parents", "-n", "1", commit) == commit, "not an orphan"
    published = tree_files(remote_of(workspace), commit)
    assert published == folder_files(package_folder(workspace)), "the tree is not the folder, byte for byte"
    assert b"\r\n" in published["skills/review/SKILL.md"], "a line ending was changed"
    message = git(remote_of(workspace), "log", "-1", "--format=%B", commit)
    assert "v1.0.0" in message and git(workspace, "rev-parse", "HEAD") in message
    assert git(workspace, "rev-parse", f"refs/heads/{BRANCH}") == commit
    assert git(workspace, "rev-parse", "refs/tags/copilot-plugin-v1.0.0^{commit}") == commit


# @tests_req SwRS-MDOKFSTUDIO-DELIV-042#S3
def test_a_later_publication_is_a_fast_forward_child_of_the_previous_tip(workspace: Path) -> None:
    assert publish(workspace, "v1.0.0", "--push").returncode == 0
    first = remote_refs(workspace)[f"refs/heads/{BRANCH}"]
    set_version(workspace, "1.0.1")
    prepare_package(package_folder(workspace), "1.0.1", marker="two")
    result = publish(workspace, "v1.0.1", "--push")
    assert result.returncode == 0, result.stderr
    refs = remote_refs(workspace)
    second = refs[f"refs/heads/{BRANCH}"]
    assert second != first and refs["refs/tags/copilot-plugin-v1.0.1"] == second
    assert git(remote_of(workspace), "rev-list", "--parents", "-n", "1", second) == f"{second} {first}"
    assert refs["refs/tags/copilot-plugin-v1.0.0"] == first, "an older tag moved"
    assert tree_files(remote_of(workspace), second) == folder_files(package_folder(workspace))


# @tests_req SwRS-MDOKFSTUDIO-DELIV-042#S3
def test_the_same_tree_twice_is_already_published(workspace: Path) -> None:
    assert publish(workspace, "v1.0.0", "--push").returncode == 0
    before = remote_refs(workspace)
    result = publish(workspace, "v1.0.0", "--push")
    assert result.returncode == 0, result.stderr
    assert "already published" in result.stdout
    assert remote_refs(workspace) == before


# @tests_req SwRS-MDOKFSTUDIO-DELIV-042#S3
def test_a_tag_already_published_with_another_tree_is_refused(workspace: Path) -> None:
    assert publish(workspace, "v1.0.0", "--push").returncode == 0
    before = remote_refs(workspace)
    prepare_package(package_folder(workspace), "1.0.0", marker="changed")
    result = publish(workspace, "v1.0.0", "--push")
    assert result.returncode != 0
    assert "copilot-plugin-v1.0.0" in result.stderr and "another tree" in result.stderr
    assert remote_refs(workspace) == before


# @tests_req SwRS-MDOKFSTUDIO-DELIV-042#S3
def test_a_local_branch_that_the_new_commit_does_not_extend_is_refused(workspace: Path) -> None:
    git(workspace, "branch", BRANCH, "HEAD")
    result = publish(workspace, "v1.0.0", "--push")
    assert result.returncode != 0
    assert f"local branch {BRANCH}" in result.stderr and "append-only" in result.stderr
    assert remote_refs(workspace) == {}


# @tests_req SwRS-MDOKFSTUDIO-DELIV-042#S3
def test_dry_run_moves_neither_the_branch_nor_a_tag_and_pushes_nothing(workspace: Path) -> None:
    for arguments in ((), ("--dry-run",)):
        result = publish(workspace, "v1.0.0", *arguments)
        assert result.returncode == 0, result.stderr
        assert "Dry run" in result.stdout and "orphan" in result.stdout
        assert "8 files" in result.stdout
        assert remote_refs(workspace) == {}
        assert git(workspace, "for-each-ref", "--format=%(refname)", "refs/heads/copilot-plugin", "refs/tags").strip() == ""
    scratch = git(workspace, "rev-parse", "refs/copilot-plugin-dry-run/v1.0.0")
    assert tree_files(workspace, scratch) == folder_files(package_folder(workspace))


# @tests_req SwRS-MDOKFSTUDIO-DELIV-042#S3
def test_dry_run_names_the_previous_tip_as_the_parent_of_the_new_commit(workspace: Path) -> None:
    assert publish(workspace, "v1.0.0", "--push").returncode == 0
    tip = remote_refs(workspace)[f"refs/heads/{BRANCH}"]
    git(workspace, "update-ref", "-d", f"refs/heads/{BRANCH}")
    set_version(workspace, "1.0.1")
    prepare_package(package_folder(workspace), "1.0.1", marker="two")
    result = publish(workspace, "v1.0.1")
    assert result.returncode == 0, result.stderr
    assert f"child of {tip}" in result.stdout and "fast-forward" in result.stdout
    assert remote_refs(workspace)[f"refs/heads/{BRANCH}"] == tip


# @tests_req SwRS-MDOKFSTUDIO-DELIV-042#S3
def test_a_tag_that_differs_from_the_package_version_is_refused(workspace: Path) -> None:
    result = publish(workspace, "v1.0.1", "--push")
    assert result.returncode != 0
    assert "v1.0.1" in result.stderr and "package.json version 1.0.0" in result.stderr
    assert remote_refs(workspace) == {}


# @tests_req SwRS-MDOKFSTUDIO-DELIV-042#S3
def test_a_folder_built_at_another_version_is_refused(workspace: Path) -> None:
    prepare_package(package_folder(workspace), "0.9.0")
    result = publish(workspace, "v1.0.0", "--push")
    assert result.returncode != 0
    assert "plugin.json version 0.9.0" in result.stderr
    assert remote_refs(workspace) == {}


# @tests_req SwRS-MDOKFSTUDIO-DELIV-042#S3
@pytest.mark.parametrize(
    "missing",
    [f"{EXTENSION}/build/host.cjs", f"{EXTENSION}/build/assets", f"{EXTENSION}/extension.mjs"],
)
def test_a_folder_without_the_canvas_build_is_refused(workspace: Path, missing: str) -> None:
    target = package_folder(workspace) / missing
    shutil.rmtree(target) if target.is_dir() else target.unlink()
    result = publish(workspace, "v1.0.0", "--push")
    assert result.returncode != 0
    assert f"holds no {missing}" in result.stderr
    assert remote_refs(workspace) == {}


# @tests_req SwRS-MDOKFSTUDIO-DELIV-042#S3
def test_a_git_lfs_pointer_in_the_folder_is_refused(workspace: Path) -> None:
    pointer = "version https://git-lfs.github.com/spec/v1\noid sha256:" + "0" * 64 + "\nsize 12\n"
    write(package_folder(workspace), f"{EXTENSION}/build/assets/pointer.js", pointer)
    result = publish(workspace, "v1.0.0", "--push")
    assert result.returncode != 0 and "Git LFS pointer" in result.stderr
    assert remote_refs(workspace) == {}


# @tests_req SwRS-MDOKFSTUDIO-DELIV-042#S3
def test_the_commit_is_authored_by_the_workflow_bot_when_git_has_no_identity(workspace: Path) -> None:
    git(workspace, "config", "--unset", "user.name")
    git(workspace, "config", "--unset", "user.email")
    empty = workspace.parent / "empty-gitconfig"
    empty.write_text("")
    isolated = {"GIT_CONFIG_GLOBAL": str(empty), "GIT_CONFIG_NOSYSTEM": "1"}
    result = publish(workspace, "v1.0.0", "--push", env=isolated)
    assert result.returncode == 0, result.stderr
    commit = remote_refs(workspace)[f"refs/heads/{BRANCH}"]
    assert git(remote_of(workspace), "log", "-1", "--format=%an", commit) == "github-actions[bot]"


# @tests_req SwRS-MDOKFSTUDIO-DELIV-042#S3
def test_the_real_package_publishes_a_tree_with_the_canvas_build(workspace: Path) -> None:
    """The folder `npm run package:copilot` builds (when it was built) passes every check of the script."""
    real = ROOT / "out/reports/package/copilot-plugin"
    if not (real / f"{EXTENSION}/build/host.cjs").is_file():
        pytest.skip("run `npm run package:copilot` to build the real plugin folder")
    version = json.loads((real / "plugin.json").read_text(encoding="utf-8"))["version"]
    set_version(workspace, version)
    result = subprocess.run(
        [NODE, str(SCRIPT), f"v{version}", "--dir", str(real)],
        cwd=workspace,
        capture_output=True,
        text=True,
    )
    assert result.returncode == 0, result.stderr
    published = tree_files(workspace, f"refs/copilot-plugin-dry-run/v{version}")
    for required in (
        "plugin.json",
        f"{EXTENSION}/extension.json",
        f"{EXTENSION}/extension.mjs",
        f"{EXTENSION}/build/host.cjs",
    ):
        assert required in published
    assert any(name.startswith(f"{EXTENSION}/build/assets/") for name in published)
    assert any(name.startswith("skills/") for name in published)
    assert not [name for name, blob in published.items() if blob.startswith(b"version https://git-lfs")]
