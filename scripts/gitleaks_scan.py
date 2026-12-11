"""Run the pinned gitleaks on one scope of the security scan and write its JSON report.

Run from the repository root:

    python scripts/gitleaks_scan.py --tree out/security/tree   # the export of the committed files
    python scripts/gitleaks_scan.py --vsix <file.vsix>         # the files a VSIX installs
    python scripts/gitleaks_scan.py --embed <file.tgz>         # the files of the embed package

A VSIX is unpacked into out/security/vsix/ first, an embed package into out/security/embed/: gitleaks
reads nothing of the `.vsix` or `.tgz` file itself.
The report is out/reports/security/gitleaks-<tree|vsix|embed>.json, its paths relative to the scanned
folder, its secrets redacted. gitleaks runs with its default rules and those of
scripts/package-secret-rules.toml but with no allowance, so the report holds the allowed findings too:
scripts/security_scan_summary.py applies the allowances of .gitleaks.toml and gives the verdict.

Exit code: 0 no finding, 3 findings, any other value the scan cannot be trusted (2: no installed
gitleaks, no file to scan, a `.gitleaksignore` in the scope, or no report written).
Standard library only.
"""

from __future__ import annotations

import argparse
import platform
import shutil
import subprocess
import sys
import tarfile
import zipfile
from pathlib import Path

import install_gitleaks
from unpack_vsix import unpack

PROJECT_RULES = Path(__file__).resolve().parent / "package-secret-rules.toml"
REPORTS = Path("out/reports/security")
UNPACKED = Path("out/security/vsix")
UNPACKED_EMBED = Path("out/security/embed")
RULES_CONFIG = Path("out/security/gitleaks-rules.toml")
# Not 1, which gitleaks also returns on some errors.
FINDINGS_STATUS = 3


class ScanError(Exception):
    """The scan cannot run, or its result cannot be trusted."""


def rules_config() -> str:
    """The project's rules on top of gitleaks' default ones, with no allowance of its own."""
    return f"{PROJECT_RULES.read_text(encoding='utf-8')}\n[extend]\nuseDefault = true\n"


# @implements_req SwRS-MDOKFSTUDIO-TRUST-094
def scan(folder: Path, report: Path) -> int:
    """gitleaks on every file of `folder`; returns 0 or `FINDINGS_STATUS`, else raises or its status."""
    key = install_gitleaks.system_key(platform.system(), platform.machine())
    install_gitleaks.check(install_gitleaks.SOURCE, install_gitleaks.DESTINATION, key)
    binary = install_gitleaks.DESTINATION / install_gitleaks.binary_name(key)
    if not folder.is_dir() or not any(path.is_file() for path in folder.rglob("*")):
        raise ScanError(f"{folder.as_posix()} holds no file to scan")
    # gitleaks always reads this file of the folder it scans: it would silence findings unseen.
    if (folder / ".gitleaksignore").exists():
        raise ScanError(f"{(folder / '.gitleaksignore').as_posix()}: allowances go in .gitleaks.toml only")
    RULES_CONFIG.parent.mkdir(parents=True, exist_ok=True)
    RULES_CONFIG.write_text(rules_config(), encoding="utf-8")
    report.parent.mkdir(parents=True, exist_ok=True)
    report.unlink(missing_ok=True)
    command = [
        str(binary), "dir", ".",
        "--config", str(RULES_CONFIG.resolve()),
        "--exit-code", str(FINDINGS_STATUS),
        "--redact",
        "--ignore-gitleaks-allow",
        "--no-banner",
        "--no-color",
        "--report-format", "json",
        "--report-path", str(report.resolve()),
    ]
    # From inside the folder, so the report and the allowances name paths relative to it.
    status = subprocess.run(command, cwd=folder, check=False).returncode
    if status in (0, FINDINGS_STATUS) and not report.is_file():
        raise ScanError(f"gitleaks wrote no report {report.as_posix()}")
    return status


def unpack_embed(package: Path, folder: Path) -> int:
    """Writes the files of the `.tgz` `package` into `folder` (without the leading `package/`); returns their number."""
    if folder.exists() and any(folder.iterdir()):
        raise ValueError(f"{folder} is not empty")
    folder.mkdir(parents=True, exist_ok=True)
    with tarfile.open(package, "r:gz") as archive:
        # The "data" filter refuses a member that would leave the folder, and every link.
        archive.extractall(folder, filter="data")
    members = list((folder / "package").rglob("*")) if (folder / "package").is_dir() else []
    if not (folder / "package" / "package.json").is_file():
        raise ValueError(f"{package} holds no package/package.json: it is not an npm package")
    for member in sorted(members, key=lambda path: len(path.parts)):
        target = folder / member.relative_to(folder / "package")
        if member.is_file():
            target.parent.mkdir(parents=True, exist_ok=True)
            member.replace(target)
    shutil.rmtree(folder / "package")
    return sum(1 for path in folder.rglob("*") if path.is_file())


def main(arguments: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    scope = parser.add_mutually_exclusive_group(required=True)
    scope.add_argument("--tree", type=Path, help="the folder of the committed files")
    scope.add_argument("--vsix", type=Path, help="the VSIX to unpack and scan")
    scope.add_argument("--embed", type=Path, help="the embed package (.tgz) to unpack and scan")
    options = parser.parse_args(arguments)
    try:
        folder, name = options.tree, "tree"
        if options.vsix is not None:
            folder, name = UNPACKED, "vsix"
            (REPORTS / "gitleaks-vsix.json").unlink(missing_ok=True)
            shutil.rmtree(folder, ignore_errors=True)
            unpack(options.vsix, folder)
        if options.embed is not None:
            folder, name = UNPACKED_EMBED, "embed"
            (REPORTS / "gitleaks-embed.json").unlink(missing_ok=True)
            shutil.rmtree(folder, ignore_errors=True)
            unpack_embed(options.embed, folder)
        print(f"gitleaks_scan: {folder.as_posix()}", flush=True)
        return scan(folder, REPORTS / f"gitleaks-{name}.json")
    except (install_gitleaks.InstallError, ScanError, OSError, ValueError, zipfile.BadZipFile, tarfile.TarError) as error:
        print(f"gitleaks_scan: {error}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    sys.exit(main())
