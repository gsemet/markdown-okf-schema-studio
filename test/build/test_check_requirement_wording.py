"""Unit tests for the wording check of the requirements bundle."""

from __future__ import annotations

import importlib.util
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
spec = importlib.util.spec_from_file_location("check_requirement_wording", ROOT / "scripts/check_requirement_wording.py")
assert spec and spec.loader
crw = importlib.util.module_from_spec(spec)
spec.loader.exec_module(crw)

GOOD = "When a writer opens a file, Markdown OKF Studio SHALL show it."


def rules(title: str, description: str) -> list[str]:
    return [rule for rule, _ in crw.check_text(title, description)]


def write(root: Path, name: str, lifecycle: str, title: str, description: str) -> None:
    folder = root / "tiers" / "swrs" / "gfm"
    folder.mkdir(parents=True, exist_ok=True)
    (folder / f"{name}.md").write_text(
        f"---\nid: {name}\nreq_lifecycle: {lifecycle}\ntitle: {title}\ndescription: {description}\n---\n\n# T\n",
        encoding="utf-8",
    )


def test_a_good_requirement_has_no_warning() -> None:
    assert rules("A writer opens a file", GOOD) == []


# @tests_req SwRS-MDOKFSTUDIO-DELIV-037#S2
# @tests_req SwRS-MDOKFSTUDIO-DELIV-037#S3
def test_one_shall() -> None:
    assert rules("A writer opens a file", "When a writer opens a file, it opens.") == ["one-shall"]
    assert rules("A writer opens a file", GOOD + " It SHALL close.") == ["one-shall"]


# @tests_req SwRS-MDOKFSTUDIO-DELIV-037#S4
# @tests_req SwRS-MDOKFSTUDIO-DELIV-037#S5
def test_description_length_counts_words() -> None:
    sixty = "When a writer opens a file, Markdown OKF Studio SHALL " + " ".join(["word"] * 50)
    assert len(sixty.split()) == 60
    assert rules("A writer opens a file", sixty) == []
    assert rules("A writer opens a file", sixty + " more") == ["description-length"]


def test_implementation_detail() -> None:
    assert rules("A writer opens a file", GOOD + " Use `x`.") == ["implementation-detail"]
    assert rules("A writer opens a file in 12px", GOOD) == ["implementation-detail"]
    assert rules("A writer opens a file", "When a writer waits 300 ms, Markdown OKF Studio SHALL show it.") == ["implementation-detail"]
    assert rules("A writer opens a file", "When a writer waits 300ms, Markdown OKF Studio SHALL show it.") == ["implementation-detail"]


def test_title_length() -> None:
    assert rules("a" * 70, GOOD) == []
    assert rules("a" * 71, GOOD) == ["title-length"]


def test_title_imperative_only_for_listed_verbs() -> None:
    assert rules("Embed the Studio in a web application", GOOD) == ["title-imperative"]
    assert rules("Edit mode places an insert point", GOOD) == []
    assert rules("Table row handle reorders rows", GOOD) == []


def test_bundle_skips_retired_and_summarises(tmp_path: Path, capsys) -> None:
    write(tmp_path, "SwRS-T-001", "proposed", "A writer opens a file", GOOD)
    write(tmp_path, "SwRS-T-002", "proposed", "Embed it", "It opens.")
    write(tmp_path, "SwRS-T-003", "superseded", "Embed it", "It opens.")
    assert crw.main([str(tmp_path)]) == 0
    out = capsys.readouterr().out.splitlines()
    assert any("SwRS-T-002: one-shall" in line for line in out)
    assert not any("SwRS-T-003" in line for line in out)
    assert out[-1] == "requirement wording: 2 requirements checked, 2 warnings (advisory), 0 exceptions applied"


# @tests_req SwRS-MDOKFSTUDIO-DELIV-037#S1
# @tests_req SwRS-MDOKFSTUDIO-DELIV-037#S2
def test_strict_fails_on_shall_and_length_only(tmp_path: Path) -> None:
    write(tmp_path, "SwRS-T-001", "proposed", "Embed it", GOOD)
    assert crw.main(["--strict", str(tmp_path)]) == 0
    write(tmp_path, "SwRS-T-002", "proposed", "A writer opens a file", "It opens.")
    assert crw.main([str(tmp_path)]) == 0
    assert crw.main(["--strict", str(tmp_path)]) == 1


