"""Fail when a requirement id added by the branch is also added by another branch.

Usage: check_requirement_ids.py [BASE]   (default origin/main)

``okfreq new`` numbers a requirement after the highest one on the branch, so two branches from the
same base create the same id and the same file. This check finds that before any rebase. It reads
local refs only (as fresh as the last ``git fetch``): no network, no forge API.

- The branch's ids: the requirement files added in ``merge-base(BASE, HEAD)..HEAD``.
- The refs compared: BASE, ``origin/main`` and every ``origin/chantier/*``, each once. A ref already
  in HEAD's history is skipped (HEAD's own branch, the branches below it in a stack, and on a pull
  request the branch under the forge's test merge).
- A ref's ids: the requirement files added by ``git rev-list --right-only --cherry-pick --no-merges
  HEAD...REF``, so the commits it shares with HEAD, or copies of them, are not counted.
"""

from __future__ import annotations

import re
import subprocess
import sys

NAME = "check-requirement-ids"
PATHS = ["requirements/tiers/strs", "requirements/tiers/swrs"]
ID_FILE = re.compile(r"/([A-Za-z0-9]+-[A-Za-z0-9]+-[A-Za-z0-9]+-\d+)\.md$")
FETCH_HINT = (
    "fetch the base and the full history: locally 'git fetch origin'; in CI, a full-history checkout "
    "('fetch-depth: 0' in GitHub's actions/checkout, 'GIT_DEPTH: 0' on GitLab)"
)


def _git(*arguments: str, check: bool = True) -> subprocess.CompletedProcess[str]:
    result = subprocess.run(["git", *arguments], capture_output=True, text=True, encoding="utf-8")
    if check and result.returncode != 0:
        print(f"{NAME}: git {' '.join(arguments)} failed: {result.stderr.strip()}", file=sys.stderr)
        print(f"{NAME}: FAILED", file=sys.stderr)
        sys.exit(1)
    return result


def _ids(names: list[str]) -> set[str]:
    found = set()
    for name in names:
        match = ID_FILE.search("/" + name.strip())
        if match:
            found.add(match.group(1))
    return found


def _fail(message: str) -> int:
    print(f"{NAME}: {message}", file=sys.stderr)
    print(f"{NAME}: FAILED", file=sys.stderr)
    return 1


def _ref_ids(ref: str) -> dict[str, str]:
    """The ids added by the commits of REF that HEAD lacks, each with the first commit that adds it."""
    commits = _git("rev-list", "--right-only", "--cherry-pick", "--no-merges", f"HEAD...{ref}").stdout.split()
    if not commits:
        return {}
    result = subprocess.run(
        ["git", "diff-tree", "--stdin", "-r", "--name-only", "--diff-filter=A", "--format=%H", "--", *PATHS],
        input="\n".join(commits) + "\n",
        capture_output=True,
        text=True,
        encoding="utf-8",
    )
    if result.returncode != 0:
        sys.exit(_fail(f"git diff-tree failed: {result.stderr.strip()}"))
    added: dict[str, str] = {}
    commit = ""
    for line in result.stdout.splitlines():
        if re.fullmatch(r"[0-9a-f]{40}", line):
            commit = line
            continue
        for found in _ids([line]):
            added.setdefault(found, commit)
    return added


def main(argv: list[str]) -> int:
    base = argv[0] if argv else "origin/main"
    if _git("rev-parse", "--verify", "--quiet", f"{base}^{{commit}}", check=False).returncode != 0:
        return _fail(f"the base '{base}' does not resolve; {FETCH_HINT}")
    merge_base = _git("merge-base", base, "HEAD", check=False)
    if merge_base.returncode != 0:
        return _fail(f"no common commit between '{base}' and the branch; {FETCH_HINT}")
    own = _ids(
        _git(
            "diff", "--name-only", "--diff-filter=A", merge_base.stdout.strip(), "HEAD", "--", *PATHS
        ).stdout.splitlines()
    )

    candidates = [base, "origin/main"]
    listing = _git("for-each-ref", "--format=%(refname:short)", "refs/remotes/origin/chantier/").stdout
    candidates += [name for name in listing.splitlines() if name]
    refs: list[str] = []
    for ref in candidates:
        if ref in refs:
            continue
        if _git("rev-parse", "--verify", "--quiet", f"{ref}^{{commit}}", check=False).returncode != 0:
            continue
        if _git("merge-base", "--is-ancestor", ref, "HEAD", check=False).returncode == 0:
            continue
        refs.append(ref)

    collisions = []
    for ref in refs:
        theirs = _ref_ids(ref)
        for found in sorted(own & set(theirs)):
            short = _git("rev-parse", "--short", theirs[found]).stdout.strip()
            collisions.append(
                f"{NAME}: {found} is also added by {ref} ({short}); "
                "renumber one side with okfreq new and follow its markers"
            )
    if collisions:
        print("\n".join(collisions), file=sys.stderr)
        print(f"{NAME}: FAILED", file=sys.stderr)
        return 1
    print(f"{NAME}: passed ({len(own)} ids added, {len(refs)} refs compared)")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
