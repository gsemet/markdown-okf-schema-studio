"""Check `scripts/run-steps.sh`, the runner of `just check`, on a scratch justfile of stub steps, and
the `check`, `release-tests` and `unit` recipes of the justfile."""

from __future__ import annotations

import csv
import json
import os
import re
import subprocess
import sys
import time
from collections import Counter
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[2]
RUNNER = ROOT / "scripts" / "run-steps.sh"

# A subprocess that hangs ends the test. A loaded machine is slower: on Windows under added CPU load, one
# stubbed `just ci-static` took 261 s; without it, the longest whole test of this file took 15 s.
SUBPROCESS_TIMEOUT_S = 600

# The steps of `check` before it ran in parallel (its `check:` dependency line), and `check-browser`.
STEPS_OF_CHECK = {
    "format", "compile", "check-min-vscode", "check-boundaries", "check-limits", "check-exports",
    "check-markers", "check-settings", "clip-kit-test", "unit", "contracts", "security",
    "release-tests", "release-notes-check", "requirements-lint", "check-browser", "embed-api-check",
    "check-secrets",
}  # fmt: skip

STUB_JUSTFILE = """\
ok:
    @echo ok-output

ok-too:
    @echo ok-too-output

ok-more:
    @echo ok-more-output

[no-exit-message]
fail:
    @echo first line of the failing log
    @printf 'last line of the failing log, no newline'
    @exit 3

# Each of the three steps starts, then waits for the other two to have started: they pass only when
# they run at the same time, whatever the load of the machine (a wait of 60 s ends the step).
meet-a:
    @touch a.up; for _ in $(seq 1 600); do [ -e b.up ] && [ -e c.up ] && exit 0; sleep 0.1; done; exit 1

meet-b:
    @touch b.up; for _ in $(seq 1 600); do [ -e a.up ] && [ -e c.up ] && exit 0; sleep 0.1; done; exit 1

meet-c:
    @touch c.up; for _ in $(seq 1 600); do [ -e a.up ] && [ -e b.up ] && exit 0; sleep 0.1; done; exit 1

produce:
    @sleep 1
    @echo produced > produced.txt

consume:
    @cat produced.txt

spawn:
    @"$STUB_PYTHON" spawn.py
"""

# A step whose process starts a child process that sleeps: its pid goes to a file.
SPAWN_SCRIPT = """\
import subprocess
import sys

child = subprocess.Popen([sys.executable, "-c", "import time; time.sleep(300)"])
with open("grandchild.pid", "w") as pid_file:
    pid_file.write(str(child.pid))
child.wait()
"""

# Interrupts the runner from inside the shell tree that started it: on Windows only a Git Bash
# `kill` sends the runner a signal it can trap (Python would end it with TerminateProcess).
INTERRUPT_SCRIPT = """\
bash "$1" --label check spawn ok-too &
runner=$!
for _ in $(seq 1 300); do
    [ -s grandchild.pid ] && break
    sleep 0.1
done
[ -s grandchild.pid ] || { echo "no grandchild pid"; kill -KILL "$runner"; exit 9; }
kill -TERM "$runner"
wait "$runner"
echo "runner-exit=$?"
"""


def _bash() -> str:
    """The bash that runs the runner. On Windows a bare ``bash`` finds the WSL launcher of System32
    before PATH, so take the first bash.exe on PATH outside it (Git's)."""
    if os.name != "nt":
        return "bash"
    for directory in os.environ.get("PATH", "").split(os.pathsep):
        candidate = Path(directory) / "bash.exe"
        if directory and "system32" not in directory.lower() and candidate.is_file():
            return str(candidate)
    return "bash"


def _run(folder: Path, *arguments: str) -> "subprocess.CompletedProcess[str]":
    (folder / "justfile").write_text(STUB_JUSTFILE, encoding="utf-8", newline="\n")
    return subprocess.run(
        [_bash(), str(RUNNER), *arguments],
        cwd=folder,
        env=_without_step_lists(),
        capture_output=True,
        text=True,
        encoding="utf-8",
        stdin=subprocess.DEVNULL,
        timeout=SUBPROCESS_TIMEOUT_S,
    )


