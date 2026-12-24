"""Check the visual scope: `scripts/visual-scope.sh` (the `ci-visual-scope` recipe) on scratch git
repositories, the two scope lists (the visual stage's and the equality tests'), and the workflow jobs
that read the verdicts (`visual-scope`, `visual`, `visual-2`, `visual-3`, `visual-4`, `equality`,
`report`, `checks`). The lists prove themselves against the imports and the corpus in
`test/build/visualScope.test.ts`."""

from __future__ import annotations

import os
import re
import shutil
import subprocess
from pathlib import Path

import pytest
import yaml
from test_workflows import _context, _run_if

ROOT = Path(__file__).resolve().parents[2]
SCRIPT = ROOT / "scripts" / "visual-scope.sh"
LIST = ROOT / "scripts" / "visual-scope-paths.txt"
EQUALITY_LIST = ROOT / "scripts" / "equality-scope-paths.txt"
CI = ROOT / ".github" / "workflows" / "ci.yml"

SCOPE_JOBS = ("visual", "visual-2", "visual-3", "visual-4", "equality", "report")
IN_SCOPE_IF = "needs.visual-scope.outputs.visual == 'true'"
EQUALITY_IF = "needs.visual-scope.outputs.equality == 'true'"
SHIPPED = ("docs/how-we-test.md", "docs/user/review-comments.md")


def _verdicts(visual: bool, equality: bool | None = None) -> str:
    """The stdout of the script: `equality` is `visual` unless it is given."""
    equality = visual if equality is None else equality
    return f"visual={str(visual).lower()}\nequality={str(equality).lower()}\n"


def _bash() -> str:
    """The bash that runs the scope script. On Windows a bare ``bash`` finds the WSL launcher of
    System32 before PATH, so take the first bash.exe on PATH outside it (Git's)."""
    if os.name != "nt":
        return "bash"
    for directory in os.environ.get("PATH", "").split(os.pathsep):
        candidate = Path(directory) / "bash.exe"
        if directory and "system32" not in directory.lower() and candidate.is_file():
            return str(candidate)
    return "bash"


def _git(repository: Path, *arguments: str) -> str:
    return subprocess.check_output(["git", *arguments], cwd=repository, text=True, encoding="utf-8").strip()


def _environment(**variables: str) -> dict[str, str]:
    """The test's environment with no CI variable of the machine running it."""
    environment = {k: v for k, v in os.environ.items() if not k.startswith(("GITHUB_", "CI_"))}
    environment.update(variables)
    return environment


def _write(repository: Path, files: dict[str, str]) -> None:
    for name, text in files.items():
        path = repository / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(text, encoding="utf-8", newline="\n")


def _commit(repository: Path, message: str, files: dict[str, str] | None = None) -> None:
    _write(repository, files or {})
    _git(repository, "add", "--all")
    _git(repository, "commit", "--quiet", "--allow-empty", "-m", message)


@pytest.fixture
def repository(tmp_path: Path) -> Path:
    """A repository whose `main` (and `origin/main`) holds a few files of both sides of the scope, on
    a branch `feature` that starts at `main`."""
    for arguments in (
        ["init", "--quiet", "-b", "main"],
        ["config", "user.email", "test@example.com"],
        ["config", "user.name", "Scope Test"],
        ["config", "core.autocrlf", "false"],
    ):
        _git(tmp_path, *arguments)
    _commit(
        tmp_path,
        "base",
        {
            "README.md": "base\n",
            "src/core/a.ts": "export const a = 1;\n",
            "docs/page.md": "docs\n",
            "justfile": "default:\n",
        },
    )
    _git(tmp_path, "update-ref", "refs/remotes/origin/main", "main")
    _git(tmp_path, "checkout", "--quiet", "-b", "feature")
    return tmp_path


def _scope(
    repository: Path, *arguments: str, script: Path = SCRIPT, **variables: str
) -> "subprocess.CompletedProcess[str]":
    return subprocess.run(
        [_bash(), str(script), *arguments],
        cwd=repository,
        env=_environment(**variables),
        capture_output=True,
        text=True,
        encoding="utf-8",
        stdin=subprocess.DEVNULL,
        timeout=120,
    )


def _stderr_lines(result: "subprocess.CompletedProcess[str]") -> list[str]:
    return result.stderr.splitlines()


