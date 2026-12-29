"""Check the agent plugin manifests that package the agent skills.

Every manifest `version` equals `package.json`; the GitHub Copilot catalog follows the Copilot CLI
`marketplace.json` reference; the Claude Code and Codex catalogs serve the plugin from the release
tag of the package version; the Agent Plugins manifest validates against the
published 1.0.0 JSON Schema (pinned copy under `test/fixtures/agent-plugins/`); the Codex manifest
carries a complete `interface` object whose assets are files of the repository; every host reads
the single skill trees, never a copy; the VSIX does not ship the manifests.

`just security-scan` runs this file in an environment that has pytest and jsonschema: it imports
no other package outside the standard library.
"""

from __future__ import annotations

import copy
import json
import re
import subprocess
from pathlib import Path, PurePosixPath, PureWindowsPath

import jsonschema
import pytest

# @tests_req SwRS-MDOKFSTUDIO-DELIV-003#S1
# @tests_req SwRS-MDOKFSTUDIO-DELIV-003#S2
# @tests_req SwRS-MDOKFSTUDIO-DELIV-004#S1

ROOT = Path(__file__).resolve().parents[2]
SKILL = "writing-for-markdown-okf-schema-studio"
REVIEW_SKILL = "review"
PLUGIN = "markdown-okf-schema-studio"
SCHEMA = ROOT / "test/fixtures/agent-plugins/plugin.schema.1.0.0.json"
COPILOT_CATALOG = Path(".github/plugin/marketplace.json")
CLAUDE_CATALOG = Path(".claude-plugin/marketplace.json")
CODEX_CATALOG = Path(".agents/plugins/marketplace.json")
CODEX_MANIFEST = Path(".codex-plugin/plugin.json")
KEBAB = re.compile(r"[a-z0-9]+(-[a-z0-9]+)*")
REPOSITORY = "gsemet/markdown-okf-schema-studio"
# The plugin source of each catalog that serves released files, without its `ref`.
RELEASE_SOURCES = {
    CLAUDE_CATALOG: {"source": "github", "repo": REPOSITORY},
    CODEX_CATALOG: {"source": "url", "url": f"https://github.com/{REPOSITORY}.git"},
}
CANVAS_BUILD = "com.github.copilot/extensions/markdown-studio/build"
VSIX_EXCLUDED = ("plugin.json", ".claude-plugin/**", ".codex-plugin/**", ".agents/**", "com.github.copilot/**")
# The fields of the Codex `interface` object, by what each one holds.
INTERFACE_TEXTS = ("displayName", "shortDescription", "longDescription", "developerName", "category")
INTERFACE_URLS = ("websiteURL", "privacyPolicyURL", "termsOfServiceURL")
INTERFACE_ASSETS = ("composerIcon", "logo")
INTERFACE_LISTS = ("capabilities", "screenshots")
CAPABILITIES = ("Interactive", "Read", "Write")
# Every file that carries the plugin version, as a path and the JSON keys leading to it.
VERSIONED = [
    (Path("plugin.json"), ()),
    (Path(".claude-plugin/plugin.json"), ()),
    (CODEX_MANIFEST, ()),
]


def load(path: Path) -> dict:
    return json.loads((ROOT / path).read_text(encoding="utf-8"))


def package_version() -> str:
    return load(Path("package.json"))["version"]


def tracked_files() -> set[str]:
    """The paths Git tracks, relative to the repository root, with forward slashes."""
    listed = subprocess.check_output(["git", "ls-files", "-z"], cwd=ROOT)
    return set(listed.decode("utf-8").split("\0"))


def asset_problem(value: object, tracked: set[str]) -> str | None:
    """Why `value` is not a `./` path to a tracked file inside the repository, or None."""
    if not isinstance(value, str) or not value:
        return "is missing"
    if PurePosixPath(value).is_absolute() or PureWindowsPath(value).anchor:
        return f"is not a relative path: {value}"
    if ".." in PureWindowsPath(value).parts:
        return f"leaves the repository: {value}"
    if not value.startswith("./"):
        return f"does not start with ./: {value}"
    if value.removeprefix("./") not in tracked:
        return f"names no tracked file: {value}"
    return None


