"""Propose the published Copilot plugin commit in the marketplace catalog."""

from __future__ import annotations

import base64
import json
import os
import re
import subprocess
import sys
import tempfile
from pathlib import Path

CATALOG = ".github/plugin/marketplace.json"
PLUGIN = "markdown-okf-schema-studio"
REPOSITORY = "gsemet/markdown-okf-schema-studio"
TAG = re.compile(r"v(?:0|[1-9][0-9]*)\.(?:0|[1-9][0-9]*)\.(?:0|[1-9][0-9]*)")
SHA = re.compile(r"[0-9a-f]{40}")


def command(*args: str, data: object | None = None) -> str:
    result = subprocess.run(
        args, input=None if data is None else json.dumps(data), text=True, capture_output=True
    )
    if result.returncode:
        raise RuntimeError(f"{args[0]} failed: {result.stderr.strip()}")
    return result.stdout.strip()


def api(path: str, method: str = "GET", data: object | None = None) -> dict:
    args = ["gh", "api", "--method", method, f"repos/{REPOSITORY}/{path}"]
    if data is not None:
        args.extend(["--input", "-"])
    return json.loads(command(*args, data=data))


def body(template: str, tag: str, sha: str) -> str:
    sections = {
        "Summary": f"Make the prebuilt {tag} Copilot canvas available from the marketplace.",
        "Deliverables": f"Marketplace catalog → published plugin commit `{sha}`.",
        "Changes": "Pin the catalog to the published plugin commit.",
        "Impacts": "No visual change. New and updated installs receive the prebuilt canvas.",
        "Blast radius": "Grade: **3**. Revert the catalog pin to roll back the distribution change.",
        "Test plan": (
            "The release job published the plugin. Review the pin and run the project gates "
            "before merging; the app-level installation remains to be verified."
        ),
    }
    for heading, content in sections.items():
        marker = f"## {heading}\n"
        if template.count(marker) != 1:
            raise RuntimeError(f"PR template must contain exactly one {heading} heading")
        template = template.replace(marker, f"{marker}\n{content}\n", 1)
    return template.rstrip() + "\n\n## Autonomous decisions\n\n- None.\n"


# @implements_req SwRS-MDOKFSTUDIO-DELIV-042
def propose(tag: str, base: str) -> None:
    if not TAG.fullmatch(tag):
        raise ValueError("Expected a stable vX.Y.Z release tag")
    if os.environ.get("GITHUB_REPOSITORY") != REPOSITORY:
        raise ValueError(f"Expected repository {REPOSITORY}")
    if json.loads(Path("package.json").read_text())["version"] != tag[1:]:
        raise ValueError("Default branch version differs from the release; refusing a stale proposal")

    source = command("git", "rev-parse", f"refs/tags/{tag}^{{commit}}")
    published = api(f"git/ref/tags/copilot-plugin-{tag}")["object"]
    sha = published["sha"]
    if published["type"] != "commit" or not SHA.fullmatch(sha):
        raise ValueError("Published plugin tag does not name a commit")
    commit = api(f"git/commits/{sha}")
    provenance = f"Built from release tag {tag}, source commit {source}."
    if provenance not in commit["message"].splitlines():
        raise ValueError("Published plugin commit does not identify this release source")

    local_head = command("git", "rev-parse", "HEAD")
    remote_head = api(f"git/ref/heads/{base}")["object"]["sha"]
    if local_head != remote_head:
        raise ValueError("Default branch moved since checkout; dispatch again on its current head")

    path = Path(CATALOG)
    catalog = json.loads(path.read_text())
    entries = [entry for entry in catalog["plugins"] if entry["name"] == PLUGIN]
    if len(entries) != 1:
        raise ValueError("Catalog must contain exactly one Studio plugin")
    entry = entries[0]
    expected_source = {"source": "github", "repo": REPOSITORY, "ref": sha}
    if "version" in entry:
        raise ValueError("Catalog entry must not claim a version independently of the pinned build")
    if entry["source"] == expected_source:
        print(f"Catalog already points at {sha}; no pull request needed.")
        return
    entry["source"] = expected_source
    content = json.dumps(catalog, indent=2, ensure_ascii=False) + "\n"
    branch = f"copilot-plugin-catalog/{tag}"

    # A branch is reused only when its catalog already holds this exact proposal.
    refs = json.loads(command("gh", "api", f"repos/{REPOSITORY}/git/matching-refs/heads/{branch}"))
    exact = [ref for ref in refs if ref["ref"] == f"refs/heads/{branch}"]
    update = not exact
    if exact:
        current = api(f"contents/{CATALOG}?ref={branch}")
        existing = base64.b64decode(current["content"]).decode("utf-8")
        if existing == content:
            pass
        elif exact[0]["object"]["sha"] == local_head and existing == path.read_text():
            update = True
        else:
            raise ValueError("Existing proposal branch differs; refusing to overwrite it")
    else:
        api("git/refs", "POST", {"ref": f"refs/heads/{branch}", "sha": local_head})
    if update:
        blob = command("git", "rev-parse", f"HEAD:{CATALOG}")
        api(
            f"contents/{CATALOG}",
            "PUT",
            {
                "message": f"ci: publish the Copilot canvas for {tag}",
                "content": base64.b64encode(content.encode()).decode(),
                "sha": blob,
                "branch": branch,
            },
        )
    prs = json.loads(
        command("gh", "pr", "list", "--repo", REPOSITORY, "--head", branch, "--base", base,
                "--state", "open", "--json", "url")
    )
    if prs:
        print(f"Catalog proposal already exists: {prs[0]['url']}")
        return
    text = body(Path(".github/PULL_REQUEST_TEMPLATE.md").read_text(), tag, sha)
    with tempfile.TemporaryDirectory(prefix="copilot-catalog-pr-") as directory:
        body_file = Path(directory) / "body.md"
        body_file.write_text(text)
        try:
            url = command(
                "gh", "pr", "create", "--repo", REPOSITORY, "--draft", "--base", base,
                "--head", branch, "--title", f"ci: publish the Copilot canvas for {tag}",
                "--body-file", str(body_file),
            )
        except RuntimeError as error:
            raise RuntimeError(
                "The plugin is published and its proposal branch exists, but creating the PR failed. "
                "Check Actions pull-request creation permission, then rerun the release dispatch. "
                f"{error}"
            ) from error
    print(f"Catalog proposal: {url}")


if __name__ == "__main__":
    try:
        if len(sys.argv) != 3:
            raise ValueError("Usage: copilot-plugin-catalog.py vX.Y.Z DEFAULT_BRANCH")
        propose(sys.argv[1], sys.argv[2])
    except (KeyError, OSError, ValueError, RuntimeError, json.JSONDecodeError) as error:
        print(f"copilot-plugin-catalog: {error}", file=sys.stderr)
        sys.exit(1)
