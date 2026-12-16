"""The three parts of the integration job and the two shards of the stress job: the workflow and the recipes."""

from __future__ import annotations

import os
from pathlib import Path

import pytest
import yaml

ROOT = Path(__file__).resolve().parents[2]
CI = ROOT / ".github/workflows/ci.yml"
XVFB_SCREEN = "2600x1440x24"
ATTEMPT_SUFFIX = "-attempt-${{ github.run_attempt }}"
UPLOAD = "actions/upload-artifact@"


def _ci_jobs() -> dict[str, dict]:
    return yaml.safe_load(CI.read_text())["jobs"]


def _needs(job: dict) -> list[str]:
    needs = job.get("needs", [])
    return [needs] if isinstance(needs, str) else list(needs)


def _uploads(jobs: dict[str, dict]) -> dict[str, list[str]]:
    return {name: [s["with"]["name"] for s in job.get("steps", []) if UPLOAD in str(s.get("uses", ""))]
            for name, job in jobs.items()}


# @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S12
def test_integration_runs_as_three_legs_and_stress_as_two_with_the_same_gates() -> None:
    jobs = _ci_jobs()
    for name, axis, legs in (("integration", "part", [1, 2, 3]), ("stress", "shard", [1, 2])):
        job = jobs[name]
        assert job["strategy"] == {"fail-fast": False, "matrix": {axis: legs}}, name
        assert job["timeout-minutes"] == 30, name
    assert "continue-on-error" not in jobs["integration"]
    # The part reaches the recipe, and one upload per leg, named after its leg.
    test = next(s for s in jobs["integration"]["steps"] if "ci-integration" in str(s.get("run", "")))
    assert test["run"] == f'xvfb-run --auto-servernum -s "-screen 0 {XVFB_SCREEN}" just ci-integration "${{{{ matrix.part }}}}"'
    assert test["timeout-minutes"] == 20
    assert _uploads(jobs)["integration"] == ["e2e-integration-${{ matrix.part }}" + ATTEMPT_SUFFIX]
    stress = next(s for s in jobs["stress"]["steps"] if "ci-stress" in str(s.get("run", "")))
    assert stress["env"]["STUDIO_STRESS_SHARD"] == "${{ matrix.shard }}"
    assert stress["env"]["STUDIO_STRESS_REPEAT"] == "${{ inputs.stress_repeat || '11' }}"
    assert _uploads(jobs)["stress"] == ["stress-integration-${{ matrix.shard }}" + ATTEMPT_SUFFIX]
    # The stress job still blocks only a version change, whichever leg fails.
    assert jobs["stress"]["continue-on-error"] == "${{ needs.release-check.outputs.bump != 'true' }}"
    # The names the dependants read are unchanged: a red leg makes the job's result a failure.
    for dependant, needed in (("report", ["integration"]), ("tag-release", ["integration", "stress"])):
        assert set(needed) <= set(_needs(jobs[dependant])), dependant


# @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S12
def test_the_stress_step_has_its_own_timeout_and_leaves_a_hang_dump_before_the_upload() -> None:
    job = _ci_jobs()["stress"]
    step = next(s for s in job["steps"] if "ci-stress" in s.get("run", ""))
    assert 0 < step["timeout-minutes"] < job["timeout-minutes"] <= 30 and step["timeout-minutes"] == 25
    after = job["steps"][job["steps"].index(step) + 1:]
    assert after[0]["run"] == "just ci-hang-dump" and after[0]["if"] == "always()"
    assert UPLOAD in after[1]["uses"] and after[1]["if"] == "always()"


# @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S12
def test_ci_integration_recipe_takes_a_part_and_refuses_another() -> None:
    recipe = (ROOT / "justfile").read_text().split("\nci-integration ", 1)[1].split("\n\n", 1)[0]
    assert recipe.startswith('PART=""') and "_require-unlocked-screen" in recipe.split("\n", 1)[0]
    assert "usage: just ci-integration [1|2|3]" in recipe and "exit 2" in recipe
    assert "{{ quote(PART) }}" in recipe and recipe.count("{{ PART }}") == 0


# @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S12
def test_ci_stress_recipe_takes_a_shard_from_the_environment_and_refuses_another() -> None:
    recipe = (ROOT / "justfile").read_text().split("\nci-stress ", 1)[1].split("\n\n", 1)[0]
    assert 'SHARD=env("STUDIO_STRESS_SHARD"' in recipe.split("\n", 1)[0]
    assert "SHARD must be 1 or 2" in recipe and "exit 2" in recipe
    assert "{{ quote(SHARD) }}" in recipe and recipe.count("{{ SHARD }}") == 0


# @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S12
def test_ci_report_merges_the_integration_parts_beside_the_visual_ones_before_the_review_reads_them() -> None:
    recipe = (ROOT / "justfile").read_text().split("\nci-report ", 1)[1].split("\n\n", 1)[0]
    lines = [line.strip() for line in recipe.splitlines()]

    def position(fragment: str) -> int:
        return next(i for i, line in enumerate(lines) if fragment in line)

    visual = position("test/visual/merge_parts.py")
    integration = position("node scripts/merge-integration-parts.mjs")
    finish = position("review:finish")
    assert visual < integration < finish


# @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S12
@pytest.mark.parametrize(("arguments", "message"), [(["ci-integration", "4"], "usage: just ci-integration [1|2|3]; got '4'"),
                                                    (["ci-stress", "11", "0"], "SHARD must be 1 or 2")])
def test_a_part_or_shard_that_does_not_exist_is_refused_before_anything_runs(
    tmp_path: Path, arguments: list[str], message: str
) -> None:
    import subprocess

    result = subprocess.run(
        ["just", "--justfile", str(ROOT / "justfile"), "--working-directory", str(tmp_path), *arguments],
        env={k: v for k, v in os.environ.items() if k != "STUDIO_SCREEN_LOCKED"},
        capture_output=True, text=True,
    )
    assert result.returncode == 2 and message in result.stderr
    assert not (tmp_path / "out").exists()