def _without_step_lists() -> dict[str, str]:
    """The environment of the test, less the step lists that a scope of `ci-static` sets for the run that
    contains this test."""
    lists = ("STUDIO_STEPS_SKIP", "STUDIO_STEPS_ONLY")
    return {key: value for key, value in os.environ.items() if key not in lists}


def _lines(output: str) -> list[str]:
    return output.splitlines()


# @tests_req SwRS-MDOKFSTUDIO-DELIV-024#S1
def test_every_step_passes_with_one_line_each_a_summary_and_exit_0(tmp_path: Path) -> None:
    result = _run(tmp_path, "ok", "ok-too:ok")
    assert result.returncode == 0, result.stdout + result.stderr
    lines = _lines(result.stdout)
    assert re.fullmatch(r"check: ok passed \(\d+\.\d s\)", lines[0])
    assert re.fullmatch(r"check: ok-too passed \(\d+\.\d s\)", lines[1])
    summary = lines.index("check: summary")
    assert re.fullmatch(r"check:   ok +passed +\d+\.\d s", lines[summary + 1])
    assert re.fullmatch(r"check:   ok-too +passed +\d+\.\d s", lines[summary + 2])
    assert re.fullmatch(r"check: total wall time \d+\.\d s", lines[summary + 3])
    assert lines[-1] == "check: passed"
    assert result.stderr == ""
    assert (tmp_path / "out/reports/check/ok.log").read_text(encoding="utf-8").strip() == "ok-output"
    assert (tmp_path / "out/reports/check/ok-too.log").read_text(encoding="utf-8").strip() == "ok-too-output"
    # a step's output goes to its log only, never to the console
    assert "ok-output" not in result.stdout


# @tests_req SwRS-MDOKFSTUDIO-DELIV-024#S2
def test_a_failed_step_is_named_with_its_whole_log_and_the_others_still_finish(tmp_path: Path) -> None:
    result = _run(tmp_path, "ok", "fail", "ok-too")
    assert result.returncode == 1
    lines = _lines(result.stdout)
    log = "out/reports/check/fail.log"
    failed = next(line for line in lines if line.startswith("check: fail FAILED"))
    assert re.fullmatch(rf"check: fail FAILED \(\d+\.\d s\), log: {re.escape(log)}", failed)
    begin = lines.index("check: ---- begin fail log ----")
    end = lines.index("check: ---- end fail log ----")
    assert lines.index(failed) < begin < end
    # the whole log, last line included (it has no newline: the end marker still starts a line)
    assert lines[begin + 1 : end] == [
        "first line of the failing log",
        "last line of the failing log, no newline",
    ]
    assert (tmp_path / log).read_text(encoding="utf-8").splitlines() == lines[begin + 1 : end]
    assert any(re.fullmatch(r"check: ok passed \(\d+\.\d s\)", line) for line in lines)
    assert any(re.fullmatch(r"check: ok-too passed \(\d+\.\d s\)", line) for line in lines)
    summary = lines.index("check: summary")
    assert re.fullmatch(r"check:   fail +FAILED +\d+\.\d s", lines[summary + 2])
    assert lines[-1] == "check: FAILED (fail)"
    assert "ok-output" not in "\n".join(lines[begin:end])


# @tests_req SwRS-MDOKFSTUDIO-DELIV-024#S3
def test_the_steps_that_need_a_failed_step_are_not_run_and_the_others_run(tmp_path: Path) -> None:
    result = _run(tmp_path, "fail", "ok", "ok-too:fail", "consume:ok-too", "ok-more")
    assert result.returncode == 1
    lines = _lines(result.stdout)
    assert "check: ok-too not run (fail failed)" in lines
    # a step that needed a step that was not run names the failure at the root
    assert "check: consume not run (fail failed)" in lines
    assert any(re.fullmatch(r"check: ok-more passed \(\d+\.\d s\)", line) for line in lines)
    summary = lines.index("check: summary")
    assert [line for line in lines[summary:] if "not run" in line] == [
        "check:   ok-too                 not run (fail failed)",
        "check:   consume                not run (fail failed)",
    ]
    assert not (tmp_path / "out/reports/check/ok-too.log").exists()
    assert lines[-1] == "check: FAILED (fail)"


