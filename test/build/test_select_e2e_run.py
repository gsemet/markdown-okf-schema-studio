"""Unit tests for the CI run selection of the Pages site build."""

from __future__ import annotations

import importlib.util
import subprocess
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[2]
spec = importlib.util.spec_from_file_location("select_e2e_run", ROOT / "scripts/select_e2e_run.py")
assert spec and spec.loader
select = importlib.util.module_from_spec(spec)
spec.loader.exec_module(select)

SHA = "a" * 40
SHARD = "acceptance (trust-security)"
# A green heavy run: the three legs of the integration matrix, the two of the stress matrix, the
# performance KPI job and one shard per group of the acceptance matrix.
LEGS = ("integration (1)", "integration (2)", "integration (3)", "stress (1)", "stress (2)")
GOOD_JOBS = [{"name": name, "conclusion": "success"} for name in ("static", *LEGS, "perf", SHARD)]
# Every artifact name carries the attempt that uploaded it (ci.yml): a re-run attempt uploads new
# artifacts next to the old ones instead of under the same name. The acceptance stage has one
# artifact per group.
ACCEPTANCE = "e2e-acceptance-trust-security"
ALL = [{"name": f"{ACCEPTANCE if n == select.ACCEPTANCE_ARTIFACT else n}-attempt-1"} for n in select.REQUIRED_ARTIFACTS]
REPORTS_1 = "studio-reports-attempt-1"


def concluded(job: str, conclusion: str | None) -> list[dict]:
    """GOOD_JOBS with one job's conclusion changed; None leaves the job out."""
    others = [entry for entry in GOOD_JOBS if entry["name"] != job]
    return others if conclusion is None else [*others, {"name": job, "conclusion": conclusion}]


def run(rid: int, created: str, **over: object) -> dict:
    base = {"path": ".github/workflows/ci.yml", "id": rid, "created_at": created, "head_sha": SHA, "event": "workflow_dispatch",
            "status": "completed", "conclusion": "success"}
    return {**base, **over}


def pick(runs: list[dict], jobs=GOOD_JOBS, artifacts=ALL) -> int | None:
    found = select.select_run(runs, SHA, lambda _: jobs, lambda _: artifacts)
    return None if found is None else found.run_id


def test_newest_qualifying_run_wins() -> None:
    assert pick([run(1, "2026-10-01"), run(2, "2026-10-02")]) == 2


def test_no_run_means_fallback() -> None:
    assert pick([]) is None


def test_other_commit_event_or_failure_is_ignored() -> None:
    runs = [run(1, "1", head_sha="b" * 40), run(2, "2", event="push"), run(3, "3", conclusion="failure"),
            run(4, "4", status="in_progress")]
    assert pick(runs) is None


def test_a_run_without_a_successful_integration_job_is_ignored() -> None:
    skipped = [{"name": "integration", "conclusion": "skipped"}]
    assert pick([run(1, "1")], jobs=skipped) is None
    assert pick([run(1, "1")], jobs=[]) is None


def test_missing_or_expired_artifacts_are_ignored() -> None:
    assert pick([run(1, "1")], artifacts=ALL[:2]) is None
    expired = [{**a, "expired": True} for a in ALL]
    assert pick([run(1, "1")], artifacts=expired) is None


def test_older_complete_run_is_used_when_the_newest_lacks_artifacts() -> None:
    def artifacts(rid: int) -> list[dict]:
        return ALL if rid == 1 else []

    found = select.select_run([run(1, "1"), run(2, "2")], SHA, lambda _: GOOD_JOBS, artifacts)
    assert found == (1, REPORTS_1)


def check(r: dict, jobs=GOOD_JOBS, artifacts=ALL) -> str | None:
    problem, _ = select.validate_run(r, SHA, lambda _: jobs, lambda _: artifacts)
    return problem


def test_explicit_run_that_qualifies_is_accepted() -> None:
    assert check(run(7, "1")) is None