# @tests_req SwRS-MDOKFSTUDIO-DELIV-035#S5
def test_a_pull_request_that_changes_a_path_of_the_list_runs_the_visual_stage(repository: Path) -> None:
    _commit(repository, "change", {"src/core/a.ts": "export const a = 2;\n", "docs/page.md": "more docs\n"})
    result = _scope(repository, "origin/main")
    assert result.returncode == 0, result.stderr
    assert result.stdout == _verdicts(True)
    assert _stderr_lines(result) == [
        "ci-visual-scope: 1 of 2 changed paths are read by the visual stage:",
        "  src/core/a.ts",
        "ci-visual-scope: visual=true equality=true",
    ]


# @tests_req SwRS-MDOKFSTUDIO-DELIV-035#S5
def test_a_pull_request_that_changes_no_path_of_the_list_skips_the_visual_stage(repository: Path) -> None:
    _commit(
        repository,
        "docs and ci only",
        {"docs/page.md": "more docs\n", ".github/workflows/ci.yml": "name: ci\n", "requirements/x.md": "x\n"},
    )
    result = _scope(repository, "origin/main")
    assert result.returncode == 0, result.stderr
    assert result.stdout == _verdicts(False)
    assert _stderr_lines(result) == [
        "ci-visual-scope: no changed path is read by the visual stage (3 files changed)",
        "ci-visual-scope: visual=false equality=false",
    ]


# @tests_req SwRS-MDOKFSTUDIO-DELIV-035#S5
def test_an_empty_diff_skips_the_visual_stage(repository: Path) -> None:
    result = _scope(repository, "origin/main")
    assert result.returncode == 0, result.stderr
    assert result.stdout == _verdicts(False)
    assert _stderr_lines(result)[0] == "ci-visual-scope: no changed path is read by the visual stage (0 files changed)"


# @tests_req SwRS-MDOKFSTUDIO-DELIV-035#S5
def test_a_file_moved_out_of_the_scope_still_counts_by_its_old_path(repository: Path) -> None:
    _git(repository, "mv", "src/core/a.ts", "docs/a.ts")
    _git(repository, "commit", "--quiet", "-m", "move")
    result = _scope(repository, "origin/main")
    assert result.stdout == _verdicts(True)
    assert "  src/core/a.ts" in _stderr_lines(result)


# @tests_req SwRS-MDOKFSTUDIO-DELIV-035#S5
def test_a_file_moved_into_the_scope_counts_by_its_new_path(repository: Path) -> None:
    (repository / "test/visual").mkdir(parents=True)
    _git(repository, "mv", "docs/page.md", "test/visual/page.md")
    _git(repository, "commit", "--quiet", "-m", "move")
    result = _scope(repository, "origin/main")
    assert result.stdout == _verdicts(True)
    assert "  test/visual/page.md" in _stderr_lines(result)


# @tests_req SwRS-MDOKFSTUDIO-DELIV-035#S5
@pytest.mark.parametrize(
    "path",
    [
        # a folder entry ends with "/": a sibling that only starts with its name is not under it
        "src/core-extra/x.ts",
        "src/coreutils.ts",
        # an exact entry covers that file only
        "justfile.bak",
        "tsconfig.json.orig",
        "docs/justfile",
        # left out on purpose (see the header of the list)
        "src/extension.ts",
        "src/host-vscode/x.ts",
        "test/integration/x.ts",
        "test/build/x.py",
        "skills/x.md",
        "sphinx/conf.py",
        ".github/workflows/ci.yml",
    ],
)
def test_a_path_next_to_an_entry_is_not_in_the_scope(repository: Path, path: str) -> None:
    _commit(repository, "change", {path: "x\n"})
    result = _scope(repository, "origin/main")
    assert result.stdout == _verdicts(False), result.stderr


# @tests_req SwRS-MDOKFSTUDIO-DELIV-035#S5
@pytest.mark.parametrize(
    "path",
    ["src/page/x.ts", "src/core/render/x.ts", "test/visual/scenarios/x.json", "test/page/x.test.ts", "justfile", "package-lock.json", ".gitattributes"],
)
def test_a_path_of_an_entry_is_in_the_scope(repository: Path, path: str) -> None:
    _commit(repository, "change", {path: "x\n"})
    result = _scope(repository, "origin/main")
    assert result.stdout == _verdicts(True), result.stderr


