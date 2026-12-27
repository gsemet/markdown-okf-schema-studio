"""The `perf` CI job and its target `just ci-perf` (SwRS-MDOKFSTUDIO-DELIV-005 S14): the job's wiring in
`ci.yml` and the recipe run with fake tools. The shared helpers are those of test_workflows.py."""

from __future__ import annotations

import os
from pathlib import Path

import pytest
from test_workflows import (
    ATTEMPT_SUFFIX,
    CI,
    ROOT,
    UPLOAD,
    XVFB_SCREEN,
    _ci_jobs,
    _context,
    _needs,
    _recipe,
    _run_if,
    _set_up_without_plantuml,
    _steps_before_the_window,
)


# The perf job: a heavy job like integration, acceptance and stress, with no matrix and no read of the
# integration job; the red of a maximum blocks a version change through tag-release, never `checks`.
# @tests_req SwRS-MDOKFSTUDIO-DELIV-035#S7
def test_the_perf_job_runs_where_the_heavy_jobs_run_and_needs_only_release_check() -> None:
    import yaml

    inputs = yaml.safe_load(CI.read_text())[True]["workflow_dispatch"]["inputs"]
    jobs = _ci_jobs()
    job = jobs["perf"]
    assert _needs(job) == ["release-check"]
    assert "strategy" not in job and "continue-on-error" not in job
    assert job["runs-on"] == "ubuntu-latest" and job["permissions"] == {"contents": "read"}
    assert "integration" not in str(job["if"]) and "integration" not in str(job["steps"])
    condition = job["if"]
    assert "!cancelled()" in str(condition)
    assert _run_if(condition, _context("push", bump="true"))
    assert _run_if(condition, _context("push", bump="false"))
    assert _run_if(condition, _context("workflow_dispatch", heavy=True))
    assert not _run_if(condition, _context("workflow_dispatch", heavy=False))
    assert not _run_if(condition, _context("pull_request"))
    assert not _run_if(condition, _context("pull_request", heavy=True))
    # The temporary input of the calibration commits (CONTRIBUTING.md, "Performance KPIs"): a dispatch
    # with it runs perf and no other heavy job.
    if "perf_calibrate" in inputs:
        assert inputs["perf_calibrate"]["type"] == "boolean" and inputs["perf_calibrate"]["default"] is False
        values = {**_context("workflow_dispatch", heavy=False), "inputs.perf_calibrate": True}
        assert _run_if(condition, values)
        for other in ("integration", "acceptance", "stress", "gallery"):
            assert not _run_if(jobs[other]["if"], values), other
    # perf is a release gate and not a part of `checks` (CI rule 13). `report` merges its scores and
    # `pages` reuses a run's reports only when it was green.
    assert "perf" not in _needs(jobs["checks"])
    assert sorted(name for name, other in jobs.items() if "perf" in _needs(other)) == ["pages", "report", "tag-release"]
    assert "heavy" in inputs and "perf" in inputs["heavy"]["description"]


# @tests_req SwRS-MDOKFSTUDIO-DELIV-035#S7
def test_the_perf_step_runs_ci_perf_under_xvfb_and_the_reports_are_uploaded_whatever_happens() -> None:
    job = _ci_jobs()["perf"]
    step = next(s for s in job["steps"] if "ci-perf" in s.get("run", ""))
    assert step["run"] == f'xvfb-run --auto-servernum -s "-screen 0 {XVFB_SCREEN}" just ci-perf'
    assert step["env"] == {"STUDIO_VIEWPORT_GUARD": "strict"}
    # The step stops below the job's limit, so the dump and the upload still run; never above 30 and 20.
    assert 0 < step["timeout-minutes"] < job["timeout-minutes"] <= 30 and step["timeout-minutes"] <= 20
    after = job["steps"][job["steps"].index(step) + 1:]
    assert after[0]["run"] == "just ci-hang-dump" and after[0]["if"] == "always()"
    assert UPLOAD in after[1]["uses"] and after[1]["if"] == "always()"
    assert after[1]["with"]["name"] == "e2e-perf" + ATTEMPT_SUFFIX
    assert after[1]["with"]["path"] == "out/reports/"
    assert job["outputs"]["artifact"] == "e2e-perf" + ATTEMPT_SUFFIX
    # Apart from PlantUML, which only the diagrams shard of "acceptance" installs.
    assert _steps_before_the_window(job) == _set_up_without_plantuml(_ci_jobs()["acceptance"])