def test_explicit_run_is_rejected_for_each_mismatch() -> None:
    assert "ci.yml" in (check(run(1, "1", path=".github/workflows/other.yml")) or "")
    assert "commit" in (check(run(1, "1", head_sha="b" * 40)) or "")
    assert "event" in (check(run(1, "1", event="pull_request")) or "")
    assert check(run(1, "1", conclusion="failure"))
    assert check(run(1, "1", status="in_progress", conclusion=None))
    assert "integration" in (check(run(1, "1"), jobs=[{"name": "integration", "conclusion": "skipped"}]) or "")
    assert "integration" in (check(run(1, "1"), jobs=[]) or "")
    assert "artifacts" in (check(run(1, "1"), artifacts=ALL[:2]) or "")
    assert check(run(1, "1"), artifacts=[{**a, "expired": True} for a in ALL])


def _patch(monkeypatch, *, run_obj=None, fail=False) -> None:
    def boom(*_a, **_k):
        raise subprocess.CalledProcessError(1, "gh")

    monkeypatch.setattr(select, "gh_api", boom if fail else lambda path, key: GOOD_JOBS if key == "jobs" else ALL)
    monkeypatch.setattr(select, "gh_object", boom if fail else lambda path: run_obj)


def test_main_explicit_run_id_fails_closed(monkeypatch, capsys) -> None:
    argv = ["--repo", "o/r", "--sha", SHA, "--run-id", "9"]
    _patch(monkeypatch, run_obj=run(9, "1", head_sha="b" * 40))
    assert select.main(argv) == 1
    assert "not usable" in capsys.readouterr().err
    _patch(monkeypatch, fail=True)
    assert select.main(argv) == 1
    _patch(monkeypatch, run_obj=run(9, "1"))
    assert select.main(argv) == 0
    assert capsys.readouterr().out.splitlines() == ["run_id=9", f"artifact={REPORTS_1}"]


def test_main_automatic_selection_falls_back_when_the_api_fails(monkeypatch, capsys) -> None:
    _patch(monkeypatch, fail=True)
    assert select.main(["--repo", "o/r", "--sha", SHA]) == 0
    captured = capsys.readouterr()
    assert captured.out == "" and "warning" in captured.err


def test_main_automatic_selection_falls_back_on_malformed_json(monkeypatch, capsys) -> None:
    def bad(*_a, **_k):
        raise ValueError("Expecting value: line 1 column 1 (char 0)")

    monkeypatch.setattr(select, "gh_api", bad)
    assert select.main(["--repo", "o/r", "--sha", SHA]) == 0
    captured = capsys.readouterr()
    assert captured.out == "" and "warning" in captured.err


# A push run of main is the release run of a version change: its heavy jobs ran in it.
def push(rid: int, created: str, **over: object) -> dict:
    return run(rid, created, **{"event": "push", "head_branch": "main", **over})


# @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S1
# @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S2
def test_release_push_run_with_green_heavy_jobs_is_used() -> None:
    assert pick([push(1, "1")]) == 1
    assert check(push(1, "1")) is None
    # The newest of a manual heavy run and the release push wins.
    assert pick([run(1, "1"), push(2, "2")]) == 2


# @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S6
# @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S11
@pytest.mark.parametrize("event", [run, push], ids=["dispatch", "push"])
@pytest.mark.parametrize(
    ("jobs", "named"),
    [
        (concluded("stress (1)", None), "stress (1)"),
        (concluded("stress (2)", "skipped"), "stress (2)"),
        (concluded("stress (2)", "failure"), "stress (2)"),
        (concluded("integration (1)", "failure"), "integration (1)"),
        (concluded("integration (2)", None), "integration (2)"),
        (concluded("integration (3)", "failure"), "integration (3)"),
        (concluded("integration (3)", "skipped"), "integration (3)"),
        # The performance KPI job; a run made before it has no `perf` job at all.
        (concluded("perf", None), "perf"),
        (concluded("perf", "skipped"), "perf"),
        (concluded("perf", "failure"), "perf"),
        # A push without a version change: a skipped matrix is one job without a group.
        ([{"name": name, "conclusion": "skipped"} for name in ("integration", "stress", "perf", "acceptance")], "no 'acceptance (<group>)' job"),
        (concluded(SHARD, None), "no 'acceptance (<group>)' job"),
        (concluded(SHARD, "failure"), SHARD),
        ([*GOOD_JOBS, {"name": "acceptance (gfm)", "conclusion": "skipped"}], "acceptance (gfm)"),
        ([*GOOD_JOBS, {"name": "acceptance (gfm)", "conclusion": "cancelled"}], "acceptance (gfm)"),
    ],
)
def test_a_run_without_every_green_heavy_job_is_rejected(event, jobs: list[dict], named: str) -> None:
    assert pick([event(1, "1")], jobs=jobs) is None
    problem = check(event(1, "1"), jobs=jobs) or ""
    assert "integration" in problem and "stress" in problem
    assert named in problem.split("not green: ")[1]


