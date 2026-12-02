"""Run scripts/package_secret_scan.py on VSIX files written in temporary folders.

Every key and token is built at run time from pieces and a fixed hash, so no committed file holds a
literal key or token (the repository's own secret scans would flag it).
"""

from __future__ import annotations

import base64
import hashlib
import importlib.util
import re
import shutil
import subprocess
import sys
import tomllib
import zipfile
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[2]
SCRIPT = ROOT / "scripts" / "package_secret_scan.py"
VENDOR = ROOT / "vendor" / "gitleaks"


def load_module():
    spec = importlib.util.spec_from_file_location("package_secret_scan", SCRIPT)
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    sys.modules[spec.name] = module
    spec.loader.exec_module(module)
    return module


scan = load_module()


def digest_text(seed: str, length: int, alphabet: str) -> str:
    """`length` characters of a fixed hash of `seed`, in `alphabet` (base64url or base32 are above entropy 4)."""
    raw = hashlib.sha256(seed.encode()).digest()
    text = {"b64": base64.urlsafe_b64encode(raw).decode(), "b32": base64.b32encode(raw).decode().lower()}[alphabet]
    return text[:length]


def google_key() -> str:
    return "AI" + "za" + digest_text("google", 35, "b64")


def openvsx_token() -> str:
    body = re.sub(r"[^A-Za-z0-9]", "", base64.b64encode(hashlib.sha256(b"openvsx").digest() * 2).decode())[:43]
    return "ov" + "sx" + "at" + "_" + body


def azure_token() -> str:
    return digest_text("azure", 52, "b32")


def write_vsix(path: Path, entries: dict[str, bytes | str]) -> Path:
    with zipfile.ZipFile(path, "w", zipfile.ZIP_DEFLATED) as archive:
        for name, content in entries.items():
            archive.writestr(name, content)
    return path


def run(*arguments: str | Path) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        [sys.executable, "-I", str(SCRIPT), *map(str, arguments)],
        capture_output=True,
        text=True,
        encoding="utf-8",
        check=False,
    )


def finding_lines(result: subprocess.CompletedProcess[str]) -> list[str]:
    return [line for line in result.stdout.splitlines() if " in " in line and "finding(s)" not in line]


def test_the_planted_keys_are_above_the_entropy_of_their_rules() -> None:
    assert scan.shannon_entropy(google_key()[4:]) > 4
    assert scan.shannon_entropy(google_key()) > 4
    assert re.fullmatch(r"AIza[\w-]{35}", google_key())
    assert re.fullmatch(r"ovsxat_[A-Za-z0-9]{43}", openvsx_token())
    assert scan.shannon_entropy(openvsx_token()) > 3
    assert scan.shannon_entropy(azure_token()) > 3.5


# @tests_req SwRS-MDOKFSTUDIO-TRUST-093#S2
def test_a_planted_google_key_is_found_with_its_entry_and_line_and_shown_masked(tmp_path: Path) -> None:
    key = google_key()
    vsix = write_vsix(tmp_path / "planted.vsix", {"extension/out/app.js": f'const a = 1;\nconst b = 2;\nconst k = "{key}";\n'})
    result = run("--vsix", vsix)
    assert result.returncode == 1, result.stdout + result.stderr
    lines = finding_lines(result)
    assert len(lines) == 1, result.stdout
    assert re.fullmatch(
        r"package secret scan: gcp-api-key in extension/out/app\.js:3 \(entropy \d\.\d{4}\): AIz\*\*\*" + re.escape(key[-3:]),
        lines[0],
    ), lines[0]
    assert key not in result.stdout + result.stderr
    assert result.stdout.splitlines()[-1] == "package secret scan: 1 finding(s) in 1 files"


# @tests_req SwRS-MDOKFSTUDIO-TRUST-093#S1
def test_a_vsix_without_a_key_passes_and_says_how_many_files_and_rules(tmp_path: Path) -> None:
    vsix = write_vsix(tmp_path / "clean.vsix", {"extension/out/app.js": "const k = 1;\n", "extension/README.md": "hello\n"})
    result = run("--vsix", vsix)
    assert result.returncode == 0, result.stdout + result.stderr
    assert re.fullmatch(r"package secret scan: no finding in 2 files \(\d+ rules\)\n", result.stdout), result.stdout


