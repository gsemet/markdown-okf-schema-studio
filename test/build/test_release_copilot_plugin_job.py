"""Check the release workflow's Copilot plugin publication job."""

from __future__ import annotations

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
RELEASE = ROOT / ".github/workflows/release.yml"
CI = ROOT / ".github/workflows/ci.yml"
DISPATCH = "github.event_name == 'workflow_dispatch'"


def _release() -> dict:
    import yaml

    return yaml.safe_load(RELEASE.read_text())


def _ci_jobs() -> dict[str, dict]:
    import yaml

    return yaml.safe_load(CI.read_text())["jobs"]


def _step(name: str) -> dict:
    steps = [step for step in _release()["jobs"]["package"]["steps"] if step.get("name") == name]
    assert len(steps) == 1, f"release.yml: no single step named {name!r}"
    return steps[0]


# @tests_req SwRS-MDOKFSTUDIO-DELIV-042#S3
def test_every_release_job_keeps_install_scripts_off_and_the_checkout_token_unpersisted() -> None:
    for name, job in _release()["jobs"].items():
        installs = [str(step["run"]) for step in job["steps"] if "npm ci" in str(step.get("run", ""))]
        assert installs and all("--ignore-scripts" in run for run in installs), f"job {name}"
        for step in job["steps"]:
            if str(step.get("uses", "")).startswith("actions/checkout@"):
                assert step["with"].get("persist-credentials") is False, f"{name}: checkout persists the token"


def _plugin_job() -> dict:
    return _release()["jobs"]["copilot-plugin"]


# @tests_req SwRS-MDOKFSTUDIO-DELIV-042#S3
def test_release_dispatch_chooses_between_the_vsix_and_the_copilot_plugin() -> None:
    publish = _release()[True]["workflow_dispatch"]["inputs"]["publish"]
    assert publish["type"] == "choice" and publish["default"] == "vsix" and publish["required"] is False
    assert publish["options"] == ["vsix", "copilot-plugin"]
    assert "push" in _release()[True], "the tag push still releases the VSIX"


# @tests_req SwRS-MDOKFSTUDIO-DELIV-042#S3
def test_the_vsix_job_is_skipped_on_the_copilot_plugin_dispatch_and_runs_on_every_other_event() -> None:
    condition = str(_release()["jobs"]["package"]["if"])
    # A tag push has no `inputs.publish`; a dispatch without `publish` (the version push of CI) has the default.
    assert condition == "github.event_name != 'workflow_dispatch' || inputs.publish != 'copilot-plugin'"


# @tests_req SwRS-MDOKFSTUDIO-DELIV-042#S3
def test_the_copilot_plugin_job_publishes_and_proposes_on_release() -> None:
    job = _plugin_job()
    assert job["needs"] == "package"
    assert "needs.package.result == 'success'" in job["if"]
    assert "inputs.publish == 'copilot-plugin'" in job["if"]
    assert "needs.package.result == 'skipped'" in job["if"]
    assert "!cancelled()" in job["if"]
    assert job["permissions"] == {"contents": "write", "pull-requests": "write"}
    assert isinstance(job["timeout-minutes"], int) and job["timeout-minutes"] <= 15
    assert "environment" not in job, "the release environment holds the store publication"
    text = json.dumps(job)
    for store in ("vsce", "ovsx", "action-gh-release", "package:embed"):
        assert store not in text, f"the plugin job must not publish a release or a store ({store})"
    runs = [str(step.get("run", "")) for step in job["steps"]]
    publish = runs.index('node scripts/copilot-plugin-publish.mjs "$RELEASE_TAG" --push')
    assert runs[-1].strip() == 'python3 scripts/copilot-plugin-catalog.py "$RELEASE_TAG" "$DEFAULT_BRANCH"'
    build = [index for index, run in enumerate(runs) if run.strip() == "npm run package:copilot"]
    assert len(build) == 1 and build[0] < publish < len(runs) - 1


# @tests_req SwRS-MDOKFSTUDIO-DELIV-042#S3
def test_the_copilot_plugin_job_verifies_the_tag_like_the_vsix_job_and_keeps_the_token_to_the_push() -> None:
    job = _plugin_job()
    steps = job["steps"]
    verify = [s for s in steps if s.get("name") == "Verify release tag"]
    assert len(verify) == 1 and verify[0]["run"] == _step("Verify release tag")["run"]
    assert job["env"]["RELEASE_TAG"] == "${{ inputs.tag || github.ref_name }}"
    checkout = [s for s in steps if str(s.get("uses", "")).startswith("actions/checkout@")][0]
    assert checkout["with"]["ref"] == "${{ inputs.tag || github.ref_name }}" and checkout["with"]["fetch-depth"] == 0
    names = [s.get("name") for s in steps]
    assert names.index("Verify release tag") < names.index("Package the Copilot plugin")
    carriers = [s for s in steps if "GITHUB_TOKEN" in json.dumps(s.get("env", {}))]
    assert [s["name"] for s in carriers] == ["Publish the Copilot plugin"]
    assert carriers[0]["env"] == {"GITHUB_TOKEN": "${{ github.token }}"}
    proposal = [s for s in steps if s.get("name") == "Propose the published catalog pin"][0]
    assert proposal["env"]["GH_TOKEN"] == "${{ github.token }}"
    assert names.index("Publish the Copilot plugin") < names.index("Check out the current catalog") < names.index(proposal["name"])


# @tests_req SwRS-MDOKFSTUDIO-DELIV-042#S3
def test_the_version_push_of_ci_dispatches_the_full_release_without_a_publish_input() -> None:
    step = [s for s in _ci_jobs()["release"]["steps"] if s.get("name") == "Dispatch Release VSIX with the tag"][0]
    assert "publish" not in step["run"], "CI selects the full release by default"