# --- the shipped bundle (CR-620, Evidence 4) ---

import csv
import re
import subprocess
import sys

BUNDLE = ROOT / "requirements"
SPLIT_PARTS = {
    "StRS-MDOKFSTUDIO-GFM-001", "StRS-MDOKFSTUDIO-MYST-001",
    "StRS-MDOKFSTUDIO-GFM-003", "StRS-MDOKFSTUDIO-MDEXT-001",
    "SwRS-MDOKFSTUDIO-GFM-015", "SwRS-MDOKFSTUDIO-MDEXT-001",
    "SwRS-MDOKFSTUDIO-GFM-016", "SwRS-MDOKFSTUDIO-MDEXT-002",
    "SwRS-MDOKFSTUDIO-EDIT-001", "SwRS-MDOKFSTUDIO-MDEXT-003",
    "SwRS-MDOKFSTUDIO-PREVIEW-015", "SwRS-MDOKFSTUDIO-MYST-002",
}


def bundle_warnings() -> list[tuple[str, str, str, str]]:
    return crw.check_bundle(BUNDLE)[1]


def test_the_shipped_bundle_runs_with_exit_0_and_a_summary() -> None:
    result = subprocess.run(
        [sys.executable, str(ROOT / "scripts/check_requirement_wording.py"), str(BUNDLE)],
        capture_output=True, text=True, encoding="utf-8", check=False,
    )
    assert result.returncode == 0
    assert re.search(
        r"^requirement wording: \d+ requirements checked, \d+ warnings \(advisory\), \d+ exceptions applied$",
        result.stdout, re.M,
    )


def test_the_known_imperative_titles_are_flagged() -> None:
    # The shipped bundle holds no imperative title in workspace, embed and delivery any more (CR-624): the rule is
    # checked on the former title of StRS-MDOKFSTUDIO-EMBED-001 and on the former titles of the review scope (CR-630).
    for title in (
        "Embed the Studio in a web application",
        "Change the frames of an image comment",
        "Remove a frame of an image comment",
        "Draw frames on an existing thread",
        "Write the new image target of a thread",
    ):
        assert rules(title, GOOD) == ["title-imperative"], title


def test_the_parts_of_the_six_splits_have_no_warning() -> None:
    rows = list(csv.DictReader((BUNDLE / "id-mapping-2026-12.csv").read_text(encoding="utf-8").splitlines()))
    parts = {row["new_id"] for row in rows if row.get("new_id") in SPLIT_PARTS}
    assert parts == SPLIT_PARTS
    assert [w for w in bundle_warnings() if w[1] in SPLIT_PARTS] == []


def test_the_guideline_examples_have_no_warning() -> None:
    text = (BUNDLE / "guidelines/project.guidelines.md").read_text(encoding="utf-8")
    blocks = re.findall(r"````markdown\n(---\n.*?\n---\n)", text, re.S)
    assert len(blocks) >= 2
    for block in blocks:
        data = crw.frontmatter(block)
        assert crw.check_text(str(data["title"]), str(data["description"])) == [], data["title"]


# --- the blocking rules and the exception list (CR-624) ---

TWO_SHALL = GOOD + " It SHALL close."
SIXTY_ONE = "When a writer opens a file, Markdown OKF Studio SHALL " + " ".join(["word"] * 51)
SIXTY = "When a writer opens a file, Markdown OKF Studio SHALL " + " ".join(["word"] * 50)


def run_script(*args: str) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        [sys.executable, str(ROOT / "scripts/check_requirement_wording.py"), *args],
        capture_output=True, text=True, encoding="utf-8", check=False,
    )


# @tests_req SwRS-MDOKFSTUDIO-DELIV-037#S1
def test_the_requirements_lint_recipe_runs_the_script_with_strict() -> None:
    justfile = (ROOT / "justfile").read_text(encoding="utf-8")
    recipe = re.search(r"^requirements-lint[^\n]*:\n((?:[ \t]+.*\n|\n)+)", justfile, re.M)
    assert recipe, "the justfile has a requirements-lint recipe"
    lines = [line for line in recipe.group(1).splitlines() if "check_requirement_wording.py" in line]
    assert len(lines) == 1 and "--strict" in lines[0]


