"""Unit tests for the "Released in" comments of the release workflow.

``gh`` and ``git`` are replaced by recorded answers: no network, and nothing is posted to a real issue.
"""

from __future__ import annotations

import importlib.util
import io
import json
import subprocess
import sys
from pathlib import Path
from typing import Any

import pytest

ROOT = Path(__file__).resolve().parents[2]
spec = importlib.util.spec_from_file_location("release_comments", ROOT / "scripts/release_comments.py")
assert spec and spec.loader
rc = importlib.util.module_from_spec(spec)
sys.modules["release_comments"] = rc
spec.loader.exec_module(rc)

REPO = "gsemet/markdown-okf-schema-studio"
URL = f"https://github.com/{REPO}/releases/tag/v1.19.0"
TEXT = f"Released in 1.19.0: {URL}\n\n<!-- release-comment:1.19.0 -->"
TAGS = ["v1.9.0", "v1.10.0", "v1.18.0", "v1.19.0", "v2.0.0", "v1.19.0-rc.1", "other"]


def ref(number: int, repo: str = REPO) -> dict[str, Any]:
    owner, name = repo.split("/")
    return {"number": number, "url": f"https://github.com/{repo}/issues/{number}", "repository": {"name": name, "owner": {"login": owner}}}


class World:
    """Recorded answers of git and gh, and every call made to them."""

    def __init__(self, **over: Any) -> None:
        self.current = "1.19.0"
        self.tags = TAGS
        self.commits = ["c1", "c2"]
        # commit -> pull requests linked to it
        self.pulls: dict[str, list[dict[str, Any]]] = {
            "c1": [{"number": 10, "merged_at": "2026-12-01T00:00:00Z"}],
            "c2": [{"number": 11, "merged_at": "2026-12-02T00:00:00Z"}],
        }
        self.closing: dict[int, list[dict[str, Any]]] = {10: [ref(413)], 11: [ref(636)]}
        self.states: dict[int, str] = {}
        self.comments: dict[int, list[str]] = {}
        self.fail: dict[str, str] = {}  # a text of the command -> its standard error
        self.garbage: dict[str, str] = {}  # a text of the command -> a malformed answer
        self.calls: list[list[str]] = []
        for key, value in over.items():
            setattr(self, key, value)

    @property
    def writes(self) -> list[list[str]]:
        return [call for call in self.calls if "--method" in call or "-f" in call or "-X" in call]

    def posted(self, number: int) -> list[str]:
        return [call[-1].removeprefix("body=") for call in self.writes if call[-3].endswith(f"/issues/{number}/comments")]

    def __call__(self, command: list[str]) -> str:
        self.calls.append(command)
        line = " ".join(command)
        for part, error in self.fail.items():
            if part in line:
                raise subprocess.CalledProcessError(1, command, stderr=error)
        for part, answer in self.garbage.items():
            if part in line:
                return answer
        if command[:2] == ["git", "show"]:
            return json.dumps({"name": "markdown-okf-schema-studio", "version": self.current})
        if command[:2] == ["git", "rev-parse"]:
            if command[-1].removeprefix("refs/tags/").removesuffix("^{commit}") not in self.tags:
                raise subprocess.CalledProcessError(1, command)
            return "abc\n"
        if command[:2] == ["git", "tag"]:
            return "\n".join(self.tags) + "\n"
        if command[:2] == ["git", "rev-list"]:
            return "\n".join(self.commits) + "\n"
        assert command[0] == "gh", command
        if command[1] == "pr":
            return json.dumps({"closingIssuesReferences": self.closing[int(command[3])]})
        if "--method" in command:
            number = int(command[-3].split("/")[-2])
            self.comments.setdefault(number, []).append(command[-1].removeprefix("body="))
            return "{}"
        path = command[-1]
        if path.endswith("/pulls"):
            sha = path.split("/")[-2]
            # --paginate prints one JSON array per page
            return "".join(json.dumps([pull]) + "\n" for pull in self.pulls.get(sha, []))
        if path.endswith("/comments"):
            number = int(path.split("/")[-2])
            return json.dumps([{"body": body} for body in self.comments.get(number, [])])
        return json.dumps({"state": self.states.get(int(path.split("/")[-1]), "closed")})


