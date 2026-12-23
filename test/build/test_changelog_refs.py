"""Run scripts/changelog_refs.py in temporary Git repositories."""

from __future__ import annotations

import importlib.util
import json
import os
import shutil
import subprocess
import sys
from pathlib import Path
from typing import Any

import pytest

ROOT = Path(__file__).resolve().parents[2]
SCRIPT = ROOT / "scripts/changelog_refs.py"
OLD = "## 1.0.0 - 2026-01-01\n\n- An old line without any reference.\n"
PREFIX = "repos/{owner}/{repo}/"
# Stands for `gh api`: no test reaches GitHub. Without an answer, a commit has no pull request and a
# pull request number is unknown.
FAKE_GH = f"""
import json, os, sys
from pathlib import Path
answers = json.loads(Path(os.environ["GH_FAKE_ANSWERS"]).read_text(encoding="utf-8"))
path = sys.argv[2].removeprefix("{PREFIX}")
if "failure" in answers:
    sys.exit(answers["failure"])
if path not in answers and not path.startswith("commits/"):
    sys.exit("gh: Not Found (HTTP 404)")
print(json.dumps(answers.get(path, [])))
"""


@pytest.fixture(autouse=True)
def answers(tmp_path_factory: pytest.TempPathFactory, monkeypatch: pytest.MonkeyPatch) -> Path:
    """Put a fake `gh` first on PATH; the returned file holds its answers."""
    folder = tmp_path_factory.mktemp("gh")
    fake = folder / "fake_gh.py"
    fake.write_text(FAKE_GH, encoding="utf-8")
    if os.name == "nt":
        (folder / "gh.cmd").write_text(f'@"{sys.executable}" "{fake}" %*\n', encoding="utf-8")
    else:
        (folder / "gh").write_text(f'#!/bin/sh\nexec "{sys.executable}" "{fake}" "$@"\n', encoding="utf-8")
        (folder / "gh").chmod(0o755)
    monkeypatch.setenv("PATH", f"{folder}{os.pathsep}{os.environ['PATH']}")
    file = folder / "answers.json"
    file.write_text("{}", encoding="utf-8")
    monkeypatch.setenv("GH_FAKE_ANSWERS", str(file))
    return file


def answer(answers: Path, content: dict[str, Any]) -> None:
    answers.write_text(json.dumps(content), encoding="utf-8")


def pull(number: int, title: str, merged_at: str | None = "2026-01-02T00:00:00Z", base: str = "main") -> dict[str, Any]:
    return {"number": number, "title": title, "merged_at": merged_at, "base": {"ref": base}}


def linked(repo: Path, *pulls: dict[str, Any], commit: str = "HEAD") -> dict[str, Any]:
    """The answer for the pull requests of a commit, keyed by its full SHA-1."""
    return {f"commits/{git(repo, 'rev-parse', commit)}/pulls": list(pulls)}


def git(repo: Path, *arguments: str) -> str:
    return subprocess.check_output(
        [
            "git",
            "-c",
            "user.name=Test",
            "-c",
            "user.email=test@example.com",
            "-c",
            "commit.gpgsign=false",
            *arguments,
        ],
        cwd=repo,
        text=True,
    ).strip()


def changelog(repo: Path) -> Path:
    return repo / "CHANGELOG.md"


def commit_text(repo: Path, text: str) -> str:
    """Write the changelog, commit it, and return the short SHA-1 of the commit."""
    changelog(repo).write_bytes(text.encode("utf-8"))
    git(repo, "add", "CHANGELOG.md")
    git(repo, "commit", "-q", "-m", "change")
    return git(repo, "rev-parse", "--short", "HEAD")


def make_repo(tmp_path: Path) -> Path:
    git(tmp_path, "init", "-q", "-b", "main")
    commit_text(tmp_path, f"# Changelog\n\n## Unreleased\n\n{OLD}")
    return tmp_path


def changelog_with(unreleased: str) -> str:
    return f"# Changelog\n\n## Unreleased\n\n{unreleased}\n{OLD}"


def run(repo: Path, *arguments: str) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        [sys.executable, str(SCRIPT), "--base", "main", *arguments],
        cwd=repo,
        text=True,
        capture_output=True,
    )