# @tests_req SwRS-MDOKFSTUDIO-DELIV-024#S1
def test_a_step_starts_only_after_the_steps_it_reads_from_have_passed(tmp_path: Path) -> None:
    result = _run(tmp_path, "produce", "consume:produce")
    assert result.returncode == 0, result.stdout
    lines = _lines(result.stdout)
    produced = next(i for i, line in enumerate(lines) if line.startswith("check: produce passed"))
    consumed = next(i for i, line in enumerate(lines) if line.startswith("check: consume passed"))
    assert produced < consumed
    assert (tmp_path / "out/reports/check/consume.log").read_text(encoding="utf-8").strip() == "produced"


# @tests_req SwRS-MDOKFSTUDIO-DELIV-024#S1
def test_steps_without_a_prerequisite_run_at_the_same_time(tmp_path: Path) -> None:
    result = _run(tmp_path, "meet-a", "meet-b", "meet-c")
    # run one after another, the first would wait for the others in vain and fail
    assert result.returncode == 0, result.stdout
    assert _lines(result.stdout)[-1] == "check: passed"
    assert {"a.up", "b.up", "c.up"} <= {path.name for path in tmp_path.iterdir()}


# @tests_req SwRS-MDOKFSTUDIO-DELIV-024#S1
def test_the_logs_go_to_the_folder_the_runner_is_given(tmp_path: Path) -> None:
    result = _run(tmp_path, "--label", "stub", "--log-dir", "logs/here", "ok")
    assert result.returncode == 0, result.stdout
    assert (tmp_path / "logs/here/ok.log").read_text(encoding="utf-8").strip() == "ok-output"
    assert not (tmp_path / "out").exists()
    assert _lines(result.stdout)[-1] == "stub: passed"


def test_the_runner_refuses_a_prerequisite_that_is_not_listed_before_its_step(tmp_path: Path) -> None:
    result = _run(tmp_path, "ok:later", "later")
    assert result.returncode == 2
    assert "step 'ok' needs 'later', which must be listed before it" in result.stderr
    assert result.stdout == ""


def _tasklist_has(pid: int) -> bool:
    output = subprocess.run(
        ["tasklist", "/FI", f"PID eq {pid}", "/FO", "CSV", "/NH"], capture_output=True, text=True
    ).stdout
    return any(len(row) > 1 and row[1] == str(pid) for row in csv.reader(output.splitlines()))


def _process_exists(pid: int) -> bool:
    if os.name == "nt":
        return _tasklist_has(pid)
    try:
        os.kill(pid, 0)
    except ProcessLookupError:
        return False
    try:  # a zombie (not yet reaped by its new parent) is gone
        return Path(f"/proc/{pid}/stat").read_text().rsplit(")", 1)[1].split()[0] != "Z"
    except OSError:
        return True


def _stop(pid: int) -> None:
    if os.name == "nt":
        subprocess.run(["taskkill", "/F", "/PID", str(pid)], capture_output=True)
    else:
        os.kill(pid, 9)


# @tests_req SwRS-MDOKFSTUDIO-DELIV-024#S4
def test_an_interrupt_stops_the_process_tree_of_each_running_step(tmp_path: Path) -> None:
    (tmp_path / "justfile").write_text(STUB_JUSTFILE, encoding="utf-8", newline="\n")
    (tmp_path / "spawn.py").write_text(SPAWN_SCRIPT, encoding="utf-8", newline="\n")
    (tmp_path / "interrupt.sh").write_text(INTERRUPT_SCRIPT, encoding="utf-8", newline="\n")
    environment = {**os.environ, "STUB_PYTHON": Path(sys.executable).as_posix()}
    result = subprocess.run(
        [_bash(), "interrupt.sh", str(RUNNER)],
        cwd=tmp_path,
        env=environment,
        capture_output=True,
        text=True,
        encoding="utf-8",
        stdin=subprocess.DEVNULL,
        timeout=SUBPROCESS_TIMEOUT_S,
    )
    pid_file = tmp_path / "grandchild.pid"
    grandchild = int(pid_file.read_text()) if pid_file.is_file() and pid_file.read_text() else 0
    try:
        assert grandchild, result.stdout + result.stderr
        deadline = time.monotonic() + 10
        while _process_exists(grandchild) and time.monotonic() < deadline:
            time.sleep(0.2)
        assert not _process_exists(grandchild), "the process started by the step is still running"
    finally:
        if grandchild and _process_exists(grandchild):
            _stop(grandchild)
    lines = _lines(result.stdout)
    exit_line = next(line for line in lines if line.startswith("runner-exit="))
    assert int(exit_line.split("=", 1)[1]) != 0, result.stdout
    assert "check: interrupted" in lines
    assert "check: passed" not in lines