def copilot_source_problem(source: object) -> str | None:
    """Why a Copilot catalog `source` is not one the CLI reference documents for this plugin, or None.

    The GitHub source names a protected publication tag containing the plugin build.
    """
    if not isinstance(source, dict) or source.get("source") != "github":
        return f"is not a github source object: {source!r}"
    if source.get("repo") != REPOSITORY:
        return f"names another repository: {source.get('repo')!r}"
    if not isinstance(source.get("ref"), str) or not re.fullmatch(
        r"copilot-plugin-v(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)(?:\.[1-9]\d*)?",
        source["ref"],
    ):
        return f"does not name a protected plugin tag: {source.get('ref')!r}"
    if set(source) != {"source", "repo", "ref"}:
        return f"has an undocumented key: {sorted(source)}"
    return None


def release_source_problem(catalog: Path, source: object, version: str) -> str | None:
    """Why a `source` does not serve this repository at the release tag of `version`, or None."""
    expected = RELEASE_SOURCES[catalog]
    if not isinstance(source, dict) or source.get("source") != expected["source"]:
        return f"is not a {expected['source']} source object: {source!r}"
    for key, value in expected.items():
        if source.get(key) != value:
            return f"names another repository: {source.get(key)!r}"
    if source.get("ref") != f"v{version}":
        return f"does not name the release tag v{version}: {source.get('ref')!r}"
    if set(source) != {*expected, "ref"}:
        return f"has an undocumented key: {sorted(source)}"
    return None


def codex_manifest_problems(manifest: dict, tracked: set[str]) -> list[str]:
    """Everything that makes the Codex manifest incomplete or unsafe, one line per problem."""
    problems = []
    if manifest.get("name") != PLUGIN:
        problems.append(f"name is not {PLUGIN}")
    if "skills" in manifest:
        problems.append("skills redirects the default skill scan")
    interface = manifest.get("interface")
    if not isinstance(interface, dict):
        return [*problems, "interface is missing"]
    for field in INTERFACE_TEXTS:
        value = interface.get(field)
        if not isinstance(value, str) or not value.strip():
            problems.append(f"interface.{field} is missing")
    for field in INTERFACE_URLS:
        if not str(interface.get(field, "")).startswith("https://"):
            problems.append(f"interface.{field} is not an https:// address")
    for field in INTERFACE_LISTS:
        if not isinstance(interface.get(field), list) or not interface[field]:
            problems.append(f"interface.{field} is not a non-empty list")
    capabilities, screenshots = (
        interface[field] if isinstance(interface.get(field), list) else [] for field in INTERFACE_LISTS
    )
    problems.extend(
        f"interface.capabilities has an unknown value: {value}"
        for value in capabilities
        if value not in CAPABILITIES
    )
    assets = [(field, interface.get(field)) for field in INTERFACE_ASSETS]
    assets += [(f"screenshots[{index}]", value) for index, value in enumerate(screenshots)]
    for field, value in assets:
        problem = asset_problem(value, tracked)
        if problem:
            problems.append(f"interface.{field} {problem}")
    return problems


def unexcluded_manifests(vscodeignore: str) -> list[str]:
    """The manifest patterns that the text of a `.vscodeignore` does not exclude."""
    ignored = vscodeignore.split()
    return [pattern for pattern in VSIX_EXCLUDED if pattern not in ignored]


# @tests_req SwRS-MDOKFSTUDIO-DELIV-004#S2
@pytest.mark.parametrize(("path", "keys"), VERSIONED, ids=lambda v: str(v))
def test_manifest_version_matches_package(path: Path, keys: tuple[str, ...]) -> None:
    """Fail when a plugin manifest version drifts from package.json."""
    node = load(path)
    for key in keys:
        node = node[key]
    assert node["version"] == package_version(), f"{path} drifted from package.json"


# @tests_req SwRS-MDOKFSTUDIO-DELIV-004#S2
def test_marketplace_entries_do_not_pin_another_version() -> None:
    """A marketplace plugin entry carries no version, or the package version."""
    for path in (Path(".claude-plugin/marketplace.json"), COPILOT_CATALOG):
        for entry in load(path)["plugins"]:
            assert entry.get("version", package_version()) == package_version(), path


