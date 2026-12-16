"""The scores of the `perf` job in the merged reports (SwRS-MDOKFSTUDIO-DELIV-005 S14): the `report` and
`pages` jobs of `ci.yml` and the perf step of `just ci-report`, run with bash on prepared folders. The
shared helpers are those of test_workflows.py."""

from __future__ import annotations

import subprocess
import textwrap
from pathlib import Path

import pytest
from test_workflows import DOWNLOAD, ROOT, _bash, _ci_jobs, _downloads, _needs, _recipe, _run_if

REPORT_LINE = "perf stage: report of the perf job"
MISSING_LINE = "perf stage: no perf artifact"
HEAVY = ("integration", "acceptance", "stress", "perf")


# @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S14
def test_report_downloads_the_perf_artifact_apart_from_the_merged_reports() -> None:
    jobs = _ci_jobs()
    job = jobs["report"]
    assert "perf" in _needs(job)
    # A red or skipped perf never keeps `report` from running: its condition does not read it.
    assert "perf" not in str(job["if"])
    step = next(s for s in job["steps"] if s.get("name") == "Download the perf stage reports")
    assert DOWNLOAD in step["uses"]
    assert step["with"] == {"pattern": "${{ needs.perf.outputs.artifact }}", "path": "out/ci-artifacts/perf/",
                            "merge-multiple": True}
    assert _run_if(step["if"], {"needs.perf.outputs.artifact": "e2e-perf-attempt-1"})
    assert not _run_if(step["if"], {"needs.perf.outputs.artifact": ""})
    report = next(i for i, s in enumerate(job["steps"]) if "just ci-report" in str(s.get("run", "")))
    assert job["steps"].index(step) < report
    assert _downloads(job["steps"])[-1] == step
    # `checks` does not wait for perf: a red maximum blocks the tag only (CI rule 13).
    assert "perf" not in _needs(jobs["checks"])


# @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S14
def test_pages_takes_the_reports_of_the_calling_run_only_with_a_green_perf_job() -> None:
    job = _ci_jobs()["pages"]
    assert "perf" in _needs(job)
    flag = job["with"]["reports_from_caller"]
    green = {f"needs.{name}.result": "success" for name in HEAVY}
    assert _run_if(flag, green)
    for result in ("failure", "skipped", "cancelled"):
        assert not _run_if(flag, {**green, "needs.perf.result": result}), result


def _perf_step() -> str:
    """The perf step of the `ci-report` recipe, as the shell reads it."""
    recipe = _recipe((ROOT / "justfile").read_text(encoding="utf-8"), 'ci-report STAGES="all":')
    lines = recipe.splitlines()
    first = next(i for i, line in enumerate(lines) if "if [[ -d out/ci-artifacts/perf/perf ]]; then" in line)
    last = next(i for i in range(first, len(lines)) if lines[i] == "    fi")
    return textwrap.dedent("\n".join(lines[first:last + 1]) + "\n")


# @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S14
def test_ci_report_takes_the_perf_stage_before_the_e2e_report_in_both_stages() -> None:
    recipe = _recipe((ROOT / "justfile").read_text(encoding="utf-8"), 'ci-report STAGES="all":')
    selected = recipe.index("node scripts/select-acceptance-attempts.mjs")
    perf = recipe.index("out/ci-artifacts/perf/perf")
    assert selected < perf < recipe.index("node scripts/e2e-campaign.mjs report")
    # No condition on STAGES, and the step never makes the recipe fail.
    step = _perf_step()
    assert "STAGES" not in step and "only" not in step and "failed" not in step and "exit" not in step


def _write(path: Path, text: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf-8", newline="\n")


def _run_perf_step(folder: Path) -> subprocess.CompletedProcess[str]:
    _write(folder / "step.sh", "set -uo pipefail\nfailed=0\n" + _perf_step() + 'echo "failed=$failed"\n')
    return subprocess.run([_bash(), "step.sh"], cwd=folder, capture_output=True, text=True, check=False)


def _files(folder: Path) -> dict[str, str]:
    return {path.relative_to(folder).as_posix(): path.read_text(encoding="utf-8")
            for path in sorted(folder.rglob("*")) if path.is_file()}


# @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S14
@pytest.mark.parametrize("merged", [True, False], ids=["over a former report", "in an empty tree"])
def test_the_perf_step_copies_only_the_perf_folder_of_the_artifact(tmp_path: Path, merged: bool) -> None:
    artifact = tmp_path / "out/ci-artifacts/perf"
    _write(artifact / "perf/kpi.json", "of the perf job")
    _write(artifact / "perf/runs/run-1.json", "run 1")
    _write(artifact / "e2e/hang-dumps/post-step/processes.txt", "of the perf job")
    _write(artifact / "probe/perf-547.json", "of the perf job")
    reports = tmp_path / "out/reports"
    others = {"e2e/hang-dumps/post-step/processes.txt": "of the integration stage"} if merged else {}
    for name, text in others.items():
        _write(reports / name, text)
    if merged:
        _write(reports / "perf/stale.json", "of another run")
    result = _run_perf_step(tmp_path)
    assert result.returncode == 0, result.stderr
    assert result.stdout.splitlines() == [REPORT_LINE, "failed=0"]
    assert _files(reports) == {**others, "perf/kpi.json": "of the perf job", "perf/runs/run-1.json": "run 1"}


# @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S14
def test_the_perf_step_without_a_perf_artifact_leaves_the_reports_and_does_not_fail(tmp_path: Path) -> None:
    # An artifact with no `perf/` folder (a job stopped before its first launch) is no perf report either.
    _write(tmp_path / "out/ci-artifacts/perf/e2e/hang-dumps/post-step/processes.txt", "of the perf job")
    _write(tmp_path / "out/reports/perf/kpi.json", "of a local run")
    result = _run_perf_step(tmp_path)
    assert result.returncode == 0, result.stderr
    assert result.stdout.splitlines() == [MISSING_LINE, "failed=0"]
    assert _files(tmp_path / "out/reports") == {"perf/kpi.json": "of a local run"}
