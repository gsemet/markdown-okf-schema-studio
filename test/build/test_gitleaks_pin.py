"""The gitleaks pin, its install script, the configuration and the recipes, with no gitleaks binary.

The archives are built at run time and served from a temporary folder, because a refusal cannot be
shown with the real release. The installed binary itself is tested by test_gitleaks_binary.py, which
`just security-scan` runs.
"""

from __future__ import annotations

import hashlib
import importlib.util
import io
import json
import re
import sys
import tarfile
import tomllib
import zipfile
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[2]
spec = importlib.util.spec_from_file_location("install_gitleaks", ROOT / "scripts/install_gitleaks.py")
assert spec and spec.loader
install = importlib.util.module_from_spec(spec)
sys.modules[spec.name] = install
spec.loader.exec_module(install)

SOURCE = json.loads((ROOT / "vendor/gitleaks/SOURCE.json").read_text(encoding="utf-8"))
SYSTEMS = ("windows-x64", "linux-x64", "linux-arm64", "darwin-x64", "darwin-arm64")
CONTENT = b"the binary"


def archive_of(name: str, members: dict[str, bytes]) -> bytes:
    buffer = io.BytesIO()
    if name.endswith(".zip"):
        with zipfile.ZipFile(buffer, "w") as zipped:
            for member, content in members.items():
                zipped.writestr(member, content)
    else:
        with tarfile.open(fileobj=buffer, mode="w:gz") as tarred:
            for member, content in members.items():
                entry = tarfile.TarInfo(member)
                entry.size = len(content)
                tarred.addfile(entry, io.BytesIO(content))
    return buffer.getvalue()


def release(
    folder: Path, key: str, members: dict[str, bytes] | None = None, **changes: object
) -> tuple[Path, Path]:
    """A release of one archive served from `folder`, and its pin file; `changes` falsify the pin."""
    name = "gitleaks.zip" if key.startswith("windows") else "gitleaks.tar.gz"
    if members is None:
        members = {"README.md": b"read me", install.binary_name(key): CONTENT}
    content = archive_of(name, members)
    served = folder / "releases/download/v1.2.3"
    served.mkdir(parents=True)
    (served / name).write_bytes(content)
    pin = {"archive": name, "bytes": len(content), "sha256": hashlib.sha256(content).hexdigest(), **changes}
    source = folder / "SOURCE.json"
    source.write_text(
        json.dumps({"repository": folder.as_uri(), "tag": "v1.2.3", "binaries": {key: pin}}), encoding="utf-8"
    )
    return source, folder / "bin"


def run(source: Path, destination: Path, *arguments: str) -> int:
    return install.main(["--source", str(source), "--destination", str(destination), *arguments])


@pytest.fixture
def system(monkeypatch: pytest.MonkeyPatch):
    """Make the script run as on another system."""

    def use(name: str, machine: str) -> str:
        monkeypatch.setattr(install.platform, "system", lambda: name)
        monkeypatch.setattr(install.platform, "machine", lambda: machine)
        return install.system_key(name, machine)

    return use


# @tests_req SwRS-MDOKFSTUDIO-DELIV-033#S6
@pytest.mark.parametrize(("name", "machine"), [("Windows", "AMD64"), ("Linux", "x86_64"), ("Darwin", "arm64")])
def test_a_matching_archive_gives_its_binary_alone(tmp_path: Path, system, name: str, machine: str) -> None:
    key = system(name, machine)
    source, destination = release(tmp_path, key)
    assert run(source, destination) == 0
    assert [path.name for path in destination.iterdir()] == [install.binary_name(key)]
    assert (destination / install.binary_name(key)).read_bytes() == CONTENT