# @tests_req SwRS-MDOKFSTUDIO-DELIV-035#S5
def test_the_matching_paths_are_listed_up_to_twenty_then_counted(repository: Path) -> None:
    _commit(repository, "many", {f"src/page/file{n:02d}.ts": "x\n" for n in range(25)})
    result = _scope(repository, "origin/main")
    lines = _stderr_lines(result)
    assert lines[0] == "ci-visual-scope: 25 of 25 changed paths are read by the visual stage:"
    assert len([line for line in lines if line.startswith("  src/page/")]) == 20
    assert lines[-2:] == ["  ... and 5 more", "ci-visual-scope: visual=true equality=true"]
    assert result.stdout == _verdicts(True)


# @tests_req SwRS-MDOKFSTUDIO-DELIV-035#S5
@pytest.mark.parametrize("event", ["push", "workflow_dispatch", "schedule"])
def test_an_event_that_is_not_a_pull_request_runs_the_visual_stage_without_a_diff(
    tmp_path: Path, event: str
) -> None:
    # Not a git repository, and no base: the answer needs neither.
    result = _scope(tmp_path, GITHUB_EVENT_NAME=event)
    assert result.returncode == 0, result.stderr
    assert result.stdout == _verdicts(True)
    assert _stderr_lines(result) == [
        f"ci-visual-scope: {event}, the visual stage and the equality tests run on every run that is not a pull request",
        "ci-visual-scope: visual=true equality=true",
    ]


# @tests_req SwRS-MDOKFSTUDIO-DELIV-035#S5
def test_a_pull_request_event_is_measured_like_a_local_run(repository: Path) -> None:
    _commit(repository, "docs", {"docs/page.md": "more docs\n"})
    result = _scope(repository, "origin/main", GITHUB_EVENT_NAME="pull_request")
    assert result.stdout == _verdicts(False)


# @tests_req SwRS-MDOKFSTUDIO-DELIV-035#S5
def test_an_unknown_base_is_an_error_with_nothing_on_stdout(repository: Path) -> None:
    _commit(repository, "change", {"src/core/a.ts": "export const a = 3;\n"})
    result = _scope(repository, "origin/nowhere")
    assert result.returncode == 1
    assert result.stdout == ""
    assert _stderr_lines(result)[-1] == (
        "ci-visual-scope: cannot find the merge base of origin/nowhere and HEAD; fetch the base"
    )


# @tests_req SwRS-MDOKFSTUDIO-DELIV-035#S5
def test_a_base_with_no_common_history_is_an_error_and_never_a_guess(repository: Path) -> None:
    # What a shallow checkout leaves: a base tip whose history does not reach HEAD's.
    _git(repository, "checkout", "--quiet", "--orphan", "other")
    _commit(repository, "unrelated", {"src/core/a.ts": "export const a = 9;\n"})
    _git(repository, "update-ref", "refs/remotes/origin/other", "other")
    _git(repository, "checkout", "--quiet", "feature")
    result = _scope(repository, "origin/other")
    assert result.returncode == 1
    assert result.stdout == ""
    assert _stderr_lines(result)[-1] == (
        "ci-visual-scope: cannot find the merge base of origin/other and HEAD; fetch the base"
    )


# @tests_req SwRS-MDOKFSTUDIO-DELIV-035#S5
def test_a_pull_request_with_no_base_is_a_usage_error(repository: Path) -> None:
    result = _scope(repository)
    assert result.returncode == 2
    assert result.stdout == ""
    assert _stderr_lines(result) == ["usage: visual-scope.sh BASE"]


def _recipe(repository: Path, *arguments: str, **variables: str) -> "subprocess.CompletedProcess[str]":
    return subprocess.run(
        ["just", "--justfile", str(ROOT / "justfile"), "--working-directory", str(repository), "ci-visual-scope", *arguments],
        env=_environment(**variables),
        capture_output=True,
        text=True,
        encoding="utf-8",
        stdin=subprocess.DEVNULL,
        timeout=120,
    )


# @tests_req SwRS-MDOKFSTUDIO-DELIV-035#S5
def test_the_recipe_runs_the_script_on_the_given_base(repository: Path) -> None:
    _commit(repository, "change", {"src/core/a.ts": "export const a = 4;\n"})
    result = _recipe(repository, "origin/main")
    assert result.returncode == 0, result.stderr
    assert result.stdout == _verdicts(True)
    assert _stderr_lines(result)[-1] == "ci-visual-scope: visual=true equality=true"


