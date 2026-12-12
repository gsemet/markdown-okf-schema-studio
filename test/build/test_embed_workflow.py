"""The CI wiring of the embeddable Studio's proof (CR 597): the target `ci-embed`, the job `embed`, the
order of `just preflight`, and the install of the sample application's own dependencies."""

from __future__ import annotations

import json
from pathlib import Path

from test_workflows import ATTEMPT_SUFFIX, _ci_jobs, _needs, _uploads

ROOT = Path(__file__).resolve().parents[2]


def test_ci_embed_is_its_own_target_and_preflight_runs_it_after_the_viewer_graph() -> None:
    justfile = (ROOT / "justfile").read_text()
    recipe = justfile.split("\nci-embed:")[1].split("\n\n")[0]
    assert "STUDIO_REQUIRE_CHROMIUM=1 {{ npm }} run test:embed" in recipe
    assert recipe.index("run test:embed") < recipe.index("ci-embed: passed") < recipe.index("ci-embed: FAILED")
    preflight = justfile.split("\npreflight: ")[1].split("\n\n")[0]
    assert preflight.index("just ci-viewer-graph") < preflight.index("just ci-embed") < preflight.index("just ci-integration")
    assert preflight.index('"{{ os() }}" == "windows"') < preflight.index("just ci-embed"), "skipped on Windows"
    scripts = json.loads((ROOT / "package.json").read_text())["scripts"]
    assert "scripts/embed-sample.mjs" in scripts["test:embed"] and "out/test/embed/" in scripts["test:embed"]


def test_the_embed_job_has_its_own_time_budget_and_gates_the_checks() -> None:
    jobs = _ci_jobs()
    job = jobs["embed"]
    assert job["timeout-minutes"] == 15
    runs = [s["run"] for s in job["steps"] if "run" in s]
    assert "just dev-ci visual" in runs and "just ci-embed" in runs
    assert _uploads(jobs)["embed"] == ["reports-embed" + ATTEMPT_SUFFIX]
    assert "embed" in _needs(jobs["checks"])
    for name in ("visual", "visual-2", "visual-3", "visual-4", "viewer-graph"):
        assert "just ci-embed" not in [s.get("run") for s in jobs[name]["steps"]]


def test_the_embed_sample_installs_with_dev_and_dev_ci_but_not_for_the_security_stage() -> None:
    justfile = (ROOT / "justfile").read_text()
    install = "{{ npm }} --prefix examples/embed-vite ci --ignore-scripts"
    assert install in justfile.split("\ndev: ")[1].split("\n\n")[0]
    dev_ci = justfile.split('\ndev-ci STAGE="":')[1].split("\n\n")[0]
    security_branch = dev_ci.split("security)")[1].split(";;")[0]
    assert install not in security_branch and dev_ci.count(install) == 1
    assert "examples/embed-vite" in justfile.split("\nupdate:")[1].split("\n\n")[0]
    assert "--prefix examples/embed-vite audit" in justfile.split("\naudit:")[1].split("\n\n")[0]
    dependabot = (ROOT / ".github/dependabot.yml").read_text()
    assert "directory: /examples/embed-vite" in dependabot
