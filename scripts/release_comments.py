"""Comment "Released in <version>" on every issue a release closes.

Usage: ``uv run --no-sync python scripts/release_comments.py vX.Y.Z [--dry-run]``, with ``gh``
authenticated (``GH_TOKEN`` in the release workflow) and a full clone with its tags.

The text is the one the owner approved once, for every release, followed by a hidden marker::

    Released in <version>: <release URL>

    <!-- release-comment:<version> -->

``<version>`` is written without the ``v``. Any other text on a tracker issue still needs the owner's
approval.

The range is ``<previous stable tag>..<tag>``. The pull requests merged in it are the merged pull
requests linked to its commits (``commits/{sha}/pulls``, which also finds a rebase merge); the issues
are their ``closingIssuesReferences``. An issue of another repository, an issue that is open again and
an issue that already has a "Released in" comment for this version (the marker of an automatic one, or
the words "Released in" with this release's URL in a manual one) get no comment and are listed as
skipped. A comment of an earlier release does not count.

Only the version of ``package.json`` on ``origin/main`` posts: any other tag runs as ``--dry-run``
(no retroactive comments). A failed post is a ``::warning::`` and the other issues are still commented;
a list that cannot be read is a warning too, with nothing posted; both keep the exit code 0, so the run
stays green, and the report says what to do by hand. The Markdown report goes to
``$GITHUB_STEP_SUMMARY`` when it is set, and to standard output in every case. A tag that is not a
stable ``vX.Y.Z``, or an unknown tag, exits with 1.
"""

from __future__ import annotations

import argparse
import json
import os
import re
import subprocess
import sys
from dataclasses import dataclass, field
from typing import Any, Callable, TextIO

DEFAULT_REPO = "gsemet/markdown-okf-schema-studio"
MAIN = "origin/main"
STABLE_TAG = re.compile(r"^v(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$")
NO_ISSUE = "No issue was closed by this release."

Runner = Callable[[list[str]], str]


class Refused(Exception):
    """The tag cannot be used: the script exits with 1."""


class Unreadable(Exception):
    """The list of closed issues cannot be read: a warning, nothing posted."""


def run(command: list[str]) -> str:
    """Standard output of a command; ``CalledProcessError`` carries its standard error."""
    return subprocess.run(
        command, check=True, capture_output=True, text=True, encoding="utf-8"
    ).stdout


def error_text(error: BaseException) -> str:
    """One line for a failed command or malformed data."""
    stderr = error.stderr if isinstance(error, subprocess.CalledProcessError) else None
    text = (stderr or "").strip() or str(error) or type(error).__name__
    return " ".join(text.split())


def warning(message: str) -> str:
    """A GitHub Actions warning command (newlines escaped)."""
    return "::warning::" + message.replace("%", "%25").replace("\r", "%0D").replace("\n", "%0A")


def release_url(repo: str, tag: str) -> str:
    return f"https://github.com/{repo}/releases/tag/{tag}"


def marker(version: str) -> str:
    return f"<!-- release-comment:{version} -->"


# @implements_req SwRS-MDOKFSTUDIO-DELIV-047
def comment_text(repo: str, tag: str) -> str:
    """The fixed text the owner approved once, with the version written without the ``v``."""
    version = tag.removeprefix("v")
    return f"Released in {version}: {release_url(repo, tag)}\n\n{marker(version)}"


def parse_pages(text: str) -> list[Any]:
    """The items of ``gh api --paginate`` output: one JSON array per page, printed one after another."""
    items: list[Any] = []
    decoder = json.JSONDecoder()
    index = 0
    while index < len(text):
        while index < len(text) and text[index].isspace():
            index += 1
        if index >= len(text):
            break
        page, index = decoder.raw_decode(text, index)
        items.extend(page if isinstance(page, list) else [page])
    return items


def stable_version(tag: str) -> tuple[int, int, int]:
    match = STABLE_TAG.match(tag)
    assert match
    return int(match[1]), int(match[2]), int(match[3])


def previous_tag(tags: list[str], tag: str) -> str | None:
    """The highest stable tag below ``tag``."""
    below = [name for name in tags if STABLE_TAG.match(name) and stable_version(name) < stable_version(tag)]
    return max(below, key=stable_version, default=None)


@dataclass
class Issue:
    number: int
    url: str
    repository: str
    prs: list[int] = field(default_factory=list)
    action: str = ""  # "comment" or "skip"
    reason: str = ""


@dataclass
class Plan:
    range_text: str = ""
    commits: int = 0
    prs: list[dict[str, Any]] = field(default_factory=list)
    issues: list[Issue] = field(default_factory=list)


def current_tag(runner: Runner) -> str:
    """``v`` + the version of ``package.json`` on the head of ``origin/main``."""
    package = json.loads(runner(["git", "show", f"{MAIN}:package.json"]))
    return f"v{package['version']}"