# @tests_req SwRS-MDOKFSTUDIO-DELIV-035#S5
def test_the_recipe_takes_the_target_branch_of_the_pull_request_as_its_default_base(repository: Path) -> None:
    _commit(repository, "docs", {"docs/page.md": "more docs\n"})
    # origin/main is the default; origin/release does not exist, so a base read from the
    # environment is the one measured.
    default = _recipe(repository)
    assert default.stdout == _verdicts(False), default.stderr
    other = _recipe(repository, GITHUB_BASE_REF="release")
    assert other.returncode == 1
    assert other.stdout == ""
    assert _stderr_lines(other)[-1] == (
        "ci-visual-scope: cannot find the merge base of origin/release and HEAD; fetch the base"
    )


# @tests_req SwRS-MDOKFSTUDIO-DELIV-035#S5
def test_the_recipe_prints_only_the_verdict_on_stdout_for_a_push(tmp_path: Path) -> None:
    result = _recipe(tmp_path, GITHUB_EVENT_NAME="push")
    assert result.returncode == 0, result.stderr
    assert result.stdout == _verdicts(True)


# @tests_req SwRS-MDOKFSTUDIO-DELIV-035#S5
def test_the_scope_list_names_existing_folders_and_files_with_no_pattern() -> None:
    entries = [
        line.strip()
        for line in LIST.read_text(encoding="utf-8").splitlines()
        if line.strip() and not line.lstrip().startswith("#")
    ]
    assert entries, "the list holds no entry"
    assert len(entries) == len(set(entries)), "an entry is listed twice"
    for entry in entries:
        assert not re.search(r"[*?\[\]\\]|^/|\s", entry), f"{entry}: no glob, no space, a relative path"
        target = ROOT / entry
        if entry.endswith("/"):
            assert target.is_dir(), f"{entry}: a folder entry names a folder"
        else:
            assert target.is_file(), f"{entry}: an exact entry names a file"


# @tests_req SwRS-MDOKFSTUDIO-DELIV-035#S5
def test_the_scope_list_leaves_out_the_paths_the_visual_stage_does_not_read() -> None:
    entries = [
        line.strip()
        for line in LIST.read_text(encoding="utf-8").splitlines()
        if line.strip() and not line.lstrip().startswith("#")
    ]
    for left_out in (".github/", "docs/", "requirements/", "skills/", ".agents/", "sphinx/", "test/build/", "test/integration/", "src/host-vscode/", "src/extension.ts"):
        assert not any(left_out.startswith(entry) if entry.endswith("/") else left_out == entry for entry in entries), left_out
    assert "scripts/visual-scope-paths.txt" in entries


# The list of the equality tests ---------------------------------------------------------------


def _equality_lines(count: int, total: int, *paths: str) -> list[str]:
    return [
        f"ci-visual-scope: {count} of {total} changed paths are on the list of the equality tests:",
        *(f"  {path}" for path in paths),
    ]


# @tests_req SwRS-MDOKFSTUDIO-DELIV-035#S5
@pytest.mark.parametrize("document", [*SHIPPED, "scripts/equality-scope-paths.txt"])
def test_a_pull_request_that_changes_only_a_document_of_the_equality_list_runs_the_equality_tests_alone(
    repository: Path, document: str
) -> None:
    _commit(repository, "change", {document: "changed\n", "docs/page.md": "more docs\n"})
    result = _scope(repository, "origin/main")
    assert result.returncode == 0, result.stderr
    assert result.stdout == _verdicts(False, True)
    assert _stderr_lines(result) == [
        "ci-visual-scope: no changed path is read by the visual stage (2 files changed)",
        *_equality_lines(1, 2, document),
        "ci-visual-scope: visual=false equality=true",
    ]


# @tests_req SwRS-MDOKFSTUDIO-DELIV-035#S5
def test_a_pull_request_that_changes_a_path_of_both_lists_runs_both(repository: Path) -> None:
    _commit(repository, "change", {SHIPPED[0]: "changed\n", "src/core/a.ts": "export const a = 2;\n"})
    result = _scope(repository, "origin/main")
    assert result.returncode == 0, result.stderr
    assert result.stdout == _verdicts(True)
    assert _stderr_lines(result) == [
        "ci-visual-scope: 1 of 2 changed paths are read by the visual stage:",
        "  src/core/a.ts",
        *_equality_lines(1, 2, SHIPPED[0]),
        "ci-visual-scope: visual=true equality=true",
    ]


