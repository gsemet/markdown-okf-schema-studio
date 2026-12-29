"""Unit tests for the scenario coverage check of the requirements bundle."""

from __future__ import annotations

import importlib.util
import json
import re
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[2]
spec = importlib.util.spec_from_file_location("check_scenario_coverage", ROOT / "scripts/check_scenario_coverage.py")
assert spec and spec.loader
csc = importlib.util.module_from_spec(spec)
spec.loader.exec_module(csc)

STRICT = "linked-swrs-and-acceptance-paths"


def config(root: Path, mode: str = STRICT) -> None:
    root.mkdir(parents=True, exist_ok=True)
    (root / "config.yml").write_text(
        f"tiers:\n  StRS: {{folder: strs}}\n  SwRS: {{folder: swrs}}\nstrs_test_coverage_mode: {mode}\n",
        encoding="utf-8",
    )
    for tier in ("strs", "swrs"):
        (root / "tiers" / tier / "x").mkdir(parents=True, exist_ok=True)
        for reserved in ("index.md", "log.md"):
            (root / "tiers" / tier / "x" / reserved).write_text("# No requirement\n", encoding="utf-8")


def requirement(
    root: Path, identifier: str, scenarios: tuple[str, ...] = (), lifecycle: str = "proposed", extra: str = ""
) -> str:
    """Write one requirement and return the path of its file as the check prints it."""
    tier = "strs" if identifier.startswith("StRS") else "swrs"
    path = root / "tiers" / tier / "x" / f"{identifier}.md"
    declared = "".join(f"- id: {scenario}\n  title: Case\n" for scenario in scenarios)
    head = f"scenarios:\n{declared}" if scenarios else ""
    path.write_text(f"---\nid: {identifier}\nreq_lifecycle: {lifecycle}\n{extra}{head}---\n\n# T\n", encoding="utf-8")
    return path.as_posix()


def trace(root: Path, *markers: tuple[str, str, str]) -> Path:
    """A trace file holding one scenario marker for each (verb, requirement ID, scenario ID)."""
    path = root / "trace.json"
    held = [{"marker": verb, "id": identifier, "fragment": fragment, "file": "test/a.test.ts", "line": 1} for verb, identifier, fragment in markers]
    path.write_text(json.dumps({"scenario_markers": held}), encoding="utf-8")
    return path


def walked(identifier: str, *paths: str) -> list[tuple[str, str, str]]:
    return [(verb, identifier, path) for verb in ("tests", "accepts") for path in paths]


def run(root: Path, markers: Path, capsys: pytest.CaptureFixture[str]) -> tuple[int, list[str], list[str]]:
    status = csc.main(["check", str(root), str(markers)])
    out, err = capsys.readouterr()
    return status, out.splitlines(), err.splitlines()


# @tests_req SwRS-MDOKFSTUDIO-DELIV-053#S1
def test_a_bundle_with_everything_marked_passes(tmp_path: Path, capsys: pytest.CaptureFixture[str]) -> None:
    config(tmp_path)
    requirement(tmp_path, "StRS-T-001", ("S1", "S2"))
    requirement(tmp_path, "StRS-T-002", ("S1",), lifecycle="draft")
    requirement(tmp_path, "StRS-T-003", ("S1",), lifecycle="deprecated")
    requirement(tmp_path, "SwRS-T-001", ("S1", "S2", "S3"), lifecycle="approved")
    requirement(tmp_path, "SwRS-T-002", ("S1",), lifecycle="superseded")
    markers = trace(
        tmp_path,
        *walked("StRS-T-001", "S1", "S2"),
        *walked("StRS-T-002", "S1"),
        *[("tests", "SwRS-T-001", scenario) for scenario in ("S1", "S2", "S3")],
    )
    assert run(tmp_path, markers, capsys) == (
        0,
        ["scenario coverage: 2 use cases, 3 paths tested and accepted, 0 waived; 3 scenarios tested"],
        [],
    )


# @tests_req SwRS-MDOKFSTUDIO-DELIV-053#S2
def test_a_path_with_no_test_is_refused(tmp_path: Path, capsys: pytest.CaptureFixture[str]) -> None:
    config(tmp_path)
    file = requirement(tmp_path, "StRS-T-001", ("S1", "S2", "S3"))
    accepted = [("accepts", "StRS-T-001", path) for path in ("S1", "S2", "S3")]
    markers = trace(tmp_path, *accepted, ("tests", "StRS-T-001", "S2"), ("tests", "StRS-T-009", "S1"))
    assert run(tmp_path, markers, capsys) == (1, [f'{file}: StRS-T-001: paths with no "Tested by": S1, S3'], [])


