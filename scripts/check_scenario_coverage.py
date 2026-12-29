"""Refuse a use case path or a behaviour scenario that no test marks.

Usage: check_scenario_coverage.py <bundle root> <trace file>

Reads `<bundle root>/config.yml`, the frontmatter of every requirement of its two tiers and the trace
file, the output of `okfreq trace <bundle root> --json`, whose `scenario_markers` gives each test and
acceptance marker with its requirement, its scenario and its file. A live requirement (neither
`deprecated` nor `superseded`) is refused with one line per requirement and per rule,
`<path of the file>: <message>`:

- `<StRS-ID>: paths with no "Tested by": S1, S3`: paths no `@tests_req` names;
- `<StRS-ID>: paths with no "Accepted by": S2`: paths no `@accepts_req` names;
- `<StRS-ID>: no scenarios: declared`: a use case that declares no path;
- `<SwRS-ID>: scenarios with no test: S2, S4`: scenarios no `@tests_req` names.

A waived use case (`acceptance_exemption: true` with a non-blank `acceptance_exemption_reason`) is
not asked for the two markers of its paths. An exempt behaviour (`annotation_exemption: true` with a
non-blank `exemption_reason`) is not asked for the tests of its scenarios. The check counts markers:
it runs no test, and it knows no bench and no folder.

Exit codes: 1 when a line is printed. 2, with one line that says why, when the mode of `config.yml`
is not `linked-swrs-and-acceptance-paths`, or when an input is missing or cannot be read. A
requirement file is every `.md` file of a tier but `index.md` and `log.md`: one that does not open
with a closed frontmatter holding a mapping cannot be read, and is named, never skipped. 0
otherwise, after the line `scenario coverage: <n> use cases, <p> paths tested and accepted, <w>
waived; <s> scenarios tested`: `<n>` counts the live use cases, `<p>` the paths of those not waived,
`<w>` the waived use cases and `<s>` the scenarios of the live behaviours that are not exempt.
"""

# @implements_req SwRS-MDOKFSTUDIO-DELIV-053

from __future__ import annotations

import json
import sys
from pathlib import Path
from typing import NamedTuple

from ruamel.yaml import YAML
from ruamel.yaml.error import YAMLError

STRICT_MODE = "linked-swrs-and-acceptance-paths"
RETIRED = {"deprecated", "superseded"}
# The files of a bundle that hold no requirement.
RESERVED = {"index.md", "log.md"}


class Unusable(Exception):
    """An input the check cannot judge: exit code 2."""


class Result(NamedTuple):
    problems: list[str]
    use_cases: int
    paths: int
    waived: int
    scenarios: int


def read_text(path: Path) -> str:
    try:
        return path.read_text(encoding="utf-8-sig").replace("\r\n", "\n").replace("\r", "\n")
    except (OSError, UnicodeDecodeError) as error:
        raise Unusable(f"cannot read {path.as_posix()} ({type(error).__name__})") from error


def load_yaml(text: str, source: Path) -> dict:
    try:
        data = YAML(typ="safe").load(text)
    except (YAMLError, ValueError) as error:  # ValueError: a date that does not exist
        raise Unusable(f"{source.as_posix()} is not valid YAML") from error
    if not isinstance(data, dict):
        raise Unusable(f"{source.as_posix()} holds no YAML mapping")
    return data


def frontmatter(path: Path) -> dict:
    lines = read_text(path).split("\n")
    if lines[0].strip() != "---":
        raise Unusable(f"{path.as_posix()} does not open with a frontmatter")
    for end in range(1, len(lines)):
        if lines[end].strip() == "---":
            return load_yaml("\n".join(lines[1:end]), path)
    raise Unusable(f"the frontmatter of {path.as_posix()} is never closed")