def go(world: World, *args: str, tag: str = "v1.19.0", env: dict[str, str] | None = None) -> tuple[int, str]:
    out = io.StringIO()
    code = rc.main([tag, *args], runner=world, env=env or {}, out=out)
    return code, out.getvalue()


# @tests_req SwRS-MDOKFSTUDIO-DELIV-047#S1
def test_the_range_starts_at_the_previous_stable_tag() -> None:
    world = World()
    go(world)
    assert ["git", "rev-list", "--reverse", "v1.18.0..v1.19.0"] in world.calls
    assert rc.previous_tag(TAGS, "v1.19.0") == "v1.18.0"
    assert rc.previous_tag(TAGS, "v1.10.0") == "v1.9.0"
    assert rc.previous_tag(TAGS, "v1.9.0") is None


# @tests_req SwRS-MDOKFSTUDIO-DELIV-047#S6
@pytest.mark.parametrize("tag", ["1.19.0", "v1.19", "v1.19.0-rc.1", "v01.19.0", "main", "v1.19.0 "])
def test_a_tag_that_is_not_a_stable_version_is_refused(tag: str, capsys: pytest.CaptureFixture[str]) -> None:
    world = World()
    code, out = go(world, tag=tag)
    assert code == 1
    assert world.calls == []
    assert "stable vX.Y.Z" in capsys.readouterr().err
    assert out == ""


# @tests_req SwRS-MDOKFSTUDIO-DELIV-047#S6
def test_an_unknown_tag_is_refused(capsys: pytest.CaptureFixture[str]) -> None:
    world = World(tags=["v1.18.0"])
    code, _ = go(world)
    assert code == 1
    assert "not in this clone" in capsys.readouterr().err
    assert world.writes == []


# @tests_req SwRS-MDOKFSTUDIO-DELIV-047#S6
def test_a_tag_that_is_not_the_current_version_posts_nothing() -> None:
    world = World(current="1.19.0", closing={10: [ref(413)], 11: []}, tags=TAGS)
    code, out = go(world, tag="v1.10.0")
    assert code == 0
    assert world.writes == []
    assert "v1.10.0 is not the current version (v1.19.0 on origin/main): nothing was posted." in out
    assert "#413" in out
    assert "Issues that would be commented (1)" in out


# @tests_req SwRS-MDOKFSTUDIO-DELIV-047#S6
def test_a_current_version_that_cannot_be_read_posts_nothing() -> None:
    world = World(fail={"git show": "fatal: invalid object name 'origin/main'"})
    code, out = go(world)
    assert code == 0
    assert world.writes == []
    assert "::warning::Cannot read the version of package.json on origin/main" in out
    assert "could not be read: nothing was posted." in out


# @tests_req SwRS-MDOKFSTUDIO-DELIV-047#S1
def test_each_pull_request_and_each_issue_is_read_once() -> None:
    world = World(
        commits=["c1", "c2", "c3"],
        pulls={
            "c1": [{"number": 10, "merged_at": "x"}, {"number": 12, "merged_at": None}],
            "c2": [{"number": 10, "merged_at": "x"}],
            "c3": [{"number": 11, "merged_at": "x"}],
        },
        closing={10: [ref(413)], 11: [ref(413)]},
    )
    _, out = go(world)
    views = [call for call in world.calls if call[:3] == ["gh", "pr", "view"]]
    assert sorted(call[3] for call in views) == ["10", "11"]  # the open PR 12 is left out
    assert sum(call[-1] == f"repos/{REPO}/issues/413" for call in world.calls) == 1
    assert len(world.posted(413)) == 1
    assert "Pull requests read (2): #10, #11." in out


