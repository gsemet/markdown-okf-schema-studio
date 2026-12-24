"""Check `just ci-equality`, the CI job that runs it and its place in `just preflight`."""

from __future__ import annotations

from pathlib import Path

import pytest

from test_workflows import ATTEMPT_SUFFIX, ROOT, _ci_jobs, _ci_visual, _needs, _uploads

EQUALITY_BUILD_CALLS = ["npm run compile chromium=", "npm run bundle chromium=", "npm run bundle:web-host chromium="]


# @tests_req SwRS-MDOKFSTUDIO-DELIV-035#S5
@pytest.mark.parametrize(("shard", "suffix"), [("1", " shard=1"), ("2", " shard=2"), ("3", " shard=3"), ("4", " shard=4"), ("", "")])
def test_ci_equality_builds_then_runs_the_tests_of_its_shard_with_chromium_required(
    tmp_path: Path, shard: str, suffix: str
) -> None:
    result, calls = _ci_visual(tmp_path, shard, recipe="ci-equality")
    assert result.returncode == 0 and "ci-equality: passed" in result.stdout, result.stderr
    # No shard is the whole corpus; no visual fixture is rendered.
    assert calls == [*EQUALITY_BUILD_CALLS, f"npm run test:equality chromium=1{suffix}"]


# @tests_req SwRS-MDOKFSTUDIO-DELIV-035#S5
@pytest.mark.parametrize(("red", "made"), [("test:equality", 4), ("run compile", 1)])
def test_ci_equality_ends_with_failed_when_a_step_is_red(tmp_path: Path, red: str, made: int) -> None:
    result, calls = _ci_visual(tmp_path, "2", red=red, recipe="ci-equality")
    assert result.returncode == 1 and "ci-equality: FAILED" in result.stderr
    assert "ci-equality: passed" not in result.stdout and len(calls) == made


# @tests_req SwRS-MDOKFSTUDIO-DELIV-035#S5
@pytest.mark.parametrize("shard", ["5", "0", "1 2", "all"])
def test_ci_equality_refuses_another_shard(tmp_path: Path, shard: str) -> None:
    result, calls = _ci_visual(tmp_path, shard, recipe="ci-equality")
    assert result.returncode == 2, result.stderr
    assert f"usage: just ci-equality [1|2|3|4]; got '{shard}'" in result.stderr
    assert calls == []


# @tests_req SwRS-MDOKFSTUDIO-DELIV-035#S5
def test_preflight_runs_ci_equality_right_after_ci_visual() -> None:
    recipe = (ROOT / "justfile").read_text().split("\npreflight: ")[1].split("\n\n")[0]
    assert ("    just ci-visual || failures=$((failures + 1))\n"
            "    just ci-equality || failures=$((failures + 1))\n") in recipe


# @tests_req SwRS-MDOKFSTUDIO-DELIV-035#S5
def test_the_equality_tests_run_in_a_job_per_shard_beside_the_visual_jobs() -> None:
    jobs = _ci_jobs()
    job = jobs["equality"]
    # The matrix is the list of shards: test/build/equalityJobs.test.ts.
    assert job["strategy"] == {"fail-fast": False, "matrix": {"shard": [1, 2, 3, 4]}}
    assert job["timeout-minutes"] == 14
    assert _needs(job) == ["visual-scope"] and job["if"] == "needs.visual-scope.outputs.equality == 'true'"
    # The set-up of "visual-2": it restores the package archives and never saves them.
    assert job["runs-on"] == jobs["visual-2"]["runs-on"]
    assert job["steps"][:-2] == jobs["visual-2"]["steps"][:-2]
    assert job["steps"][-2] == {"run": "just ci-equality ${{ matrix.shard }}"}
    assert job["steps"][-1]["if"] == "always()"
    assert _uploads(jobs)["equality"] == ["reports-equality-${{ matrix.shard }}" + ATTEMPT_SUFFIX]
    # `checks` waits for it; `report`, which reads the screenshots only, does not.
    assert "equality" in _needs(jobs["checks"]) and "equality" not in _needs(jobs["report"])
