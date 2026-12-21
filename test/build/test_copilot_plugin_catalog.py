"""Exercise catalog proposals without writing to GitHub."""

import base64
import importlib.util
import json
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[2]
spec = importlib.util.spec_from_file_location("catalog_proposal", ROOT / "scripts/copilot-plugin-catalog.py")
assert spec and spec.loader
proposal = importlib.util.module_from_spec(spec)
spec.loader.exec_module(proposal)

SOURCE = "1" * 40
PUBLISHED = "2" * 40
HEAD = "3" * 40


@pytest.fixture
def release(tmp_path, monkeypatch):
    monkeypatch.chdir(tmp_path)
    monkeypatch.setenv("GITHUB_REPOSITORY", proposal.REPOSITORY)
    (tmp_path / "package.json").write_text('{"version":"1.2.3"}')
    catalog = tmp_path / proposal.CATALOG
    catalog.parent.mkdir(parents=True)
    catalog.write_text(json.dumps({
        "plugins": [{"name": proposal.PLUGIN, "source": {
            "source": "github", "repo": proposal.REPOSITORY, "ref": "0" * 40,
        }}],
    }, indent=2) + "\n")
    (catalog.parent.parent / "PULL_REQUEST_TEMPLATE.md").write_text(
        (ROOT / ".github/PULL_REQUEST_TEMPLATE.md").read_text()
    )
    state = {"branch": None, "content": None, "prs": [], "writes": [], "source": SOURCE}

    def api(path, method="GET", data=None):
        if path == "git/ref/tags/copilot-plugin-v1.2.3":
            return {"object": {"type": "commit", "sha": PUBLISHED}}
        if path == f"git/commits/{PUBLISHED}":
            return {"message": f"Publish\n\nBuilt from release tag v1.2.3, source commit {state['source']}."}
        if path == "git/ref/heads/main":
            return {"object": {"sha": HEAD}}
        if path.startswith("contents/") and method == "GET":
            return {"content": base64.b64encode(state["content"].encode()).decode()}
        state["writes"].append((path, method, data))
        if path == "git/refs":
            state["branch"] = HEAD
        elif path == f"contents/{proposal.CATALOG}" and method == "PUT":
            state["content"] = base64.b64decode(data["content"]).decode()
            state["branch"] = "4" * 40
        else:
            raise AssertionError((path, method))
        return {}

    def command(*args, data=None):
        if args[:2] == ("git", "rev-parse"):
            return SOURCE if args[2].startswith("refs/tags/") else HEAD
        if args[:2] == ("gh", "api"):
            return json.dumps([] if state["branch"] is None else [{
                "ref": "refs/heads/copilot-plugin-catalog/v1.2.3",
                "object": {"sha": state["branch"]},
            }])
        if args[:3] == ("gh", "pr", "list"):
            return json.dumps(state["prs"])
        if args[:3] == ("gh", "pr", "create"):
            body = Path(args[args.index("--body-file") + 1]).read_text()
            assert PUBLISHED in body and "## Autonomous decisions" in body
            assert "--draft" in args
            state["prs"] = [{"url": "https://github.com/gsemet/markdown-okf-schema-studio/pull/1"}]
            return state["prs"][0]["url"]
        raise AssertionError(args)

    monkeypatch.setattr(proposal, "api", api)
    monkeypatch.setattr(proposal, "command", command)
    return state


# @tests_req SwRS-MDOKFSTUDIO-DELIV-042#S4
def test_proposes_published_sha_and_reuses_the_existing_pr(release):
    proposal.propose("v1.2.3", "main")
    assert json.loads(release["content"])["plugins"][0]["source"]["ref"] == PUBLISHED
    assert [write[1] for write in release["writes"]] == ["POST", "PUT"]
    proposal.propose("v1.2.3", "main")
    assert len(release["writes"]) == 2
    assert len(release["prs"]) == 1


# @tests_req SwRS-MDOKFSTUDIO-DELIV-042#S4
def test_resumes_an_interrupted_proposal_branch(release):
    release["branch"] = HEAD
    release["content"] = Path(proposal.CATALOG).read_text()
    proposal.propose("v1.2.3", "main")
    assert [write[1] for write in release["writes"]] == ["PUT"]


# @tests_req SwRS-MDOKFSTUDIO-DELIV-042#S4
def test_refuses_foreign_branch_or_invalid_provenance(release):
    release["branch"] = "4" * 40
    release["content"] = "another proposal"
    with pytest.raises(ValueError, match="refusing to overwrite"):
        proposal.propose("v1.2.3", "main")
    assert not release["writes"]
    release["branch"] = None
    release["source"] = "f" * 40
    with pytest.raises(ValueError, match="does not identify"):
        proposal.propose("v1.2.3", "main")
    assert not release["writes"]


# @tests_req SwRS-MDOKFSTUDIO-DELIV-042#S4
def test_refuses_stale_release_without_writes(release):
    Path("package.json").write_text('{"version":"1.2.4"}')
    with pytest.raises(ValueError, match="stale proposal"):
        proposal.propose("v1.2.3", "main")
    assert not release["writes"]


# @tests_req SwRS-MDOKFSTUDIO-DELIV-042#S4
def test_pr_permission_failure_is_reported_and_the_branch_can_be_reused(release, monkeypatch):
    original = proposal.command

    def denied(*args, data=None):
        if args[:3] == ("gh", "pr", "create"):
            raise RuntimeError("PR creation forbidden")
        return original(*args, data=data)

    monkeypatch.setattr(proposal, "command", denied)
    with pytest.raises(RuntimeError, match="plugin is published.*proposal branch exists"):
        proposal.propose("v1.2.3", "main")
    assert len(release["writes"]) == 2
    monkeypatch.setattr(proposal, "command", original)
    proposal.propose("v1.2.3", "main")
    assert len(release["writes"]) == 2
    assert len(release["prs"]) == 1
