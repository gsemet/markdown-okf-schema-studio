"""The gitleaks step of the security scan on the installed binary, with keys built at run time.

Run by `just security-scan` (so by the CI job `security` and by `just preflight`), where the pinned
gitleaks is installed. Not in `just release-tests`: the jobs that run it install no gitleaks. Nothing
here skips: with no installed binary these tests fail.
"""

from __future__ import annotations

import base64
import hashlib
import json
import platform
import subprocess
import io
import sys
import tarfile
import zipfile
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "scripts"))

import gitleaks_scan  # noqa: E402
import install_gitleaks  # noqa: E402
import security_scan_summary  # noqa: E402

REPORT = Path("out/reports/security/gitleaks-vsix.json")
BUNDLE = "out/bundle/x.js"


def google_key() -> str:
    """A key in the Google API key format, from pieces and a fixed hash: no file holds it."""
    return "AI" + "za" + base64.urlsafe_b64encode(hashlib.sha256(b"google").digest()).decode()[:35]


def write_vsix(path: Path, files: dict[str, str]) -> Path:
    with zipfile.ZipFile(path, "w", zipfile.ZIP_DEFLATED) as archive:
        archive.writestr("extension/package.json", "{}")
        for name, content in files.items():
            archive.writestr(f"extension/{name}", content)
    return path


def write_tgz(path: Path, files: dict[str, str]) -> Path:
    """An npm package as `npm pack` writes it: every file under `package/`."""
    with tarfile.open(path, "w:gz") as archive:
        for name, content in {"package.json": "{}", **files}.items():
            data = content.encode("utf-8")
            member = tarfile.TarInfo(f"package/{name}")
            member.size = len(data)
            archive.addfile(member, io.BytesIO(data))
    return path


def step(folder: Path, *arguments: str | Path) -> subprocess.CompletedProcess[str]:
    """The gitleaks step as the recipe runs it, from `folder` as the repository root."""
    return subprocess.run(
        [sys.executable, str(ROOT / "scripts/gitleaks_scan.py"), *map(str, arguments)],
        cwd=folder, capture_output=True, text=True, encoding="utf-8", errors="replace", check=False,
    )