# @tests_req SwRS-MDOKFSTUDIO-DELIV-035#S7
def test_the_one_off_measure_of_issue_547_is_replaced_by_the_perf_job() -> None:
    import yaml

    inputs = yaml.safe_load(CI.read_text())[True]["workflow_dispatch"]["inputs"]
    assert "perf_547" not in inputs and "perf-547" not in _ci_jobs()
    assert "ci-perf-547" not in (ROOT / "justfile").read_text() and "perf_547" not in CI.read_text()
    # The scenario stays: a heavy dispatch, or a run by hand, measures it once.
    assert '"perf-547": () => scenarioPerf547(' in (ROOT / "test/integration/realInput/run.ts").read_text()
    assert (ROOT / "test/probe/perf547ThreadIndex.ts").is_file()


# Pending by design: the commit that writes the maximums removes the temporary input of the calibration
# commits, and this test is green from that commit on (CR-518).
def test_the_temporary_calibration_input_is_gone() -> None:
    import yaml

    inputs = yaml.safe_load(CI.read_text())[True]["workflow_dispatch"]["inputs"]
    assert "perf_calibrate" not in inputs and "perf_calibrate" not in CI.read_text()
    assert _ci_jobs()["perf"]["if"] == _ci_jobs()["integration"]["if"]


def _fake_perf_tools(tmp_path: Path) -> Path:
    """A `node` and an npm that log each call; the Node steps write what the real ones would."""
    (tmp_path / "bin").mkdir(exist_ok=True)
    node = tmp_path / "bin" / "node"
    node.write_text(
        "#!/usr/bin/env bash\n"
        'echo "node $*" >> calls\n'
        'case "$1" in\n'
        "  out/test/integration/run-tests.js)\n"
        '    [[ "${RED_LAUNCH:-}" != "$4" ]] || exit 1\n'
        '    mkdir -p out/reports/probe\n'
        '    [[ -n "${NO_REPORT:-}" ]] || echo "{\\"launch\\": $4}" > out/reports/probe/perf-547.json ;;\n'
        '  out/test/integration/perfKpiCampaign.js) [[ -z "${RED_CAMPAIGN:-}" ]] || exit 1 ;;\n'
        '  out/test/integration/perfCampaign.js) exit "${CAMPAIGN_STATUS:-0}" ;;\n'
        "esac\n", newline="\n")
    node.chmod(0o755)
    (tmp_path / "fake-npm.sh").write_text('echo "npm $*" >> calls\n', newline="\n")
    (tmp_path / "calls").write_text("")
    return tmp_path


def _ci_perf(tmp_path: Path, *arguments: str, **environment: str) -> "tuple[subprocess.CompletedProcess[str], list[str]]":
    import subprocess

    _fake_perf_tools(tmp_path)
    result = subprocess.run(
        ["just", "--justfile", str(ROOT / "justfile"), "--working-directory", str(tmp_path), "ci-perf", *arguments],
        env={**os.environ, "PATH": f"{tmp_path / 'bin'}{os.pathsep}{os.environ['PATH']}", "STUDIO_NPM": "bash fake-npm.sh",
             "STUDIO_SCREEN_LOCKED": "", **environment},
        capture_output=True,
        text=True,
    )
    return result, (tmp_path / "calls").read_text().splitlines()


# @tests_req SwRS-MDOKFSTUDIO-DELIV-035#S7
def test_ci_perf_refuses_an_unknown_mode_before_anything_runs(tmp_path: Path) -> None:
    result, calls = _ci_perf(tmp_path, "bogus")
    assert result.returncode == 2
    assert 'ci-perf: MODE must be enforce or compare, got "bogus"' in result.stderr
    assert calls == [] and not (tmp_path / "out").exists()