# @tests_req SwRS-MDOKFSTUDIO-TRUST-093#S3
def test_a_key_in_a_font_entry_and_in_a_very_long_line_is_found(tmp_path: Path) -> None:
    key = google_key()
    long_line = "x" * 10000 + f'"{key}"' + "y" * 10000
    assert " " not in long_line and len(long_line) > 20000
    vsix = write_vsix(
        tmp_path / "skipped-by-registries.vsix",
        {
            "extension/fonts/face.woff2": b"wOF2\x00\x01\x02\n" + f'url("{key}")'.encode() + b"\n\x00\xff",
            "extension/out/bundle/line.js": long_line,
        },
    )
    result = run("--vsix", vsix)
    assert result.returncode == 1, result.stdout + result.stderr
    names = sorted(re.search(r" in (\S+?):\d+ ", line).group(1) for line in finding_lines(result))  # type: ignore[union-attr]
    assert names == ["extension/fonts/face.woff2", "extension/out/bundle/line.js"], result.stdout


# @tests_req SwRS-MDOKFSTUDIO-TRUST-093#S3
def test_a_suppression_marker_on_the_line_does_not_hide_the_key(tmp_path: Path) -> None:
    key = google_key()
    vsix = write_vsix(tmp_path / "marked.vsix", {"extension/out/app.js": f'const k = "{key}"; // gitleaks:allow\n'})
    result = run("--vsix", vsix)
    assert result.returncode == 1, result.stdout + result.stderr
    assert len(finding_lines(result)) == 1


# @tests_req SwRS-MDOKFSTUDIO-TRUST-093#S3
def test_a_generic_api_key_shape_is_not_a_finding(tmp_path: Path) -> None:
    value = digest_text("generic", 40, "b64")
    vsix = write_vsix(tmp_path / "generic.vsix", {"extension/out/app.js": f'api_key = "{value}"\n'})
    result = run("--vsix", vsix)
    assert result.returncode == 0, result.stdout + result.stderr


# @tests_req SwRS-MDOKFSTUDIO-TRUST-093#S2
def test_each_project_rule_finds_its_planted_token(tmp_path: Path) -> None:
    cases = {
        "openvsx-access-token": f'const planted = "{openvsx_token()}";\n',
        "vsce-azure-devops-token": f"{'VSCE' + '_PAT'}={azure_token()}\n",
    }
    for rule, content in cases.items():
        vsix = write_vsix(tmp_path / f"{rule}.vsix", {"extension/out/app.js": content})
        result = run("--vsix", vsix)
        assert result.returncode == 1, result.stdout + result.stderr
        assert [line.split(" in ")[0] for line in finding_lines(result)] == [f"package secret scan: {rule}"], result.stdout


# @tests_req SwRS-MDOKFSTUDIO-TRUST-093#S3
def test_a_changed_rules_file_stops_the_scan_with_exit_code_two(tmp_path: Path) -> None:
    vendor = tmp_path / "gitleaks"
    shutil.copytree(VENDOR, vendor)
    rules = vendor / "gitleaks.toml"
    data = bytearray(rules.read_bytes())
    data[100] ^= 0x01
    rules.write_bytes(bytes(data))
    vsix = write_vsix(tmp_path / "any.vsix", {"extension/out/app.js": "const k = 1;\n"})
    result = run("--vsix", vsix, "--vendor-dir", vendor)
    assert result.returncode == 2, result.stdout + result.stderr
    assert "sha256" in result.stderr and "gitleaks.toml" in result.stderr, result.stderr
    assert result.stdout == ""
    with pytest.raises(scan.RulesError, match="sha256"):
        scan.load_rules(vendor)


