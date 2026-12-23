"""Add the commit and the pull request of each line of `## Unreleased` in CHANGELOG.md, at release time.

The commit that added a line is found with `git blame`, and must be on the base. Its pull request is the
merged one GitHub links to that commit, read with `gh`, which must be signed in. The script prints the
title of each line's pull request, to compare with the line: GitHub links no pull request to some
commits, and `git blame` gives the later one for a line it reworded.
"""

from __future__ import annotations

import argparse
import json
import re
import shutil
import subprocess
import sys
from pathlib import Path
from typing import Any

CHANGELOG = Path("CHANGELOG.md")
# An item of a reference group: the commit, a change request, a pull request, a merge request or an issue.
ITEM = re.compile(r"(commit |CR-|PR #|MR !|issue )")
# The group that ends a line; a full stop may follow it.
GROUP = re.compile(r"\(([^()]*)\)(?=\.?$)")
PULL = re.compile(r"PR #(\d+)")


class RefsError(Exception):
    """A line cannot get its references: nothing is written."""


class NotFoundError(RefsError):
    """GitHub answered that it knows no such object."""


def git(*arguments: str) -> str:
    """Run Git in the current checkout."""
    return subprocess.check_output(["git", *arguments], text=True).strip()


def on_base(commit: str, base: str) -> bool:
    """Whether the commit is an ancestor of the base."""
    result = subprocess.run(
        ["git", "merge-base", "--is-ancestor", commit, base],
        capture_output=True,
        text=True,
    )
    if result.returncode > 1:
        raise RefsError(result.stderr.strip() or f"Cannot compare with {base}")
    return result.returncode == 0


def bullets(lines: list[str]) -> list[tuple[int, int]]:
    """The (first, last) line indexes of each bullet of `## Unreleased`."""
    start = next(
        (index for index, line in enumerate(lines) if line.strip() == "## Unreleased"),
        None,
    )
    if start is None:
        return []
    found: list[tuple[int, int]] = []
    for index in range(start + 1, len(lines)):
        line = lines[index]
        if line.startswith("## "):
            break
        if line.startswith("- "):
            found.append((index, index))
        elif found and line.startswith((" ", "\t")) and line.strip():
            found[-1] = (found[-1][0], index)
    return found


def reference_group(line: str) -> re.Match[str] | None:
    """The final reference group of a line, when every item is a reference."""
    match = GROUP.search(line)
    if match and all(ITEM.match(item) for item in match.group(1).split(", ")):
        return match
    return None


def with_refs(line: str, short: str | None, number: int | None) -> str:
    """The last line of a bullet with the commit and pull request items added."""
    if short is None and number is None:
        return line
    match = reference_group(line)
    items = match.group(1).split(", ") if match else []
    if short is not None:
        items.insert(0, f"commit {short}")
    if number is not None:
        at = next((index for index, item in enumerate(items) if item.startswith("issue ")), len(items))
        items.insert(at, f"PR #{number}")
    if match:
        return f"{line[: match.start(1)]}{', '.join(items)}{line[match.end(1):]}"
    return f"{line} ({', '.join(items)})"


def first_words(line: str) -> str:
    """The first words of a bullet, to name it in messages."""
    return " ".join(line[2:].split()[:6])


def blame_commit(number: int) -> str:
    """The commit that added line `number` (1-based) of CHANGELOG.md at HEAD."""
    output = git("blame", "--porcelain", "-L", f"{number},{number}", "HEAD", "--", str(CHANGELOG))
    return output.split(maxsplit=1)[0]


def known_commit(short: str, base: str) -> str | None:
    """The full SHA-1 of a commit a line already names, when it is on the base."""
    result = subprocess.run(
        ["git", "rev-parse", "--verify", "--quiet", f"{short}^{{commit}}"],
        capture_output=True,
        text=True,
    )
    sha = result.stdout.strip()
    return sha if result.returncode == 0 and on_base(sha, base) else None


