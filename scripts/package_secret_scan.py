"""Scan the files of a VSIX for secrets, with the rules a registry's secret scan applies.

The rules are gitleaks' own `config/gitleaks.toml`, vendored unedited in `vendor/gitleaks/` and checked
by sha256 against `vendor/gitleaks/SOURCE.json`, minus `generic-api-key`, plus the two token rules of
`scripts/package-secret-rules.toml`. The scan is stricter than Open VSX's on purpose: every line of every
entry is read whatever its length or extension, no path is allowed and no suppression marker is honoured,
so a bundle that moves a key onto another line, or a registry that changes its skip list, lets none through.

    python scripts/package_secret_scan.py --vsix out/reports/package/markdown-okf-schema-studio.vsix
    python scripts/package_secret_scan.py --files list.txt   # lines "<shipped name><TAB><path on disk>"

Exit code: 0 no finding, 1 a finding, 2 the scan cannot run (a changed rules file, a rule it cannot read, a
missing or unreadable input, a VSIX that is not a zip file): never 1, which means a finding.
Standard library only.
"""

from __future__ import annotations

import argparse
import bisect
import hashlib
import json
import math
import re
import sys
import tomllib
import zipfile
import zlib
from collections import Counter
from collections.abc import Iterator
from dataclasses import dataclass, field
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
VENDOR_DIR = ROOT / "vendor" / "gitleaks"
PROJECT_RULES = ROOT / "scripts" / "package-secret-rules.toml"
RULES_FILE = "gitleaks.toml"

# Open VSX's production configuration skips `generic-api-key` (eclipse/openvsx 2255dd8c,
# EclipseFdn/open-vsx.org 715d7054, configuration/application-production.yml). Here it flags only the
# base64 alphabet of the draw.io viewer and an obfuscated string of the PlantUML engine, which are not
# secrets. This guard keeps skipping it; gitleaks itself (`just security-scan`) keeps the rule, with
# the allowances of .gitleaks.toml.
SKIPPED_RULES = frozenset({"generic-api-key"})

CONFIG_FIELDS = frozenset({"title", "minVersion", "allowlist", "rules"})
GLOBAL_ALLOWLIST_FIELDS = frozenset({"description", "paths", "regexes", "stopwords"})
RULE_FIELDS = frozenset({"id", "description", "regex", "entropy", "keywords", "allowlists", "path", "secretGroup"})
ALLOWLIST_FIELDS = frozenset({"description", "regexes", "regexTarget", "paths", "stopwords", "condition"})
REGEX_TARGETS = frozenset({"secret", "match", "line"})
CONDITIONS = frozenset({"OR", "AND"})

# `(?i)`, `(?s)`, `(?-i)` ... as a group of its own
FLAG_GROUP = re.compile(r"\(\?([imsU-]+)\)")


class RulesError(Exception):
    """The rules cannot be loaded: the scan does not start."""


def split_alternatives(text: str) -> list[str]:
    """Split a group body at its top-level `|`."""
    parts: list[str] = []
    depth = 0
    start = 0
    index = 0
    while index < len(text):
        char = text[index]
        if char == "\\":
            index += 2
            continue
        if char == "[":
            index = class_end(text, index)
            continue
        if char == "(":
            depth += 1
        elif char == ")":
            depth -= 1
        elif char == "|" and depth == 0:
            parts.append(text[start:index])
            start = index + 1
        index += 1
    parts.append(text[start:])
    return parts


def class_end(text: str, start: int) -> int:
    """The index after the character class that opens at `start`."""
    index = start + 1
    if index < len(text) and text[index] == "^":
        index += 1
    if index < len(text) and text[index] == "]":
        index += 1
    while index < len(text) and text[index] != "]":
        if text[index] == "\\":
            index += 1
        elif text[index] == "[" and text.startswith("[:", index):
            close = text.find(":]", index)
            if close != -1:
                index = close + 1
        index += 1
    return index + 1


