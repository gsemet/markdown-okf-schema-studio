"""The security scan: the verdict of its summary (scripts/security_scan_summary.py) on prepared reports,
and its environments in the justfile and CI job. The workflow helpers are those of test_workflows.py."""

from __future__ import annotations

import importlib.util
import json
import re
import sys
from pathlib import Path

import pytest
from test_workflows import ATTEMPT_SUFFIX, _ci_jobs, _needs, _recipe

ROOT = Path(__file__).resolve().parents[2]
spec = importlib.util.spec_from_file_location("security_scan_summary", ROOT / "scripts/security_scan_summary.py")
assert spec and spec.loader
summary = importlib.util.module_from_spec(spec)
sys.modules[spec.name] = summary
spec.loader.exec_module(summary)

REPORTS = Path("out/reports/security")
CHECK = Path("out/reports/check")
EXPORT = Path("out/security/tree")
POINTER = "version https://git-lfs.github.com/spec/v1\n"
COMMIT = "the-exported-commit"
KIND = "Hex High Entropy String"
DIGEST = "a" * 40
CODE_RULE = "DANGEROUS_DYNAMIC_EXECUTION"
OTHER_RULE = "ANOTHER_RULE"
KEY_RULE = "gcp-api-key"
SHOWN = "a-value"
BUNDLE = "out/bundle/x.js"
BUNDLE_PATTERN = r"^out/bundle/x\.js$"


def write(root: Path, path: Path, content: object) -> None:
    target = root / path
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(content if isinstance(content, str) else json.dumps(content), encoding="utf-8")


def secrets(*entries: tuple[str, int, bool | None]) -> dict:
    """A detect-secrets report or baseline: one entry per (path, line, audit answer)."""
    results: dict[str, list[dict]] = {}
    for path, line, audit in entries:
        entry = {"type": KIND, "filename": path, "hashed_secret": DIGEST, "line_number": line}
        if audit is not None:
            entry["is_secret"] = audit
        results.setdefault(path, []).append(entry)
    return {"version": "1.5.0", "results": results}


def semgrep_report(*results: tuple[str, str], scanned: int = 3, errors: tuple[dict, ...] = ()) -> dict:
    """A semgrep report: one result per (severity, path)."""
    return {
        "version": "1.187.0",
        "results": [
            {"check_id": "semgrep.a-rule", "path": path, "start": {"line": 7}, "extra": {"severity": severity}}
            for severity, path in results
        ],
        "errors": list(errors),
        "paths": {"scanned": [f"file-{number}" for number in range(scanned)]},
    }


def finding(path: str, severity: str = "high", rule: str = CODE_RULE, line: int | None = None) -> dict:
    return {"ruleId": rule, "severity": severity, "filePath": path, "lineNumber": line, "description": path}


def scanner_report(*findings: dict) -> dict:
    return {"tool_version": "3.61.0", "findings": list(findings)}


def allowance(path: str, rule: str = CODE_RULE) -> dict:
    return {"file": path, "rule": rule, "reason": "A deliberate line of a test."}


def gitleaks_config(*allowed: tuple[str, str], extra: str = "") -> str:
    """A .gitleaks.toml: one allowance per (path pattern, rule)."""
    tables = "".join(
        f"[[allowlists]]\ndescription = 'Not a secret.'\ntargetRules = ['{rule}']\npaths = ['{pattern}']\n"
        for pattern, rule in allowed
    )
    return f"[extend]\nuseDefault = true\n{tables}{extra}"


def leak(path: str, rule: str = KEY_RULE, line: int = 5, secret: str = "REDACTED") -> dict:
    return {"RuleID": rule, "File": path, "StartLine": line, "Secret": secret}


STATUSES = ("detect-secrets", "semgrep", "plugin-scanner", "manifest", "gitleaks-tree", "gitleaks-vsix",
            "gitleaks-embed", "gitleaks-tests", "package")


