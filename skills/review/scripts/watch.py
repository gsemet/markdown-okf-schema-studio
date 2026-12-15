# /// script
# requires-python = ">=3.11"
# dependencies = []
# ///
"""Wait until Markdown files change, then print what changed.

watch.py FILE... [--stream] [--fresh] [--delay SECONDS] [--timeout SECONDS] [--interval SECONDS]
[--state-dir DIR]

A change is reported once no watched file has changed for --delay seconds (default 3). A report
holds, for each file that changed, a `changed: <path>` line and a unified diff, or a
`deleted: <path>` line.

Without --stream (the one-shot wait), the script ends after one report, or after --timeout seconds
(default 540) with no change.
With --stream (the stream wait), it prints each report and keeps watching. It has no timeout unless
--timeout is passed, counted from the start and again from each report. A file that cannot be read
at the start is also said on stdout.

Exit 0: a change was reported (one-shot wait).
Exit 3: no change before the timeout.
Exit 2: a file cannot be read, or the arguments are wrong.
Exit 130: interrupted.

The script keeps the content it last reported for each file in the state folder, so the next
wait reports a change saved while no watcher ran.
"""

# @implements_req SwRS-MDOKFSTUDIO-REVIEW-232

from __future__ import annotations

import argparse
import difflib
import hashlib
import os
import sys
import tempfile
import time
from pathlib import Path

CHANGED, TIMED_OUT, REFUSED = 0, 3, 2
INTERRUPTED = 130
ONE_SHOT_TIMEOUT = 540.0


def state_file(state_dir: Path, path: Path) -> Path:
    """The state entry of a file: the SHA-256 hex of its resolved absolute path."""
    return state_dir / hashlib.sha256(str(path.resolve()).encode("utf-8")).hexdigest()


def write_atomic(target: Path, text: str) -> None:
    """Write `text` to `target` through a temporary file of the same folder, then a rename."""
    target.parent.mkdir(parents=True, exist_ok=True)
    handle, name = tempfile.mkstemp(dir=target.parent, prefix=".tmp-")
    try:
        with os.fdopen(handle, "wb") as out:
            out.write(text.encode("utf-8"))
        os.replace(name, target)
    except BaseException:
        Path(name).unlink(missing_ok=True)
        raise


def read_text(path: Path) -> str:
    return path.read_bytes().decode("utf-8")


def read_state(entry: Path) -> str | None:
    try:
        return read_text(entry)
    except (OSError, UnicodeDecodeError):
        return None


def signature_of(path: Path) -> tuple[int, int] | None:
    """The size and time of a file, or None when it cannot be read."""
    try:
        info = path.stat()
    except OSError:
        return None
    return (info.st_size, info.st_mtime_ns)


class Watched:
    """One watched file: its baseline, what was last seen and the stat signature of that."""

    def __init__(self, path: Path, content: str, signature: tuple[int, int] | None) -> None:
        self.path = path
        self.baseline: str | None = content
        self.seen: str | None = content
        self.signature = signature

    def stat_signature(self) -> tuple[int, int] | None:
        return signature_of(self.path)

    def poll(self) -> bool:
        """Read the file again when its size or time moved; whether what was seen changed."""
        signature = self.stat_signature()
        if signature is None:
            changed = self.seen is not None
            self.seen, self.signature = None, None
            return changed
        if signature == self.signature and self.seen is not None:
            return False
        try:
            content = read_text(self.path)
        except (OSError, UnicodeDecodeError):
            return False
        self.signature = signature
        changed = content != self.seen
        self.seen = content
        return changed

    @property
    def differs(self) -> bool:
        return self.seen != self.baseline


def parse(argv: list[str]) -> argparse.Namespace:
    parser = argparse.ArgumentParser(prog="watch.py", description=__doc__.split("\n")[0])
    parser.add_argument("files", nargs="+", metavar="FILE")
    parser.add_argument("--fresh", action="store_true", help="start from the files as they are now")
    parser.add_argument("--stream", action="store_true", help="report each change and keep watching")
    parser.add_argument("--delay", type=float, default=3.0, help="quiet seconds before a report (default 3)")
    parser.add_argument(
        "--timeout",
        type=float,
        help="seconds with no report before the script ends (default 540; none with --stream)",
    )
    parser.add_argument("--interval", type=float, default=1.0)
    parser.add_argument(
        "--state-dir",
        type=Path,
        default=Path(tempfile.gettempdir()) / "markdown-okf-schema-studio-review",
    )
    args = parser.parse_args(argv)
    if args.timeout is None and not args.stream:
        args.timeout = ONE_SHOT_TIMEOUT
    return args


def number(value: float) -> str:
    return str(int(value)) if value == int(value) else f"{value:g}"


def report(watched: list[Watched]) -> None:
    for item in watched:
        if not item.differs:
            continue
        if item.seen is None:
            print(f"deleted: {item.path}")
            continue
        print(f"changed: {item.path}")
        old = (item.baseline or "").splitlines()
        new = item.seen.splitlines()
        diff = list(difflib.unified_diff(old, new, "last report", str(item.path), n=3, lineterm=""))
        print("\n".join(diff) if diff else "(only the line endings changed)")


def run(args: argparse.Namespace) -> int:
    contents: list[tuple[Path, str, tuple[int, int] | None]] = []
    for name in args.files:
        path = Path(name)
        try:
            # The size and time before the content: a save in between moves them, so poll() reads again.
            signature = signature_of(path)
            contents.append((path, read_text(path), signature))
        except (OSError, UnicodeDecodeError) as error:
            reason = getattr(error, "strerror", None) or str(error)
            refusal = f"watch: cannot read {name}: {reason}"
            print(refusal, file=sys.stderr)
            if args.stream:
                print(refusal, flush=True)
            return REFUSED
    watched: list[Watched] = []
    for path, content, signature in contents:
        item = Watched(path, content, signature)
        entry = state_file(args.state_dir, path)
        previous = None if args.fresh else read_state(entry)
        if previous is None:
            write_atomic(entry, content)
        else:
            item.baseline = previous
        watched.append(item)

    start = time.monotonic()
    last_change = start
    while True:
        now = time.monotonic()
        if any(item.differs for item in watched) and now - last_change >= args.delay:
            report(watched)
            # Out before the state records it: a monitor reads it while the script keeps running.
            sys.stdout.flush()
            for item in watched:
                entry = state_file(args.state_dir, item.path)
                if item.seen is None:
                    entry.unlink(missing_ok=True)
                else:
                    write_atomic(entry, item.seen)
                item.baseline = item.seen
            if not args.stream:
                return CHANGED
            start = time.monotonic()
            continue
        pause = args.interval
        if args.timeout is not None:
            if now - start >= args.timeout:
                print(f"no change in {number(args.timeout)} s")
                return TIMED_OUT
            pause = min(pause, args.timeout - (now - start))
        time.sleep(max(0.0, pause))
        for item in watched:
            if item.poll():
                last_change = time.monotonic()


def main(argv: list[str]) -> int:
    for stream in (sys.stdout, sys.stderr):
        stream.reconfigure(encoding="utf-8")
    args = parse(argv)
    try:
        return run(args)
    except KeyboardInterrupt:
        return INTERRUPTED


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