# @tests_req SwRS-MDOKFSTUDIO-DELIV-035#S7
@pytest.mark.parametrize(("arguments", "enforced", "last"), [
    ([], True, "ci-perf: passed"),
    (["enforce"], True, "ci-perf: passed"),
    (["compare"], False, "ci-perf: passed (compared, maximums not enforced)"),
])
def test_ci_perf_makes_three_launches_then_scores_them(
    tmp_path: Path, arguments: list[str], enforced: bool, last: str
) -> None:
    result, calls = _ci_perf(tmp_path, *arguments)
    assert result.returncode == 0, result.stderr
    assert result.stdout.splitlines()[-1] == last
    assert calls == [
        "npm run compile", "npm run bundle",
        "node out/test/integration/run-tests.js --perf-only --launch 1",
        "node out/test/integration/run-tests.js --perf-only --launch 2",
        "node out/test/integration/run-tests.js --perf-only --launch 3",
        "node out/test/probe/perf547ThreadIndex.js out/reports/perf/runs/run-1.json",
        "node out/test/integration/perfKpiCampaign.js" + (" --enforce" if enforced else ""),
    ]
    for launch in (1, 2, 3):
        assert f'"launch": {launch}' in (tmp_path / f"out/reports/perf/runs/run-{launch}.json").read_text()


# @tests_req SwRS-MDOKFSTUDIO-DELIV-035#S7
@pytest.mark.parametrize(("environment", "stops_after"), [
    ({"RED_LAUNCH": "2"}, 2),
    # The launch ran but left no report to copy: the target fails there, it does not skip the copy.
    ({"NO_REPORT": "1"}, 1),
    ({"RED_CAMPAIGN": "1"}, 5),
])
def test_ci_perf_fails_where_a_launch_a_report_or_the_campaign_fails(
    tmp_path: Path, environment: dict[str, str], stops_after: int
) -> None:
    result, calls = _ci_perf(tmp_path, **environment)
    assert result.returncode == 1
    assert "ci-perf: FAILED" in result.stderr
    assert "ci-perf: passed" not in result.stdout
    assert len(calls) == stops_after + 2, calls  # the two npm calls come first


# @tests_req SwRS-MDOKFSTUDIO-DELIV-035#S7
def test_ci_perf_does_not_copy_a_stale_report_of_an_earlier_launch(tmp_path: Path) -> None:
    stale = tmp_path / "out/reports/probe/perf-547.json"
    stale.parent.mkdir(parents=True)
    stale.write_text('{"launch": 99}')
    result, calls = _ci_perf(tmp_path, NO_REPORT="1")
    assert result.returncode == 1 and "ci-perf: FAILED" in result.stderr
    assert not stale.exists() and not (tmp_path / "out/reports/perf/runs/run-1.json").exists()
    assert len(calls) == 3, calls  # compile, bundle and the first launch only


def _perf_kpi(tmp_path: Path, status: int, locked: str = "") -> "tuple[subprocess.CompletedProcess[str], list[str]]":
    """Run `just perf-kpi` in ``tmp_path`` with the `just` it calls replaced by a script that logs the call
    and exits with ``status``."""
    import shutil
    import subprocess

    (tmp_path / "bin").mkdir()
    fake = tmp_path / "bin" / "just"
    fake.write_text(f'#!/usr/bin/env bash\necho "just $*" >> calls\nexit {status}\n', newline="\n")
    fake.chmod(0o755)
    (tmp_path / "calls").write_text("")
    just = shutil.which("just")  # found before the fake one goes on PATH
    assert just is not None
    result = subprocess.run(
        [just, "--justfile", str(ROOT / "justfile"), "--working-directory", str(tmp_path), "perf-kpi"],
        env={**os.environ, "PATH": f"{tmp_path / 'bin'}{os.pathsep}{os.environ['PATH']}", "STUDIO_SCREEN_LOCKED": locked},
        capture_output=True,
        text=True,
    )
    return result, (tmp_path / "calls").read_text().splitlines()