# @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S11
def test_a_run_with_every_acceptance_shard_green_is_used() -> None:
    shards = [*GOOD_JOBS, {"name": "acceptance (gfm)", "conclusion": "success"}]
    artifacts = [*ALL, {"name": "e2e-acceptance-gfm-attempt-1"}]
    for event in (run, push):
        assert pick([event(1, "1")], jobs=shards, artifacts=artifacts) == 1
        assert check(event(1, "1"), jobs=shards, artifacts=artifacts) is None


# @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S11
def test_a_green_acceptance_shard_without_its_artifact_is_rejected() -> None:
    # Two green shards, one artifact: a shard that uploaded nothing is not covered by another's.
    shards = [*GOOD_JOBS, {"name": "acceptance (gfm)", "conclusion": "success"}]
    for event in (run, push):
        assert pick([event(1, "1")], jobs=shards) is None
        problem = check(event(1, "1"), jobs=shards) or ""
        assert "no e2e-acceptance-gfm-attempt-<n>" in problem and ACCEPTANCE not in problem
    # An older run that holds every shard's artifact is used instead.
    complete = [*ALL, {"name": "e2e-acceptance-gfm-attempt-1"}]
    found = select.select_run([run(1, "1"), run(2, "2")], SHA, lambda _: shards, lambda rid: complete if rid == 1 else ALL)
    assert found == (1, REPORTS_1)


# @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S11
def test_the_acceptance_artifacts_are_part_of_the_reports() -> None:
    without = [a for a in ALL if not a["name"].startswith(ACCEPTANCE)]
    assert pick([run(1, "1")], artifacts=without) is None
    assert "e2e-acceptance-<group>-attempt-<n>" in (check(run(1, "1"), artifacts=without) or "")
    # One expired shard artifact is enough to refuse the run.
    expired = [*ALL, {"name": "e2e-acceptance-gfm-attempt-1", "expired": True}]
    assert pick([run(1, "1")], artifacts=expired) is None
    assert "e2e-acceptance-gfm-attempt-1 expired" in (check(run(1, "1"), artifacts=expired) or "")
    # A shard re-ran after the last merged report: that report does not hold it.
    stale = [*ALL, {"name": f"{ACCEPTANCE}-attempt-2"}]
    assert pick([run(1, "1")], artifacts=stale) is None
    assert f"older than {ACCEPTANCE}-attempt-2" in (check(run(1, "1"), artifacts=stale) or "")
    # With the report of that attempt, the other groups keep their attempt-1 artifacts.
    rerun = [*stale, {"name": "e2e-acceptance-gfm-attempt-1"}, {"name": "studio-reports-attempt-2"}]
    assert check(run(1, "1"), artifacts=rerun) is None


# @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S1
# @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S2
def test_push_run_of_another_commit_branch_or_state_is_rejected() -> None:
    for bad in (push(1, "1", head_sha="b" * 40), push(1, "1", head_branch="feature"),
                push(1, "1", head_branch=None), push(1, "1", conclusion="failure"),
                push(1, "1", status="in_progress", conclusion=None)):
        assert pick([bad]) is None
        assert check(bad)
    assert "branch" in (check(push(1, "1", head_branch="feature")) or "")
    assert "artifacts" in (check(push(1, "1"), artifacts=ALL[:2]) or "")