# @tests_req SwRS-MDOKFSTUDIO-DELIV-053#S3
def test_a_path_with_no_acceptance_is_refused(tmp_path: Path, capsys: pytest.CaptureFixture[str]) -> None:
    config(tmp_path)
    file = requirement(tmp_path, "StRS-T-001", ("S1", "S2"))
    markers = trace(tmp_path, ("tests", "StRS-T-001", "S1"), ("tests", "StRS-T-001", "S2"), ("accepts", "StRS-T-001", "S1"))
    assert run(tmp_path, markers, capsys) == (1, [f'{file}: StRS-T-001: paths with no "Accepted by": S2'], [])


def test_the_two_columns_of_a_use_case_are_two_lines(tmp_path: Path, capsys: pytest.CaptureFixture[str]) -> None:
    config(tmp_path)
    file = requirement(tmp_path, "StRS-T-001", ("S1",))
    assert run(tmp_path, trace(tmp_path), capsys) == (
        1,
        [f'{file}: StRS-T-001: paths with no "Tested by": S1', f'{file}: StRS-T-001: paths with no "Accepted by": S1'],
        [],
    )


# @tests_req SwRS-MDOKFSTUDIO-DELIV-053#S4
def test_a_scenario_with_no_test_is_refused(tmp_path: Path, capsys: pytest.CaptureFixture[str]) -> None:
    config(tmp_path)
    file = requirement(tmp_path, "SwRS-T-001", ("S1", "S2", "S3", "S4"))
    # An acceptance marker is not a test of a behaviour, and a marker of another requirement does not count.
    markers = trace(tmp_path, ("tests", "SwRS-T-001", "S1"), ("tests", "SwRS-T-001", "S3"), ("accepts", "SwRS-T-001", "S2"), ("tests", "SwRS-T-002", "S4"))
    assert run(tmp_path, markers, capsys) == (1, [f"{file}: SwRS-T-001: scenarios with no test: S2, S4"], [])


# @tests_req SwRS-MDOKFSTUDIO-DELIV-053#S5
def test_a_waived_use_case_and_an_exempt_behaviour_pass(tmp_path: Path, capsys: pytest.CaptureFixture[str]) -> None:
    config(tmp_path)
    requirement(tmp_path, "StRS-T-001", ("S1", "S2"), extra='acceptance_exemption: true\nacceptance_exemption_reason: "No bench."\n')
    requirement(tmp_path, "StRS-T-002", ("S1",))
    requirement(tmp_path, "SwRS-T-001", ("S1",), extra='annotation_exemption: true\nexemption_reason: "Nothing to mark."\n')
    requirement(tmp_path, "SwRS-T-002", ("S1",))
    markers = trace(tmp_path, *walked("StRS-T-002", "S1"), ("tests", "SwRS-T-002", "S1"))
    assert run(tmp_path, markers, capsys) == (
        0,
        ["scenario coverage: 2 use cases, 1 paths tested and accepted, 1 waived; 1 scenarios tested"],
        [],
    )


# @tests_req SwRS-MDOKFSTUDIO-DELIV-053#S6
@pytest.mark.parametrize("reason", ["", '""', '"   "'])
def test_a_waiver_or_an_exemption_with_a_blank_reason_does_not_count(
    tmp_path: Path, capsys: pytest.CaptureFixture[str], reason: str
) -> None:
    config(tmp_path)
    use_case = requirement(tmp_path, "StRS-T-001", ("S1",), extra=f"acceptance_exemption: true\nacceptance_exemption_reason: {reason}\n")
    behaviour = requirement(tmp_path, "SwRS-T-001", ("S1",), extra=f"annotation_exemption: true\nexemption_reason: {reason}\n")
    assert run(tmp_path, trace(tmp_path), capsys) == (
        1,
        [
            f'{use_case}: StRS-T-001: paths with no "Tested by": S1',
            f'{use_case}: StRS-T-001: paths with no "Accepted by": S1',
            f"{behaviour}: SwRS-T-001: scenarios with no test: S1",
        ],
        [],
    )


def test_a_reason_without_the_flag_waives_nothing(tmp_path: Path, capsys: pytest.CaptureFixture[str]) -> None:
    config(tmp_path)
    requirement(tmp_path, "SwRS-T-001", ("S1",), extra='annotation_exemption: false\nexemption_reason: "Nothing to mark."\n')
    requirement(tmp_path, "StRS-T-001", ("S1",), extra='acceptance_exemption_reason: "No bench."\n')
    status, out, _ = run(tmp_path, trace(tmp_path), capsys)
    assert (status, len(out)) == (1, 3)