def github(path: str) -> Any:
    """The answer of the GitHub API of this repository for `path`."""
    gh = shutil.which("gh")
    if gh is None:
        raise RefsError("gh is not installed: it gives the pull request of each line")
    result = subprocess.run(
        [gh, "api", f"repos/{{owner}}/{{repo}}/{path}"],
        capture_output=True,
        encoding="utf-8",
        errors="replace",
    )
    if result.returncode != 0:
        reason = result.stderr.strip() or f"gh exited with {result.returncode}"
        kind = NotFoundError if "(HTTP 404)" in reason else RefsError
        raise kind(f"GitHub did not give {path}: {reason}")
    try:
        return json.loads(result.stdout)
    except ValueError as error:
        raise RefsError(f"GitHub gave no JSON for {path}") from error


def pull_title(number: int) -> str:
    """The title of a pull request a line names."""
    try:
        return github(f"pulls/{number}")["title"]
    except NotFoundError:
        return "(GitHub knows no such pull request)"


def linked_pull(sha: str) -> tuple[int, str] | None:
    """The number and title of the merged pull request GitHub links to a commit, whatever its base."""
    try:
        pulls = github(f"commits/{sha}/pulls")
    except NotFoundError as error:
        raise RefsError(str(error)) from error
    merged = sorted((pull for pull in pulls if pull["merged_at"]), key=lambda pull: pull["merged_at"])
    return (merged[0]["number"], merged[0]["title"]) if merged else None


def add_refs(lines: list[str], base: str, skip_missing: bool) -> tuple[list[str], list[str]]:
    """The lines with their commit and pull request items, and the report to print."""
    result = list(lines)
    changes: list[str] = []
    skipped: list[str] = []
    named: list[str] = []
    without: list[str] = []
    for first, last in bullets(lines):
        words = first_words(lines[first])
        group = reference_group(lines[last])
        items = group.group(1).split(", ") if group else []
        short = None
        if items and items[0].startswith("commit "):
            sha = known_commit(items[0].removeprefix("commit "), base)
        else:
            sha = blame_commit(first + 1)
            if on_base(sha, base):
                short = git("rev-parse", "--short", sha)
            elif skip_missing:
                skipped.append(f"skipped: {words}")
                sha = None
            else:
                raise RefsError(f"The commit {sha[:7]} of the line '{words}' is not on {base}")
        numbers = [int(number) for item in items for number in PULL.findall(item)]
        found = None
        if numbers:
            named.extend(f'  PR #{number} "{pull_title(number)}": {words}' for number in numbers)
        elif not any(item.startswith("MR !") for item in items):
            pull = linked_pull(sha) if sha else None
            if pull:
                found, title = pull
                named.append(f'  PR #{found} "{title}": {words}')
            else:
                without.append(f"  {words}")
        result[last] = with_refs(lines[last], short, found)
        added = [f"commit {short}"] if short else []
        added += [f"PR #{found}"] if found is not None else []
        if added:
            changes.append(f"{', '.join(added)}: {words}")
    report = changes + skipped
    if named:
        report += ["Pull request of each line, to compare with the line:", *named]
    if without:
        report += ["Lines with no pull request number:", *without]
    report.append(f"{len(changes)} line(s) updated" if changes else "No line to update")
    return result, report


# @implements_req SwRS-MDOKFSTUDIO-DELIV-019
def main() -> int:
    """Add the commit and pull request items to every line of `## Unreleased`."""
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base", default="origin/main", help="the branch the commits must be on")
    parser.add_argument(
        "--skip-missing",
        action="store_true",
        help="leave a line whose commit is not on the base without it, instead of stopping",
    )
    arguments = parser.parse_args()
    # A title may hold a character the console cannot show.
    sys.stdout.reconfigure(errors="replace")
    try:
        if git("status", "--porcelain", "--", str(CHANGELOG)):
            raise RefsError(f"{CHANGELOG} has uncommitted changes: commit or discard them first")
        text = CHANGELOG.read_bytes().decode("utf-8").replace("\r\n", "\n")
        lines = text.split("\n")
        updated, report = add_refs(lines, arguments.base, arguments.skip_missing)
    except (RefsError, subprocess.CalledProcessError) as error:
        print(getattr(error, "stderr", None) or str(error), file=sys.stderr)
        return 1
    if updated != lines:
        CHANGELOG.write_bytes("\n".join(updated).encode("utf-8"))
    for line in report:
        print(line)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
