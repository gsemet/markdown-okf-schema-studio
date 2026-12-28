"""Unit tests for the Main paths check of the requirements bundle."""

from __future__ import annotations

import importlib.util
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[2]
spec = importlib.util.spec_from_file_location("check_main_paths", ROOT / "scripts/check_main_paths.py")
assert spec and spec.loader
cmp = importlib.util.module_from_spec(spec)
spec.loader.exec_module(cmp)

P = "SwRS-T"
CONFIG = """version: 1
tiers:
  StRS: {folder: strs, prefix: StRS-T}
  SwRS: {folder: swrs, prefix: SwRS-T}
"""


def req(
    tier: str,
    rid: str,
    lifecycle: str = "proposed",
    derives: list[str] | None = None,
    body: str = "",
    depends: list[str] | None = None,
    scenarios: list[str] | None = None,
) -> str:
    head = f"---\ntype: {tier}\nid: {rid}\nreq_lifecycle: {lifecycle}\n"
    if depends is not None:
        head += "depends_on:\n" + "".join(f"- {d}\n" for d in depends)
    if derives is not None:
        head += "derives_from:\n" + "".join(f"- {d}\n" for d in derives)
    if scenarios is not None:
        head += "scenarios:\n" + "".join(f"- id: {s}\n  title: p\n" for s in scenarios)
    return head + "---\n# T\n\n" + body


def section(*lines: str, heading: str = "#### Path 1: p") -> str:
    return f"### Rationale\n\nx\n\n### Main paths\n\n{heading}\n\n" + "\n".join(lines) + "\n\n<!-- okf:links:start -->\n"


def bundle(
    tmp: Path,
    strs_body: str,
    crlf: bool = False,
    depends: list[str] | None = None,
    scenarios: list[str] | None = None,
) -> Path:
    (tmp / "tiers/strs/a").mkdir(parents=True)
    (tmp / "tiers/swrs/a").mkdir(parents=True)
    (tmp / "config.yml").write_text(CONFIG, encoding="utf-8")
    files = {
        "tiers/strs/a/StRS-T-A-001.md": req(
            "StRS", "StRS-T-A-001", body=strs_body, depends=depends, scenarios=scenarios
        ),
        "tiers/strs/a/StRS-T-A-002.md": req("StRS", "StRS-T-A-002", body="no section\n"),
        "tiers/swrs/a/SwRS-T-A-001.md": req("SwRS", f"{P}-A-001", derives=["StRS-T-A-001"]),
        "tiers/swrs/a/SwRS-T-A-002.md": req("SwRS", f"{P}-A-002", "approved", ["StRS-T-A-001"]),
        "tiers/swrs/a/SwRS-T-A-003.md": req("SwRS", f"{P}-A-003", "superseded", ["StRS-T-A-001"]),
        "tiers/swrs/a/SwRS-T-A-004.md": req("SwRS", f"{P}-A-004", "deprecated", ["StRS-T-A-001"]),
        "tiers/swrs/a/SwRS-T-A-005.md": req("SwRS", f"{P}-A-005", derives=["StRS-T-A-002"]),
        "tiers/swrs/a/SwRS-T-A-006.md": req("SwRS", f"{P}-A-006", "draft", ["StRS-T-A-001", "StRS-T-A-002"]),
    }
    for name, text in files.items():
        data = text.replace("\n", "\r\n") if crlf else text
        (tmp / name).write_bytes(data.encode("utf-8"))
    return tmp


def run(
    tmp: Path,
    body: str,
    crlf: bool = False,
    depends: list[str] | None = None,
    scenarios: list[str] | None = None,
) -> tuple[list[str], int, int]:
    return cmp.check(bundle(tmp, body, crlf, depends, scenarios))


def no_steps(tmp: Path, path_id: str, at: str | None) -> str:
    """The end of the expected problem: at the line of the first line equal to `at`, else line 1."""
    path = tmp / "tiers/strs/a/StRS-T-A-001.md"
    lines = path.read_text(encoding="utf-8").split("\n")
    number = 1 if at is None else lines.index(at) + 1
    return f"/tiers/strs/a/StRS-T-A-001.md:{number}: path {path_id} has no steps in Main paths"