def tier_folders(root: Path) -> tuple[Path, Path]:
    """The folders of the two tiers, of a bundle whose coverage mode is the strict one."""
    path = root / "config.yml"
    config = load_yaml(read_text(path), path)
    mode = config.get("strs_test_coverage_mode")
    if mode != STRICT_MODE:
        raise Unusable(f"the coverage mode of {path.as_posix()} is {mode}, not {STRICT_MODE}")
    try:
        strs, swrs = (root / "tiers" / config["tiers"][tier]["folder"] for tier in ("StRS", "SwRS"))
    except (KeyError, TypeError) as error:
        raise Unusable(f"{path.as_posix()} names no folder for a tier") from error
    for folder in (strs, swrs):
        if not folder.is_dir():
            raise Unusable(f"{folder.as_posix()} is not a folder")
    return strs, swrs


def marked_scenarios(trace: Path) -> set[tuple[str, str, str]]:
    """The (marker verb, requirement ID, scenario ID) triples of the trace."""
    text = read_text(trace)
    try:
        markers = json.loads(text)["scenario_markers"]
        return {
            (str(marker["marker"]), str(marker["id"]), str(marker["fragment"]))
            for marker in markers
            if marker["fragment"] is not None
        }
    except (ValueError, KeyError, TypeError) as error:
        raise Unusable(f"{trace.as_posix()} is not the output of `okfreq trace --json`") from error


def live(folder: Path) -> list[tuple[Path, str, dict]]:
    """The (file, ID, frontmatter) of the live requirements of a tier."""
    found = []
    for path in sorted(folder.rglob("*.md")):
        if path.name in RESERVED:
            continue
        meta = frontmatter(path)
        if meta.get("id") and meta.get("req_lifecycle") not in RETIRED:
            found.append((path, str(meta["id"]), meta))
    return found


def declared(meta: dict) -> list[str]:
    entries = meta.get("scenarios")
    if not isinstance(entries, list):
        return []
    return [str(entry["id"]) for entry in entries if isinstance(entry, dict) and entry.get("id")]


def excused(meta: dict, flag: str, reason: str) -> bool:
    """A waiver or an exemption counts only when its flag is `true` and its reason is not blank."""
    text = meta.get(reason)
    return meta.get(flag) is True and isinstance(text, str) and bool(text.strip())


def check(root: Path, trace: Path) -> Result:
    strs_folder, swrs_folder = tier_folders(root)
    marked = marked_scenarios(trace)
    problems: list[str] = []

    def refuse(path: Path, identifier: str, rule: str, verb: str, scenarios: list[str]) -> None:
        missing = [scenario for scenario in scenarios if (verb, identifier, scenario) not in marked]
        if missing:
            problems.append(f"{path.as_posix()}: {identifier}: {rule}: {', '.join(missing)}")

    use_cases = live(strs_folder)
    paths = 0
    waived = 0
    for path, identifier, meta in use_cases:
        ways = declared(meta)
        waiver = excused(meta, "acceptance_exemption", "acceptance_exemption_reason")
        waived += waiver
        if not ways:
            problems.append(f"{path.as_posix()}: {identifier}: no scenarios: declared")
        if waiver:
            continue
        paths += len(ways)
        refuse(path, identifier, 'paths with no "Tested by"', "tests", ways)
        refuse(path, identifier, 'paths with no "Accepted by"', "accepts", ways)

    scenarios = 0
    for path, identifier, meta in live(swrs_folder):
        if excused(meta, "annotation_exemption", "exemption_reason"):
            continue
        cases = declared(meta)
        scenarios += len(cases)
        refuse(path, identifier, "scenarios with no test", "tests", cases)

    return Result(problems, len(use_cases), paths, waived, scenarios)


def main(argv: list[str]) -> int:
    if len(argv) != 3:
        print("usage: check_scenario_coverage.py <bundle root> <trace file>", file=sys.stderr)
        return 2
    try:
        result = check(Path(argv[1]), Path(argv[2]))
    except Unusable as error:
        print(f"scenario coverage: {error}", file=sys.stderr)
        return 2
    if result.problems:
        print("\n".join(result.problems))
        return 1
    print(
        f"scenario coverage: {result.use_cases} use cases, {result.paths} paths tested and accepted, "
        f"{result.waived} waived; {result.scenarios} scenarios tested"
    )
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