# @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S4
def test_main_automatic_selection_queries_dispatch_and_push_runs(monkeypatch, capsys) -> None:
    queried: list[str] = []

    def api(path: str, key: str) -> list[dict]:
        if key == "workflow_runs":
            queried.append(path)
            return [push(5, "5")] if "event=push" in path else []
        return GOOD_JOBS if key == "jobs" else ALL

    monkeypatch.setattr(select, "gh_api", api)
    assert select.main(["--repo", "o/r", "--sha", SHA]) == 0
    assert capsys.readouterr().out.splitlines() == ["run_id=5", f"artifact={REPORTS_1}"]
    assert any("event=workflow_dispatch" in q for q in queried) and any("event=push" in q for q in queried)


# "Re-run failed jobs" keeps the run id and uploads the re-run jobs' artifacts again, under the new
# attempt's names; the jobs that were not re-run keep their attempt-1 artifacts.
def named(*names: str, expired: tuple[str, ...] = ()) -> list[dict]:
    return [{"name": name, "expired": name in expired} for name in names]


ATTEMPT_1 = ("e2e-visual-attempt-1", "e2e-visual-2-attempt-1", "e2e-visual-3-attempt-1", "e2e-visual-4-attempt-1",
             "e2e-integration-1-attempt-1", "e2e-integration-2-attempt-1", "e2e-integration-3-attempt-1",
             f"{ACCEPTANCE}-attempt-1", "e2e-perf-attempt-1", "studio-reports-attempt-1")


def chosen(artifacts: list[dict], jobs=GOOD_JOBS) -> tuple[int, str] | None:
    found = select.select_run([run(3, "3")], SHA, lambda _: jobs, lambda _: artifacts)
    return None if found is None else (found.run_id, found.artifact)


# @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S3
def test_the_reports_of_the_newest_attempt_are_selected() -> None:
    # Integration failed on attempt 1 and passed when re-run: report re-ran in attempt 2.
    rerun = named(*ATTEMPT_1, "e2e-integration-2-attempt-2", "studio-reports-attempt-2")
    assert chosen(rerun) == (3, "studio-reports-attempt-2")
    assert chosen(list(reversed(rerun))) == (3, "studio-reports-attempt-2")
    problem, artifact = select.validate_run(run(3, "3"), SHA, lambda _: GOOD_JOBS, lambda _: rerun)
    assert problem is None and artifact == "studio-reports-attempt-2"


# @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S3
def test_attempts_compare_as_numbers() -> None:
    names = [*ATTEMPT_1, *(f"{base}-attempt-{n}" for n in (9, 10) for base in ("e2e-integration-2", "studio-reports"))]
    assert chosen(named(*names)) == (3, "studio-reports-attempt-10")


# @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S6
def test_a_rerun_that_did_not_rerun_the_report_keeps_the_last_report() -> None:
    # Only stress was re-run: the merged report of attempt 1 is still the newest one.
    assert chosen(named(*ATTEMPT_1, "stress-integration-attempt-2")) == (3, "studio-reports-attempt-1")


# @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S3
def test_an_expired_newest_report_is_not_replaced_by_an_older_attempt() -> None:
    rerun = named(*ATTEMPT_1, "e2e-integration-2-attempt-2", "studio-reports-attempt-2",
                  expired=("studio-reports-attempt-2",))
    assert chosen(rerun) is None
    assert "studio-reports" in (check(run(3, "3"), artifacts=rerun) or "")


# @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S3
def test_a_report_older_than_a_stage_artifact_is_rejected() -> None:
    # A stage re-ran after the last merged report: that report does not hold it.
    stale = named(*ATTEMPT_1, "e2e-integration-2-attempt-2")
    assert chosen(stale) is None
    assert "older" in (check(run(3, "3"), artifacts=stale) or "")


# @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S3
def test_artifacts_without_an_attempt_suffix_are_not_used() -> None:
    # Before the attempt suffix, a name could hold any attempt: such a run falls back to the suite.
    parts = ("e2e-integration-1", "e2e-integration-2", "e2e-integration-3")
    assert chosen(named("e2e-visual", "e2e-visual-2", "e2e-visual-3", "e2e-visual-4", *parts, ACCEPTANCE, "e2e-perf",
                        "studio-reports")) is None
    assert chosen(named("studio-reports-attempt-0", "e2e-visual-attempt-1", "e2e-visual-2-attempt-1",
                        "e2e-visual-3-attempt-1", "e2e-visual-4-attempt-1",
                        *(f"{part}-attempt-1" for part in parts), f"{ACCEPTANCE}-attempt-1", "e2e-perf-attempt-1")) is None