# @tests_req SwRS-MDOKFSTUDIO-DELIV-047#S1
def test_the_text_and_marker_write_the_version_without_the_v() -> None:
    world = World()
    code, out = go(world)
    assert code == 0
    assert world.posted(413) == [TEXT]
    assert world.posted(636) == [TEXT]
    assert rc.comment_text(REPO, "v1.19.0") == TEXT
    assert TEXT.splitlines() == [f"Released in 1.19.0: {URL}", "", "<!-- release-comment:1.19.0 -->"]
    assert "### Issues commented (2)" in out
    assert f"- #413 https://github.com/{REPO}/issues/413" in out
    assert [call[:4] for call in world.writes] == [["gh", "api", "--method", "POST"]] * 2


# @tests_req SwRS-MDOKFSTUDIO-DELIV-047#S2
@pytest.mark.parametrize(
    ("world", "reason"),
    [
        (World(closing={10: [ref(413, "other/repo")], 11: []}), "issue of another repository (other/repo)"),
        (World(closing={10: [ref(413)], 11: []}, states={413: "open"}), "the issue is open again"),
        (
            World(closing={10: [ref(413)], 11: []}, comments={413: [f"Thanks.\n\n{TEXT}"]}),
            'already has a "Released in" comment for 1.19.0',
        ),
        (
            World(closing={10: [ref(413)], 11: []}, comments={413: [f"Released in 1.19.0 ({URL}), thanks!"]}),
            'already has a "Released in" comment for 1.19.0',
        ),
    ],
    ids=["other-repository", "open-again", "automatic-comment", "manual-comment"],
)
def test_an_issue_that_needs_no_comment_is_skipped_with_its_reason(world: World, reason: str) -> None:
    code, out = go(world)
    assert code == 0
    assert world.writes == []
    assert "### Issues skipped (1)" in out
    assert f"/issues/413: {reason}" in out
    assert "### Issues commented (0)" in out


# @tests_req SwRS-MDOKFSTUDIO-DELIV-047#S2
def test_an_issue_of_another_repository_is_not_even_read() -> None:
    world = World(closing={10: [ref(7, "other/repo")], 11: []})
    go(world)
    assert not any("issues/7" in " ".join(call) for call in world.calls)


# @tests_req SwRS-MDOKFSTUDIO-DELIV-047#S2
@pytest.mark.parametrize(
    "earlier",
    [
        f"Released in 1.18.0: https://github.com/{REPO}/releases/tag/v1.18.0\n\n<!-- release-comment:1.18.0 -->",
        f"Released in 1.19.0: https://github.com/{REPO}/releases/tag/v1.19.01",
        "Released in 1.19.0 as announced",
    ],
    ids=["earlier-release", "longer-tag-url", "no-url"],
)
def test_a_comment_that_is_not_for_this_version_does_not_cause_a_skip(earlier: str) -> None:
    world = World(closing={10: [ref(413)], 11: []}, comments={413: [earlier]})
    go(world)
    assert world.posted(413) == [TEXT]


# @tests_req SwRS-MDOKFSTUDIO-DELIV-047#S2
def test_a_second_run_posts_nothing() -> None:
    world = World()
    go(world)
    assert len(world.writes) == 2
    world.calls.clear()
    _, out = go(world)
    assert world.writes == []
    assert "### Issues commented (0)" in out
    assert "### Issues skipped (2)" in out


# @tests_req SwRS-MDOKFSTUDIO-DELIV-047#S3
def test_a_failed_post_is_a_warning_and_the_other_issues_are_commented() -> None:
    world = World(fail={"POST repos/" + REPO + "/issues/413/comments": "HTTP 403: Resource not accessible by integration"})
    code, out = go(world)
    assert code == 0
    assert "::warning::Could not comment on issue #413: HTTP 403: Resource not accessible by integration" in out
    assert world.posted(636) == [TEXT]
    assert "### Issues commented (1)" in out
    assert "### Comments that failed (1)" in out
    failed = out.split("### Comments that failed (1)")[1]
    assert "#413" in failed and "HTTP 403" in failed
    assert all(f"  {row}" in failed for row in TEXT.splitlines() if row)