# --- the recipes of the justfile -------------------------------------------------------------------


def _recipe(name: str) -> str:
    """The text of a recipe: its header comment lines are not included, its body is."""
    lines = (ROOT / "justfile").read_text(encoding="utf-8").splitlines()
    start = next(i for i, line in enumerate(lines) if re.match(rf"{re.escape(name)}(?: [^:]*)?:", line))
    body = [lines[start]]
    for line in lines[start + 1 :]:
        if line and not line[0].isspace():
            break
        body.append(line)
    return "\n".join(body).rstrip() + "\n"


def _check_steps() -> list[tuple[str, list[str]]]:
    """The steps handed to the runner by the `check` recipe, in order, with their prerequisites."""
    recipe = _recipe("check")
    command = recipe[recipe.index("bash scripts/run-steps.sh") :]
    words = [word for word in command.replace("\\\n", " ").split()[2:] if not word.startswith("-")]
    steps = []
    for spec in words:
        if spec in ("check", "out/reports/check"):  # the values of --label and --log-dir
            continue
        name, _, after = spec.partition(":")
        steps.append((name, [item for item in after.split(",") if item]))
    return steps


# @tests_req SwRS-MDOKFSTUDIO-DELIV-024#S5
def test_the_check_recipe_runs_the_steps_it_always_ran_with_format_alone_first() -> None:
    steps = _check_steps()
    names = [name for name, _ in steps]
    assert len(names) == len(set(names)) == 18
    assert set(names) == STEPS_OF_CHECK
    assert names[0] == "format" and steps[0][1] == []
    for name, after in steps[1:]:
        assert after, f"{name} has no prerequisite, so it could start before format ends"
        assert after[0] in ("format", "compile")


# @tests_req SwRS-MDOKFSTUDIO-DELIV-024#S5
def test_unit_contracts_and_security_start_only_after_compile() -> None:
    steps = dict(_check_steps())
    for name in ("unit", "contracts", "security"):
        assert steps[name] == ["compile"], name
    assert steps["compile"] == ["format"]
    # nothing else reads out/src and out/test: no other step waits for `compile`
    assert [name for name, after in steps.items() if "compile" in after] == ["unit", "contracts", "security"]


# @tests_req SwRS-MDOKFSTUDIO-DELIV-024#S5
def test_the_check_recipe_hands_the_steps_to_the_runner_with_a_log_folder_under_the_reports() -> None:
    recipe = _recipe("check")
    assert "bash scripts/run-steps.sh --label check --log-dir out/reports/check" in recipe
    assert (ROOT / "scripts/run-steps.sh").is_file()


# @tests_req SwRS-MDOKFSTUDIO-DELIV-024#S5
def test_no_step_of_check_changes_the_virtual_environment() -> None:
    """A `uv run` that syncs could rewrite .venv under steps that run okfreq or python."""
    for name, _ in _check_steps():
        for line in _recipe(name).splitlines():
            for call in re.findall(r"uv run[^|&;]*", line):
                assert "--no-sync" in call, f"{name}: {line.strip()}"


# @tests_req SwRS-MDOKFSTUDIO-DELIV-024#S6
def test_release_tests_runs_pytest_in_parallel_after_the_xdist_probe() -> None:
    recipe = _recipe("release-tests")
    probe = recipe.index('python -c "import xdist"')
    pytest_call = re.search(r"uv run --no-sync [^\n]*\bpytest -n \S+ test/build/", recipe)
    assert pytest_call and probe < pytest_call.start()
    assert "uv run --no-sync --group docs --group release --group requirements python -c" in recipe
    assert "release-tests: pytest-xdist is not installed; run \\`just dev\\`" in recipe
    assert recipe.index("exit 1") < pytest_call.start()
    # the files of the recipe at the base, none added or removed by this change
    files = re.findall(r"test/build/\w+\.py", recipe)
    assert len(files) == len(set(files)) >= 13
    assert "test/build/test_check_runner.py" in files