# @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S6
# @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S12
@pytest.mark.parametrize("part", ["e2e-visual", "e2e-visual-2", "e2e-visual-3", "e2e-visual-4", "e2e-integration-1",
                                  "e2e-integration-2", "e2e-integration-3"])
def test_a_run_without_the_reports_of_a_part_is_not_selected(part: str) -> None:
    without = named(*(name for name in ATTEMPT_1 if name != f"{part}-attempt-1"))
    assert chosen(without) is None
    assert f"no {part}-attempt-<n>" in (check(run(3, "3"), artifacts=without) or "")


# A run made before the visual stage had four parts holds two visual artifacts: it does not qualify, and no
# fallback keeps it eligible (the suite runs instead).
# @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S6
# @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S12
def test_a_run_made_before_the_visual_stage_had_four_parts_is_not_selected() -> None:
    before = named(*(name for name in ATTEMPT_1 if not name.startswith(("e2e-visual-3", "e2e-visual-4"))))
    assert chosen(before) is None
    assert "no e2e-visual-3-attempt-<n>" in (check(run(3, "3"), artifacts=before) or "")


# @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S3
# @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S6
# @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S12
def test_a_part_re_run_after_the_report_makes_the_reports_stale() -> None:
    stale = named(*ATTEMPT_1, "e2e-visual-2-attempt-2")
    assert chosen(stale) is None
    problem = check(run(3, "3"), artifacts=stale) or ""
    assert "studio-reports-attempt-1 is older than e2e-visual-2-attempt-2" in problem
    merged = named(*ATTEMPT_1, "e2e-visual-2-attempt-2", "studio-reports-attempt-2")
    assert chosen(merged) == (3, "studio-reports-attempt-2")


# @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S1
# @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S3
def test_main_prints_the_reports_artifact_of_a_run(monkeypatch, capsys) -> None:
    paths: list[str] = []

    def api(path: str, key: str) -> list[dict]:
        paths.append(path)
        return named(*ATTEMPT_1, "e2e-integration-2-attempt-2", "studio-reports-attempt-2")

    monkeypatch.setattr(select, "gh_api", api)
    assert select.main(["--repo", "o/r", "--reports-artifact-of", "12"]) == 0
    assert capsys.readouterr().out.strip() == "studio-reports-attempt-2"
    assert paths == ["repos/o/r/actions/runs/12/artifacts?per_page=100"]
    monkeypatch.setattr(select, "gh_api", lambda path, key: named("studio-reports"))
    assert select.main(["--repo", "o/r", "--reports-artifact-of", "12"]) == 1
    assert "studio-reports" in capsys.readouterr().err


def test_main_requires_a_sha_unless_it_only_names_the_reports_artifact(capsys) -> None:
    with pytest.raises(SystemExit):
        select.main(["--repo", "o/r"])


# @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S12
def test_an_integration_part_re_run_after_the_report_makes_the_reports_stale() -> None:
    stale = named(*ATTEMPT_1, "e2e-integration-1-attempt-2")
    assert chosen(stale) is None
    assert "studio-reports-attempt-1 is older than e2e-integration-1-attempt-2" in (check(run(3, "3"), artifacts=stale) or "")
    # Part 2 keeps its attempt-1 artifact beside the re-run part 1 once the report is merged again.
    merged = named(*ATTEMPT_1, "e2e-integration-1-attempt-2", "studio-reports-attempt-2")
    assert chosen(merged) == (3, "studio-reports-attempt-2")


# @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S12
def test_an_expired_integration_part_is_refused() -> None:
    expired = named(*ATTEMPT_1, expired=("e2e-integration-2-attempt-1",))
    assert chosen(expired) is None
    assert "e2e-integration-2-attempt-1 expired" in (check(run(3, "3"), artifacts=expired) or "")