# @tests_req SwRS-MDOKFSTUDIO-TRUST-093#S1
def test_every_regex_of_the_vendored_file_compiles_and_the_rules_are_counted() -> None:
    vendored = tomllib.loads((VENDOR / "gitleaks.toml").read_text(encoding="utf-8"))
    with_regex = [rule for rule in vendored["rules"] if "regex" in rule]
    assert len(with_regex) == 221
    for rule in vendored["rules"]:
        for pattern in [rule.get("regex"), rule.get("path"), *[p for al in rule.get("allowlists", []) for p in al.get("regexes", [])]]:
            if pattern is not None:
                scan.compile_regex(pattern, rule["id"])
    for pattern in vendored["allowlist"]["regexes"]:
        scan.compile_regex(pattern, "the global allowlist")
    rules = scan.load_rules()
    # 221 with a regex, 1 on its path only, minus generic-api-key, plus the 2 project rules
    assert len(rules.rules) == 221 + 1 - 1 + 2
    assert "generic-api-key" not in {rule.id for rule in rules.rules}
    assert {"openvsx-access-token", "vsce-azure-devops-token", "gcp-api-key", "pkcs12-file"} <= {rule.id for rule in rules.rules}


# @tests_req SwRS-MDOKFSTUDIO-TRUST-093#S1
def test_the_files_list_gives_the_same_findings_as_the_vsix(tmp_path: Path) -> None:
    key = google_key()
    contents = {
        "extension/out/app.js": f'const a = 1;\nconst k = "{key}";\n',
        "extension/out/clean.js": "const b = 2;\n",
        "extension/fonts/face.woff2": b"wOF2\x00" + f'"{key}"'.encode(),
    }
    vsix = write_vsix(tmp_path / "same.vsix", contents)
    lines = []
    for name, content in contents.items():
        on_disk = tmp_path / ("disk-" + name.replace("/", "-"))
        on_disk.write_bytes(content if isinstance(content, bytes) else content.encode())
        lines.append(f"{name}\t{on_disk}")
    listing = tmp_path / "files.txt"
    listing.write_text("\n".join(lines) + "\n", encoding="utf-8")
    from_vsix = run("--vsix", vsix)
    from_list = run("--files", listing)
    assert from_vsix.returncode == from_list.returncode == 1
    assert from_vsix.stdout == from_list.stdout
    assert len(finding_lines(from_list)) == 2


# @tests_req SwRS-MDOKFSTUDIO-TRUST-093#S3
def test_an_input_the_scan_cannot_read_ends_with_exit_code_two_naming_it(tmp_path: Path) -> None:
    clean = tmp_path / "clean.js"
    clean.write_text("const b = 2;\n", encoding="utf-8")
    missing = tmp_path / "missing-file.js"
    unreadable = tmp_path / "a-folder-not-a-file"
    unreadable.mkdir()
    not_a_zip = tmp_path / "not-a-zip.vsix"
    not_a_zip.write_bytes(b"this is not a zip file\n")
    truncated = write_vsix(tmp_path / "full.vsix", {"extension/out/app.js": "const k = 1;\n" * 200})
    truncated_path = tmp_path / "truncated.vsix"
    truncated_path.write_bytes(truncated.read_bytes()[:-30])
    absent_vsix = tmp_path / "absent.vsix"
    cases = {
        "a missing file of the list": ("--files", _list(tmp_path / "missing.txt", [("extension/a.js", clean), ("extension/b.js", missing)]), missing),
        "an unreadable file of the list": ("--files", _list(tmp_path / "unreadable.txt", [("extension/a.js", unreadable)]), unreadable),
        "a missing list": ("--files", tmp_path / "no-list.txt", tmp_path / "no-list.txt"),
        "a VSIX that is not a zip": ("--vsix", not_a_zip, not_a_zip),
        "a truncated VSIX": ("--vsix", truncated_path, truncated_path),
        "a missing VSIX": ("--vsix", absent_vsix, absent_vsix),
    }
    for label, (option, target, named) in cases.items():
        result = run(option, target)
        assert result.returncode == 2, f"{label}: {result.returncode} {result.stdout}{result.stderr}"
        assert result.stdout == "", label
        assert str(named) in result.stderr, f"{label}: {result.stderr}"
        assert "Traceback" not in result.stderr, f"{label}: {result.stderr}"


def _list(path: Path, files: list[tuple[str, Path]]) -> Path:
    path.write_text("".join(f"{name}\t{disk}\n" for name, disk in files), encoding="utf-8")
    return path