# --- `ci-static` and its scopes, on the real recipes with stubbed steps ----------------------------


def _scratch_project(folder: Path) -> None:
    """A folder with the real `ci-static` and `check` recipes and the runner, and a stub for every
    step: a stub appends its name to calls.txt, and fails when STUB_FAIL names it."""
    names = [name for name, _ in _check_steps()] + ["audit", "sphinx-check", "requirements-report"]
    stubs = "".join(
        f'{name}:\n    @echo {name} >> calls.txt; [ "${{STUB_FAIL:-}}" != "{name}" ]\n\n' for name in names
    )
    text = (
        "[private]\n_merge-check-base:\n    @echo origin/main\n\n"
        'check-no-merge-commits BASE="origin/main":\n    @echo check-no-merge-commits >> calls.txt\n\n'
        'requirements-ids-check BASE="origin/main":\n    @echo requirements-ids-check >> calls.txt\n\n'
        'copilot-plugin-release-check BASE:\n'
        '    @echo copilot-plugin-release-check >> calls.txt; [ "${STUB_FAIL:-}" != "copilot-plugin-release-check" ]\n\n'
        + stubs
        + _recipe("ci-static")
        + "\n"
        + _recipe("check")
    )
    (folder / "justfile").write_text(text, encoding="utf-8", newline="\n")
    (folder / "scripts").mkdir()
    (folder / "scripts" / "run-steps.sh").write_bytes(RUNNER.read_bytes())


def _ci_static(folder: Path, *arguments: str, fail: str = "") -> "tuple[subprocess.CompletedProcess[str], list[str]]":
    calls = folder / "calls.txt"
    calls.unlink(missing_ok=True)
    result = subprocess.run(
        ["just", "ci-static", *arguments],
        cwd=folder,
        env={**_without_step_lists(), "STUB_FAIL": fail, "PATH": str(Path(_bash()).parent) + os.pathsep + os.environ["PATH"]},
        capture_output=True,
        text=True,
        encoding="utf-8",
        stdin=subprocess.DEVNULL,
        timeout=SUBPROCESS_TIMEOUT_S,
    )
    return result, (calls.read_text(encoding="utf-8").split() if calls.exists() else [])


def _assert_sequence(calls: list[str], check_steps: set[str], after: list[str], *, release_check: bool) -> None:
    """The preliminary checks, the steps of `check` in any order, then the later steps."""
    before = ["check-no-merge-commits", "requirements-ids-check"]
    if release_check:
        before.append("copilot-plugin-release-check")
    assert calls[: len(before)] == before, calls
    assert len(calls) == len(before) + len(check_steps) + len(after), calls
    assert set(calls[len(before) : len(before) + len(check_steps)]) == check_steps, calls
    assert calls[len(before) + len(check_steps) :] == after, calls


# @tests_req SwRS-MDOKFSTUDIO-DELIV-035#S5
def test_ci_static_scopes_run_the_steps_of_check_and_leave_check_secrets_and_the_os_independent_ones_out(
    tmp_path: Path,
) -> None:
    _scratch_project(tmp_path)
    every_step = {name for name, _ in _check_steps()}
    assert every_step == STEPS_OF_CHECK
    result, calls = _ci_static(tmp_path)
    assert result.returncode == 0, result.stdout + result.stderr
    # `check-secrets` runs in neither scope: `just dev-ci` does not fill .venv/security, and the
    # `security` job runs detect-secrets on every pull request.
    _assert_sequence(calls, every_step - {"check-secrets"}, ["audit", "sphinx-check", "requirements-report"], release_check=True)
    assert _lines(result.stdout)[-1] == "ci-static: passed"
    # The steps of `windows` are those of the `check` recipe under test, less requirements-lint and check-secrets.
    result, calls = _ci_static(tmp_path, "windows")
    assert result.returncode == 0, result.stdout + result.stderr
    _assert_sequence(calls, every_step - {"requirements-lint", "check-secrets"}, ["sphinx-check"], release_check=False)
    assert _lines(result.stdout)[-1] == "ci-static: passed"