# A run made before the split has one `integration` job and one `e2e-integration` artifact: it stays usable,
# when it also has what every heavy run needs, the `perf` job and its artifact.
# @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S12
def test_a_run_made_before_the_split_is_still_selected() -> None:
    legacy_jobs = [{"name": name, "conclusion": "success"} for name in ("static", "integration", "stress", "perf", SHARD)]
    names = ("e2e-visual-attempt-1", "e2e-visual-2-attempt-1", "e2e-visual-3-attempt-1", "e2e-visual-4-attempt-1",
             "e2e-integration-attempt-1", f"{ACCEPTANCE}-attempt-1", "e2e-perf-attempt-1", "studio-reports-attempt-1")
    legacy = named(*names)
    assert chosen(legacy, jobs=legacy_jobs) == (3, "studio-reports-attempt-1")
    assert select.jobs_problem(legacy_jobs) is None
    # Its bare jobs must still be green.
    broken = [{**job, "conclusion": "failure"} if job["name"] == "integration" else job for job in legacy_jobs]
    assert "integration" in (select.jobs_problem(broken) or "")
    # An integration artifact older than the report is stale in a legacy run as well.
    stale = named(*names, "e2e-integration-attempt-2")
    assert chosen(stale, jobs=legacy_jobs) is None
    # Once a part exists the legacy artifact stands in for nothing: both parts are required.
    mixed = named(*names, "e2e-integration-1-attempt-1")
    assert chosen(mixed, jobs=legacy_jobs) is None
    assert "no e2e-integration-2-attempt-<n>" in (check(run(3, "3"), jobs=legacy_jobs, artifacts=mixed) or "")


# D9: once the integration stage has three parts, a run made when it had two is refused.
# @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S12
def test_a_run_made_with_two_integration_parts_is_refused() -> None:
    two_jobs = [job for job in GOOD_JOBS if job["name"] != "integration (3)"]
    two_parts = named(*(name for name in ATTEMPT_1 if name != "e2e-integration-3-attempt-1"))
    assert chosen(two_parts, jobs=two_jobs) is None
    problem = check(run(3, "3"), jobs=two_jobs, artifacts=two_parts) or ""
    assert "integration (3)" in problem
    # Even with the three jobs green, the missing artifact is named.
    assert "no e2e-integration-3-attempt-<n>" in (check(run(3, "3"), artifacts=two_parts) or "")
    # The three-part run is selected.
    assert chosen(named(*ATTEMPT_1)) == (3, "studio-reports-attempt-1")


# @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S12
def test_the_problem_of_a_run_without_its_legs_names_each_leg() -> None:
    problem = select.jobs_problem(concluded("integration (2)", "failure"))
    assert problem and "'integration (1)', 'integration (2)', 'integration (3)'" in problem and "'stress (1)', 'stress (2)'" in problem
    # perf has no legs: it is not among the bare jobs of a run made before the split.
    assert "(or 'integration' and 'stress' of a run made before the split), 'perf' and every" in problem
    assert problem.endswith("not green: integration (2)")


# @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S6
def test_a_run_is_selected_only_with_the_report_artifact_of_its_perf_job() -> None:
    assert "perf" in select.REQUIRED_JOBS and "e2e-perf" in select.STAGE_ARTIFACTS
    assert chosen(named(*ATTEMPT_1)) == (3, "studio-reports-attempt-1")
    without = named(*(name for name in ATTEMPT_1 if name != "e2e-perf-attempt-1"))
    assert chosen(without) is None
    assert "no e2e-perf-attempt-<n>" in (check(run(3, "3"), artifacts=without) or "")
    expired = named(*ATTEMPT_1, expired=("e2e-perf-attempt-1",))
    assert chosen(expired) is None
    assert "e2e-perf-attempt-1 expired" in (check(run(3, "3"), artifacts=expired) or "")
    stale = named(*ATTEMPT_1, "e2e-perf-attempt-2")
    assert chosen(stale) is None
    assert "studio-reports-attempt-1 is older than e2e-perf-attempt-2" in (check(run(3, "3"), artifacts=stale) or "")
    assert chosen(named(*ATTEMPT_1, "e2e-perf-attempt-2", "studio-reports-attempt-2")) == (3, "studio-reports-attempt-2")
