"""Check the concurrency block of the CI workflow: a new push to a pull request cancels the run of
its older head, and no other run is cancelled or queued by another."""

from __future__ import annotations

import re
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[2]
CI = ROOT / ".github/workflows/ci.yml"
PAGES = ROOT / ".github/workflows/pages.yml"
RELEASE = ROOT / ".github/workflows/release.yml"


def _workflow(path: Path) -> dict:
    import yaml

    return yaml.safe_load(path.read_text())


def _ci_jobs() -> dict[str, dict]:
    return _workflow(CI)["jobs"]


# A new push to a pull request cancels the run of its older head; every other run has a group of its
# own, keyed by its run id, so it is never queued behind nor cancelled by another run.
def _ci_concurrency() -> dict:
    return _workflow(CI).get("concurrency") or {}


def _evaluate(expression: str, event: str, number: int, run_id: int) -> object:
    """Evaluate the small subset of the expression language the concurrency block uses: the three
    context values it reads, ``==``, ``&&``, ``||`` and ``format()``, inside ``${{ }}`` with literal
    text around. A new form fails here, on purpose: it needs a new test."""

    context: dict[str, object] = {
        "github.event_name": event,
        "github.event.pull_request.number": number,
        "github.run_id": run_id,
    }
    token_re = re.compile(r"\s*('[^']*'|==|&&|\|\||[(),]|[A-Za-z_][\w.]*)")

    def one(body: str) -> object:
        tokens: list[str] = []
        position = 0
        body = body.rstrip()
        while position < len(body):
            match = token_re.match(body, position)
            assert match, f"cannot evaluate: {expression}"
            tokens.append(match.group(1))
            position = match.end()
        cursor = 0

        def peek() -> str | None:
            return tokens[cursor] if cursor < len(tokens) else None

        def take(expected: str | None = None) -> str:
            nonlocal cursor
            token = peek()
            assert token is not None and expected in (None, token), f"cannot evaluate: {expression}"
            cursor += 1
            return token

        def primary() -> object:
            token = take()
            if token.startswith("'"):
                return token[1:-1]
            if token in context:
                return context[token]
            assert token == "format", f"unknown form {token!r} in: {expression}"
            take("(")
            template = primary()
            assert isinstance(template, str), f"format() needs a literal template in: {expression}"
            args: list[object] = []
            while peek() == ",":
                take(",")
                args.append(or_expression())
            take(")")
            return template.format(*args)

        def equality() -> object:
            left = primary()
            while peek() == "==":
                take("==")
                left = left == primary()
            return left

        def and_expression() -> object:
            left = equality()
            while peek() == "&&":
                take("&&")
                right = equality()
                left = right if left else left
            return left

        def or_expression() -> object:
            left = and_expression()
            while peek() == "||":
                take("||")
                right = and_expression()
                left = left if left else right
            return left

        result = or_expression()
        assert peek() is None, f"cannot evaluate: {expression}"
        return result

    parts = re.split(r"\$\{\{(.*?)\}\}", expression.strip())
    if len(parts) == 3 and not parts[0] and not parts[2]:
        return one(parts[1])  # the whole value is one expression: keep its type
    return "".join(str(one(text)) if index % 2 else text for index, text in enumerate(parts))


# @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S13
def test_ci_concurrency_names_the_pull_request_number_and_the_run_id() -> None:
    concurrency = _ci_concurrency()
    group = str(concurrency.get("group"))
    assert "github.event.pull_request.number" in group, f"no pull request number in: {group}"
    assert "github.event_name == 'pull_request'" in group, f"no pull request condition in: {group}"
    assert "github.run_id" in group, f"no run id in: {group}"
    assert concurrency.get("cancel-in-progress") == "${{ github.event_name == 'pull_request' }}"


# @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S13
@pytest.mark.parametrize(
    ("event", "number", "run_id", "group", "cancels"),
    [
        ("pull_request", 42, 7, "ci-pr-42", True),
        ("pull_request", 43, 8, "ci-pr-43", True),
        ("push", 0, 100, "ci-run-100", False),
        ("push", 0, 101, "ci-run-101", False),
        ("workflow_dispatch", 0, 200, "ci-run-200", False),
    ],
)
def test_ci_concurrency_group_and_cancellation_per_event(
    event: str, number: int, run_id: int, group: str, cancels: bool
) -> None:
    concurrency = _ci_concurrency()
    assert _evaluate(str(concurrency.get("group")), event, number, run_id) == group
    assert _evaluate(str(concurrency.get("cancel-in-progress")), event, number, run_id) is cancels


# @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S13
def test_ci_concurrency_keeps_pull_requests_apart_and_other_runs_alone() -> None:
    group = str(_ci_concurrency().get("group"))
    assert _evaluate(group, "pull_request", 42, 1) == _evaluate(group, "pull_request", 42, 2)
    assert _evaluate(group, "pull_request", 42, 1) != _evaluate(group, "pull_request", 43, 1)
    assert _evaluate(group, "push", 0, 100) != _evaluate(group, "push", 0, 101)
    assert _evaluate(group, "push", 0, 100) == _evaluate(group, "push", 0, 100)  # a re-run keeps its id


# @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S13
def test_ci_concurrency_group_does_not_read_a_head_sha() -> None:
    group = str(_ci_concurrency().get("group"))
    assert group != "None", "ci.yml has no concurrency group"
    assert "github.sha" not in group and "head.sha" not in group, f"head SHA in the group: {group}"


# @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S13
def test_no_ci_job_declares_its_own_concurrency() -> None:
    for name, job in _ci_jobs().items():
        assert "concurrency" not in job, f"job {name} declares its own concurrency"


# @tests_req SwRS-MDOKFSTUDIO-DELIV-005#S13
def test_pages_has_no_concurrency_and_release_never_cancels() -> None:
    pages = _workflow(PAGES)
    assert "concurrency" not in pages, "pages.yml must not share the caller's group"
    assert all("concurrency" not in job for job in pages["jobs"].values()), "a pages job has a concurrency"
    assert _workflow(RELEASE)["concurrency"]["cancel-in-progress"] is False