# @tests_req SwRS-MDOKFSTUDIO-DELIV-035#S5
@pytest.mark.parametrize(
    ("whole", "checks", "unit"), [((), "checks", "unit"), (("windows",), "windows-checks", "windows-unit")]
)
def test_the_two_ci_scopes_of_a_system_run_together_what_its_scope_runs(
    tmp_path: Path, whole: tuple[str, ...], checks: str, unit: str
) -> None:
    _scratch_project(tmp_path)
    _, whole_calls = _ci_static(tmp_path, *whole)
    result, checks_calls = _ci_static(tmp_path, checks)
    assert result.returncode == 0, result.stdout + result.stderr
    assert _lines(result.stdout)[-1] == "ci-static: passed"
    assert "unit" not in checks_calls
    # the steps before and after `check` are those of the whole scope, in its order
    assert checks_calls[:2] == whole_calls[:2] == ["check-no-merge-commits", "requirements-ids-check"]
    later = ["sphinx-check"] if whole else ["audit", "sphinx-check", "requirements-report"]
    assert checks_calls[-len(later) :] == later
    result, unit_calls = _ci_static(tmp_path, unit)
    assert result.returncode == 0, result.stdout + result.stderr
    assert _lines(result.stdout)[-1] == "ci-static: passed"
    assert unit_calls == ["format", "compile", "unit"]
    # no step is lost, and only the prerequisites of `unit` run twice
    assert Counter(checks_calls) + Counter(unit_calls) == Counter(whole_calls) + Counter(["format", "compile"])


# @tests_req SwRS-MDOKFSTUDIO-DELIV-035#S5
def test_ci_static_refuses_an_unknown_scope_and_runs_nothing(tmp_path: Path) -> None:
    _scratch_project(tmp_path)
    result, calls = _ci_static(tmp_path, "linux")
    assert result.returncode == 1
    assert _lines(result.stderr)[0] == (
        "ci-static: unknown scope 'linux' (expected nothing, 'windows', 'checks', 'unit', 'windows-checks' or 'windows-unit')"
    )
    assert result.stdout == "" and calls == []


# @tests_req SwRS-MDOKFSTUDIO-DELIV-035#S5
def test_ci_static_ends_with_failed_when_a_step_fails_in_either_scope(tmp_path: Path) -> None:
    _scratch_project(tmp_path)
    for arguments, failing in (
        ((), "copilot-plugin-release-check"), ((), "unit"), (("windows",), "unit"), ((), "sphinx-check"), (("windows",), "sphinx-check"),
        (("checks",), "release-tests"), (("windows-checks",), "release-tests"), (("unit",), "unit"), (("windows-unit",), "compile"),
    ):
        result, calls = _ci_static(tmp_path, *arguments, fail=failing)
        assert result.returncode == 1, (arguments, failing)
        assert "ci-static: FAILED" in _lines(result.stderr), result.stderr
        assert "ci-static: passed" not in result.stdout
        if failing == "copilot-plugin-release-check":
            assert calls == ["check-no-merge-commits", "requirements-ids-check", failing]


def _run_with(folder: Path, step_lists: dict[str, str], *steps: str) -> "subprocess.CompletedProcess[str]":
    """The runner on the stub steps, label `stub`, with these step lists in its environment."""
    (folder / "justfile").write_text(STUB_JUSTFILE, encoding="utf-8", newline="\n")
    return subprocess.run(
        [_bash(), str(RUNNER), "--label", "stub", *steps],
        cwd=folder,
        env={**_without_step_lists(), **step_lists},
        capture_output=True,
        text=True,
        encoding="utf-8",
        stdin=subprocess.DEVNULL,
        timeout=SUBPROCESS_TIMEOUT_S,
    )