# @tests_req SwRS-MDOKFSTUDIO-DELIV-035#S5
@pytest.mark.parametrize("path", ["docs/user/other.md", "docs/how-we-test.md.bak", "docs/user/review-comments.mdx"])
def test_a_document_next_to_the_equality_list_runs_nothing(repository: Path, path: str) -> None:
    _commit(repository, "change", {path: "x\n"})
    result = _scope(repository, "origin/main")
    assert result.stdout == _verdicts(False), result.stderr


# @tests_req SwRS-MDOKFSTUDIO-DELIV-035#S5
@pytest.mark.parametrize("document", SHIPPED)
@pytest.mark.parametrize("moved_in", [False, True], ids=["by its old path", "by its new path"])
def test_a_renamed_document_counts_by_its_old_and_its_new_path(
    repository: Path, document: str, moved_in: bool
) -> None:
    elsewhere = "docs/elsewhere.md"
    before, after = (elsewhere, document) if moved_in else (document, elsewhere)
    _commit(repository, "add", {before: "a shipped document\n"})
    _git(repository, "update-ref", "refs/remotes/origin/main", "HEAD")
    (repository / after).parent.mkdir(parents=True, exist_ok=True)
    _git(repository, "mv", before, after)
    _git(repository, "commit", "--quiet", "-m", "move")
    result = _scope(repository, "origin/main")
    assert result.stdout == _verdicts(False, True), result.stderr
    assert f"  {document}" in _stderr_lines(result)


def _copied_script(folder: Path, lists: dict[str, str]) -> Path:
    """The script beside the given scope lists: it reads them from its own folder."""
    folder.mkdir()
    script = folder / SCRIPT.name
    shutil.copy(SCRIPT, script)
    _write(folder, lists)
    return script


# @tests_req SwRS-MDOKFSTUDIO-DELIV-035#S5
@pytest.mark.parametrize("broken", ["visual-scope-paths.txt", "equality-scope-paths.txt"])
@pytest.mark.parametrize(
    ("content", "error"),
    [(None, "cannot read the scope list"), ("# no entry\n\n", "holds no entry")],
    ids=["missing", "empty"],
)
def test_a_missing_or_empty_list_is_an_error_with_nothing_on_stdout(
    repository: Path, tmp_path_factory: pytest.TempPathFactory, broken: str, content: str | None, error: str
) -> None:
    lists = {"visual-scope-paths.txt": "src/core/\n", "equality-scope-paths.txt": "docs/page.md\n"}
    if content is None:
        del lists[broken]
    else:
        lists[broken] = content
    script = _copied_script(tmp_path_factory.mktemp("lists") / "scripts", lists)
    _commit(repository, "change", {"src/core/a.ts": "export const a = 5;\n"})
    result = _scope(repository, "origin/main", script=script)
    assert result.returncode == 1
    assert result.stdout == ""
    last = _stderr_lines(result)[-1]
    assert last.startswith("ci-visual-scope: ") and error in last and broken in last


# @tests_req SwRS-MDOKFSTUDIO-DELIV-035#S5
def test_the_equality_list_names_existing_files_with_no_pattern() -> None:
    entries = [
        line.strip()
        for line in EQUALITY_LIST.read_text(encoding="utf-8").splitlines()
        if line.strip() and not line.lstrip().startswith("#")
    ]
    assert sorted(entries) == sorted([*SHIPPED, "scripts/equality-scope-paths.txt"])
    assert all((ROOT / entry).is_file() for entry in entries)


# The workflow ---------------------------------------------------------------------------------


def _jobs() -> dict[str, dict]:
    return yaml.safe_load(CI.read_text(encoding="utf-8"))["jobs"]


def _needs(job: dict) -> list[str]:
    needs = job.get("needs", [])
    return [needs] if isinstance(needs, str) else list(needs)


