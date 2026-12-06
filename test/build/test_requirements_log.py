"""The requirements log's merge without a conflict: ``merge=union`` plus ``scripts/requirements_log.py``."""

from __future__ import annotations

import re
import subprocess
import sys
from pathlib import Path

import pytest
from okf_schema.validator import log_heading_findings

ROOT = Path(__file__).resolve().parents[2]
SCRIPT = ROOT / "scripts" / "requirements_log.py"
SHIPPED_LOG = ROOT / "requirements" / "tiers" / "log.md"
LOG = "requirements/tiers/log.md"
IDENTITY = ["-c", "user.name=Test", "-c", "user.email=test@example.com", "-c", "commit.gpgsign=false"]


def _git(repository: Path, *arguments: str, check: bool = True) -> subprocess.CompletedProcess[str]:
    result = subprocess.run(
        ["git", *IDENTITY, "-C", str(repository), *arguments], capture_output=True, text=True
    )
    if check:
        assert result.returncode == 0, result.stdout + result.stderr
    return result


def _normaliser(log: Path, *flags: str) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        [sys.executable, str(SCRIPT), *flags, str(log)], capture_output=True, text=True
    )


def _first_sections(count: int) -> str:
    """The title and the first ``count`` date sections of the repository's own log."""
    text = SHIPPED_LOG.read_text(encoding="utf-8")
    starts = [match.start() for match in re.finditer(r"^## \d{4}-\d{2}-\d{2}$", text, re.MULTILINE)]
    assert len(starts) > count
    return text[: starts[count]].rstrip("\n") + "\n"


def _entry(date: str, topic: str) -> str:
    return f"## {date}\n\n### {topic}\n\n- {topic}: one line.\n"


@pytest.fixture
def repository(tmp_path: Path) -> Path:
    """A scratch repository: the repository's own ``.gitattributes`` (read now, not a copy) and a log."""
    work = tmp_path / "work"
    work.mkdir()
    _git(work, "init", "--quiet", "--initial-branch=main")
    (work / ".gitattributes").write_bytes((ROOT / ".gitattributes").read_bytes())
    (work / "requirements" / "tiers").mkdir(parents=True)
    (work / LOG).write_text(_first_sections(2), encoding="utf-8", newline="\n")
    _git(work, "add", "-A")
    _git(work, "commit", "--quiet", "-m", "base")
    return work


def _insert(text: str, block: str, before: str | None) -> str:
    """Insert BLOCK before the first line ``before`` (a date heading), or after the title if None."""
    if before is None:
        index = re.search(r"^## ", text, re.MULTILINE).start()
    else:
        index = text.index(f"## {before}\n")
    return text[:index] + block + "\n" + text[index:]


def _branch(repository: Path, name: str, block: str, before: str | None = None) -> None:
    _git(repository, "checkout", "--quiet", "-b", name, "main")
    log = repository / LOG
    log.write_text(_insert(log.read_text(encoding="utf-8"), block, before), encoding="utf-8", newline="\n")
    _git(repository, "commit", "--quiet", "-am", name)


def _newest(repository: Path) -> str:
    text = (repository / LOG).read_text(encoding="utf-8")
    return re.search(r"^## (\d{4}-\d{2}-\d{2})$", text, re.MULTILINE).group(1)


def _rebase(repository: Path, branch: str, onto: str) -> None:
    result = _git(repository, "rebase", onto, branch, check=False)
    assert result.returncode == 0, result.stdout + result.stderr
    assert "<<<<<<<" not in (repository / LOG).read_text(encoding="utf-8")


def _assert_clean(repository: Path, dates: list[str]) -> None:
    log = repository / LOG
    found = re.findall(r"^## (\d{4}-\d{2}-\d{2})$", log.read_text(encoding="utf-8"), re.MULTILINE)
    assert found == sorted(set(found), reverse=True)
    for date in dates:
        assert found.count(date) == 1
    assert log_heading_findings(log) == []
    assert _normaliser(log, "--check").returncode == 0


def test_two_entries_under_the_same_new_date_rebase_without_a_conflict(repository: Path) -> None:
    newest = _newest(repository)
    _branch(repository, "a", _entry("2099-01-02", "Topic A"))
    _branch(repository, "b", _entry("2099-01-02", "Topic B"))
    _rebase(repository, "b", "a")
    result = _normaliser(repository / LOG)
    assert result.returncode == 0, result.stderr
    text = (repository / LOG).read_text(encoding="utf-8")
    assert "### Topic A" in text and "### Topic B" in text
    _assert_clean(repository, ["2099-01-02", newest])


def test_a_new_date_and_an_entry_under_the_existing_newest_date(repository: Path) -> None:
    newest = _newest(repository)
    _branch(repository, "a", _entry("2099-01-02", "Topic A"))
    _branch(repository, "b", "### Topic B\n\n- Topic B: one line.\n", None)
    # The second branch's block went above the first date heading: put it under the newest date.
    log = repository / LOG
    text = log.read_text(encoding="utf-8").replace(f"### Topic B\n\n- Topic B: one line.\n\n## {newest}\n", f"## {newest}\n\n### Topic B\n\n- Topic B: one line.\n\n")
    log.write_text(text, encoding="utf-8", newline="\n")
    _git(repository, "commit", "--quiet", "-am", "b fixed")
    _rebase(repository, "b", "a")
    result = _normaliser(log)
    assert result.returncode == 0, result.stderr
    assert "### Topic B" in log.read_text(encoding="utf-8")
    _assert_clean(repository, ["2099-01-02", newest])