def test_the_runner_leaves_out_the_steps_named_in_studio_steps_skip(tmp_path: Path) -> None:
    result = _run_with(tmp_path, {"STUDIO_STEPS_SKIP": "ok-too ok-more"}, "ok", "ok-too:ok")
    assert result.returncode == 0, result.stdout + result.stderr
    assert "stub: ok passed" in result.stdout and "ok-too" not in result.stdout


# @tests_req SwRS-MDOKFSTUDIO-DELIV-024#S7
def test_the_runner_keeps_the_steps_named_in_studio_steps_only_and_their_prerequisites(tmp_path: Path) -> None:
    result = _run_with(tmp_path, {"STUDIO_STEPS_ONLY": "ok-more"}, "ok", "ok-too:ok", "fail", "ok-more:ok-too")
    assert result.returncode == 0, result.stdout + result.stderr
    passed = [line.split()[1] for line in _lines(result.stdout) if re.fullmatch(r"stub: \S+ passed \(.*\)", line)]
    assert passed == ["ok", "ok-too", "ok-more"]
    assert "fail" not in result.stdout and not (tmp_path / "out/reports/check/fail.log").exists()
    assert _lines(result.stdout)[-1] == "stub: passed"


# @tests_req SwRS-MDOKFSTUDIO-DELIV-024#S7
@pytest.mark.parametrize(
    ("step_lists", "named"),
    [
        ({"STUDIO_STEPS_ONLY": "renamed"}, "renamed"),
        ({"STUDIO_STEPS_ONLY": "ok renamed"}, "renamed"),
        ({"STUDIO_STEPS_ONLY": "ok-too", "STUDIO_STEPS_SKIP": "ok-too"}, "ok-too"),
    ],
)
def test_the_runner_refuses_a_name_in_studio_steps_only_that_is_not_a_step_of_the_run(
    tmp_path: Path, step_lists: dict[str, str], named: str
) -> None:
    result = _run_with(tmp_path, step_lists, "ok", "ok-too:ok")
    assert result.returncode == 2
    assert f"stub: STUDIO_STEPS_ONLY names '{named}', which is not a step of this run" in result.stderr
    assert result.stdout == "" and not (tmp_path / "out").exists()


# @tests_req SwRS-MDOKFSTUDIO-DELIV-024#S7
def test_the_runner_refuses_a_studio_steps_only_that_names_no_step(tmp_path: Path) -> None:
    result = _run_with(tmp_path, {"STUDIO_STEPS_ONLY": " "}, "ok")
    assert result.returncode == 2
    assert "stub: STUDIO_STEPS_ONLY names no step" in result.stderr
    assert result.stdout == ""


# @tests_req SwRS-MDOKFSTUDIO-DELIV-035#S5
def test_static_jobs_run_their_scope_of_ci_static() -> None:
    import yaml

    jobs = yaml.safe_load((ROOT / ".github/workflows/ci.yml").read_text(encoding="utf-8"))["jobs"]
    runs = {name: [s["run"] for s in job["steps"] if "ci-static" in str(s.get("run", ""))] for name, job in jobs.items() if "steps" in job}
    assert {name: found for name, found in runs.items() if found} == {
        "static": ["just ci-static checks"],
        "static-unit": ["just ci-static unit"],
        "static-windows": ["just ci-static windows-checks"],
        "static-windows-unit": ["just ci-static windows-unit"],
    }
    # A split job has the set-up of the job it comes from: its runner and its steps before `ci-static`.
    for unit, whole in (("static-unit", "static"), ("static-windows-unit", "static-windows")):
        assert jobs[unit]["runs-on"] == jobs[whole]["runs-on"]
        assert jobs[unit]["steps"][:-2] == jobs[whole]["steps"][:-2]


# @tests_req SwRS-MDOKFSTUDIO-DELIV-046#S1
def test_check_secrets_starts_after_format_and_changes_no_environment() -> None:
    assert dict(_check_steps())["check-secrets"] == ["format"]
    recipe = _recipe("check-secrets")
    assert "export PYTHONUTF8=1" in recipe and "--no-verify" in recipe
    assert "check-secrets: detect-secrets is missing from .venv/security; run 'just dev'" in recipe
    # the committed baseline is only copied, never the file that detect-secrets rewrites
    assert "--baseline \"$@\"" in recipe and 'cp .secrets.baseline "$reports/' in recipe
    assert "--baseline .secrets.baseline" not in recipe


