"""Warn on the wording rules of the in-force requirements of the bundle.

Usage: check_requirement_wording.py [--strict] [--exceptions PATH] <bundle root>

Reads every in-force requirement (`draft`, `proposed` or `approved`) under `<bundle root>/tiers/`
and prints one warning line per broken rule, `<path>: <id>: <rule>: <detail>`:

- `one-shall`: the `description` holds no SHALL or more than one;
- `description-length`: the `description` has more than 60 words;
- `implementation-detail`: the `title` or `description` holds inline code, a pixel value or a
  millisecond value;
- `title-length`: the `title` has more than 70 characters;
- `title-imperative`: the first word of the `title` is a base-form verb of IMPERATIVE_VERBS.

The last line is `requirement wording: <n> requirements checked, <w> warnings (advisory), <e>
exceptions applied` and the exit code is 0. With `--strict`, the exit code is 1 when a `one-shall` or
a `description-length` warning was printed, and the summary says that these two rules block and the
other three warn. The rules are documented in `requirements/guidelines/project.guidelines.md`
("Statement", "Title").

The exception list, `scripts/requirement-wording-exceptions.txt` or the file of `--exceptions`,
names a requirement and one of the two blocking rules it is allowed to break, one entry per line:
`<requirement id> <rule> <reason>`; blank lines and lines starting with `#` are ignored. An entry
removes the warning of its rule on its requirement from both runs, and the summary counts the
entries applied. A line that does not parse, names a requirement that is not in force, another rule
than the two, or a requirement that passes the rule, is reported as `<file>:<line>: <detail>` and
the exit code is 1, in both runs.
"""

# @implements_req SwRS-MDOKFSTUDIO-DELIV-037

from __future__ import annotations

import re
import sys
from pathlib import Path

from ruamel.yaml import YAML

ACTIVE = {"draft", "proposed", "approved"}
MAX_WORDS = 60
MAX_TITLE = 70
# Base-form verbs that start an imperative title in the bundle. Words that also start a noun
# subject (Edit, Link, Table, Style, ...) are left out on purpose.
IMPERATIVE_VERBS = frozenset(
    {
        "Add", "Allow", "Change", "Draw", "Drop", "Embed", "Ensure", "Expand", "Keep", "Make",
        "Prevent", "Rebuild", "Remove", "Show", "Use", "Write",
    }
)
STRICT_RULES = frozenset({"one-shall", "description-length"})
DEFAULT_EXCEPTIONS = Path(__file__).resolve().parent / "requirement-wording-exceptions.txt"
SHALL = re.compile(r"\bSHALL\b")
DETAIL = re.compile(r"`|\b\d+\s?px\b|\b\d+\s?ms\b")


def frontmatter(text: str) -> dict:
    lines = text.replace("\r\n", "\n").replace("\r", "\n").split("\n")
    if not lines or lines[0].strip() != "---":
        return {}
    for end in range(1, len(lines)):
        if lines[end].strip() == "---":
            data = YAML(typ="safe").load("\n".join(lines[1:end]))
            return data if isinstance(data, dict) else {}
    return {}


def check_text(title: str, description: str) -> list[tuple[str, str]]:
    """The (rule, detail) pairs a title and a description break."""
    found: list[tuple[str, str]] = []
    shalls = len(SHALL.findall(description))
    if shalls != 1:
        found.append(("one-shall", f"the description holds {shalls} SHALL, expected 1"))
    words = len(description.split())
    if words > MAX_WORDS:
        found.append(("description-length", f"{words} words, at most {MAX_WORDS}"))
    for label, text in (("title", title), ("description", description)):
        match = DETAIL.search(text)
        if match:
            found.append(("implementation-detail", f"the {label} holds `{match.group(0)}`"))
    if len(title) > MAX_TITLE:
        found.append(("title-length", f"{len(title)} characters, at most {MAX_TITLE}"))
    first = title.split()[0] if title.split() else ""
    if first in IMPERATIVE_VERBS:
        found.append(("title-imperative", f"the title starts with the verb {first}"))
    return found