@pytest.fixture
def scan(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Path:
    """A repository root holding the reports of a scan that found nothing."""
    write(tmp_path, REPORTS / "detect-secrets.json", secrets())
    write(tmp_path, REPORTS / "detect-secrets-allowed.json", secrets())
    write(tmp_path, REPORTS / "semgrep.json", semgrep_report())
    write(tmp_path, REPORTS / "plugin-scanner.json", scanner_report())
    write(tmp_path, EXPORT / ".plugin-scanner-allowed.json", {"allowed": []})
    write(tmp_path, EXPORT / "images/logo.png", POINTER)
    write(tmp_path, REPORTS / "gitleaks-tree.json", [])
    write(tmp_path, REPORTS / "gitleaks-vsix.json", [])
    write(tmp_path, REPORTS / "gitleaks-embed.json", [])
    write(tmp_path, EXPORT / ".gitleaks.toml", gitleaks_config())
    monkeypatch.chdir(tmp_path)
    return tmp_path


@pytest.fixture
def judge(capsys: pytest.CaptureFixture[str]):
    """Run the summary; return its exit status and what it printed."""

    def run(**statuses: int) -> tuple[int, str]:
        arguments = ["--commit", COMMIT]
        for name in STATUSES:
            arguments += [f"--{name}-status", str(statuses.get(name.replace("-", "_"), 0))]
        code = summary.main(arguments)
        return code, capsys.readouterr().out

    return run


def test_empty_reports_pass_with_one_line_per_tool_and_the_commit(scan: Path, judge) -> None:
    code, output = judge()
    assert code == 0, output
    assert "detect-secrets 1.5.0: 0 high (new 0, allowed 0, stale allowances 0)" in output
    assert "semgrep 1.187.0: 0 ERROR, 0 WARNING, 0 INFO; 3 files scanned" in output
    assert (
        "plugin-scanner 3.61.0: 0 critical, 0 high, 0 medium, 0 low, 0 info (new 0, allowed 0, stale allowances 0)"
        in output
    )
    assert "gitleaks: 0 findings in committed files, 0 allowed" in output
    assert "gitleaks: 0 findings in unpacked VSIX, 0 allowed" in output
    assert "gitleaks: 0 findings in unpacked embed package, 0 allowed" in output
    assert "gitleaks binary check: passed" in output
    assert "plugin manifest check: passed" in output
    assert f"security-scan: passed for commit {COMMIT} (blocking findings 0, failures 0)" in output


@pytest.mark.parametrize(
    ("tool", "report"),
    [
        ("detect-secrets", "detect-secrets.json"),
        ("detect-secrets", "detect-secrets-allowed.json"),
        ("semgrep", "semgrep.json"),
        ("plugin-scanner", "plugin-scanner.json"),
    ],
)
def test_a_missing_report_fails(scan: Path, judge, tool: str, report: str) -> None:
    (scan / REPORTS / report).unlink()
    code, output = judge()
    assert code == 1
    assert f"{tool}: no result" in output
    assert f"FAILURE {tool}: cannot read out/reports/security/{report}" in output
    # The other tools are still reported.
    assert output.count("no result") == 1 and "plugin manifest check: passed" in output


@pytest.mark.parametrize("report", ["detect-secrets.json", "semgrep.json", "plugin-scanner.json"])
@pytest.mark.parametrize("content", ["", "not JSON", "{}", "[]"])
def test_an_unreadable_report_fails(scan: Path, judge, report: str, content: str) -> None:
    write(scan, REPORTS / report, content)
    code, output = judge()
    assert code == 1 and "FAILURE" in output, output


@pytest.mark.parametrize("tool", ["detect_secrets", "semgrep", "plugin_scanner"])
def test_a_tool_that_exits_non_zero_fails_even_with_a_clean_report(scan: Path, judge, tool: str) -> None:
    code, output = judge(**{tool: 2})
    assert code == 1
    assert f"FAILURE {tool.replace('_', '-')}: exited with status 2" in output


def test_a_secret_that_the_baseline_does_not_list_blocks(scan: Path, judge) -> None:
    write(scan, REPORTS / "detect-secrets.json", secrets(("test\\a.ts", 4, None)))
    code, output = judge()
    assert code == 1
    assert f"BLOCKING detect-secrets: test/a.ts:4: {KIND} (not allowed)" in output
    assert "1 high (new 1, allowed 0, stale allowances 0)" in output


def test_a_listed_entry_without_an_audit_answer_is_not_allowed(scan: Path, judge) -> None:
    write(scan, REPORTS / "detect-secrets.json", secrets(("a.ts", 4, None)))
    write(scan, REPORTS / "detect-secrets-allowed.json", secrets(("a.ts", 4, None)))
    code, output = judge()
    assert code == 1 and "(not allowed)" in output


@pytest.mark.parametrize("line", [4, 90], ids=["same line", "moved line"])
def test_an_allowed_secret_passes_whatever_the_separators_and_the_line(scan: Path, judge, line: int) -> None:
    write(scan, REPORTS / "detect-secrets.json", secrets(("test\\core\\a.ts", line, False)))
    write(scan, REPORTS / "detect-secrets-allowed.json", secrets(("test/core/a.ts", 4, False)))
    code, output = judge()
    assert code == 0, output
    assert "1 high (new 0, allowed 1, stale allowances 0)" in output


def test_an_allowance_does_not_cover_the_same_secret_in_another_file(scan: Path, judge) -> None:
    write(scan, REPORTS / "detect-secrets.json", secrets(("b.ts", 4, None)))
    write(scan, REPORTS / "detect-secrets-allowed.json", secrets(("a.ts", 4, False)))
    code, output = judge()
    assert code == 1
    assert "BLOCKING detect-secrets: b.ts:4" in output
    assert f"stale allowance (reported): detect-secrets: a.ts: {KIND}" in output


@pytest.mark.parametrize("found", [True, False], ids=["still found", "no longer found"])
def test_an_entry_audited_as_a_secret_blocks(scan: Path, judge, found: bool) -> None:
    if found:
        write(scan, REPORTS / "detect-secrets.json", secrets(("a.ts", 4, True)))
    write(scan, REPORTS / "detect-secrets-allowed.json", secrets(("a.ts", 4, True)))
    code, output = judge()
    assert code == 1
    assert output.count(f"BLOCKING detect-secrets: a.ts:4: {KIND} (audited as a secret)") == 1
    assert "blocking findings 1" in output


def test_a_stale_secret_allowance_is_printed_and_does_not_block(scan: Path, judge) -> None:
    write(scan, REPORTS / "detect-secrets-allowed.json", secrets(("a.ts", 4, False)))
    code, output = judge()
    assert code == 0, output
    assert f"stale allowance (reported): detect-secrets: a.ts: {KIND}" in output


def test_a_semgrep_error_blocks(scan: Path, judge) -> None:
    write(scan, REPORTS / "semgrep.json", semgrep_report(("ERROR", "test\\a.ts")))
    code, output = judge()
    assert code == 1
    assert "BLOCKING semgrep: test/a.ts:7: semgrep.a-rule" in output


def test_semgrep_warnings_and_infos_are_reported_only(scan: Path, judge) -> None:
    write(scan, REPORTS / "semgrep.json", semgrep_report(("WARNING", "a.ts"), ("INFO", "b.ts")))
    code, output = judge()
    assert code == 0, output
    assert "0 ERROR, 1 WARNING, 1 INFO; 3 files scanned" in output


def test_semgrep_that_scanned_no_file_fails(scan: Path, judge) -> None:
    write(scan, REPORTS / "semgrep.json", semgrep_report(scanned=0))
    code, output = judge()
    assert code == 1
    assert "FAILURE semgrep: scanned no file" in output


def test_a_semgrep_scan_error_fails_and_a_scan_warning_is_counted(scan: Path, judge) -> None:
    warning = {"level": "warn", "message": "partly parsed"}
    write(scan, REPORTS / "semgrep.json", semgrep_report(errors=(warning,)))
    code, output = judge()
    assert code == 0 and "3 files scanned, scan warnings: 1" in output, output
    error = {"level": "error", "message": "a rule does not parse"}
    write(scan, REPORTS / "semgrep.json", semgrep_report(errors=(warning, error)))
    code, output = judge()
    assert code == 1 and "FAILURE semgrep: scan error: a rule does not parse" in output


@pytest.mark.parametrize("severity", ["high", "critical"])
def test_a_high_or_critical_finding_that_is_not_allowed_blocks(scan: Path, judge, severity: str) -> None:
    write(scan, REPORTS / "plugin-scanner.json", scanner_report(finding("a.mjs", severity, line=3)))
    code, output = judge()
    assert code == 1
    assert f"BLOCKING plugin-scanner: a.mjs:3: {CODE_RULE} ({severity})" in output


def test_medium_low_and_info_findings_are_reported_only(scan: Path, judge) -> None:
    findings = [finding(f"{severity}.md", severity) for severity in ("medium", "low", "info")]
    write(scan, REPORTS / "plugin-scanner.json", scanner_report(*findings))
    code, output = judge()
    assert code == 0, output
    assert "0 critical, 0 high, 1 medium, 1 low, 1 info (new 3, allowed 0, stale allowances 0)" in output


@pytest.mark.parametrize("path", ["test/page/a.ts", "test\\page\\a.ts"], ids=["slashes", "backslashes"])
@pytest.mark.parametrize("line", [None, 12], ids=["no line", "a line"])
def test_an_allowed_finding_passes_by_file_and_rule(scan: Path, judge, path: str, line: int | None) -> None:
    write(scan, REPORTS / "plugin-scanner.json", scanner_report(finding(path, line=line)))
    write(scan, EXPORT / ".plugin-scanner-allowed.json", {"allowed": [allowance("test/page/a.ts")]})
    code, output = judge()
    assert code == 0, output
    assert "1 high, 0 medium, 0 low, 0 info (new 0, allowed 1, stale allowances 0)" in output


def test_a_finding_without_a_line_that_is_not_allowed_blocks(scan: Path, judge) -> None:
    write(scan, REPORTS / "plugin-scanner.json", scanner_report(finding("test\\page\\b.ts")))
    write(scan, EXPORT / ".plugin-scanner-allowed.json", {"allowed": [allowance("test/page/a.ts")]})
    code, output = judge()
    assert code == 1
    assert f"BLOCKING plugin-scanner: test/page/b.ts: {CODE_RULE} (high)" in output


def test_an_allowed_file_with_another_rule_blocks(scan: Path, judge) -> None:
    write(scan, REPORTS / "plugin-scanner.json", scanner_report(finding("a.mjs", rule=OTHER_RULE)))
    write(scan, EXPORT / ".plugin-scanner-allowed.json", {"allowed": [allowance("a.mjs")]})
    code, output = judge()
    assert code == 1
    assert f"BLOCKING plugin-scanner: a.mjs: {OTHER_RULE} (high)" in output
    assert f"stale allowance (reported): plugin-scanner: a.mjs: {CODE_RULE}" in output


def test_a_stale_scanner_allowance_is_printed_and_does_not_block(scan: Path, judge) -> None:
    write(scan, EXPORT / ".plugin-scanner-allowed.json", {"allowed": [allowance("gone.mjs")]})
    code, output = judge()
    assert code == 0, output
    assert f"stale allowance (reported): plugin-scanner: gone.mjs: {CODE_RULE}" in output
    assert "(new 0, allowed 0, stale allowances 1)" in output


def test_identical_findings_count_once(scan: Path, judge) -> None:
    write(scan, REPORTS / "plugin-scanner.json", scanner_report(finding("a.mjs"), finding("a.mjs")))
    code, output = judge()
    assert code == 1
    assert "0 critical, 1 high" in output and "blocking findings 1" in output


@pytest.mark.parametrize(
    "content",
    [
        "not JSON",
        [],
        {},
        {"allowed": {}},
        {"allowed": [], "ignored": []},
        {"allowed": ["a.mjs"]},
        {"allowed": [{"file": "a.mjs", "rule": CODE_RULE}]},
        {"allowed": [{**allowance("a.mjs"), "reason": ""}]},
        {"allowed": [{**allowance("a.mjs"), "reason": 3}]},
        {"allowed": [{**allowance("a.mjs"), "line": "3"}]},
    ],
    ids=[
        "not JSON", "a list", "no list", "not a list", "extra top key", "not an object", "no reason",
        "empty reason", "reason not a text", "extra key",
    ],
)
def test_a_malformed_allowance_file_fails(scan: Path, judge, content: object) -> None:
    write(scan, EXPORT / ".plugin-scanner-allowed.json", content)
    code, output = judge()
    assert code == 1
    assert "FAILURE plugin-scanner: out/security/tree/.plugin-scanner-allowed.json" in output


def test_a_missing_allowance_file_fails(scan: Path, judge) -> None:
    (scan / EXPORT / ".plugin-scanner-allowed.json").unlink()
    code, output = judge()
    assert code == 1
    assert "FAILURE plugin-scanner: cannot read out/security/tree/.plugin-scanner-allowed.json" in output


@pytest.mark.parametrize("content", ["the picture itself", None], ids=["its content", "absent"])
def test_an_export_without_the_lfs_pointer_fails(scan: Path, judge, content: str | None) -> None:
    logo = scan / EXPORT / "images/logo.png"
    if content is None:
        logo.unlink()
    else:
        logo.write_text(content, encoding="utf-8")
    code, output = judge()
    assert code == 1
    assert "FAILURE export: out/security/tree/images/logo.png is not a Git LFS pointer text" in output


def test_an_environment_inside_the_export_fails(scan: Path, judge) -> None:
    (scan / EXPORT / ".venv").mkdir()
    code, output = judge()
    assert code == 1
    assert "FAILURE export: out/security/tree/.venv exists" in output


def test_a_failed_manifest_check_fails_and_is_named(scan: Path, judge) -> None:
    code, output = judge(manifest=1)
    assert code == 1
    assert "plugin manifest check: FAILED" in output
    assert "FAILURE manifest check: test/build/test_plugin_manifests.py failed (exit status 1)" in output
    assert f"security-scan: FAILED for commit {COMMIT} (blocking findings 0, failures 1)" in output


# @tests_req SwRS-MDOKFSTUDIO-DELIV-033#S2
def test_a_gitleaks_finding_that_is_not_allowed_blocks_with_the_secret_redacted(scan: Path, judge) -> None:
    write(scan, REPORTS / "gitleaks-vsix.json", [leak("out\\bundle\\x.js")])
    code, output = judge(gitleaks_vsix=3)
    assert code == 1
    assert f"BLOCKING gitleaks (unpacked VSIX): {BUNDLE}:5: {KEY_RULE}, secret redacted" in output
    assert "gitleaks: 1 findings in unpacked VSIX, 0 allowed" in output


# @tests_req SwRS-MDOKFSTUDIO-DELIV-033#S3
def test_a_gitleaks_finding_allowed_by_file_and_rule_passes(scan: Path, judge) -> None:
    write(scan, REPORTS / "gitleaks-vsix.json", [leak(BUNDLE), leak(BUNDLE, line=9)])
    write(scan, EXPORT / ".gitleaks.toml", gitleaks_config((BUNDLE_PATTERN, KEY_RULE)))
    code, output = judge(gitleaks_vsix=3)
    assert code == 0, output
    assert "gitleaks: 2 findings in unpacked VSIX, 2 allowed" in output


@pytest.mark.parametrize(
    ("path", "rule"), [("out/bundle/y.js", KEY_RULE), (BUNDLE, "generic-api-key")], ids=["another file", "another rule"]
)
def test_a_gitleaks_allowance_covers_its_file_and_rule_only(scan: Path, judge, path: str, rule: str) -> None:
    write(scan, REPORTS / "gitleaks-vsix.json", [leak(BUNDLE), leak(path, rule)])
    write(scan, EXPORT / ".gitleaks.toml", gitleaks_config((BUNDLE_PATTERN, KEY_RULE)))
    code, output = judge(gitleaks_vsix=3)
    assert code == 1
    assert f"BLOCKING gitleaks (unpacked VSIX): {path}:5: {rule}" in output
    assert "blocking findings 1" in output


# @tests_req SwRS-MDOKFSTUDIO-DELIV-033#S4
def test_a_gitleaks_allowance_that_no_finding_uses_fails(scan: Path, judge) -> None:
    write(scan, EXPORT / ".gitleaks.toml", gitleaks_config((BUNDLE_PATTERN, KEY_RULE)))
    code, output = judge()
    assert code == 1
    assert f"FAILURE gitleaks: stale allowance: {BUNDLE_PATTERN}: {KEY_RULE}" in output


# @tests_req SwRS-MDOKFSTUDIO-DELIV-033#S5
@pytest.mark.parametrize("scope", ["tree", "vsix", "embed"])
def test_a_missing_gitleaks_report_fails(scan: Path, judge, scope: str) -> None:
    (scan / REPORTS / f"gitleaks-{scope}.json").unlink()
    code, output = judge()
    assert code == 1
    assert "gitleaks: no result in" in output and f"gitleaks-{scope}.json" in output


# @tests_req SwRS-MDOKFSTUDIO-DELIV-033#S5
@pytest.mark.parametrize("status", [1, 2, 126])
@pytest.mark.parametrize("scope", ["tree", "vsix", "embed"])
def test_a_gitleaks_status_other_than_findings_fails(scan: Path, judge, scope: str, status: int) -> None:
    code, output = judge(**{f"gitleaks_{scope}": status})
    assert code == 1
    assert f"exited with status {status}" in output


# @tests_req SwRS-MDOKFSTUDIO-DELIV-033#S5
def test_a_secret_in_the_embed_package_blocks(scan: Path, judge) -> None:
    write(scan, REPORTS / "gitleaks-embed.json", [leak("index.js")])
    code, output = judge(gitleaks_embed=3)
    assert code == 1
    assert f"BLOCKING gitleaks (unpacked embed package): index.js:5: {KEY_RULE}, secret redacted" in output


@pytest.mark.parametrize(
    ("report", "status", "message"),
    [
        ([], 3, "exited with the status of findings and reported none"),
        ([leak(BUNDLE)], 0, "exited with status 0 and reported findings"),
        ([leak(BUNDLE, secret=SHOWN)], 3, "holds a secret that is not redacted"),
        ({}, 0, "is not a list of findings"),
        ([{"RuleID": KEY_RULE}], 3, "'File'"),
    ],
    ids=["no finding", "findings with status 0", "not redacted", "not a list", "no file"],
)
def test_a_gitleaks_report_that_cannot_be_trusted_fails(
    scan: Path, judge, report: object, status: int, message: str
) -> None:
    write(scan, REPORTS / "gitleaks-vsix.json", report)
    write(scan, EXPORT / ".gitleaks.toml", gitleaks_config((BUNDLE_PATTERN, KEY_RULE)) if report else gitleaks_config())
    code, output = judge(gitleaks_vsix=status)
    assert code == 1
    assert message in output and SHOWN not in output


@pytest.mark.parametrize(
    "content",
    [
        "not TOML [",
        "[extend]\nuseDefault = false\n",
        gitleaks_config(extra="[allowlist]\npaths = ['^a$']\n"),
        gitleaks_config(extra="[[allowlists]]\ndescription = 'x'\ntargetRules = ['r']\n"),
        gitleaks_config(extra="[[allowlists]]\ndescription = ''\ntargetRules = ['r']\npaths = ['^a$']\n"),
        gitleaks_config(extra="[[allowlists]]\ndescription = 'x'\ntargetRules = []\npaths = ['^a$']\n"),
        gitleaks_config(extra="[[allowlists]]\ndescription = 'x'\ntargetRules = ['r']\npaths = ['a']\n"),
        gitleaks_config(extra="[[allowlists]]\ndescription = 'x'\ntargetRules = ['r']\npaths = ['^a$|b']\n"),
        gitleaks_config(
            extra="[[allowlists]]\ndescription = 'x'\ntargetRules = ['r']\npaths = ['^a$']\nregexes = ['.']\n"
        ),
        gitleaks_config(extra="[[rules]]\nid = 'r'\n[[rules.allowlists]]\npaths = ['^a$']\n"),
    ],
    ids=[
        "not TOML", "no default rules", "a global allowlist", "no paths", "no reason", "no rule",
        "not anchored", "an alternative", "another key", "an allowance in a rule",
    ],
)
def test_a_gitleaks_configuration_the_summary_cannot_apply_fails(scan: Path, judge, content: str) -> None:
    write(scan, EXPORT / ".gitleaks.toml", content)
    code, output = judge()
    assert code == 1
    assert "gitleaks: no result" in output and "FAILURE gitleaks: " in output


@pytest.mark.parametrize(("name", "message"), [
    ("package", "FAILURE package: `npm run package` failed (exit status 1)"),
    ("gitleaks_tests", "FAILURE gitleaks check: test/build/test_gitleaks_binary.py failed (exit status 1)"),
])
def test_a_failed_package_or_binary_test_fails(scan: Path, judge, name: str, message: str) -> None:
    code, output = judge(**{name: 1})
    assert code == 1 and message in output


def test_the_vsix_alone_is_judged_with_the_checkout_allowances_and_no_stale_one(
    scan: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    arguments = ["--vsix-only", "--gitleaks-vsix-status", "3"]
    unused = ("^only-in-the-committed-files$", KEY_RULE)
    write(scan, Path(".gitleaks.toml"), gitleaks_config((BUNDLE_PATTERN, KEY_RULE), unused))
    write(scan, REPORTS / "gitleaks-vsix.json", [leak(BUNDLE)])
    assert summary.main(arguments) == 0
    assert "gitleaks VSIX scan: passed (blocking findings 0, failures 0)" in capsys.readouterr().out
    write(scan, REPORTS / "gitleaks-vsix.json", [leak(BUNDLE), leak("out/bundle/y.js")])
    assert summary.main(arguments) == 1
    assert "gitleaks VSIX scan: FAILED (blocking findings 1, failures 0)" in capsys.readouterr().out


@pytest.mark.parametrize("arguments", [[], ["--vsix-only"], ["--gitleaks-vsix-status", "0"]])
def test_a_missing_status_is_refused(scan: Path, arguments: list[str]) -> None:
    with pytest.raises(SystemExit) as refused:
        summary.main(arguments)
    assert refused.value.code == 2


# --- the detect-secrets scan of the working tree alone (`just check-secrets`) ------------------------


@pytest.fixture
def working_tree(scan: Path, capsys: pytest.CaptureFixture[str]):
    """Run the summary on the reports of `just check-secrets`: the tracked files, then the untracked ones."""
    write(scan, CHECK / "detect-secrets-allowed.json", secrets())
    write(scan, CHECK / "detect-secrets.json", secrets())

    def run(*extra_reports: str, status: int = 0) -> tuple[int, str]:
        arguments = ["--detect-secrets-only", "--detect-secrets-status", str(status)]
        arguments += ["--detect-secrets-allowed", (CHECK / "detect-secrets-allowed.json").as_posix()]
        for name in ("detect-secrets.json", *extra_reports):
            arguments += ["--detect-secrets-report", (CHECK / name).as_posix()]
        code = summary.main(arguments)
        return code, capsys.readouterr().out

    return run


# @tests_req SwRS-MDOKFSTUDIO-DELIV-046#S1
def test_the_working_tree_with_no_finding_passes_with_the_summary_line(working_tree) -> None:
    code, output = working_tree()
    assert code == 0, output
    assert "detect-secrets 1.5.0: 0 high (new 0, allowed 0, stale allowances 0)" in output
    assert "check-secrets: passed (blocking findings 0, failures 0)" in output
    # The other tools of the full scan are not judged here.
    assert "semgrep" not in output and "gitleaks" not in output


# @tests_req SwRS-MDOKFSTUDIO-DELIV-046#S2
def test_a_working_tree_finding_that_the_baseline_does_not_allow_blocks(working_tree, scan: Path) -> None:
    write(scan, CHECK / "detect-secrets.json", secrets(("test\\a.ts", 4, None)))
    code, output = working_tree()
    assert code == 1
    assert f"BLOCKING detect-secrets: test/a.ts:4: {KIND} (not allowed)" in output
    assert "check-secrets: FAILED (blocking findings 1, failures 0)" in output


# @tests_req SwRS-MDOKFSTUDIO-DELIV-046#S2
def test_a_finding_found_only_in_the_untracked_files_report_blocks(working_tree, scan: Path) -> None:
    write(scan, CHECK / "detect-secrets-untracked-1.json", secrets(("test/new.ts", 9, None)))
    code, output = working_tree("detect-secrets-untracked-1.json")
    assert code == 1
    assert f"BLOCKING detect-secrets: test/new.ts:9: {KIND} (not allowed)" in output
    assert "1 high (new 1, allowed 0, stale allowances 0)" in output


# @tests_req SwRS-MDOKFSTUDIO-DELIV-046#S3
def test_a_working_tree_finding_allowed_as_not_a_secret_passes_in_either_report(working_tree, scan: Path) -> None:
    write(scan, CHECK / "detect-secrets-allowed.json", secrets(("a.ts", 4, False), ("test/new.ts", 9, False)))
    write(scan, CHECK / "detect-secrets.json", secrets(("a.ts", 90, False)))
    write(scan, CHECK / "detect-secrets-untracked-1.json", secrets(("test\\new.ts", 9, None)))
    code, output = working_tree("detect-secrets-untracked-1.json")
    assert code == 0, output
    assert "2 high (new 0, allowed 2, stale allowances 0)" in output


# @tests_req SwRS-MDOKFSTUDIO-DELIV-046#S4
def test_a_working_tree_allowance_that_no_finding_uses_is_reported_and_does_not_block(working_tree, scan: Path) -> None:
    write(scan, CHECK / "detect-secrets-allowed.json", secrets(("a.ts", 4, False)))
    code, output = working_tree()
    assert code == 0, output
    assert f"stale allowance (reported): detect-secrets: a.ts: {KIND}" in output
    assert "stale allowances 1" in output


# @tests_req SwRS-MDOKFSTUDIO-DELIV-046#S2
@pytest.mark.parametrize("report", ["detect-secrets.json", "detect-secrets-untracked-1.json", "detect-secrets-allowed.json"])
def test_a_missing_working_tree_report_fails(working_tree, scan: Path, report: str) -> None:
    write(scan, CHECK / "detect-secrets-untracked-1.json", secrets())
    (scan / CHECK / report).unlink()
    code, output = working_tree("detect-secrets-untracked-1.json")
    assert code == 1
    assert f"FAILURE detect-secrets: cannot read {(CHECK / report).as_posix()}" in output
    assert "check-secrets: FAILED" in output


# @tests_req SwRS-MDOKFSTUDIO-DELIV-046#S2
def test_a_detect_secrets_status_other_than_zero_fails_even_with_a_clean_report(working_tree) -> None:
    code, output = working_tree(status=2)
    assert code == 1
    assert "FAILURE detect-secrets: exited with status 2" in output
    assert "check-secrets: FAILED (blocking findings 0, failures 1)" in output


# @tests_req SwRS-MDOKFSTUDIO-DELIV-046#S2
@pytest.mark.parametrize(
    "arguments",
    [
        ["--detect-secrets-only"],
        ["--detect-secrets-only", "--detect-secrets-status", "0", "--detect-secrets-allowed", "a.json"],
        ["--detect-secrets-only", "--detect-secrets-status", "0", "--detect-secrets-report", "a.json"],
        ["--detect-secrets-only", "--vsix-only", "--gitleaks-vsix-status", "0"],
    ],
)
def test_the_working_tree_mode_refuses_missing_options(scan: Path, arguments: list[str]) -> None:
    with pytest.raises(SystemExit) as refused:
        summary.main(arguments)
    assert refused.value.code == 2


# The two dependency groups of the security scan, each alone in its environment under .venv/: their
# pins conflict, and a syncing `uv run` of the main environment would swap their packages.
SCAN_GROUPS = ("security", "plugin-scanner")


def _environment_split_problems(justfile: str) -> list[str]:
    """Every line of a justfile that puts a scan group in the main environment, or that syncs or
    runs for the scan outside the two nested environments."""
    commands = [line.strip() for line in justfile.splitlines() if not line.strip().startswith("#")]
    problems = [
        f"adds a scan group to an environment: {command}"
        for command in commands
        if re.search(r"\buv (sync|run)\b", command)
        and re.search(rf"--group[ =]({'|'.join(SCAN_GROUPS)})(?![\w-])", command)
    ]
    for command in commands:
        for group in re.findall(rf"--only-group[ =]({'|'.join(SCAN_GROUPS)})(?![\w-])", command):
            if f'UV_PROJECT_ENVIRONMENT="$root/.venv/{group}" uv ' not in command:
                problems.append(f"does not set the environment of {group}: {command}")
    environment = rf'UV_PROJECT_ENVIRONMENT="\$root/\.venv/({"|".join(SCAN_GROUPS)})" uv run --no-sync --project "\$root" '
    for line in _recipe(justfile, "security-scan:").splitlines():
        command = line.strip()
        if not command.startswith("#") and len(re.findall(r"\buv run\b", command)) != len(re.findall(environment, command)):
            problems.append(f"runs outside the scan environments: {command}")
    return problems


def test_the_scan_groups_never_enter_the_main_environment() -> None:
    justfile = (ROOT / "justfile").read_text()
    assert _environment_split_problems(justfile) == []
    for group in SCAN_GROUPS:
        assert f'UV_PROJECT_ENVIRONMENT="$root/.venv/{group}" uv sync --only-group {group}\n' in justfile
    # detect-secrets, semgrep, plugin-scanner, the gitleaks pin check, its three scopes and its binary
    # test, the manifest check and the summary.
    assert len(re.findall(r"\buv run\b", _recipe(justfile, "security-scan:"))) == 10
    for header in ("dev: ", 'dev-ci STAGE="":', "update:"):
        assert "just _security-envs" in _recipe(justfile, header), header
    assert "uv sync --group" not in _recipe(justfile, "_security-envs:")


@pytest.mark.parametrize(
    "line",
    [
        "uv sync --group docs --group security",
        "uv run --no-sync --group plugin-scanner plugin-scanner --version",
        "uv sync --only-group security",
        'UV_PROJECT_ENVIRONMENT="$root/.venv/security" uv sync --only-group plugin-scanner',
    ],
)
def test_a_justfile_that_mixes_the_scan_environments_is_refused(line: str) -> None:
    justfile = f"{(ROOT / 'justfile').read_text()}\nmixed:\n    {line}\n"
    problems = _environment_split_problems(justfile)
    assert len(problems) == 1 and problems[0].endswith(line), problems


def test_a_scan_command_outside_the_scan_environments_is_refused() -> None:
    shipped = (ROOT / "justfile").read_text()
    prefix = 'UV_PROJECT_ENVIRONMENT="$root/.venv/security" uv run --no-sync --project "$root" pytest'
    assert prefix in shipped
    problems = _environment_split_problems(shipped.replace(prefix, "uv run --no-sync pytest", 1))
    assert len(problems) == 1 and problems[0].startswith("runs outside the scan environments"), problems


def test_the_security_job_runs_the_scan_alone_and_gates_the_checks() -> None:
    jobs = _ci_jobs()
    job = jobs["security"]
    assert job["runs-on"] == "ubuntu-latest"
    assert job["permissions"] == {"contents": "read"}
    assert job["timeout-minutes"] == 15
    assert "needs" not in job and "if" not in job, "the scan runs on every pull request and push"
    steps = job["steps"]
    # Two targets; the other commands fetch the Git LFS files the VSIX packs.
    assert [s["run"] for s in steps if "run" in s] == [
        "git lfs pull", "git lfs fsck", "just dev-ci security", "just ci-security"]
    assert [s["uses"].split("@")[0] for s in steps if "uses" in s] == [
        "actions/checkout", "actions/setup-node", "astral-sh/setup-uv", "extractions/setup-just",
        "actions/upload-artifact"]
    assert steps[0]["with"] == {"lfs": True}, "the VSIX packs the content of the LFS files"
    upload = steps[-1]
    assert upload["if"] == "always()"
    assert upload["with"]["name"] == "reports-security" + ATTEMPT_SUFFIX
    assert upload["with"]["path"] == "out/reports/security/"
    assert "security" in _needs(jobs["checks"])
    recipe = _recipe((ROOT / "justfile").read_text(), "ci-security:")
    assert recipe.index("just security-scan") < recipe.index("ci-security: passed") < recipe.index("ci-security: FAILED")