def group_end(text: str, start: int) -> int:
    """The index of the `)` that closes the group opened at `start`."""
    depth = 0
    index = start
    while index < len(text):
        char = text[index]
        if char == "\\":
            index += 2
            continue
        if char == "[":
            index = class_end(text, index)
            continue
        if char == "(":
            depth += 1
        elif char == ")":
            depth -= 1
            if depth == 0:
                return index
        index += 1
    raise ValueError("unbalanced parenthesis")


POSIX_CLASSES = {
    "alnum": r"0-9A-Za-z",
    "alpha": r"A-Za-z",
    "ascii": r"\x00-\x7f",
    "blank": r"\t ",
    "cntrl": r"\x00-\x1f\x7f",
    "digit": r"0-9",
    "graph": r"!-~",
    "lower": r"a-z",
    "print": r" -~",
    "punct": r"!-/:-@\[-`{-~",
    "space": r"\t-\r ",
    "upper": r"A-Z",
    "word": r"0-9A-Za-z_",
    "xdigit": r"0-9A-Fa-f",
}


def convert_class(text: str) -> str:
    """A Go character class for Python: POSIX names expanded, a nested `[` made literal."""
    inner = text[1:-1]
    prefix = ""
    if inner.startswith("^"):
        prefix, inner = "^", inner[1:]
    out: list[str] = []
    index = 0
    while index < len(inner):
        char = inner[index]
        if char == "\\":
            out.append(inner[index : index + 2])
            index += 2
        elif inner.startswith("[:", index) and ":]" in inner[index:]:
            close = inner.index(":]", index)
            name = inner[index + 2 : close]
            if name not in POSIX_CLASSES:
                raise ValueError(f"unknown POSIX class [:{name}:]")
            out.append(POSIX_CLASSES[name])
            index = close + 2
        elif char == "[":
            out.append("\\[")
            index += 1
        else:
            out.append(char)
            index += 1
    return "[" + prefix + "".join(out) + "]"


def rewrite_body(body: str, top: bool) -> str:
    """Rewrite the mid-pattern flag groups of a group body as scoped groups.

    Go (RE2) lets `(?i)` stand anywhere: it holds up to the end of the enclosing group, alternatives
    included. Python wants a global flag first, so each `(?i)` that is not the first token of the whole
    pattern becomes `(?i:...)` around the rest of each alternative of its group.
    """
    out: list[str] = []
    index = 0
    while index < len(body):
        char = body[index]
        if char == "\\":
            out.append(body[index : index + 2])
            index += 2
        elif char == "[":
            end = class_end(body, index)
            out.append(convert_class(body[index:end]))
            index = end
        elif char == "(":
            flag = FLAG_GROUP.match(body, index)
            if flag is not None:
                if top and index == 0 and "-" not in flag.group(1):
                    out.append(flag.group(0))
                    index = flag.end()
                    continue
                flags = flag.group(1)
                rest = body[flag.end() :]
                # the flags hold for the rest of this alternative and for the following ones
                alternatives = split_alternatives(rest)
                pieces = [f"(?{flags}:{rewrite_body(alternatives[0], False)})"]
                pieces += [f"(?{flags}:{rewrite_body(alternative, False)})" for alternative in alternatives[1:]]
                out.append("|".join(pieces))
                return "".join(out)
            end = group_end(body, index)
            opener = re.match(r"\((?:\?(?:P?<[A-Za-z_]\w*>|[:=!]|<[=!]|[imsU-]*:))?", body[index:])
            assert opener is not None
            inner_start = index + opener.end()
            out.append(body[index:inner_start] + rewrite_body(body[inner_start:end], False) + ")")
            index = end + 1
        else:
            out.append(char)
            index += 1
    return "".join(out)


def to_python_regex(pattern: str) -> str:
    """A Go regular expression, rewritten for Python's `re`."""
    return rewrite_body(pattern, True).replace(r"\z", r"\Z")