def check_bundle(root: Path) -> tuple[int, list[tuple[str, str, str, str]]]:
    return scan_bundle(root)[:2]


def scan_bundle(root: Path) -> tuple[int, list[tuple[str, str, str, str]], set[str]]:
    """The number of in-force requirements, their warnings, and their ids."""
    checked = 0
    in_force: set[str] = set()
    warnings: list[tuple[str, str, str, str]] = []
    for path in sorted((root / "tiers").glob("*/*/*.md")):
        data = frontmatter(path.read_text(encoding="utf-8"))
        if data.get("req_lifecycle") not in ACTIVE:
            continue
        checked += 1
        in_force.add(str(data.get("id", path.stem)))
        rel = path.relative_to(root).as_posix()
        for rule, detail in check_text(str(data.get("title") or ""), str(data.get("description") or "")):
            warnings.append((rel, str(data.get("id", path.stem)), rule, detail))
    return checked, warnings, in_force


def read_exceptions(
    path: Path, label: str, in_force: set[str], warnings: list[tuple[str, str, str, str]]
) -> tuple[set[tuple[str, str]], list[str]]:
    """The (id, rule) pairs the exception file allows, and one error line per line that cannot stand."""
    allowed: set[tuple[str, str]] = set()
    errors: list[str] = []
    if not path.is_file():
        return allowed, errors
    broken = {(ident, rule) for _, ident, rule, _ in warnings}
    for number, raw in enumerate(path.read_text(encoding="utf-8").splitlines(), start=1):
        line = raw.strip()
        if not line or line.startswith("#"):
            continue
        fields = line.split(None, 2)
        where = f"{label}:{number}"
        if len(fields) < 3:
            errors.append(f"{where}: expected '<requirement id> <rule> <reason>', the reason is missing")
        elif fields[1] not in STRICT_RULES:
            errors.append(f"{where}: the rule {fields[1]} cannot be exempted, only one-shall and description-length")
        elif fields[0] not in in_force:
            errors.append(f"{where}: {fields[0]} is not an in-force requirement of the bundle")
        elif (fields[0], fields[1]) not in broken:
            errors.append(f"{where}: {fields[0]} does not break {fields[1]}, remove the entry")
        else:
            allowed.add((fields[0], fields[1]))
    return allowed, errors


def main(argv: list[str] | None = None) -> int:
    args = list(sys.argv[1:] if argv is None else argv)
    strict = "--strict" in args
    args = [a for a in args if a != "--strict"]
    exceptions, label = DEFAULT_EXCEPTIONS, "scripts/requirement-wording-exceptions.txt"
    if "--exceptions" in args:
        at = args.index("--exceptions")
        if at + 1 >= len(args):
            print(__doc__.split("\n\n")[0], file=sys.stderr)
            return 2
        exceptions = Path(args[at + 1])
        label = exceptions.as_posix()
        del args[at : at + 2]
    if len(args) != 1:
        print(__doc__.split("\n\n")[0], file=sys.stderr)
        return 2
    checked, found, in_force = scan_bundle(Path(args[0]))
    allowed, errors = read_exceptions(exceptions, label, in_force, found)
    warnings = [w for w in found if (w[1], w[2]) not in allowed]
    for rel, ident, rule, detail in warnings:
        print(f"{rel}: {ident}: {rule}: {detail}")
    for error in errors:
        print(error)
    if strict:
        verdict = "one-shall and description-length block, the other rules warn"
    else:
        verdict = "advisory"
    print(
        f"requirement wording: {checked} requirements checked, {len(warnings)} warnings ({verdict}), "
        f"{len(found) - len(warnings)} exceptions applied"
    )
    if errors or (strict and any(rule in STRICT_RULES for _, _, rule, _ in warnings)):
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
