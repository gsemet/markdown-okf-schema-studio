"""Check the entries of a VSIX against the allowlist of what the package ships.

`.vscodeignore` is a deny list: a new file of the working tree ships unless a line excludes it. This check
is the other side: an entry that matches no pattern of `scripts/package-content-allowlist.txt` fails the
package step and is named. A change that ships a new file adds its pattern there.

A pattern is the full name of a zip entry. `*` stands for any characters of one path segment, `**` for any
characters, `/` included; every other character, `[` and `?` too, stands for itself. Blank lines and lines
that start with `#` are not patterns.

    python scripts/package_content_check.py --vsix out/reports/package/markdown-okf-schema-studio.vsix

Exit code: 0 every entry is on the allowlist, 1 an entry is not, 2 the VSIX or the allowlist cannot be read.
"""

from __future__ import annotations

import argparse
import re
import sys
import zipfile
from pathlib import Path

ALLOWLIST = Path(__file__).resolve().with_name("package-content-allowlist.txt")
PREFIX = "package content check:"


def read_patterns(path: Path) -> list[str]:
    lines = (line.strip() for line in path.read_text(encoding="utf-8").splitlines())
    return [line for line in lines if line and not line.startswith("#")]


def to_regex(pattern: str) -> re.Pattern[str]:
    tokens = re.split(r"(\*\*|\*)", pattern)
    return re.compile("".join({"**": ".*", "*": "[^/]*"}.get(token, re.escape(token)) for token in tokens))


# @implements_req SwRS-MDOKFSTUDIO-TRUST-095
def unexpected_entries(names: list[str], patterns: list[str]) -> list[str]:
    regexes = [to_regex(pattern) for pattern in patterns]
    return [name for name in names if not any(regex.fullmatch(name) for regex in regexes)]


def main(arguments: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Check the entries of a VSIX against the allowlist.")
    parser.add_argument("--vsix", type=Path, required=True)
    parser.add_argument("--allowlist", type=Path, default=ALLOWLIST)
    options = parser.parse_args(arguments)
    # An entry name may hold any character, whatever the encoding of the console.
    sys.stdout.reconfigure(encoding="utf-8")
    try:
        patterns = read_patterns(options.allowlist)
        with zipfile.ZipFile(options.vsix) as archive:
            names = archive.namelist()
    except (OSError, UnicodeDecodeError, zipfile.BadZipFile) as error:
        path = options.allowlist if isinstance(error, UnicodeDecodeError) else options.vsix
        print(f"{PREFIX} cannot read {getattr(error, 'filename', None) or path}: {error}", file=sys.stderr)
        return 2
    unexpected = unexpected_entries(names, patterns)
    if unexpected:
        for name in unexpected:
            print(f"{PREFIX} unexpected entry {name}")
        print(f"{PREFIX} {len(unexpected)} of {len(names)} entries on no pattern of {options.allowlist.name}")
        return 1
    print(f"{PREFIX} {len(names)} entries checked, all on the allowlist")
    return 0


if __name__ == "__main__":
    sys.exit(main())