STEPS = ("1. Start", f"   - {P}-A-001: go", "2. End")


def test_valid_section_passes(tmp_path: Path) -> None:
    body = section("1. Start", f"   - {P}-A-001: go", f"   - Option {P}-A-006 (refusal): other", "2. End")
    assert run(tmp_path, body) == ([], 1, 2)
    assert cmp.main(["x", str(tmp_path)]) == 0


def test_path_with_a_declared_id_is_checked_like_a_numbered_path(tmp_path: Path) -> None:
    body = section("1. Start", f"   - {P}-A-001: go", f"   - Option {P}-A-006 (refusal): other", "2. End", heading="#### Path S1: p")
    assert run(tmp_path / "ok", body) == ([], 1, 2)
    bad = section(f"   - {P}-A-099: go", f"   - {P}-A-005: no", heading="#### Path S1: p")
    problems, checked, citations = run(tmp_path / "bad", bad)
    assert checked == 1 and citations == 2 and len(problems) == 2
    assert "does not exist" in problems[0] and "does not derive from StRS-T-A-001" in problems[1]


def test_unknown_id_does_not_exist(tmp_path: Path) -> None:
    problems, _, _ = run(tmp_path, section(f"   - {P}-A-099: go"))
    assert len(problems) == 1 and "does not exist" in problems[0]
    assert "/tiers/strs/a/StRS-T-A-001.md:" in problems[0]
    assert cmp.main(["x", str(tmp_path)]) == 1


def test_superseded_and_deprecated_not_active(tmp_path: Path) -> None:
    problems, _, _ = run(tmp_path, section(f"   - {P}-A-003: a", f"   - {P}-A-004: b"))
    assert [("superseded, not active" in problems[0]), ("deprecated, not active" in problems[1])] == [True, True]


def test_other_strs_does_not_derive(tmp_path: Path) -> None:
    problems, _, _ = run(tmp_path, section(f"   - {P}-A-005: a"))
    assert len(problems) == 1 and "does not derive from StRS-T-A-001" in problems[0]


def test_option_is_checked_like_a_step(tmp_path: Path) -> None:
    problems, _, _ = run(tmp_path, section(f"   - Option {P}-A-005 (nominal): a"))
    assert len(problems) == 1 and "does not derive" in problems[0]


def test_missing_section_and_outside_citation_ignored(tmp_path: Path) -> None:
    body = f"Cites {P}-A-099 before.\n\n### Main paths\n\n{P}-A-001\n\n### After\n\n{P}-A-099\n"
    assert run(tmp_path, body) == ([], 1, 1)


def test_all_problems_listed(tmp_path: Path) -> None:
    problems, _, citations = run(tmp_path, section(f"   - {P}-A-099: a", f"   - {P}-A-003: b", f"   - {P}-A-005: c"))
    assert len(problems) == 3 and citations == 3


def test_line_numbers_point_at_the_citation(tmp_path: Path) -> None:
    problems, _, _ = run(tmp_path, section(f"   - {P}-A-099: a"))
    path = tmp_path / "tiers/strs/a/StRS-T-A-001.md"
    line = next(i for i, text in enumerate(path.read_text(encoding="utf-8").split("\n"), 1) if "A-099" in text)
    assert f":{line}: " in problems[0]


def test_crlf_file_is_read_the_same(tmp_path: Path) -> None:
    body = section(f"   - {P}-A-001: go", f"   - {P}-A-099: bad")
    lf = run(tmp_path / "lf", body)
    crlf = run(tmp_path / "crlf", body, crlf=True)
    strip = lambda r: [p.split("/tiers/", 1)[1] for p in r[0]]  # noqa: E731
    assert strip(lf) == strip(crlf) and len(crlf[0]) == 1 and lf[1:] == crlf[1:]


def test_depends_on_sibling_passes(tmp_path: Path) -> None:
    assert run(tmp_path, section(f"   - {P}-A-005: shared"), depends=[f"{P}-A-005"]) == ([], 1, 1)


