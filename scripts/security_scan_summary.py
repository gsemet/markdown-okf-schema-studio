"""Judge the reports of `just security-scan`: one line per tool, then the verdict.

Run from the repository root; standard library only. The scan fails on a blocking finding: a
detect-secrets finding that .secrets.baseline does not allow, or one audited there as a secret; a
semgrep ERROR; a plugin-scanner high or critical finding that .plugin-scanner-allowed.json does not
allow. It also fails when its result cannot be trusted: a missing or unreadable report, a tool or the
manifest check that exited non-zero, no file scanned by semgrep, or an export that does not hold the
Git LFS pointer texts or that holds a Python environment.
"""

from __future__ import annotations

import argparse
import json
from collections import Counter
from collections.abc import Callable, Sequence
from dataclasses import dataclass, field
from pathlib import Path

REPORTS = Path("out/reports/security")
EXPORT = Path("out/security/tree")
ALLOWANCES = ".plugin-scanner-allowed.json"
ALLOWANCE_KEYS = {"file", "rule", "reason"}
# A file that Git LFS holds: in the export it is the pointer text, never the content.
LFS_FILE = "images/logo.png"
LFS_POINTER = b"version https://git-lfs.github.com/spec/v1"
SEMGREP_SEVERITIES = ("ERROR", "WARNING", "INFO")
SEMGREP_BLOCKING = ("CRITICAL", "HIGH", "ERROR")
PLUGIN_SCANNER_SEVERITIES = ("critical", "high", "medium", "low", "info")
PLUGIN_SCANNER_BLOCKING = ("critical", "high")


@dataclass
class Check:
    """What one check says: its summary line, blocking findings, stale allowances and failures."""

    name: str
    line: str = ""
    blocking: list[str] = field(default_factory=list)
    stale: list[str] = field(default_factory=list)
    failures: list[str] = field(default_factory=list)


class ReportError(Exception):
    """A report or an allowance file that is missing or not in the expected form."""


def load_json(path: Path) -> object:
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except OSError as error:
        raise ReportError(f"cannot read {path.as_posix()}: {error.strerror}") from error
    except ValueError as error:
        raise ReportError(f"{path.as_posix()} is not valid JSON: {error}") from error


def slashes(path: str) -> str:
    """A path with `/` separators: on Windows the tools write `\\`."""
    return path.replace("\\", "/")


def location(path: str, line: int | None) -> str:
    return path if line is None else f"{path}:{line}"


def counted(counts: Counter, severities: Sequence[str]) -> str:
    """`N severity` for each known severity, then for any other one a report holds."""
    names = [*severities, *sorted(set(counts) - set(severities))]
    return ", ".join(f"{counts[name]} {name}" for name in names)


def secret_entries(report: dict) -> list[tuple[tuple[str, str, str], dict]]:
    """Each entry of a detect-secrets report or baseline, keyed by path, type and hashed secret."""
    return [
        ((slashes(name), entry["type"], entry["hashed_secret"]), entry)
        for name, entries in report["results"].items()
        for entry in entries
    ]


def detect_secrets(root: Path) -> Check:
    """Every found secret blocks, unless the committed baseline lists it as `"is_secret": false`."""
    report = load_json(root / REPORTS / "detect-secrets.json")
    committed = load_json(root / REPORTS / "detect-secrets-allowed.json")
    found = secret_entries(report)
    listed = secret_entries(committed)
    secrets = {key: entry for key, entry in [*listed, *found] if entry.get("is_secret") is True}
    allowed = {key for key, entry in listed if entry.get("is_secret") is False} - set(secrets)
    check = Check("detect-secrets")
    new = [(key, entry) for key, entry in found if key not in allowed and key not in secrets]
    check.blocking = [
        f"{location(path, entry.get('line_number'))}: {kind} (not allowed)" for (path, kind, _), entry in new
    ]
    check.blocking += [
        f"{location(path, entry.get('line_number'))}: {kind} (audited as a secret)"
        for (path, kind, _), entry in secrets.items()
    ]
    present = {key for key, _ in found}
    check.stale = [f"{path}: {kind}" for path, kind, _ in sorted(allowed - present)]
    check.line = (
        f"detect-secrets {report['version']}: {len(found)} high "
        f"(new {len(new)}, allowed {len(present & allowed)}, stale allowances {len(check.stale)})"
    )
    return check


def semgrep(root: Path) -> Check:
    """An ERROR finding blocks; a scan of no file, or with a scan error, fails."""
    report = load_json(root / REPORTS / "semgrep.json")
    check = Check("semgrep")
    results = report["results"]
    counts = Counter(result["extra"]["severity"] for result in results)
    check.blocking = [
        f"{location(slashes(result['path']), result['start']['line'])}: {result['check_id']}"
        for result in results
        if result["extra"]["severity"] in SEMGREP_BLOCKING
    ]
    scanned = len(report["paths"]["scanned"])
    if scanned == 0:
        check.failures.append("scanned no file")
    errors = [error for error in report["errors"] if error.get("level") == "error"]
    check.failures += [f"scan error: {str(error.get('message', error.get('type'))).strip()}" for error in errors]
    warnings = len(report["errors"]) - len(errors)
    check.line = (
        f"semgrep {report['version']}: {counted(counts, SEMGREP_SEVERITIES)}; {scanned} files scanned"
        + (f", scan warnings: {warnings}" if warnings else "")
    )
    return check


