"""The requirement id collision check of ``ci-static``: ``scripts/check_requirement_ids.py`` on scratch repositories."""

from __future__ import annotations

import subprocess
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[2]
SCRIPT = ROOT / "scripts" / "check_requirement_ids.py"
IDENTITY = ["-c", "user.name=Test", "-c", "user.email=test@example.com", "-c", "commit.gpgsign=false"]
DIAG_900 = "SwRS-MDOKFSTUDIO-DIAG-900"
DIAG_901 = "SwRS-MDOKFSTUDIO-DIAG-901"


def _git(repository: Path, *arguments: str) -> str:
    result = subprocess.run(
        ["git", *IDENTITY, "-C", str(repository), *arguments], capture_output=True, text=True
    )
    assert result.returncode == 0, result.stderr
    return result.stdout.strip()


def _add(clone: Path, branch: str, requirement: str, base: str = "main") -> None:
    """Create BRANCH from BASE with one commit that adds the requirement file, and push it."""
    _git(clone, "checkout", "--quiet", "-B", branch, base)
    path = clone / "requirements" / "tiers" / "swrs" / "diagrams" / f"{requirement}.md"
    path.parent.mkdir(parents=True, exist_ok=True)
    # Each branch words its requirement differently, as two real branches do (equal patches count as copies).
    path.write_text(f"# {requirement}\n\nWritten on {branch}.\n", encoding="utf-8")
    _git(clone, "add", "-A")
    _git(clone, "commit", "--quiet", "-m", f"add {requirement}")
    _git(clone, "push", "--quiet", "origin", branch)


def _check(clone: Path, *base: str) -> "subprocess.CompletedProcess[str]":
    return subprocess.run(
        [sys.executable, str(SCRIPT), *base], capture_output=True, text=True, cwd=clone
    )


@pytest.fixture
def clone(tmp_path: Path) -> Path:
    """A clone of a bare origin whose ``main`` has one commit; every branch is pushed to origin."""
    origin = tmp_path / "origin.git"
    subprocess.run(["git", "init", "--quiet", "--bare", "--initial-branch=main", str(origin)], check=True)
    work = tmp_path / "work"
    subprocess.run(["git", "clone", "--quiet", str(origin), str(work)], check=True, capture_output=True)
    _git(work, "checkout", "--quiet", "-B", "main")
    _git(work, "commit", "--quiet", "--allow-empty", "-m", "base")
    _git(work, "push", "--quiet", "origin", "main")
    return work


def test_two_branches_that_create_the_same_id_collide(clone: Path) -> None:
    _add(clone, "chantier/b/y", DIAG_900)
    _add(clone, "chantier/b/x", DIAG_900)
    result = _check(clone)
    assert result.returncode == 1
    assert f"check-requirement-ids: {DIAG_900} is also added by origin/chantier/b/y (" in result.stderr
    assert "renumber one side with okfreq new and follow its markers" in result.stderr
    assert "origin/chantier/b/x" not in result.stderr  # HEAD's own ref is skipped
    assert result.stderr.strip().endswith("check-requirement-ids: FAILED")


def test_different_ids_pass(clone: Path) -> None:
    _add(clone, "chantier/b/y", DIAG_901)
    _add(clone, "chantier/b/x", DIAG_900)
    result = _check(clone)
    assert result.returncode == 0, result.stderr
    assert result.stdout.strip() == "check-requirement-ids: passed (1 ids added, 1 refs compared)"


def test_a_base_that_already_holds_the_id_is_named(clone: Path) -> None:
    _add(clone, "chantier/b/x", DIAG_900)
    _add(clone, "merged", DIAG_900)
    _git(clone, "push", "--quiet", "origin", "merged:main")
    _git(clone, "checkout", "--quiet", "chantier/b/x")
    result = _check(clone)
    assert result.returncode == 1
    assert f"{DIAG_900} is also added by origin/main (" in result.stderr


def test_a_stacked_branch_and_a_copy_of_the_commit_are_not_collisions(clone: Path) -> None:
    _add(clone, "chantier/b/x", DIAG_900)
    _add(clone, "chantier/b/above", DIAG_901, base="chantier/b/x")  # stacked on this branch
    _git(clone, "checkout", "--quiet", "-B", "chantier/b/copy", "main")
    _git(clone, "commit", "--quiet", "--allow-empty", "-m", "an unrelated commit")
    _git(clone, "cherry-pick", "chantier/b/x")  # a copy of this branch's commit on another ref
    _git(clone, "push", "--quiet", "origin", "chantier/b/copy")
    _git(clone, "checkout", "--quiet", "chantier/b/x")
    result = _check(clone)
    assert result.returncode == 0, result.stderr
    assert result.stdout.strip() == "check-requirement-ids: passed (1 ids added, 2 refs compared)"


def test_refs_in_the_history_of_head_are_skipped(clone: Path) -> None:
    _add(clone, "chantier/b/below", DIAG_901)
    _add(clone, "chantier/b/x", DIAG_900, base="chantier/b/below")  # stacked on a branch
    result = _check(clone)
    assert result.returncode == 0, result.stderr
    assert result.stdout.strip() == "check-requirement-ids: passed (2 ids added, 0 refs compared)"


def _test_merge(clone: Path, branch: str) -> None:
    """HEAD as the forge's test merge: first parent the base, second parent the branch."""
    _git(clone, "checkout", "--quiet", "--detach", "origin/main")
    _git(clone, "merge", "--quiet", "--no-ff", "-m", "Merge test", branch)


def test_a_forge_test_merge_gives_the_same_results(clone: Path) -> None:
    _add(clone, "chantier/b/y", DIAG_900)
    _add(clone, "chantier/b/x", DIAG_900)
    _test_merge(clone, "chantier/b/x")
    collision = _check(clone)
    assert collision.returncode == 1
    assert f"{DIAG_900} is also added by origin/chantier/b/y (" in collision.stderr
    assert "origin/chantier/b/x" not in collision.stderr



def test_a_forge_test_merge_without_a_collision_passes(clone: Path) -> None:
    _add(clone, "chantier/b/y", DIAG_901)
    _add(clone, "chantier/b/x", DIAG_900)
    _test_merge(clone, "chantier/b/x")
    result = _check(clone)
    assert result.returncode == 0, result.stderr
    assert result.stdout.strip() == "check-requirement-ids: passed (1 ids added, 1 refs compared)"


def test_an_unresolved_base_fails_with_the_fetch_hint(clone: Path) -> None:
    _add(clone, "chantier/b/x", DIAG_900)
    result = _check(clone, "origin/nowhere")
    assert result.returncode == 1
    assert "check-requirement-ids: the base 'origin/nowhere' does not resolve; fetch the base" in result.stderr
    assert "git fetch origin" in result.stderr
    assert "fetch-depth: 0" in result.stderr
    assert result.stderr.strip().endswith("check-requirement-ids: FAILED")


def test_a_ref_outside_origin_chantier_is_not_compared(clone: Path) -> None:
    _add(clone, "feature", DIAG_900)
    _add(clone, "chantier/b/x", DIAG_900)
    result = _check(clone)
    assert result.returncode == 0, result.stderr
    assert result.stdout.strip() == "check-requirement-ids: passed (1 ids added, 0 refs compared)"
