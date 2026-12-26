"""Check that the plugin candidate is prepared separately from the VSIX publication."""

from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parents[2]


# @tests_req SwRS-MDOKFSTUDIO-DELIV-042#S3
# @tests_req SwRS-MDOKFSTUDIO-DELIV-042#S4
def test_candidate_workflow_updates_the_existing_release_branch_without_store_dependencies() -> None:
    workflow = yaml.safe_load((ROOT / ".github/workflows/copilot-plugin-candidate.yml").read_text())
    assert workflow[True]["workflow_dispatch"]["inputs"]["tag"]["required"] is True
    job = workflow["jobs"]["prepare"]
    assert "needs" not in job
    assert job["permissions"] == {"contents": "write", "pull-requests": "read", "actions": "write"}
    assert job["timeout-minutes"] <= 15
    checkout = next(step for step in job["steps"] if str(step.get("uses", "")).startswith("actions/checkout@"))
    assert checkout["with"]["ref"] == "${{ github.sha }}"
    assert checkout["with"]["persist-credentials"] is False
    runs = [step["run"] for step in job["steps"] if "run" in step]
    assert runs == ["just dev-ci", 'just copilot-plugin-candidate "$TAG" "$BRANCH" "$OPERATION" "$PROMOTION"']
    prepare = next(step for step in job["steps"] if step.get("name") == "Prepare candidate and update the release PR")
    assert prepare["env"]["GITHUB_TOKEN"] == "${{ github.token }}"
    assert prepare["env"]["BRANCH"] == "${{ github.ref_name }}"
    assert workflow[True]["workflow_dispatch"]["inputs"]["promotion"]["default"] == "manual"
    assert workflow[True]["workflow_dispatch"]["inputs"]["promotion"]["options"] == ["manual", "automatic"]
    assert job["steps"][-1]["with"]["path"] == "out/reports/copilot-plugin/audit.jsonl"


# @tests_req SwRS-MDOKFSTUDIO-DELIV-042#S3
def test_vsix_release_has_no_plugin_publication_job_or_recovery_switch() -> None:
    release = yaml.safe_load((ROOT / ".github/workflows/release.yml").read_text())
    # comment-issues posts the "Released in" comments (SwRS-MDOKFSTUDIO-DELIV-047); it publishes no plugin.
    # publish sends the VSIX to the registries (SwRS-MDOKFSTUDIO-DELIV-049), not the plugin.
    assert set(release["jobs"]) == {"package", "publish", "comment-issues"}
    assert "publish" not in release[True]["workflow_dispatch"]["inputs"]
    assert "if" not in release["jobs"]["package"]