def compile_regex(pattern: str, where: str) -> re.Pattern[str]:
    try:
        return re.compile(to_python_regex(pattern), re.ASCII)
    except (re.error, ValueError) as error:
        raise RulesError(f"{where}: the regex {pattern!r} does not compile after the rewrite: {error}") from error


@dataclass(frozen=True)
class Allowlist:
    regexes: tuple[re.Pattern[str], ...]
    stopwords: tuple[str, ...]
    target: str
    condition: str

    def allows(self, secret: str, match: str, line: str) -> bool:
        """Whether this allowlist excuses the finding (`paths` are not applied)."""
        subject = {"secret": secret, "match": match, "line": line}[self.target]
        checks: list[bool] = []
        if self.regexes:
            checks.append(any(regex.search(subject) is not None for regex in self.regexes))
        if self.stopwords:
            lowered = secret.lower()
            checks.append(any(word in lowered for word in self.stopwords))
        if not checks:
            return False
        return all(checks) if self.condition == "AND" else any(checks)


@dataclass(frozen=True)
class Rule:
    id: str
    regex: re.Pattern[str] | None
    entropy: float
    keywords: tuple[str, ...]
    secret_group: int | None
    path: re.Pattern[str] | None
    allowlists: tuple[Allowlist, ...] = field(default_factory=tuple)


@dataclass(frozen=True)
class RuleSet:
    rules: tuple[Rule, ...]
    global_allowlist: Allowlist


def check_fields(table: dict, allowed: frozenset[str], where: str) -> None:
    for name in table:
        if name not in allowed:
            raise RulesError(f"{where}: the field {name!r} is not handled by the scan")


def build_allowlist(table: dict, where: str, default_target: str = "secret") -> Allowlist:
    check_fields(table, ALLOWLIST_FIELDS, where)
    target = table.get("regexTarget", default_target)
    condition = table.get("condition", "OR")
    if target not in REGEX_TARGETS:
        raise RulesError(f"{where}: regexTarget {target!r} is not handled by the scan")
    if condition not in CONDITIONS:
        raise RulesError(f"{where}: condition {condition!r} is not handled by the scan")
    return Allowlist(
        regexes=tuple(compile_regex(pattern, where) for pattern in table.get("regexes", [])),
        stopwords=tuple(word.lower() for word in table.get("stopwords", [])),
        target=target,
        condition=condition,
    )


def build_rule(table: dict) -> Rule:
    rule_id = table.get("id")
    if not isinstance(rule_id, str):
        raise RulesError("a rule has no id")
    where = f"rule {rule_id}"
    check_fields(table, RULE_FIELDS, where)
    pattern = table.get("regex")
    path = table.get("path")
    if pattern is None and path is None:
        raise RulesError(f"{where}: neither a regex nor a path")
    return Rule(
        id=rule_id,
        regex=compile_regex(pattern, where) if pattern is not None else None,
        entropy=float(table.get("entropy", 0.0)),
        keywords=tuple(keyword.lower() for keyword in table.get("keywords", [])),
        secret_group=table.get("secretGroup"),
        path=compile_regex(path, where) if path is not None else None,
        allowlists=tuple(build_allowlist(allowlist, where) for allowlist in table.get("allowlists", [])),
    )


def read_toml(path: Path) -> dict:
    try:
        return tomllib.loads(path.read_bytes().decode("utf-8"))
    except (OSError, UnicodeDecodeError, tomllib.TOMLDecodeError) as error:
        raise RulesError(f"{path}: cannot be read as TOML: {error}") from error


def check_vendored_hash(vendor_dir: Path) -> None:
    """Refuse a rules file that is not the one recorded in `SOURCE.json`."""
    source_path = vendor_dir / "SOURCE.json"
    rules_path = vendor_dir / RULES_FILE
    try:
        source = json.loads(source_path.read_text(encoding="utf-8"))
        recorded = source["files"][RULES_FILE]["sha256"]
        actual = hashlib.sha256(rules_path.read_bytes()).hexdigest()
    except (OSError, ValueError, KeyError) as error:
        raise RulesError(f"{source_path}: cannot check {rules_path}: {error!r}") from error
    if actual != recorded:
        raise RulesError(f"{rules_path}: sha256 {actual} differs from {recorded} recorded in {source_path}")


