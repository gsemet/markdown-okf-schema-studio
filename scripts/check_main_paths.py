"""Check the `### Main paths` section of every StRS of the requirements bundle.

Usage: check_main_paths.py <bundle root>

Every SwRS ID cited in the section must exist, be active (`draft`, `proposed` or `approved`) and
either derive from the StRS that cites it (`derives_from`) or be listed in that StRS's
`depends_on` (a shared rule the use case relies on).

Every path a StRS declares in `scenarios:` must have, in the section, a `#### Path <id>:` heading
followed, before the next `#### ` heading, by at least one numbered state (`1. ...`) and at least one
step: an indented bullet that starts with a SwRS ID (an `Option` bullet is not a step).

Prints one line per problem (`<path>:<line>: <message>`) and exits 1, or prints a one-line summary and
exits 0. The format is documented in `requirements/guidelines/project.guidelines.md` ("Main paths of a
StRS").
"""

from __future__ import annotations

import re
import sys
from typing import NamedTuple
from pathlib import Path

from ruamel.yaml import YAML

HEADING = "### Main paths"
LINKS_START = "<!-- okf:links:start -->"
ACTIVE = {"draft", "proposed", "approved"}
STATE = re.compile(r"\d+\. +\S")


class Swrs(NamedTuple):
    lifecycle: str
    derives_from: tuple[str, ...]


def read_text(path: Path) -> str:
    return path.read_text(encoding="utf-8").replace("\r\n", "\n").replace("\r", "\n")


def frontmatter(text: str) -> dict:
    lines = text.split("\n")
    if not lines or lines[0].strip() != "---":
        return {}
    for end in range(1, len(lines)):
        if lines[end].strip() == "---":
            data = YAML(typ="safe").load("\n".join(lines[1:end]))
            return data if isinstance(data, dict) else {}
    return {}


def load_config(root: Path) -> dict:
    data = YAML(typ="safe").load(read_text(root / "config.yml"))
    return data if isinstance(data, dict) else {}


def section_lines(text: str) -> list[tuple[int, str]]:
    """The (1-based line number, line) pairs of the Main paths section, heading excluded."""
    found: list[tuple[int, str]] = []
    inside = False
    for number, line in enumerate(text.split("\n"), start=1):
        if not inside:
            inside = line.strip() == HEADING
            continue
        if line.startswith("### ") or line.strip() == LINKS_START:
            break
        found.append((number, line))
    return found


def paths_without_steps(
    text: str, lines: list[tuple[int, str]], declared: list[dict], step: re.Pattern[str]
) -> list[tuple[int, str]]:
    """The (line number, path id) pairs of the declared paths that lack a numbered state or a step.

    The line is that of the path's heading, else of the Main paths heading, else 1.
    """
    section = next((n for n, line in enumerate(text.split("\n"), start=1) if line.strip() == HEADING), 1)
    blocks: list[tuple[int, str, list[str]]] = []
    for number, line in lines:
        if line.startswith("#### "):
            blocks.append((number, line, []))
        elif blocks:
            blocks[-1][2].append(line)

    found: list[tuple[int, str]] = []
    for entry in declared:
        path_id = str(entry["id"])
        heading = f"#### Path {path_id}:"
        number, _, body = next((b for b in blocks if b[1].startswith(heading)), (section, "", []))
        if not (any(STATE.match(line) for line in body) and any(step.match(line) for line in body)):
            found.append((number, path_id))
    return found


def check(root: Path) -> tuple[list[str], int, int]:
    """Return (problems, StRS with a section, citations)."""
    config = load_config(root)
    tiers = config.get("tiers", {})
    strs_dir = root / "tiers" / tiers["StRS"]["folder"]
    swrs_dir = root / "tiers" / tiers["SwRS"]["folder"]
    swrs_prefix = tiers["SwRS"]["prefix"]
    id_pattern = re.compile(re.escape(swrs_prefix) + r"-[A-Za-z0-9]+-\d+")
    step_pattern = re.compile(r"\s+[-*+] +" + id_pattern.pattern)

    index: dict[str, Swrs] = {}
    for path in sorted(swrs_dir.rglob("*.md")):
        meta = frontmatter(read_text(path))
        if meta.get("id"):
            derives = meta.get("derives_from") or []
            if isinstance(derives, str):
                derives = [derives]
            index[str(meta["id"])] = Swrs(str(meta.get("req_lifecycle", "")), tuple(str(d) for d in derives))

    problems: list[str] = []
    checked = 0
    citations = 0
    for path in sorted(strs_dir.rglob("*.md")):
        text = read_text(path)
        lines = section_lines(text)
        strs_meta = frontmatter(text)
        for number, path_id in paths_without_steps(text, lines, strs_meta.get("scenarios") or [], step_pattern):
            problems.append(f"{path.as_posix()}:{number}: path {path_id} has no steps in Main paths")
        if not lines:
            continue
        strs_id = str(strs_meta.get("id", path.stem))
        depends = strs_meta.get("depends_on") or []
        if isinstance(depends, str):
            depends = [depends]
        depends_on = {str(d) for d in depends}
        checked += 1
        for number, line in lines:
            for swrs_id in id_pattern.findall(line):
                citations += 1
                where = f"{path.as_posix()}:{number}"
                swrs = index.get(swrs_id)
                if swrs is None:
                    problems.append(f"{where}: {swrs_id} does not exist")
                    continue
                if swrs.lifecycle not in ACTIVE:
                    problems.append(f"{where}: {swrs_id} is {swrs.lifecycle}, not active")
                if strs_id not in swrs.derives_from and swrs_id not in depends_on:
                    problems.append(
                        f"{where}: {swrs_id} does not derive from {strs_id} and is not in its depends_on"
                    )
    return problems, checked, citations


def main(argv: list[str]) -> int:
    if len(argv) != 2:
        print("usage: check_main_paths.py <bundle root>", file=sys.stderr)
        return 2
    problems, checked, citations = check(Path(argv[1]))
    if problems:
        print("\n".join(problems))
        print(f"main paths: {len(problems)} problem(s)", file=sys.stderr)
        return 1
    print(f"main paths: {checked} StRS checked, {citations} SwRS citations, all valid")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