# @tests_req SwRS-MDOKFSTUDIO-DELIV-053#S7
def test_a_use_case_with_no_declared_path_is_refused_waived_or_not(tmp_path: Path, capsys: pytest.CaptureFixture[str]) -> None:
    config(tmp_path)
    first = requirement(tmp_path, "StRS-T-001")
    second = requirement(tmp_path, "StRS-T-002", extra='acceptance_exemption: true\nacceptance_exemption_reason: "No bench."\n')
    assert run(tmp_path, trace(tmp_path), capsys) == (
        1,
        [f"{first}: StRS-T-001: no scenarios: declared", f"{second}: StRS-T-002: no scenarios: declared"],
        [],
    )


def unjudged(root: Path, markers: Path, capsys: pytest.CaptureFixture[str]) -> str:
    """The one line of a run that cannot judge."""
    status, out, err = run(root, markers, capsys)
    assert (status, out, len(err)) == (2, [], 1), (status, out, err)
    return err[0]


# @tests_req SwRS-MDOKFSTUDIO-DELIV-053#S8
def test_another_coverage_mode_is_not_judged(tmp_path: Path, capsys: pytest.CaptureFixture[str]) -> None:
    config(tmp_path, "linked-swrs-and-validation-test")
    assert "linked-swrs-and-validation-test, not linked-swrs-and-acceptance-paths" in unjudged(tmp_path, trace(tmp_path), capsys)


# @tests_req SwRS-MDOKFSTUDIO-DELIV-053#S8
@pytest.mark.parametrize("content", [None, "", "not json", "[]", "{}", '{"scenario_markers": [{"id": "x"}]}', '{"scenario_markers": 3}'])
def test_a_trace_that_is_missing_or_broken_is_not_judged(tmp_path: Path, capsys: pytest.CaptureFixture[str], content: str | None) -> None:
    config(tmp_path)
    path = tmp_path / "trace.json"
    if content is not None:
        path.write_text(content, encoding="utf-8")
    assert "trace.json" in unjudged(tmp_path, path, capsys)


# @tests_req SwRS-MDOKFSTUDIO-DELIV-053#S8
def test_a_bundle_that_cannot_be_read_is_not_judged(tmp_path: Path, capsys: pytest.CaptureFixture[str]) -> None:
    markers = trace(tmp_path)
    assert "config.yml" in unjudged(tmp_path / "absent", markers, capsys)
    bundle = tmp_path / "bundle"
    config(bundle)
    (bundle / "tiers" / "strs" / "x" / "StRS-T-001.md").write_text("---\nid: [\n---\n", encoding="utf-8")
    assert "not valid YAML" in unjudged(bundle, markers, capsys)


# @tests_req SwRS-MDOKFSTUDIO-DELIV-053#S8
@pytest.mark.parametrize(
    "content",
    [
        "---\nid: SwRS-T-001\nscenarios:\n- id: S1\n",  # never closed
        "\n---\nid: SwRS-T-001\n---\n",  # does not open with the frontmatter
        "# T\n",
        "---\n---\n",
        "---\n- id: SwRS-T-001\n---\n",  # not a mapping
        "---\nid: SwRS-T-001\nreviewed: 2026-13-45\n---\n",  # a date that does not exist
    ],
)
def test_a_requirement_file_that_cannot_be_read_is_not_judged(
    tmp_path: Path, capsys: pytest.CaptureFixture[str], content: str
) -> None:
    config(tmp_path)
    path = tmp_path / "tiers" / "swrs" / "x" / "SwRS-T-001.md"
    path.write_text(content, encoding="utf-8")
    assert path.as_posix() in unjudged(tmp_path, trace(tmp_path), capsys)


def test_a_requirement_file_with_a_byte_order_mark_is_judged(tmp_path: Path, capsys: pytest.CaptureFixture[str]) -> None:
    config(tmp_path)
    file = requirement(tmp_path, "SwRS-T-001", ("S1",))
    Path(file).write_bytes(b"\xef\xbb\xbf" + Path(file).read_bytes())
    assert run(tmp_path, trace(tmp_path), capsys) == (1, [f"{file}: SwRS-T-001: scenarios with no test: S1"], [])


def test_the_lint_recipe_traces_the_markers_then_runs_the_check_on_that_file() -> None:
    recipe = re.search(r"^requirements-lint:.*\n((?:[ \t]+.*\n)+)", (ROOT / "justfile").read_text(encoding="utf-8"), re.MULTILINE)
    assert recipe
    lines = [line.strip() for line in recipe.group(1).splitlines()]
    traced = [index for index, line in enumerate(lines) if "trace requirements --json >" in line]
    assert len(traced) == 1
    file = lines[traced[0]].split(">")[1].strip()
    assert lines[traced[0] + 1].endswith(f"python scripts/check_scenario_coverage.py requirements {file}")
