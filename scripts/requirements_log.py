"""Normalise the requirements log: one section per date, newest first, one blank line before headings.

Usage: requirements_log.py [--check] <log file>

Parallel changes each add entries to ``requirements/tiers/log.md``, and the ``merge=union`` attribute
of ``.gitattributes`` lets a rebase combine them without a conflict (its limits are named there).
This script then puts the log back in the shape okfreq requires
(``requirements/guidelines/project.guidelines.md``, "Log headings"):

- repeated ``## YYYY-MM-DD`` sections are merged under the first heading of that date, their ``###``
  entries kept in file order;
- the date sections are ordered newest first (the text before the first date heading stays first);
- exactly one blank line precedes each ``##`` and ``###`` heading;
- the file ends with exactly one newline.

No other text changes. Line endings are not a finding: a rewritten file keeps its own, LF or CRLF
(the more frequent one if it holds both). Without ``--check`` the file is edited in place; with ``--check`` nothing is
written and the exit code is 1 when the file would change.
"""

from __future__ import annotations

import re
import sys
from pathlib import Path

NAME = "requirements-log"
DATE_HEADING = re.compile(r"^## (\d{4}-\d{2}-\d{2})$")
HEADING = re.compile(r"^#{2,3} ")
FENCE = re.compile(r"^(```|~~~)")


def _is_blank(line: str) -> bool:
    return not line.strip()


def _scan(lines: list[str]) -> tuple[list[tuple[int, str]], list[int]]:
    """The date headings as (line index, date) and the indexes of every ``##``/``###`` heading."""
    dates: list[tuple[int, str]] = []
    headings: list[int] = []
    in_fence = False
    for index, line in enumerate(lines):
        text = line.rstrip("\r")
        if FENCE.match(text):
            in_fence = not in_fence
        if in_fence:
            continue
        if HEADING.match(text):
            headings.append(index)
        match = DATE_HEADING.match(text)
        if match:
            dates.append((index, match.group(1)))
    return dates, headings


def _blank_before(lines: list[str], index: int) -> int:
    count = 0
    while index - count - 1 >= 0 and _is_blank(lines[index - count - 1]):
        count += 1
    return count


def _bad_end(text: str) -> bool:
    return not text.endswith("\n") or text.endswith("\n\n")


def _first_problem(text: str) -> tuple[int, str] | None:
    """The first line (1-based) the normaliser would change in the LF text, with the reason."""
    lines = text.removesuffix("\n").split("\n")
    dates, headings = _scan(lines)
    problems: list[tuple[int, str]] = []
    seen: set[str] = set()
    previous = ""
    for index, date in dates:
        if date in seen:
            problems.append((index + 1, f"date {date} is repeated"))
        elif previous and date > previous:
            problems.append((index + 1, f"date {date} is newer than the date above it"))
        seen.add(date)
        previous = date
    for index in headings:
        if index > 0 and _blank_before(lines, index) != 1:
            problems.append((index + 1, "a heading needs exactly one blank line before it"))
    if _bad_end(text):
        # The first of the trailing blank lines, or the last line when its newline is missing.
        line = len(lines) - _blank_before(lines, len(lines)) + text.endswith("\n")
        problems.append((line, "the file must end with exactly one newline"))
    return min(problems) if problems else None


def _normalise_blanks(lines: list[str]) -> list[str]:
    _, headings = _scan(lines)
    heading_set = set(headings)
    out: list[str] = []
    for index, line in enumerate(lines):
        if index in heading_set:
            while out and _is_blank(out[-1]):
                out.pop()
            if out:
                out.append("")
        out.append(line)
    return out


def normalise(text: str) -> tuple[str, dict[str, int]]:
    """Return the normalised form of an LF text and the counts (repeated, moved, blanks)."""
    lines = text.split("\n")
    if lines and lines[-1] == "":
        lines.pop()
    dates, headings = _scan(lines)
    blanks = sum(1 for index in headings if index > 0 and _blank_before(lines, index) != 1)
    blanks += _bad_end(text)

    starts = [index for index, _ in dates]
    preamble = lines[: starts[0]] if starts else lines
    sections: list[tuple[str, list[str]]] = []  # (date, heading + body)
    for position, (index, date) in enumerate(dates):
        end = starts[position + 1] if position + 1 < len(starts) else len(lines)
        sections.append((date, lines[index:end]))

    merged: dict[str, list[str]] = {}
    order: list[str] = []
    repeated = 0
    for date, section in sections:
        body = list(section)
        while len(body) > 1 and _is_blank(body[-1]):
            body.pop()
        if date in merged:
            repeated += 1
            addition = body[1:]
            while addition and _is_blank(addition[0]):
                addition.pop(0)
            merged[date] = merged[date] + [""] + addition
        else:
            merged[date] = body
            order.append(date)

    ordered = sorted(order, reverse=True)  # stable: a date is unique after the merge
    moved = sum(1 for position, date in enumerate(order) if ordered[position] != date)

    out = list(preamble)
    for date in ordered:
        out.extend(merged[date])
    out = _normalise_blanks(out)
    return "\n".join(out) + "\n", {"repeated": repeated, "moved": moved, "blanks": blanks}


def main(argv: list[str]) -> int:
    check = False
    paths: list[str] = []
    for argument in argv:
        if argument == "--check":
            check = True
        else:
            paths.append(argument)
    if len(paths) != 1:
        print("usage: requirements_log.py [--check] <log file>", file=sys.stderr)
        return 2
    path = Path(paths[0])
    raw = path.read_bytes().decode("utf-8")
    crlf = raw.count("\r\n")
    newline = "\r\n" if crlf > raw.count("\n") - crlf else "\n"
    text = raw.replace("\r\n", "\n")
    fixed, counts = normalise(text)
    if check:
        problem = _first_problem(text)
        if problem is None and fixed == text:
            print(f"{NAME}: passed")
            return 0
        line, reason = problem if problem else (1, "the text differs from its normal form")
        print(f"{NAME}: line {line}: {reason}; run just requirements-update", file=sys.stderr)
        print(f"{NAME}: FAILED", file=sys.stderr)
        return 1
    if fixed == text:
        print(f"{NAME}: unchanged")
        return 0
    path.write_bytes(fixed.replace("\n", newline).encode("utf-8"))
    print(
        f"{NAME}: fixed {counts['repeated']} repeated dates, {counts['moved']} moved, "
        f"{counts['blanks']} blank lines"
    )
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