# @tests_req SwRS-MDOKFSTUDIO-DELIV-019#S1
def test_a_group_gets_the_commit_first(tmp_path: Path) -> None:
    repo = make_repo(tmp_path)
    sha = commit_text(repo, changelog_with("- A tooltip. (CR-463 change-bar-tooltip, PR #476, issue #413)\n"))
    result = run(repo)
    assert result.returncode == 0, result.stderr
    text = changelog(repo).read_text(encoding="utf-8")
    assert f"- A tooltip. (commit {sha}, CR-463 change-bar-tooltip, PR #476, issue #413)\n" in text
    assert text.endswith(OLD)


# @tests_req SwRS-MDOKFSTUDIO-DELIV-019#S1
def test_gitlab_and_jira_groups_are_recognised(tmp_path: Path) -> None:
    repo = make_repo(tmp_path)
    sha = commit_text(repo, changelog_with("- A fix. (MR !476, issue PROJ-12)\n"))
    assert run(repo).returncode == 0
    assert f"- A fix. (commit {sha}, MR !476, issue PROJ-12)\n" in changelog(repo).read_text(encoding="utf-8")


# @tests_req SwRS-MDOKFSTUDIO-DELIV-019#S1
def test_a_line_without_group_gets_one(tmp_path: Path) -> None:
    repo = make_repo(tmp_path)
    sha = commit_text(repo, changelog_with("- A plain line (see the guide).\n"))
    assert run(repo).returncode == 0
    assert f"- A plain line (see the guide). (commit {sha})\n" in changelog(repo).read_text(encoding="utf-8")


# @tests_req SwRS-MDOKFSTUDIO-DELIV-019#S1
def test_a_multi_line_bullet_takes_the_commit_of_its_first_line(tmp_path: Path) -> None:
    repo = make_repo(tmp_path)
    first = commit_text(repo, changelog_with("- A long line\n  on three\n  physical lines.\n"))
    commit_text(repo, changelog_with("- A long line\n  on three\n  physical lines. (PR #9)\n"))
    assert run(repo).returncode == 0
    text = changelog(repo).read_text(encoding="utf-8")
    assert f"- A long line\n  on three\n  physical lines. (commit {first}, PR #9)\n" in text


# @tests_req SwRS-MDOKFSTUDIO-DELIV-019#S1
def test_two_bullets_get_their_own_commit(tmp_path: Path) -> None:
    repo = make_repo(tmp_path)
    one = commit_text(repo, changelog_with("- First. (PR #1)\n"))
    two = commit_text(repo, changelog_with("- First. (PR #1)\n- Second. (PR #2)\n"))
    assert one != two
    assert run(repo).returncode == 0
    text = changelog(repo).read_text(encoding="utf-8")
    assert f"- First. (commit {one}, PR #1)\n" in text
    assert f"- Second. (commit {two}, PR #2)\n" in text


# @tests_req SwRS-MDOKFSTUDIO-DELIV-019#S2
def test_a_second_run_changes_nothing(tmp_path: Path) -> None:
    repo = make_repo(tmp_path)
    commit_text(repo, changelog_with("- First. (PR #1)\n- Second.\n"))
    assert run(repo).returncode == 0
    git(repo, "commit", "-q", "-am", "refs")
    before = changelog(repo).read_bytes()
    assert run(repo).returncode == 0
    assert changelog(repo).read_bytes() == before


# @tests_req SwRS-MDOKFSTUDIO-DELIV-019#S2
def test_an_uncommitted_changelog_is_refused(tmp_path: Path) -> None:
    repo = make_repo(tmp_path)
    commit_text(repo, changelog_with("- First. (PR #1)\n"))
    changelog(repo).write_bytes(changelog(repo).read_bytes() + b"\n- Draft.\n")
    before = changelog(repo).read_bytes()
    result = run(repo)
    assert result.returncode == 1
    assert "uncommitted" in result.stderr
    assert changelog(repo).read_bytes() == before


def side_branch_line(repo: Path, unreleased: str) -> str:
    """Commit a line on a branch that is not the base, and come back to main."""
    git(repo, "switch", "-q", "-c", "side")
    sha = commit_text(repo, changelog_with(unreleased))
    return sha


# @tests_req SwRS-MDOKFSTUDIO-DELIV-019#S2
def test_a_commit_not_on_the_base_is_refused(tmp_path: Path) -> None:
    repo = make_repo(tmp_path)
    side_branch_line(repo, "- Foreign line here. (PR #3)\n")
    before = changelog(repo).read_bytes()
    result = run(repo)
    assert result.returncode == 1
    assert "Foreign line here" in result.stderr
    assert changelog(repo).read_bytes() == before