def test_copilot_catalog_follows_the_copilot_cli_reference() -> None:
    """The Copilot catalog has the required fields and limits of the Copilot CLI reference.

    https://docs.github.com/en/copilot/reference/copilot-cli-reference/cli-plugin-reference
    """
    catalog = load(COPILOT_CATALOG)
    assert "$schema" not in catalog
    assert KEBAB.fullmatch(catalog["name"]) and len(catalog["name"]) <= 64
    assert isinstance(catalog["owner"]["name"], str) and catalog["owner"]["name"]
    assert set(catalog["owner"]) <= {"name", "email"}
    assert set(catalog.get("metadata", {})) <= {"description", "version", "pluginRoot"}
    assert catalog["plugins"], "the catalog lists no plugin"
    for entry in catalog["plugins"]:
        assert KEBAB.fullmatch(entry["name"]) and len(entry["name"]) <= 64
        assert copilot_source_problem(entry["source"]) is None, entry["source"]
        assert "version" not in entry
        assert len(entry.get("description", "")) <= 1024


@pytest.mark.parametrize(
    ("source", "reason"),
    [
        ("./", "not a github source object"),
        ({"source": "url", "url": "https://example.com/plugin.git"}, "not a github source object"),
        ({"source": "github", "repo": "someone/else", "ref": "0" * 40}, "another repository"),
        ({"source": "github", "repo": REPOSITORY, "ref": "copilot-plugin"}, "protected plugin tag"),
        ({"source": "github", "repo": REPOSITORY}, "protected plugin tag"),
        ({"source": "github", "repo": REPOSITORY, "ref": "0" * 40}, "protected plugin tag"),
        ({"source": "github", "repo": REPOSITORY, "ref": "copilot-plugin-v1.0.0", "branch": "x"}, "undocumented key"),
    ],
)
def test_a_copilot_catalog_source_that_is_not_ours_is_refused(source: object, reason: str) -> None:
    """A source outside the documented forms, or one that names another repository or branch, is refused."""
    assert reason in str(copilot_source_problem(source))


@pytest.mark.parametrize("tag", ["copilot-plugin-v1.0.0", "copilot-plugin-v1.0.0.1"])
def test_a_github_source_pinned_to_a_tag_is_accepted(tag: str) -> None:
    """Accept a protected publication or packaging revision tag."""
    source = {"source": "github", "repo": REPOSITORY, "ref": tag}
    assert copilot_source_problem(source) is None


# @tests_req SwRS-MDOKFSTUDIO-DELIV-003#S1
# @tests_req SwRS-MDOKFSTUDIO-DELIV-004#S2
@pytest.mark.parametrize("catalog", RELEASE_SOURCES, ids=str)
def test_released_catalog_serves_the_tag_of_the_package_version(catalog: Path) -> None:
    """The Claude Code and Codex installs read the files of the last release, not of `main`."""
    for entry in load(catalog)["plugins"]:
        assert release_source_problem(catalog, entry["source"], package_version()) is None


# @tests_req SwRS-MDOKFSTUDIO-DELIV-003#S2
@pytest.mark.parametrize("catalog", RELEASE_SOURCES, ids=str)
@pytest.mark.parametrize(
    ("change", "reason"),
    [
        ("./", "source object"),
        ({"ref": "main"}, "release tag"),
        ({"ref": "v0.0.1"}, "release tag"),
        ({"repo": "someone/else", "url": "https://github.com/someone/else.git"}, "another repository"),
        ({"branch": "main"}, "undocumented key"),
    ],
)
def test_a_released_catalog_source_that_is_not_the_release_is_refused(
    catalog: Path, change: str | dict, reason: str
) -> None:
    """A changed copy of a shipped source (a folder, a branch, another repository or version) is refused."""
    source = load(catalog)["plugins"][0]["source"]
    if isinstance(change, dict):
        # Only the key that this host uses to name the repository is changed.
        change = {**source, **{k: v for k, v in change.items() if k in source or k == "branch"}}
    assert reason in str(release_source_problem(catalog, change, package_version()))