def commit_range(runner: Runner, tag: str) -> tuple[str, list[str]]:
    """The range ``<previous>..<tag>`` and its commits, oldest first."""
    try:
        runner(["git", "rev-parse", "--verify", "--quiet", f"refs/tags/{tag}^{{commit}}"])
    except subprocess.CalledProcessError as error:
        raise Refused(f"tag {tag} is not in this clone (fetch the tags: git fetch --tags)") from error
    try:
        tags = runner(["git", "tag", "--list", "v*.*.*"]).split()
        previous = previous_tag(tags, tag)
        if previous is None:
            raise Refused(f"no stable tag below {tag} to start the range from")
        commits = runner(["git", "rev-list", "--reverse", f"{previous}..{tag}"]).split()
    except (subprocess.CalledProcessError, OSError) as error:
        raise Refused(f"cannot read the range of {tag}: {error_text(error)}") from error
    return f"{previous}..{tag}", commits


def merged_pulls(runner: Runner, repo: str, commits: list[str]) -> list[dict[str, Any]]:
    """Every merged pull request linked to a commit of the range, each once, by number."""
    found: dict[int, dict[str, Any]] = {}
    for sha in commits:
        for pull in parse_pages(runner(["gh", "api", "--paginate", f"repos/{repo}/commits/{sha}/pulls"])):
            if pull.get("merged_at"):
                found.setdefault(int(pull["number"]), pull)
    return [found[number] for number in sorted(found)]


def closing_issues(runner: Runner, repo: str, pulls: list[dict[str, Any]]) -> list[Issue]:
    """The issues the pull requests close (``closingIssuesReferences``), each once, by number."""
    issues: dict[tuple[str, int], Issue] = {}
    for pull in pulls:
        number = int(pull["number"])
        data = json.loads(runner(["gh", "pr", "view", str(number), "--repo", repo, "--json", "closingIssuesReferences"]))
        for ref in data["closingIssuesReferences"]:
            owner = ref["repository"]["owner"]["login"]
            home = f"{owner}/{ref['repository']['name']}"
            issue = issues.setdefault((home.lower(), int(ref["number"])), Issue(int(ref["number"]), ref["url"], home))
            issue.prs.append(number)
    return sorted(issues.values(), key=lambda issue: (issue.repository.lower(), issue.number))


def already_commented(comments: list[dict[str, Any]], tag: str, repo: str) -> bool:
    """A "Released in" comment for this version: the automatic one (its marker) or a manual one."""
    version = tag.removeprefix("v")
    url = re.escape(release_url(repo, tag))
    manual = re.compile(rf"released in.*{url}(?![\w-]|\.\d)", re.IGNORECASE | re.DOTALL)
    for comment in comments:
        body = str(comment.get("body") or "")
        if marker(version) in body or manual.search(body):
            return True
    return False


# @implements_req SwRS-MDOKFSTUDIO-DELIV-047
def decide(runner: Runner, repo: str, tag: str, issues: list[Issue]) -> None:
    """Set ``action`` and ``reason`` of each issue; reads the state and comments of each issue once."""
    for issue in issues:
        if issue.repository.lower() != repo.lower():
            issue.action, issue.reason = "skip", f"issue of another repository ({issue.repository})"
            continue
        state = json.loads(runner(["gh", "api", f"repos/{repo}/issues/{issue.number}"]))["state"]
        if state == "open":
            issue.action, issue.reason = "skip", "the issue is open again"
            continue
        comments = parse_pages(runner(["gh", "api", "--paginate", f"repos/{repo}/issues/{issue.number}/comments"]))
        if already_commented(comments, tag, repo):
            issue.action, issue.reason = "skip", f"already has a \"Released in\" comment for {tag.removeprefix('v')}"
        else:
            issue.action = "comment"


def read_plan(runner: Runner, repo: str, tag: str) -> Plan:
    """Everything the posts need, read before the first post; ``Unreadable`` when it cannot be read."""
    range_text, commits = commit_range(runner, tag)
    plan = Plan(range_text=range_text, commits=len(commits))
    try:
        plan.prs = merged_pulls(runner, repo, commits)
        plan.issues = closing_issues(runner, repo, plan.prs)
        decide(runner, repo, tag, plan.issues)
    except (subprocess.CalledProcessError, OSError, ValueError, KeyError, TypeError, AttributeError) as error:
        raise Unreadable(error_text(error), plan) from error
    return plan