def allowances(path: Path) -> set[tuple[str, str]]:
    """The (file, rule) pairs of the allowance file; any other form of the file is an error."""
    data = load_json(path)
    entries = data.get("allowed") if isinstance(data, dict) and set(data) == {"allowed"} else None
    if not isinstance(entries, list):
        raise ReportError(f'{path.as_posix()}: expected one "allowed" list')
    for number, entry in enumerate(entries, 1):
        if not (
            isinstance(entry, dict)
            and set(entry) == ALLOWANCE_KEYS
            and all(isinstance(value, str) and value.strip() for value in entry.values())
        ):
            raise ReportError(
                f"{path.as_posix()}: entry {number} needs exactly the non-empty strings file, rule and reason"
            )
    return {(entry["file"], entry["rule"]) for entry in entries}


def plugin_scanner(root: Path) -> Check:
    """A high or critical finding blocks, unless the allowance file names its file and rule."""
    report = load_json(root / REPORTS / "plugin-scanner.json")
    allowed = allowances(root / EXPORT / ALLOWANCES)
    # The scanner repeats a finding for each target that holds the file: identical ones count once.
    findings = list(
        dict.fromkeys(
            (
                finding["ruleId"],
                finding["severity"].lower(),
                slashes(finding.get("filePath") or ""),
                finding.get("lineNumber"),
                finding.get("description"),
            )
            for finding in report["findings"]
        )
    )
    check = Check("plugin-scanner")
    new = [finding for finding in findings if (finding[2], finding[0]) not in allowed]
    check.blocking = [
        f"{location(path or '(no file)', line)}: {rule} ({severity})"
        for rule, severity, path, line, _ in new
        if severity in PLUGIN_SCANNER_BLOCKING
    ]
    matched = {(path, rule) for rule, _, path, _, _ in findings}
    check.stale = [f"{path}: {rule}" for path, rule in sorted(allowed - matched)]
    counts = Counter(finding[1] for finding in findings)
    check.line = (
        f"plugin-scanner {report['tool_version']}: {counted(counts, PLUGIN_SCANNER_SEVERITIES)} "
        f"(new {len(new)}, allowed {len(findings) - len(new)}, stale allowances {len(check.stale)})"
    )
    return check


def export_tree(root: Path) -> Check:
    """The export holds the committed files, LFS files as pointer texts, and no environment."""
    check = Check("export")
    try:
        head = (root / EXPORT / LFS_FILE).read_bytes()[: len(LFS_POINTER)]
    except OSError:
        head = b""
    if head != LFS_POINTER:
        check.failures.append(f"{(EXPORT / LFS_FILE).as_posix()} is not a Git LFS pointer text")
    if (root / EXPORT / ".venv").exists():
        check.failures.append(f"{(EXPORT / '.venv').as_posix()} exists: a tool made an environment in the export")
    return check


def judged(name: str, judge: Callable[[Path], Check], root: Path, status: int) -> Check:
    """The check of one tool; a report it cannot read and a non-zero exit status are failures."""
    try:
        check = judge(root)
    except ReportError as error:
        check = Check(name, f"{name}: no result", failures=[str(error)])
    except (AttributeError, KeyError, TypeError) as error:
        check = Check(name, f"{name}: no result", failures=[f"unexpected report format: {error!r}"])
    if status != 0:
        check.failures.append(f"exited with status {status}")
    return check


def manifest_check(status: int) -> Check:
    check = Check("manifest check", f"plugin manifest check: {'passed' if status == 0 else 'FAILED'}")
    if status != 0:
        check.failures.append(f"test/build/test_plugin_manifests.py failed (exit status {status})")
    return check


def main(arguments: Sequence[str] | None = None) -> int:
    """Print the summary of the scan; 0 when nothing blocks and nothing failed, else 1."""
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--commit", required=True, help="the commit that was exported")
    for name in ("detect-secrets", "semgrep", "plugin-scanner", "manifest"):
        parser.add_argument(f"--{name}-status", type=int, required=True, help=f"exit status of the {name} run")
    options = parser.parse_args(arguments)
    root = Path()
    checks = [
        judged("detect-secrets", detect_secrets, root, options.detect_secrets_status),
        judged("semgrep", semgrep, root, options.semgrep_status),
        judged("plugin-scanner", plugin_scanner, root, options.plugin_scanner_status),
        manifest_check(options.manifest_status),
        export_tree(root),
    ]
    print()
    for check in checks:
        if check.line:
            print(check.line)
    for check in checks:
        for item in check.stale:
            print(f"stale allowance (reported): {check.name}: {item}")
    for check in checks:
        for item in check.blocking:
            print(f"BLOCKING {check.name}: {item}")
        for item in check.failures:
            print(f"FAILURE {check.name}: {item}")
    blocking = sum(len(check.blocking) for check in checks)
    failures = sum(len(check.failures) for check in checks)
    verdict = "FAILED" if blocking or failures else "passed"
    print(f"security-scan: {verdict} for commit {options.commit} (blocking findings {blocking}, failures {failures})")
    return 1 if blocking or failures else 0


if __name__ == "__main__":
    raise SystemExit(main())
