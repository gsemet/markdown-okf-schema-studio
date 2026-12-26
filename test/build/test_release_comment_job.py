"""Check the ``comment-issues`` job of the release workflow, read from the repository at the head under test."""

from __future__ import annotations

from pathlib import Path
from typing import Any

import yaml

ROOT = Path(__file__).resolve().parents[2]
RELEASE = ROOT / ".github/workflows/release.yml"


def _release() -> dict[str, Any]:
    return yaml.safe_load(RELEASE.read_text(encoding="utf-8"))


def _job() -> dict[str, Any]:
    return _release()["jobs"]["comment-issues"]


# @tests_req SwRS-MDOKFSTUDIO-DELIV-047#S1
def test_the_comment_job_runs_once_the_publish_job_succeeded_with_no_other_condition() -> None:
    job = _job()
    assert job["needs"] == "publish"
    assert "if" not in job
    assert all("if" not in step for step in job["steps"])


# @tests_req SwRS-MDOKFSTUDIO-DELIV-047#S1
def test_the_comment_job_runs_outside_the_release_environment() -> None:
    assert "environment" not in _job()
    assert _release()["jobs"]["publish"]["environment"] == "release"


# @tests_req SwRS-MDOKFSTUDIO-DELIV-047#S1
def test_only_the_comment_job_may_write_issues_and_the_other_permissions_are_unchanged() -> None:
    release = _release()
    assert release["permissions"] == {"contents": "read"}
    assert release["jobs"]["package"]["permissions"] == {"contents": "read"}
    assert release["jobs"]["publish"]["permissions"] == {"contents": "write", "id-token": "write"}
    assert _job()["permissions"] == {"contents": "read", "pull-requests": "read", "issues": "write"}
    for name, job in release["jobs"].items():
        assert ("issues" in job["permissions"]) == (name == "comment-issues"), name


# @tests_req SwRS-MDOKFSTUDIO-DELIV-047#S1
def test_the_comment_job_checks_out_the_full_history_without_persisting_the_token() -> None:
    checkout = next(step for step in _job()["steps"] if str(step.get("uses", "")).startswith("actions/checkout@"))
    assert checkout["with"]["fetch-depth"] == 0
    assert checkout["with"]["persist-credentials"] is False
    assert "ref" not in checkout["with"]  # the workflow's own ref: the script of main on the version push


# @tests_req SwRS-MDOKFSTUDIO-DELIV-047#S1
def test_the_comment_job_runs_the_script_with_the_release_tag_and_no_dry_run() -> None:
    job = _job()
    runs = [step["run"] for step in job["steps"] if "run" in step]
    assert runs == ['uv run --no-project python scripts/release_comments.py "$RELEASE_TAG"']
    assert "--dry-run" not in runs[0]
    assert job["env"]["RELEASE_TAG"] == "${{ inputs.tag || github.ref_name }}"
    assert job["env"]["GH_TOKEN"] == "${{ github.token }}"