def render(
    tag: str,
    repo: str,
    plan: Plan,
    *,
    dry_run: bool,
    hold: str | None,
    unreadable: str | None,
    posted: list[Issue],
    failed: list[tuple[Issue, str]],
) -> str:
    """The Markdown report."""
    lines = [f"## Release comments for {tag}", ""]
    if hold:
        lines += [hold, ""]
    elif dry_run:
        lines += ["Dry run: nothing was posted.", ""]
    if plan.range_text:
        lines += [f"Range: `{plan.range_text}` ({plan.commits} commits).", ""]
    if unreadable is not None:
        lines += [
            f"The list of issues closed by this release could not be read: {unreadable}. Nothing was posted.",
            "",
            "Run it by hand, first to check the list, then to post:",
            "",
            "```sh",
            f"uv run --no-sync python scripts/release_comments.py {tag} --dry-run",
            f"uv run --no-sync python scripts/release_comments.py {tag}",
            "```",
            "",
        ]
        return "\n".join(lines)
    prs = ", ".join(f"#{pull['number']}" for pull in plan.prs) or "none"
    lines += [f"Pull requests read ({len(plan.prs)}): {prs}.", ""]
    if not plan.issues:
        return "\n".join([*lines, NO_ISSUE, ""])
    commented = [issue for issue in plan.issues if issue.action == "comment"]
    skipped = [issue for issue in plan.issues if issue.action == "skip"]
    text = comment_text(repo, tag)
    if dry_run:
        lines += [f"### Issues that would be commented ({len(commented)})", ""]
        for issue in commented:
            lines += [f"- #{issue.number} {issue.url}", "", "  ```text", *(f"  {row}" for row in text.splitlines()), "  ```"]
    else:
        lines += [f"### Issues commented ({len(posted)})", ""]
        lines += [f"- #{issue.number} {issue.url}" for issue in posted]
    lines.append("")
    lines += [f"### Issues skipped ({len(skipped)})", ""]
    lines += [f"- #{issue.number} {issue.url}: {issue.reason}" for issue in skipped]
    if failed:
        lines += ["", f"### Comments that failed ({len(failed)})", ""]
        for issue, error in failed:
            lines += [
                f"- #{issue.number} {issue.url}: {error}",
                "",
                f"  Post by hand: `gh issue comment {issue.number} --repo {repo} --body-file <file>` with this text:",
                "",
                "  ```text",
                *(f"  {row}" for row in text.splitlines()),
                "  ```",
            ]
    lines.append("")
    return "\n".join(lines)


# @implements_req SwRS-MDOKFSTUDIO-DELIV-047
def post_comments(runner: Runner, repo: str, tag: str, issues: list[Issue], out: TextIO) -> tuple[list[Issue], list[tuple[Issue, str]]]:
    """Post the fixed text on each issue to comment; a failed post is a warning and the others go on."""
    posted: list[Issue] = []
    failed: list[tuple[Issue, str]] = []
    text = comment_text(repo, tag)
    for issue in issues:
        if issue.action != "comment":
            continue
        try:
            runner(["gh", "api", "--method", "POST", f"repos/{repo}/issues/{issue.number}/comments", "-f", f"body={text}"])
        except (subprocess.CalledProcessError, OSError) as error:
            reason = error_text(error)
            failed.append((issue, reason))
            print(warning(f"Could not comment on issue #{issue.number}: {reason}"), file=out)
        else:
            posted.append(issue)
    return posted, failed


def emit(report: str, out: TextIO, env: dict[str, str]) -> None:
    """The report on standard output, and in the step summary when there is one."""
    print(report, file=out)
    summary = env.get("GITHUB_STEP_SUMMARY")
    if summary:
        with open(summary, "a", encoding="utf-8") as handle:
            handle.write(report + "\n")


# @implements_req SwRS-MDOKFSTUDIO-DELIV-047
def main(
    argv: list[str] | None = None,
    runner: Runner = run,
    env: dict[str, str] | None = None,
    out: TextIO | None = None,
) -> int:
    env = dict(os.environ) if env is None else env
    out = sys.stdout if out is None else out
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("tag", help="the stable release tag, vX.Y.Z")
    parser.add_argument("--dry-run", action="store_true", help="read and report; post nothing")
    args = parser.parse_args(argv)
    tag = args.tag
    repo = env.get("GITHUB_REPOSITORY") or DEFAULT_REPO
    if not STABLE_TAG.match(tag):
        print(f"error: expected a stable vX.Y.Z release tag, got {tag!r}", file=sys.stderr)
        return 1
    # Only the version of package.json on origin/main posts; an older tag is a dry run. A version that
    # cannot be read posts nothing either.
    hold: str | None = None
    try:
        current = current_tag(runner)
        if current != tag:
            hold = f"{tag} is not the current version ({current} on {MAIN}): nothing was posted."
    except (subprocess.CalledProcessError, OSError, ValueError, KeyError, TypeError) as error:
        print(warning(f"Cannot read the version of package.json on {MAIN}: {error_text(error)}; nothing is posted"), file=out)
        hold = f"The current version of package.json on {MAIN} could not be read: nothing was posted."
    dry_run = args.dry_run or hold is not None
    try:
        plan = read_plan(runner, repo, tag)
    except Refused as error:
        print(f"error: {error}", file=sys.stderr)
        return 1
    except Unreadable as error:
        reason, partial = error.args
        print(warning(f"The issues closed by {tag} could not be read ({reason}); nothing was posted"), file=out)
        emit(render(tag, repo, partial, dry_run=dry_run, hold=hold, unreadable=reason, posted=[], failed=[]), out, env)
        return 0
    posted: list[Issue] = []
    failed: list[tuple[Issue, str]] = []
    if not dry_run:
        posted, failed = post_comments(runner, repo, tag, plan.issues, out)
    emit(render(tag, repo, plan, dry_run=dry_run, hold=hold, unreadable=None, posted=posted, failed=failed), out, env)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