# @tests_req SwRS-MDOKFSTUDIO-DELIV-019#S2
def test_an_empty_section_changes_nothing(tmp_path: Path) -> None:
    repo = make_repo(tmp_path)
    before = changelog(repo).read_bytes()
    result = run(repo)
    assert result.returncode == 0
    assert "No line to update" in result.stdout
    assert changelog(repo).read_bytes() == before


# @tests_req SwRS-MDOKFSTUDIO-DELIV-019#S1
def test_the_written_file_has_lf_line_endings(tmp_path: Path) -> None:
    repo = make_repo(tmp_path)
    commit_text(repo, changelog_with("- First. (PR #1)\n- Second.\n"))
    assert run(repo).returncode == 0
    assert b"\r" not in changelog(repo).read_bytes()


# @tests_req SwRS-MDOKFSTUDIO-DELIV-019#S1
# @tests_req SwRS-MDOKFSTUDIO-DELIV-019#S2
def test_skip_missing_leaves_a_foreign_line_and_updates_the_others(tmp_path: Path) -> None:
    repo = make_repo(tmp_path)
    one = commit_text(repo, changelog_with("- Own line. (PR #1)\n"))
    git(repo, "switch", "-q", "-c", "side")
    commit_text(repo, changelog_with("- Own line. (PR #1)\n- Foreign line here. (PR #3)\n"))
    result = run(repo, "--skip-missing")
    assert result.returncode == 0, result.stderr
    assert "skipped: Foreign line here. (PR #3)" in result.stdout
    text = changelog(repo).read_text(encoding="utf-8")
    assert f"- Own line. (commit {one}, PR #1)\n" in text
    assert "- Foreign line here. (PR #3)\n" in text


# @tests_req SwRS-MDOKFSTUDIO-DELIV-019#S1
def test_the_merged_pull_request_takes_its_place_before_the_issue(tmp_path: Path, answers: Path) -> None:
    repo = make_repo(tmp_path)
    sha = commit_text(repo, changelog_with("- A tooltip. (CR-463 change-bar-tooltip, issue #413)\n- A plain line.\n"))
    answer(answers, linked(
        repo,
        pull(9, "Never merged", merged_at=None),
        pull(480, "Carried it later", merged_at="2026-01-03T00:00:00Z"),
        pull(476, "Show a tooltip on change bars", base="chantier/stack/below"),
    ))
    result = run(repo)
    assert result.returncode == 0, result.stderr
    text = changelog(repo).read_text(encoding="utf-8")
    assert f"- A tooltip. (commit {sha}, CR-463 change-bar-tooltip, PR #476, issue #413)\n" in text
    assert f"- A plain line. (commit {sha}, PR #476)\n" in text
    assert 'PR #476 "Show a tooltip on change bars": A tooltip.' in result.stdout
    assert 'PR #476 "Show a tooltip on change bars": A plain line.' in result.stdout


# @tests_req SwRS-MDOKFSTUDIO-DELIV-019#S2
def test_a_line_naming_its_pull_request_keeps_it_and_shows_its_title(tmp_path: Path, answers: Path) -> None:
    repo = make_repo(tmp_path)
    sha = commit_text(repo, changelog_with("- The catalog pin ships (PR #758).\n- A fix. (MR !476)\n"))
    answer(answers, {**linked(repo, pull(900, "Another one")), "pulls/758": pull(758, "Ship the catalog pin")})
    result = run(repo)
    assert result.returncode == 0, result.stderr
    text = changelog(repo).read_text(encoding="utf-8")
    assert f"- The catalog pin ships (commit {sha}, PR #758).\n" in text
    assert f"- A fix. (commit {sha}, MR !476)\n" in text
    assert 'PR #758 "Ship the catalog pin": The catalog pin ships' in result.stdout
    assert "#900" not in result.stdout + text