def test_agent_plugins_manifest_matches_published_schema() -> None:
    """Validate the root plugin.json against the pinned Agent Plugins 1.0.0 schema."""
    schema = json.loads(SCHEMA.read_text())
    manifest = load(Path("plugin.json"))
    jsonschema.Draft202012Validator(schema).validate(manifest)
    assert manifest["$schema"] == schema["$id"]
    assert manifest["name"] == PLUGIN


def test_agent_plugins_schema_rejects_unknown_keys() -> None:
    """The pinned schema is strict, so an invented key in plugin.json would fail it."""
    manifest = {**load(Path("plugin.json")), "skills": "./skills"}
    with pytest.raises(jsonschema.ValidationError):
        jsonschema.Draft202012Validator(json.loads(SCHEMA.read_text())).validate(manifest)


def test_hosts_share_one_names_and_one_skill_tree() -> None:
    """All manifests name the same plugin and serve this repository; exactly one SKILL.md of each skill exists."""
    assert load(Path(".claude-plugin/plugin.json"))["name"] == PLUGIN
    claude = load(CLAUDE_CATALOG)
    codex = load(CODEX_CATALOG)
    copilot = load(COPILOT_CATALOG)
    assert copilot["name"] == claude["name"] == PLUGIN
    assert [p["name"] for p in claude["plugins"]] == [PLUGIN]
    assert [p["name"] for p in copilot["plugins"]] == [PLUGIN]
    assert copilot_source_problem(copilot["plugins"][0]["source"]) is None
    assert "version" not in copilot["plugins"][0]
    assert [p["name"] for p in codex["plugins"]] == [PLUGIN]
    assert (ROOT / "skills" / SKILL / "SKILL.md").is_file()
    found = [p.relative_to(ROOT) for p in ROOT.rglob("SKILL.md")]
    # out/ is build output: it holds the export that the security scan reads.
    copies = [
        p
        for p in found
        if SKILL in p.parts and p.parts[0] != "out" and "node_modules" not in p.parts and ".venv" not in p.parts
    ]
    assert copies == [Path("skills") / SKILL / "SKILL.md"], f"duplicate skill copies: {copies}"
    assert (ROOT / "skills" / REVIEW_SKILL / "SKILL.md").is_file()
    reviews = [
        p
        for p in found
        if p.name == "SKILL.md"
        and p.parent.name == REVIEW_SKILL
        and p.parts[0] not in ("out", "node_modules", ".venv")
        and "node_modules" not in p.parts
        and ".venv" not in p.parts
    ]
    assert reviews == [Path("skills") / REVIEW_SKILL / "SKILL.md"], f"duplicate review skill copies: {reviews}"
    for manifest in (Path("plugin.json"), Path(".claude-plugin/plugin.json"), CODEX_MANIFEST):
        # No manifest redirects the skill location: the default root `skills/` scan applies.
        assert "skills" not in load(manifest)


def test_codex_manifest_is_complete_as_shipped() -> None:
    """The Codex manifest of the repository has every interface field, and its assets exist."""
    assert codex_manifest_problems(load(CODEX_MANIFEST), tracked_files()) == []


@pytest.mark.parametrize("field", [*INTERFACE_TEXTS, *INTERFACE_URLS, *INTERFACE_ASSETS, *INTERFACE_LISTS])
def test_codex_manifest_with_a_missing_interface_field_is_refused(field: str) -> None:
    """A copy of the shipped manifest without one interface field is refused, naming the field."""
    manifest = copy.deepcopy(load(CODEX_MANIFEST))
    del manifest["interface"][field]
    problems = codex_manifest_problems(manifest, tracked_files())
    assert len(problems) == 1 and problems[0].startswith(f"interface.{field} "), problems