@pytest.fixture
def root(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Path:
    """A scratch repository root with the project's gitleaks configuration."""
    (tmp_path / ".gitleaks.toml").write_bytes((ROOT / ".gitleaks.toml").read_bytes())
    monkeypatch.chdir(tmp_path)
    return tmp_path


def verdict(status: int, capsys: pytest.CaptureFixture[str]) -> tuple[int, str]:
    code = security_scan_summary.main(["--vsix-only", "--gitleaks-vsix-status", str(status)])
    return code, capsys.readouterr().out


# @tests_req SwRS-MDOKFSTUDIO-TRUST-094#S1
def test_a_google_key_in_a_bundle_of_the_vsix_fails_the_scan_redacted(root: Path, capsys) -> None:
    key = google_key()
    # A `gitleaks:allow` comment silences nothing: allowances are in .gitleaks.toml only.
    vsix = write_vsix(root / "x.vsix", {BUNDLE: f'var config={{apiKey:"{key}"}}; // gitleaks:allow\n'})
    result = step(root, "--vsix", vsix)
    assert result.returncode == gitleaks_scan.FINDINGS_STATUS, result.stdout + result.stderr
    code, output = verdict(result.returncode, capsys)
    assert code == 1
    assert f"BLOCKING gitleaks (unpacked VSIX): {BUNDLE}:1: gcp-api-key, secret redacted" in output
    report = (root / REPORT).read_text(encoding="utf-8")
    assert json.loads(report)[0]["Secret"] == security_scan_summary.GITLEAKS_REDACTION
    assert key not in report + output + result.stdout + result.stderr


def test_a_vsix_with_no_key_passes(root: Path, capsys) -> None:
    result = step(root, "--vsix", write_vsix(root / "x.vsix", {BUNDLE: "var a = 1;\n"}))
    assert result.returncode == 0, result.stdout + result.stderr
    code, output = verdict(0, capsys)
    assert code == 0, output


# @tests_req SwRS-MDOKFSTUDIO-TRUST-094#S1
def test_a_google_key_in_a_chunk_of_the_embed_package_fails_the_scan_redacted(root: Path) -> None:
    key = google_key()
    package = write_tgz(root / "x.tgz", {"webStudio-AAAA.js": f'var config={{apiKey:"{key}"}};\n'})
    result = step(root, "--embed", package)
    assert result.returncode == gitleaks_scan.FINDINGS_STATUS, result.stdout + result.stderr
    report = (root / "out/reports/security/gitleaks-embed.json").read_text(encoding="utf-8")
    finding = json.loads(report)[0]
    # The files are scanned from the package root: no `package/` prefix, no folder of this machine.
    assert finding["File"] == "webStudio-AAAA.js" and finding["Secret"] == security_scan_summary.GITLEAKS_REDACTION
    assert key not in report + result.stdout + result.stderr


def test_an_embed_package_with_no_key_passes_and_one_that_is_not_a_package_is_refused(root: Path) -> None:
    result = step(root, "--embed", write_tgz(root / "x.tgz", {"index.js": "export {};\n"}))
    assert result.returncode == 0, result.stdout + result.stderr
    (root / "broken.tgz").write_bytes(b"not a tarball")
    assert step(root, "--embed", "broken.tgz").returncode == 2


def test_the_projects_own_token_rules_are_applied(root: Path) -> None:
    token = "ov" + "sx" + "at" + "_" + hashlib.sha256(b"openvsx").hexdigest()[:43]
    result = step(root, "--vsix", write_vsix(root / "x.vsix", {BUNDLE: f"token = {token}\n"}))
    assert result.returncode == gitleaks_scan.FINDINGS_STATUS, result.stdout + result.stderr
    assert "openvsx-access-token" in [f["RuleID"] for f in json.loads((root / REPORT).read_text(encoding="utf-8"))]


def test_a_scope_with_no_file_or_with_an_ignore_file_is_refused(root: Path) -> None:
    (root / "empty").mkdir()
    result = step(root, "--tree", "empty")
    assert result.returncode == 2 and "holds no file to scan" in result.stderr
    (root / "empty/.gitleaksignore").write_text("x\n", encoding="utf-8")
    result = step(root, "--tree", "empty")
    assert result.returncode == 2 and "allowances go in .gitleaks.toml only" in result.stderr
    # The vsix file itself is never what gitleaks reads: it is unpacked, or refused.
    (root / "broken.vsix").write_bytes(b"not a zip")
    assert step(root, "--vsix", "broken.vsix").returncode == 2


def test_gitleaks_reads_the_configuration_as_the_summary_does(root: Path) -> None:
    """With .gitleaks.toml itself, gitleaks allows an allowed finding and still finds a key."""
    folder = root / "scope"
    (folder / "out/bundle").mkdir(parents=True)
    # A value that only `generic-api-key` finds, at the path an allowance names, then elsewhere.
    value = hashlib.sha256(b"generic").hexdigest()[:32]
    (folder / "out/bundle/plantumlPreview.js").write_text(f'api_key = "{value}"\n', encoding="utf-8")
    binary = install_gitleaks.DESTINATION / install_gitleaks.binary_name(
        install_gitleaks.system_key(platform.system(), platform.machine())
    )

    def with_the_config() -> int:
        command = [str(binary), "dir", ".", "--config", str(ROOT / ".gitleaks.toml"), "--exit-code", "3", "--redact"]
        return subprocess.run(command, cwd=folder, capture_output=True, check=False).returncode

    assert gitleaks_scan.scan(folder, root / REPORT) == gitleaks_scan.FINDINGS_STATUS
    assert with_the_config() == 0
    (folder / "out/bundle/other.js").write_text(f'api_key = "{value}"\n', encoding="utf-8")
    assert with_the_config() == 3