# @tests_req SwRS-MDOKFSTUDIO-DELIV-019#S2
def test_a_line_with_no_pull_request_is_listed_apart_and_can_get_it_later(tmp_path: Path, answers: Path) -> None:
    repo = make_repo(tmp_path)
    sha = commit_text(repo, changelog_with("- Nothing linked.\n- A typo here. (PR #99999)\n"))
    full = git(repo, "rev-parse", "HEAD")
    result = run(repo)
    assert result.returncode == 0, result.stderr
    assert f"- Nothing linked. (commit {sha})\n" in changelog(repo).read_text(encoding="utf-8")
    apart = result.stdout.split("Lines with no pull request number:")[1]
    assert "Nothing linked." in apart and "A typo here." not in apart
    assert 'PR #99999 "(GitHub knows no such pull request)": A typo here.' in result.stdout

    # The commit the line names is the one asked about, not the one that added the references.
    git(repo, "commit", "-q", "-am", "refs")
    answer(answers, linked(repo, pull(7, "Linked afterwards"), commit=full))
    assert run(repo).returncode == 0
    assert f"- Nothing linked. (commit {sha}, PR #7)\n" in changelog(repo).read_text(encoding="utf-8")

    git(repo, "commit", "-q", "-am", "number")
    before = changelog(repo).read_bytes()
    result = run(repo)
    assert result.returncode == 0, result.stderr
    assert changelog(repo).read_bytes() == before
    assert "No line to update" in result.stdout
    assert 'PR #7 "(GitHub knows no such pull request)": Nothing linked.' in result.stdout


# @tests_req SwRS-MDOKFSTUDIO-DELIV-019#S2
def test_a_reworded_line_shows_the_later_title_and_keeps_the_correction(tmp_path: Path, answers: Path) -> None:
    repo = make_repo(tmp_path)
    commit_text(repo, changelog_with("- The box opens.\n"))
    sha = commit_text(repo, changelog_with("- The comment box opens.\n"))
    answer(answers, {**linked(repo, pull(787, "Fix the percent line")), "pulls/781": pull(781, "Open the box faster")})
    result = run(repo)
    assert result.returncode == 0, result.stderr
    assert 'PR #787 "Fix the percent line": The comment box opens.' in result.stdout

    text = changelog(repo).read_text(encoding="utf-8").replace("PR #787", "PR #781")
    commit_text(repo, text)
    result = run(repo)
    assert result.returncode == 0, result.stderr
    assert f"- The comment box opens. (commit {sha}, PR #781)\n" in changelog(repo).read_text(encoding="utf-8")
    assert 'PR #781 "Open the box faster": The comment box opens.' in result.stdout
    assert "#787" not in result.stdout


# @tests_req SwRS-MDOKFSTUDIO-DELIV-019#S2
def test_a_line_of_a_stack_is_listed_apart(tmp_path: Path, answers: Path) -> None:
    repo = make_repo(tmp_path)
    git(repo, "switch", "-q", "-c", "side")
    commit_text(repo, changelog_with("- Stack line here.\n"))
    answer(answers, linked(repo, pull(5, "Not asked for a line with no commit on the base")))
    before = changelog(repo).read_bytes()
    result = run(repo, "--skip-missing")
    assert result.returncode == 0, result.stderr
    assert changelog(repo).read_bytes() == before
    assert "skipped: Stack line here." in result.stdout
    assert "Stack line here." in result.stdout.split("Lines with no pull request number:")[1]
    assert "PR #5" not in result.stdout


# @tests_req SwRS-MDOKFSTUDIO-DELIV-019#S2
def test_nothing_is_written_when_github_does_not_answer(tmp_path: Path, answers: Path) -> None:
    repo = make_repo(tmp_path)
    commit_text(repo, changelog_with("- First.\n"))
    answer(answers, {"failure": "error connecting to api.github.com"})
    before = changelog(repo).read_bytes()
    result = run(repo)
    assert result.returncode == 1
    assert "error connecting to api.github.com" in result.stderr
    assert changelog(repo).read_bytes() == before


# @tests_req SwRS-MDOKFSTUDIO-DELIV-019#S2
def test_nothing_is_written_without_gh(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    repo = make_repo(tmp_path)
    commit_text(repo, changelog_with("- First.\n"))
    spec = importlib.util.spec_from_file_location("changelog_refs", SCRIPT)
    assert spec and spec.loader
    script = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(script)
    which = shutil.which
    monkeypatch.setattr(script.shutil, "which", lambda name: None if name == "gh" else which(name))
    monkeypatch.setattr(sys, "argv", [str(SCRIPT), "--base", "main"])
    monkeypatch.chdir(repo)
    before = changelog(repo).read_bytes()
    assert script.main() == 1
    assert "gh is not installed" in capsys.readouterr().err
    assert changelog(repo).read_bytes() == before