def test_neither_derived_nor_depended_fails_with_both_ways(tmp_path: Path) -> None:
    problems, _, _ = run(tmp_path, section(f"   - {P}-A-005: a"), depends=[f"{P}-A-001"])
    assert len(problems) == 1
    assert "does not derive from StRS-T-A-001 and is not in its depends_on" in problems[0]


def test_superseded_depends_on_fails(tmp_path: Path) -> None:
    problems, _, _ = run(tmp_path, section(f"   - {P}-A-003: a"), depends=[f"{P}-A-003"])
    assert len(problems) == 1 and "superseded, not active" in problems[0]


@pytest.mark.parametrize(
    ("body", "at"),
    [
        ("### Rationale\n\nx\n", None),
        ("### Main paths\n\n<!-- okf:links:start -->\n", "### Main paths"),
        ("### Main paths\n<!-- okf:links:start -->\n", "### Main paths"),
        (section(*STEPS, heading="#### Path S2: p"), "### Main paths"),
        (section("The reader does it.", heading="#### Path S1: p"), "#### Path S1: p"),
    ],
    ids=["no section", "empty section", "no line in section", "no heading for the path", "paragraph only"],
)
def test_declared_path_without_a_written_path_fails(
    tmp_path: Path, capsys: pytest.CaptureFixture[str], body: str, at: str | None
) -> None:
    problems, _, _ = run(tmp_path, body, scenarios=["S1"])
    assert len(problems) == 1 and problems[0].endswith(no_steps(tmp_path, "S1", at))
    assert cmp.main(["x", str(tmp_path)]) == 1
    assert capsys.readouterr().err == "main paths: 1 problem(s)\n"


@pytest.mark.parametrize(
    "lines",
    [
        ("1. Start", "2. End"),
        ("1. Start", f"   - Option {P}-A-001 (nominal): go", "2. End"),
        (f"   - {P}-A-001: go",),
        ("1. Start", f"- {P}-A-001: go", "2. End"),
    ],
    ids=["no step", "Option bullets only", "no numbered state", "unindented bullet only"],
)
def test_declared_path_without_a_state_or_a_step_fails(tmp_path: Path, lines: tuple[str, ...]) -> None:
    problems, _, _ = run(tmp_path, section(*lines, heading="#### Path S1: p"), scenarios=["S1"])
    assert len(problems) == 1 and problems[0].endswith(no_steps(tmp_path, "S1", "#### Path S1: p"))
    assert cmp.main(["x", str(tmp_path)]) == 1


def test_only_the_path_without_steps_is_reported(tmp_path: Path) -> None:
    body = section(*STEPS, "", "#### Path S2: q", "", "1. Start", "2. End", heading="#### Path S1: p")
    problems, checked, citations = run(tmp_path, body, scenarios=["S1", "S2"])
    assert (checked, citations) == (1, 1)
    assert len(problems) == 1 and problems[0].endswith(no_steps(tmp_path, "S2", "#### Path S2: q"))
    assert cmp.main(["x", str(tmp_path)]) == 1


def test_empty_path_does_not_borrow_the_steps_of_the_next_one(tmp_path: Path) -> None:
    body = section("", "#### Path S2: q", "", *STEPS, heading="#### Path S1: p")
    problems, _, _ = run(tmp_path, body, scenarios=["S1", "S2"])
    assert len(problems) == 1 and problems[0].endswith(no_steps(tmp_path, "S1", "#### Path S1: p"))
    assert cmp.main(["x", str(tmp_path)]) == 1


@pytest.mark.parametrize("crlf", [False, True], ids=["LF", "CRLF"])
def test_declared_path_with_a_state_and_a_step_passes(tmp_path: Path, crlf: bool) -> None:
    body = section(*STEPS, heading="#### Path S1: p")
    assert run(tmp_path, body, crlf=crlf, scenarios=["S1"]) == ([], 1, 1)
    assert cmp.main(["x", str(tmp_path)]) == 0