def test_two_new_dates_rebased_older_first_are_put_back_in_order(repository: Path) -> None:
    older, newer = "2099-01-02", "2099-01-03"
    _branch(repository, "old", _entry(older, "Old"))
    _branch(repository, "new", _entry(newer, "New"))
    _rebase(repository, "new", "old")
    log = repository / LOG
    before = _normaliser(log, "--check")
    assert before.returncode == 1
    assert "requirements-log: line" in before.stderr and "requirements-log: FAILED" in before.stderr
    fixed = _normaliser(log)
    assert fixed.returncode == 0, fixed.stderr
    text = log.read_text(encoding="utf-8")
    assert text.index(f"## {newer}") < text.index(f"## {older}")
    _assert_clean(repository, [older, newer])


def test_the_shipped_log_passes_the_check_and_is_not_written() -> None:
    before = SHIPPED_LOG.read_bytes()
    result = _normaliser(SHIPPED_LOG, "--check")
    assert result.returncode == 0, result.stderr
    assert result.stdout.strip() == "requirements-log: passed"
    assert SHIPPED_LOG.read_bytes() == before


PREPARED = """# Update Log

## 2026-01-01

### First

- one.
## 2026-03-01

### Third

- three.

## 2026-01-01

### First again

- two.

## 2026-02-01

### Second

- second.
"""


def test_a_prepared_log_with_every_defect_is_fixed(tmp_path: Path) -> None:
    """A prepared text: the shipped log cannot hold a repeated date or an out-of-order one."""
    log = tmp_path / "log.md"
    log.write_text(PREPARED, encoding="utf-8", newline="\n")
    check = _normaliser(log, "--check")
    assert check.returncode == 1
    assert "requirements-log: line 8: a heading needs exactly one blank line before it" in check.stderr
    assert "run just requirements-update" in check.stderr
    assert "requirements-log: FAILED" in check.stderr
    assert log.read_text(encoding="utf-8") == PREPARED  # --check writes nothing

    fixed = _normaliser(log)
    assert fixed.stdout.strip() == "requirements-log: fixed 1 repeated dates, 3 moved, 1 blank lines"
    assert log.read_text(encoding="utf-8") == (
        "# Update Log\n\n"
        "## 2026-03-01\n\n### Third\n\n- three.\n\n"
        "## 2026-02-01\n\n### Second\n\n- second.\n\n"
        "## 2026-01-01\n\n### First\n\n- one.\n\n### First again\n\n- two.\n"
    )
    assert log_heading_findings(log) == []
    again = _normaliser(log)
    assert again.stdout.strip() == "requirements-log: unchanged"
    assert _normaliser(log, "--check").stdout.strip() == "requirements-log: passed"


def _crlf(text: str) -> bytes:
    """TEXT with the line endings ``okfreq retire`` writes on Windows."""
    return text.replace("\n", "\r\n").encode("utf-8")


def test_a_well_formed_crlf_log_passes_the_check_and_is_left_as_it_is(tmp_path: Path) -> None:
    log = tmp_path / "log.md"
    content = _crlf(_first_sections(2))
    log.write_bytes(content)
    check = _normaliser(log, "--check")
    assert check.returncode == 0, check.stderr
    assert check.stdout.strip() == "requirements-log: passed"
    assert _normaliser(log).stdout.strip() == "requirements-log: unchanged"
    assert log.read_bytes() == content


def test_a_faulty_crlf_log_is_fixed_with_crlf_only(tmp_path: Path) -> None:
    log = tmp_path / "log.md"
    log.write_bytes(_crlf(PREPARED))
    check = _normaliser(log, "--check")
    assert "requirements-log: line 8: a heading needs exactly one blank line before it" in check.stderr

    fixed = _normaliser(log)
    assert fixed.stdout.strip() == "requirements-log: fixed 1 repeated dates, 3 moved, 1 blank lines"
    assert log.read_bytes() == _crlf(
        "# Update Log\n\n"
        "## 2026-03-01\n\n### Third\n\n- three.\n\n"
        "## 2026-02-01\n\n### Second\n\n- second.\n\n"
        "## 2026-01-01\n\n### First\n\n- one.\n\n### First again\n\n- two.\n"
    )
    assert _normaliser(log, "--check").returncode == 0


@pytest.mark.parametrize(("ending", "line"), [("\n\n\n", 6), ("", 5)], ids=["blank-lines", "no-newline"])
def test_a_fault_at_the_end_of_the_file_is_named_and_counted(tmp_path: Path, ending: str, line: int) -> None:
    log = tmp_path / "log.md"
    good = "# Update Log\n\n## 2026-01-01\n\n- one.\n"
    log.write_bytes(_crlf(good.rstrip("\n") + ending))
    check = _normaliser(log, "--check")
    assert check.returncode == 1
    assert f"requirements-log: line {line}: the file must end with exactly one newline" in check.stderr
    fixed = _normaliser(log)
    assert fixed.stdout.strip() == "requirements-log: fixed 0 repeated dates, 0 moved, 1 blank lines"
    assert log.read_bytes() == _crlf(good)