# @tests_req SwRS-MDOKFSTUDIO-DELIV-046#S3
def test_the_exclusion_of_check_secrets_covers_the_one_of_the_committed_baseline() -> None:
    """`--exclude-files` replaces the baseline's exclusion: the step's pattern must hold it, and the baseline itself."""
    baseline = json.loads((ROOT / ".secrets.baseline").read_text(encoding="utf-8"))
    excluded = next(f for f in baseline["filters_used"] if f["path"].endswith("should_exclude_file"))["pattern"]
    recipe = _recipe("check-secrets")
    step = re.search(r"^\s*skip='([^']+)'$", recipe, re.MULTILINE)
    assert step, recipe
    # the shell passes the text between single quotes unchanged
    pattern = re.compile(step.group(1))
    for own in excluded:
        assert own.startswith("^") and own[1:] in step.group(1), (own, step.group(1))
    for name in ("vendor/drawio/x.js", "vendor\\gitleaks\\bin\\x.exe"):
        assert pattern.search(name) and all(re.search(own, name) for own in excluded)
    assert pattern.search(".secrets.baseline") and not pattern.search("test/.secrets.baseline.ts")
    assert not pattern.search("src/vendor/drawio.ts") and not pattern.search("scripts/a.py")


# --- `unit` and the web host its Chromium tests load, on the real recipe with a stand-in for npm ----


def _unit(folder: Path, *, web_host: bool, fail: str = "") -> "tuple[subprocess.CompletedProcess[str], list[str]]":
    """`just unit` of the real justfile, run in `folder`, with or without a web host built earlier there.
    npm is a script that logs its arguments to calls.txt and fails on the call `fail`."""
    if web_host:
        (folder / "out/embed/host").mkdir(parents=True)
    (folder / "fake-npm.sh").write_text(
        'echo "$*" >> calls.txt\n[ "$*" != "$STUB_FAIL" ]\n', encoding="utf-8", newline="\n"
    )
    result = subprocess.run(
        ["just", "--justfile", str(ROOT / "justfile"), "--working-directory", str(folder), "unit"],
        env={
            **os.environ,
            "STUDIO_NPM": "bash fake-npm.sh",
            "STUB_FAIL": fail,
            "PATH": str(Path(_bash()).parent) + os.pathsep + os.environ["PATH"],
        },
        capture_output=True,
        text=True,
        encoding="utf-8",
        stdin=subprocess.DEVNULL,
        timeout=SUBPROCESS_TIMEOUT_S,
    )
    calls = folder / "calls.txt"
    return result, (calls.read_text(encoding="utf-8").splitlines() if calls.exists() else [])


# @tests_req SwRS-MDOKFSTUDIO-DELIV-024#S8
def test_unit_rebuilds_a_web_host_built_earlier_before_the_unit_tests(tmp_path: Path) -> None:
    result, calls = _unit(tmp_path, web_host=True)
    assert result.returncode == 0, result.stdout + result.stderr
    # the web host is built from the page bundle that `bundle` writes
    assert calls == ["run bundle", "run bundle:web-host", "run test:unit"]


# @tests_req SwRS-MDOKFSTUDIO-DELIV-024#S8
def test_unit_builds_nothing_without_a_web_host(tmp_path: Path) -> None:
    result, calls = _unit(tmp_path, web_host=False)
    assert result.returncode == 0, result.stdout + result.stderr
    assert calls == ["run test:unit"]
    assert not (tmp_path / "out").exists()


# @tests_req SwRS-MDOKFSTUDIO-DELIV-024#S8
@pytest.mark.parametrize(
    ("failing", "expected"),
    [("run bundle", ["run bundle"]), ("run bundle:web-host", ["run bundle", "run bundle:web-host"])],
)
def test_a_failed_build_ends_unit_before_any_unit_test(tmp_path: Path, failing: str, expected: list[str]) -> None:
    result, calls = _unit(tmp_path, web_host=True, fail=failing)
    assert result.returncode != 0, result.stdout + result.stderr
    assert calls == expected