# @tests_req SwRS-MDOKFSTUDIO-DELIV-033#S6
@pytest.mark.parametrize(
    ("changes", "members", "message"),
    [
        ({"bytes": 1}, None, "bytes, 1 are pinned"),
        ({"sha256": "0" * 64}, None, "differs from the pinned"),
        ({}, {"README.md": b"read me"}, "holds no file gitleaks"),
        ({}, {"../gitleaks": CONTENT}, "would leave the destination folder"),
        ({}, {"gitleaks": CONTENT, "../outside": b"x"}, "would leave the destination folder"),
        ({}, {"/gitleaks": CONTENT}, "would leave the destination folder"),
    ],
    ids=["size", "sha256", "no member", "member outside", "another member outside", "absolute member"],
)
@pytest.mark.parametrize(("name", "machine"), [("Windows", "AMD64"), ("Linux", "x86_64")])
def test_a_wrong_archive_is_refused_and_nothing_is_written(
    tmp_path: Path, system, capsys, name: str, machine: str, changes: dict, members: dict | None, message: str
) -> None:
    key = system(name, machine)
    if members is not None:
        members = {entry.replace("gitleaks", install.binary_name(key)): data for entry, data in members.items()}
    source, destination = release(tmp_path / "release", key, members, **changes)
    assert run(source, destination) == 2
    error = capsys.readouterr().err
    assert message.replace("file gitleaks", f"file {install.binary_name(key)}") in error
    assert not destination.exists()
    assert not (tmp_path / "outside").exists()


def test_the_installed_pinned_version_downloads_nothing(
    tmp_path: Path, system, monkeypatch: pytest.MonkeyPatch, capsys
) -> None:
    key = system("Linux", "x86_64")
    source, destination = release(tmp_path, key)
    (tmp_path / "releases/download/v1.2.3/gitleaks.tar.gz").unlink()
    monkeypatch.setattr(install, "installed_version", lambda binary: "1.2.3")
    assert run(source, destination) == 0
    assert "already installed" in capsys.readouterr().out
    monkeypatch.setattr(install, "installed_version", lambda binary: "1.2.2")
    assert run(source, destination) == 2
    assert "cannot download" in capsys.readouterr().err


@pytest.mark.parametrize(("found", "message"), [(None, "is missing"), ("1.2.2", "is version 1.2.2, not 1.2.3,")])
def test_the_check_asks_for_just_dev_when_the_pinned_version_is_not_there(
    tmp_path: Path, system, monkeypatch: pytest.MonkeyPatch, capsys, found: str | None, message: str
) -> None:
    source, destination = release(tmp_path, system("Linux", "x86_64"))
    monkeypatch.setattr(install, "installed_version", lambda binary: found)
    assert run(source, destination, "--check") == 2
    error = capsys.readouterr().err
    assert message in error and "run 'just dev'" in error
    assert not destination.exists()


def not_started(*args: object, **kwargs: object) -> object:
    raise PermissionError("access is denied")


def no_answer(*args: object, **kwargs: object) -> object:
    raise install.subprocess.TimeoutExpired("gitleaks", install.VERSION_TIMEOUT_S)


def failed(*args: object, **kwargs: object) -> object:
    return install.subprocess.CompletedProcess(args, 137, stdout="", stderr="")


# @tests_req SwRS-MDOKFSTUDIO-DELIV-033#S8
@pytest.mark.parametrize(
    ("file", "run_binary", "message"),
    [
        (False, None, "gitleaks is missing in {folder}; run 'just dev'"),
        (True, not_started, "gitleaks in {folder} cannot be started: access is denied"),
        (True, no_answer, "gitleaks in {folder} gave no answer to 'gitleaks version' within 60 s"),
        (True, failed, "gitleaks in {folder} ended 'gitleaks version' with exit code 137"),
    ],
    ids=["no file", "system error", "no answer", "exit code"],
)
def test_the_check_says_why_the_binary_gives_no_version(
    tmp_path: Path, system, monkeypatch: pytest.MonkeyPatch, capsys, file: bool, run_binary, message: str
) -> None:
    key = system("Linux", "x86_64")
    source, destination = release(tmp_path, key)
    if file:
        destination.mkdir()
        (destination / install.binary_name(key)).write_bytes(CONTENT)
    if run_binary:
        monkeypatch.setattr(install.subprocess, "run", run_binary)
    assert run(source, destination, "--check") == 2
    assert capsys.readouterr().err == f"install_gitleaks: {message.format(folder=destination.as_posix())}\n"