def load_rules(vendor_dir: Path = VENDOR_DIR, project_rules: Path = PROJECT_RULES) -> RuleSet:
    """The rules of the scan: the vendored gitleaks file, then the project's; `RulesError` when unusable."""
    check_vendored_hash(vendor_dir)
    vendored = read_toml(vendor_dir / RULES_FILE)
    check_fields(vendored, CONFIG_FIELDS, str(vendor_dir / RULES_FILE))
    global_table = vendored.get("allowlist", {})
    check_fields(global_table, GLOBAL_ALLOWLIST_FIELDS, "the global allowlist")
    global_allowlist = build_allowlist({key: value for key, value in global_table.items() if key != "paths"}, "the global allowlist")
    own = read_toml(project_rules)
    check_fields(own, frozenset({"title", "rules"}), str(project_rules))
    rules = [build_rule(table) for table in vendored.get("rules", []) if table.get("id") not in SKIPPED_RULES]
    rules += [build_rule(table) for table in own.get("rules", [])]
    return RuleSet(rules=tuple(rules), global_allowlist=global_allowlist)


def shannon_entropy(text: str) -> float:
    if not text:
        return 0.0
    total = len(text)
    return -sum(count / total * math.log2(count / total) for count in Counter(text).values())


def mask(secret: str) -> str:
    """The first three and the last three characters of a secret, never the whole."""
    return f"{secret[:3]}***{secret[-3:]}" if len(secret) > 6 else "***"


@dataclass(frozen=True)
class Finding:
    rule: str
    name: str
    line: int
    entropy: float
    secret: str | None

    def render(self) -> str:
        if self.secret is None:
            return f"package secret scan: {self.rule} in {self.name} (path only)"
        return (
            f"package secret scan: {self.rule} in {self.name}:{self.line} "
            f"(entropy {self.entropy:.4f}): {mask(self.secret)}"
        )


def scan_line(rules: RuleSet, rule: Rule, name: str, number: int, line: str) -> Iterator[Finding]:
    """The findings of one rule on one line (the keyword prefilter and the path are already checked)."""
    assert rule.regex is not None
    for match in rule.regex.finditer(line):
        secret = secret_of(rule, match)
        if rules.global_allowlist.allows(secret, match.group(0), line):
            continue
        if any(allowlist.allows(secret, match.group(0), line) for allowlist in rule.allowlists):
            continue
        entropy = shannon_entropy(secret)
        if rule.entropy and entropy <= rule.entropy:
            continue
        yield Finding(rule.id, name, number, entropy, secret)


def secret_of(rule: Rule, match: re.Match[str]) -> str:
    """The secret of a match, as gitleaks takes it: the secret group, else the first non-empty group, else all."""
    if rule.secret_group is not None:
        return match.group(rule.secret_group) or ""
    for group in match.groups():
        if group:
            return group
    return match.group(0)


NEWLINE = re.compile(r"\n")
ASCII_LOWER = {code: code + 32 for code in range(ord("A"), ord("Z") + 1)}


def candidate_lines(rule: Rule, lowered: str, starts: list[int], count: int) -> list[int]:
    """The indexes of the lines that hold one of the rule's keywords (every line when it has none)."""
    if not rule.keywords:
        return list(range(count))
    found: set[int] = set()
    for keyword in rule.keywords:
        position = lowered.find(keyword)
        while position != -1:
            index = bisect.bisect_right(starts, position) - 1
            found.add(index)
            if index + 1 >= count:
                break
            position = lowered.find(keyword, starts[index + 1])
    return sorted(found)


