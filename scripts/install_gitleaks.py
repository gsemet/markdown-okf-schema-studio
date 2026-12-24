"""Install the pinned gitleaks binary of the security scan into .venv/gitleaks/bin/.

`vendor/gitleaks/SOURCE.json` pins the version (its `tag`, the tag of the vendored rules) and, under
`binaries`, the official release archive of each system with its size and sha256. The archive of
this system is downloaded from the release, refused unless size and sha256 match, and only its
gitleaks member is written. Nothing is downloaded when the installed binary already reports the
pinned version.

    python scripts/install_gitleaks.py            # install
    python scripts/install_gitleaks.py --check    # only check what is installed

Exit code: 0 the pinned gitleaks is installed, 2 it is not (nothing is written then).
Standard library only.
"""

from __future__ import annotations

import argparse
import hashlib
import io
import json
import os
import platform
import subprocess
import sys
import tarfile
import urllib.request
import zipfile
from pathlib import Path, PurePosixPath

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / "vendor" / "gitleaks" / "SOURCE.json"
DESTINATION = ROOT / ".venv" / "gitleaks" / "bin"
SYSTEMS = {"Windows": "windows", "Linux": "linux", "Darwin": "darwin"}
MACHINES = {"amd64": "x64", "x86_64": "x64", "arm64": "arm64", "aarch64": "arm64"}
VERSION_TIMEOUT_S = 60


class InstallError(Exception):
    """The pinned gitleaks cannot be installed or is not the installed one."""


def system_key(system: str, machine: str) -> str:
    """The key of a system under `binaries`, such as `linux-x64`."""
    return f"{SYSTEMS.get(system, system.lower())}-{MACHINES.get(machine.lower(), machine.lower())}"


def binary_name(key: str) -> str:
    return "gitleaks.exe" if key.startswith("windows-") else "gitleaks"


def pinned(source: Path, key: str) -> tuple[str, str, dict]:
    """The version, the download address and the pin of the archive of the system `key`."""
    try:
        data = json.loads(source.read_text(encoding="utf-8"))
        repository, tag, binaries = data["repository"], data["tag"], data["binaries"]
        if key not in binaries:
            raise InstallError(
                f"no gitleaks archive is pinned for the system {key}; add it to {source.as_posix()} (binaries)"
            )
        pin = binaries[key]
        url = f"{repository}/releases/download/{tag}/{pin['archive']}"
        pin = {"archive": str(pin["archive"]), "bytes": int(pin["bytes"]), "sha256": str(pin["sha256"])}
    except (OSError, ValueError, KeyError, TypeError) as error:
        raise InstallError(f"{source.as_posix()}: cannot read the pin: {error!r}") from error
    return tag.removeprefix("v"), url, pin


# @implements_req SwRS-MDOKFSTUDIO-DELIV-033
def installed_version(binary: Path) -> str | None:
    """What `gitleaks version` prints, or None when there is no binary file.

    A binary that is there and gives no version raises `InstallError`, which says why.
    """
    if not binary.is_file():
        return None
    where = f"gitleaks in {binary.parent.as_posix()}"
    try:
        result = subprocess.run(
            [str(binary), "version"], capture_output=True, text=True, timeout=VERSION_TIMEOUT_S, check=False
        )
    except subprocess.TimeoutExpired as error:
        raise InstallError(f"{where} gave no answer to 'gitleaks version' within {VERSION_TIMEOUT_S} s") from error
    except OSError as error:
        raise InstallError(f"{where} cannot be started: {error}") from error
    if result.returncode != 0:
        raise InstallError(f"{where} ended 'gitleaks version' with exit code {result.returncode}")
    return result.stdout.strip()


def check_download(content: bytes, pin: dict) -> None:
    if len(content) != pin["bytes"]:
        raise InstallError(f"{pin['archive']}: {len(content)} bytes, {pin['bytes']} are pinned")
    digest = hashlib.sha256(content).hexdigest()
    if digest != pin["sha256"]:
        raise InstallError(f"{pin['archive']}: sha256 {digest} differs from the pinned {pin['sha256']}")


def leaves_folder(name: str) -> bool:
    path = PurePosixPath(name.replace("\\", "/"))
    return path.is_absolute() or ".." in path.parts or ":" in name


def member(content: bytes, archive: str, name: str) -> bytes:
    """The bytes of the file `name` at the root of the archive; nothing else is read."""
    try:
        if archive.endswith(".zip"):
            with zipfile.ZipFile(io.BytesIO(content)) as zipped:
                names = zipped.namelist()
                refuse_escapes(archive, names)
                if name in names:
                    return zipped.read(name)
        else:
            with tarfile.open(fileobj=io.BytesIO(content), mode="r:gz") as tarred:
                refuse_escapes(archive, tarred.getnames())
                for entry in tarred.getmembers():
                    if entry.name == name and entry.isfile():
                        handle = tarred.extractfile(entry)
                        assert handle is not None
                        return handle.read()
    except (OSError, EOFError, zipfile.BadZipFile, tarfile.TarError) as error:
        raise InstallError(f"{archive}: cannot be read as an archive: {error}") from error
    raise InstallError(f"{archive}: holds no file {name}")


def refuse_escapes(archive: str, names: list[str]) -> None:
    for name in names:
        if leaves_folder(name):
            raise InstallError(f"{archive}: the member {name!r} would leave the destination folder")


# @implements_req SwRS-MDOKFSTUDIO-DELIV-033
def install(source: Path, destination: Path, key: str) -> str:
    """Make `destination` hold the pinned gitleaks of the system `key`; says what it did."""
    version, url, pin = pinned(source, key)
    binary = destination / binary_name(key)
    try:
        found = installed_version(binary)
    except InstallError:
        found = None  # A binary that does not run is downloaded again.
    if found == version:
        return f"gitleaks {version} already installed in {destination.as_posix()}"
    try:
        with urllib.request.urlopen(url, timeout=60) as response:
            content = response.read()
    except (OSError, ValueError) as error:
        raise InstallError(f"cannot download {url}: {error}") from error
    check_download(content, pin)
    data = member(content, pin["archive"], binary.name)
    destination.mkdir(parents=True, exist_ok=True)
    partial = destination / f"{binary.name}.partial"
    partial.write_bytes(data)
    partial.chmod(0o755)
    os.replace(partial, binary)
    return f"gitleaks {version} installed in {destination.as_posix()} from {pin['archive']}"


def check(source: Path, destination: Path, key: str) -> str:
    """The pinned version, when the installed binary reports it."""
    version = pinned(source, key)[0]
    binary = destination / binary_name(key)
    found = installed_version(binary)
    if found != version:
        what = "is missing" if found is None else f"is version {found}, not {version},"
        raise InstallError(f"gitleaks {what} in {destination.as_posix()}; run 'just dev'")
    return f"gitleaks {version} installed in {destination.as_posix()}"


def main(arguments: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--check", action="store_true", help="download nothing, check the installed binary")
    parser.add_argument("--source", type=Path, default=SOURCE, help="the file that pins the archives")
    parser.add_argument("--destination", type=Path, default=DESTINATION, help="the folder of the binary")
    options = parser.parse_args(arguments)
    key = system_key(platform.system(), platform.machine())
    try:
        action = check if options.check else install
        print(action(options.source, options.destination, key))
    except (InstallError, OSError) as error:
        print(f"install_gitleaks: {error}", file=sys.stderr)
        return 2
    return 0


if __name__ == "__main__":
    sys.exit(main())