def test_perf_kpi_runs_the_campaign_in_compare_mode_and_ends_with_done(tmp_path: Path) -> None:
    result, calls = _perf_kpi(tmp_path, 0)
    assert result.returncode == 0, result.stderr
    assert calls == ["just ci-perf compare"]
    assert result.stdout.splitlines()[-1] == "perf-kpi: done"


@pytest.mark.parametrize("status", [1, 2])
def test_perf_kpi_fails_with_exit_1_when_the_campaign_fails(tmp_path: Path, status: int) -> None:
    result, calls = _perf_kpi(tmp_path, status)
    assert result.returncode == 1
    assert calls == ["just ci-perf compare"]
    assert "perf-kpi: FAILED" in result.stderr.splitlines()
    assert "perf-kpi: done" not in result.stdout


def test_perf_kpi_stops_on_a_locked_screen_before_the_campaign(tmp_path: Path) -> None:
    result, calls = _perf_kpi(tmp_path, 0, locked="1")
    assert result.returncode == 3
    assert "perf-kpi: screen locked" in result.stderr
    assert calls == []
    recipe = _recipe((ROOT / "justfile").read_text(), "perf-kpi:")
    assert recipe.startswith(' (_require-unlocked-screen "perf-kpi")')


# @tests_req SwRS-MDOKFSTUDIO-DELIV-035#S7
def test_ci_perf_leaves_the_end_to_end_campaign_alone() -> None:
    recipe = _recipe((ROOT / "justfile").read_text(), "ci-perf MODE")
    assert "e2e-campaign" not in recipe and "out/reports/e2e" not in recipe
    assert recipe.startswith('="enforce": (_require-unlocked-screen "ci-perf")')
    # Retry is not allowed (CI rule 9): one pass per launch.
    assert "for launch in 1 2 3" in recipe and "retry" not in recipe.lower()


def _perf_campaign(tmp_path: Path, *arguments: str, **environment: str) -> "tuple[subprocess.CompletedProcess[str], list[str]]":
    """Run `just perf-campaign` in ``tmp_path`` with a fake `node` and npm."""
    import subprocess

    _fake_perf_tools(tmp_path)
    result = subprocess.run(
        ["just", "--justfile", str(ROOT / "justfile"), "--working-directory", str(tmp_path), "perf-campaign", *arguments],
        env={**os.environ, "PATH": f"{tmp_path / 'bin'}{os.pathsep}{os.environ['PATH']}", "STUDIO_NPM": "bash fake-npm.sh",
             "STUDIO_SCREEN_LOCKED": "", **environment},
        capture_output=True,
        text=True,
    )
    return result, (tmp_path / "calls").read_text().splitlines()


@pytest.mark.parametrize("arguments", [[], ["--document", "500k", "--journey", "comment", "--profile"]])
def test_perf_campaign_builds_then_hands_its_arguments_to_the_campaign(tmp_path: Path, arguments: list[str]) -> None:
    kept = [tmp_path / "out/reports/e2e/kept.json", tmp_path / "out/reports/perf/kept.json"]
    for file in kept:
        file.parent.mkdir(parents=True)
        file.write_text("kept")
    result, calls = _perf_campaign(tmp_path, *arguments)
    assert result.returncode == 0, result.stderr
    assert calls == [
        "npm run compile", "npm run bundle",
        " ".join(["node out/test/integration/perfCampaign.js", *arguments]),
    ]
    assert [file.read_text() for file in kept] == ["kept", "kept"]


@pytest.mark.parametrize("status", [1, 2])
def test_perf_campaign_ends_with_the_exit_code_of_the_campaign(tmp_path: Path, status: int) -> None:
    result, calls = _perf_campaign(tmp_path, CAMPAIGN_STATUS=str(status))
    assert result.returncode == status
    assert len(calls) == 3, calls


def test_perf_campaign_stops_on_a_locked_screen_before_anything_runs(tmp_path: Path) -> None:
    result, calls = _perf_campaign(tmp_path, STUDIO_SCREEN_LOCKED="1")
    assert result.returncode == 3
    assert "perf-campaign: screen locked" in result.stderr
    assert calls == [] and not (tmp_path / "out").exists()