# @tests_req SwRS-MDOKFSTUDIO-DELIV-035#S5
def test_the_visual_scope_job_only_decides_and_runs_on_every_event() -> None:
    job = _jobs()["visual-scope"]
    assert job["runs-on"] == "ubuntu-latest"
    assert job["permissions"] == {"contents": "read"}
    assert job["timeout-minutes"] == 15
    assert "if" not in job and "needs" not in job
    assert job["outputs"] == {
        "visual": "${{ steps.scope.outputs.visual }}",
        "equality": "${{ steps.scope.outputs.equality }}",
    }
    uses = [step["uses"].split("@")[0] for step in job["steps"] if "uses" in step]
    assert uses == ["actions/checkout", "extractions/setup-just"]
    checkout = job["steps"][0]
    assert checkout["with"] == {"fetch-depth": 0}, "the whole history, no LFS"
    assert [step for step in job["steps"] if "run" in step] == [
        {"id": "scope", "run": 'just ci-visual-scope >> "$GITHUB_OUTPUT"'}
    ]


# @tests_req SwRS-MDOKFSTUDIO-DELIV-035#S5
def test_the_visual_jobs_and_the_report_read_the_scope() -> None:
    jobs = _jobs()
    for name in ("visual", "visual-2", "visual-3", "visual-4"):
        assert _needs(jobs[name]) == ["visual-scope"]
        assert jobs[name]["if"] == IN_SCOPE_IF, "a plain `if`: a failed scope job skips them"
    assert _needs(jobs["equality"]) == ["visual-scope"]
    assert jobs["equality"]["if"] == EQUALITY_IF, "a plain `if`: a failed scope job skips it"
    assert "visual-scope" in _needs(jobs["report"])
    assert jobs["report"]["if"] == "${{ !cancelled() && " + IN_SCOPE_IF + " }}"


# @tests_req SwRS-MDOKFSTUDIO-DELIV-035#S5
def test_only_the_visual_jobs_the_report_and_the_checks_read_the_scope() -> None:
    jobs = _jobs()
    readers = {name for name, job in jobs.items() if "visual-scope" in _needs(job)}
    assert readers == {"visual", "visual-2", "visual-3", "visual-4", "equality", "report", "checks"}
    assert set(_needs(jobs["checks"])) == {
        "static", "static-unit", "static-windows", "static-windows-unit", "security", "visual-scope", "visual",
        "visual-2", "visual-3", "visual-4", "equality", "viewer-graph", "embed", "report",
    }  # fmt: skip
    assert jobs["checks"]["if"] == "${{ !cancelled() }}"


# The `if` of each job, evaluated by the evaluator of test_workflows.py over the context of a run. What
# `visual-scope` outputs for each event is proved above: `true` for a push and a dispatch (no diff), and
# the verdict of the changed paths for a pull request.
RUNS = [
    pytest.param("pull_request", False, "true", True, id="pull request in scope"),
    pytest.param("pull_request", False, "false", False, id="pull request out of scope"),
    pytest.param("pull_request", False, "", False, id="pull request, no verdict (visual-scope failed)"),
    pytest.param("push", False, "true", True, id="push to main"),
    pytest.param("workflow_dispatch", True, "true", True, id="dispatch with heavy"),
    pytest.param("workflow_dispatch", False, "true", True, id="dispatch without heavy"),
]


# @tests_req SwRS-MDOKFSTUDIO-DELIV-035#S5
@pytest.mark.parametrize("job", SCOPE_JOBS)
@pytest.mark.parametrize("event, heavy, scope, runs", RUNS)
def test_the_visual_jobs_and_the_report_run_on_every_run_but_a_pull_request_out_of_scope(
    job: str, event: str, heavy: bool, scope: str, runs: bool
) -> None:
    values = {
        **_context(event, heavy=heavy),
        "needs.visual-scope.outputs.visual": scope,
        "needs.visual-scope.outputs.equality": scope,
    }
    assert bool(_run_if(_jobs()[job]["if"], values)) is runs


# @tests_req SwRS-MDOKFSTUDIO-DELIV-035#S5
def test_a_change_of_a_shipped_document_alone_runs_the_equality_job_and_no_visual_job() -> None:
    values = {
        **_context("pull_request", heavy=False),
        "needs.visual-scope.outputs.visual": "false",
        "needs.visual-scope.outputs.equality": "true",
    }
    runs = {job: bool(_run_if(_jobs()[job]["if"], values)) for job in SCOPE_JOBS}
    assert runs == {job: job == "equality" for job in SCOPE_JOBS}