# @tests_req SwRS-MDOKFSTUDIO-DELIV-037#S1
def test_the_shipped_bundle_passes_strict_with_the_shipped_exception_list() -> None:
    result = run_script("--strict", str(BUNDLE))
    assert result.returncode == 0, result.stdout
    assert re.search(
        r"^requirement wording: \d+ requirements checked, \d+ warnings "
        r"\(one-shall and description-length block, the other rules warn\), \d+ exceptions applied$",
        result.stdout, re.M,
    )
    assert "one-shall" not in result.stdout.replace("(one-shall and description-length block", "")
    assert "description-length" not in result.stdout.replace("description-length block", "")


def test_the_shipped_bundle_has_no_warning_in_workspace_embed_and_delivery() -> None:
    scopes = ("/workspace/", "/embed/", "/delivery/")
    assert [w for w in bundle_warnings() if any(scope in w[0] for scope in scopes)] == []


# @tests_req SwRS-MDOKFSTUDIO-DELIV-037#S3
def test_no_shall_fails_strict(tmp_path: Path) -> None:
    write(tmp_path, "SwRS-T-001", "proposed", "A writer opens a file", "When a writer opens a file, it opens.")
    assert crw.main(["--strict", str(tmp_path)]) == 1


# @tests_req SwRS-MDOKFSTUDIO-DELIV-037#S4
def test_61_words_fail_strict(tmp_path: Path) -> None:
    write(tmp_path, "SwRS-T-001", "proposed", "A writer opens a file", SIXTY_ONE)
    assert len(SIXTY_ONE.split()) == 61
    assert crw.main(["--strict", str(tmp_path)]) == 1


# @tests_req SwRS-MDOKFSTUDIO-DELIV-037#S5
def test_60_words_pass_strict(tmp_path: Path) -> None:
    write(tmp_path, "SwRS-T-001", "proposed", "A writer opens a file", SIXTY)
    assert crw.main(["--strict", str(tmp_path)]) == 0


# @tests_req SwRS-MDOKFSTUDIO-DELIV-037#S6
def test_an_exception_entry_removes_the_warning_from_both_runs(tmp_path: Path, capsys) -> None:
    write(tmp_path, "SwRS-T-001", "proposed", "A writer opens a file", TWO_SHALL)
    listed = tmp_path / "exceptions.txt"
    listed.write_text("# header\n\nSwRS-T-001 one-shall the owner approved two commitments\n", encoding="utf-8")
    for args in (["--exceptions", str(listed), str(tmp_path)], ["--strict", "--exceptions", str(listed), str(tmp_path)]):
        assert crw.main(args) == 0
        out = capsys.readouterr().out.splitlines()
        assert not any("SwRS-T-001" in line for line in out)
        assert out[-1].endswith("0 warnings (advisory), 1 exceptions applied") or out[-1].endswith(
            "0 warnings (one-shall and description-length block, the other rules warn), 1 exceptions applied")


# @tests_req SwRS-MDOKFSTUDIO-DELIV-037#S7
def test_a_malformed_exception_line_fails_with_its_line_named(tmp_path: Path, capsys) -> None:
    write(tmp_path, "SwRS-T-001", "proposed", "A writer opens a file", TWO_SHALL)
    write(tmp_path, "SwRS-T-002", "proposed", "A writer opens a file", GOOD)
    cases = {
        "SwRS-T-001 one-shall": "the reason is missing",
        "SwRS-T-001 title-length too long a title": "cannot be exempted",
        "SwRS-T-999 one-shall no such requirement": "is not an in-force requirement",
        "SwRS-T-002 one-shall it passes": "does not break one-shall",
    }
    for line, detail in cases.items():
        listed = tmp_path / "exceptions.txt"
        listed.write_text(f"# header\n{line}\n", encoding="utf-8")
        for strict in ([], ["--strict"]):
            assert crw.main([*strict, "--exceptions", str(listed), str(tmp_path)]) == 1
            out = capsys.readouterr().out
            assert f"exceptions.txt:2: " in out and detail in out, (line, out)


def test_the_shipped_exception_list_names_its_format_and_holds_no_entry() -> None:
    text = (ROOT / "scripts/requirement-wording-exceptions.txt").read_text(encoding="utf-8")
    assert "<requirement id> <rule> <reason>" in text
    assert [line for line in text.splitlines() if line.strip() and not line.startswith("#")] == []
