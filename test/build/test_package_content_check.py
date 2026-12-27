"""Run scripts/package_content_check.py on VSIX files written in temporary folders."""

from __future__ import annotations

import re
import subprocess
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SCRIPT = ROOT / "scripts" / "package_content_check.py"
ALLOWLIST = ROOT / "scripts" / "package-content-allowlist.txt"

def entries_of_the_allowlist() -> list[str]:
    """One entry per pattern of the allowlist, each wildcard filled in (`**` with a nested path)."""
    lines = (line.strip() for line in ALLOWLIST.read_text(encoding="utf-8").splitlines())
    patterns = [line for line in lines if line and not line.startswith("#")]
    return [pattern.replace("**", "nested/entry.bin").replace("*", "entry") for pattern in patterns]


SHIPPED = entries_of_the_allowlist()


def write_vsix(path: Path, names: list[str]) -> Path:
    with zipfile.ZipFile(path, "w") as archive:
        for name in names:
            archive.writestr(name, "content")
    return path


def check(vsix: Path, *arguments: str) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        [sys.executable, "-I", str(SCRIPT), "--vsix", str(vsix), *arguments],
        capture_output=True, text=True, encoding="utf-8",
    )


# @tests_req SwRS-MDOKFSTUDIO-DELIV-034#S1
def test_entries_on_the_allowlist_pass(tmp_path: Path) -> None:
    result = check(write_vsix(tmp_path / "shipped.vsix", SHIPPED))
    assert result.returncode == 0, result.stdout + result.stderr
    assert result.stdout == f"package content check: {len(SHIPPED)} entries checked, all on the allowlist\n"


# @tests_req SwRS-MDOKFSTUDIO-DELIV-034#S2
def test_an_entry_outside_the_build_output_is_refused_and_named(tmp_path: Path) -> None:
    extra = "extension/notes/draft.md"
    result = check(write_vsix(tmp_path / "extra.vsix", [*SHIPPED, extra]))
    assert result.returncode == 1, result.stdout + result.stderr
    assert result.stdout.splitlines() == [
        f"package content check: unexpected entry {extra}",
        f"package content check: 1 of {len(SHIPPED) + 1} entries on no pattern of {ALLOWLIST.name}",
    ]


# @tests_req SwRS-MDOKFSTUDIO-DELIV-034#S2
def test_a_star_stays_inside_its_folder_and_every_other_character_is_literal(tmp_path: Path) -> None:
    refused = [
        "extension/docs/user/private/notes.md",
        "extension/images/readme/old/preview.png",
        "C.xml",
        "extension/package.json.bak",
        "extension/Package.json",
    ]
    result = check(write_vsix(tmp_path / "near.vsix", refused))
    assert result.returncode == 1, result.stdout + result.stderr
    assert result.stdout.splitlines()[:-1] == [f"package content check: unexpected entry {name}" for name in refused]


# @tests_req SwRS-MDOKFSTUDIO-DELIV-034#S3
def test_an_input_the_check_cannot_read_exits_2(tmp_path: Path) -> None:
    broken = tmp_path / "broken.vsix"
    broken.write_bytes(b"not a zip")
    shipped = write_vsix(tmp_path / "shipped.vsix", SHIPPED)
    for result in (
        check(broken),
        check(tmp_path / "missing.vsix"),
        check(shipped, "--allowlist", str(tmp_path / "missing.txt")),
    ):
        assert result.returncode == 2, result.stdout + result.stderr
        assert result.stderr.startswith("package content check: cannot read ")


def test_the_system_package_cache_of_dev_ci_is_left_out_of_the_vsix() -> None:
    """`just dev-ci plantuml` keeps apt archives in the checkout, where vsce would package them."""
    justfile = (ROOT / "justfile").read_text(encoding="utf-8")
    folders = re.findall(r"^\s*archives=([^\s/]+)/\S*$", justfile, re.MULTILINE)
    assert folders, "the justfile no longer keeps package archives in the checkout"
    ignored = (ROOT / ".vscodeignore").read_text(encoding="utf-8").splitlines()
    for folder in folders:
        assert f"{folder}/**" in ignored, f".vscodeignore does not leave {folder}/ out of the VSIX"