# @tests_req SwRS-MDOKFSTUDIO-DELIV-047#S4
@pytest.mark.parametrize(
    ("fail", "garbage"),
    [
        ({"commits/c2/pulls": "HTTP 502"}, {}),
        ({}, {"commits/c1/pulls": "not json"}),
        ({"gh pr view 11": "GraphQL: Could not resolve"}, {}),
        ({}, {"gh pr view 10": '{"closingIssuesReferences": 3}'}),
        ({}, {"gh pr view 10": "{}"}),
        ({"repos/" + REPO + "/issues/636/comments": "HTTP 500"}, {}),
        ({}, {"repos/" + REPO + "/issues/636": "<html>"}),
    ],
    ids=["pulls-error", "pulls-malformed", "pr-view-error", "refs-malformed", "refs-missing", "comments-error", "state-malformed"],
)
def test_a_list_that_cannot_be_read_posts_nothing_and_stays_green(fail: dict[str, str], garbage: dict[str, str]) -> None:
    world = World(fail=fail, garbage=garbage)
    code, out = go(world)
    assert code == 0
    assert world.writes == []
    assert "::warning::The issues closed by v1.19.0 could not be read" in out
    assert "The list of issues closed by this release could not be read" in out
    assert "uv run --no-sync python scripts/release_comments.py v1.19.0 --dry-run" in out
    assert "Range: `v1.18.0..v1.19.0`" in out


# @tests_req SwRS-MDOKFSTUDIO-DELIV-047#S5
def test_a_release_that_closes_no_issue_says_so() -> None:
    world = World(closing={10: [], 11: []})
    code, out = go(world)
    assert code == 0
    assert world.writes == []
    assert "No issue was closed by this release." in out
    assert "Pull requests read (2): #10, #11." in out
    assert "Range: `v1.18.0..v1.19.0`" in out


# @tests_req SwRS-MDOKFSTUDIO-DELIV-047#S5
def test_a_release_with_no_pull_request_says_so() -> None:
    world = World(commits=[], pulls={}, closing={})
    _, out = go(world)
    assert "Pull requests read (0): none." in out
    assert "No issue was closed by this release." in out


# @tests_req SwRS-MDOKFSTUDIO-DELIV-047#S6
def test_a_dry_run_sends_no_write_request_and_shows_the_text() -> None:
    world = World()
    code, out = go(world, "--dry-run")
    assert code == 0
    assert world.writes == []
    assert not any(call[:2] == ["gh", "api"] and "POST" in call for call in world.calls)
    assert "Dry run: nothing was posted." in out
    assert "Issues that would be commented (2)" in out
    assert f"  Released in 1.19.0: {URL}" in out
    assert "  <!-- release-comment:1.19.0 -->" in out


# @tests_req SwRS-MDOKFSTUDIO-DELIV-047#S1
def test_the_report_goes_to_the_step_summary_and_to_standard_output(tmp_path: Path) -> None:
    summary = tmp_path / "summary.md"
    summary.write_text("earlier step\n", encoding="utf-8")
    world = World()
    _, out = go(world, env={"GITHUB_STEP_SUMMARY": str(summary)})
    written = summary.read_text(encoding="utf-8")
    assert written.startswith("earlier step\n## Release comments for v1.19.0")
    assert written.removeprefix("earlier step\n") == out
    assert "### Issues commented (2)" in out


# @tests_req SwRS-MDOKFSTUDIO-DELIV-047#S1
def test_the_repository_of_the_run_gives_the_release_url() -> None:
    world = World(closing={10: [ref(5, "someone/fork")], 11: []})
    go(world, env={"GITHUB_REPOSITORY": "someone/fork"})
    assert world.posted(5) == ["Released in 1.19.0: https://github.com/someone/fork/releases/tag/v1.19.0\n\n<!-- release-comment:1.19.0 -->"]