@pytest.mark.parametrize("field", [*INTERFACE_ASSETS, "screenshots"])
@pytest.mark.parametrize(
    ("value", "reason"),
    [
        ("/images/logo.png", "is not a relative path"),
        ("C:/images/logo.png", "is not a relative path"),
        ("./../images/logo.png", "leaves the repository"),
        ("../images/logo.png", "leaves the repository"),
        ("images/logo.png", "does not start with ./"),
        ("./images/no-such-image.png", "names no tracked file"),
    ],
)
def test_codex_manifest_with_an_unsafe_asset_path_is_refused(field: str, value: str, reason: str) -> None:
    """A copy of the shipped manifest with one asset path absolute, outside or unknown is refused."""
    manifest = copy.deepcopy(load(CODEX_MANIFEST))
    if field == "screenshots":
        manifest["interface"][field][0] = value
    else:
        manifest["interface"][field] = value
    problems = codex_manifest_problems(manifest, tracked_files())
    assert len(problems) == 1 and reason in problems[0], problems


def test_codex_manifest_with_an_unknown_capability_is_refused() -> None:
    """A capability outside `Interactive`, `Read` and `Write` is refused."""
    manifest = copy.deepcopy(load(CODEX_MANIFEST))
    manifest["interface"]["capabilities"] = ["Read", "Network"]
    assert codex_manifest_problems(manifest, tracked_files()) == [
        "interface.capabilities has an unknown value: Network"
    ]


# @tests_req SwRS-MDOKFSTUDIO-DELIV-042#S1
def test_copilot_canvas_extension_manifest_is_valid() -> None:
    """The Copilot plugin ships the Studio canvas extension manifest and runtime entrypoint."""
    ext_dir = Path("com.github.copilot/extensions/markdown-studio")
    manifest = load(ext_dir / "extension.json")
    assert manifest.get("version") == 1
    assert manifest.get("initialization") == "module"
    canvases = manifest.get("canvases")
    assert isinstance(canvases, list) and len(canvases) == 1
    canvas = canvases[0]
    assert canvas.get("id") == "markdown-studio"
    action_names = [action.get("name") for action in canvas.get("actions", [])]
    assert action_names == ["status", "comments", "reply"]
    assert (ROOT / ext_dir / "extension.mjs").is_file()
    assert "package:copilot" in load(Path("package.json")).get("scripts", {})


# @tests_req SwRS-MDOKFSTUDIO-DELIV-042#S3
def test_the_copilot_plugin_manifests_name_the_canvas() -> None:
    """The Copilot-facing descriptions say the plugin carries the canvas; the other hosts have none."""
    assert "canvas" in load(Path("plugin.json"))["description"]
    assert "canvas" in load(COPILOT_CATALOG)["plugins"][0]["description"]
    for manifest in (Path(".claude-plugin/plugin.json"), CODEX_MANIFEST):
        assert "canvas" not in load(manifest)["description"]


# @tests_req SwRS-MDOKFSTUDIO-DELIV-042#S3
def test_the_canvas_build_is_never_tracked_by_git() -> None:
    """The ~32 MB canvas build stays out of the history: ignored, and published to its own branch."""
    assert [path for path in tracked_files() if path.startswith(f"{CANVAS_BUILD}/")] == []
    ignored = subprocess.run(
        ["git", "check-ignore", "--quiet", f"{CANVAS_BUILD}/host.cjs"], cwd=ROOT, check=False
    )
    assert ignored.returncode == 0, ".gitignore no longer excludes the canvas build"
    assert f"/{CANVAS_BUILD}/" in (ROOT / ".gitignore").read_text().splitlines()


# @tests_req SwRS-MDOKFSTUDIO-DELIV-042#S2
def test_vsix_does_not_ship_the_plugin_manifests() -> None:
    """.vscodeignore keeps the manifests and Copilot canvas extension out of the extension package."""
    assert unexcluded_manifests((ROOT / ".vscodeignore").read_text()) == []


def test_vscodeignore_without_the_codex_pattern_is_refused() -> None:
    """A copy of `.vscodeignore` that would ship the Codex manifest or Copilot canvas is refused."""
    shipped = (ROOT / ".vscodeignore").read_text().splitlines()
    without = "\n".join(line for line in shipped if line != ".codex-plugin/**")
    assert unexcluded_manifests(without) == [".codex-plugin/**"]
    without_copilot = "\n".join(line for line in shipped if line != "com.github.copilot/**")
    assert unexcluded_manifests(without_copilot) == ["com.github.copilot/**"]