def scan_entry(rules: RuleSet, name: str, data: bytes) -> list[Finding]:
    """Every finding of one entry; its bytes are read as UTF-8, whatever the extension."""
    findings = [
        Finding(rule.id, name, 0, 0.0, None)
        for rule in rules.rules
        if rule.regex is None and rule.path is not None and rule.path.search(name) is not None
    ]
    text = data.decode("utf-8", errors="replace")
    lowered = text.translate(ASCII_LOWER)
    starts = [0] + [match.end() for match in NEWLINE.finditer(text)]
    count = len(starts)
    found: list[tuple[int, int, Finding]] = []
    for order, rule in enumerate(rules.rules):
        if rule.regex is None or (rule.path is not None and rule.path.search(name) is None):
            continue
        for index in candidate_lines(rule, lowered, starts, count):
            end = starts[index + 1] - 1 if index + 1 < count else len(text)
            line = text[starts[index] : end].removesuffix("\r")
            for finding in scan_line(rules, rule, name, index + 1, line):
                found.append((index, order, finding))
    found.sort(key=lambda item: (item[0], item[1]))
    findings.extend(finding for _, _, finding in found)
    return findings


class InputError(Exception):
    """An input cannot be read: the scan cannot run (this is not a finding)."""


def entries_of_vsix(path: Path) -> Iterator[tuple[str, bytes]]:
    try:
        with zipfile.ZipFile(path) as archive:
            for info in archive.infolist():
                if not info.is_dir():
                    yield info.filename, archive.read(info)
    except (OSError, zipfile.BadZipFile, zlib.error, EOFError, NotImplementedError, RuntimeError) as error:
        raise InputError(f"{path}: cannot be read as a VSIX (a zip file): {error}") from error


def entries_of_list(path: Path) -> Iterator[tuple[str, bytes]]:
    try:
        lines = path.read_text(encoding="utf-8").splitlines()
    except (OSError, UnicodeDecodeError) as error:
        raise InputError(f"{path}: the list of files cannot be read: {error}") from error
    for raw in lines:
        if not raw.strip():
            continue
        name, separator, disk = raw.partition("\t")
        if not separator:
            raise InputError(f"{path}: a line is not '<shipped name><TAB><path on disk>': {raw!r}")
        try:
            data = Path(disk).read_bytes()
        except OSError as error:
            raise InputError(f"{disk}: the file listed as {name} in {path} cannot be read: {error}") from error
        yield name, data


# @implements_req SwRS-MDOKFSTUDIO-TRUST-093
def scan(rules: RuleSet, entries: Iterator[tuple[str, bytes]]) -> tuple[list[Finding], int]:
    """Scan every entry; the findings and the number of entries read."""
    findings: list[Finding] = []
    count = 0
    for name, data in entries:
        count += 1
        findings.extend(scan_entry(rules, name, data))
    return findings, count


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    source = parser.add_mutually_exclusive_group(required=True)
    source.add_argument("--vsix", type=Path, help="the VSIX to scan, every entry of its zip")
    source.add_argument("--files", type=Path, help="a text file of lines '<shipped name><TAB><path on disk>'")
    parser.add_argument("--vendor-dir", type=Path, default=VENDOR_DIR, help="the folder of gitleaks.toml and SOURCE.json")
    parser.add_argument("--project-rules", type=Path, default=PROJECT_RULES, help="the project's own rules file")
    arguments = parser.parse_args(argv)
    for stream in (sys.stdout, sys.stderr):
        stream.reconfigure(encoding="utf-8", errors="replace")
    try:
        rules = load_rules(arguments.vendor_dir, arguments.project_rules)
    except RulesError as error:
        print(f"package secret scan: {error}", file=sys.stderr)
        return 2
    entries = entries_of_vsix(arguments.vsix) if arguments.vsix is not None else entries_of_list(arguments.files)
    try:
        findings, count = scan(rules, entries)
    except InputError as error:
        print(f"package secret scan: {error}", file=sys.stderr)
        return 2
    for finding in findings:
        print(finding.render())
    if findings:
        print(f"package secret scan: {len(findings)} finding(s) in {count} files")
        return 1
    print(f"package secret scan: no finding in {count} files ({len(rules.rules)} rules)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