# @tests_req SwRS-MDOKFSTUDIO-DELIV-033#S8
def test_an_installed_binary_that_does_not_run_is_downloaded_again(
    tmp_path: Path, system, monkeypatch: pytest.MonkeyPatch
) -> None:
    key = system("Linux", "x86_64")
    source, destination = release(tmp_path, key)
    destination.mkdir()
    (destination / install.binary_name(key)).write_bytes(b"broken")
    monkeypatch.setattr(install.subprocess, "run", failed)
    assert run(source, destination) == 0
    assert (destination / install.binary_name(key)).read_bytes() == CONTENT


def test_a_system_with_no_pinned_archive_is_named_with_the_file_to_edit(tmp_path: Path, system, capsys) -> None:
    source, destination = release(tmp_path, "linux-x64")
    system("FreeBSD", "riscv64")
    assert run(source, destination) == 2
    error = capsys.readouterr().err
    assert "freebsd-riscv64" in error and source.as_posix() in error
    assert not destination.exists()


# @tests_req SwRS-MDOKFSTUDIO-DELIV-033#S7
def test_the_pinned_binaries_are_the_version_of_the_vendored_rules() -> None:
    version = SOURCE["tag"].removeprefix("v")
    assert set(SOURCE["binaries"]) == set(SYSTEMS)
    for key, pin in SOURCE["binaries"].items():
        system, machine = key.split("-")
        extension = "zip" if system == "windows" else "tar.gz"
        assert pin["archive"] == f"gitleaks_{version}_{system}_{machine}.{extension}"
        assert set(pin) == {"archive", "bytes", "sha256"}
        assert pin["bytes"] > 1_000_000 and re.fullmatch(r"[0-9a-f]{64}", pin["sha256"])
    assert SOURCE["repository"] == "https://github.com/gitleaks/gitleaks"


def test_the_configuration_holds_the_rules_of_the_one_project_rules_file() -> None:
    config = tomllib.loads((ROOT / ".gitleaks.toml").read_text(encoding="utf-8"))
    rules = tomllib.loads((ROOT / "scripts/package-secret-rules.toml").read_text(encoding="utf-8"))
    assert config["rules"] == rules["rules"]
    assert config["extend"] == {"useDefault": True}
    assert set(config) == {"title", "extend", "rules", "allowlists"}
    # The scan appends [extend] to the project rules file: it must not hold one itself.
    assert set(rules) == {"title", "rules"}


def test_the_configuration_is_not_packaged() -> None:
    assert ".gitleaks.toml" in (ROOT / ".vscodeignore").read_text(encoding="utf-8").splitlines()


def recipe_of(justfile: str, header: str) -> str:
    return justfile.split(f"\n{header}")[1].split("\n\n")[0]


def test_the_security_setup_makes_the_main_environment_before_the_nested_ones() -> None:
    justfile = (ROOT / "justfile").read_text(encoding="utf-8")
    stage = recipe_of(justfile, 'dev-ci STAGE="":').split("security)")[1].split(";;")[0]
    # The package step and the gitleaks install run in .venv/, which uv refuses when it holds only
    # the nested environments.
    steps = ["{{ npm }} ci", "uv sync --no-default-groups --inexact", "just _security-envs", "just _gitleaks"]
    assert [stage.index(step) for step in steps] == sorted(stage.index(step) for step in steps)
    for header in ("dev: ", "update:"):
        assert "just _gitleaks" in recipe_of(justfile, header), header


def test_the_release_check_runs_gitleaks_on_the_vsix_it_packaged() -> None:
    justfile = (ROOT / "justfile").read_text(encoding="utf-8")
    recipe = recipe_of(justfile, "release-check:")
    assert recipe.index("{{ npm }} run package") < recipe.index("just _gitleaks-vsix")
    scan = recipe_of(justfile, "_gitleaks-vsix:")
    assert "gitleaks_scan.py --vsix out/reports/package/markdown-okf-schema-studio.vsix" in scan
    assert '--vsix-only --gitleaks-vsix-status "$status"' in scan


def test_the_security_scan_packages_the_embed_package_before_it_scans_it() -> None:
    scan = recipe_of((ROOT / "justfile").read_text(encoding="utf-8"), "security-scan:")
    assert scan.index("{{ npm }} run package:embed") < scan.index("gitleaks_scan.py --embed")
    assert '--gitleaks-embed-status "$gitleaks_embed"' in scan