def _comment_above(job: str) -> str:
    lines = CI.read_text(encoding="utf-8").splitlines()
    index = lines.index(f"  {job}:")
    comment: list[str] = []
    while lines[index - 1].lstrip().startswith("#"):
        index -= 1
        comment.insert(0, lines[index])
    return "\n".join(comment)


# @tests_req SwRS-MDOKFSTUDIO-DELIV-035#S5
@pytest.mark.parametrize("job", ["visual", "visual-2", "visual-3", "visual-4", "equality", "checks"])
def test_the_comment_above_a_visual_job_and_the_checks_says_when_the_visual_jobs_run(job: str) -> None:
    assert "visual-scope" in _comment_above(job)


def _checks_step() -> dict:
    return next(step for step in _jobs()["checks"]["steps"] if "run" in step)


def _checks(results: dict[str, str], visual: str, equality: str | None = None) -> "subprocess.CompletedProcess[str]":
    """Run the step of `checks` as a runner does: `bash -e -c` on the script, with the four inputs
    its `env` builds from the results of the jobs it needs."""
    needs = _needs(_jobs()["checks"])
    equality = visual if equality is None else equality
    assert set(results) == set(needs)
    env = _checks_step()["env"]
    assert env == {
        "RESULTS": "${{ join(needs.*.result, ' ') }}",
        "VISUAL": "${{ needs.visual-scope.outputs.visual }}",
        "EQUALITY": "${{ needs.visual-scope.outputs.equality }}",
        "VISUAL_RESULTS": "${{ needs.visual.result }} ${{ needs.visual-2.result }} ${{ needs.visual-3.result }} "
        "${{ needs.visual-4.result }} ${{ needs.equality.result }} ${{ needs.report.result }}",
    }
    return subprocess.run(
        [_bash(), "-e", "-c", _checks_step()["run"]],
        env=_environment(
            RESULTS=" ".join(results[need] for need in needs),
            VISUAL=visual,
            EQUALITY=equality,
            VISUAL_RESULTS=" ".join(results[name] for name in SCOPE_JOBS),
        ),
        capture_output=True,
        text=True,
        encoding="utf-8",
        stdin=subprocess.DEVNULL,
        timeout=60,
    )


def _all(result: str = "success", **changes: str) -> dict[str, str]:
    results = {need: result for need in _needs(_jobs()["checks"])}
    results.update({name.replace("_", "-"): value for name, value in changes.items()})
    return results


OUT_OF_SCOPE = {name: "skipped" for name in ("visual", "visual_2", "visual_3", "visual_4", "equality", "report")}
# Out of the visual scope with the equality tests: `equality` ran and passed, the five others are skipped.
EQUALITY_ONLY = {**OUT_OF_SCOPE, "equality": "success"}


# @tests_req SwRS-MDOKFSTUDIO-DELIV-035#S5
def test_checks_passes_when_every_job_succeeded() -> None:
    result = _checks(_all(), "true")
    assert result.returncode == 0, result.stdout + result.stderr
    assert "job results: " in result.stdout


# @tests_req SwRS-MDOKFSTUDIO-DELIV-035#S5
def test_checks_passes_when_the_visual_jobs_were_skipped_out_of_the_scope() -> None:
    result = _checks(_all(**OUT_OF_SCOPE), "false")
    assert result.returncode == 0, result.stdout + result.stderr
    expected = ("visual jobs (visual, visual-2, visual-3, visual-4, equality, report): "
                "skipped skipped skipped skipped skipped skipped; visual scope: false; equality scope: false")
    assert expected in result.stdout


# @tests_req SwRS-MDOKFSTUDIO-DELIV-035#S5
def test_checks_passes_when_only_the_equality_job_ran_out_of_the_visual_scope() -> None:
    result = _checks(_all(**EQUALITY_ONLY), "false", "true")
    assert result.returncode == 0, result.stdout + result.stderr
    expected = ("visual jobs (visual, visual-2, visual-3, visual-4, equality, report): "
                "skipped skipped skipped skipped success skipped; visual scope: false; equality scope: true")
    assert expected in result.stdout


# @tests_req SwRS-MDOKFSTUDIO-DELIV-035#S5
@pytest.mark.parametrize(
    "results, visual, equality",
    [
        # `equality` had to run: skipped, failed or cancelled
        *((_all(**{**OUT_OF_SCOPE, "equality": result}), "false", "true") for result in ("skipped", "failure", "cancelled")),
        # one of the five others ran or did not succeed
        *((_all(**{**EQUALITY_ONLY, job: result}), "false", "true")
          for job in ("visual", "visual_2", "visual_3", "visual_4", "report")
          for result in ("success", "failure", "cancelled")),
        # another job skipped, or failed
        (_all(**EQUALITY_ONLY, viewer_graph="skipped"), "false", "true"),
        (_all(**EQUALITY_ONLY, static_unit="failure"), "false", "true"),
        # `equality` ran although its verdict is `false`, or a verdict is missing
        (_all(**EQUALITY_ONLY), "false", "false"),
        (_all(**EQUALITY_ONLY), "false", ""),
        (_all(**OUT_OF_SCOPE), "false", ""),
        (_all(**EQUALITY_ONLY), "", "true"),
        # in the visual scope, nothing may be skipped
        (_all(**EQUALITY_ONLY), "true", "true"),
    ],
)
def test_checks_fails_on_every_other_equality_combination(
    results: dict[str, str], visual: str, equality: str
) -> None:
    result = _checks(results, visual, equality)
    assert result.returncode == 1, result.stdout + result.stderr


# @tests_req SwRS-MDOKFSTUDIO-DELIV-035#S5
@pytest.mark.parametrize(
    "results, visual",
    [
        # a skip while the scope is `true`
        (_all(**OUT_OF_SCOPE), "true"),
        (_all(visual="skipped"), "true"),
        # a skip with no verdict at all: the scope job failed or was cancelled
        (_all("success", visual_scope="failure", **OUT_OF_SCOPE), ""),
        (_all("success", visual_scope="cancelled", **OUT_OF_SCOPE), ""),
        # out of the scope, one of the six jobs of the visual stage ran or did not succeed
        (_all(**{**OUT_OF_SCOPE, "visual": "failure"}), "false"),
        (_all(**{**OUT_OF_SCOPE, "report": "failure"}), "false"),
        (_all(**{**OUT_OF_SCOPE, "visual_2": "success"}), "false"),
        (_all(**{**OUT_OF_SCOPE, "visual_3": "success"}), "false"),
        (_all(**{**OUT_OF_SCOPE, "visual_4": "cancelled"}), "false"),
        (_all(**{**OUT_OF_SCOPE, "equality": "success"}), "false"),
        (_all(**{**OUT_OF_SCOPE, "equality": "failure"}), "false"),
        # out of the scope, only one of the six is skipped
        (_all(visual="skipped"), "false"),
        (_all(equality="skipped"), "false"),
        # out of the scope, a seventh job was skipped, or one failed
        (_all(**OUT_OF_SCOPE, viewer_graph="skipped"), "false"),
        (_all(**OUT_OF_SCOPE, embed="skipped"), "false"),
        (_all(**OUT_OF_SCOPE, security="skipped"), "false"),
        (_all(**OUT_OF_SCOPE, static="failure"), "false"),
        (_all(**OUT_OF_SCOPE, static_windows="cancelled"), "false"),
        (_all(**OUT_OF_SCOPE, static_unit="skipped"), "false"),
        (_all(**OUT_OF_SCOPE, static_unit="failure"), "false"),
        (_all(**OUT_OF_SCOPE, static_windows_unit="skipped"), "false"),
        (_all(**OUT_OF_SCOPE, static_windows_unit="cancelled"), "false"),
        # the scope job itself skipped is not the verdict `false`
        (_all(**OUT_OF_SCOPE, visual_scope="skipped"), "false"),
        # a failure anywhere in the scope
        (_all(static="failure"), "true"),
        (_all(report="failure"), "true"),
        (_all(visual_scope="failure"), "true"),
        # `equality`, `static-unit` and `static-windows-unit` red, cancelled or skipped in the scope
        *((_all(**{job: result}), "true")
          for job in ("equality", "static_unit", "static_windows_unit")
          for result in ("failure", "cancelled", "skipped")),
    ],
)
def test_checks_fails_on_every_other_combination(results: dict[str, str], visual: str) -> None:
    result = _checks(results, visual)
    assert result.returncode == 1, result.stdout + result.stderr
